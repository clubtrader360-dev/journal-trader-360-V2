// node outils/crosstrade-banc.mjs : exécutions CrossTrade → trades du journal, sans réseau.
import assert from 'node:assert';
import { enTrades, lireExecutions, heureParis, comptesDe } from '../api/tradovate/_lib/crosstrade.js';
let n = 0;
const f = (action, qty, price, sec, o = {}) => ({ executionId: `tv:demo:${++n}`, fillId: n, accountId: 1, accountName: 'LTD2', environment: 'demo', instrument: 'MES 03-27', root: 'MES', action, qty, price, commission: 0.5 * qty, fees: 0, timestamp: new Date(Date.UTC(2026, 11, 22, 11, 35, 1 + sec)).toISOString(), ...o });
// Le vrai trade de Manu du 22/12 : attendu -4,75 $ net, 1 $ de frais, 12h35 à Paris.
let [t, ...r] = enTrades([f('Buy', 1, 7389.5, 0), f('Sell', 1, 7388.75, 23)]);
assert.equal(r.length, 0);
assert.deepEqual([t.instrument, t.direction, t.quantity, t.entry_price, t.exit_price, t.fees, t.manual_pnl, t.entry_time, t.exit_time, t.trade_date],
  ['MES', 'LONG', 1, 7389.5, 7388.75, 1, -4.75, '2026-12-22T12:35:01', '2026-12-22T12:35:24', '2026-12-22']);
// Deux entrées, sorties en plusieurs fois, données dans le désordre : une ligne par entrée, premier entré premier sorti.
const l = [f('Buy', 3, 5000, 0), f('Buy', 2, 5002, 1), f('Sell', 2, 5008, 2), f('Sell', 3, 5010, 3)];
assert.deepEqual(enTrades([l[3], l[0], l[2], l[1]]).map((x) => [x.quantity, x.entry_price, x.exit_price, x.fees, x.manual_pnl]), [[3, 5000, 5008.6667, 3, 127], [2, 5002, 5010, 2, 78]]);
// Le même ordre exécuté en deux fois reste une seule entrée, au prix moyen.
const u = enTrades([{ ...l[0], orderId: 'A' }, { ...l[1], orderId: 'A' }, l[2], l[3]]);
assert.deepEqual(u.map((x) => [x.quantity, x.entry_price, x.exit_price, x.manual_pnl]), [[5, 5000.8, 5009.2, 205]]);
// Retournement : 2 trades, frais partagés (total = total réel).
const rev = enTrades([f('Buy', 3, 100, 0), f('Sell', 5, 110, 1), f('Buy', 2, 105, 2)]);
assert.deepEqual(rev.map((x) => [x.direction, x.quantity, x.fees, x.manual_pnl]), [['LONG', 3, 3, 147], ['SHORT', 2, 2, 48]]);
assert.notEqual(rev[0].external_id, rev[1].external_id);
// Position encore ouverte : rien. Contrat inconnu : pas de P&L inventé.
assert.equal(enTrades([f('Buy', 1, 1, 0)]).length, 0);
assert.equal(enTrades([f('Buy', 1, 1, 0, { root: 'XX' }), f('Sell', 1, 2, 1, { root: 'XX' })])[0].manual_pnl, null);
assert.equal(heureParis('2026-07-01T22:30:00.000Z'), '2026-07-02T00:30:00');
// Pagination, doublons, et GET seulement.
const appels = [];
const pages = [{ data: [l[0], l[1]], nextCursor: 'a b' }, { data: [l[1], l[2]], nextCursor: null }];
const x = await lireExecutions({ cle: 'k', depuis: '2026-12-22', faire: async (u, o) => { appels.push([u, o.method]); return { ok: true, status: 200, json: async () => pages[appels.length - 1] }; } });
assert.equal(x.length, 3); assert.ok(appels[1][0].includes('cursor=a%20b')); assert.ok(appels.every((a) => a[1] === 'GET'));
await assert.rejects(lireExecutions({ cle: 'k', depuis: 'x', faire: async () => ({ ok: false, status: 403, json: async () => ({ error: 'tradovate_not_linked' }) }) }), /tradovate_not_linked/);
assert.deepEqual(comptesDe(l), [{ id: 1, nom: 'LTD2', env: 'demo' }]);
console.log('ok : trades, frais, heures, pagination, lecture seule');
