/* Le relais entre l onglet du journal et l onglet Tradovate. Il ne lit rien et n appelle aucun serveur.
   Une demande vient toujours du journal, vaut pour UN onglet Tradovate ouvert par l extension, et expire. */
const DUREE = 12 * 60 * 60 * 1000; // la fenêtre peut rester réduite toute la journée
const demande = async () => { const { d } = await chrome.storage.session.get('d'); return d && Date.now() - d.t < DUREE ? d : null; };

// Tradovate déjà ouvert ? On demande à chaque onglet, seuls ceux de Tradovate répondent (aucune permission de plus).
// Le plus proche gagne : même fenêtre que le journal, puis le dernier utilisé.
async function dejaOuvert(fenetre) {
  const onglets = await chrome.tabs.query({});
  const oui = await Promise.all(onglets.map((t) => Promise.race([chrome.tabs.sendMessage(t.id, { type: 'tradovate' }).catch(() => null), new Promise((x) => setTimeout(x, 800))])));
  return onglets.filter((t, i) => oui[i] && oui[i].tradovate)
    .sort((a, b) => (b.windowId === fenetre) - (a.windowId === fenetre) || (b.lastAccessed || 0) - (a.lastAccessed || 0))[0] || null;
}

chrome.runtime.onMessage.addListener((m, de, repondre) => {
  (async () => {
    const onglet = de.tab && de.tab.id;
    if (!onglet || !m) return null;
    // Une nouvelle version est dans le dossier : l extension la relit toute seule, sans passer par chrome://extensions
    if (m.type === 'recharger') { setTimeout(() => chrome.runtime.reload(), 200); return { ok: true }; }
    if (m.type === 'ouvrir') {
      const la = await dejaOuvert(de.tab.windowId);
      const tv = la || await chrome.tabs.create({ url: 'https://trader.tradovate.com/welcome', openerTabId: onglet });
      await chrome.storage.session.set({ d: { journal: onglet, tv: tv.id, t: Date.now() } });
      if (la) {
        await chrome.tabs.sendMessage(la.id, { type: 'panneau' });
        await chrome.tabs.update(la.id, { active: true });
        await chrome.windows.update(la.windowId, { focused: true }).catch(() => {});
      }
      return { ok: true };
    }
    const d = await demande();
    if (!d || d.tv !== onglet) return { demande: false };
    if (m.type === 'demande') return { demande: true };
    if (m.type === 'autre') { // « Ouvrir un autre Tradovate » : la demande suit dans un nouvel onglet
      const tv = await chrome.tabs.create({ url: 'https://trader.tradovate.com/welcome', openerTabId: onglet });
      await chrome.storage.session.set({ d: { ...d, tv: tv.id, t: Date.now() } });
      return { ok: true };
    }
    if (m.type === 'annuler') { await chrome.storage.session.remove('d'); return { ok: true }; }
    if (m.type === 'trades') {
      // Le journal doit avoir reçu avant qu on oublie la demande.
      const r = await chrome.tabs.sendMessage(d.journal, { type: 'trades', periode: m.periode, comptes: m.comptes }).catch(() => null);
      if (!r || !r.recu) return { ok: false };
      await chrome.storage.session.remove('d');
      const j = await chrome.tabs.update(d.journal, { active: true }).catch(() => null);
      if (j) await chrome.windows.update(j.windowId, { focused: true }).catch(() => {});
      return { ok: true };
    }
    return null;
  })().then(repondre, () => repondre(null));
  return true;
});
