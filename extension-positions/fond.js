/* POSITIONS BY TRADER 360 : la quantité automatique est réservée aux membres (01/01/2027).
   Extension à part de « Journal Trader 360 » (Manu, 01/01/2027, 22h21 : deux extensions, pour ne pas mélanger).
   Le journal remet un laissez-passer quand un compte actif y est connecté (membre.js le range dans Chrome).
   On le fait contrôler par le serveur du journal, qui relit aussi l état du compte : lui seul dit oui.
   La réponse est gardée 6 h. Si le journal ne répond pas, le dernier oui tient 72 h au plus, jamais un non.
   Ce contrôle n envoie que le laissez-passer : ni trade, ni compte Tradovate, ni adresse de page. */
const JOURNAL = 'https://www.journaltrader360.fr';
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
