/**
 * BANC DE L'AFFILIATION, CÔTÉ JOURNAL (27/10/2026) : la route api/coach/membres.js
 * exécutée telle quelle, avec trois doubles :
 *  - Supabase (getServiceClient) : `auth.getUser(jeton)` rend l'utilisateur DU JETON,
 *    et la table `users` porte des élèves ET un coach ;
 *  - requireCoach : accepte le jeton « coach », refuse les autres (comme le vrai) ;
 *  - le site (/api/affiliation) : enregistre chaque appel et exige la clé.
 * Éprouve : un membre n'obtient QUE son lien, même s'il envoie l'identifiant d'un
 * autre ; la génération en lot ne prend que les élèves ; un élève ne peut pas lister.
 * Usage : node outils/affiliation-journal-banc.mjs
 */
import { register } from 'node:module';
const stubs = {
  'tradovate/_lib/auth.js': `export const getServiceClient = () => globalThis.__sb;`,
  'vimeo/_lib/coach-auth.js': `export const httpError = (s, m) => Object.assign(new Error(m), { statusCode: s });
    export async function requireCoach(req) { if ((req.headers.authorization || '') !== 'Bearer coach') throw httpError(403, 'coach requis'); return { email: 'nadir@trader360.fr' }; }`,
  '_lib/sheets-client.js': `export const getSheetsClient = () => null;`,
};
const hook = `const S = ${JSON.stringify(stubs)};
export async function resolve(spec, ctx, next) {
  for (const [fin, code] of Object.entries(S)) if (spec.endsWith(fin) && (ctx.parentURL || '').includes('/api/coach/membres.js')) return { url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true };
  if (spec === '@resvg/resvg-js') return { url: 'data:text/javascript,export default {}', shortCircuit: true };
  return next(spec, ctx);
}`;
register('data:text/javascript,' + encodeURIComponent(hook));
process.env.BACKOFFICE_CLE = 'cle-bo'; process.env.SITE_URL = 'https://site.test';
let ko = 0; const dire = (ok, m, v) => { console.log((ok ? 'ok  ' : '⛔  ') + m + (v !== undefined ? '  ' + JSON.stringify(v).slice(0, 220) : '')); if (!ok) ko++; };

const MARIO = { id: '33333333-3333-4333-8333-000000000001', email: 'mario@exemple.fr' };
const USERS = [{ uuid: MARIO.id, name: 'Mario Rossi', email: 'mario@exemple.fr', role: 'student' }, { uuid: '33333333-3333-4333-8333-000000000002', name: 'Léa', email: 'lea@exemple.fr', role: 'student' }, { uuid: '33333333-3333-4333-8333-000000000009', name: 'Nadir K', email: 'nadir@trader360.fr', role: 'coach' }];
const V = (n) => `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`;
const ACCES = [{ user_id: V(1), journal_actif: true }, { user_id: V(2), journal_actif: false, journal_retire_le: '2026-10-05T08:00:00Z' }, { user_id: V(3), journal_actif: false, suspension: { le: '2026-12-01' }, journal_retire_le: '2026-12-01T08:00:00Z' }, { user_id: V(4), journal_actif: false, formation_actif: true, fin_abonnement_le: '2026-11-02T07:00:00Z', journal_retire_le: '2026-11-03T07:00:00Z' }];
const requete = (table) => { const f = []; const q = { select() { return q; }, eq(c, v) { f.push([c, v]); return q; }, in(c, l) { f.push([c, { l }]); return q; },
  maybeSingle: async () => ({ data: USERS.filter((u) => f.every(([c, v]) => u[c] === v))[0] || null, error: null }),
  then: (ok) => ok(table === 'acces_membre' && globalThis.__panne ? { data: null, error: { message: 'panne' } } : { data: (table === 'users' ? USERS : table === 'acces_membre' ? ACCES : []).filter((u) => f.every(([c, v]) => (v && v.l ? v.l.includes(u[c]) : u[c] === v))), error: null }) }; return q; };
globalThis.__sb = { auth: { getUser: async (j) => (j === 'jeton-mario' ? { data: { user: MARIO }, error: null } : { data: null, error: { message: 'invalide' } }) }, from: requete };
const site = [];
globalThis.fetch = async (url, o = {}) => {
  if (!String(url).startsWith('https://site.test/api/affiliation')) return { ok: false, status: 404, json: async () => ({}) };
  if (o.headers['x-backoffice-cle'] !== 'cle-bo') return { ok: false, status: 401, json: async () => ({ ok: false, motif: 'non autorisé' }) };
  const b = JSON.parse(o.body); site.push(b);
  return { ok: true, status: 200, json: async () => ({ ok: true, resultat: b.action === 'membres' ? { crees: b.membres.length, total: b.membres.length } : b.action === 'membre' ? { code: 'mario-k7p2', lien: 'https://site.test/candidater/?ref=mario-k7p2', actif: true, clics: 0, candidatures: 0 } : { affilies: [] } }) };
};
const { default: handler } = await import('../api/coach/membres.js');
const appel = async (corps, jeton, cle) => { let statut = 0, d = null; const res = { setHeader() {}, status(s) { statut = s; return res; }, json(x) { d = x; return res; } };
  await handler({ method: 'POST', headers: { ...(jeton ? { authorization: `Bearer ${jeton}` } : {}), ...(cle ? { 'x-backoffice-cle': cle } : {}) }, body: corps }, res); return { statut, d }; };

console.log('— le membre et son lien');
let x = await appel({ action: 'mon_affiliation', user_id: '33333333-3333-4333-8333-000000000002', email: 'lea@exemple.fr' }, 'jeton-mario');
const envoye = site.at(-1);
dire(x.statut === 200 && x.d.resultat.code === 'mario-k7p2', 'mon_affiliation : le lien revient au membre', x.d);
dire(envoye.action === 'membre' && envoye.user_id === MARIO.id && envoye.email === 'mario@exemple.fr' && envoye.prenom === 'Mario' && envoye.nom === 'Rossi', 'identité tirée du JETON, pas du corps (l identifiant de Léa envoyé est ignoré)', envoye);
dire(USERS[1].uuid !== envoye.user_id, 'témoin : l identifiant usurpé était bien différent');
const n = site.length;
x = await appel({ action: 'mon_affiliation' }, 'faux');
dire(x.statut === 401 && site.length === n, 'jeton invalide : 401, le site n est pas appelé');
x = await appel({ action: 'mon_affiliation' });
dire(x.statut === 401, 'sans jeton : 401');

console.log('— qui est encore membre (ambassadeurs)');
x = await appel({ action: 'ambassadeurs_presence', ids: [1, 2, 3, 4, 5].map(V) }, null, 'cle-bo'); const pr = x.d.resultat;
dire(x.statut === 200 && pr[V(1)].membre && pr[V(1)].parti_le === null, 'accès au journal ouvert : membre');
dire(pr[V(2)].membre === false && pr[V(2)].parti_le === '2026-10-05T08:00:00Z', 'accès retiré : parti, avec sa date', pr[V(2)]);
dire(pr[V(3)].membre === true, 'coupé pour un retard de paiement : pas un départ');
dire(pr[V(4)].membre === false && pr[V(4)].parti_le === '2026-11-02T07:00:00Z', 'abonnement fini, formation gardée : parti à la fin de son abonnement', pr[V(4)]);
dire(pr[V(5)].membre === false && pr[V(5)].parti_le === null, 'compte effacé : parti, sans date');
dire((await appel({ action: 'ambassadeurs_presence', ids: [V(1)] })).statut === 401 && (await appel({ action: 'ambassadeurs_presence', ids: [V(1)] }, 'jeton-mario')).statut === 401 && (await appel({ action: 'ambassadeurs_presence', ids: [V(1)] }, null, 'fausse')).statut === 401, 'sans la clé du serveur, membre compris : refusé');
dire((await appel({ action: 'ambassadeurs_presence', ids: ['x'] }, null, 'cle-bo')).statut === 400, 'identifiant mal formé : refusé');
globalThis.__panne = true; dire((await appel({ action: 'ambassadeurs_presence', ids: [V(1)] }, null, 'cle-bo')).statut === 500, 'base muette : une erreur, jamais « plus personne n est membre »'); globalThis.__panne = false;
x = await appel({ action: 'deduire_commission_ambassadeur', user_id: V(2), email: 'lea@exemple.fr' }, 'jeton-mario');
dire(x.statut === 200 && site.at(-1).action === 'espace_deduire' && site.at(-1).user_id === MARIO.id && site.at(-1).email === MARIO.email, 'la déduction est demandée pour le compte du JETON, jamais pour celui du corps', site.at(-1));
const avantExiste = site.length; x = await appel({ action: 'espace_ambassadeur_existe' }, 'jeton-mario');
dire(x.statut === 200 && site.length === avantExiste + 1 && site.at(-1).action === 'espace_existe', 'demander si la page existe ne crée aucun lien');

console.log('— le coach');
x = await appel({ action: 'affiliation', sous_action: 'lister' }, 'jeton-mario');
dire(x.statut === 403, 'un élève ne peut pas lister les affiliés');
x = await appel({ action: 'affiliation', sous_action: 'generer_membres' }, 'coach');
const lot = site.at(-1);
dire(x.statut === 200 && lot.action === 'membres' && lot.membres.length === 2 && lot.membres.every((m) => m.email !== 'nadir@trader360.fr'), 'génération en lot : les élèves seuls, pas le coach', lot.membres.map((m) => m.email));
dire(lot.membres.find((m) => m.email === 'lea@exemple.fr').prenom === 'Léa' && lot.membres.find((m) => m.email === 'lea@exemple.fr').nom === '', 'prénom et nom découpés (nom vide si un seul mot)');
x = await appel({ action: 'affiliation', sous_action: 'creer', nom: 'Jean' }, 'coach');
dire(x.statut === 200 && site.at(-1).action === 'creer' && site.at(-1).nom === 'Jean' && site.at(-1).par === 'nadir@trader360.fr' && !('sous_action' in site.at(-1)), 'créer : relayé au site avec l auteur, sans la sous-action', site.at(-1));
x = await appel({ action: 'affiliation', sous_action: 'membres' }, 'coach');
dire(x.statut === 400, 'sous-action hors liste (membres en direct) : refusée');
console.log('— l espace ambassadeur (31/12)');
const LEA = '33333333-3333-4333-8333-000000000002'; let m = site.length;
x = await appel({ action: 'mon_espace_ambassadeur', user_id: LEA, id: 9, affilie_id: 9 }, 'jeton-mario');
const e1 = site.at(-1); dire(x.statut === 200 && e1.action === 'espace' && e1.user_id === MARIO.id && !JSON.stringify(e1).includes(LEA) && !('affilie_id' in e1), 'l espace demandé est celui du JETON, un autre identifiant est ignoré', e1);
await appel({ action: 'deposer_facture_ambassadeur', nom: 'f.pdf', contenu: 'JVBERi0=', user_id: LEA, montant: 99999 }, 'jeton-mario');
const e2 = site.at(-1); dire(e2.action === 'espace_deposer' && e2.user_id === MARIO.id && !('montant' in e2), 'dépôt : le compte du jeton, le montant n est jamais lu dans la page', Object.keys(e2));
await appel({ action: 'facture_ambassadeur', id: 4, user_id: LEA }, 'jeton-mario');
dire(site.at(-1).action === 'espace_facture' && site.at(-1).user_id === MARIO.id, 'facture : le compte du jeton');
m = site.length; for (const a of ['mon_espace_ambassadeur', 'deposer_facture_ambassadeur', 'facture_ambassadeur']) for (const j of [undefined, 'faux']) { x = await appel({ action: a }, j); if (x.statut !== 401) dire(false, `${a} sans session valable`); }
dire(site.length === m, 'sans session valable : 401 partout, le site n est pas appelé');
for (const sous of ['suivi', 'suivi_verser', 'suivi_annuler', 'suivi_reglages', 'suivi_facture']) { x = await appel({ action: 'affiliation', sous_action: sous, id: 1 }, 'jeton-mario'); if (x.statut !== 403) dire(false, `${sous} ouvert à un élève`); }
dire(site.length === m, 'le suivi du back-office est refusé à un élève');
await appel({ action: 'affiliation', sous_action: 'suivi_verser', id: 3, date: '2027-02-01', par: 'quelqu un d autre' }, 'coach');
dire(site.at(-1).action === 'suivi_verser' && site.at(-1).par === 'nadir@trader360.fr', 'versement : signé par le coach connecté');
process.env.VERCEL_ENV = 'preview'; m = site.length;
x = await appel({ action: 'mon_espace_ambassadeur', exemple: 'aucun' }, 'jeton-mario'); const y = await appel({ action: 'affiliation', sous_action: 'suivi_verser', id: 1, date: '2027-02-01' }, 'coach');
dire(x.d.resultat.exemple === 'aucun' && y.d.resultat.exemple === true && site.length === m, 'préversion : données inventées, rien n est lu ni écrit chez les vrais ambassadeurs');
dire((await appel({ action: 'mon_espace_ambassadeur' })).statut === 401 && (await appel({ action: 'mon_espace_ambassadeur', exemple: '__proto__' }, 'jeton-mario')).d.resultat.exemple === 'plusieurs', 'préversion : la session reste exigée');
delete process.env.VERCEL_ENV;
console.log(ko ? `\n⛔ ${ko} défaut(s)` : '\nbanc vert'); process.exitCode = ko ? 1 : 0;
