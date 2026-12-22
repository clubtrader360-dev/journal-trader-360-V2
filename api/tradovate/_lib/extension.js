// ========================================
// IMPORT PAR L EXTENSION « Journal Trader 360 » (Manu, 22/12/2026)
// Reçoit les lignes du rapport « Fills » de Tradovate lues par l extension, compte par compte.
// Rôle : reconnaître le compte du journal, écarter les doublons, poser les frais. Aucun accès réseau ici.
// ========================================
import { enTrades, contratsOuverts, pnlNet, heureParis } from './crosstrade.js';

const cent = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const MAX_LIGNES = 5000;
const NOM = /^[A-Za-z0-9_.-]{3,60}$/;

/** Contrôle strict de ce qui vient du navigateur, puis mise au format commun. */
export function verifier(comptes) {
  if (!Array.isArray(comptes) || !comptes.length || comptes.length > 40) throw new Error('aucun compte reçu');
  let total = 0; const noms = new Set();
  return comptes.map((c) => {
    if (!c || !NOM.test(c.compte) || !Array.isArray(c.plateforme === 'topstepx' ? c.trades : c.lignes)) throw new Error('compte illisible');
    if (noms.has(c.compte)) throw new Error('compte reçu deux fois');
    noms.add(c.compte);
    if (c.plateforme === 'topstepx') { total += c.trades?.length || 0; if (total > MAX_LIGNES) throw new Error('trop de lignes en une fois, choisis une période plus courte'); return verifierTopstep(c); }
    total += c.lignes.length; if (total > MAX_LIGNES) throw new Error('trop de lignes en une fois, choisis une période plus courte');
    const vus = new Map();
    for (const l of c.lignes) {
      const qty = Number(String(l.quantite).replace(/,/g, '')); const price = Number(String(l.prix).replace(/,/g, ''));
      const contrat = /^([A-Z0-9]{1,6}?)([FGHJKMNQUVXZ]\d{1,2})$/.exec(l.contrat || '');
      if (l.compte !== c.compte || !/^\d{1,20}$/.test(l.id) || !/^\d{1,20}$/.test(l.ordre) || !['Buy', 'Sell'].includes(l.sens)
        || !Number.isInteger(qty) || qty < 1 || !Number.isFinite(price) || !contrat || !Number.isFinite(Date.parse(l.heure))) throw new Error('ligne Tradovate illisible');
      vus.set(l.id, { fillId: Number(l.id), orderId: l.ordre, action: l.sens, qty, price, instrument: l.contrat, root: contrat[1], timestamp: l.heure, accountName: c.compte, commission: 0, fees: 0 });
    }
    const executions = [...vus.values()];
    // Les vrais frais, prélevés exécution par exécution (rapport « Cash History »).
    let mouvements = null;
    if (Array.isArray(c.mouvements)) {
      total += c.mouvements.length; if (total > MAX_LIGNES * 3) throw new Error('trop de lignes en une fois, choisis une période plus courte');
      const m = new Map();
      for (const x of c.mouvements) {
        const montant = Number(String(x.montant).replace(/,/g, ''));
        if (!/^\d{1,20}$/.test(x.id) || !Number.isFinite(montant) || !Number.isFinite(Date.parse(x.heure)) || typeof x.type !== 'string' || !/^[A-Z0-9]{0,10}$/.test(x.contrat || '')) throw new Error('ligne de frais Tradovate illisible');
        if (x.contrat && x.devise !== 'USD') throw new Error('compte dans une autre monnaie que le dollar, pas encore pris en charge');
        m.set(x.id, { id: Number(x.id), contrat: x.contrat || '', heure: x.heure, montant, type: x.type.trim().toUpperCase() });
      }
      mouvements = [...m.values()];
      poserFrais(executions, mouvements);
    }
    return { nom: c.compte, executions, mouvements };
  });
}

/**
 * TOPSTEPX (Manu, 22/12/2026) : la page Performance donne déjà des trades fermés, avec le gain brut, les commissions
 * et les frais vraiment prélevés. Une ligne TopstepX = un trade du journal, comme dans l export CSV de TopstepX.
 * La taille est celle de l ordre de SORTIE : -1 ferme un achat. Le gain sert de contrôle du sens et des prix.
 */
function verifierTopstep(c) {
  const vus = new Map(); const faux = [];
  for (const l of c.trades) {
    const contrat = /^([A-Z0-9]{1,6}?)([FGHJKMNQUVXZ]\d{1,2})$/.exec(l.contrat || '');
    const [q, e, s, pnl, fr, co] = [l.taille, l.prix_entree, l.prix_sortie, l.pnl, l.frais, l.commissions].map((x) => (typeof x === 'number' ? x : NaN));
    if (!/^\d{1,20}$/.test(l.id) || !contrat || !Number.isInteger(q) || !q || ![e, s, pnl, fr, co].every(Number.isFinite) || fr < 0 || co < 0
      || !Number.isFinite(Date.parse(l.entree)) || !Number.isFinite(Date.parse(l.sortie)) || Date.parse(l.sortie) < Date.parse(l.entree)) throw new Error('ligne TopstepX illisible');
    const racine = contrat[1]; const sens = q < 0 ? 1 : -1; const n = Math.abs(q); const frais = cent(fr + co);
    const calcule = pnlNet(racine, sens, n, e, s, 0);
    if (calcule !== null && Math.abs(calcule - pnl) > 0.011) { faux.push({ contrat: l.contrat, net: cent(calcule - frais), net_tradovate: cent(pnl - frais), frais, frais_tradovate: frais }); continue; }
    const entry_time = heureParis(l.entree);
    vus.set(l.id, { instrument: racine, direction: sens > 0 ? 'LONG' : 'SHORT', type: sens > 0 ? 'Long' : 'Short', quantity: n, entry_price: e, exit_price: s,
      entry_time, exit_time: heureParis(l.sortie), trade_date: entry_time.slice(0, 10), fees: frais, manual_pnl: cent(pnl - frais),
      trade_trend_type: 'Non spécifié', source: 'topstepx', external_id: `tx:${c.compte}:${l.id}`, bloc: `${l.contrat}#${sens}#${l.sortie}` });
  }
  const refuses = new Set(faux.map((x) => x.contrat));
  return { nom: c.compte, plateforme: 'topstepx', executions: [], mouvements: [], trades: [...vus.values()].filter((t) => !refuses.has(t.bloc.split('#')[0])).sort((a, b) => a.entry_time.localeCompare(b.entry_time)), ecarts: [...new Map(faux.map((x) => [x.contrat, x])).values()] };
}

/** TopstepX montre « 267659-28049037 » dans sa liste et « EXPRESS-V2-267659-28049037 » en titre : les deux sont acceptés sur la fiche. */
const memeNumero = (fiche, nom, plateforme) => { const a = String(fiche || '').trim().toUpperCase(); const b = nom.toUpperCase(); return !!a && (a === b || (plateforme === 'topstepx' && /^\d+-\d{5,}$/.test(a) && b.endsWith('-' + a))); };

const estFrais = (m) => /COMMISSION|FEE/.test(m.type);
const estGain = (m) => /TRADE PAIRED/.test(m.type);

/** Chaque prélèvement suit de près l exécution qui l a causé : même contrat, même instant, numéro juste après. */
function poserFrais(executions, mouvements) {
  for (const f of executions) f.commission = 0;
  for (const m of mouvements) {
    if (!m.contrat || !estFrais(m)) continue;
    const f = executions.filter((x) => x.instrument === m.contrat && x.fillId < m.id && Math.abs(Date.parse(x.timestamp) - Date.parse(m.heure)) <= 5000).sort((a, b) => b.fillId - a.fillId)[0];
    if (f) f.commission = cent(f.commission - m.montant); else m.orphelin = true;
  }
}

/**
 * Le contrôle comptable, contrat par contrat : gains bruts et frais de nos trades = ceux de Tradovate, au centime.
 * Renvoie les contrats qui ne tombent pas juste : ils ne sont pas importés.
 */
function ecarts(trades, contrats, mouvements) {
  const faux = [];
  for (const c of contrats) {
    const l = trades.filter((t) => t.bloc.startsWith(`${c}#`)); const m = mouvements.filter((x) => x.contrat === c);
    const frais = cent(l.reduce((s, t) => s + t.fees, 0)); const net = l.some((t) => t.manual_pnl === null) ? null : cent(l.reduce((s, t) => s + t.manual_pnl, 0));
    const fraisTv = cent(-m.filter(estFrais).reduce((s, x) => s + x.montant, 0)); const netTv = cent(m.filter((x) => estFrais(x) || estGain(x)).reduce((s, x) => s + x.montant, 0));
    if (net === null || Math.abs(frais - fraisTv) > 0.005 || Math.abs(net - netTv) > 0.005 || m.some((x) => x.orphelin || !(estFrais(x) || estGain(x)))) faux.push({ contrat: c, net, net_tradovate: netTv, frais, frais_tradovate: fraisTv });
  }
  return faux;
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
  const libres = [...manuels]; const etat = new Map(); etat.frais = [];
  const prendre = (test) => { const i = libres.findIndex(test); if (i < 0) return null; return libres.splice(i, 1)[0]; };
  // Déjà noté, mais avec d autres frais que ceux de Tradovate : signalé, jamais modifié tout seul.
  const comparer = (x, l) => { const reel = cent(l.reduce((s, t) => s + t.fees, 0)); if (Math.abs(Number(x.fees || 0) - reel) > 0.005) etat.frais.push({ date: l[0].trade_date, instrument: l[0].instrument, quantite: Number(x.quantity), journal: Number(x.fees || 0), reel }); };
  for (const t of trades) { const x = prendre((y) => identique(y, t)); if (x) { etat.set(t, 'saisi'); comparer(x, [t]); } }
  // Un membre a pu noter en une seule ligne plusieurs entrées sorties ensemble.
  const blocs = new Map();
  for (const t of trades) if (!etat.has(t)) { if (!blocs.has(t.bloc)) blocs.set(t.bloc, []); blocs.get(t.bloc).push(t); }
  for (const l of blocs.values()) {
    if (l.length < 2) continue;
    const q = l.reduce((s, t) => s + t.quantity, 0); const moy = (c) => l.reduce((s, t) => s + t[c] * t.quantity, 0) / q;
    const x = prendre((y) => memeSens(y, l[0]) && Number(y.quantity) === q && proche(y.entry_price, moy('entry_price'), 0.13) && proche(y.exit_price, moy('exit_price'), 0.13));
    if (x) { l.forEach((t) => etat.set(t, 'saisi')); comparer(x, l); }
  }
  // Même jour, même actif, même sens, même prix d entrée, mais le reste diffère : on ne tranche pas, on le signale.
  for (const t of trades) if (!etat.has(t) && prendre((x) => memeSens(x, t) && proche(x.entry_price, t.entry_price))) etat.set(t, 'doute');
  return etat;
}

/** Aperçu complet, compte par compte. `liens` = choix confirmés par le membre. */
export function preparer({ lus, comptes, connus, liens = {} }) {
  const cles = new Set(connus.filter((x) => x.external_id).map((x) => x.external_id));
  const manuels = (id) => connus.filter((x) => !x.external_id && x.account_id === id);
  return lus.map(({ nom, executions, mouvements, plateforme = 'tradovate', trades: donnes, ecarts: ecartsLus }) => {
    const ouverts = contratsOuverts(executions);
    const bruts = donnes || enTrades(executions.filter((f) => !ouverts.includes(f.instrument)));
    const faux = ecartsLus || (mouvements ? ecarts(bruts, [...new Set(executions.map((f) => f.instrument))].filter((c) => !ouverts.includes(c)), mouvements) : []);
    const tous = bruts.filter((t) => !faux.some((e) => t.bloc.startsWith(`${e.contrat}#`)));
    const trades = tous.filter((t) => !cles.has(t.external_id));
    // 1) le vrai numéro noté sur la fiche du compte. 2) déjà importé une fois. 3) les trades saisis à la main se retrouvent.
    const num = comptes.find((c) => memeNumero(c.numero_compte, nom, plateforme));
    const deja = connus.find((x) => x.external_id && x.external_id.startsWith(`${plateforme === 'topstepx' ? 'tx' : 'tv'}:${nom}:`));
    let connu = num ? num.id : deja && comptes.some((c) => c.id === deja.account_id) ? deja.account_id : null; let raison = num ? 'numero' : connu ? 'deja_importe' : null;
    if (!connu) {
      const scores = comptes.map((c) => ({ id: c.id, n: [...trier(trades, manuels(c.id)).values()].filter((e) => e === 'saisi').length })).sort((a, b) => b.n - a.n);
      if (scores[0] && scores[0].n >= 2 && scores[0].n > (scores[1] ? scores[1].n : 0)) { connu = scores[0].id; raison = 'trades_retrouves'; }
    }
    const cible = comptes.find((c) => c.id === (liens[nom] || connu));
    const etat = cible ? trier(trades, manuels(cible.id)) : new Map();
    let sansFrais = false;
    const neufs = trades.filter((t) => !etat.has(t)).map(({ bloc, ...t }) => {
      if (mouvements) return t; // les vrais frais sont déjà dans le trade
      const f = cible ? fraisContrat(cible.default_fees, t.instrument, t.trade_date) : null;
      if (f === null) sansFrais = true;
      const fees = Math.round((f || 0) * t.quantity * 100) / 100;
      return { ...t, fees, manual_pnl: pnlNet(t.instrument, t.direction === 'LONG' ? 1 : -1, t.quantity, t.entry_price, t.exit_price, fees) };
    });
    // Les frais réglés sur la fiche correspondent-ils à ceux que Tradovate prélève vraiment ?
    const reglages = [];
    if (mouvements && cible) for (const i of new Set(tous.map((t) => t.instrument))) {
      const l = tous.filter((t) => t.instrument === i); const reel = cent(l.reduce((s, t) => s + t.fees, 0) / l.reduce((s, t) => s + t.quantity, 0));
      const regle = fraisContrat(cible.default_fees, i, l[l.length - 1].trade_date);
      if (regle === null || Math.abs(regle - reel) > 0.005) reglages.push({ instrument: i, regle, reel });
    }
    const somme = (l, c) => cent(l.reduce((s, t) => s + (t[c] || 0), 0));
    const combien = (e) => [...etat.values()].filter((x) => x === e).length;
    return { nom, plateforme, compte_journal: cible ? cible.id : null, raison: liens[nom] ? 'choisi' : raison, lus: tous.length, deja: tous.length - trades.length, deja_saisis: combien('saisi'),
      a_verifier: trades.filter((t) => etat.get(t) === 'doute').map(({ bloc, ...t }) => t), neufs, ouverts, ecarts: faux, frais_reels: !!mouvements, total_frais: somme(neufs, 'fees'), total_net: somme(neufs, 'manual_pnl'), frais_differents: etat.frais || [], reglages,
      sans_frais: !!cible && neufs.length > 0 && sansFrais };
  });
}
