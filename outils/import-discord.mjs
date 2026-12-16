#!/usr/bin/env node
/* IMPORT DU DISCORD TRADER 360 DANS LA COMMUNAUTÉ DE L APPLICATION (02/12/2026).
 *
 * ── POURQUOI UN SCRIPT ET PAS LE CONNECTEUR DISCORD ─────────────────────────
 * Le serveur compte environ 64 000 messages. La recherche du connecteur rend 25 messages
 * par appel : 2 600 appels, impossible à tenir de façon fiable. L API Discord, avec un
 * BOT invité sur le serveur, rend 100 messages par appel, salon par salon, fils compris,
 * sans plafond de pagination : c est la voie propre et conforme aux conditions de Discord.
 *
 * ── LES QUATRE ÉTAPES (chacune se relance sans danger) ──────────────────────
 *   1. exporter   lit tout le serveur (salons, fils actifs et archivés, messages) et
 *                 télécharge les images TOUT DE SUITE : les liens du CDN Discord expirent
 *                 au bout de 24 h environ. Reprend là où il s est arrêté.
 *   2. rapport    compte tout, propose une correspondance salon Discord → salon de l app et
 *                 auteur Discord → compte du journal, et écrit correspondances.json.
 *                 ⛔ RIEN N EST ÉCRIT EN BASE. On relit et on corrige ce fichier.
 *   3. importer   à blanc par défaut (compte ce qui serait écrit) ; --ecrire pour écrire.
 *                 Recopie les images dans le stockage `communaute-fichiers`, insère les
 *                 messages (source = 'discord', identifiant Discord conservé : rejouer
 *                 l import ne crée aucun doublon), puis les réponses, puis les photos de
 *                 présentation dans les profils (sans écraser une photo changée dans l app).
 *   4. marquer-lu --ecrire   marque tout l historique comme lu pour chaque membre, sinon
 *                 chacun verrait des milliers de « non lus » à l ouverture.
 *
 * ── OÙ VONT LES DONNÉES ─────────────────────────────────────────────────────
 * ⛔ HORS DU DÉPÔT (il est public) : par défaut ~/Desktop/T360-discord-export.
 * L export contient les messages et photos des membres : il ne se commite jamais, ne se
 * partage pas, et se supprime une fois l import validé.
 *
 * ── LES SECRETS ─────────────────────────────────────────────────────────────
 * DISCORD_BOT_TOKEN, SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY se lisent dans
 * l environnement, jamais dans une commande visible ni dans un fichier du dépôt.
 *
 * Usage :
 *   node outils/import-discord.mjs exporter
 *   node outils/import-discord.mjs rapport
 *   node outils/import-discord.mjs importer            (à blanc)
 *   node outils/import-discord.mjs importer --ecrire
 *   node outils/import-discord.mjs marquer-lu --ecrire
 *   node outils/import-discord.mjs annuler --ecrire    (retire TOUT ce qui vient de Discord)
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const GUILD = process.env.DISCORD_GUILD_ID || '1060829081425412096';
const DOSSIER = process.env.T360_EXPORT_DISCORD || path.join(os.homedir(), 'Desktop', 'T360-discord-export');
const API = 'https://discord.com/api/v10';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const lireJson = (f, defaut) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return defaut; } };
const ecrireJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2)); };
const plusGrand = (a, b) => (BigInt(a) > BigInt(b) ? a : b);
const parId = (a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0);

/* ══ 1. L API DISCORD (avec le respect des limites de débit) ═══════════════ */
async function discord(chemin, { optionnel = false } = {}) {
  const jeton = process.env.DISCORD_BOT_TOKEN;
  if (!jeton) { console.error('  ⛔ DISCORD_BOT_TOKEN absent de l environnement.'); process.exit(1); }
  for (let essai = 0; essai < 8; essai++) {
    const r = await fetch(API + chemin, { headers: { Authorization: `Bot ${jeton}`, 'User-Agent': 'Trader360Import (journaltrader360.fr, 1.0)' } });
    if (r.status === 429) { const j = await r.json().catch(() => ({})); await pause(Math.ceil((j.retry_after || 1) * 1000) + 250); continue; }
    if (r.status >= 500) { await pause(1500 * (essai + 1)); continue; }
    if (!r.ok) {
      if (optionnel && (r.status === 403 || r.status === 404)) return null;
      throw new Error(`Discord ${r.status} sur ${chemin} : ${await r.text()}`);
    }
    // ⚠️ On ralentit AVANT d être bloqué : le seau restant est dans les en-têtes.
    if (r.headers.get('x-ratelimit-remaining') === '0') await pause(Math.ceil(parseFloat(r.headers.get('x-ratelimit-reset-after') || '1') * 1000) + 100);
    return r.json();
  }
  throw new Error(`Discord : trop de tentatives sur ${chemin}`);
}

/** Un message réduit à ce qui sert : ni jeton, ni métadonnées inutiles. */
export function compact(m) {
  return {
    id: m.id, channel_id: m.channel_id, type: m.type, timestamp: m.timestamp, edited: m.edited_timestamp || null,
    auteur: { id: m.author && m.author.id, nom: (m.author && (m.author.global_name || m.author.username)) || '', username: m.author && m.author.username, bot: !!(m.author && m.author.bot) },
    contenu: m.content || '', epingle: !!m.pinned,
    reponse_a: (m.message_reference && m.message_reference.message_id) || null,
    fil: (m.thread && m.thread.id) || null,
    mentions: (m.mentions || []).map((u) => ({ id: u.id, nom: u.global_name || u.username })),
    fichiers: (m.attachments || []).map((a) => ({ id: a.id, nom: a.filename, type: a.content_type || '', taille: a.size, url: a.url, l: a.width || null, h: a.height || null })),
    embeds: (m.embeds || []).filter((e) => e.url || e.title).map((e) => ({ titre: e.title || '', url: e.url || '', desc: (e.description || '').slice(0, 300) })),
  };
}

async function toutLeSalon(id, etat) {
  const f = path.join(DOSSIER, 'messages', `${id}.json`);
  const deja = lireJson(f, []);
  let apres = etat[id] || (deja.length ? deja[deja.length - 1].id : '0');
  let n = 0;
  for (;;) {
    const lot = await discord(`/channels/${id}/messages?limit=100&after=${apres}`, { optionnel: true });
    if (lot === null) return -1; // ⛔ 403/404 : le bot ne voit pas ce salon (ce n est PAS un salon vide)
    if (!lot.length) break;
    // ⚠️ Discord rend un lot « after » du plus récent au plus ancien : on retrie par identifiant.
    lot.sort(parId);
    for (const m of lot) deja.push(compact(m));
    apres = lot.reduce((a, m) => plusGrand(a, m.id), apres);
    n += lot.length;
    etat[id] = apres;
    ecrireJson(f, deja); ecrireJson(path.join(DOSSIER, 'etat.json'), etat);
    if (lot.length < 100) break;
  }
  return n;
}

/**
 * Les images, 6 à la fois, chacune limitée à 60 s, avec l avancement à l écran.
 * ⛔ 02/12 : la première version téléchargeait en silence et sans délai maximal : un
 * téléchargement bloqué gelait tout, et rien à l écran ne permettait de le voir.
 * Relancer « exporter » reprend : un fichier déjà présent n est jamais retéléchargé.
 * ⚠️ Les liens Discord expirent (~24 h) : si l export date, relance « exporter » pour en
 * obtenir de nouveaux… ce qui demande de relire les salons (--repartir).
 */
async function telechargerFichiers(messages) {
  const dossier = path.join(DOSSIER, 'fichiers');
  fs.mkdirSync(dossier, { recursive: true });
  const nomDe = (a) => path.join(dossier, `${a.id}-${a.nom.replace(/[^\w.\-]+/g, '_')}`);
  const tous = messages.flatMap((m) => m.fichiers);
  const aFaire = tous.filter((a) => a.taille <= 25 * 1024 * 1024 && !fs.existsSync(nomDe(a)));
  const ignores = tous.filter((a) => a.taille > 25 * 1024 * 1024).length;
  console.log(`  ${tous.length} fichiers au total, ${tous.length - aFaire.length - ignores} déjà là, ${aFaire.length} à télécharger${ignores ? `, ${ignores} trop lourds (nom gardé)` : ''}.`);
  let n = 0, echecs = 0, fait = 0;
  const un = async (a) => {
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), 60000);
    try {
      const r = await fetch(a.url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const tmp = nomDe(a) + '.part';
      fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
      fs.renameSync(tmp, nomDe(a)); // ⚠️ jamais un fichier à moitié écrit sous son vrai nom
      n++;
    } catch (e) { echecs++; console.warn(`    ⚠️ ${a.nom} non téléchargé (${e.name === 'AbortError' ? 'trop long, abandonné' : e.message})`); }
    finally {
      clearTimeout(minuteur); fait++;
      if (fait % 25 === 0 || fait === aFaire.length) console.log(`    ${fait}/${aFaire.length} fichiers`);
    }
  };
  const file = aFaire.slice();
  await Promise.all(Array.from({ length: 6 }, async () => { while (file.length) await un(file.shift()); }));
  if (echecs) console.log(`  ⚠️ ${echecs} échec(s) : relance « exporter », seuls les manquants seront retentés.`);
  return { n, ignores };
}

async function exporter() {
  // --repartir : on efface l export précédent (messages lus sans leur contenu, par exemple).
  if (process.argv.includes('--repartir')) {
    for (const x of ['messages', 'etat.json']) fs.rmSync(path.join(DOSSIER, x), { recursive: true, force: true });
    console.log('  Export précédent effacé (messages et état), on repart de zéro.');
  }
  fs.mkdirSync(DOSSIER, { recursive: true });
  console.log(`  Export vers ${DOSSIER} (hors du dépôt)`);
  const salons = await discord(`/guilds/${GUILD}/channels`);
  ecrireJson(path.join(DOSSIER, 'salons.json'), salons.map((c) => ({ id: c.id, nom: c.name, type: c.type, parent: c.parent_id, position: c.position, sujet: c.topic || '' })));
  const membres = [];
  let apres = '0';
  for (;;) { const lot = await discord(`/guilds/${GUILD}/members?limit=1000&after=${apres}`, { optionnel: true }); if (!lot || !lot.length) break; membres.push(...lot); apres = lot[lot.length - 1].user.id; if (lot.length < 1000) break; }
  ecrireJson(path.join(DOSSIER, 'membres.json'), membres.map((m) => ({ id: m.user.id, username: m.user.username, nom: m.user.global_name || m.user.username, surnom: m.nick || null, roles: m.roles, bot: !!m.user.bot, avatar: m.user.avatar ? `https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png?size=256` : null })));
  if (!membres.length) console.log('  ⚠️ Liste des membres vide : active « Server Members Intent » pour le bot si tu veux les surnoms.');

  // Les fils : actifs (une requête) et archivés (salon par salon, publics puis privés).
  const fils = new Map();
  const actifs = await discord(`/guilds/${GUILD}/threads/active`);
  (actifs.threads || []).forEach((t) => fils.set(t.id, t));
  const lisibles = salons.filter((c) => [0, 5, 15, 16].includes(c.type));
  for (const c of lisibles) for (const genre of ['public', 'private']) {
    let avant = null;
    for (;;) {
      const r = await discord(`/channels/${c.id}/threads/archived/${genre}?limit=100${avant ? `&before=${encodeURIComponent(avant)}` : ''}`, { optionnel: true });
      if (!r || !r.threads || !r.threads.length) break;
      r.threads.forEach((t) => fils.set(t.id, t));
      if (!r.has_more) break;
      avant = r.threads[r.threads.length - 1].thread_metadata.archive_timestamp;
    }
  }
  ecrireJson(path.join(DOSSIER, 'fils.json'), [...fils.values()].map((t) => ({ id: t.id, nom: t.name, parent: t.parent_id, proprio: t.owner_id, cree: t.thread_metadata && t.thread_metadata.create_timestamp, tags: t.applied_tags || [] })));

  const etat = lireJson(path.join(DOSSIER, 'etat.json'), {});
  // Le chat des salons vocaux (le salon des lives : ~57 500 messages « top », « biz », « ok ») n est
  // lu que sur demande : versé dans les salons, il noierait les échanges utiles.
  const vocaux = process.argv.includes('--avec-chat-live') ? salons.filter((c) => [2, 13].includes(c.type)).map((c) => ({ id: c.id, nom: '🔊 ' + c.name })) : [];
  const aLire = lisibles.filter((c) => c.type !== 15 && c.type !== 16).map((c) => ({ id: c.id, nom: '#' + c.name })).concat(vocaux)
    .concat([...fils.values()].map((t) => ({ id: t.id, nom: '  ↳ ' + t.name })));
  let total = 0;
  const interdits = [];
  for (const [i, s] of aLire.entries()) {
    const n = await toutLeSalon(s.id, etat);
    if (n < 0) { interdits.push(s.nom); console.log(`  [${String(i + 1).padStart(4)}/${aLire.length}] ${s.nom.slice(0, 50).padEnd(50)} ⛔ INVISIBLE POUR LE BOT`); continue; }
    total += n;
    console.log(`  [${String(i + 1).padStart(4)}/${aLire.length}] ${s.nom.slice(0, 50).padEnd(50)} +${n}`);
  }
  const salonsTexte = salons.filter((c) => [0, 5].includes(c.type)).length;
  const forums = salons.filter((c) => [15, 16].includes(c.type)).length;
  console.log(`\n  Serveur : ${salons.length} salons au total (${salonsTexte} texte, ${forums} forums), ${fils.size} fils.`);
  console.log(`  ${total} nouveaux messages lus.`);
  const tous = fs.readdirSync(path.join(DOSSIER, 'messages')).flatMap((f) => lireJson(path.join(DOSSIER, 'messages', f), []));
  // ⛔ LES DEUX ÉCHECS SILENCIEUX À ATTRAPER (02/12, premier export : 472 messages, 0 image) :
  //  1. sans « Message Content Intent », Discord rend les messages AVEC un contenu vide,
  //     sans pièce jointe ni lien : l export « réussit » et ne contient rien ;
  //  2. un salon réservé à des rôles rend 403 : il disparaît de l export sans erreur.
  const humains = tous.filter((m) => !m.auteur.bot && m.type === 0);
  const vides = humains.filter((m) => !m.contenu && !m.fichiers.length && !m.embeds.length).length;
  let arret = false;
  if (humains.length && vides / humains.length > 0.5) {
    console.log(`\n  ⛔ ${vides} messages sur ${humains.length} sont VIDES : le bot ne lit pas le contenu.`);
    console.log('     Portail Discord → ton application → onglet « Bot » → active « Message Content Intent »,');
    console.log('     enregistre, puis relance : node outils/import-discord.mjs exporter --repartir');
    arret = true;
  }
  if (interdits.length) {
    console.log(`\n  ⛔ ${interdits.length} salon(s) invisibles pour le bot (réservés à des rôles) :`);
    interdits.forEach((n) => console.log('     ' + n));
    console.log('     Donne au bot l accès à ces salons (ou un rôle qui les voit), puis relance : exporter');
  }
  if (arret) return;
  console.log('  Téléchargement des images…');
  const t = await telechargerFichiers(tous);
  console.log(`  ${t.n} fichiers téléchargés${t.ignores ? `, ${t.ignores} trop lourds ignorés (nom gardé)` : ''}.`);
  console.log('\n  ✅ Export terminé. Étape suivante : node outils/import-discord.mjs rapport');
}

/* ══ 2. LA CORRESPONDANCE ════════════════════════════════════════════════ */
const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Salon Discord → salon de l application, par mots clés du nom. null = non importé. */
/**
 * Les salons réels du serveur Trader 360 (rapport du 02/12/2026), relus un par un :
 * salon de l app ET onglet. Les mots clés génériques plus bas ne servent qu à un salon nouveau.
 */
const SALONS_CONNUS = [
  [/resultats session matin/, 'resultats', 'matin'], [/resultats session apres midi/, 'resultats', 'openus'], [/update trade/, 'resultats', 'maj'],
  [/plan 7h archives/, 'archives', 'plan7h'], [/retours et bug/, 'idees', 'retours'], [/boite a idees/, 'idees', null],
  [/evenements communautaires/, 'planning', 'evenements'], [/planning semaine/, 'planning', 'semaines'],
  [/annonces officielles/, 'annonces', 'officiel'], [/regles et annonces/, 'annonces', 'regles'],
  [/journal psycho/, 'mental', 'textes'], [/gestion emotions/, 'mental', 'echanges'], [/podium hebdo/, 'podiums', 'semaine'],
  [/code indicateur/, 'bibliotheque', 'indicateur'], [/checklist/, 'bibliotheque', null],
  [/crypto/, 'ecosysteme', 'crypto'], [/immobilier/, 'ecosysteme', 'immo'], [/voyages|expatriation/, 'ecosysteme', 'voyages'], [/multi revenus|bourse/, 'ecosysteme', 'revenus'],
  [/codes prop firms/, null, null], // les codes à jour sont sur l Accueil : d anciens codes induiraient en erreur
];
/** Un fil de forum dont le titre est un PLAN va aux Archives, quel que soit son forum (Nadir, 02/12). */
export function routeTitre(titre, forum) {
  const t = sansAccent(titre);
  if (!/^plan\b/.test(t)) return null;
  const f = sansAccent(forum || '');
  // « 7H-9H » et « 8H-9H » : l ancienne séance du matin, celle de 7h (scindée en 7H et 9H-11H en décembre).
  const onglet = /\b(7|8) ?h ?(9 ?h)?\b/.test(t) && !/\b9 ?h ?11 ?h\b/.test(t) ? 'plan7h'
    : /\b9 ?h\b/.test(t) ? 'plan9h'
    : /apres ?midi|\b1[45] ?h\b|^plan 1[45]\b|\bpm\b/.test(t) ? 'apresmidi'
    : /plan 7h/.test(f) ? 'plan7h' : /apres midi/.test(f) ? 'apresmidi' : null;
  return { salon: 'archives', onglet };
}
export function salonOngletPropose(nom) {
  const n = sansAccent(nom);
  for (const [re, salon, onglet] of SALONS_CONNUS) if (re.test(n)) return { salon, onglet };
  return { salon: salonPropose(nom), onglet: null };
}
export function salonPropose(nom) {
  const n = sansAccent(nom);
  const regles = [
    [/annonce|news|info officiel|regle|bienvenue|welcome/, 'annonces'], [/planning|agenda|evenement|webinaire|calendrier/, 'planning'],
    [/faq/, 'faq'], [/resultat|analyse|seance|recap|debrief|bilan/, 'resultats'], [/position|correction|corrige|trade du jour|mes trades|partage/, 'positions'],
    [/question|aide|entraide|support/, 'questions'], [/mental|psycho|emotion|mindset|journal psy/, 'mental'], [/piege|erreur/, 'pieges'],
    [/podium|classement|top/, 'podiums'], [/succes|payout|temoignage|victoire|win|evaluation|valide/, 'succes'],
    [/ressource|biblio|reel|livre|indicateur|outil|video|archive|plan 7h|formation/, 'bibliotheque'], [/presentation|presente/, 'presentations'],
    [/boutique|shop/, 'boutique'], [/ambassad|parrain|affili/, 'ambassadeurs'], [/crypto|immo|ecosysteme|business|entrepren|voyage/, 'ecosysteme'],
    [/idee|suggestion|feedback|bug/, 'idees'], [/staff|coach|equipe|admin|moderat|team/, 'equipe'], [/general|cafe|discussion|blabla|chat|detente|off topic/, 'cafe'],
  ];
  for (const [re, id] of regles) if (re.test(n)) return id;
  return null;
}
/**
 * Auteur Discord → compte du journal (relu sur le rapport du 02/12 : 14 / 108 seulement avec
 * la première version, qui n acceptait que le nom complet).
 * On compare des JETONS (prénom, nom) dans les deux sens, du plus sûr au moins sûr :
 *   exact     prénom + nom (dans les deux ordres), ou la partie locale de l email ;
 *   initiale  « Laurent T. »  → prénom + initiale du nom ;
 *   prefixe   « mikael.ris », « Kevin.der », « Caro.L » → début du prénom ET début du nom ;
 *   prenom    « Gwen », « Fouzia » → prénom seul, UNIQUEMENT s il est unique (à vérifier).
 * Entre plusieurs comptes possibles : le coach, puis un compte actif, jamais un compte de test.
 * ⛔ Deux comptes aussi probables l un que l autre → aucun choix : un faux rattachement
 * publierait les messages d un membre sous le nom d un autre.
 */
const jetons = (s) => sansAccent(s).replace(/\bt ?360\b/g, ' ').split(' ').filter((x) => x && !/^\d+$/.test(x));
// ⚠️ Un compte coach n est JAMAIS un compte de test (le vrai compte de Nadir a l adresse nkasmi59).
const estTest = (c) => !['coach', 'admin'].includes(c.role) && (/^(nadir[.\-_]|nkasmi|duez\.cloe|revoked-)/i.test(String(c.email || '')) || /^nadir[.\-]|^nkasmi/i.test(String(c.name || '')) || !c.name);
/** « lts » dans « letissier », « gvlt » dans « grosvalet » : les lettres dans l ordre, la 1re en tête. */
const abrege = (court, long) => { if (court.length < 2 || court[0] !== long[0]) return false; let i = 0; for (const ch of long) if (ch === court[i]) i++; return i === court.length; };
export function auteurPropose(a, comptes) {
  const candidats = comptes.filter((c) => c.name && !estTest(c));
  const essais = [a.surnom, a.nom, a.username].filter(Boolean);
  const ordre = (c) => (['coach', 'admin'].includes(c.role) ? 0 : c.status === 'revoked' ? 2 : 1);
  const choisir = (liste, sur) => {
    if (!liste.length) return null;
    const tri = liste.slice().sort((x, y) => ordre(x) - ordre(y));
    // Plusieurs comptes du même rang → ambigu, on ne choisit pas
    if (tri.length > 1 && ordre(tri[0]) === ordre(tri[1]) && tri[0].uuid !== tri[1].uuid) return null;
    return { user_id: tri[0].uuid, sur, compte: tri[0].name };
  };
  for (const [sur, test] of [
    ['exact', (d, c, nc) => (d.length >= 2 && nc.length >= 2 && d.slice(0, 2).every((x) => nc.includes(x))) || (d.join('').length >= 7 && sansAccent(String(c.email || '').split('@')[0]).replace(/ /g, '') === d.join(''))], // ⚠️ « nadir@… » égal à « nadir » ne prouve rien : 7 caractères au moins
    ['initiale', (d, c, nc) => d.length === 2 && d[1].length === 1 && nc.some((x, i) => x === d[0] && nc.some((y, j) => j !== i && y.startsWith(d[1])))],
    ['prefixe', (d, c, nc) => d.length >= 2 && d[0].length >= 3 && d[1].length >= 1 && nc.some((x, i) => (x.startsWith(d[0]) || d[0].startsWith(x)) && x.length >= 3 && nc.some((y, j) => j !== i && y.startsWith(d[1])))],
    ['abrege', (d, c, nc) => d.length === 2 && d[1].length >= 2 && nc.some((x, i) => x === d[0] && nc.some((y, j) => j !== i && abrege(d[1], y)))],
    ['email', (d, c) => d.length >= 2 && d.join('').length >= 5 && sansAccent(String(c.email || '').split('@')[0]).replace(/ /g, '').startsWith(d.join(''))],
    ['prenom', (d, c, nc) => d.length === 1 && d[0].length >= 3 && nc.includes(d[0])],
  ]) {
    for (const e of essais) {
      const d = jetons(e);
      if (!d.length) continue;
      const r = choisir(candidats.filter((c) => test(d, c, jetons(c.name))), sur);
      if (r) return r;
    }
  }
  return null;
}
/**
 * Les rattachements DÉCIDÉS par Nadir (02/12/2026), prioritaires sur toute déduction :
 *  - « Nadir-T360 » = le compte journal de Nadir, Nadir Kasmi (adresse nkasmi59), rôle coach.
 *    ⛔ Pas « Coach Principal » (clubtrader360) : ce compte ne sert qu à la vue coach.
 *  - « Guillaume T360 » = un ANCIEN coach, sans compte : ses réponses restent des réponses de
 *    coach (elles résolvent les questions de l époque), son nom dit qu il ne l est plus.
 * Clé : le nom Discord sans accent ni symbole ; email : la partie avant @ du compte visé.
 */
export const CORRECTIONS_AUTEURS = {
  'nadir t360': { email: 'nkasmi59', coach: true },
  'guillaume t360': { nom: 'Guillaume (ancien coach)', user_id: null, coach: true },
};
/**
 * Rattachements par IDENTIFIANT Discord, relus sur le rapport du 02/12 (identifiant et adresse
 * concordent sans ambiguïté). L adresse est COMPLÈTE : deux comptes ont « contact@ ».
 */
export const CORRECTIONS_IDENTIFIANTS = {
  patricksanca: 'patricksancarlos@yahoo.fr', etienneg_: 'etienne.grellier96@gmail.com', 'freddy.f23': 'freddyfaustin7@gmail.com',
  lauraplgn: 'laupel02@gmail.com', '.alex_jvr': 'jover.alexandre@gmail.com', paulmich85: 'paulmicheno7@gmail.com',
  juliengele: 'juliengele.crypto@gmail.com', benjam1laurent: 'benjamin.laurent11@gmail.com', yoannr6350: 'contact@clovacom.com',
  kevinp3779: 'babesalon.paris@gmail.com', faizouu: 'faiza.mhadji@gmail.com',
  // Confirmés par Nadir le 02/12 : une seule Pauline, une seule Justine, un seul Damien au journal.
  pauline1283: 'mazurierpauline@yahoo.fr', kaylo0325: 'greenharmonybyju@gmail.com',
  npsalex: 'alexdelarose@gmail.com', damien_71403: 'damien.becot@gmail.com',
  // ⛔ Les deux Philippe ne sont PAS tranchés : l un des deux est PROBST (cryptophil2024), on ne
  // sait pas lequel. Aucun rattachement plutôt qu un faux : ils se relieront eux-mêmes par Discord.
  philippe2307: 'philippe.bruno83400@gmail.com', // confirmé par Nadir (02/12) : Philippe23 = Philippe Bruno
  philippe31270_2162: 'cryptophil2024@gmail.com', // confirmé par Nadir (02/12) : Philippe31270 = Philippe Roland Probst
  // « Quentin.C » : deux Quentin C. au journal (Chapeaux, Chaulier), Nadir n est pas sûr (02/12) → non tranché.
  'quentin.c0307_8485': 'aucun',
  // « Soubida » : Florian, plus membre. Son nom Discord reste.
  soubida: 'aucun',
};
export function correctionAuteur(nomDiscord, comptes, identifiant) {
  const parId = identifiant && CORRECTIONS_IDENTIFIANTS[String(identifiant).toLowerCase()];
  if (parId === 'aucun') return { nom: nomDiscord, user_id: null, compte: null, sur: 'decide', coach: false, manuel: true };
  if (parId) {
    const compte = comptes.find((x) => String(x.email || '').toLowerCase() === parId);
    if (compte) return { nom: nomDiscord, user_id: compte.uuid, compte: compte.name, sur: 'decide', coach: ['coach', 'admin'].includes(compte.role), manuel: true };
  }
  const k = sansAccent(nomDiscord);
  const c = CORRECTIONS_AUTEURS[k];
  if (!c) return null;
  const compte = c.email ? comptes.find((x) => String(x.email || '').split('@')[0].toLowerCase() === c.email) : null;
  return { nom: c.nom || nomDiscord, user_id: compte ? compte.uuid : (c.user_id ?? null), compte: compte ? compte.name : null, sur: 'decide', coach: !!c.coach, manuel: true };
}
/** Les choix faits à la main dans auteurs.csv : { discord_id: email | 'aucun' }. */
function lireChoix(f) {
  if (!fs.existsSync(f)) return {};
  const txt = fs.readFileSync(f, 'utf8').replace(/^﻿/, '');
  const sep = txt.split('\n')[0].includes(';') ? ';' : ',';
  const cell = (l) => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
  const [tete, ...lignes] = txt.split(/\r?\n/).filter(Boolean).map(cell);
  const iId = tete.indexOf('discord_id'), iCh = tete.indexOf('email_choisi');
  const res = {};
  for (const l of lignes) if (l[iId] && l[iCh]) res[l[iId]] = l[iCh];
  return res;
}
/** Pour un auteur sans compte : les 3 comptes qui lui ressemblent le plus (prénom commun, lettres, chiffres). */
export function candidatsProches(a, comptes) {
  const essais = [a.surnom, a.nom, a.username].filter(Boolean).map((x) => jetons(x));
  const chiffres = [a.surnom, a.nom, a.username].join(' ').match(/\d{2,}/g) || [];
  const note = (c) => {
    const nc = jetons(c.name); const local = sansAccent(String(c.email || '').split('@')[0]);
    let n = 0;
    for (const d of essais) for (const x of d) { if (x.length >= 3 && nc.includes(x)) n += 3; else if (x.length >= 3 && nc.some((y) => y.startsWith(x) || x.startsWith(y))) n += 2; if (x.length >= 4 && local.includes(x)) n += 2; }
    for (const ch of chiffres) if (String(c.email || '').includes(ch)) n += 3;
    return n;
  };
  return comptes.filter((c) => c.name && !estTest(c)).map((c) => ({ c, n: note(c) })).filter((x) => x.n >= 3).sort((x, y) => y.n - x.n).slice(0, 3).map((x) => x.c);
}
/** Les comptes d équipe : « Nadir-T360 », « Emmanuel - T360 », « Guillaume T360 ». */
export const estCoachDiscord = (nom) => /\bt ?360\b/i.test(sansAccent(nom));

async function supabase(chemin, opts = {}) {
  const URL_SB = process.env.SUPABASE_URL, CLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!URL_SB || !CLE) { console.error('  ⛔ SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY absente (jamais dans une commande visible).'); process.exit(1); }
  const r = await fetch(`${URL_SB}${chemin}`, { ...opts, headers: { apikey: CLE, Authorization: `Bearer ${CLE}`, ...(opts.json !== false ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) } });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}

function charger() {
  const salons = lireJson(path.join(DOSSIER, 'salons.json'), null);
  if (!salons) { console.error(`  ⛔ Aucun export dans ${DOSSIER}. Lance d abord : exporter`); process.exit(1); }
  const fils = lireJson(path.join(DOSSIER, 'fils.json'), []);
  const membres = lireJson(path.join(DOSSIER, 'membres.json'), []);
  const parSalon = {};
  for (const f of fs.readdirSync(path.join(DOSSIER, 'messages'))) parSalon[f.replace('.json', '')] = lireJson(path.join(DOSSIER, 'messages', f), []);
  return { salons, fils, membres, parSalon };
}

async function rapport() {
  const { salons, fils, membres, parSalon } = charger();
  const comptes = await supabase('/rest/v1/users?select=uuid,name,email,role,status');
  const corr = lireJson(path.join(DOSSIER, 'correspondances.json'), { salons: {}, auteurs: {} });
  const nomSalon = (id) => (salons.find((c) => c.id === id) || {}).nom || id;
  const racine = (id) => { const f = fils.find((t) => t.id === id); return f ? f.parent : id; };
  // Volumes par salon Discord (fils rattachés à leur salon parent)
  const volumes = {};
  const auteurs = {};
  for (const [id, ms] of Object.entries(parSalon)) {
    const r = racine(id);
    volumes[r] = volumes[r] || { n: 0, du: null, au: null };
    for (const m of ms) {
      if (m.auteur.bot || ![0, 19, 20, 21].includes(m.type)) continue;
      volumes[r].n++;
      volumes[r].du = volumes[r].du && volumes[r].du < m.timestamp ? volumes[r].du : m.timestamp;
      volumes[r].au = volumes[r].au && volumes[r].au > m.timestamp ? volumes[r].au : m.timestamp;
      const a = auteurs[m.auteur.id] = auteurs[m.auteur.id] || { nom: m.auteur.nom, username: m.auteur.username, n: 0 };
      a.n++;
    }
  }
  console.log('\n  SALONS DISCORD → SALONS DE L APPLICATION\n');
  // ⚠️ Un salon qui n a que des messages de bots a un volume à 0 et pas de dates : on le saute.
  for (const c of salons.filter((x) => volumes[x.id] && volumes[x.id].n > 0).sort((a, b) => volumes[b.id].n - volumes[a.id].n)) {
    const prop = corr.salons[c.id] || { nom: '#' + c.nom, ...salonOngletPropose(c.nom) };
    corr.salons[c.id] = prop;
    console.log(`  ${('#' + c.nom).slice(0, 34).padEnd(34)} ${String(volumes[c.id].n).padStart(6)} msg  ${volumes[c.id].du.slice(0, 10)} → ${volumes[c.id].au.slice(0, 10)}   ⇒ ${prop.salon ? prop.salon + (prop.onglet ? ' › ' + prop.onglet : '') : '⛔ NON IMPORTÉ'}`);
  }
  // Les fils « Plan … » partent aux Archives, d où qu ils viennent
  const plans = fils.filter((t) => routeTitre(t.nom, nomSalon(t.parent)) && (parSalon[t.id] || []).length);
  console.log(`\n  FILS « PLAN » → 🗂️ ARCHIVES DES PLANS : ${plans.length}`);
  plans.forEach((t) => { const r = routeTitre(t.nom, nomSalon(t.parent)); console.log(`    ${t.nom.slice(0, 50).padEnd(50)} (forum #${nomSalon(t.parent)})  ⇒ ${r.onglet || 'sans onglet'}`); });
  // LE TABLEAU À REMPLIR À LA MAIN (demande de Nadir, 02/12) : auteurs.csv dans le dossier
  // d export, avec l adresse du compte proposé et, pour les autres, les comptes possibles.
  // La colonne « email_choisi » (adresse complète, ou « aucun ») l emporte sur tout le reste.
  const csvF = path.join(DOSSIER, 'auteurs.csv');
  const choix = lireChoix(csvF);
  const loc = (c) => String(c.email || '');
  console.log('\n  AUTEURS DISCORD → COMPTES DU JOURNAL\n');
  let trouves = 0;
  const lignesCsv = [['discord_id', 'nom_discord', 'identifiant_discord', 'messages', 'compte_propose', 'email_propose', 'certitude', 'comptes_possibles', 'email_choisi']];
  for (const [id, a] of Object.entries(auteurs).sort((x, y) => y[1].n - x[1].n)) {
    const mb = membres.find((m) => m.id === id) || {};
    const nomD = mb.surnom || a.nom;
    let prop = correctionAuteur(nomD, comptes, a.username) || (() => { const p = auteurPropose({ nom: a.nom, username: a.username, surnom: mb.surnom }, comptes); const c = p && comptes.find((x) => x.uuid === p.user_id); return { nom: nomD, user_id: p ? p.user_id : null, compte: p ? p.compte : null, sur: p ? p.sur : null, coach: !!(c && ['coach', 'admin'].includes(c.role)) || estCoachDiscord(nomD) }; })();
    const ch = choix[id];
    if (ch) {
      if (/^aucun$/i.test(ch)) prop = { ...prop, user_id: null, compte: null, sur: 'manuel', manuel: true };
      else { const c = comptes.find((x) => loc(x).toLowerCase() === ch.toLowerCase()); if (c) prop = { ...prop, user_id: c.uuid, compte: c.name, sur: 'manuel', manuel: true, coach: prop.coach || ['coach', 'admin'].includes(c.role) }; else console.log(`  ⚠️ ${nomD} : « ${ch} » n est l adresse d aucun compte du journal, choix ignoré.`); }
    }
    corr.auteurs[id] = prop;
    if (prop.user_id) trouves++;
    const compte = prop.user_id && comptes.find((x) => x.uuid === prop.user_id);
    const possibles = prop.user_id ? [] : candidatsProches({ nom: a.nom, username: a.username, surnom: mb.surnom }, comptes);
    const doute = ['prefixe', 'prenom', 'abrege', 'email'].includes(prop.sur);
    console.log(`  ${String(a.n).padStart(6)}  ${String(prop.nom).slice(0, 26).padEnd(26)} ${String(a.username || '').slice(0, 18).padEnd(18)} ⇒ ${compte ? `${compte.name} <${loc(compte)}>${doute ? `  (${({ prenom: 'prénom seul', prefixe: 'début du nom', abrege: 'nom abrégé', email: 'début de l email' })[prop.sur]}, à vérifier)` : prop.sur === 'manuel' ? '  (ton choix)' : ''}` : `— sans compte${possibles.length ? `   ? ${possibles.map((c) => `${c.name} <${loc(c)}>`).join(' · ')}` : ''}`}${prop.coach ? '  [coach]' : ''}`);
    lignesCsv.push([id, nomD, a.username || '', a.n, compte ? compte.name : '', compte ? loc(compte) : '', prop.sur || '', possibles.map((c) => `${c.name} <${loc(c)}>`).join(' | '), ch || '']);
  }
  ecrireJson(path.join(DOSSIER, 'correspondances.json'), corr);
  fs.writeFileSync(csvF, '﻿' + lignesCsv.map((l) => l.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n'));
  console.log(`\n  ${Object.keys(auteurs).length} auteurs, ${trouves} reliés à un compte du journal.`);
  console.log(`  📄 Le tableau complet (adresses, comptes possibles) : ${csvF}`);
  console.log('     Ouvre-le dans Numbers ou Excel, remplis « email_choisi » (adresse du compte, ou « aucun »),');
  console.log('     enregistre au même format (CSV), puis relance : rapport. Ton choix l emporte sur la déduction.');
  console.log(`  ✍️  Relis et corrige ${path.join(DOSSIER, 'correspondances.json')} (salon: null = non importé).`);
  console.log('  ⛔ RIEN N A ÉTÉ ÉCRIT EN BASE. Étape suivante : node outils/import-discord.mjs importer (à blanc)');
}

/* ══ 3. LA TRANSFORMATION (pure, éprouvée par le banc) ═════════════════════ */
/** Le texte Discord rendu lisible dans l app : mentions, salons, émojis personnalisés. */
export function texteDiscord(m, nomsParId, salonsParId) {
  return String(m.contenu || '')
    .replace(/<@!?(\d+)>/g, (_, id) => '@' + (nomsParId[id] || (m.mentions.find((x) => x.id === id) || {}).nom || 'membre'))
    .replace(/<@&\d+>/g, '@rôle')
    .replace(/<#(\d+)>/g, (_, id) => '#' + (salonsParId[id] || 'salon'))
    .replace(/<a?:(\w+):\d+>/g, ':$1:')
    .replace(/<t:(\d+)(:\w)?>/g, (_, s) => new Date(+s * 1000).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }))
    .slice(0, 4000);
}
/** Le nom affiché : « Prénom N. » quand le compte est connu, sinon le nom Discord. */
export function nomAffiche(nom) {
  const n = String(nom || '').trim();
  if (!n) return 'Membre';
  const mots = n.split(/\s+/);
  return mots.length > 1 ? `${mots[0].charAt(0).toUpperCase()}${mots[0].slice(1).toLowerCase()} ${mots[1].charAt(0).toUpperCase()}.` : n;
}
/**
 * Les lignes à insérer. Règles :
 *  - un salon texte : chaque message est un message ; une réponse Discord devient une réponse
 *    au message racine du fil (l app n a qu un niveau de réponse) ;
 *  - un fil né d un message : ses messages deviennent les réponses de ce message ;
 *  - un forum (présentations, pièges…) : chaque fil devient UN message (titre du fil en
 *    première ligne + premier message), les messages suivants en sont les réponses.
 */
export function construire({ salons, fils, parSalon, corr, comptes }) {
  const salonsParId = Object.fromEntries(salons.map((c) => [c.id, c.nom]));
  const nomsParId = Object.fromEntries(Object.entries(corr.auteurs).map(([id, a]) => [id, a.nom]));
  const filsParId = Object.fromEntries(fils.map((t) => [t.id, t]));
  const typeDe = (id) => (salons.find((c) => c.id === id) || {}).type;
  const lignes = [];
  const inseres = new Set(); // ⚠️ un Set : 64 000 messages, une recherche linéaire par réponse serait quadratique
  const racineDe = {}; // discord id → discord id du message racine
  const auteur = (m) => {
    const a = corr.auteurs[m.auteur.id] || {};
    const c = a.user_id && comptes.find((x) => x.uuid === a.user_id);
    return { user_id: a.user_id || null, auteur_nom: c ? nomAffiche(c.name) : (a.sur === 'decide' ? a.nom : nomAffiche(a.nom || m.auteur.nom)), auteur_role: a.coach ? 'coach' : 'membre', auteur_discord: m.auteur.id };
  };
  const ligne = (m, salon, onglet, parent, prefixe) => {
    const contenu = ((prefixe ? prefixe + '\n' : '') + texteDiscord(m, nomsParId, salonsParId)).slice(0, 4000);
    const images = m.fichiers.filter((f) => /^image\//.test(f.type));
    const autres = m.fichiers.filter((f) => !/^image\//.test(f.type));
    const piece = images.length || autres.length || m.embeds.length ? { discord: true, images: images.map((f) => f.id), fichiers: autres.map((f) => ({ id: f.id, nom: f.nom })), liens: m.embeds.map((e) => ({ titre: e.titre, url: e.url })) } : null;
    if (!contenu.trim() && !piece) return null;
    return { discord_id: m.id, salon_id: salon, onglet: onglet || null, parent_discord: parent, contenu, piece, epingle: !!m.epingle && !parent, created_at: m.timestamp, edited_at: m.edited, source: 'discord', ...auteur(m) };
  };
  const utile = (m) => !m.auteur.bot && [0, 19, 20, 21].includes(m.type);
  // 1) Salons texte (et leurs fils nés d un message)
  for (const [cid, c] of Object.entries(corr.salons)) {
    if (!c.salon) continue;
    if (typeDe(cid) === 15 || typeDe(cid) === 16) continue; // forums plus bas
    for (const m of (parSalon[cid] || []).filter(utile)) {
      const parentDiscord = m.reponse_a ? (racineDe[m.reponse_a] || m.reponse_a) : null;
      const l = ligne(m, c.salon, c.onglet, parentDiscord && inseres.has(parentDiscord) ? parentDiscord : null);
      if (!l) continue;
      lignes.push(l); inseres.add(l.discord_id);
      racineDe[m.id] = l.parent_discord || m.id;
      if (m.fil && parSalon[m.fil]) for (const r of parSalon[m.fil].filter(utile)) { const lr = ligne(r, c.salon, null, m.id); if (lr) lignes.push(lr); racineDe[r.id] = m.id; }
    }
  }
  // 2) Forums : un fil = un message
  for (const t of fils) {
    const c0 = corr.salons[t.parent];
    if (!(typeDe(t.parent) === 15 || typeDe(t.parent) === 16)) continue;
    const c = routeTitre(t.nom, (salons.find((x) => x.id === t.parent) || {}).nom) || c0;
    if (!c || !c.salon) continue;
    const ms = (parSalon[t.id] || []).filter(utile);
    if (!ms.length) continue;
    const [premier, ...suite] = ms;
    const l = ligne(premier, c.salon, c.onglet, null, t.nom);
    if (!l) continue;
    l.discord_id = premier.id;
    lignes.push(l);
    for (const r of suite) { const lr = ligne(r, c.salon, null, premier.id); if (lr) lignes.push(lr); }
  }
  // Les fils nés d un message déjà rattachés ne doivent pas apparaître deux fois
  const vus = new Set();
  return lignes.filter((l) => (vus.has(l.discord_id) ? false : (vus.add(l.discord_id), true)));
}

/* ══ 4. L ÉCRITURE ══════════════════════════════════════════════════════ */
async function televerser(idFichier) {
  const f = fs.readdirSync(path.join(DOSSIER, 'fichiers')).find((x) => x.startsWith(idFichier + '-'));
  if (!f) return null;
  const ext = (f.split('.').pop() || 'bin').toLowerCase();
  const chemin = `discord/${idFichier}.${ext}`;
  const URL_SB = process.env.SUPABASE_URL, CLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const types = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf', mp4: 'video/mp4', mov: 'video/quicktime' };
  const ctrl = new AbortController(); const minuteur = setTimeout(() => ctrl.abort(), 120000); // un envoi bloqué ne gèle plus tout
  const r = await fetch(`${URL_SB}/storage/v1/object/communaute-fichiers/${chemin}`, { signal: ctrl.signal, method: 'POST', headers: { apikey: CLE, Authorization: `Bearer ${CLE}`, 'Content-Type': types[ext] || 'application/octet-stream', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' }, body: fs.readFileSync(path.join(DOSSIER, 'fichiers', f)) });
  clearTimeout(minuteur);
  if (!r.ok) throw new Error(`stockage ${r.status} ${await r.text()}`);
  return `${URL_SB}/storage/v1/object/public/communaute-fichiers/${chemin}`;
}

/** Les noms déjà présents dans communaute-fichiers/discord (pour la reprise). */
async function dejaDansLeStockage() {
  const noms = [];
  for (let offset = 0; ; offset += 1000) {
    const lot = await supabase('/storage/v1/object/list/communaute-fichiers', { method: 'POST', body: JSON.stringify({ prefix: 'discord/', limit: 1000, offset }) });
    (lot || []).forEach((x) => noms.push(x.name));
    if (!lot || lot.length < 1000) break;
  }
  return noms;
}

/** La borne du rattrapage : la date du dernier message de CET EXPORT déjà présent en base.
 *  ⛔ 16/12 : la borne était « le dernier message source = discord en base ». Or d autres outils
 *  écrivent aussi des lignes marquées discord (les reels, le 15/12 à 20h05) : la borne sautait au
 *  15/12, et les 27 messages postés sur Discord entre le 4 et le 15 décembre étaient sautés en
 *  silence (« 0 nouveau »). Seuls comptent maintenant les identifiants Discord de l export. */
async function borneRattrapage(lignes) {
  if (opts.includes('--tout')) return null;
  const ids = new Set(lignes.map((l) => l.discord_id));
  const enBase = new Set();
  for (let de = 0; ; de += 1000) {
    const lot = await supabase(`/rest/v1/communaute_messages?select=discord_id&discord_id=not.is.null&order=discord_id&offset=${de}&limit=1000`);
    lot.forEach((x) => { if (ids.has(x.discord_id)) enBase.add(x.discord_id); });
    if (lot.length < 1000) break;
  }
  let max = null;
  lignes.forEach((l) => { if (enBase.has(l.discord_id)) { const t = new Date(l.created_at).getTime(); if (max === null || t > max) max = t; } });
  return max;
}

async function importer(ecrire) {
  const d = charger();
  const corr = lireJson(path.join(DOSSIER, 'correspondances.json'), null);
  if (!corr) { console.error('  ⛔ correspondances.json absent : lance d abord « rapport ».'); process.exit(1); }
  const comptes = await supabase('/rest/v1/users?select=uuid,name,email,role');
  const lignes = construire({ ...d, corr, comptes });
  const parSalonApp = {};
  lignes.forEach((l) => { parSalonApp[l.salon_id] = (parSalonApp[l.salon_id] || 0) + 1; });
  console.log('\n  CE QUI SERAIT ÉCRIT\n');
  Object.entries(parSalonApp).sort((a, b) => b[1] - a[1]).forEach(([s, n]) => console.log(`  ${s.padEnd(16)} ${String(n).padStart(6)}`));
  console.log(`  ${'TOTAL'.padEnd(16)} ${String(lignes.length).padStart(6)}  (dont ${lignes.filter((l) => l.parent_discord).length} réponses, ${lignes.filter((l) => !l.user_id).length} d auteurs sans compte)`);
  if (!ecrire) {
    const b = await borneRattrapage(lignes);
    const nouveaux = b === null ? lignes : lignes.filter((l) => new Date(l.created_at).getTime() > b);
    const parS = {}; nouveaux.forEach((l) => { const k = l.salon_id + (l.onglet ? '/' + l.onglet : ''); parS[k] = (parS[k] || 0) + 1; });
    console.log(`\n  NOUVEAUX DEPUIS LE DERNIER IMPORT${b ? ` (${new Date(b).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })})` : ''} : ${nouveaux.length}`);
    Object.entries(parS).sort((x, y) => y[1] - x[1]).forEach(([k, n]) => console.log(`  ${k.padEnd(24)} ${String(n).padStart(6)}`));
    console.log(`  dont ${nouveaux.filter((l) => !l.user_id).length} d auteurs sans compte`);
    console.log('\n  ⛔ À BLANC : rien n est écrit. Pour écrire : importer --ecrire');
    return;
  }

  // Déjà importés (rejouer ne double rien)
  const existants = new Map();
  for (let de = 0; ; de += 1000) {
    const lot = await supabase(`/rest/v1/communaute_messages?select=id,discord_id&discord_id=not.is.null&order=discord_id&offset=${de}&limit=1000`);
    lot.forEach((x) => existants.set(x.discord_id, x.id));
    if (lot.length < 1000) break;
  }
  // ⛔ 04/12 (import de rattrapage) : SEULEMENT ce qui est postérieur au dernier message Discord
  // déjà en base. Depuis le premier import, la base a été réorganisée (archives rattachées aux
  // résultats, fils des succès, FAQ, pièges…) et des messages ont pu être retirés : sans cette
  // borne, l import les ferait réapparaître. « --tout » lève la borne (premier import uniquement).
  const borne = await borneRattrapage(lignes);
  const aFaire = lignes.filter((l) => !existants.has(l.discord_id) && (borne === null || new Date(l.created_at).getTime() > borne));
  console.log(`\n  ${existants.size} déjà en base, ${aFaire.length} à écrire${borne ? ` (postérieurs au ${new Date(borne).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })})` : ''}. Recopie des fichiers…`);
  const urls = {};
  const idsFichiers = [...new Set(aFaire.flatMap((l) => (l.piece ? l.piece.images.concat(l.piece.fichiers.map((x) => x.id)) : [])))];
  // ⚠️ Reprise (02/12 : un premier passage s est arrêté à 400 fichiers) : ce qui est déjà dans le
  // stockage n est PAS renvoyé, son adresse est reconstruite. 4 envois en parallèle.
  const deja = await dejaDansLeStockage();
  const URL_SB = process.env.SUPABASE_URL;
  const publique = (nom) => `${URL_SB}/storage/v1/object/public/communaute-fichiers/discord/${nom}`;
  const reste = [];
  for (const id of idsFichiers) { const n = deja.find((x) => x.startsWith(id + '.')); if (n) urls[id] = publique(n); else reste.push(id); }
  console.log(`  ${idsFichiers.length - reste.length} déjà dans le stockage, ${reste.length} à envoyer.`);
  let fait = 0;
  const file = reste.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { while (file.length) { const id = file.shift(); try { urls[id] = await televerser(id); } catch (e) { console.warn(`    ⚠️ ${id} : ${e.message}`); } fait++; if (fait % 50 === 0 || fait === reste.length) console.log(`    ${fait}/${reste.length} fichiers`); } }));
  const finir = (l) => {
    const { parent_discord, ...x } = l;
    if (x.piece) x.piece = { discord: true, images: x.piece.images.map((id) => urls[id]).filter(Boolean), fichiers: x.piece.fichiers.map((f) => ({ nom: f.nom, url: urls[f.id] || null })), liens: x.piece.liens };
    if (x.piece && !x.piece.images.length && !x.piece.fichiers.length && !x.piece.liens.length) x.piece = null;
    // ⛔ La base refuse une pièce jointe de plus de 4 000 octets (contrainte communaute_piece_taille) :
    // un seul message trop chargé ferait échouer tout son lot de 500. On réduit d abord les liens.
    while (x.piece && JSON.stringify(x.piece).length > 3500 && (x.piece.liens.length || x.piece.fichiers.length > 1 || x.piece.images.length > 1)) {
      if (x.piece.liens.length) x.piece.liens.pop(); else if (x.piece.fichiers.length > 1) x.piece.fichiers.pop(); else x.piece.images.pop();
    }
    if (!x.contenu.trim() && !x.piece) x.contenu = '(pièce jointe non récupérée)';
    return x;
  };
  // Les racines d abord, puis les réponses (il faut l identifiant du parent).
  const ecrireLot = async (lot) => { for (let i = 0; i < lot.length; i += 500) { const res = await supabase('/rest/v1/communaute_messages?select=id,discord_id', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(lot.slice(i, i + 500)) }); res.forEach((x) => existants.set(x.discord_id, x.id)); console.log(`    ${Math.min(i + 500, lot.length)}/${lot.length}`); } };
  await ecrireLot(aFaire.filter((l) => !l.parent_discord).map(finir));
  await ecrireLot(aFaire.filter((l) => l.parent_discord).map((l) => ({ ...finir(l), parent_id: existants.get(l.parent_discord) || null })));

  // Les photos de présentation → profils (sans écraser une photo choisie dans l app)
  const profils = await supabase('/rest/v1/profils?select=user_id,photo_source');
  const choisies = new Set(profils.filter((p) => p.photo_source === 'app').map((p) => p.user_id));
  let photos = 0;
  // 04/12 : seulement les NOUVELLES présentations (les autres photos sont déjà en place, et un
  // membre a pu en changer depuis).
  for (const l of aFaire.filter((x) => x.salon_id === 'presentations' && !x.parent_discord && x.user_id && x.piece && x.piece.images.length)) {
    if (choisies.has(l.user_id)) continue;
    const url = urls[l.piece.images[0]] || await televerser(l.piece.images[0]).catch(() => null);
    if (!url) continue;
    await supabase('/rest/v1/profils?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: l.user_id, photo_url: url, photo_source: 'discord', discord_id: l.auteur_discord }) });
    photos++;
  }
  console.log(`\n  ✅ Import écrit. ${photos} photos de présentation reprises dans les profils.`);
  console.log(borne ? '  ⛔ Import de rattrapage : NE PAS lancer « marquer-lu » (il effacerait les « non lus » des membres).' : '  Dernière étape : node outils/import-discord.mjs marquer-lu --ecrire');
}

async function marquerLu(ecrire) {
  const membres = await supabase('/rest/v1/users?select=uuid&role=in.(student,coach,admin)');
  const salons = await supabase('/rest/v1/communaute_salons?select=id');
  const lignes = membres.flatMap((m) => salons.map((s) => ({ user_id: m.uuid, salon_id: s.id, lu_a: new Date().toISOString() })));
  console.log(`  ${lignes.length} lectures (${membres.length} comptes × ${salons.length} salons).`);
  if (!ecrire) { console.log('  ⛔ À BLANC. Ajoute --ecrire.'); return; }
  for (let i = 0; i < lignes.length; i += 1000) await supabase('/rest/v1/communaute_lectures?on_conflict=user_id,salon_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(lignes.slice(i, i + 1000)) });
  console.log('  ✅ Tout l historique est marqué comme lu.');
}

async function annuler(ecrire) {
  const n = await supabase('/rest/v1/communaute_messages?select=id&source=eq.discord', { headers: { Prefer: 'count=exact', Range: '0-0' } });
  console.log(`  Messages venus de Discord en base : voir le compte ci-dessus (${Array.isArray(n) ? 'lu' : '?'}).`);
  if (!ecrire) { console.log('  ⛔ À BLANC. « annuler --ecrire » retire TOUS les messages importés de Discord (les messages écrits dans l app restent).'); return; }
  await supabase('/rest/v1/communaute_messages?source=eq.discord&parent_id=not.is.null', { method: 'DELETE' });
  await supabase('/rest/v1/communaute_messages?source=eq.discord', { method: 'DELETE' });
  await supabase('/rest/v1/profils?photo_source=eq.discord', { method: 'PATCH', body: JSON.stringify({ photo_url: null, photo_source: null }) });
  console.log('  ✅ Import Discord retiré.');
}

const [etape, ...opts] = process.argv.slice(2);
const ecrire = opts.includes('--ecrire');
const estPrincipal = import.meta.url === `file://${process.argv[1]}`;
if (estPrincipal) {
  // ⛔ 02/12 : un passage s est arrêté sans un mot. Désormais, toute sortie anormale se dit.
  process.on('unhandledRejection', (e) => { console.error('\n  ⛔ Erreur non rattrapée :', e && (e.stack || e.message || e)); process.exit(1); });
  process.on('uncaughtException', (e) => { console.error('\n  ⛔ Exception :', e && (e.stack || e.message || e)); process.exit(1); });
  let fini = false;
  process.on('exit', (code) => { if (!fini && code === 0) console.error('\n  ⚠️ Le script s est arrêté avant la fin (sans erreur signalée). Relance la même commande : il reprend.'); });
  const etapes = { exporter, rapport, importer: () => importer(ecrire), 'marquer-lu': () => marquerLu(ecrire), annuler: () => annuler(ecrire) };
  if (!etapes[etape]) { console.log('  Usage : node outils/import-discord.mjs exporter | rapport | importer [--ecrire] | marquer-lu [--ecrire] | annuler [--ecrire]'); process.exit(1); }
  etapes[etape]().then(() => { fini = true; }).catch((e) => { console.error('\n  ⛔', e.message); process.exit(1); });
}
