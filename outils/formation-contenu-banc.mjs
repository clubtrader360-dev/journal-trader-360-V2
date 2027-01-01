/**
 * LE CONTENU RÉGLÉ DEPUIS LE BACK-OFFICE (01/01/2027). Lancer depuis la racine du dépôt.
 * Une fausse base en mémoire, le vrai code du serveur et le vrai fichier de la formation.
 *   1. sans réglage, rien ne change ;  2. aucun élève ne perd un point, quoi qu'on règle ;
 *   3. écran de l'élève et serveur comptent pareil ;  4. préversion, publier, revenir.
 */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { formationAvec, xpTotal, partsXp } from '../api/_lib/formation-xp.js';
import { formationContenu, lireLienVimeo } from '../api/_lib/formation-contenu.js';

let n = 0; const ok = (nom, c) => { n += 1; assert.ok(c, nom); };
let graine = 7; const alea = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
const un = (t) => t[Math.floor(alea() * t.length)];

/* ── La fausse base : juste ce que le code appelle ── */
function fausseBase(progression, quiz) {
  const T = {
    formation_contenu: [{ etat: 'publie', reglages: {}, revision: 0 }, { etat: 'preversion', reglages: {}, revision: 0 }],
    formation_contenu_versions: [{ id: 1, publie_le: '2027-01-01T22:00:00Z', auteur: 'Trader 360', resume: ['La formation de départ'], reglages: {} }],
    formation_videos: [{ lecon_id: 'm05-l1', vimeo_id: '111111', hash: 'aaaaaaaaaa', duree_s: 960, nom_vimeo: '5.2 Préparation mentale' }],
    formation_progression: progression, formation_quiz_resultats: quiz, users: [{ uuid: 'c1', name: 'Emmanuel' }],
  };
  const requete = (table) => {
    let lignes = T[table].slice(); let maj = null; let unique = false;
    const q = {
      select: () => q, order: (c, o) => { if (o && o.ascending === false) lignes.reverse(); return q; }, limit: (k) => { lignes = lignes.slice(0, k); return q; },
      eq: (c, v) => { lignes = lignes.filter((l) => l[c] === v); return q; }, update: (v) => { maj = v; return q; },
      maybeSingle: () => { unique = true; return q; }, range: (a, b) => { lignes = lignes.slice(a, b + 1); return q; },
      then: (r) => { if (maj) lignes.forEach((l) => Object.assign(l, JSON.parse(JSON.stringify(maj)))); return Promise.resolve({ data: JSON.parse(JSON.stringify(unique ? lignes[0] || null : lignes)), error: null }).then(r); },
    };
    return q;
  };
  return { T, from: requete, rpc: async (f, p) => {
    const e = T.formation_contenu[0];
    if (e.revision !== p.p_revision) return { data: null, error: null };
    Object.assign(e, { reglages: p.p_reglages, revision: e.revision + 1 });
    T.formation_contenu_versions.push({ id: T.formation_contenu_versions.length + 1, publie_le: new Date().toISOString(), auteur: p.p_auteur, resume: p.p_resume, reglages: p.p_reglages });
    return { data: e.revision, error: null };
  } };
}
/* ── L'écran de l'élève, tel que le navigateur le charge ── */
function ecran(reglages) {
  const ctx = { console: { log() {}, warn() {}, error() {} }, URLSearchParams, setTimeout, clearTimeout, location: { hostname: '', search: '', pathname: '/' } };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.addEventListener = () => {};
  ctx.document = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ set textContent(v) { this.innerHTML = String(v); } }), body: { dataset: {} }, documentElement: {} };
  ctx.matchMedia = () => ({ matches: false, addEventListener() {} }); ctx.localStorage = { getItem: () => null, setItem() {} };
  vm.createContext(ctx);
  for (const f of ['assets/formation-donnees.js', 'assets/formation-quiz.js', 'assets/formation-certification.js', 'supabase-formation.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  ctx.FormationDonnees.appliquer(reglages);
  return ctx;
}

const depart = formationAvec({});
const IDS = depart.D.SUITE.map((l) => l.id);
const CLES = depart.mods.map((m) => m.cle);
/* ── 1. Sans réglage, rien ne change ── */
{
  const brut = depart.D.MODULES.map((m) => JSON.stringify(m));
  const { D } = formationAvec({});
  ok('aucun réglage ne touche rien', D.MODULES.every((m, i) => JSON.stringify(m) === brut[i]) && D.revision === 0);
  D.appliquer({ lecons: { 'm01-l1': { titre: 'Essai', masquee: true } }, ordre: { '02': ['m02-l9'] } });
  ok('un réglage se voit', D.MODULES.find((m) => m.cle === '01').lecons.length === depart.D.MODULES[1].lecons.length - 1 && D.SUITE.length === IDS.length - 1);
  D.appliquer({});
  ok('retirer les réglages rend le départ à l’identique', D.MODULES.every((m, i) => JSON.stringify(m) === brut[i]) && JSON.stringify(D.SUITE) === JSON.stringify(depart.D.SUITE));
}
/* ── 2. Des réglages au hasard, des élèves au hasard : personne ne perd un point ── */
const melange = (t) => t.map((x) => [alea(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
function auHasard(avant) {
  const r = JSON.parse(JSON.stringify(avant || { modules: {}, lecons: {}, ordre: {} }));
  for (let k = 0; k < 6; k += 1) {
    const m = un(depart.D.MODULES.filter((x) => x.lecons.length > 2 && !x.introduction));
    const quoi = un(['ajout', 'masque', 'ordre', 'titre', 'montre']);
    if (quoi === 'ajout') r.lecons[`m${m.cle}-a${Math.floor(alea() * 1e9).toString(36)}`] = { ajoutee: m.cle, titre: 'x' };
    const l = un(m.lecons);
    if (quoi === 'masque' && m.lecons.filter((x) => (x.parcours || '') === (l.parcours || '') && !(r.lecons[x.id] || {}).masquee).length > 1) r.lecons[l.id] = { ...(r.lecons[l.id] || {}), masquee: true };
    if (quoi === 'montre' && r.lecons[l.id]) delete r.lecons[l.id].masquee;
    if (quoi === 'titre') r.lecons[l.id] = { ...(r.lecons[l.id] || {}), titre: 'Titre changé' };
    if (quoi === 'ordre') r.ordre[m.cle] = melange(m.lecons.map((x) => x.id));
  }
  return r;
}
let compares = 0; let egal = 0;
for (let t = 0; t < 120; t += 1) {
  const R = auHasard();
  const S = formationAvec(R);
  const E = t < 25 ? ecran(R) : null;
  const ajoutees = Object.keys(R.lecons).filter((id) => R.lecons[id].ajoutee);
  for (let e = 0; e < 40; e += 1) {
    const part = alea();
    const vues = new Set(IDS.filter(() => alea() < part));
    const quiz = new Set(CLES.filter(() => alea() < part));
    const a = xpTotal(vues, quiz, depart); const b = xpTotal(vues, quiz, S);
    assert.ok(b >= a, `un élève perd ${a - b} XP (tirage ${t}.${e})`); compares += 1;
    // Et quand une leçon ajoutée et vue se fait masquer ensuite, ses points restent.
    if (ajoutees.length) {
      ajoutees.forEach((id) => vues.add(id));
      const R2 = JSON.parse(JSON.stringify(R)); R2.lecons[ajoutees[0]].masquee = true;
      assert.ok(xpTotal(vues, quiz, formationAvecCache(R2)) >= xpTotal(vues, quiz, S), 'masquer une leçon ajoutée retire des points');
    }
    if (E && e < 6) {
      const D = E.FormationDonnees; const M = E.Formation._calcul.mods();
      const vu = (id) => (/-quiz$/.test(id) ? quiz.has(id.replace(/^m/, '').replace(/-quiz$/, '')) : vues.has(id));
      let x = 0;
      M.forEach((m) => { if (!m.introduction && !m.bonus) { x += D.xpGagnes(m, vu, partsXp); if (D.moduleTermine(m, vu, (c) => quiz.has(c))) x += m.certification ? 1000 : 250; } });
      assert.equal(x, xpTotal(vues, quiz, S)); egal += 1;
    }
  }
  const plein = new Set([...IDS, ...Object.keys(R.lecons)]); const tousQuiz = new Set(CLES);
  const sansMasquees = new Set(S.D.SUITE.map((l) => l.id));
  const max = S.mods.reduce((s, m) => s + (m.introduction || m.bonus || !m.lecons.length ? 0 : 100 + (m.certification ? 1000 : 250) + (S.D.xpBonusMax ? S.D.xpBonusMax(m) : 0)), 0);
  assert.equal(xpTotal(sansMasquees, tousQuiz, S), max, `le maximum n'est plus atteignable (tirage ${t})`);
  assert.ok(xpTotal(plein, tousQuiz, S) >= max);
  assert.ok(S.D.vuesComptees(plein) <= S.D.total(), 'plus de leçons vues que de leçons');
}
function formationAvecCache(r) { const k = JSON.stringify(r); const c = formationAvecCache.c || (formationAvecCache.c = new Map()); if (!c.has(k)) c.set(k, formationAvec(r)); return c.get(k); }
ok(`${compares} comparaisons, aucun point perdu`, compares === 4800);
ok('écran et serveur comptent pareil', egal === 150);

/* ── 3. Le parcours complet du back-office ── */
const eleves = Array.from({ length: 30 }, (_, i) => ({ id: `e${String(i).padStart(2, '0')}`, part: alea() }));
const prog = eleves.flatMap((e) => IDS.filter(() => alea() < e.part).map((lecon_id) => ({ user_id: e.id, lecon_id, vue: true })));
const qz = eleves.flatMap((e) => CLES.filter(() => alea() < e.part).map((module_cle) => ({ user_id: e.id, module_cle, reussi: true })));
const sb = fausseBase(prog, qz); const coach = { user_id: 'c1', email: 'c@t.fr' };
const BO = (sous_action, c) => formationContenu(sb, { sous_action, ...(c || {}) }, coach, {});
const refuse = async (nom, p, motif) => { let m = null; try { await p; } catch (e) { m = e.message; } ok(`${nom} (${m})`, m && motif.test(m)); };
const champs = (plus) => ({ titre: 'Préparation mentale avant chaque séance', sousTitre: '', description: depart.D.lecon('m05-l1').description, mentions: [], documents: [], exercice: false, video: null, masquee: false, ...plus });

let r = await BO('lire');
ok('au départ, rien à publier', r.changements.length === 0 && r.versions.length === 1);
r = await BO('enregistrer', { quoi: 'lecon', id: 'm05-l1', champs: champs() });
ok('enregistrer sans rien changer n’écrit rien', r.changements.length === 0 && !r.preversion.reglages.lecons['m05-l1']);
r = await BO('enregistrer', { quoi: 'lecon', id: 'm05-l1', champs: champs({ titre: 'Nouveau titre', sousTitre: 'Un sous-titre', video: { vimeo_id: '222222', hash: 'bbbbbbbbbb', duree_s: 125, nom: 'Nouvelle' }, documents: [{ type: 'lien', libelle: 'Aide', url: 'https://exemple.fr/a"b' }, { type: 'fichier', libelle: 'PDF', chemin: 'm05-l1/abc-fiche.pdf', taille: 12 }] }) });
ok('la préversion porte 4 champs changés', r.changements.length === 1 && r.changements[0].champs.length === 4);
ok('la fenêtre nomme l’ancienne vidéo', r.changements[0].champs.find((c) => c.nom === 'Vidéo').avant === '5.2 Préparation mentale (16 min 00)');
ok('le publié n’a pas bougé', JSON.stringify(r.publie.reglages.lecons) === '{}');
ok('un guillemet ne sort pas de l’adresse', r.preversion.reglages.lecons['m05-l1'].documents[0].url === 'https://exemple.fr/a%22b');
r = await BO('ajouter', { module: '05', titre: 'Ma leçon' });
const neuve = r.lecon; ok('une leçon ajoutée, en fin de module', /^m05-a/.test(neuve) && r.changements.some((c) => c.nouvelle));
const ordre = formationAvec(r.preversion.reglages).D.composer(r.preversion.reglages, true).find((m) => m.cle === '05').lecons.map((l) => l.id);
const voulu = ordre.filter((x) => x !== neuve); voulu.splice(2, 0, neuve); [voulu[5], voulu[6]] = [voulu[6], voulu[5]];
r = await BO('enregistrer', { quoi: 'ordre', module: '05', ids: voulu });
ok('l’ordre change', r.changements.some((c) => c.cle === 'ordre:05'));
let c = await BO('controler', { cles: [`lecon:${neuve}`] });
ok('une leçon sans vidéo est signalée', c.sansVideo.length === 1 && c.effet.eleves === 30 - eleves.filter((e) => !prog.some((p) => p.user_id === e.id) && !qz.some((q) => q.user_id === e.id)).length && c.effet.perdants === 0);
r = await BO('publier', { cles: [`lecon:${neuve}`], revisions: c.revisions });
const pub = () => formationAvec(sb.T.formation_contenu[0].reglages).D.MODULES.find((m) => m.cle === '05').lecons.map((l) => l.id);
ok('publiée seule, elle arrive à sa place', pub().indexOf(neuve) === 2 && pub().filter((x) => x !== neuve).join() === depart.D.MODULES.find((m) => m.cle === '05').lecons.map((l) => l.id).join());
ok('le reste attend toujours', r.changements.length === 2 && formationAvec(sb.T.formation_contenu[0].reglages).D.lecon('m05-l1').titre.startsWith('Préparation'));
await refuse('un écran périmé ne publie pas', BO('publier', { tout: true, revisions: c.revisions }), /a changé depuis/);
c = await BO('controler', { tout: true });
r = await BO('publier', { tout: true, revisions: c.revisions });
ok('tout publier vide la liste', r.changements.length === 0 && r.versions.length === 3 && r.versions[0].auteur === 'Emmanuel');
ok('l’élève lit le nouveau titre et la nouvelle vidéo', (() => { const l = formationAvec(r.publie.reglages).D.lecon('m05-l1'); return l.titre === 'Nouveau titre' && l.videoPosee.vimeo_id === '222222' && l.minutes === 2; })());
sb.T.formation_progression.push({ user_id: 'e00', lecon_id: neuve, vue: true });
r = await BO('revenir', { version: 1 });
ok('revenir au départ : titres d’origine, leçon ajoutée masquée', formationAvec(r.publie.reglages).D.lecon('m05-l1').titre.startsWith('Préparation') && !pub().includes(neuve) && r.publie.reglages.lecons[neuve].masquee);
ok('revenir ne perd pas la préversion', r.changements.length > 0 && r.preversion.reglages.lecons['m05-l1'].titre === 'Nouveau titre');
r = await BO('annuler', { tout: true });
ok('tout annuler ramène la préversion au publié', r.changements.length === 0);
await refuse('pas deux fois la même version', BO('revenir', { version: 1 }), /déjà la version/);
await refuse('un titre vide', BO('enregistrer', { quoi: 'lecon', id: 'm05-l1', champs: champs({ titre: ' ' }) }), /toujours un titre/);
await refuse('un lien bancal', BO('enregistrer', { quoi: 'lecon', id: 'm05-l1', champs: champs({ documents: [{ type: 'lien', libelle: 'x', url: 'javascript:alert(1)' }] }) }), /adresse complète/);
await refuse('une leçon inconnue', BO('enregistrer', { quoi: 'lecon', id: 'm99-l1', champs: champs() }), /n’existe plus/);
await refuse('l’introduction ne se masque pas', BO('enregistrer', { quoi: 'lecon', id: 'm00-l0', champs: champs({ masquee: true }) }), /au moins une leçon/);
await refuse('pas de leçon dans la certification', BO('ajouter', { module: '10' }), /n’ajoute pas/);
await refuse('une publication vide', BO('publier', { tout: true, revisions: [0, 0] }), /rien à publier/);
// La leçon laissée vide du module 4 : une vidéo collée la remplit (Emmanuel, 23h04, « Je la mettrais moi »).
if (depart.D.lecon('m04-l7')) {
  r = await BO('enregistrer', { quoi: 'lecon', id: 'm04-l7', champs: { ...champs(), titre: depart.D.lecon('m04-l7').titre, description: depart.D.lecon('m04-l7').description, video: { vimeo_id: '333333', hash: '', duree_s: 90, nom: 'La suite' } } });
  const l = formationAvec(r.preversion.reglages).D.lecon('m04-l7');
  ok('la leçon en attente reçoit sa vidéo', l.attente === false && l.videoPosee.vimeo_id === '333333' && r.changements.length === 1 && r.changements[0].champs[0].avant === 'Aucune vidéo');
}
for (const [lien, id, h] of [['https://vimeo.com/1259133820', '1259133820', ''], ['https://vimeo.com/1259133820/abcdef1234?share=copy', '1259133820', 'abcdef1234'], ['https://vimeo.com/manage/videos/1259133820/abcdef1234', '1259133820', 'abcdef1234'],
  ['https://player.vimeo.com/video/1259133820?h=abcdef1234&x=1', '1259133820', 'abcdef1234'], ['1259133820', '1259133820', ''], ['https://vimeo.com/user/123/folder/456/1259133820', '1259133820', '']]) {
  const l = lireLienVimeo(lien); ok(`lien ${lien}`, l && l.id === id && l.hash === h);
}
ok('un lien YouTube est refusé', lireLienVimeo('https://youtu.be/abc') === null);
console.log(`OK ${n} contrôles, ${compares} élèves comparés, ${egal} écrans comparés au serveur.`);
