// Banc hors réseau du secours POC (14/12/2026) : node outils/poc-depot-banc.mjs
import assert from 'node:assert/strict';
import { esMinutesDeposees, nomFichierPoc } from '../api/_lib/marche/poc-depot.js';
import { pocControle } from '../api/_lib/marche/poc.js';

// Une séance du vendredi 11/12/2026 : 390 minutes 9h30-15h59, volume concentré vers 7 060.
const barres = [];
for (let i = 0; i < 390; i++) {
  const h = 9 + Math.floor((30 + i) / 60), m = (30 + i) % 60;
  const c = 7060 + Math.round(8 * Math.sin(i / 25)) * 0.25 + (i > 380 ? (7068.75 - 7060) * (i - 380) / 9 : 0);
  barres.push({ date: '20261211', hhmm: h * 100 + m, haut: c + 0.5, bas: c - 0.5, cloture: c, volume: i % 50 === 0 ? 9000 : 2000 });
}
barres.at(-1).cloture = 7068.75; barres.at(-1).haut = 7069; barres.at(-1).bas = 7068.5;
const depot = { date: '2026-12-11', contrat: 'ESZ26', releveA: '2026-12-12T13:17:00Z', barres };
const lire = (contenu) => async (url) => { lire.vu = url; return JSON.stringify(contenu); };

assert.equal(nomFichierPoc('2026-12-11', 'ESZ26'), 'poc/2026-12-11_ESZ26.json');

// 1. Le dépôt valide rend les minutes, et le POC passe les contrôles avec le règlement du jour.
const mn = await esMinutesDeposees('ESZ26', '2026-12-11', { lire: lire(depot) });
assert.match(lire.vu, /donnees-marche\/poc\/2026-12-11_ESZ26\.json$/);
assert.equal(mn.barres.length, 390);
const p = pocControle(mn.barres, { reglement: 7068.75, hautJour: 7075, basJour: 7055 });
assert.equal(typeof p.valeur, 'number', p.motif);
console.log(`✅ dépôt valide : POC ${p.valeur} sur ${p.minutes} minutes`);

// 2. Un dépôt d'une autre séance ou d'un autre contrat est refusé.
await assert.rejects(esMinutesDeposees('ESZ26', '2026-12-14', { lire: lire(depot) }), /daté du 2026-12-11/);
await assert.rejects(esMinutesDeposees('ESH27', '2026-12-11', { lire: lire(depot) }), /contrat ESZ26/);
console.log('✅ autre séance / autre contrat refusés');

// 3. Le règlement d'un autre contrat fait tomber le POC en n/d (contrôle de poc.js gardé).
assert.match(pocControle(mn.barres, { reglement: 7132.5 }).motif || '', /autre contrat/);
console.log('✅ règlement incohérent : POC refusé');

// 4. Dépôt absent (HTTP 404) : l'erreur remonte, donc n/d avec motif.
await assert.rejects(esMinutesDeposees('ESZ26', '2026-12-11', { lire: async () => { throw new Error('HTTP 404'); } }), /HTTP 404/);
console.log('✅ dépôt absent : erreur remontée');
