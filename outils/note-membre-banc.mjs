/** BANC : nouvelle note membre (27/12/2026, en service le 02/01/2027). Données inventées, aucun réseau. Usage : node outils/note-membre-banc.mjs */
import { noteMembre as calcul, debutFenetre, nombre, POIDS, DEPART } from '../api/_lib/note-membre.js';
import { lireEntraide, correspond, classer, samediParis, pourPodium, photographier, ENTRAIDE_DEPUIS } from '../api/_lib/note-membre-lecture.js';
// Les contrôles de la règle datent de décembre : ils se font sans le départ au 01/01/2027, contrôlé à part plus bas.
const noteMembre = (m, le, n) => calcul(m, le, n, POIDS, '2026-01-01');
let n = 0;
const dire = (nom, vu, attendu) => { n += 1; const ok = JSON.stringify(vu) === JSON.stringify(attendu); console.log(`  ${ok ? 'ok ' : '⛔ '} ${nom}${ok ? '' : `  vu ${JSON.stringify(vu)}, attendu ${JSON.stringify(attendu)}`}`); if (!ok) process.exitCode = 1; };
const AUJ = '2026-12-25';
const jours = []; for (let t = Date.parse('2026-11-30'); t <= Date.parse(AUJ); t += 86400000) { const d = new Date(t); if (d.getUTCDay() % 6) jours.push(d.toISOString().slice(0, 10)); }
// Un membre parfait : 20 jours, un trade gagnant ou perdant par jour, tout rempli.
const parfait = (type, plus = {}) => ({ comptes: [{ id: 7, type }],
  trades: jours.map((d, i) => ({ id: i + 1, account_id: 7, trade_date: d, pnl: i % 5 === 4 ? -10 : 100, setup: 'x', stop_loss: 1, is_methode: true })),
  entrees: jours.map((d) => ({ entry_date: d, content: 'x'.repeat(50), emotion_before: 'a', emotion_after: 'a', positive_points: ['a'], image_url: 'a' })),
  checklists: jours.map((d) => ({ validation_date: d })), lives: jours.slice(0, 8), couts: ['2026-12-01'], modules: 10, certifie: true, entraide: 10, parrainages: 2, temoignage: 1, ...plus });
const note = (m) => noteMembre(m, AUJ, 10);

console.log('répartition et plafonds');
dire('la répartition fait 100', Object.values(POIDS).reduce((a, b) => a + b, 0), 100);
dire('répartition du 27/12', POIDS, { tenue: 35, scoring: 20, formation: 13, lives: 10, entraide: 8, ambassadeur: 7, temoignage: 5, compta: 2 });
dire('20 jours de bourse', [jours.length, debutFenetre(AUJ)], [20, '2026-11-30']);
dire('un dimanche donne la même fenêtre', debutFenetre('2026-12-27'), '2026-11-30');
dire('financé avec payout', [note(parfait('funded', { payouts: ['2026-12-10'] })).travail, note(parfait('funded', { payouts: ['2026-12-10'] })).note], [100, 100]);
dire('financé sans payout', note(parfait('funded')).note, 75);
dire('challenge', note(parfait('challenge')).note, 50);
dire('démo', note(parfait('demo')).note, 20);
dire('ne trade pas', note(parfait('funded', { trades: [] })).note, 0);
dire('payout sur un challenge : reste à 50', note(parfait('challenge', { payouts: ['2026-12-10'] })).note, 50);
dire('payout de 29 jours : récent', note(parfait('funded', { payouts: ['2026-11-26'] })).plafond, 100);
dire('payout de 30 jours : plus récent', note(parfait('funded', { payouts: ['2026-11-25'] })).plafond, 75);
dire('compte financé déclaré, démo tradée', note({ ...parfait('demo'), comptes: [{ id: 7, type: 'demo' }, { id: 8, type: 'funded' }] }).profil, 'demo');

console.log('critères');
dire('6 jours de journal : tenue au prorata', note(parfait('funded', { entrees: parfait('funded').entrees.slice(0, 6) })).points.tenue < 35 / 2, true);
dire('4 lives : 5 points', note(parfait('funded', { lives: jours.slice(0, 4) })).points.lives, 5);
dire('live le week-end : non compté', note(parfait('funded', { lives: ['2026-12-19'] })).points.lives, 0);
dire('sans certification : 6,5', note(parfait('funded', { certifie: false })).points.formation, 6.5);
dire('ordre des trades sans effet', note(parfait('funded', { trades: [...parfait('funded').trades].reverse() })).points.scoring, note(parfait('funded')).points.scoring);
dire('nombres du tableur', [nombre('0,5'), nombre(1), nombre('NO'), nombre(''), nombre('oui')], [0.5, 1, 0, 0, 0]);

console.log('pause');
const TARD = '2027-03-01';
dire('en pause : dernière note gardée', noteMembre(parfait('funded', { pause: true }), TARD, 10).note, 75);
dire('sans pause, le même membre tombe à 0', noteMembre(parfait('funded'), TARD, 10).note, 0);
dire('en pause sans aucun trade', noteMembre(parfait('funded', { pause: true, trades: [] }), TARD, 10).note, 0);

const c = classer([{ nom: 'A', note: 60, pause: true }, { nom: 'B', note: 50, pause: false }, { nom: 'C', note: 55, pause: false }, { nom: 'D', note: 0, pause: true }]);
dire('en pause : note gardée, hors classement', [c.classement.map((x) => `${x.rang}${x.nom}`), c.en_pause.map((x) => [x.nom, x.note]), c.sans_note], [['1C', '2B'], [['A', 60]], 1]);

dire('à note égale, le travail départage', classer([{ nom: 'A', note: 52.6, travail: 70.1 }, { nom: 'B', note: 52.6, travail: 70.2 }]).classement.map((x) => x.nom), ['B', 'A']);
console.log('photo du samedi');
dire('samedi à Paris', [samediParis(Date.parse('2027-01-09T07:05:00Z')), samediParis(Date.parse('2027-01-08T23:30:00Z')), samediParis(Date.parse('2027-01-10T12:00:00Z')), samediParis(Date.parse('2027-01-04T09:00:00Z'))], ['2027-01-09', '2027-01-09', null, null]);
const ecrit = []; const sb = { from: (t) => ({ upsert: async (l, o) => { ecrit.push([t, l, o.ignoreDuplicates]); return {}; } }) };
const sept = Array.from({ length: 7 }, (_, i) => ({ rang: i + 1, note: 60 - i, user_id: 'u' + i, nom: 'N' + i, adresse: 'MASQUE', travail: 1 }));
dire('photo : top 5, la première gagne, quatre champs seulement', [await photographier(sb, sept, Date.parse('2027-01-09T07:05:00Z')), ecrit.length, ecrit[0][0], ecrit[0][1].classement.length, Object.keys(ecrit[0][1].classement[0]), ecrit[0][2]], ['2027-01-09', 1, 'podium_hebdo', 5, ['rang', 'score', 'user_id', 'nom'], true]);
dire('aucune photo en semaine', [await photographier(sb, sept, Date.parse('2027-01-04T09:00:00Z')), ecrit.length], [null, 1]);
dire('salon : rien d autre que les quatre champs', [pourPodium(sept).length, JSON.stringify(pourPodium(sept)).includes('MASQUE')], [7, false]);

console.log('entraide');
const texte = 'Entraide de la semaine, 26/12\n1. Zoé R. 7/10, réponses sur 3 jours\n2. Jean Paul P. 2/10, deux problèmes\nPuis 2 membres à 1/10, une question utile chacun. Léa P., Émile G.\n53 messages de 19 membres lus.';
dire('relevé lu', lireEntraide({ ts: '2026-12-26T06:26:00Z', texte }), { le: '2026-12-26', notes: [{ nom: 'Zoé R.', note: 7 }, { nom: 'Jean Paul P.', note: 2 }, { nom: 'Léa P.', note: 1 }, { nom: 'Émile G.', note: 1 }] });
dire('nom retrouvé, ordre et accents', [correspond('Zoé R.', 'RAMON zoe'), correspond('Zoé R.', 'zoe martin'), correspond('Jean Paul P.', 'JEAN PAUL PETIT')], [true, false, true]);

console.log('départ au 01/01/2027');
const serie = (de, a) => { const l = []; for (let t = Date.parse(de); t <= Date.parse(a); t += 86400000) { const d = new Date(t); if (d.getUTCDay() % 6) l.push(d.toISOString().slice(0, 10)); } return l; };
const surJours = (l, plus = {}) => ({ ...parfait('funded'), lives: l, couts: [],
  trades: l.map((d, i) => ({ id: i + 1, account_id: 7, trade_date: d, pnl: i % 5 === 4 ? -10 : 100, setup: 'x', stop_loss: 1, is_methode: true })),
  entrees: l.map((d) => ({ ...parfait('funded').entrees[0], entry_date: d })), checklists: l.map((d) => ({ validation_date: d })), ...plus });
const SAM = '2027-01-09', sam = (m) => calcul(m, SAM, 10), mixte = serie('2026-12-14', '2027-01-08').filter((d) => d !== '2027-01-01');
dire('départ', [DEPART, ENTRAIDE_DEPUIS], ['2027-01-01', '2027-01-09']);
dire('tout en 2026 : 0', [calcul(parfait('funded'), '2027-01-02', 10).note, calcul(parfait('funded'), '2027-01-02', 10).profil], [0, 'aucun']);
dire('le 09/01 : période, trades, journal et lives de 2027 seulement', [sam(surJours(mixte)).du, sam(surJours(mixte)).detail.trades, sam(surJours(mixte)).detail.jours_journal, sam(surJours(mixte)).detail.jours_live], ['2027-01-01', 5, 5, 5]);
dire('même note avec ou sans décembre', sam(surJours(mixte)).note, sam(surJours(serie('2027-01-04', '2027-01-08'))).note);
dire('payout du 20/12 : ne compte pas', sam(surJours(mixte, { payouts: ['2026-12-20'] })).plafond, 75);
dire('payout du 05/01 : récent', sam(surJours(mixte, { payouts: ['2027-01-05'] })).plafond, 100);
dire('frais du 20/12 non comptés, du 05/01 comptés', [sam(surJours(mixte, { couts: ['2026-12-20'] })).points.compta, sam(surJours(mixte, { couts: ['2027-01-05'] })).points.compta], [0, 2]);
dire('les acquis restent', [sam(surJours(mixte)).points.formation, sam(surJours(mixte)).points.ambassadeur, sam(surJours(mixte)).points.temoignage], [13, 7, 5]);
dire('en pause, dernier trade en décembre : 0', sam({ ...surJours(serie('2026-12-14', '2026-12-18')), pause: true }).note, 0);
dire('en pause, dernier trade le 06/01 : note gardée', [sam({ ...surJours(serie('2027-01-04', '2027-01-06')), pause: true }).au, sam({ ...surJours(serie('2027-01-04', '2027-01-06')), pause: true }).note > 0], ['2027-01-06', true]);
dire('mi-février : la fenêtre de 20 jours reprend', calcul(surJours(serie('2027-01-04', '2027-02-12')), '2027-02-12', 10).du, '2027-01-18');
console.log(`${n} contrôles`);
