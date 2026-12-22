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
