// ========================================
// LA NOTE DES MEMBRES, sur 100. Décisions de Manu du 23/12/2026 (15h14) et du 27/12/2026.
// En service le samedi 02/01/2027 (Manu, 02/01/2027, 16h19 ; prévue d abord le 04/01). ⛔ SEUL calcul de la note : le tableur, le podium du
// samedi et le salon Podiums la lisent (?action=notes-membres et podium_tableur), aucun ne la recalcule.
//
//   note finale = note de travail (sur 100) x plafond du profil
//   plafonds : ne trade pas 0, démo 20, challenge 50, financé 75, financé avec payout de moins de 30 jours 100
//   profil   : le compte vraiment tradé sur les 20 derniers jours de bourse, pas le compte déclaré
//   pause    : le membre garde sa dernière note, donc celle calculée à son dernier jour tradé
//   départ   : rien de 2026 ne compte (Manu, 02/01/2027, 16h19). Trades, journal, checklists, lives, payouts et frais
//              sont lus à partir du 01/01/2027. La formation, la certification, les parrainages et le témoignage sont des
//              acquis, ils restent.
// ========================================
import { computeT360Score } from './t360-score.js';
const { T360Tenue } = globalThis;

export const POIDS = { tenue: 35, scoring: 20, formation: 13, lives: 10, entraide: 8, ambassadeur: 7, temoignage: 5, compta: 2 };
export const PLAFONDS = { aucun: 0, demo: 20, challenge: 50, finance: 75, finance_payout: 100 };
export const DEPART = '2027-01-01';
export const SEUILS = { jours: 20, journal: 12, trades: 15, scoring: 70, lives: 8, payout: 30, compta: 90, parrainages: 2 };

const JOUR = 86400000;
const ms = (d) => Date.parse(`${d}T00:00:00Z`);
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const jour = (v) => String(v || '').slice(0, 10);
const ouvre = (d) => { const w = new Date(ms(d)).getUTCDay(); return w !== 0 && w !== 6; };
const part = (v, plein) => Math.max(0, Math.min(1, v / plein));
export const arrondi = (v) => Math.round(v * 10) / 10;

/** Premier jour d une fenêtre de n jours de bourse finissant à `fin` compris (lundi à vendredi, aucun férié). */
export function debutFenetre(fin, n = SEUILS.jours) {
  let t = ms(fin), reste = n;
  for (;;) { if (ouvre(iso(t))) reste -= 1; if (reste <= 0) return iso(t); t -= JOUR; }
}

/** Ambassadeur et témoignage : seuls les nombres comptent, comme dans la simulation validée le 23/12. */
export function nombre(v) {
  const s = String(v ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : 0;
}

/**
 * m : { pause, trades, comptes, entrees, checklists, lives: [jour], payouts: [jour], couts: [jour],
 *       modules (nombre de modules réussis), certifie, entraide (sur 10), parrainages, temoignage (0 à 1) }
 * nbModules : modules à quiz de la formation, certification exclue.
 */
export function noteMembre(m, aujourdhui, nbModules, poids = POIDS, depart = DEPART) {
  const tous = (m.trades || []).filter((t) => jour(t.trade_date) >= depart && jour(t.trade_date) <= aujourdhui);
  const dernier = tous.reduce((d, t) => (jour(t.trade_date) > d ? jour(t.trade_date) : d), '');
  const fin = m.pause && dernier ? dernier : aujourdhui;
  const fenetre = debutFenetre(fin), debut = fenetre > depart ? fenetre : depart;
  const dedans = (d) => jour(d) >= debut && jour(d) <= fin;
  const depuis = (l, n) => (l || []).some((d) => jour(d) >= depart && jour(d) <= fin && ms(fin) - ms(jour(d)) < n * JOUR);

  // Triés : la perte maximale du scoring dépend de l ordre des trades.
  const trades = tous.filter((t) => dedans(t.trade_date))
    .sort((a, b) => jour(a.trade_date).localeCompare(jour(b.trade_date)) || Number(a.id) - Number(b.id));
  const types = new Map((m.comptes || []).map((c) => [c.id, c.type]));
  const trades_sur = new Set(trades.map((t) => types.get(t.account_id)));
  let profil = 'aucun';
  if (trades_sur.has('funded')) profil = depuis(m.payouts, SEUILS.payout) ? 'finance_payout' : 'finance';
  else if (trades_sur.has('challenge')) profil = 'challenge';
  else if (trades.length) profil = 'demo';

  const suivi = { entrees: (m.entrees || []).filter((e) => dedans(e.entry_date)), checklists: (m.checklists || []).filter((c) => dedans(c.validation_date)) };
  const tenue = T360Tenue.calculer(trades, suivi);
  const joursJournal = new Set(suivi.entrees.map((e) => jour(e.entry_date)).filter(ouvre)).size;
  // Tous les comptes ensemble : une moyenne par compte donnerait autant de poids à un compte de deux trades.
  const scoring = trades.length ? computeT360Score(trades.map((t) => ({ ...t, account_id: 1 })), [{ id: 1 }], suivi).globalScore : 0;
  const joursLive = new Set((m.lives || []).map(jour).filter((d) => dedans(d) && ouvre(d))).size;

  const parts = {
    tenue: tenue ? (tenue.note / 100) * part(joursJournal, SEUILS.journal) : 0,
    scoring: part(scoring, SEUILS.scoring) * part(trades.length, SEUILS.trades),
    formation: part(m.modules || 0, nbModules) / 2 + (m.certifie ? 0.5 : 0),
    lives: part(joursLive, SEUILS.lives),
    entraide: part(m.entraide || 0, 10),
    ambassadeur: part(m.parrainages || 0, SEUILS.parrainages),
    temoignage: part(m.temoignage || 0, 1),
    compta: depuis(m.couts, SEUILS.compta) || depuis(m.payouts, SEUILS.compta) ? 1 : 0,
  };
  const points = {};
  let travail = 0;
  for (const k of Object.keys(poids)) { points[k] = parts[k] * poids[k]; travail += points[k]; }
  return {
    note: arrondi(travail * PLAFONDS[profil] / 100), travail: arrondi(travail), profil, plafond: PLAFONDS[profil],
    points: Object.fromEntries(Object.entries(points).map(([k, v]) => [k, arrondi(v)])),
    detail: { trades: trades.length, jours_journal: joursJournal, tenue: tenue ? arrondi(tenue.note) : null, scoring, jours_live: joursLive, modules: m.modules || 0, certifie: !!m.certifie },
    pause: !!m.pause, du: debut, au: fin,
  };
}
