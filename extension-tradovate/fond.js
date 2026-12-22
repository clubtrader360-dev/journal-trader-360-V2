/* Le relais entre l onglet du journal et l onglet Tradovate. Il ne lit rien et n appelle aucun serveur.
   Une demande vient du journal ou d un clic du membre sur l icône de l extension. Elle vaut pour UN onglet
   Tradovate, et expire. */
const DUREE = 12 * 60 * 60 * 1000; // la fenêtre peut rester réduite toute la journée
const ATTENTE = 30 * 60 * 1000; // des trades lus attendent que le membre se connecte à son journal, jamais plus
const TRADOVATE = 'https://trader.tradovate.com/welcome';
// TopstepX : toujours la page Performance, jamais l onglet où le membre trade
const TOPSTEPX = 'https://topstepx.com/stats';
const ADRESSES = { tradovate: TRADOVATE, topstepx: TOPSTEPX };
// Le vrai journal. La dernière adresse où l import était prêt passe devant (voir adresse()).
const JOURNAL = 'https://www.journaltrader360.fr';
const session = chrome.storage.session;
const demande = async () => { const { d } = await session.get('d'); return d && Date.now() - d.t < DUREE ? d : null; };
const adresse = async () => (await chrome.storage.local.get('adresse')).adresse || JOURNAL;

// On demande à chaque onglet qui il est : seuls ceux de Tradovate et du journal répondent (aucune lecture d adresse).
// Le plus proche gagne : même fenêtre, puis le dernier utilisé.
async function trouver(type, fenetre, garde = () => true) {
  const onglets = await chrome.tabs.query({});
  const rep = await Promise.all(onglets.map((t) => Promise.race([chrome.tabs.sendMessage(t.id, { type }).catch(() => null), new Promise((x) => setTimeout(x, 800))])));
  return onglets.filter((t, i) => rep[i] && rep[i][type] && garde(rep[i]))
    .sort((a, b) => (b.windowId === fenetre) - (a.windowId === fenetre) || (b.lastAccessed || 0) - (a.lastAccessed || 0))[0] || null;
}
async function devant(onglet) {
  const t = await chrome.tabs.update(onglet, { active: true }).catch(() => null);
  if (t) await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
}
const noter = (journal, tv) => session.set({ d: { journal, tv, t: Date.now() } });

// Ouvre la fenêtre sur la plateforme : l onglet déjà ouvert d abord, sinon un nouveau
async function ouvrirPlateforme(cle, journal, onglet) {
  await chrome.storage.local.set({ plateforme: cle });
  const la = await trouver(cle, onglet.windowId, (r) => r.page !== false);
  if (!la) { const tv = await chrome.tabs.create({ url: ADRESSES[cle], openerTabId: onglet.id }); await noter(journal, tv.id); return; }
  await noter(journal, la.id);
  await chrome.tabs.sendMessage(la.id, { type: 'panneau' });
  await devant(la.id);
}

// Clic hors des plateformes : celle qui est ouverte (la dernière utilisée si les deux le sont), sinon celle de la fois d avant
async function laquelle(fenetre) {
  const [t, x] = [await trouver('tradovate', fenetre), await trouver('topstepx', fenetre)];
  if (t && x) return (x.lastAccessed || 0) > (t.lastAccessed || 0) ? 'topstepx' : 'tradovate';
  if (t || x) return x ? 'topstepx' : 'tradovate';
  return (await chrome.storage.local.get('plateforme')).plateforme === 'topstepx' ? 'topstepx' : 'tradovate';
}

// La page de l extension dans Chrome, là où le membre rend l accès au journal
const reglages = (onglet) => chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id, openerTabId: onglet });

// Clic sur l icône de l extension
async function clic(onglet) {
  const qui = async (type) => { const r = await chrome.tabs.sendMessage(onglet.id, { type }).catch(() => null); return !!(r && r[type]); };
  if (await qui('topstepx') || (onglet.url && new URL(onglet.url).hostname === 'topstepx.com')) return ouvrirPlateforme('topstepx', null, onglet);
  if (await qui('tradovate')) { await chrome.storage.local.set({ plateforme: 'tradovate' }); await noter(null, onglet.id); await chrome.tabs.sendMessage(onglet.id, { type: 'panneau' }); return; }
  if (await qui('journal')) return ouvrirPlateforme(await laquelle(onglet.windowId), onglet.id, onglet);
  // Tradovate ouvert avant une mise à jour de l extension : le clic donne le droit de s y installer, sans recharger la page
  if (onglet.url && new URL(onglet.url).origin === new URL(TRADOVATE).origin) {
    await noter(null, onglet.id);
    await chrome.scripting.executeScript({ target: { tabId: onglet.id }, files: ['lecture.js', 'tradovate.js'] });
    return;
  }
  return ouvrirPlateforme(await laquelle(onglet.windowId), null, onglet);
}
chrome.action.onClicked.addListener((t) => { clic(t).catch((e) => console.warn('[JOURNAL TRADER 360]', e.message)); });

// Remet les trades lus au journal. Pas de journal prêt : ils attendent, et le journal s ouvre.
async function remettre(d, m) {
  const paquet = { type: 'trades', periode: m.periode, comptes: m.comptes };
  const envoyer = async (id) => { const r = await chrome.tabs.sendMessage(id, paquet).catch(() => null); return !!(r && r.recu); };
  if (d.journal && await envoyer(d.journal)) { await session.remove('d'); await devant(d.journal); return { ok: true }; }
  const pret = await trouver('journal', null, (r) => r.pret);
  if (pret && await envoyer(pret.id)) { await session.remove('d'); await devant(pret.id); return { ok: true }; }
  const ou = await adresse();
  await session.set({ attente: { ...paquet, t: Date.now() } });
  const la = await trouver('journal', null, (r) => r.origine === ou);
  if (la) await devant(la.id); else await chrome.tabs.create({ url: ou + '/journal/tradelog' });
  await session.remove('d');
  // Chrome peut refuser à l extension l accès au journal (« Accès aux sites » éteint) : personne ne répond, on le dit au membre
  for (let i = 0; i < 10; i++) {
    await new Promise((x) => setTimeout(x, 1500));
    if (await trouver('journal', null, (r) => r.origine === ou)) return { ok: true, attente: true };
  }
  return { ok: true, bloque: true };
}

chrome.runtime.onMessage.addListener((m, de, repondre) => {
  (async () => {
    const onglet = de.tab && de.tab.id;
    if (!onglet || !m) return null;
    // Une nouvelle version est dans le dossier : l extension la relit toute seule, sans passer par chrome://extensions
    if (m.type === 'recharger') { setTimeout(() => chrome.runtime.reload(), 200); return { ok: true }; }
    if (m.type === 'reglages') { await reglages(onglet); return { ok: true }; }
    if (m.type === 'ouvrir') { await ouvrirPlateforme(m.plateforme === 'topstepx' ? 'topstepx' : 'tradovate', onglet, de.tab); return { ok: true }; }
    if (m.type === 'pret') { // le journal est ouvert et le membre connecté
      await chrome.storage.local.set({ adresse: m.origine });
      const { attente } = await session.get('attente');
      if (!attente) return { ok: true };
      await session.remove('attente');
      if (Date.now() - attente.t < ATTENTE) { const { t, ...paquet } = attente; await chrome.tabs.sendMessage(onglet, paquet); }
      return { ok: true };
    }
    const d = await demande();
    if (!d || d.tv !== onglet) return { demande: false };
    if (m.type === 'demande') return { demande: true };
    if (m.type === 'autre') { // « Ouvrir un autre Tradovate » : la demande suit dans un nouvel onglet
      const tv = await chrome.tabs.create({ url: TRADOVATE, openerTabId: onglet });
      await noter(d.journal, tv.id);
      return { ok: true };
    }
    if (m.type === 'annuler') { await session.remove('d'); return { ok: true }; }
    if (m.type === 'trades') return remettre(d, m);
    return null;
  })().then(repondre, () => repondre(null));
  return true;
});
