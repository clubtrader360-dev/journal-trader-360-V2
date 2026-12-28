/**
 * BANC : « Virement reçu » ouvre les accès (21/10). La VRAIE route `api/coach/membres.js`
 * est appelée, avec un coach authentifié ; seuls les services externes sont doublés :
 *   - Supabase (auth et PostgREST), aux formes que lit supabase-js ;
 *   - le site (`/api/offres` : virement_recu, commande, acces_resultat) ;
 *   - l'impayé (22/12) : coupure totale puis retour à l'identique, et ce qui n'est jamais coupé ;
 *   - Resend (mail d'accès) et Brevo (liste MEMBRES T360).
 * Cas : nouvel élève, ancien élève qui rachète, présentiel, mail qui échoue puis
 * « Réessayer », commande annulée. Usage : node outils/acces-acheteur-banc.mjs
 */
process.env.SUPABASE_URL = 'https://journal.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.MAIL_EQUIPE = 'equipe@exemple.fr'; process.env.RESEND_API_KEY = 're_test'; process.env.BREVO_API_KEY = 'brevo'; process.env.BACKOFFICE_CLE = 'cle-bo'; process.env.SITE_URL = 'https://site.test';
let ko = 0; const dire = (ok, m, v) => { console.log((ok ? 'ok  ' : '⛔  ') + m + (v !== undefined ? '  ' + JSON.stringify(v).slice(0, 220) : '')); if (!ok) ko++; };

const E = { comptes: [{ id: 'coach-1', email: 'coach@trader360.fr' }, { id: 'ancien-1', email: 'ancien@exemple.fr' }], users: [], acces: [], mails: [], resend: [], brevo: [], site: [], resendEnPanne: false, statuts: {}, sansColonne: false, levees: [], eleve: null, authEnPanne: false };
const COMMANDES = {
  1: { id: 1, reference: 'T360-2026-0101', email: 'Nouveau@Exemple.fr', prenom: 'Nouvel', nom: 'Élève', statut: 'attente_virement', mode: 'virement', offre: { id: 1, type: 'formation', formation_cle: 'trader360' } },
  2: { id: 2, reference: 'T360-2026-0102', email: 'ancien@exemple.fr', prenom: 'Ancien', nom: 'Élève', statut: 'attente_virement', mode: 'virement', offre: { id: 1, type: 'formation', formation_cle: 'trader360' } },
  3: { id: 3, reference: 'T360-2026-0103', email: 'pres@exemple.fr', prenom: 'Pré', nom: 'Sentiel', statut: 'attente_virement', mode: 'virement', offre: { id: 2, type: 'presentiel', formation_cle: null } },
  4: { id: 4, reference: 'T360-2026-0104', email: 'panne@exemple.fr', prenom: 'Panne', nom: 'Mail', statut: 'attente_virement', mode: 'virement', offre: { id: 1, type: 'formation', formation_cle: 'trader360' } },
  5: { id: 5, reference: 'T360-2026-0105', email: 'annule@exemple.fr', prenom: 'A', nom: 'B', statut: 'annulee', mode: 'virement', offre: { id: 1, type: 'formation', formation_cle: 'trader360' } },
  6: { id: 6, reference: 'T360-2026-0106', email: 'carte3@exemple.fr', prenom: 'Carte', nom: 'Trois', statut: 'en_cours', mode: 'cb3', offre: { id: 1, type: 'formation', formation_cle: 'trader360' } },
  7: { id: 7, reference: 'T360-2026-0107', email: 'pasencore@exemple.fr', prenom: 'Pas', nom: 'Encore', statut: 'attente_paiement', mode: 'cb1', offre: { id: 1, type: 'formation', formation_cle: 'trader360' } },
};
for (const k of Object.values(COMMANDES)) k.created_at = '2026-10-22T09:59:00Z';
const json = (status, corps, h = {}) => new Response(corps === undefined ? '' : JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json', ...h } });
globalThis.fetch = async (entree, o = {}) => {
  const u = new URL(typeof entree === 'string' ? entree : entree.url); const m = (o.method || 'GET').toUpperCase();
  const corps = o.body ? JSON.parse(o.body) : null;
  if (u.host === 'site.test') {
    if (o.headers['x-backoffice-cle'] !== 'cle-bo') return json(401, { ok: false, motif: 'non autorisé' });
    E.site.push(corps); const k = COMMANDES[corps.id];
    if (corps.action === 'virement_recu') { if (!k) return json(404, { ok: false, motif: 'introuvable' }); if (k.statut === 'annulee') return json(409, { ok: false, motif: 'commande annulée : impossible de la marquer payée' }); k.statut = 'payee'; return json(200, { ok: true, resultat: { ...k } }); }
    if (corps.action === 'commande') return k ? json(200, { ok: true, resultat: { ...k } }) : json(404, { ok: false });
    if (corps.action === 'acces_resultat') { k.acces = corps.ok ? 'ouverts' : `erreur: ${corps.erreur}`; if (corps.ok) k.acces_ouverts_le = '2026-10-22T10:00:00Z'; return json(200, { ok: true, resultat: k }); }
    if (/^abonnement_/.test(corps.action)) return corps.email === 'frais@exemple.fr' ? json(200, { ok: true, resultat: { reference: 'T360-2026-0108', refuse_le: corps.action === 'abonnement_refuser' ? 'x' : null } }) : json(200, { ok: true, resultat: null });
    return json(400, { ok: false, motif: 'action inconnue' });
  }
  if (u.host === 'api.resend.com') { if (E.resendEnPanne) return json(422, { message: 'domaine non vérifié' }); E.resend.push(corps); return json(200, { id: `re_${E.resend.length}` }); }
  if (u.host === 'api.brevo.com') { E.brevo.push({ path: u.pathname, corps }); return json(201, { id: 1 }); }
  if (u.host !== 'journal.test') return json(404, {});
  const p = u.pathname;
  if (p === '/auth/v1/user' && (o.headers?.get?.('authorization') || o.headers?.Authorization || o.headers?.authorization) === 'Bearer jeton-eleve') return json(200, { ...E.comptes.find((x) => x.id === E.eleve), aud: 'authenticated' });
  if (p === '/auth/v1/user') return json(200, { id: 'coach-1', email: 'coach@trader360.fr', aud: 'authenticated' });
  if (p === '/auth/v1/admin/users' && m === 'POST') {
    if (E.comptes.some((c) => c.email === corps.email)) return json(422, { code: 'email_exists', msg: 'A user with this email address has already been registered' });
    const c = { id: `11111111-1111-4111-8111-${String(E.comptes.length + 1).padStart(12, "0")}`, email: corps.email, user_metadata: corps.user_metadata, created_at: '2026-10-22T10:00:00Z' }; E.comptes.push(c); return json(200, c);
  }
  if (p === '/auth/v1/admin/users' && m === 'GET') return json(200, { users: E.comptes, aud: 'authenticated' });
  if (p === '/auth/v1/admin/generate_link') { const c = E.comptes.find((x) => x.email === corps.email); return json(200, { action_link: `https://journal.test/verify?t=${c.id}`, email_otp: '', hashed_token: 'h', redirect_to: corps.redirect_to || '', verification_type: 'recovery', ...c }); }
  const mu = p.match(/^\/auth\/v1\/admin\/users\/(.+)$/);
  if (mu && m === 'PUT') { if (E.authEnPanne) return json(500, { msg: 'panne' }); const c = E.comptes.find((x) => x.id === mu[1]); if (!c) return json(404, { msg: 'User not found' }); if (corps.ban_duration) { if (!/^(none|\d+h)$/.test(corps.ban_duration)) return json(400, { msg: 'invalid format for ban duration' }); c.bloque = corps.ban_duration !== 'none'; } return json(200, c); }
  if (p === '/storage/v1/object/list/live-files') return json(200, Object.keys(E.fichiers || {}).map((name) => ({ name })));
  if (p === '/storage/v1/object/live-files' && m === 'DELETE') { corps.prefixes.forEach((x) => delete E.fichiers[x.replace('push/', '')]); return json(200, []); }
  if (p.startsWith('/storage/v1/object/live-files/push/')) return json(200, E.fichiers[p.split('/').pop()]);
  const table = p.replace('/rest/v1/', '');
  const eg = (c) => (u.searchParams.get(c) || '').replace(/^eq\./, '');
  if (table === 'acces_membre' && ['GET', 'PATCH'].includes(m)) {
    // ⛔ Avant la migration, PostgREST refuse la colonne : le double aussi.
    if (E.sansColonne && /suspension|retractation|levee|fin_abonnement/.test(u.search + (o.body || ''))) return json(400, { code: '42703', message: 'column acces_membre.suspension does not exist' });
    const l = E.acces.filter((x) => x.user_id === eg('user_id'));
    if (m === 'PATCH') { l.forEach((x) => Object.assign(x, corps)); return new Response(null, { status: 204 }); }
    return json(200, l.map((x) => ({ communaute_actif: false, journal_retire_le: null, suspension: null, ...x })));
  }
  if (table === 'users' && m === 'PATCH') { E.statuts[eg('uuid')] = corps.status; return new Response(null, { status: 204 }); }
  if (table === 'users' && m === 'GET' && eg('uuid') && eg('uuid') !== 'coach-1') return json(200, { role: 'student', status: E.statuts[eg('uuid')] || 'active' });
  if (table === 'users' && m === 'GET') return json(200, { role: 'coach', status: 'active' });
  if (table === 'users' && m === 'POST') { E.users.push(corps); return json(201); }
  if (table === 'acces_membre' && m === 'POST') { const l = Array.isArray(corps) ? corps[0] : corps; const deja = E.acces.find((x) => x.user_id === l.user_id); if (deja) Object.assign(deja, l); else E.acces.push(l); /* comme PostgREST : l upsert ne touche que les colonnes envoyées */ return json(201); }
  if (table === 'levees_retractation') { if (m === 'POST') { const l = { id: E.levees.length + 1, ...corps }; E.levees.push(l); return json(201, { id: l.id }); } Object.assign(E.levees.find((x) => String(x.id) === eg('id')), corps); return new Response(null, { status: 204 }); }
  if (table === 'formation_niveau_learnybox') return json(200, []);
  if (table === 'mails_envoyes' && m === 'POST') { E.mails.push(Array.isArray(corps) ? corps[0] : corps); return json(201); }
  return json(404, { message: `table ${table} non doublée` });
};

const { default: handler } = await import('../api/coach/membres.js');
async function appel(corps) {
  const req = { method: 'POST', headers: { authorization: 'Bearer jeton-coach', host: 'www.journaltrader360.fr', 'x-forwarded-proto': 'https' }, body: corps, query: {} };
  let statut = 0; let sortie = null;
  const res = { setHeader() {}, status(s) { statut = s; return res; }, json(d) { sortie = d; return res; } };
  await handler(req, res);
  return { statut, d: sortie };
}

console.log('— nouvel élève');
let r = await appel({ action: 'offres', sous_action: 'virement_recu', id: 1 });
const nouveau = E.comptes.find((c) => c.email === 'nouveau@exemple.fr');
dire(r.statut === 200 && r.d.resultat.acces.ok && r.d.resultat.acces.cree, 'réponse : accès ouverts, compte créé', r.d.resultat?.acces);
dire(!!nouveau, 'compte créé, adresse ramenée en minuscules');
const acc = E.acces.find((a) => a.user_id === nouveau?.id);
dire(acc && acc.formation_actif === true && acc.journal_actif === true, 'formation ET journal ouverts');
dire(E.users.some((x) => x.uuid === nouveau?.id && x.role === 'student' && x.status === 'active' && x.name === 'Nouvel Élève'), 'profil élève actif, nom complet');
dire(E.resend.some((x) => x.to.includes('nouveau@exemple.fr') && /mot de passe/i.test(x.subject + x.html)), 'mail d accès (choisir son mot de passe) parti à l élève');
const copie = E.resend.find((x) => x.to.includes('clubtrader360+copiecachee@gmail.com'));
dire(!!copie && copie.subject.includes('nouveau@exemple.fr') && copie.html.includes('re_1'), 'copie pour preuve : destinataire et référence Resend');
dire(!!copie && !copie.html.includes('journal.test/verify') && E.resend[0].html.includes('journal.test/verify'), 'le lien personnel est dans le mail de l élève, jamais dans la copie');
dire(E.mails.some((x) => x.email === 'nouveau@exemple.fr' && x.type === 'premiere_connexion' && !x.erreur), 'mail journalisé dans sa fiche');
dire(E.brevo.some((x) => x.path === '/v3/contacts' && x.corps.email === 'nouveau@exemple.fr' && x.corps.listIds.includes(7) && x.corps.updateEnabled), 'ajouté à la liste Brevo MEMBRES T360 (7)');
dire(COMMANDES[1].acces === 'ouverts' && COMMANDES[1].statut === 'payee', 'site : commande payée, accès notés ouverts');

console.log('— ancien élève qui rachète');
E.acces.push({ user_id: 'ancien-1', formation_actif: false, journal_actif: false });
const avant = E.comptes.length;
r = await appel({ action: 'offres', sous_action: 'virement_recu', id: 2 });
dire(r.d.resultat.acces.ok && r.d.resultat.acces.cree === false && E.comptes.length === avant, 'aucun doublon : compte existant retrouvé', r.d.resultat?.acces);
const accA = E.acces.find((a) => a.user_id === 'ancien-1'); if (accA.retractation_fin) accA.retractation_fin = null;
dire(accA.formation_actif && accA.journal_actif && accA.journal_retire_le === null, 'droits rouverts (formation et journal)');
dire(E.resend.some((x) => x.to.includes('ancien@exemple.fr')), 'mail d accès renvoyé');

console.log('— présentiel');
const nComptes = E.comptes.length; const nMails = E.resend.length;
r = await appel({ action: 'offres', sous_action: 'virement_recu', id: 3 });
dire(r.d.resultat.acces.ok && r.d.resultat.acces.sans_objet && E.comptes.length === nComptes && E.resend.length === nMails, 'payé, aucun compte ni mail d accès (offre sans compte)');

console.log('— le mail échoue, puis « Réessayer »');
E.resendEnPanne = true;
r = await appel({ action: 'offres', sous_action: 'virement_recu', id: 4 });
dire(r.statut === 200 && r.d.resultat.acces.ok === false && /Resend|mail/i.test(r.d.resultat.acces.erreur), 'échec rapporté au coach, pas masqué', r.d.resultat?.acces);
dire(String(COMMANDES[4].acces).startsWith('erreur') && COMMANDES[4].statut === 'payee', 'site : commande payée, accès notés EN ERREUR');
dire(E.mails.some((x) => x.email === 'panne@exemple.fr' && x.erreur), 'échec du mail journalisé dans la fiche');
E.resendEnPanne = false;
r = await appel({ action: 'offres', sous_action: 'ouvrir_acces', id: 4 });
dire(r.d.resultat.acces.ok && r.d.resultat.acces.cree === false && COMMANDES[4].acces === 'ouverts' && E.resend.some((x) => x.to.includes('panne@exemple.fr')), 'Réessayer : compte déjà créé retrouvé, mail parti, accès notés ouverts', r.d.resultat?.acces);
dire(E.comptes.filter((c) => c.email === 'panne@exemple.fr').length === 1, 'un seul compte malgré deux tentatives');

console.log('— commande annulée');
const n2 = E.comptes.length;
r = await appel({ action: 'offres', sous_action: 'virement_recu', id: 5 });
dire(r.statut === 409 && E.comptes.length === n2, 'refusée, aucun compte créé', r.d);
r = await appel({ action: 'offres', sous_action: 'ouvrir_acces', id: 5 });
dire(r.statut === 409 && E.comptes.length === n2, 'Réessayer sur une commande non payée : refusé');

console.log('— paiement Stripe confirmé (webhook du site, clé partagée, sans coach)');
async function appelSite(corps, cle = 'cle-bo') {
  const req = { method: 'POST', headers: { host: 'app.journaltrader360.fr', 'x-forwarded-proto': 'https', ...(cle ? { 'x-backoffice-cle': cle } : {}) }, body: corps, query: {} };
  let statut = 0; let sortie = null;
  await handler(req, { setHeader() {}, status(s) { statut = s; return this; }, json(d) { sortie = d; return this; } });
  return { statut, d: sortie };
}
const n3 = E.comptes.length;
r = await appelSite({ action: 'commande_payee', id: 6 }, null);
dire(r.statut === 401 && E.comptes.length === n3, 'sans clé : 401, rien créé');
r = await appelSite({ action: 'commande_payee', id: 6 }, 'cle-bo-fausse');
dire(r.statut === 401 && E.comptes.length === n3, 'clé fausse (même longueur ou non) : 401');
r = await appelSite({ action: 'commande_payee', id: 6 });
const c6 = E.comptes.find((c) => c.email === 'carte3@exemple.fr');
dire(r.statut === 200 && r.d.resultat.acces.ok && r.d.resultat.acces.cree && !!c6, '3 fois, 1re échéance payée (en cours) : compte créé', r.d);
dire(E.resend.some((x) => x.to.includes('carte3@exemple.fr')) && E.brevo.some((x) => x.corps?.email === 'carte3@exemple.fr' && x.corps.listIds.includes(7)), 'mail d accès + liste MEMBRES T360');
dire(COMMANDES[6].acces === 'ouverts' && E.site.some((x) => x.action === 'commande' && x.id === 6), 'commande RELUE chez le site, résultat rapporté');
const nMails6 = E.resend.length;
r = await appelSite({ action: 'commande_payee', id: 6 });
dire(r.statut === 200 && r.d.resultat.acces.deja && E.resend.length === nMails6, 'second appel : déjà ouverts, aucun second mail');
r = await appelSite({ action: 'commande_payee', id: 7 });
dire(r.statut === 409 && !E.comptes.some((c) => c.email === 'pasencore@exemple.fr'), 'commande pas encore payée : 409, aucun compte');
r = await appelSite({ action: 'commande_payee', id: 'x' });
dire(r.statut === 400, 'id illisible : 400');

console.log('— impayé : tout couper, puis tout rendre');
COMMANDES[6].created_at = '2026-10-22T09:59:00Z';
const droits6 = () => E.acces.find((a) => a.user_id === c6.id);
const avant6 = { ...droits6() };
r = await appelSite({ action: 'acces_impaye', id: 6, etat: 'couper' }, null); dire(r.statut === 401 && !c6.bloque, 'sans clé : 401');
r = await appelSite({ action: 'acces_impaye', id: 6, etat: 'couper' }); dire(r.statut === 409 && !c6.bloque, 'commande non marquée chez le site : refusé');
COMMANDES[6].acces_coupes_le = '2026-12-01T04:00:00Z';
E.authEnPanne = true; r = await appelSite({ action: 'acces_impaye', id: 6, etat: 'couper' }); E.authEnPanne = false;
dire(r.statut === 500 && droits6().suspension.formation === true, 'coupure interrompue : dite en erreur, état d avant gardé');
r = await appelSite({ action: 'acces_impaye', id: 6, etat: 'couper' });
const d6 = droits6();
dire(r.d.resultat?.coupe && !d6.formation_actif && !d6.journal_actif && !d6.communaute_actif && E.statuts[c6.id] === 'revoked' && c6.bloque, 'formation, journal, communauté, replays, lives et connexion : tout est coupé', d6);
dire(d6.suspension.formation === true && d6.suspension.journal === true && d6.suspension.statut === "active", 'état d avant intact malgré les deux passages', d6.suspension);
r = await appelSite({ action: 'acces_impaye', id: 6, etat: 'retablir' });
dire(r.d.resultat?.rendu && droits6().formation_actif && droits6().journal_actif && droits6().communaute_actif === !!avant6.communaute_actif && !droits6().journal_retire_le && droits6().suspension === null && E.statuts[c6.id] === 'active' && !c6.bloque, 'règlement : tout revient comme avant', droits6());
r = await appelSite({ action: 'acces_impaye', id: 6, etat: 'retablir' }); dire(r.statut === 200 && r.d.resultat.rendu === false, 'rétablir deux fois : sans effet');
await appelSite({ action: 'acces_impaye', id: 6, etat: 'couper' });
r = await appel({ action: 'droits', user_id: c6.id, formation: true });
dire(r.statut === 200 && !c6.bloque && E.statuts[c6.id] === 'active', 'un coach rouvre à la main : la suspension entière est levée');
COMMANDES[2].acces_coupes_le = 'x'; COMMANDES[2].created_at = '2026-12-01T00:00:00Z'; E.comptes.find((c) => c.id === 'ancien-1').created_at = '2025-01-01T00:00:00Z';
r = await appelSite({ action: 'acces_impaye', id: 2, etat: 'couper' });
dire(/existait avant/.test(r.d.resultat?.retenu || '') && !E.comptes.find((c) => c.id === 'ancien-1').bloque, 'ancien élève : jamais coupé tout seul', r.d.resultat);
E.sansColonne = true; r = await appel({ action: 'droits', user_id: c6.id, formation: true }); E.sansColonne = false;
dire(r.statut === 200, 'migration absente : le coach règle les droits comme avant');

console.log('— les 14 jours : dates');
const { dernierJour, finDelai } = await import('../api/_lib/delai-retractation.js');
dire(dernierJour('2026-12-22T17:00:00Z') === '2027-01-05' && finDelai('2026-12-22T17:00:00Z') === '2027-01-05T23:00:00.000Z', 'commande du 22/12 : dernier jour le 5 janvier, ouverture le 6 à minuit (Paris)');
dire(dernierJour('2026-12-18T12:00:00Z') === '2027-01-04', 'le délai finirait le vendredi 1er janvier : reporté au lundi 4');
dire(dernierJour('2027-06-30T22:30:00Z') === '2027-07-15', 'commande à 0 h 30 le 1er juillet à Paris : c est bien le 1er, fin le 15');
dire(dernierJour('2027-03-15T10:00:00Z') === '2027-03-30' && finDelai('2027-03-15T10:00:00Z') === '2027-03-30T22:00:00.000Z', 'lundi de Pâques (29/03/2027) sauté, heure d été');

console.log('— les 14 jours : niveaux fermés, puis levée signée');
const signer = async (corps, jeton = 'jeton-eleve') => { let st = 0; let so = null; await handler({ method: 'POST', headers: { host: 'app.journaltrader360.fr', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: { action: 'lever_retractation', ...corps }, query: {} }, { setHeader() {}, status(x) { st = x; return this; }, json(d) { so = d; return this; } }); return { statut: st, d: so }; };
COMMANDES[8] = { ...COMMANDES[6], id: 8, reference: 'T360-2026-0108', email: 'frais@exemple.fr', prenom: 'Frais', nom: 'Arrivé', created_at: new Date().toISOString(), acces: undefined, acces_ouverts_le: undefined, acces_coupes_le: undefined };
await appelSite({ action: 'commande_payee', id: 8 });
const c8 = E.comptes.find((c) => c.email === 'frais@exemple.fr'); const a8 = () => E.acces.find((a) => a.user_id === c8.id); E.eleve = c8.id;
dire(a8().retractation_fin === finDelai(COMMANDES[8].created_at) && a8().retractation_commande === 'T360-2026-0108', 'paiement : le délai est posé avec la date de la commande', a8());
for (const n of ['intermediaire', 'confirme']) { r = await appel({ action: 'niveau', user_id: c8.id, niveau: n }); dire(r.statut === 409 && !a8().niveau, `coach, ${n} : refusé`, r.d.motif); }
r = await appel({ action: 'niveau', user_id: c8.id, niveau: 'debutant' }); dire(r.statut === 200, 'débutant : permis');
const bon = { nom: 'Frais Arrivé', demande: true, perte: true, version: '2026-12-22' };
r = await signer(bon, null); dire(r.statut === 401, 'signer sans session : 401');
for (const [c, m] of [[{ ...bon, perte: false }, 'une case non cochée'], [{ ...bon, nom: 'Frais' }, 'nom incomplet'], [{ ...bon, version: 'x' }, 'ancien texte']]) { r = await signer(c); dire(r.statut >= 400 && !E.levees.length && !a8().levee_le, `refusé : ${m}`, r.d.motif); }
E.resendEnPanne = true; r = await signer(bon); E.resendEnPanne = false;
dire(r.statut === 502 && !a8().levee_le, 'confirmation non partie : rien n est levé');
const nR = E.resend.length; r = await signer(bon);
const pv = E.levees.at(-1); const ma = E.resend.slice(nR);
dire(r.statut === 200 && a8().levee_le && pv.nom_signe === 'Frais Arrivé' && /perds mon droit/.test(pv.texte.perte) && pv.confirme_le, 'signé : preuve en base, confirmation datée', pv);
dire(ma[0]?.to.includes('frais@exemple.fr') && /expressément/.test(ma[0].html) && ma[0].html.includes('T360-2026-0108') && ma[1]?.to.includes('equipe@exemple.fr') && /^Contrat,/.test(ma[1].subject), 'mail au membre avec le texte signé, équipe prévenue avec la copie');
r = await signer(bon); dire(r.d.resultat?.deja && E.resend.length === nR + 2, 'signer deux fois : un seul mail');
r = await appel({ action: 'niveau', user_id: c8.id, niveau: 'confirme' }); dire(r.statut === 409, 'levée signée : le Confirmé reste fermé', r.d.motif);
r = await appel({ action: 'niveau', user_id: c8.id, niveau: 'intermediaire' }); dire(r.statut === 200 && a8().niveau === 'intermediaire', 'levée signée : l Intermédiaire s ouvre');
a8().retractation_fin = new Date(Date.now() - 1000).toISOString(); a8().levee_le = null; a8().niveau = null;
r = await appel({ action: 'niveau', user_id: c8.id, niveau: 'confirme' }); dire(r.statut === 200, 'après les 14 jours : rien à signer, le coach ouvre');
r = await signer(bon); dire(r.statut === 409, 'signer après les 14 jours : inutile, dit au membre', r.d.motif);
r = await appel({ action: 'niveau', user_id: 'ancien-1'.length ? c6.id : '', niveau: 'intermediaire' }); dire(r.statut === 200, 'commande d octobre : délai passé, niveau libre');
E.sansColonne = true; r = await appel({ action: 'niveau', user_id: c8.id, niveau: 'intermediaire' }); E.sansColonne = false; dire(r.statut === 200, 'migration absente : le back-office marche comme avant');

console.log('— abonnement terminé : tout sauf la formation');
const ab = COMMANDES[8]; c8.created_at = ab.created_at; E.fichiers = { 'a.json': { uid: c8.id }, 'b.json': { uid: 'autre' } };
Object.assign(a8(), { formation_actif: true, journal_actif: true, communaute_actif: true });
r = await appelSite({ action: 'abonnement_fin', id: 8 }, null); dire(r.statut === 401 && a8().journal_actif, 'sans clé : 401');
r = await appelSite({ action: 'abonnement_fin', id: 8 }); dire(r.statut === 409 && a8().journal_actif, 'commande non marquée terminée : refusé');
ab.renouvellement_arrete_le = 'x'; ab.acces_fermes_le = 'x';
E.sansColonne = true; r = await appelSite({ action: 'abonnement_fin', id: 8 }); E.sansColonne = false; dire(r.statut === 500 && a8().journal_actif, 'migration absente : dit en erreur, rien fermé à moitié');
r = await appelSite({ action: 'abonnement_fin', id: 8 });
dire(r.d.resultat?.ferme && a8().formation_actif && !a8().journal_actif && !a8().communaute_actif && a8().journal_retire_le && a8().fin_abonnement_le && !c8.bloque, 'formation gardée, journal et communauté fermés, il peut encore se connecter', a8());
dire(!E.fichiers['a.json'] && E.fichiers['b.json'], 'ses appareils ne reçoivent plus de notifications, ceux des autres oui');
r = await appel({ action: 'droits', user_id: c8.id, journal: true }); dire(a8().journal_actif && a8().fin_abonnement_le === null, 'il revient : rouvrir le journal rend tout');
COMMANDES[2].renouvellement_arrete_le = 'x'; COMMANDES[2].acces_fermes_le = 'x';
r = await appelSite({ action: 'abonnement_fin', id: 2 }); dire(/existait avant/.test(r.d.resultat?.retenu || ''), 'ancien élève : jamais fermé tout seul');

console.log('— programme des anciens membres (28/12)');
E.comptes.push({ id: '11111111-1111-4111-8111-0000000000aa', email: 'fini@exemple.fr', created_at: '2025-06-01T10:00:00Z' });
const uf = E.comptes.at(-1); E.acces.push({ user_id: uf.id, formation_actif: true, journal_actif: false, communaute_actif: false, journal_retire_le: 'avant', fin_abonnement_le: 'avant', suspension: null });
const af = () => E.acces.find((x) => x.user_id === uf.id);
COMMANDES[20] = { id: 20, reference: 'T360-2027-0020', email: 'fini@exemple.fr', prenom: 'An', nom: 'Cien', statut: 'en_cours', mode: 'mensuel', created_at: '2027-01-05T10:00:00Z', offre: { id: 9, type: 'formation', formation_cle: 'trader360' } };
COMMANDES[21] = { ...COMMANDES[20], id: 21, reference: 'T360-2027-0021', email: 'personne@exemple.fr' };
let nm = E.resend.length; const nc = E.comptes.length; E.levees = E.levees || [];
r = await appelSite({ action: 'commande_payee', id: 20 });
dire(af().formation_actif && af().journal_actif && af().communaute_actif && af().journal_retire_le === null && af().fin_abonnement_le === null, 'inscrit : toutes les rubriques rouvertes', af());
dire(af().programme_anciens === true && E.acces.filter((x) => x.programme_anciens).length === 1, 'marqué du programme, lui seul');
dire(E.resend.length === nm && E.comptes.length === nc, 'aucun mail de première connexion, aucun compte créé');
dire(!af().retractation_fin && !af().delai_fin, 'aucun délai de 14 jours posé sur ses niveaux');
r = await appelSite({ action: 'commande_payee', id: 21 });
dire(E.comptes.length === nc && /à rattacher/.test(COMMANDES[21].acces || ''), 'adresse sans compte : rien créé, dit en erreur', COMMANDES[21].acces);
COMMANDES[20].acces_coupes_le = 'x';
r = await appelSite({ action: 'acces_impaye', id: 20, etat: 'couper' });
dire(af().formation_actif && !af().journal_actif && !af().communaute_actif && af().journal_retire_le && af().fin_abonnement_le && !uf.bloque && !['revoked'].includes(E.statuts[uf.id]), 'impayé : la formation reste, il peut se connecter, le reste passe sous cadenas');
r = await appelSite({ action: 'acces_impaye', id: 20, etat: 'couper' }); dire(af().suspension && af().suspension.journal === true, 'coupé deux fois : l état d avant n est pas écrasé');
r = await appelSite({ action: 'acces_impaye', id: 20, etat: 'retablir' });
dire(af().journal_actif && af().communaute_actif && af().fin_abonnement_le === null && af().suspension === null, 'il règle : tout rouvre');
COMMANDES[20].renouvellement_arrete_le = 'x'; COMMANDES[20].acces_fermes_le = 'x';
r = await appelSite({ action: 'abonnement_fin', id: 20 });
dire(r.d.resultat?.ferme && af().formation_actif && !af().journal_actif && !af().communaute_actif && af().fin_abonnement_le, 'il arrête : formation gardée, reste fermé, même avec un compte ancien');

console.log('— mon abonnement');
const abo = async (corps, jeton = 'jeton-eleve') => { let st = 0; let so = null; await handler({ method: 'POST', headers: { host: 'x', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) }, body: { action: 'mon_abonnement', ...corps }, query: {} }, { setHeader() {}, status(x) { st = x; return this; }, json(d) { so = d; return this; } }); return { statut: st, d: so }; };
const nS = E.site.length; r = await abo({ refuser: true }, null); dire(r.statut === 401 && E.site.length === nS, 'sans session : 401, le site n est pas appelé');
r = await abo({}); dire(r.statut === 200 && !r.d.resultat.refuse_le && E.site.at(-1).action === 'abonnement_lire', 'lire : aucune demande d arrêt');
r = await abo({ refuser: true, email: 'victime@exemple.fr' }); dire(r.statut === 200 && E.site.at(-1).action === 'abonnement_refuser' && E.site.at(-1).email === 'frais@exemple.fr', 'refuser : toujours l adresse du compte connecté, jamais celle du navigateur');

console.log('— garde');
const req = { method: 'POST', headers: { host: 'x' }, body: { action: 'offres', sous_action: 'virement_recu', id: 1 }, query: {} };
let s0 = 0; await handler(req, { setHeader() {}, status(s) { s0 = s; return this; }, json() { return this; } });
dire(s0 === 401, 'sans session coach : 401');
dire(1 !== 2, 'témoin');
console.log(ko ? '\n⛔ défauts' : '\nbanc vert'); process.exitCode = ko ? 1 : 0;
