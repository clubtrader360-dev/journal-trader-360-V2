/* IMPORT TRADOVATE (Manu, 22/12/2026), essai : un bouton à côté de l import CSV, dans le Journal des trades.
   Il n apparaît que si le serveur répond « disponible » (aujourd hui : le compte de Manu seulement).
   Un compte Tradovate se rattache une fois à un compte du journal, par le membre lui-même : rien n est deviné. */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function api(action, corps) {
    const { data } = await window.supabaseClient.auth.getSession();
    const jeton = data && data.session && data.session.access_token;
    if (!jeton) throw new Error('Session expirée, reconnecte-toi.');
    const r = await fetch('/api/tradovate?action=' + action, { method: corps ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + jeton, 'Content-Type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'réponse ' + r.status);
    return d;
  }
  const pl = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');
  let boite = null;
  function ouvrir() {
    if (!boite) {
      const st = document.createElement('style');
      st.textContent = '#itv{border:1px solid rgba(212,175,55,.35);border-radius:16px;padding:22px;width:min(440px,calc(100vw - 32px));background:#121419;color:#f2f2f2;font:15px/1.5 Inter,sans-serif}#itv::backdrop{background:rgba(0,0,0,.6)}#itv h3{margin:0 0 12px;font-size:18px;font-weight:700;color:#f2f2f2}#itv label{display:block;margin:14px 0}#itv label span{display:block;font-size:13px;color:#b9bdc6;margin-bottom:6px}#itv select{width:100%;min-height:44px;border-radius:10px;border:1px solid #3a3f4b;background:#1b1e25;color:#f2f2f2;padding:0 10px;font-size:16px}#itv .itv-b{display:flex;gap:10px;margin-top:18px}#itv button{flex:1;min-height:44px;border-radius:10px;border:1px solid #3a3f4b;background:transparent;color:#f2f2f2;font-weight:600;cursor:pointer}#itv button.or{background:#d4af37;border-color:#d4af37;color:#14110a}#itv p{margin:6px 0}#itv .err{color:#ff9d9d}';
      document.head.appendChild(st);
      boite = document.createElement('dialog'); boite.id = 'itv'; boite.setAttribute('aria-label', 'Import Tradovate');
      document.body.appendChild(boite);
      boite.addEventListener('click', (e) => { if (e.target.closest('[data-itv-fermer]')) boite.close(); else if (e.target.closest('[data-itv-valider]')) valider(); });
    }
    if (!boite.open) boite.showModal();
    lancer({});
  }
  const cadre = (html, boutons) => { boite.innerHTML = '<h3>Import Tradovate</h3><div aria-live="polite">' + html + '</div><div class="itv-b">' + boutons + '</div>'; };
  const FERMER = '<button type="button" data-itv-fermer>Fermer</button>';
  function valider() {
    const liens = {}; const pris = new Set(); let double = false;
    boite.querySelectorAll('select[data-tv]').forEach((s) => { if (!s.value) return; if (pris.has(s.value)) double = true; pris.add(s.value); liens[s.dataset.tv] = Number(s.value); });
    const err = boite.querySelector('.err');
    if (double) { err.textContent = 'Deux comptes Tradovate ne peuvent pas aller dans le même compte du journal.'; return; }
    if (!pris.size) { err.textContent = 'Choisis au moins un compte du journal.'; return; }
    lancer({ liens });
  }
  async function lancer(corps) {
    cadre('<p>Lecture de tes trades Tradovate…</p>', FERMER);
    try {
      const d = await api('ct-import', corps);
      const libres = d.comptes.filter((c) => !c.compte_journal);
      let h = '';
      if (d.ajoutes) h += '<p><b>' + pl(d.ajoutes, 'trade') + (d.ajoutes > 1 ? ' ajoutés' : ' ajouté') + '</b> à ton journal.</p>';
      else if (d.comptes.length > libres.length) h += '<p>Aucun nouveau trade, ton journal est à jour.</p>';
      if (d.deja_saisis) h += '<p>' + pl(d.deja_saisis, 'trade') + ' déjà saisi' + (d.deja_saisis > 1 ? 's' : '') + ' à la main, laissé' + (d.deja_saisis > 1 ? 's' : '') + ' tel' + (d.deja_saisis > 1 ? 's' : '') + ' quel' + (d.deja_saisis > 1 ? 's' : '') + '.</p>';
      if (!d.comptes.length) h += '<p>Aucun trade Tradovate trouvé pour l’instant.</p>';
      if (libres.length) {
        const pris = new Set(d.comptes.map((c) => c.compte_journal).filter(Boolean));
        const choix = d.comptes_journal.filter((c) => !pris.has(c.id));
        h += '<p>Dans quel compte du journal ranger ces trades ?</p>' + libres.map((c) => '<label><span>' + esc(c.nom) + ' · ' + pl(c.trades, 'trade') + '</span><select data-tv="' + esc(c.id) + '"><option value="">Ne pas importer</option>' + choix.map((j) => '<option value="' + esc(j.id) + '">' + esc(j.nom) + '</option>').join('') + '</select></label>').join('') + '<p class="err" role="alert"></p>';
      }
      cadre(h, FERMER + (libres.length ? '<button type="button" class="or" data-itv-valider>Importer</button>' : ''));
      if (d.ajoutes && typeof window.refreshAllModules === 'function') window.refreshAllModules();
    } catch (e) { cadre('<p class="err">L’import n’a pas marché. ' + esc(e.message) + '</p>', FERMER); }
  }
  let essais = 0;
  const t = setInterval(async () => {
    essais += 1;
    const csv = document.querySelector('button[onclick="showImportCSVModal()"]');
    if (essais > 60 || document.getElementById('itvBouton')) { clearInterval(t); return; }
    if (!csv || !window.currentUser || !window.supabaseClient) return;
    clearInterval(t);
    try {
      if (!(await api('ct-etat')).disponible) return;
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'itvBouton'; b.className = csv.className; b.textContent = 'Import Tradovate'; b.addEventListener('click', ouvrir);
      csv.insertAdjacentElement('afterend', b);
    } catch (e) { console.warn('[IMPORT TRADOVATE]', e.message); }
  }, 1000);
})();
