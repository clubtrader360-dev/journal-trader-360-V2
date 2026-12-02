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
    if (!lot || !lot.length) break;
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

async function telechargerFichiers(messages) {
  const dossier = path.join(DOSSIER, 'fichiers');
  fs.mkdirSync(dossier, { recursive: true });
  let n = 0, ignores = 0;
  for (const m of messages) for (const a of m.fichiers) {
    const cible = path.join(dossier, `${a.id}-${a.nom.replace(/[^\w.\-]+/g, '_')}`);
    if (fs.existsSync(cible)) continue;
    if (a.taille > 25 * 1024 * 1024) { ignores++; continue; } // vidéos lourdes : le nom seul est gardé
    try {
      const r = await fetch(a.url);
      if (!r.ok) throw new Error(r.status);
      fs.writeFileSync(cible, Buffer.from(await r.arrayBuffer()));
      n++;
    } catch (e) { console.warn(`    ⚠️ fichier ${a.nom} non téléchargé (${e.message})`); }
  }
  return { n, ignores };
}

async function exporter() {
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
  const aLire = lisibles.filter((c) => c.type !== 15 && c.type !== 16).map((c) => ({ id: c.id, nom: '#' + c.name }))
    .concat([...fils.values()].map((t) => ({ id: t.id, nom: '  ↳ ' + t.name })));
  let total = 0;
  for (const [i, s] of aLire.entries()) {
    const n = await toutLeSalon(s.id, etat);
    total += n;
    console.log(`  [${String(i + 1).padStart(4)}/${aLire.length}] ${s.nom.slice(0, 50).padEnd(50)} +${n}`);
  }
  console.log(`\n  ${total} nouveaux messages lus. Téléchargement des images…`);
  const tous = fs.readdirSync(path.join(DOSSIER, 'messages')).flatMap((f) => lireJson(path.join(DOSSIER, 'messages', f), []));
  const t = await telechargerFichiers(tous);
  console.log(`  ${t.n} fichiers téléchargés${t.ignores ? `, ${t.ignores} trop lourds ignorés (nom gardé)` : ''}.`);
  console.log('\n  ✅ Export terminé. Étape suivante : node outils/import-discord.mjs rapport');
}

/* ══ 2. LA CORRESPONDANCE ════════════════════════════════════════════════ */
const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Salon Discord → salon de l application, par mots clés du nom. null = non importé. */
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
/** Auteur Discord → compte du journal : nom complet, puis prénom + initiale, puis partie locale de l email. */
export function auteurPropose(a, comptes) {
  const noms = [a.surnom, a.nom, a.username].filter(Boolean).map(sansAccent);
  for (const c of comptes) {
    const complet = sansAccent(c.name);
    const [p, ...reste] = complet.split(' ');
    const n2 = reste.join(' ');
    const local = sansAccent(String(c.email || '').split('@')[0].replace(/[._-]+/g, ' '));
    for (const x of noms) {
      if (!x) continue;
      if (x === complet || x === local || (n2 && (x === `${n2} ${p}` || x.replace(/ /g, '') === complet.replace(/ /g, '')))) return { user_id: c.uuid, sur: 'exact', compte: c.name };
    }
  }
  for (const c of comptes) {
    const complet = sansAccent(c.name); const [p, ...reste] = complet.split(' '); const n2 = reste.join(' ');
    for (const x of noms) if (p && n2 && x.includes(p) && x.includes(n2)) return { user_id: c.uuid, sur: 'probable', compte: c.name };
  }
  return null;
}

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
  for (const c of salons.filter((x) => volumes[x.id]).sort((a, b) => volumes[b.id].n - volumes[a.id].n)) {
    const prop = corr.salons[c.id] || { nom: '#' + c.nom, salon: salonPropose(c.nom), onglet: null };
    corr.salons[c.id] = prop;
    console.log(`  ${('#' + c.nom).slice(0, 34).padEnd(34)} ${String(volumes[c.id].n).padStart(6)} msg  ${volumes[c.id].du.slice(0, 10)} → ${volumes[c.id].au.slice(0, 10)}   ⇒ ${prop.salon || '⛔ NON IMPORTÉ'}`);
  }
  console.log('\n  AUTEURS DISCORD → COMPTES DU JOURNAL\n');
  let trouves = 0;
  for (const [id, a] of Object.entries(auteurs).sort((x, y) => y[1].n - x[1].n)) {
    const mb = membres.find((m) => m.id === id) || {};
    const prop = corr.auteurs[id] || (() => { const p = auteurPropose({ nom: a.nom, username: a.username, surnom: mb.surnom }, comptes); const c = p && comptes.find((x) => x.uuid === p.user_id); return { nom: mb.surnom || a.nom, user_id: p ? p.user_id : null, compte: p ? p.compte : null, sur: p ? p.sur : null, coach: !!(c && ['coach', 'admin'].includes(c.role)) }; })();
    corr.auteurs[id] = prop;
    if (prop.user_id) trouves++;
    console.log(`  ${String(a.n).padStart(6)}  ${String(prop.nom).slice(0, 28).padEnd(28)} ⇒ ${prop.user_id ? `${prop.compte}${prop.sur === 'probable' ? '  (probable, à vérifier)' : ''}${prop.coach ? '  [coach]' : ''}` : '— sans compte (nom Discord gardé)'}`);
  }
  ecrireJson(path.join(DOSSIER, 'correspondances.json'), corr);
  console.log(`\n  ${Object.keys(auteurs).length} auteurs, ${trouves} reliés à un compte du journal.`);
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
    return { user_id: a.user_id || null, auteur_nom: nomAffiche(c ? c.name : (a.nom || m.auteur.nom)), auteur_role: a.coach ? 'coach' : 'membre', auteur_discord: m.auteur.id };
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
    const c = corr.salons[t.parent];
    if (!c || !c.salon || !(typeDe(t.parent) === 15 || typeDe(t.parent) === 16)) continue;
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
  const r = await fetch(`${URL_SB}/storage/v1/object/communaute-fichiers/${chemin}`, { method: 'POST', headers: { apikey: CLE, Authorization: `Bearer ${CLE}`, 'Content-Type': types[ext] || 'application/octet-stream', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' }, body: fs.readFileSync(path.join(DOSSIER, 'fichiers', f)) });
  if (!r.ok) throw new Error(`stockage ${r.status} ${await r.text()}`);
  return `${URL_SB}/storage/v1/object/public/communaute-fichiers/${chemin}`;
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
  if (!ecrire) { console.log('\n  ⛔ À BLANC : rien n est écrit. Pour écrire : importer --ecrire'); return; }

  // Déjà importés (rejouer ne double rien)
  const existants = new Map();
  for (let de = 0; ; de += 1000) {
    const lot = await supabase(`/rest/v1/communaute_messages?select=id,discord_id&discord_id=not.is.null&order=discord_id&offset=${de}&limit=1000`);
    lot.forEach((x) => existants.set(x.discord_id, x.id));
    if (lot.length < 1000) break;
  }
  const aFaire = lignes.filter((l) => !existants.has(l.discord_id));
  console.log(`\n  ${existants.size} déjà en base, ${aFaire.length} à écrire. Recopie des fichiers…`);
  const urls = {};
  const idsFichiers = [...new Set(aFaire.flatMap((l) => (l.piece ? l.piece.images.concat(l.piece.fichiers.map((x) => x.id)) : [])))];
  for (const [i, id] of idsFichiers.entries()) { try { urls[id] = await televerser(id); } catch (e) { console.warn(`    ⚠️ ${id} : ${e.message}`); } if (i % 50 === 49) console.log(`    ${i + 1}/${idsFichiers.length} fichiers`); }
  const finir = (l) => {
    const { parent_discord, ...x } = l;
    if (x.piece) x.piece = { discord: true, images: x.piece.images.map((id) => urls[id]).filter(Boolean), fichiers: x.piece.fichiers.map((f) => ({ nom: f.nom, url: urls[f.id] || null })), liens: x.piece.liens };
    if (x.piece && !x.piece.images.length && !x.piece.fichiers.length && !x.piece.liens.length) x.piece = null;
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
  for (const l of lignes.filter((x) => x.salon_id === 'presentations' && !x.parent_discord && x.user_id && x.piece && x.piece.images.length)) {
    if (choisies.has(l.user_id)) continue;
    const url = urls[l.piece.images[0]] || await televerser(l.piece.images[0]).catch(() => null);
    if (!url) continue;
    await supabase('/rest/v1/profils?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: l.user_id, photo_url: url, photo_source: 'discord', discord_id: l.auteur_discord }) });
    photos++;
  }
  console.log(`\n  ✅ Import écrit. ${photos} photos de présentation reprises dans les profils.`);
  console.log('  Dernière étape : node outils/import-discord.mjs marquer-lu --ecrire');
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
  const etapes = { exporter, rapport, importer: () => importer(ecrire), 'marquer-lu': () => marquerLu(ecrire), annuler: () => annuler(ecrire) };
  if (!etapes[etape]) { console.log('  Usage : node outils/import-discord.mjs exporter | rapport | importer [--ecrire] | marquer-lu [--ecrire] | annuler [--ecrire]'); process.exit(1); }
  etapes[etape]().catch((e) => { console.error('\n  ⛔', e.message); process.exit(1); });
}
