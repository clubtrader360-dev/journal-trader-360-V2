// node outils/extension-banc.mjs : lignes « Fills » lues par l extension → journal, sans réseau.
// Jeu de contrôle : les vraies exécutions de Manu de décembre 2026 et ses 15 trades saisis à la main.
import assert from 'node:assert';
import { verifier, preparer, fraisContrat } from '../api/tradovate/_lib/extension.js';
const UN = 'LTD150101792470001'; const DEUX = 'LTD150101792470002';
const A1 = `737552430437|S|1|7115.50|ESH7|12/17/2026 15:09:18;737552430473|B|1|7115.25|ESH7|12/17/2026 15:10:38;737552430509|S|1|7154.00|ESH7|12/17/2026 15:45:14;737552430528|B|1|7158.75|ESH7|12/17/2026 15:45:38;737552430571|S|1|7170.50|ESH7|12/17/2026 15:52:23;737552430590|B|1|7175.25|ESH7|12/17/2026 15:55:00;737552430608|S|1|7181.75|ESH7|12/17/2026 16:04:15;737552430628|B|1|7188.25|ESH7|12/17/2026 16:06:03;737552430682|S|1|7196.25|ESH7|12/17/2026 16:15:41;737552430715|B|1|7196.25|ESH7|12/17/2026 16:26:41;737552430731|S|1|7192.00|ESH7|12/17/2026 16:28:02;737552430758|B|1|7192.00|ESH7|12/17/2026 16:29:48;737552430770|B|1|7190.25|ESH7|12/17/2026 16:32:48;737552430797|B|1|7189.00|ESH7|12/17/2026 16:33:44;737552430848|S|1|7198.25|ESH7|12/17/2026 16:46:33;737552430853|S|1|7198.25|ESH7|12/17/2026 16:46:33;737552430024|B|1|7007.50|ESZ6|12/11/2026 09:05:00;737552430035|S|1|7003.00|ESZ6|12/11/2026 09:16:24;737552430044|B|1|7003.50|ESZ6|12/11/2026 09:16:39;737552430067|S|1|7004.50|ESZ6|12/11/2026 09:17:00;737552430175|B|1|6994.00|ESZ6|12/11/2026 09:28:58;737552430206|S|1|6998.00|ESZ6|12/11/2026 09:29:23;737552430278|B|1|7014.00|ESZ6|12/11/2026 09:36:10;737552430301|S|1|7009.25|ESZ6|12/11/2026 09:39:14;737552430391|B|1|6996.50|ESZ6|12/11/2026 10:07:04;737552430412|S|1|7001.75|ESZ6|12/11/2026 10:14:35;737552430119|B|1|25667.75|MNQZ6|12/11/2026 09:27:52;737552430254|S|1|25689.75|MNQZ6|12/11/2026 09:30:23;737552430313|B|1|25731.00|MNQZ6|12/11/2026 09:41:26;737552430340|S|1|25737.50|MNQZ6|12/11/2026 09:41:49`;
const A2 = `737552420448|S|1|7101.25|ESH7|12/15/2026 15:20:26;737552420496|B|1|7099|ESH7|12/15/2026 15:24:32;737552420137|B|1|7213.75|ESZ6|12/10/2026 09:17:16;737552420154|S|1|7207.25|ESZ6|12/10/2026 09:27:02;737552420190|B|1|7210|ESZ6|12/10/2026 09:31:11;737552420209|S|1|7204.75|ESZ6|12/10/2026 09:31:52;737552420221|B|1|7205.5|ESZ6|12/10/2026 09:32:01;737552420292|B|1|7200.25|ESZ6|12/10/2026 09:42:02;737552420325|S|1|7204|ESZ6|12/10/2026 09:46:17;737552420330|S|1|7204|ESZ6|12/10/2026 09:46:17;737552420346|B|1|7200.25|ESZ6|12/10/2026 09:47:54;737552420415|S|1|7215.25|ESZ6|12/10/2026 10:00:34;737552420040|S|1|7230|ESZ6|12/09/2026 10:03:07;737552420067|B|1|7233|ESZ6|12/09/2026 10:04:55;737552420083|B|1|7233.5|ESZ6|12/09/2026 10:05:17;737552420112|S|1|7229.5|ESZ6|12/09/2026 10:08:42;737552420797|B|1|7389.5|MESH7|12/22/2026 12:34:38;737552420822|S|1|7388.75|MESH7|12/22/2026 12:35:01;737552420834|B|1|7389.25|MESH7|12/22/2026 12:35:06;737552420865|B|1|7387.75|MESH7|12/22/2026 12:37:38;737552420892|S|1|7390|MESH7|12/22/2026 12:41:50;737552420897|S|1|7390|MESH7|12/22/2026 12:41:50;737552420508|B|1|26387.75|MNQH7|12/15/2026 17:26:00;737552420532|S|1|26392.75|MNQH7|12/15/2026 17:26:03;737552420544|B|1|26399|MNQH7|12/15/2026 17:26:06;737552420578|B|1|26363.25|MNQH7|12/15/2026 17:27:18;737552420645|B|1|26340.75|MNQH7|12/15/2026 17:34:25;737552420671|B|1|26302.75|MNQH7|12/15/2026 17:35:14;737552420687|B|1|26323.25|MNQH7|12/15/2026 17:37:00;737552420731|B|1|26291.75|MNQH7|12/15/2026 17:39:20;737552420744|B|1|26297|MNQH7|12/15/2026 17:44:35;737552420763|S|5|26364.25|MNQH7|12/15/2026 17:51:38;737552420776|S|2|26364|MNQH7|12/15/2026 17:51:38;737552420352|B|1|26501|MNQZ6|12/10/2026 09:48:28;737552420404|S|1|26580.5|MNQZ6|12/10/2026 10:00:29`;
const MANUEL = `738 ES SHORT 1 7230 7233 2026-12-09;738 ES LONG 1 7233.5 7229.5 2026-12-09;738 ES LONG 1 7213.75 7207.25 2026-12-10;738 ES LONG 1 7210 7204.75 2026-12-10;738 ES LONG 1 7205.5 7204 2026-12-10;738 ES LONG 1 7200.25 7204 2026-12-10;738 ES LONG 1 7200.25 7215.25 2026-12-10;738 MNQ LONG 1 26501 26580.5 2026-12-10;737 ES LONG 1 7007.5 7003 2026-12-11;737 ES LONG 1 7003.5 7004.5 2026-12-11;737 MNQ LONG 1 25667.75 25689.75 2026-12-11;737 ES LONG 1 6994 6998 2026-12-11;737 ES LONG 1 7014 7009.25 2026-12-11;737 MNQ LONG 1 25731 25737.5 2026-12-11;737 ES LONG 1 6996.5 7001.75 2026-12-11`;
const lignes = (s, compte) => s.split(';').map((l) => { const [id, a, quantite, prix, contrat, t] = l.split('|'); const [m, d, r] = t.split('/'); const [y, h] = r.split(' '); return { id, ordre: String(Number(id) - 1), sens: a === 'B' ? 'Buy' : 'Sell', quantite, prix, contrat, heure: new Date(`${y}-${m}-${d}T${h}+01:00`).toISOString(), compte }; });
let n = 0;
const manuels = MANUEL.split(';').map((l) => { const [c, instrument, direction, q, e, x, j] = l.split(' '); return { id: ++n, account_id: Number(c), instrument, direction, quantity: `${q}.0000`, entry_price: e, exit_price: x, trade_date: j, external_id: null }; });
const FRAIS = { ES: 3.5, NQ: 3.5, MES: 1, MNQ: 1 };
const comptes = [737, 738, 742, 750].map((id) => ({ id, default_fees: FRAIS }));
const recu = [{ compte: UN, lignes: lignes(A1, UN) }, { compte: DEUX, lignes: lignes(A2, DEUX) }];
const lus = verifier(recu);

// 1) Chaque compte Tradovate retrouve le bon compte du journal, et aucun trade saisi à la main n est repris.
let [a, b] = preparer({ lus, comptes, connus: manuels });
assert.deepEqual([a.compte_journal, a.raison, a.deja_saisis, a.neufs.length, a.a_verifier.length, a.lus], [737, 'trades_retrouves', 7, 8, 0, 15]);
assert.deepEqual([b.compte_journal, b.deja_saisis, b.neufs.length, b.lus], [738, 8, 12, 20]);
// 2) Le trade du 22/12 : -4,75 $ net avec 1 $ de frais, 12h34 à Paris.
const t = b.neufs.find((x) => x.entry_price === 7389.5);
assert.deepEqual([t.manual_pnl, t.fees, t.entry_time, t.exit_price, t.external_id], [-4.75, 1, '2026-12-22T12:34:38', 7388.75, `tv:${DEUX}:737552420797`]);
// 3) Réimporter la même période, ou une période qui la chevauche : zéro ajout.
const apres = [...manuels, ...a.neufs.map((x) => ({ ...x, id: ++n, account_id: 737 })), ...b.neufs.map((x) => ({ ...x, id: ++n, account_id: 738 }))];
[a, b] = preparer({ lus, comptes, connus: apres });
assert.deepEqual([a.neufs.length, b.neufs.length, a.deja, b.deja, a.raison], [0, 0, 8, 12, 'deja_importe']);
const jour = verifier([{ compte: DEUX, lignes: lignes(A2, DEUX).filter((l) => l.heure.startsWith('2026-12-22')) }]);
assert.equal(preparer({ lus: jour, comptes, connus: apres })[0].neufs.length, 0);
// 4) Journal vide : aucun compte deviné. Le choix du membre est respecté.
assert.equal(preparer({ lus, comptes, connus: [] })[0].compte_journal, null);
assert.deepEqual([preparer({ lus, comptes, connus: [], liens: { [UN]: 742 } })[0]].map((x) => [x.compte_journal, x.neufs.length]), [[742, 15]]);
// 5) Deux entrées notées en une seule ligne à la main : reconnues, pas ajoutées.
const g = [{ id: 1, account_id: 742, instrument: 'MES', direction: 'LONG', quantity: 2, entry_price: 7388.5, exit_price: 7390, trade_date: '2026-12-22', external_id: null }];
const r5 = preparer({ lus: jour, comptes, connus: g, liens: { [DEUX]: 742 } })[0];
assert.deepEqual([r5.deja_saisis, r5.neufs.length], [2, 1]);
// 6) Même entrée mais sortie différente : signalé, jamais ajouté en double.
const r6 = preparer({ lus: jour, comptes, connus: [{ ...g[0], quantity: 1, entry_price: 7389.5, exit_price: 7380 }], liens: { [DEUX]: 742 } })[0];
assert.deepEqual([r6.a_verifier.length, r6.neufs.length], [1, 2]);
// 7) Position qui chevauche la période : ce contrat n est pas importé, les autres si.
const r7 = preparer({ lus: verifier([{ compte: DEUX, lignes: lignes(A2, DEUX).slice(1) }]), comptes, connus: [], liens: { [DEUX]: 742 } })[0];
assert.deepEqual([r7.ouverts, r7.neufs.some((x) => x.trade_date === '2026-12-15' && x.instrument === 'ES')], [['ESH7'], false]);
// 8) Frais datés, et frais absents signalés.
assert.equal(fraisContrat({ ES: 3.5, __periods: [{ from: '2026-12-10', fees: { ES: 4 } }] }, 'ES', '2026-12-11'), 4);
assert.equal(fraisContrat({ ES: 3.5, __periods: [{ from: '2026-12-10', fees: { ES: 4 } }] }, 'ES', '2026-12-09'), 3.5);
assert.equal(preparer({ lus: jour, comptes: [{ id: 742, default_fees: null }], connus: [], liens: { [DEUX]: 742 } })[0].sans_frais, true);
// 9) Données trafiquées refusées.
const l0 = lignes(A2, DEUX)[0];
for (const o of [{ quantite: '0' }, { prix: 'abc' }, { sens: 'Achat' }, { compte: UN }, { contrat: '<b>' }, { heure: 'x' }, { id: "1'" }]) assert.throws(() => verifier([{ compte: DEUX, lignes: [{ ...l0, ...o }] }]), /illisible/);
assert.throws(() => verifier([]), /aucun compte/);
// 10) Les vrais mouvements de caisse de Manu (rapport « Cash History ») : le solde est passé de 150 000 $ à 150 640,75 $.
const CASH = `042 Z6 09 10:03:07 -1.75;068 Z6 09 10:04:55 -1.75;071 Z6 09 10:04:55 P-150;084 Z6 09 10:05:17 -1.75;113 Z6 09 10:08:42 -1.75;116 Z6 09 10:08:42 P-200;138 Z6 10 09:17:16 -1.75;155 Z6 10 09:27:02 -1.75;158 Z6 10 09:27:02 P-325;191 Z6 10 09:31:11 -1.75;210 Z6 10 09:31:52 -1.75;213 Z6 10 09:31:52 P-262.5;222 Z6 10 09:32:01 -1.75;293 Z6 10 09:42:02 -1.75;326 Z6 10 09:46:17 -1.75;329 Z6 10 09:46:17 P-75;331 Z6 10 09:46:17 -1.75;334 Z6 10 09:46:17 P187.5;347 Z6 10 09:47:54 -1.75;353 NZ 10 09:48:28 -0.50;405 NZ 10 10:00:29 -0.50;408 NZ 10 10:00:29 P159;416 Z6 10 10:00:34 -1.75;419 Z6 10 10:00:34 P750;450 H7 15 15:20:26 -1.75;497 H7 15 15:24:32 -1.75;500 H7 15 15:24:32 P112.5;509 NH 15 17:26:00 -0.50;533 NH 15 17:26:03 -0.50;536 NH 15 17:26:03 P10;545 NH 15 17:26:06 -0.50;579 NH 15 17:27:18 -0.50;646 NH 15 17:34:25 -0.50;672 NH 15 17:35:14 -0.50;688 NH 15 17:37:00 -0.50;732 NH 15 17:39:20 -0.50;745 NH 15 17:44:35 -0.50;764 NH 15 17:51:38 -2.50;771 NH 15 17:51:38 P82;772 NH 15 17:51:38 P123;773 NH 15 17:51:38 P47;774 NH 15 17:51:38 P2;775 NH 15 17:51:38 P-69.5;777 NH 15 17:51:38 -1.00;781 NH 15 17:51:38 P134;782 NH 15 17:51:38 P144.5;799 MH 22 12:34:38 -0.50;823 MH 22 12:35:01 -0.50;826 MH 22 12:35:01 P-3.75;835 MH 22 12:35:06 -0.50;866 MH 22 12:37:38 -0.50;893 MH 22 12:41:50 -0.50;896 MH 22 12:41:50 P3.75;898 MH 22 12:41:50 -0.50;901 MH 22 12:41:50 P11.25`;
const K = { Z6: 'ESZ6', H7: 'ESH7', NZ: 'MNQZ6', NH: 'MNQH7', MH: 'MESH7' };
export const mouvements = [{ id: '737552420003', contrat: '', heure: '2026-12-03T10:39:01.000Z', montant: '150,000.00', devise: 'USD', type: 'FUND TRANSACTION' },
  ...CASH.split(';').map((l) => { const [i, k, j, h, m] = l.split(' '); return { id: `737552420${i}`, contrat: K[k], heure: new Date(`2026-12-${j}T${h}+01:00`).toISOString(), montant: m.replace('P', ''), devise: 'USD', type: m[0] === 'P' ? 'TRADE PAIRED' : 'COMMISSION' }; })];
const avecCash = (m = mouvements, connus = [], cpt = comptes) => preparer({ lus: verifier([{ compte: DEUX, lignes: lignes(A2, DEUX), mouvements: m }]), comptes: cpt, connus, liens: { [DEUX]: 742 } })[0];
const r10 = avecCash();
assert.deepEqual([r10.neufs.length, r10.total_net, r10.total_frais, r10.ecarts.length, r10.reglages.length, r10.frais_reels], [20, 640.75, 40, 0, 0, true]);
// 11) Un seul centime d écart, ou un prélèvement manquant : le contrat est refusé, pas les autres.
const r11 = avecCash(mouvements.map((m) => (m.id.endsWith('799') ? { ...m, montant: '-0.51' } : m)));
assert.deepEqual([r11.ecarts.length, r11.neufs.length], [0, 20]); // vrai prélèvement différent : on suit Tradovate, le net bouge d un centime
assert.equal(r11.total_net, 640.74); assert.equal(r11.reglages.some((x) => x.instrument === 'MES'), false);
const r12 = avecCash(mouvements.filter((m) => !m.id.endsWith('826')));
assert.deepEqual([r12.ecarts.map((e) => e.contrat), r12.neufs.length], [['MESH7'], 17]);
// 12) Fiche réglée sur une autre prop firm : les vrais frais gagnent, et l écart de réglage est montré.
const r13 = avecCash(mouvements, [], [{ id: 742, default_fees: { ES: 3.78, MES: 1.22, MNQ: 1 } }]);
assert.equal(r13.total_net, 640.75); assert.deepEqual(r13.reglages.map((x) => [x.instrument, x.regle, x.reel]).sort(), [['ES', 3.78, 3.5], ['MES', 1.22, 1]]);
// 13) Trade déjà noté avec de mauvais frais : signalé, pas modifié.
const r14 = preparer({ lus: verifier([{ compte: DEUX, lignes: lignes(A2, DEUX), mouvements }]), comptes, connus: manuels.map((m) => ({ ...m, fees: m.instrument === 'ES' ? 3.5 : 0 })) })[0];
assert.deepEqual([r14.deja_saisis, r14.frais_differents], [8, [{ date: '2026-12-10', instrument: 'MNQ', quantite: 1, journal: 0, reel: 1 }]]);
// 14) Le vrai numéro noté sur la fiche suffit, même sans aucun trade.
const r15 = preparer({ lus: jour, comptes: [{ id: 742, numero_compte: null }, { id: 900, numero_compte: DEUX.toLowerCase(), default_fees: FRAIS }], connus: [] })[0];
assert.deepEqual([r15.compte_journal, r15.raison], [900, 'numero']);
console.log('ok : comptes reconnus, 15 trades sur 15 écartés, réimport sans doublon, doutes signalés, frais, contrôle des données, vrais frais et solde retrouvé au centime (+640,75 $)');
// ── TOPSTEPX : les vrais trades de Manu, page Performance du 22/12/2026 ──
const TX = 'EXPRESS-V2-267659-28049037';
const tx = (id, contrat, taille, e, s, pnl, j = '2026-12-22', o = {}) => ({ id: String(id), contrat, taille, entree: `${j}T17:08:43.100Z`, sortie: `${j}T17:10:05.200Z`, prix_entree: e, prix_sortie: s, pnl, frais: 0.72, commissions: 0.5, ...o });
const TXL = [tx(1, 'MESZ26', -1, 7054, 7039, -75, '2026-11-25'), tx(2, 'MESZ26', -1, 7026, 7039, 65, '2026-11-25'), tx(3, 'MESZ26', -1, 7006, 7039, 165, '2026-11-25'), tx(4, 'MESH27', -1, 7355.75, 7357.5, 8.75)];
const pTx = (trades, cpt, connus = [], liens = {}) => preparer({ lus: verifier([{ compte: TX, plateforme: 'topstepx', trades }]), comptes: cpt, connus, liens })[0];
const fiche = [{ id: 5, numero_compte: '267659-28049037', default_fees: { MES: 1.22 } }];
// 16) Compte reconnu avec le numéro court comme avec le numéro complet, frais réels, net juste, heure de Paris.
const x1 = pTx(TXL, fiche);
assert.deepEqual([x1.compte_journal, x1.raison, x1.neufs.length, x1.total_frais, x1.total_net, x1.frais_reels, x1.reglages.length, x1.plateforme], [5, 'numero', 4, 4.88, 158.87, true, 0, 'topstepx']);
assert.deepEqual([x1.neufs[3].entry_time, x1.neufs[3].direction, x1.neufs[3].manual_pnl, x1.neufs[3].external_id, x1.neufs[3].source], ['2026-12-22T18:08:43', 'LONG', 7.53, `tx:${TX}:4`, 'topstepx']);
assert.equal(pTx(TXL, [{ id: 6, numero_compte: TX.toLowerCase() }]).compte_journal, 6);
assert.equal(pTx(TXL, [{ id: 6, numero_compte: '28049037' }, { id: 7, numero_compte: null }]).compte_journal, null);
// 17) Réimport : rien. Vente : sens inversé. Gain qui ne colle pas : contrat refusé, pas les autres. Actif inconnu : le gain de TopstepX fait foi.
assert.deepEqual([pTx(TXL, fiche, x1.neufs.map((t, i) => ({ ...t, id: i, account_id: 5 }))).neufs.length], [0]);
assert.deepEqual([pTx([tx(9, 'MNQH27', 2, 26000, 25990, 40)], fiche).neufs[0]].map((t) => [t.direction, t.quantity, t.manual_pnl]), [['SHORT', 2, 38.78]]);
const x2 = pTx([...TXL, tx(8, 'MNQH27', -1, 26000, 25990, 40)], fiche); assert.deepEqual([x2.ecarts.map((e) => e.contrat), x2.neufs.length], [['MNQH27'], 4]);
assert.equal(pTx([tx(7, 'NGF27', -1, 3.1, 3.2, 1000)], fiche).neufs[0].manual_pnl, 998.78);
// 18) Trade déjà venu du CSV TopstepX : reconnu, pas ajouté. Données trafiquées refusées.
assert.deepEqual([pTx(TXL, fiche, [{ id: 1, account_id: 5, instrument: 'MES', direction: 'LONG', quantity: 1, entry_price: 7355.75, exit_price: 7357.5, trade_date: '2026-12-22', fees: 0.72, external_id: null }])].map((r) => [r.deja_saisis, r.neufs.length, r.frais_differents.length]), [[1, 3, 1]]);
for (const o of [{ taille: 0 }, { prix_entree: '7' }, { id: 'a' }, { contrat: '<b>' }, { sortie: null }, { frais: -1 }]) assert.throws(() => pTx([tx(1, 'MESH27', -1, 1, 2, 5, '2026-12-22', o)], fiche), /illisible/);
console.log('ok TopstepX : compte reconnu, frais réels 1,22 $, net au centime, réimport sans doublon, vente, écarts refusés');
