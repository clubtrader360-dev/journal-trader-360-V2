// ========================================
// IMPORT TRADOVATE PAR CROSSTRADE (Manu, 22/12/2026)
// ========================================
// Tradovate n ouvre pas son API directe aux comptes de prop firm. CrossTrade, lui, y est relié :
// on lit chez eux les exécutions (fills) et on en fait des trades du journal.
// ⛔ LECTURE SEULE : ce module ne fait que des GET, sur deux adresses. La clé CrossTrade permet aussi
// de passer des ordres ; aucun autre appel ne doit être ajouté ici.
// ⚠️ Tradovate ne garde que la séance en cours : l historique commence au jour de la liaison.
// ========================================

const BASE = 'https://app.crosstrade.io/v1/api/tv';
const VALEUR_POINT = {
  ES: 50, MES: 5, NQ: 20, MNQ: 2, GC: 100, MGC: 10, YM: 5, MYM: 0.5, RTY: 50, M2K: 5,
  CL: 1000, MCL: 100, SI: 5000, SIL: 1000, HG: 25000, MHG: 2500, ZB: 1000, ZN: 1000, ZF: 1000, ZT: 2000,
};

async function lire(chemin, cle, faire = fetch) {
  const r = await faire(BASE + chemin, { method: 'GET', headers: { Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(15000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || d.detail || `réponse ${r.status}`); e.statutCT = r.status; throw e; }
  return d;
}

/** Toutes les exécutions depuis `depuis` (AAAA-MM-JJ), page par page, sans doublon. */
export async function lireExecutions({ cle, depuis, faire }) {
  const vus = new Map();
  let curseur = null;
  for (let page = 0; page < 40; page += 1) {
    const d = await lire(`/fills/history?from=${encodeURIComponent(depuis)}&limit=1000${curseur ? `&cursor=${encodeURIComponent(curseur)}` : ''}`, cle, faire);
    if (!Array.isArray(d.data)) throw new Error('réponse CrossTrade inattendue');
    for (const f of d.data) vus.set(f.executionId, f);
    curseur = d.nextCursor || null;
    if (!curseur) return [...vus.values()];
  }
  throw new Error('trop d exécutions à lire en une fois');
}

const arrondi = (n, p = 1e2) => Math.round((n + Number.EPSILON) * p) / p;
/** Heure de Paris SANS fuseau : c est ainsi que le journal range entry_time et exit_time. */
export function heureParis(iso) {
  return new Date(iso).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T');
}

/**
 * Exécutions d UN compte → trades fermés, UNE LIGNE PAR ENTRÉE (Manu, 22/12/2026), comme à la main :
 * deux ordres d entrée = deux trades, même s ils sortent ensemble. Premier entré, premier sorti.
 * Un ordre d entrée exécuté en plusieurs fois reste une seule ligne, au prix moyen.
 */
export function enTrades(executions) {
  const groupes = new Map();
  for (const f of executions) { const k = f.instrument; if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(f); }
  const trades = [];
  for (const [contrat, liste] of groupes) {
    liste.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.fillId - b.fillId);
    const file = []; let bloc = 0;
    // Une exécution peut fermer plusieurs entrées, ou fermer puis retourner la position :
    // ses frais sont partagés au prorata des contrats, jamais comptés deux fois.
    const part = (f, q) => ({ prix: Number(f.price), q, frais: ((Number(f.commission) || 0) + (Number(f.fees) || 0)) * (q / Number(f.qty)), t: f.timestamp, id: f.fillId, racine: f.root, compte: f.accountName });
    for (const f of liste) {
      let reste = Number(f.qty); const sens = f.action === 'Buy' ? 1 : -1;
      if (!(reste > 0) || !['Buy', 'Sell'].includes(f.action)) continue;
      while (reste > 0 && file.length && file[0].sens !== sens) {
        const e = file[0]; const q = Math.min(reste, e.reste);
        e.fer.push(part(f, q)); e.reste -= q; reste -= q;
        if (e.reste === 0) { trades.push({ ...fermer(e.ouv, e.fer, e.sens), bloc: `${contrat}#${bloc}` }); file.shift(); if (!file.length) bloc += 1; }
      }
      if (reste > 0) {
        const ordre = f.orderId || f.fillId; const d = file[file.length - 1];
        if (d && d.ordre === ordre) { d.ouv.push(part(f, reste)); d.reste += reste; }
        else file.push({ ordre, sens, reste, ouv: [part(f, reste)], fer: [] });
      }
    }
  }
  return trades.sort((a, b) => a.entry_time.localeCompare(b.entry_time));
}

/** Contrats dont les achats et les ventes ne s équilibrent pas : une position chevauche la période. */
export function contratsOuverts(executions) {
  const m = new Map();
  for (const f of executions) m.set(f.instrument, (m.get(f.instrument) || 0) + (f.action === 'Buy' ? 1 : -1) * Number(f.qty));
  return [...m].filter(([, n]) => n !== 0).map(([c]) => c);
}

function fermer(ouv, fer, sens) {
  const q = ouv.reduce((s, x) => s + x.q, 0);
  const moyen = (l) => l.reduce((s, x) => s + x.prix * x.q, 0) / l.reduce((s, x) => s + x.q, 0);
  const entree = moyen(ouv); const sortie = moyen(fer);
  const frais = arrondi([...ouv, ...fer].reduce((s, x) => s + x.frais, 0));
  const entry_time = heureParis(ouv[0].t);
  return {
    instrument: ouv[0].racine, direction: sens > 0 ? 'LONG' : 'SHORT', type: sens > 0 ? 'Long' : 'Short',
    quantity: q, entry_price: arrondi(entree, 1e4), exit_price: arrondi(sortie, 1e4),
    entry_time, exit_time: heureParis(fer[fer.length - 1].t), trade_date: entry_time.slice(0, 10),
    fees: frais, manual_pnl: pnlNet(ouv[0].racine, sens, q, entree, sortie, frais),
    trade_trend_type: 'Non spécifié', source: 'tradovate',
    // Le même trade garde la même clé d une lecture à l autre, et d une source à l autre :
    // le compte Tradovate et le numéro de la première exécution d entrée.
    external_id: `tv:${ouv[0].compte}:${ouv[0].id}`,
  };
}

export function pnlNet(racine, sens, q, entree, sortie, frais) {
  const pv = VALEUR_POINT[racine];
  return pv ? arrondi((sortie - entree) * q * pv * sens - frais) : null;
}

/** Les comptes Tradovate vus dans les exécutions. */
export function comptesDe(executions) {
  const m = new Map();
  for (const f of executions) if (!m.has(f.accountId)) m.set(f.accountId, { id: f.accountId, nom: f.accountName, env: f.environment });
  return [...m.values()].sort((a, b) => String(a.nom).localeCompare(String(b.nom)));
}
