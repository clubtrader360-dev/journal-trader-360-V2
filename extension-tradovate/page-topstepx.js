/* Côté page TopstepX : relit le tableau « Trades » que la page Performance affiche déjà au membre.
   ⛔ LECTURE SEULE, à la demande de la fenêtre Trader 360. Aucun appel réseau, aucun jeton, aucun mot de passe. */
(() => {
  'use strict';
  const props = () => {
    const g = document.querySelector('.MuiDataGrid-root'); if (!g) return null;
    const cle = Object.keys(g).find((k) => k.startsWith('__reactFiber'));
    for (let f = cle && g[cle], n = 0; f && n < 40; f = f.return, n += 1) { const p = f.memoizedProps; if (p && Array.isArray(p.rows) && Array.isArray(p.columns)) return p; }
    return null;
  };
  const iso = (d) => { const t = d ? new Date(d) : null; return t && Number.isFinite(t.getTime()) ? t.toISOString() : null; };
  document.addEventListener('t360-topstepx-lire', () => {
    const p = props();
    const lignes = p && p.rows.map((r) => ({ id: String(r.id), compte: String(r.accountId), contrat: String(r.contractDisplayName || ''), taille: Number(r.positionSize), entree: iso(r.createdAt), sortie: iso(r.exitedAt), prix_entree: r.entryPrice, prix_sortie: r.exitPrice, pnl: r.pnL, frais: r.fees, commissions: r.commissions, annule: r.voided === true }));
    document.dispatchEvent(new CustomEvent('t360-topstepx-lignes', { detail: JSON.stringify(lignes || null) }));
  });
})();
