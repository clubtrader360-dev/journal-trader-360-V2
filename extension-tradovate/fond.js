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
  const la = await trouver(cle, onglet.windowId, (r) => r.page !== false);
  if (!la) { const tv = await chrome.tabs.create({ url: ADRESSES[cle], openerTabId: onglet.id }); await noter(journal, tv.id); return; }
  await noter(journal, la.id);
  await chrome.tabs.sendMessage(la.id, { type: 'panneau' });
  await devant(la.id);
}

// La page de l extension dans Chrome, là où le membre rend l accès au journal
const reglages = (onglet) => chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id, openerTabId: onglet });

// Clic sur l icône de l extension. Tradovate par défaut (Manu 22/12 23h52), sauf si le membre est déjà sur TopstepX ;
// la fenêtre permet de cocher l autre plateforme.
async function clic(onglet) {
  const qui = async (type) => { const r = await chrome.tabs.sendMessage(onglet.id, { type }).catch(() => null); return !!(r && r[type]); };
  if (await qui('topstepx') || (onglet.url && new URL(onglet.url).hostname === 'topstepx.com')) return ouvrirPlateforme('topstepx', null, onglet);
  if (await qui('tradovate')) { await noter(null, onglet.id); await chrome.tabs.sendMessage(onglet.id, { type: 'panneau' }); return; }
  if (await qui('journal')) return ouvrirPlateforme('tradovate', onglet.id, onglet);
  // Tradovate ouvert avant une mise à jour de l extension : le clic donne le droit de s y installer, sans recharger la page
  if (onglet.url && new URL(onglet.url).origin === new URL(TRADOVATE).origin) {
    await noter(null, onglet.id);
    await chrome.scripting.executeScript({ target: { tabId: onglet.id }, files: ['lecture.js', 'tradovate.js'] });
    return;
  }
  return ouvrirPlateforme('tradovate', null, onglet);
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
    if (m.type === 'changer') { await ouvrirPlateforme(m.plateforme === 'topstepx' ? 'topstepx' : 'tradovate', d.journal, de.tab); return { ok: true }; } // l autre plateforme, cochée dans la fenêtre
    if (m.type === 'annuler') { await session.remove('d'); return { ok: true }; }
    if (m.type === 'trades') return remettre(d, m);
    return null;
  })().then(repondre, () => repondre(null));
  return true;
});

// ── POSITIONS 360 : la quantité automatique est réservée aux membres (01/01/2027) ──────────────────────────
// Rien ici ne touche au relais de l import ci-dessus : canal à part (un port nommé « pos360 »), ouvert par positions.js.
// Le journal remet un laissez-passer quand un compte actif y est connecté (journal.js le range dans Chrome).
// On le fait contrôler par le serveur du journal, qui relit aussi l état du compte : lui seul dit oui.
// La réponse est gardée 6 h. Si le journal ne répond pas, le dernier oui tient 72 h au plus, jamais un non.
// Ce contrôle n envoie que le laissez-passer : ni trade, ni compte Tradovate, ni adresse de page.
const POS_FRAIS = 6 * 60 * 60 * 1000;
const POS_SECOURS = 72 * 60 * 60 * 1000;
const POS_ORIGINES = [JOURNAL, 'https://journaltrader360.fr', 'https://journal-trader-360-v2-git-preview-trader-360s-projects.vercel.app'];
async function posMembre(maintenant = Date.now()) {
  const { pos360Passe: p, pos360Verdict: v } = await chrome.storage.local.get(['pos360Passe', 'pos360Verdict']);
  if (!p || typeof p.passe !== 'string' || !p.passe) return { membre: false, raison: 'absent' };
  if (!(Number(p.fin) > maintenant)) return { membre: false, raison: 'expire' };
  const meme = v && v.passe === p.passe && v.t <= maintenant;
  if (meme && maintenant - v.t < POS_FRAIS) return { membre: v.ok === true, raison: v.ok === true ? 'garde' : 'refuse' };
  const origine = POS_ORIGINES.includes(p.origine) ? p.origine : JOURNAL;
  try {
    const r = await fetch(origine + '/api/tradovate?action=pos-controle', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: p.passe, credentials: 'omit', cache: 'no-store' });
    if (!r.ok) throw new Error('réponse ' + r.status);
    const d = await r.json();
    const ok = !!d && d.ok === true;
    await chrome.storage.local.set({ pos360Verdict: { passe: p.passe, ok, t: maintenant } });
    return { membre: ok, raison: ok ? 'controle' : 'refuse' };
  } catch (e) {
    if (meme && v.ok === true && maintenant - v.t < POS_SECOURS) return { membre: true, raison: 'secours' };
    return { membre: false, raison: 'injoignable' };
  }
}
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'pos360') return;
  port.onMessage.addListener((m) => {
    if (!m || m.type !== 'membre') return;
    posMembre().then((r) => r, () => ({ membre: false, raison: 'injoignable' })).then((r) => { try { port.postMessage(r); } catch (e) { /* l onglet est parti */ } });
  });
});
