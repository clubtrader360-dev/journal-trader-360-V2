#!/usr/bin/env node
// Banc anti-doublon du brief (24/12/2026) : le vrai handler de production, avec Brevo,
// Resend et le tableur simulés. AUCUN appel réseau réel, aucun envoi.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const faux = `export async function getBriefRecipients() { return { stats: {}, recipients: [
  { email: 'a@test.fr', prenom: 'A', nom: 'A', statut: 'x', name: 'A' }, { email: 'b@test.fr', prenom: 'B', nom: 'B', statut: 'x', name: 'B' }] }; }`;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s.endsWith('tableur-recipients.js')) return { url: ${JSON.stringify('data:text/javascript,' + encodeURIComponent(faux))}, shortCircuit: true };
  return n(s, c); }`));
Object.assign(process.env, { VERCEL_ENV: 'production', CRON_SECRET: 's', SUPABASE_SERVICE_ROLE_KEY: 'x', RESEND_API_KEY: 'x', BREVO_API_KEY: 'x', BREVO_RELECTURE_MS: '0' });
delete process.env.DAILY_BRIEF_DRY_RUN;

const DATE = '2026-12-24', M = `Brief T360 — ${DATE}`, P = `Brief T360 PROSPECTS — ${DATE}`;
let b;
const neuf = (o = {}) => ({ campagnes: [], envois: [], resend: 0, sendNow: () => 'ok', lecture: () => 200, contacts: 200, ...o });
const camp = (id, name, liste, status) => ({ id, name, status, recipients: { lists: [liste] } });
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), m = o.method || 'GET';
  const rep = (s, j) => new Response(s === 204 ? null : JSON.stringify(j ?? {}), { status: s });
  if (u.includes('resend.com')) { b.resend++; return rep(200, { id: 'r' }); }
  if (!u.startsWith('https://api.brevo.com/v3')) throw new Error(`réseau interdit : ${u}`);
  const c = u.slice(24);
  if (c.startsWith('/contacts') && b.contacts !== 200) return rep(b.contacts);
  if (c.startsWith('/contacts/attributes')) return rep(200, { attributes: [{ name: 'STATUT_T360' }] });
  if (c.startsWith('/contacts/lists?')) return rep(200, { count: 2, lists: [{ id: 17, name: 'BRIEF QUOTIDIEN T360 (auto)' }, { id: 18, name: 'BRIEF PROSPECTS T360' }] });
  if (c.startsWith('/contacts')) return rep(200, { contacts: [] });
  if (c.startsWith('/emailCampaigns?')) { const s = b.lecture(); return rep(s, { campaigns: [...b.campagnes].reverse() }); }
  if (c === '/emailCampaigns' && m === 'POST') {
    const d = JSON.parse(o.body), id = 900 + b.campagnes.length;
    b.campagnes.push(camp(id, d.name, d.recipients.listIds[0], 'draft')); return rep(201, { id });
  }
  const id = Number(c.match(/^\/emailCampaigns\/(\d+)/)[1]), x = b.campagnes.find((k) => k.id === id);
  if (c.endsWith('/sendNow')) {
    const r = b.sendNow(x);
    if (r === 'refus') return rep(500);
    if (x.status === 'sent') return rep(400);
    x.status = 'sent'; b.envois.push(x.recipients.lists[0]);
    return rep(r === 'faux500' ? 500 : 204);
  }
  return rep(200, x);
};
const { default: handler } = await import('../api/cron/daily-brief.js');
const muet = ['log', 'warn', 'error'].map((k) => [k, console[k]]);
async function lancer() {
  let status, corps;
  const res = { status(s) { status = s; return this; }, json(j) { corps = j; return this; } };
  muet.forEach(([k]) => { console[k] = () => {}; });
  await handler({ method: 'POST', headers: { authorization: 'Bearer s' }, body: { date: DATE, brief_html: '<div class="brief-marche"><p>Test</p></div>' } }, res);
  muet.forEach(([k, f]) => { console[k] = f; });
  return { status, corps };
}
async function cas(nom, etat, f) { b = etat; await f(); console.log(`  ✅ ${nom}`); }

await cas('jour normal : membres puis prospects, une fois chacun', neuf(), async () => {
  const r = await lancer(); assert.equal(r.status, 200); assert.deepEqual(b.envois, [17, 18]); assert.equal(b.resend, 0);
});
await cas('faux 500 du 24/12 : reconnu comme parti, 200, puis relance sans aucun renvoi', neuf({ sendNow: (x) => (x.name === M ? 'faux500' : 'ok') }), async () => {
  let r = await lancer(); assert.equal(r.status, 200); assert.deepEqual(b.envois, [17, 18]);
  r = await lancer(); assert.equal(r.status, 200); assert.equal(r.corps.members.dejaPartie, true); assert.deepEqual(b.envois, [17, 18]); assert.equal(b.campagnes.length, 2);
});
await cas('situation exacte de 9h47 : membres déjà partis, prospects manquants → prospects seuls', neuf({ campagnes: [camp(249, M, 17, 'sent')] }), async () => {
  const r = await lancer(); assert.equal(r.status, 200); assert.deepEqual(b.envois, [18]); assert.equal(r.corps.campaignId, 249);
});
await cas('en file ou en cours d’envoi : considéré comme parti', neuf({ campagnes: [camp(1, M, 17, 'queued'), camp(2, P, 18, 'in_process')] }), async () => {
  await lancer(); assert.deepEqual(b.envois, []);
});
let panne = true;
await cas('vrai refus : 500, rien parti ; la relance réutilise le même brouillon', neuf({ sendNow: () => (panne ? 'refus' : 'ok') }), async () => {
  let r = await lancer(); assert.equal(r.status, 500); assert.deepEqual(b.envois, []); assert.equal(b.resend, 0);
  panne = false; r = await lancer(); assert.equal(r.status, 200); assert.deepEqual(b.envois, [17, 18]); assert.equal(b.campagnes.length, 2);
});
await cas('contrôle illisible : rien ne part, ni Brevo ni Resend', neuf({ lecture: () => 503 }), async () => {
  const r = await lancer(); assert.equal(r.status, 500); assert.deepEqual(b.envois, []); assert.equal(b.resend, 0);
});
await cas('campagne suspendue : rien ne part, erreur explicite', neuf({ campagnes: [camp(1, M, 17, 'suspended')] }), async () => {
  const r = await lancer(); assert.equal(r.status, 500); assert.deepEqual(b.envois, []); assert.equal(b.resend, 0);
});
await cas('brief de la veille ou autre liste : n’empêche pas l’envoi du jour', neuf({ campagnes: [camp(1, 'Brief T360 — 2026-12-23', 17, 'sent'), camp(2, M, 99, 'sent')] }), async () => {
  await lancer(); assert.deepEqual(b.envois, [17, 18]);
});
await cas('Brevo entièrement en panne : repli Resend conservé', neuf({ contacts: 503 }), async () => {
  const r = await lancer(); assert.equal(r.status, 200); assert.equal(r.corps.mode, 'resend_fallback'); assert.equal(b.resend, 2);
});
console.log('  Banc anti-doublon : 9 cas réussis.');
