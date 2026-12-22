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

/** Exécutions d UN compte → trades fermés (un trade = de la position nulle à la position nulle). */
export function enTrades(executions) {
  const groupes = new Map();
  for (const f of executions) { const k = f.instrument; if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(f); }
  const trades = [];
  for (const liste of groupes.values()) {
    liste.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.fillId - b.fillId);
    let pos = 0; let ouv = []; let fer = [];
    // Une exécution qui retourne la position (vendre 5 en étant long de 3) sert à deux trades :
    // ses frais sont partagés au prorata des contrats, jamais comptés deux fois.
    const part = (f, q) => ({ prix: Number(f.price), q, frais: ((Number(f.commission) || 0) + (Number(f.fees) || 0)) * (q / Number(f.qty)), t: f.timestamp, id: f.fillId, racine: f.root, env: f.environment, compte: f.accountId });
    for (const f of liste) {
      let reste = Number(f.qty); const sens = f.action === 'Buy' ? 1 : -1;
      if (!(reste > 0) || !['Buy', 'Sell'].includes(f.action)) continue;
      if (pos !== 0 && Math.sign(pos) !== sens) {
        const q = Math.min(reste, Math.abs(pos)); fer.push(part(f, q)); pos += sens * q; reste -= q;
        if (pos === 0) { trades.push(fermer(ouv, fer, -sens)); ouv = []; fer = []; }
      }
      if (reste > 0) { ouv.push(part(f, reste)); pos += sens * reste; }
    }
  }
  return trades.sort((a, b) => a.entry_time.localeCompare(b.entry_time));
}

function fermer(ouv, fer, sens) {
  const q = ouv.reduce((s, x) => s + x.q, 0);
  const moyen = (l) => l.reduce((s, x) => s + x.prix * x.q, 0) / l.reduce((s, x) => s + x.q, 0);
  const entree = moyen(ouv); const sortie = moyen(fer);
  const frais = arrondi([...ouv, ...fer].reduce((s, x) => s + x.frais, 0));
  const pv = VALEUR_POINT[ouv[0].racine];
  const entry_time = heureParis(ouv[0].t);
  return {
    instrument: ouv[0].racine, direction: sens > 0 ? 'LONG' : 'SHORT', type: sens > 0 ? 'Long' : 'Short',
    quantity: q, entry_price: arrondi(entree, 1e4), exit_price: arrondi(sortie, 1e4),
    entry_time, exit_time: heureParis(fer[fer.length - 1].t), trade_date: entry_time.slice(0, 10),
    fees: frais, manual_pnl: pv ? arrondi((sortie - entree) * q * pv * sens - frais) : null,
    trade_trend_type: 'Non spécifié', source: 'tradovate',
    // Le même trade garde la même clé d une lecture à l autre : première et dernière exécution.
    external_id: `ct:${ouv[0].env}:${ouv[0].compte}:${ouv[0].id}-${fer[fer.length - 1].id}`,
  };
}

/** Les comptes Tradovate vus dans les exécutions. */
export function comptesDe(executions) {
  const m = new Map();
  for (const f of executions) if (!m.has(f.accountId)) m.set(f.accountId, { id: f.accountId, nom: f.accountName, env: f.environment });
  return [...m.values()].sort((a, b) => String(a.nom).localeCompare(String(b.nom)));
}
