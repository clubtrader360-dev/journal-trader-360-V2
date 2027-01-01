/* Côté journal : fait passer « ouvre Tradovate » ou « ouvre TopstepX » dans un sens, les trades autorisés dans l autre. */
(() => {
  'use strict';
  const dire = (o) => window.postMessage({ source: 't360-extension', ...o }, location.origin);
  let pret = false; // le membre est connecté et le bouton Import est là
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.source !== 't360-journal') return;
    if (e.data.type === 'presence') dire({ type: 'present', version: chrome.runtime.getManifest().version });
    if (e.data.type === 'pret') { pret = true; chrome.runtime.sendMessage({ type: 'pret', origine: location.origin }).catch(() => {}); }
    if (e.data.type === 'recharger') chrome.runtime.sendMessage({ type: 'recharger' }).catch(() => {});
    // Positions 360 : le journal, membre connecté, remet son laissez-passer. On le fait contrôler tout de suite par le serveur,
    // depuis cette page, puis on range le laissez-passer et la réponse ensemble. Le fond de l extension recontrôle ensuite toutes les 6 h.
    if (e.data.type === 'membre' && typeof e.data.passe === 'string' && e.data.passe.length < 400) {
      const passe = e.data.passe; const billet = { passe, fin: Number(e.data.fin) || 0, origine: location.origin, t: Date.now() };
      fetch('/api/tradovate?action=pos-controle', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: passe, cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null), () => null)
        .then((d) => chrome.storage.local.set(d ? { pos360Passe: billet, pos360Verdict: { passe, ok: d.ok === true, t: Date.now() } } : { pos360Passe: billet }))
        .catch(() => {});
    }
    if (e.data.type === 'ouvrir') chrome.runtime.sendMessage({ type: 'ouvrir', plateforme: e.data.plateforme }).then((r) => dire({ type: 'ouvert', ok: !!(r && r.ok) }), () => dire({ type: 'ouvert', ok: false }));
  });
  chrome.runtime.onMessage.addListener((m, de, repondre) => {
    if (m && m.type === 'journal') { repondre({ journal: true, pret, origine: location.origin }); return; }
    if (!m || m.type !== 'trades') return;
    if (!pret) { repondre({ recu: false }); return; } // page sans l import : on ne dit pas « reçu », les trades restent en attente
    dire({ type: 'trades', periode: m.periode, comptes: m.comptes });
    repondre({ recu: true });
  });
})();
