// node outils/positions-extension-banc.mjs : le verrou membre de l extension « Positions by Trader 360 », sans Chrome ni réseau.
// ATTENDU, écrit avant de lire le résultat :
//  F1 pas de laissez-passer, ou périmé : non, et le serveur n est pas appelé
//  F2 laissez-passer + serveur qui dit oui : oui ; la réponse est gardée 6 h sans rappeler le serveur
//  F3 passé 6 h, le serveur est rappelé ; s il dit non : non, gardé 6 h aussi
//  F4 serveur injoignable ou en erreur : le dernier OUI tient 72 h, jamais au-delà ; un dernier non reste non
//  F5 nouveau laissez-passer : l ancienne réponse ne compte plus
//  F6 l appel part vers le journal qui a remis le laissez-passer, jamais ailleurs ; texte simple, sans cookie, rien dans l adresse
//  F7 le canal « pos360 » répond, un autre canal non ; l extension n écoute rien d autre
//  J1 membre.js fait contrôler le laissez-passer reçu du journal par le serveur, depuis la page, puis range le laissez-passer,
//     l adresse de la page et la réponse EN UNE FOIS ; serveur muet : le laissez-passer seul ; message mal formé : rien, aucun appel
//  J2 membre.js ne répond JAMAIS « présent » : sinon le journal croirait l extension d import installée
//  M1 un seul droit, « storage » ; deux sites, le journal et Tradovate, jamais TopstepX
//  M2 l extension d import ne contient plus rien de Positions
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
const ici = new URL('../extension-positions/', import.meta.url);
const lire = (f) => fs.readFileSync(new URL(f, ici), 'utf8');
let n = 0; const ok = (c, nom) => { assert.ok(c, nom); n++; };
const H = 3600 * 1000; const T0 = Date.UTC(2027, 0, 4, 8, 0, 0);
const PROD = 'https://www.journaltrader360.fr';
const APERCU = 'https://journal-trader-360-v2-git-preview-trader-360s-projects.vercel.app';

// ── fond.js dans un faux Chrome
function fond() {
  const m = { stock: {}, appels: [], serveur: { ok: true, status: 200, corps: { ok: true }, casse: false }, ecoutes: { message: [], connect: [], clic: [] } };
  const chrome = {
    storage: { local: { get: async (k) => Object.fromEntries((Array.isArray(k) ? k : [k]).filter((x) => x in m.stock).map((x) => [x, m.stock[x]])), set: async (v) => { Object.assign(m.stock, JSON.parse(JSON.stringify(v))); } }, session: { get: async () => ({}), set: async () => {}, remove: async () => {} } },
    runtime: { id: 'banc', onMessage: { addListener: (f) => m.ecoutes.message.push(f) }, onConnect: { addListener: (f) => m.ecoutes.connect.push(f) }, reload() {} },
    action: { onClicked: { addListener: (f) => m.ecoutes.clic.push(f) } }, tabs: {}, windows: {}, scripting: {},
  };
  const fetch = async (url, o) => { m.appels.push({ url, o }); if (m.serveur.casse) throw new Error('réseau'); return { ok: m.serveur.status < 400, status: m.serveur.status, json: async () => m.serveur.corps }; };
  const ctx = vm.createContext({ chrome, fetch, console, setTimeout, URL, Date, Promise, JSON, Error });
  vm.runInContext(lire('fond.js'), ctx);
  m.posMembre = (t) => vm.runInContext('posMembre', ctx)(t);
  return m;
}
const passe = (nom, fin, origine) => ({ passe: 'v1.' + nom, fin, origine, t: T0 });

let m = fond();
// F1
let r = await m.posMembre(T0); ok(r.membre === false && r.raison === 'absent' && m.appels.length === 0, 'F1 absent');
m.stock.pos360Passe = passe('a', T0 - 1, PROD); r = await m.posMembre(T0); ok(r.membre === false && r.raison === 'expire' && m.appels.length === 0, 'F1 périmé');
m.stock.pos360Passe = { passe: 12, fin: T0 + H }; r = await m.posMembre(T0); ok(r.membre === false && m.appels.length === 0, 'F1 mal formé');
// F2
m.stock.pos360Passe = passe('a', T0 + 30 * 24 * H, PROD);
r = await m.posMembre(T0); ok(r.membre === true && r.raison === 'controle' && m.appels.length === 1, 'F2 oui du serveur');
ok(m.stock.pos360Verdict.ok === true && m.stock.pos360Verdict.passe === 'v1.a' && m.stock.pos360Verdict.t === T0, 'F2 réponse rangée');
r = await m.posMembre(T0 + 6 * H - 1); ok(r.membre === true && r.raison === 'garde' && m.appels.length === 1, 'F2 gardé 6 h');
// F6 (sur le premier appel)
const a = m.appels[0];
ok(a.url === PROD + '/api/tradovate?action=pos-controle' && a.o.method === 'POST' && a.o.body === 'v1.a' && a.o.headers['Content-Type'] === 'text/plain' && a.o.credentials === 'omit' && !a.url.includes('v1.a'), 'F6 forme de l appel');
// F3
m.serveur.corps = { ok: false };
r = await m.posMembre(T0 + 6 * H); ok(r.membre === false && r.raison === 'refuse' && m.appels.length === 2, 'F3 rappel à 6 h, non');
r = await m.posMembre(T0 + 7 * H); ok(r.membre === false && r.raison === 'refuse' && m.appels.length === 2, 'F3 non gardé');
// F4 : un dernier non + panne = non
m.serveur.casse = true;
r = await m.posMembre(T0 + 13 * H); ok(r.membre === false && r.raison === 'injoignable' && m.appels.length === 3, 'F4 non + panne');
// F4 : un dernier oui + panne = oui 72 h, pas plus
m = fond(); m.stock.pos360Passe = passe('b', T0 + 30 * 24 * H, PROD);
r = await m.posMembre(T0); ok(r.membre === true, 'F4 départ oui');
m.serveur.casse = true;
r = await m.posMembre(T0 + 7 * H); ok(r.membre === true && r.raison === 'secours', 'F4 panne à 7 h : le oui tient');
r = await m.posMembre(T0 + 72 * H - 1); ok(r.membre === true && r.raison === 'secours', 'F4 panne à 72 h moins une : tient');
r = await m.posMembre(T0 + 72 * H); ok(r.membre === false && r.raison === 'injoignable', 'F4 panne à 72 h : non');
m.serveur.casse = false; m.serveur.status = 500;
r = await m.posMembre(T0 + 8 * H); ok(r.membre === true && r.raison === 'secours', 'F4 erreur 500 : comme une panne');
ok(m.stock.pos360Verdict.t === T0, 'F4 une panne ne rafraîchit pas la réponse gardée');
m = fond(); m.stock.pos360Passe = passe('c', T0 + 30 * 24 * H, PROD); m.serveur.casse = true;
r = await m.posMembre(T0); ok(r.membre === false && r.raison === 'injoignable', 'F4 jamais de oui sans serveur');
// une réponse datée du futur (horloge changée) ne compte pas
m = fond(); m.stock.pos360Passe = passe('d', T0 + 30 * 24 * H, PROD); m.stock.pos360Verdict = { passe: 'v1.d', ok: true, t: T0 + 24 * H }; m.serveur.corps = { ok: false };
r = await m.posMembre(T0); ok(r.membre === false && m.appels.length === 1, 'F4 réponse du futur ignorée');
// F5
m = fond(); m.stock.pos360Passe = passe('e', T0 + 30 * 24 * H, PROD); await m.posMembre(T0);
m.stock.pos360Passe = passe('f', T0 + 30 * 24 * H, PROD); m.serveur.corps = { ok: false };
r = await m.posMembre(T0 + H); ok(r.membre === false && m.appels.length === 2 && m.appels[1].o.body === 'v1.f', 'F5 nouveau laissez-passer recontrôlé');
// F6 : adresse
m = fond(); m.stock.pos360Passe = passe('g', T0 + H, APERCU); await m.posMembre(T0); ok(m.appels[0].url.startsWith(APERCU + '/api/'), 'F6 aperçu contrôlé par l aperçu');
m = fond(); m.stock.pos360Passe = passe('h', T0 + H, 'https://pirate.exemple'); await m.posMembre(T0); ok(m.appels[0].url.startsWith(PROD + '/api/'), 'F6 adresse inconnue : le vrai journal');
m = fond(); m.stock.pos360Passe = passe('i', T0 + H, undefined); await m.posMembre(T0); ok(m.appels[0].url.startsWith(PROD + '/api/'), 'F6 sans adresse : le vrai journal');
// F7
m = fond(); m.stock.pos360Passe = passe('j', Date.now() + 24 * H, PROD);
ok(m.ecoutes.connect.length === 1 && m.ecoutes.message.length === 0 && m.ecoutes.clic.length === 0, 'F7 un seul canal');
const port = (name) => { const p = { name, recus: [], f: null, onMessage: { addListener: (f) => { p.f = f; } }, postMessage: (x) => p.recus.push(x) }; return p; };
let p = port('pos360'); m.ecoutes.connect[0](p); p.f({ type: 'membre' }); await new Promise((x) => setTimeout(x, 20));
ok(p.recus.length === 1 && p.recus[0].membre === true, 'F7 le canal répond');
p.f({ type: 'autre' }); p.f(null); await new Promise((x) => setTimeout(x, 20)); ok(p.recus.length === 1, 'F7 autre demande ignorée');
p = port('autre'); m.ecoutes.connect[0](p); ok(p.f === null, 'F7 autre canal ignoré');
p = port('pos360'); p.postMessage = () => { throw new Error('onglet fermé'); }; m.ecoutes.connect[0](p); p.f({ type: 'membre' }); await new Promise((x) => setTimeout(x, 20)); n++; // ne doit pas lever d erreur

// ── membre.js dans une fausse page du journal
function journal(origine, serveur = { ok: true, corps: { ok: true }, casse: false }) {
  const j = { stock: {}, rangements: [], dits: [], envoyes: [], ecoutes: [], appels: [] };
  const window = { addEventListener: (t, f) => { if (t === 'message') j.ecoutes.push(f); }, postMessage: (d) => j.dits.push(d) };
  const chrome = { runtime: { getManifest: () => ({ version: '0.3.0' }), sendMessage: (x) => { j.envoyes.push(x); return Promise.resolve({ ok: true }); }, onMessage: { addListener() {} } }, storage: { local: { set: (v) => { j.rangements.push(Object.keys(v).sort().join('+')); Object.assign(j.stock, v); return Promise.resolve(); } } } };
  const fetch = async (url, o) => { j.appels.push({ url, o }); if (serveur.casse) throw new Error('réseau'); return { ok: serveur.ok, json: async () => serveur.corps }; };
  vm.runInContext(lire('membre.js'), vm.createContext({ window, chrome, fetch, location: { origin: origine }, Number, Date, Promise }));
  j.recoit = (data, de = {}) => j.ecoutes.forEach((f) => f({ source: 'source' in de ? de.source : window, origin: de.origin || origine, data }));
  return j;
}
const un = () => new Promise((x) => setTimeout(x, 15));
let j = journal(PROD);
j.recoit({ source: 't360-journal', type: 'membre', passe: 'v1.abc.def', fin: T0 + H }); await un();
ok(j.stock.pos360Passe && j.stock.pos360Passe.passe === 'v1.abc.def' && j.stock.pos360Passe.fin === T0 + H && j.stock.pos360Passe.origine === PROD && j.stock.pos360Passe.t > 0, 'J1 rangé avec l adresse');
ok(j.stock.pos360Verdict && j.stock.pos360Verdict.passe === 'v1.abc.def' && j.stock.pos360Verdict.ok === true && j.stock.pos360Verdict.t > 0, 'J1 réponse du serveur rangée');
ok(j.rangements.length === 1 && j.rangements[0] === 'pos360Passe+pos360Verdict', 'J1 en une fois');
ok(j.appels.length === 1 && j.appels[0].url === '/api/tradovate?action=pos-controle' && j.appels[0].o.method === 'POST' && j.appels[0].o.body === 'v1.abc.def' && j.appels[0].o.headers['Content-Type'] === 'text/plain', 'J1 contrôle depuis la page du journal');
ok(j.envoyes.length === 0, 'J1 rien d autre ne part');
j = journal(PROD, { ok: true, corps: { ok: false }, casse: false });
j.recoit({ source: 't360-journal', type: 'membre', passe: 'v1.non', fin: T0 + H }); await un();
ok(j.stock.pos360Verdict.ok === false && j.stock.pos360Verdict.passe === 'v1.non', 'J1 le non du serveur est rangé');
j = journal(PROD, { ok: true, corps: { ok: 'oui' }, casse: false });
j.recoit({ source: 't360-journal', type: 'membre', passe: 'v1.flou', fin: T0 + H }); await un();
ok(j.stock.pos360Verdict.ok === false, 'J1 seule la réponse « true » vaut oui');
for (const s of [{ ok: true, corps: null, casse: true }, { ok: false, corps: { ok: true }, casse: false }]) {
  j = journal(PROD, s); j.recoit({ source: 't360-journal', type: 'membre', passe: 'v1.seul', fin: T0 + H }); await un();
  ok(j.stock.pos360Passe.passe === 'v1.seul' && !('pos360Verdict' in j.stock) && j.rangements.join() === 'pos360Passe', 'J1 serveur muet ou en erreur : laissez-passer seul');
}
j = journal(PROD);
j.recoit({ source: 't360-journal', type: 'membre', passe: 12 }); j.recoit({ source: 't360-journal', type: 'membre', passe: 'x'.repeat(400) }); j.recoit({ source: 't360-journal', type: 'membre' });
j.recoit({ source: 'autre', type: 'membre', passe: 'v1.a' }); j.recoit({ source: 't360-journal', type: 'membre', passe: 'v1.a' }, { origin: 'https://pirate.exemple' }); j.recoit({ source: 't360-journal', type: 'membre', passe: 'v1.a' }, { source: {} }); await un();
ok(!('pos360Passe' in j.stock) && j.appels.length === 0 && j.rangements.length === 0, 'J1 mal formé ou venu d ailleurs : ignoré, aucun appel');
for (const type of ['presence', 'pret', 'recharger', 'ouvrir']) j.recoit({ source: 't360-journal', type, plateforme: 'tradovate' });
await un(); ok(j.dits.length === 0 && j.envoyes.length === 0 && j.appels.length === 0, 'J2 muet sur tous les messages de l import');

// ── manifest
const man = JSON.parse(lire('manifest.json'));
ok(man.manifest_version === 3 && man.name === 'Positions by Trader 360' && man.description.length <= 132, 'M1 nom et description');
ok(JSON.stringify(man.permissions) === '["storage"]' && !man.host_permissions && !man.optional_permissions && !man.action, 'M1 un seul droit');
ok(JSON.stringify(man.web_accessible_resources) === '[{"resources":["icone-128.png"],"matches":["https://trader.tradovate.com/*"]}]', 'M1 Tradovate ne voit que le logo, pour le bandeau réduit');
const par = Object.fromEntries(man.content_scripts.map((c) => [c.js.join('+'), c.matches.slice().sort().join(' ')]));
ok(Object.keys(par).length === 3 && par['tpsl.js'] === 'https://trader.tradovate.com/*' && par['positions.js'] === 'https://trader.tradovate.com/*' && par['membre.js'] === 'https://journal-trader-360-v2-git-preview-trader-360s-projects.vercel.app/* https://journaltrader360.fr/* https://www.journaltrader360.fr/*', 'M1 deux sites');
ok(man.content_scripts.every((c) => (c.js[0] === 'tpsl.js' ? c.world === 'MAIN' : !c.world) && c.js.every((f) => fs.existsSync(new URL(f, ici)))) && Object.values(man.icons).every((f) => fs.existsSync(new URL(f, ici))), 'M1 tous les fichiers existent');
const imp = new URL('../extension-tradovate/', import.meta.url);
ok(fs.readdirSync(imp).every((f) => !/positions|membre/.test(f) && (/\.png$/.test(f) || !/pos360/i.test(fs.readFileSync(new URL(f, imp), 'utf8')))), 'M2 rien de Positions dans l extension d import');
const code = lire('positions.js');
ok(/var DEMO_SEULEMENT = false;/.test(code), 'M1 écrit pareil sur compte réel et sur compte DEMO');
ok(!/\.click\(|new (Mouse|Pointer|Keyboard)Event|fetch\(|XMLHttpRequest|eval\(|innerHTML/.test(code), 'M1 positions.js ne clique pas, n appelle aucun serveur, n injecte rien');
// tpsl.js tourne dans la page de Tradovate : il ne change que le TP/SL du module, sur demande de positions.js
const tp = lire('tpsl.js');
ok(!/\.click\(|new (Mouse|Pointer|Keyboard)Event|fetch\(|XMLHttpRequest|eval\(|innerHTML|localStorage|cookie|password|placeOrder|placeOSO|orderStore/i.test(tp), 'M3 tpsl.js ne clique pas, ne passe aucun ordre, n appelle aucun serveur');
ok((tp.match(/onConfigChanged\(/g) || []).length === 1 && /multibracketConfig: mb/.test(tp), 'M3 tpsl.js écrit un seul réglage, le TP/SL');
ok(/var TPSL_DEMO_SEULEMENT = false;/.test(code) && /tpsl: false,/.test(code) && /pos360Tpsl: false/.test(code), 'M3 TP/SL pareil sur compte réel et DEMO, OFF au départ');

console.log('positions-extension-banc : ' + n + ' contrôles, tout passe');
