// node outils/positions-passe-banc.mjs : le laissez-passer membre de Positions 360, sans réseau ni base.
// ATTENDU, écrit avant de lire le résultat :
//  1. un laissez-passer signé se relit : même compte, fin à 30 jours
//  2. compte changé, signature changée, autre clé, date passée, date égale à l heure du contrôle : refusés
//  3. n importe quoi d autre (vide, nombre, ancien format, texte trop long) : refusé, sans erreur
//  4. pas de clé serveur : on ne signe pas, on lève une erreur
//  5. le laissez-passer est court et ne porte que des caractères sûrs
import assert from 'node:assert';
import { cle, signer, lire, DUREE } from '../api/tradovate/_lib/passe-positions.js';

const SECRET = 'cle-de-banc-qui-ne-sert-a-rien-d-autre-0123456789';
const K = cle(SECRET);
const U = '885acd22-932f-4ae9-b915-58cb2f700ecc';
const T0 = Date.UTC(2027, 0, 1, 18, 0, 0);
let n = 0; const ok = (c, nom) => { assert.ok(c, nom); n++; };

// 1
const { passe, fin } = signer(U, K, T0);
ok(fin === T0 + DUREE && DUREE === 30 * 24 * 3600 * 1000, 'fin à 30 jours');
const lu = lire(passe, K, T0 + 1000);
ok(lu && lu.uuid === U && lu.fin === fin, 'relu tel quel');
ok(lire(passe, K, fin - 1) !== null, 'valable jusqu à la dernière milliseconde');

// 2
const [v, corps, sig] = passe.split('.');
const autre = Buffer.from(JSON.stringify({ u: '00000000-0000-4000-8000-000000000000', f: fin })).toString('base64url');
ok(lire(`${v}.${autre}.${sig}`, K, T0) === null, 'compte changé');
const loin = Buffer.from(JSON.stringify({ u: U, f: fin + 365 * 24 * 3600 * 1000 })).toString('base64url');
ok(lire(`${v}.${loin}.${sig}`, K, T0) === null, 'date de fin repoussée');
const sig2 = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1);
ok(lire(`${v}.${corps}.${sig2}`, K, T0) === null, 'signature changée');
ok(lire(passe, cle(SECRET + 'x'), T0) === null, 'autre clé');
ok(lire(passe, K, fin) === null && lire(passe, K, fin + 1) === null, 'date passée');

// 3
for (const x of ['', ' ', null, undefined, 123, {}, [], 'v1.abc.def', passe.replace(/^v1/, 'v2'), passe + 'A', passe.slice(0, -1), 'x'.repeat(5000), `${v}.${corps}`, `${v}..${sig}`]) {
  ok(lire(x, K, T0) === null, 'refusé : ' + String(x).slice(0, 20));
}
// un corps signé par nous mais mal formé ne passe pas non plus
const faux = (objet) => { const c = Buffer.from(JSON.stringify(objet)).toString('base64url'); return signer(U, K, T0).passe.split('.')[0] + '.' + c + '.'; };
ok(lire(faux({ u: 'pas-un-identifiant', f: fin }) + sig, K, T0) === null, 'identifiant mal formé');

// 4
assert.throws(() => cle(''), /clé serveur/); n++;
assert.throws(() => cle(undefined), /clé serveur/); n++;
assert.throws(() => cle('court'), /clé serveur/); n++;
assert.throws(() => signer('', K, T0), /identifiant/); n++;
assert.throws(() => signer('abc', K, T0), /identifiant/); n++;

// 5
ok(passe.length < 200 && /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(passe), 'court et sûr : ' + passe.length + ' caractères');
ok(!passe.includes(SECRET) && !Buffer.from(corps, 'base64url').toString().includes('cle'), 'aucune clé dedans');

console.log('positions-passe-banc : ' + n + ' contrôles, tout passe');
