// ========================================
// IMPORT PAR L EXTENSION « Journal Trader 360 » (Manu, 22/12/2026)
// Reçoit les lignes du rapport « Fills » de Tradovate lues par l extension, compte par compte.
// Rôle : reconnaître le compte du journal, écarter les doublons, poser les frais. Aucun accès réseau ici.
// ========================================
import { enTrades, contratsOuverts, pnlNet } from './crosstrade.js';

const MAX_LIGNES = 5000;
const NOM = /^[A-Za-z0-9_.-]{3,60}$/;

/** Contrôle strict de ce qui vient du navigateur, puis mise au format commun. */
export function verifier(comptes) {
  if (!Array.isArray(comptes) || !comptes.length || comptes.length > 40) throw new Error('aucun compte reçu');
  let total = 0; const noms = new Set();
  return comptes.map((c) => {
    if (!c || !NOM.test(c.compte) || !Array.isArray(c.lignes)) throw new Error('compte Tradovate illisible');
    if (noms.has(c.compte)) throw new Error('compte Tradovate reçu deux fois');
    noms.add(c.compte);
    total += c.lignes.length; if (total > MAX_LIGNES) throw new Error('trop de lignes en une fois, choisis une période plus courte');
    const vus = new Map();
    for (const l of c.lignes) {
      const qty = Number(String(l.quantite).replace(/,/g, '')); const price = Number(String(l.prix).replace(/,/g, ''));
      const contrat = /^([A-Z0-9]{1,6}?)([FGHJKMNQUVXZ]\d{1,2})$/.exec(l.contrat || '');
      if (l.compte !== c.compte || !/^\d{1,20}$/.test(l.id) || !/^\d{1,20}$/.test(l.ordre) || !['Buy', 'Sell'].includes(l.sens)
        || !Number.isInteger(qty) || qty < 1 || !Number.isFinite(price) || !contrat || !Number.isFinite(Date.parse(l.heure))) throw new Error('ligne Tradovate illisible');
      vus.set(l.id, { fillId: Number(l.id), orderId: l.ordre, action: l.sens, qty, price, instrument: l.contrat, root: contrat[1], timestamp: l.heure, accountName: c.compte, commission: 0, fees: 0 });
    }
    return { nom: c.compte, executions: [...vus.values()] };
  });
}

/** Frais aller-retour d un contrat, réglés sur le compte du journal, avec les périodes programmées. */
export function fraisContrat(reglage, instrument, date) {
  let f = reglage; if (typeof f === 'string') { try { f = JSON.parse(f); } catch { f = null; } }
  if (!f) return null;
  let v = f[instrument];
  const per = (Array.isArray(f.__periods) ? f.__periods : []).filter((p) => p && p.from <= date).sort((a, b) => String(a.from).localeCompare(String(b.from)));
  for (const p of per) { const x = (p.fees || p)[instrument]; if (x !== undefined && x !== null && x !== '') v = x; }
  return v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
}

const proche = (a, b, e = 0.011) => Math.abs(Number(a) - Number(b)) < e;
const memeSens = (x, t) => x.trade_date === t.trade_date && x.instrument === t.instrument && x.direction === t.direction;
const identique = (x, t) => memeSens(x, t) && Number(x.quantity) === t.quantity && proche(x.entry_price, t.entry_price) && proche(x.exit_price, t.exit_price);

/** Trie les trades lus face à ceux d un compte du journal. */
function trier(trades, manuels) {
  const libres = [...manuels]; const etat = new Map();
  const prendre = (test) => { const i = libres.findIndex(test); if (i < 0) return false; libres.splice(i, 1); return true; };
  for (const t of trades) if (prendre((x) => identique(x, t))) etat.set(t, 'saisi');
  // Un membre a pu noter en une seule ligne plusieurs entrées sorties ensemble.
  const blocs = new Map();
  for (const t of trades) if (!etat.has(t)) { if (!blocs.has(t.bloc)) blocs.set(t.bloc, []); blocs.get(t.bloc).push(t); }
  for (const l of blocs.values()) {
    if (l.length < 2) continue;
    const q = l.reduce((s, t) => s + t.quantity, 0); const moy = (c) => l.reduce((s, t) => s + t[c] * t.quantity, 0) / q;
    if (prendre((x) => memeSens(x, l[0]) && Number(x.quantity) === q && proche(x.entry_price, moy('entry_price'), 0.13) && proche(x.exit_price, moy('exit_price'), 0.13))) l.forEach((t) => etat.set(t, 'saisi'));
  }
  // Même jour, même actif, même sens, même prix d entrée, mais le reste diffère : on ne tranche pas, on le signale.
  for (const t of trades) if (!etat.has(t) && prendre((x) => memeSens(x, t) && proche(x.entry_price, t.entry_price))) etat.set(t, 'doute');
  return etat;
}

/** Aperçu complet, compte par compte. `liens` = choix confirmés par le membre. */
export function preparer({ lus, comptes, connus, liens = {} }) {
  const cles = new Set(connus.filter((x) => x.external_id).map((x) => x.external_id));
  const manuels = (id) => connus.filter((x) => !x.external_id && x.account_id === id);
  return lus.map(({ nom, executions }) => {
    const ouverts = contratsOuverts(executions);
    const tous = enTrades(executions.filter((f) => !ouverts.includes(f.instrument)));
    const trades = tous.filter((t) => !cles.has(t.external_id));
    // 1) déjà importé une fois : le compte est connu. 2) sinon, celui dont les trades saisis à la main se retrouvent.
    const deja = connus.find((x) => x.external_id && x.external_id.startsWith(`tv:${nom}:`));
    let connu = deja && comptes.some((c) => c.id === deja.account_id) ? deja.account_id : null; let raison = connu ? 'deja_importe' : null;
    if (!connu) {
      const scores = comptes.map((c) => ({ id: c.id, n: [...trier(trades, manuels(c.id)).values()].filter((e) => e === 'saisi').length })).sort((a, b) => b.n - a.n);
      if (scores[0] && scores[0].n >= 2 && scores[0].n > (scores[1] ? scores[1].n : 0)) { connu = scores[0].id; raison = 'trades_retrouves'; }
    }
    const cible = comptes.find((c) => c.id === (liens[nom] || connu));
    const etat = cible ? trier(trades, manuels(cible.id)) : new Map();
    let sansFrais = false;
    const neufs = trades.filter((t) => !etat.has(t)).map(({ bloc, ...t }) => {
      const f = cible ? fraisContrat(cible.default_fees, t.instrument, t.trade_date) : null;
      if (f === null) sansFrais = true;
      const fees = Math.round((f || 0) * t.quantity * 100) / 100;
      return { ...t, fees, manual_pnl: pnlNet(t.instrument, t.direction === 'LONG' ? 1 : -1, t.quantity, t.entry_price, t.exit_price, fees) };
    });
    const combien = (e) => [...etat.values()].filter((x) => x === e).length;
    return { nom, compte_journal: cible ? cible.id : null, raison: liens[nom] ? 'choisi' : raison, lus: tous.length, deja: tous.length - trades.length, deja_saisis: combien('saisi'),
      a_verifier: trades.filter((t) => etat.get(t) === 'doute').map(({ bloc, ...t }) => t), neufs, ouverts, sans_frais: !!cible && neufs.length > 0 && sansFrais };
  });
}
