// Application TRADER 360 (03/12/2026) : notifications et compteur sur l'icône. AUCUN cache, aucune interception réseau :
// le journal reste toujours la version en ligne.
// Chaque notification reçue est rangée (IndexedDB « t360-app ») comme NON VUE ; le compteur de l'icône = nombre de non vues,
// comme Discord. L'app les marque vues (onglet Live ouvert, cloche ouverte) et remet le compteur à jour.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const base = () => new Promise((ok, ko) => {
  const r = indexedDB.open('t360-app', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('notifs', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
async function ajouter(n) {
  const db = await base();
  await new Promise((ok) => { const t = db.transaction('notifs', 'readwrite'); const st = t.objectStore('notifs');
    st.put(n);
    // On garde les 50 dernières.
    const all = st.getAll(); all.onsuccess = () => { all.result.sort((a, b) => b.ts - a.ts).slice(50).forEach((x) => st.delete(x.id)); };
    t.oncomplete = ok; t.onerror = ok; });
  return nonVues(db);
}
function nonVues(db) {
  return new Promise((ok) => { const r = db.transaction('notifs').objectStore('notifs').getAll(); r.onsuccess = () => ok(r.result.filter((x) => !x.vu).length); r.onerror = () => ok(0); });
}
// 08/12 : l'icône compte aussi la cloche de la communauté et le travailleur des coachs ; l'appli ouverte
// range ce nombre ici (petite entrée du cache « t360-badge »), pour qu'une notification reçue appli fermée
// n'efface pas ces messages du chiffre de l'icône.
async function autres() {
  try { const c = await caches.open('t360-badge'); const r = await c.match('/__t360-badge-autres'); return r ? (Number(await r.text()) || 0) : 0; } catch { return 0; }
}
async function compteur(n) {
  n = (n || 0) + await autres();
  try { if ('setAppBadge' in self.navigator) { if (n > 0) await self.navigator.setAppBadge(n); else await self.navigator.clearAppBadge(); } } catch {}
}

self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  const n = { id: String(d.ts || Date.now()) + '-' + Math.random().toString(36).slice(2, 7), ts: Date.now(), type: d.type || 'live',
    titre: d.title || 'Le live commence', texte: d.body || 'Rejoins la salle live Trader 360', url: d.url || '/?source=app&onglet=live', vu: false };
  e.waitUntil((async () => {
    // 11/12 : un message de la communauté est déjà compté par la cloche (« autres ») : on ne le range pas en double dans la
    // liste des notifications de l'app ; on ajoute seulement 1 à l'icône le temps que l'appli rouvre et recompte la cloche.
    let total = 0;
    if (n.type === 'communaute') { try { total = await nonVues(await base()); } catch {} await compteur(total + 1); }
    else { try { total = await ajouter(n); } catch {} await compteur(total); }
    // Toujours afficher une notification (sinon iOS retire l'abonnement). Étiquette unique : iOS remplacerait sans alerte.
    await self.registration.showNotification(n.titre, { body: n.texte, icon: '/icones-app/icone-192.png', badge: '/icones-app/icone-192.png',
      tag: 't360-' + n.id, data: { url: n.url, type: n.type, titre: n.titre } });
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clients.forEach((c) => c.postMessage({ t360app: 'notif', total }));
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // 13/12 : on transmet le type pour ouvrir ce dont parle la notification (planning, live, mention…).
  const d = e.notification.data || {};
  const url = new URL(d.url || '/?source=app', self.location.origin);
  if (d.type) url.searchParams.set('cible', d.type);
  if (!url.searchParams.has('source')) url.searchParams.set('source', 'app');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.location.origin) && 'focus' in c) {
      c.postMessage({ t360app: 'ouvrir', onglet: url.searchParams.get('onglet') || '', type: d.type || '', titre: d.titre || '' });
      return c.focus();
    }
    return self.clients.openWindow(url.href);
  }));
});
