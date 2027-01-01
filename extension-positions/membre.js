/* Côté journal : range le laissez-passer membre que la page remet quand un compte actif y est connecté.
   On le fait contrôler tout de suite par le serveur, depuis cette page, puis on range le laissez-passer et la réponse ensemble.
   Ne répond à aucun autre message : la page reconnaît l extension d import à sa réponse « présent », celle-ci ne doit pas la donner. */
(() => {
  'use strict';
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.source !== 't360-journal') return;
    if (e.data.type === 'membre' && typeof e.data.passe === 'string' && e.data.passe.length < 400) {
      const passe = e.data.passe; const billet = { passe, fin: Number(e.data.fin) || 0, origine: location.origin, t: Date.now() };
      fetch('/api/tradovate?action=pos-controle', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: passe, cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null), () => null)
        .then((d) => chrome.storage.local.set(d ? { pos360Passe: billet, pos360Verdict: { passe, ok: d.ok === true, t: Date.now() } } : { pos360Passe: billet }))
        .catch(() => {});
    }
  });
})();
