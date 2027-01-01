/**
 * ══ LA FORMATION MODIFIABLE DEPUIS LE BACK-OFFICE (GO d'Emmanuel, 01/01/2027, 23h09) ══
 *
 *   lire        le publié, la préversion, ce qui les sépare et l'historique
 *   video       un lien Vimeo : titre, durée, miniature, et si elle se lit sur le site
 *   enregistrer une leçon, un module ou un ordre, dans la PRÉVERSION seulement
 *   ajouter     une nouvelle leçon, dans la préversion
 *   annuler     une modification pas encore publiée
 *   controler   ce qu'une publication changerait, et pour combien d'élèves
 *   publier     une leçon, ou tout
 *   revenir     une version d'avant
 *
 * ⛔ Derrière `requireCoach` (api/coach/membres.js), avec la clé de service : aucun navigateur
 * n'a le droit d'écrire dans ces tables, même celui d'un coach.
 * ⛔ La base ne garde que les ÉCARTS avec `assets/formation-donnees.js`. Remettre un champ à sa
 * valeur de départ efface donc son réglage.
 * ⛔ On ne supprime jamais une leçon publiée, on la masque : des élèves y ont des points.
 */
import { formationAvec, xpTotal, parcoursParUtilisateur } from './formation-xp.js';

const LECON = /^m\d{2}(bis)?-[al][a-z0-9]{1,16}$/;
const CHEMIN = /^m\d{2}(bis)?-[a-z0-9]{1,16}\/[a-z0-9][a-z0-9._-]{0,160}$/;
const VIDE = () => ({ modules: {}, lecons: {}, ordre: {} });
const pareil = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

let httpError = (code, m) => Object.assign(new Error(m), { statusCode: code });

/* ══ Lire et écrire les deux états ═══════════════════════════════════════════ */
async function etats(sb) {
  const { data, error } = await sb.from('formation_contenu').select('etat, reglages, revision, maj_le');
  if (error) throw httpError(502, `réglages illisibles : ${error.message}`);
  const de = (e) => {
    const l = (data || []).find((x) => x.etat === e);
    if (!l) throw httpError(500, `état ${e} absent de la base`);
    return { ...l, reglages: { ...VIDE(), ...(l.reglages || {}) } };
  };
  return { publie: de('publie'), preversion: de('preversion') };
}

/** Retire les réglages vides : deux états qui disent la même chose doivent s'écrire pareil. */
function net(r) {
  const out = VIDE();
  for (const k of ['modules', 'lecons']) {
    for (const id of Object.keys(r[k] || {}).sort()) if (Object.keys(r[k][id] || {}).length) out[k][id] = r[k][id];
  }
  for (const cle of Object.keys(r.ordre || {}).sort()) if (r.ordre[cle] && r.ordre[cle].length) out.ordre[cle] = r.ordre[cle];
  return out;
}

async function ecrirePreversion(sb, avant, reglages, coach) {
  const { data, error } = await sb.from('formation_contenu')
    .update({ reglages: net(reglages), revision: avant.revision + 1, maj_le: new Date().toISOString(), maj_par: coach.user_id })
    .eq('etat', 'preversion').eq('revision', avant.revision).select('revision');
  if (error) throw httpError(502, `enregistrement refusé : ${error.message}`);
  if (!data || !data.length) throw httpError(409, 'L’autre coach vient d’enregistrer en même temps. Recharge la page puis recommence.');
}

/* ══ Ce qu'on accepte d'écrire ═══════════════════════════════════════════════ */
function texte(v, max, nom) {
  if (typeof v !== 'string') throw httpError(400, `${nom} attendu`);
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim();
  if (t.length > max) throw httpError(400, `${nom} trop long (${t.length} caractères, ${max} au maximum)`);
  return t;
}
const ligne = (v, max, nom) => texte(v, max, nom).replace(/\s*\n\s*/g, ' ');
function liste(v, max, nom) {
  if (!Array.isArray(v)) throw httpError(400, `${nom} attendus`);
  if (v.length > max) throw httpError(400, `${nom} : ${max} au maximum`);
  return v;
}
function adresse(v) {
  const u = String(v || '').trim();
  if (/^\/assets\/[\w./?=&-]+$/.test(u)) return u;
  let x = null;
  try { x = new URL(u); } catch { /* dit plus bas */ }
  if (!x || x.protocol !== 'https:' || u.length > 600) throw httpError(400, `Ce lien n’est pas une adresse complète : ${u.slice(0, 80) || 'vide'}. Elle commence par https://`);
  return x.href.replace(/"/g, '%22').replace(/'/g, '%27');
}
function document(d) {
  const libelle = ligne(d && d.libelle || '', 120, 'Le nom du document');
  if (!libelle) throw httpError(400, 'Donne un nom à chaque document ou lien.');
  if (d.type === 'fichier' && d.chemin) {
    if (!CHEMIN.test(String(d.chemin))) throw httpError(400, 'Fichier inconnu, renvoie-le.');
    return { type: 'fichier', libelle, chemin: String(d.chemin), taille: Number(d.taille) || 0 };
  }
  return { type: d.type === 'fichier' ? 'fichier' : 'lien', libelle, url: adresse(d.url) };
}
function video(v) {
  const id = String(v && v.vimeo_id || '');
  const hash = String(v && v.hash || '');
  if (!/^\d{5,15}$/.test(id) || !/^([0-9a-f]{6,20})?$/.test(hash)) throw httpError(400, 'Vérifie le lien Vimeo avant d’enregistrer.');
  const duree = Math.round(Number(v.duree_s) || 0);
  if (duree < 1) throw httpError(400, 'Vimeo prépare encore cette vidéo. Réessaie dans quelques minutes.');
  return { vimeo_id: id, hash, duree_s: duree, nom: ligne(v.nom || '', 200, 'Le nom de la vidéo') };
}
function exercice(e) {
  if (!e) return false;
  const etapes = liste(e.etapes || [], 20, 'Les étapes').map((x) => ligne(x, 400, 'Une étape')).filter(Boolean);
  const titre = ligne(e.titre || '', 160, 'Le titre de l’exercice');
  if (!titre && !etapes.length) return false;
  return { titre, intro: ligne(e.intro || '', 400, 'L’introduction'), etapes, fin: liste(e.fin || [], 10, 'Les phrases de fin').map((x) => ligne(x, 400, 'Une phrase')).filter(Boolean) };
}

/** Ce qu'une leçon montre, sous la forme de l'éditeur : mêmes champs pour tout le monde. */
export function forme(l) {
  if (!l) return null;
  return {
    titre: l.titre || '', sousTitre: l.sousTitre || '', description: l.description || '',
    video: l.videoPosee || null,
    mentions: [...(l.notes || []), ...(l.mentions || [])],
    documents: l.documents || [
      ...(l.fichier && l.fichier.url ? [{ type: 'fichier', libelle: l.fichier.libelle || 'Télécharger', url: l.fichier.url }] : []),
      ...(l.lien && l.lien.url ? [{ type: 'lien', libelle: l.lien.libelle || 'Ouvrir le lien', url: l.lien.url }] : []),
    ],
    exercice: l.exercice || false,
    masquee: !!l.masquee,
  };
}

const trouver = (mods, id) => { for (const m of mods) { const l = m.lecons.find((x) => x.id === id); if (l) return { m, l }; } return null; };

/** Les réglages d'une leçon : seulement ce qui diffère du contenu de départ. */
function leconReglee(D, id, champs, avant) {
  const depart = forme((trouver(D.composer({}, true), id) || {}).l);
  const r = {};
  if (avant && avant.ajoutee) r.ajoutee = avant.ajoutee;
  const voulu = {
    titre: ligne(champs.titre, 160, 'Le titre'),
    sousTitre: ligne(champs.sousTitre || '', 200, 'Le sous-titre'),
    description: texte(champs.description || '', 2000, 'La description'),
    mentions: liste(champs.mentions || [], 10, 'Les notes').map((t) => texte(t, 800, 'Une note')).filter(Boolean),
    documents: liste(champs.documents || [], 10, 'Les documents').map(document),
    exercice: exercice(champs.exercice),
  };
  if (!voulu.titre) throw httpError(400, 'Une leçon a toujours un titre.');
  for (const k of Object.keys(voulu)) {
    const d = depart ? depart[k] : { titre: 'Nouvelle leçon', sousTitre: '', description: '', mentions: [], documents: [], exercice: false }[k];
    if (!pareil(voulu[k], d)) r[k] = voulu[k];
  }
  if (champs.video) r.video = video(champs.video);
  if (champs.masquee) r.masquee = true;
  return r;
}

/** ⛔ Un module, et chaque parcours d'un module au choix, garde une leçon de départ visible. */
function verifierVisible(D, reglages) {
  D.composer(reglages, true).forEach((m) => {
    const de = new Map();
    m.lecons.filter((l) => !l.ajoutee).forEach((l) => de.set(l.parcours || '', (de.get(l.parcours || '') || 0) + (l.masquee ? 0 : 1)));
    de.forEach((n) => { if (!n) throw httpError(400, `Le module ${m.numero} doit garder au moins une leçon de départ visible.`); });
  });
}

/* ══ Ce qui sépare la préversion du publié ═══════════════════════════════════ */
const NOMS = { titre: 'Titre', sousTitre: 'Sous-titre', description: 'Description', video: 'Vidéo', mentions: 'Notes sous la vidéo', documents: 'Documents et liens', exercice: 'Exercice', resume: 'Résumé de la carte' };
const duree = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')}`;
function lisible(k, v, l, videos) {
  if (k === 'video') {
    const x = v || (l && !l.attente && videos && videos[l.videoCle || l.id]);
    return x ? `${x.nom || `Vidéo ${x.vimeo_id}`} (${duree(x.duree_s)})` : 'Aucune vidéo';
  }
  if (k === 'mentions') return v.length ? v.join('\n') : 'Aucune';
  if (k === 'documents') return v.length ? v.map((d) => d.libelle).join('\n') : 'Aucun';
  if (k === 'exercice') return v ? [v.titre, v.intro, ...v.etapes, ...v.fin].filter(Boolean).join('\n') : 'Aucun';
  return v || 'Vide';
}

export function changements(D, publie, preversion, videos) {
  const A = D.composer(publie, true);
  const B = D.composer(preversion, true);
  const out = [];
  B.forEach((mb, i) => {
    const ma = A[i];
    const nomModule = `Module ${mb.numero}`;
    const champsM = ['titre', 'description', 'resume'].filter((k) => !pareil(ma[k], mb[k]))
      .map((k) => ({ nom: NOMS[k], avant: ma[k] || 'Vide', apres: mb[k] || 'Vide' }));
    if (champsM.length) out.push({ cle: `module:${mb.cle}`, module: mb.cle, nom: nomModule, titre: mb.titre, champs: champsM });
    mb.lecons.forEach((lb) => {
      const la = ma.lecons.find((x) => x.id === lb.id);
      const fb = forme(lb);
      const base = { cle: `lecon:${lb.id}`, module: mb.cle, nom: nomModule, titre: lb.titre, lecon: lb.id };
      if (!la) { out.push({ ...base, nouvelle: true, masquee: fb.masquee, champs: fb.video ? [{ nom: NOMS.video, avant: '', apres: lisible('video', fb.video) }] : [] }); return; }
      const fa = forme(la);
      const champs = Object.keys(NOMS).filter((k) => k !== 'resume' && !pareil(fa[k], fb[k]))
        .map((k) => ({ nom: NOMS[k], avant: lisible(k, fa[k], la, videos), apres: lisible(k, fb[k], lb, videos) }));
      if (fa.masquee !== fb.masquee) champs.push({ nom: 'Affichage', avant: fa.masquee ? 'Masquée' : 'Visible', apres: fb.masquee ? 'Masquée' : 'Visible' });
      if (champs.length) out.push({ ...base, champs });
    });
    const communs = (m, autre) => m.lecons.filter((l) => autre.lecons.some((x) => x.id === l.id)).map((l) => l.id);
    if (!pareil(communs(ma, mb), communs(mb, ma))) {
      const noms = (m) => m.lecons.filter((l) => !l.masquee).map((l) => l.titre).join('\n');
      out.push({ cle: `ordre:${mb.cle}`, module: mb.cle, nom: nomModule, titre: 'Ordre des leçons', champs: [{ nom: 'Ordre', avant: noms(ma), apres: noms(mb) }] });
    }
  });
  return out;
}

const enUneLigne = (c) => `${c.nom} · ${c.titre}${c.nouvelle ? ' (nouvelle leçon)' : c.champs.length && !c.cle.startsWith('ordre') ? ` (${c.champs.map((x) => x.nom.toLowerCase()).join(', ')})` : ''}`;

/** Le publié tel qu'il serait après avoir pris ces modifications-là dans la préversion. */
function avecChangements(D, publie, preversion, cles) {
  const r = JSON.parse(JSON.stringify(publie));
  const prendre = (k, id) => { if (preversion[k][id]) r[k][id] = preversion[k][id]; else delete r[k][id]; };
  const ajouts = new Set();
  cles.forEach((cle) => {
    const [quoi, id] = cle.split(':');
    if (quoi === 'module') prendre('modules', id);
    else if (quoi === 'ordre') prendre('ordre', id);
    else if (quoi === 'lecon') {
      if (preversion.lecons[id] && preversion.lecons[id].ajoutee && !publie.lecons[id]) ajouts.add(id);
      prendre('lecons', id);
    }
  });
  // Une leçon nouvelle publiée seule arrive à sa place, sans publier le reste de l'ordre.
  ajouts.forEach((id) => {
    const cle = preversion.lecons[id].ajoutee;
    if (cles.includes(`ordre:${cle}`)) return;
    const suite = D.composer(preversion, true).find((m) => m.cle === cle).lecons.map((l) => l.id);
    const ici = D.composer(r, true).find((m) => m.cle === cle).lecons.map((l) => l.id).filter((x) => x !== id);
    const avant = suite.slice(0, suite.indexOf(id)).reverse().find((x) => ici.includes(x));
    ici.splice(avant ? ici.indexOf(avant) + 1 : 0, 0, id);
    r.ordre[cle] = ici;
  });
  return net(r);
}

/** Compare les points de chaque élève avant et après. ⛔ Un seul perdant arrête la publication. */
async function effetSurLesEleves(sb, hote, avant, apres) {
  const S1 = formationAvec(avant, hote);
  const S2 = formationAvec(apres, hote);
  const parcours = await parcoursParUtilisateur(sb);
  let perdants = 0;
  let gagnants = 0;
  parcours.forEach((p) => {
    const a = xpTotal(p.vues, p.quiz, S1);
    const b = xpTotal(p.vues, p.quiz, S2);
    if (b < a) perdants += 1; else if (b > a) gagnants += 1;
  });
  return { eleves: parcours.size, perdants, gagnants };
}

/* ══ Vimeo ═══════════════════════════════════════════════════════════════════ */
export function lireLienVimeo(lien) {
  const t = String(lien || '').trim();
  const id = (t.match(/(?:vimeo\.com\/(?:.*\/)?(?:videos?\/)?)(\d{5,15})/) || t.match(/^(\d{5,15})$/) || [])[1];
  if (!id) return null;
  const hash = (t.match(/[?&]h=([0-9a-f]{6,20})/) || t.match(new RegExp(`${id}[/:]([0-9a-f]{6,20})(?:[/?#]|$)`)) || [])[1] || '';
  return { id, hash };
}
async function videoVimeo(corps) {
  const l = lireLienVimeo(corps.lien);
  if (!l) throw httpError(400, 'Ce n’est pas un lien Vimeo. Copie l’adresse de la vidéo, par exemple https://vimeo.com/123456789');
  const jeton = process.env.VIMEO_ACCESS_TOKEN;
  if (!jeton) throw httpError(500, 'La connexion à Vimeo manque sur le serveur.');
  const lire = (chemin) => fetch(`https://api.vimeo.com/videos/${chemin}?fields=uri,name,duration,link,status,privacy.view,privacy.embed,pictures.sizes`, {
    headers: { Authorization: `Bearer ${jeton}`, Accept: 'application/vnd.vimeo.*+json;version=3.4' } });
  let r = await lire(l.hash ? `${l.id}:${l.hash}` : l.id);
  if (r.status === 404 && l.hash) r = await lire(l.id);
  if (r.status === 404) throw httpError(404, 'Vimeo ne trouve pas cette vidéo. Vérifie que le lien vient bien du compte Trader 360.');
  if (!r.ok) throw httpError(502, `Vimeo ne répond pas (${r.status}). Réessaie dans une minute.`);
  const v = await r.json();
  const vue = v.privacy && v.privacy.view;
  const lecture = v.privacy && v.privacy.embed;
  const tailles = (v.pictures && v.pictures.sizes) || [];
  const image = (tailles.find((x) => x.width >= 400) || tailles[tailles.length - 1] || {}).link || null;
  const alertes = [];
  if (vue === 'nobody' || vue === 'password') alertes.push('Cette vidéo est privée dans Vimeo, elle ne se lira pas sur le site. Passe-la en « Non répertoriée ».');
  if (lecture === 'private') alertes.push('La lecture sur un site est fermée dans Vimeo pour cette vidéo. Ouvre-la dans ses réglages.');
  if (v.status && v.status !== 'available') alertes.push('Vimeo prépare encore cette vidéo. Elle sera lisible dans quelques minutes.');
  return {
    video: { vimeo_id: l.id, hash: (String(v.link || '').match(new RegExp(`/${l.id}/([0-9a-f]{6,20})`)) || [])[1] || l.hash, duree_s: Number(v.duration) || 0, nom: String(v.name || '').slice(0, 200) },
    image, alertes, utilisable: !alertes.some((a) => a.startsWith('Cette') || a.startsWith('La lecture')) && Number(v.duration) > 0,
  };
}

/* ══ L'aiguillage ════════════════════════════════════════════════════════════ */
export async function formationContenu(sb, corps, coach, { hote = '', httpError: erreur } = {}) {
  if (erreur) httpError = erreur;
  const sous = String(corps.sous_action || 'lire');
  if (sous === 'video') return videoVimeo(corps);

  const { D } = formationAvec({}, hote);
  const [E, tv] = await Promise.all([etats(sb), sb.from('formation_videos').select('lecon_id, vimeo_id, hash, duree_s, nom_vimeo')]);
  // Les vidéos de départ, par leçon : pour nommer ce qu'un lien remplace.
  const videos = Object.fromEntries((tv.data || []).map((v) => [v.lecon_id, { vimeo_id: v.vimeo_id, hash: v.hash, duree_s: v.duree_s, nom: v.nom_vimeo }]));
  const pre = JSON.parse(JSON.stringify(E.preversion.reglages));
  const auteur = async () => { const { data } = await sb.from('users').select('name, email').eq('uuid', coach.user_id).maybeSingle(); return (data && (data.name || data.email)) || coach.email || ''; };
  const rendre = async (plus) => {
    const e = await etats(sb);
    const { data: versions } = await sb.from('formation_contenu_versions').select('id, publie_le, auteur, resume').order('id', { ascending: false }).limit(40);
    return {
      publie: { reglages: e.publie.reglages, revision: e.publie.revision, maj_le: e.publie.maj_le },
      preversion: { reglages: e.preversion.reglages, revision: e.preversion.revision, maj_le: e.preversion.maj_le },
      videos, changements: changements(D, e.publie.reglages, e.preversion.reglages, videos), versions: versions || [], ...(plus || {}),
    };
  };
  const moduleDe = (cle) => { const m = D.composer(pre, true).find((x) => x.cle === String(cle)); if (!m) throw httpError(404, 'module inconnu'); return m; };

  if (sous === 'lire') return rendre();

  if (sous === 'enregistrer') {
    const quoi = String(corps.quoi || '');
    if (quoi === 'lecon') {
      const id = String(corps.id || '');
      const ou = LECON.test(id) && trouver(D.composer(pre, true), id);
      if (!ou) throw httpError(404, 'Cette leçon n’existe plus. Recharge la page.');
      const r = leconReglee(D, id, corps.champs || {}, pre.lecons[id]);
      pre.lecons[id] = r;
      verifierVisible(D, pre);
    } else if (quoi === 'module') {
      const m = moduleDe(corps.module);
      const depart = D.composer({}, true).find((x) => x.cle === m.cle);
      const c = corps.champs || {};
      const voulu = { titre: ligne(c.titre, 160, 'Le titre'), description: texte(c.description || '', 2000, 'La description'), resume: ligne(c.resume || '', 300, 'Le résumé') };
      if (!voulu.titre) throw httpError(400, 'Un module a toujours un titre.');
      pre.modules[m.cle] = Object.fromEntries(Object.entries(voulu).filter(([k, v]) => v !== (depart[k] || '')));
    } else if (quoi === 'ordre') {
      const m = moduleDe(corps.module);
      const ids = (corps.ids || []).map(String);
      if (!pareil([...ids].sort(), m.lecons.map((l) => l.id).sort())) throw httpError(409, 'La liste des leçons a changé entre-temps. Recharge la page.');
      delete pre.ordre[m.cle];
      const naturel = D.composer(pre, true).find((x) => x.cle === m.cle).lecons.map((l) => l.id);
      if (!pareil(naturel, ids)) pre.ordre[m.cle] = ids;
    } else throw httpError(400, 'rien à enregistrer');
    await ecrirePreversion(sb, E.preversion, pre, coach);
    return rendre();
  }

  if (sous === 'ajouter') {
    const m = moduleDe(corps.module);
    if (m.certification || m.introduction) throw httpError(400, 'On n’ajoute pas de leçon dans ce module.');
    // ⛔ L'identifiant vient de l'heure : jamais réutilisé, même si la leçon est retirée avant d'être publiée.
    const id = `m${m.cle}-a${Date.now().toString(36)}`;
    pre.lecons[id] = { ajoutee: m.cle, titre: ligne(corps.titre || '', 160, 'Le titre') || 'Nouvelle leçon' };
    pre.ordre[m.cle] = [...m.lecons.map((l) => l.id), id];
    await ecrirePreversion(sb, E.preversion, pre, coach);
    return rendre({ lecon: id });
  }

  if (sous === 'annuler') {
    const cles = corps.tout ? changements(D, E.publie.reglages, pre).map((c) => c.cle) : [String(corps.cle || '')];
    cles.forEach((cle) => {
      const [quoi, id] = cle.split(':');
      const k = { module: 'modules', lecon: 'lecons', ordre: 'ordre' }[quoi];
      if (!k || !id) throw httpError(400, 'modification inconnue');
      const avant = E.publie.reglages[k][id];
      if (avant) pre[k][id] = avant; else delete pre[k][id];
    });
    Object.keys(pre.ordre).forEach((cle) => { pre.ordre[cle] = pre.ordre[cle].filter((id) => !/-a/.test(id) || pre.lecons[id]); });
    await ecrirePreversion(sb, E.preversion, pre, coach);
    return rendre();
  }

  if (sous === 'controler' || sous === 'publier') {
    const tous = changements(D, E.publie.reglages, pre, videos);
    const voulus = corps.tout ? tous : tous.filter((c) => (corps.cles || []).includes(c.cle));
    if (!voulus.length) throw httpError(409, 'Il n’y a rien à publier ici.');
    const sansVideo = voulus.filter((c) => c.nouvelle && !c.masquee && !(pre.lecons[c.lecon] || {}).video).map((c) => c.titre);
    const apres = avecChangements(D, E.publie.reglages, pre, voulus.map((c) => c.cle));
    verifierVisible(D, apres);
    const effet = await effetSurLesEleves(sb, hote, E.publie.reglages, apres);
    if (sous === 'controler') return { changements: voulus, effet, sansVideo, revisions: [E.publie.revision, E.preversion.revision] };
    // ⛔ On publie ce qui a été MONTRÉ : si l'un des deux états a bougé depuis, on remontre.
    if (!pareil(corps.revisions, [E.publie.revision, E.preversion.revision])) throw httpError(409, 'Quelque chose a changé depuis cet écran. Ferme-le et regarde à nouveau avant de publier.');
    if (effet.perdants) throw httpError(409, `Rien n’est publié. ${effet.perdants} élève${effet.perdants > 1 ? 's perdraient' : ' perdrait'} des points. Dis-le à Claude.`);
    await ecrirePublie(sb, E, apres, voulus.map(enUneLigne), coach, await auteur());
    console.log(`[FORMATION] ✅ publié par ${coach.email} :`, voulus.map((c) => c.cle).join(', '));
    return rendre({ publies: voulus.length });
  }

  if (sous === 'revenir') {
    const { data: v, error } = await sb.from('formation_contenu_versions').select('id, publie_le, reglages').eq('id', Number(corps.version) || 0).maybeSingle();
    if (error || !v) throw httpError(404, 'version introuvable');
    const cible = { ...VIDE(), ...JSON.parse(JSON.stringify(v.reglages || {})) };
    // ⛔ Une leçon ajoutée depuis reste là, masquée : des élèves y ont peut-être gagné des points.
    Object.entries(E.publie.reglages.lecons).forEach(([id, r]) => { if (r.ajoutee && !cible.lecons[id]) cible.lecons[id] = { ...r, masquee: true }; });
    const r = net(cible);
    if (pareil(r, net(E.publie.reglages))) throw httpError(409, 'C’est déjà la version que voient les élèves.');
    const effet = await effetSurLesEleves(sb, hote, E.publie.reglages, r);
    if (effet.perdants) throw httpError(409, `Rien n’a bougé. ${effet.perdants} élève(s) perdraient des points. Dis-le à Claude.`);
    const le = new Date(v.publie_le).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
    await ecrirePublie(sb, E, r, [`Retour à la version du ${le}`], coach, await auteur());
    console.log(`[FORMATION] ↩️ retour à la version ${v.id} par ${coach.email}`);
    return rendre({ revenu: v.id });
  }
  throw httpError(400, 'sous_action inconnue');
}

async function ecrirePublie(sb, E, reglages, resume, coach, auteur) {
  const { data, error } = await sb.rpc('formation_contenu_publier', { p_reglages: reglages, p_revision: E.publie.revision, p_resume: resume, p_par: coach.user_id, p_auteur: auteur });
  if (error) throw httpError(502, `publication refusée : ${error.message}`);
  if (data == null) throw httpError(409, 'L’autre coach vient de publier. Recharge la page puis recommence.');
}
