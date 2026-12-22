/* NET P&L DEPUIS UNE DATE (Manu, 23/12/2026) : un pignon à côté du « i » du bloc Net P&L, et sur le petit bloc
   Net P&L de l Accueil de l appli (à la place du crayon de la Checklist). On choisit la date de départ : seul le
   Net P&L change, les autres chiffres gardent tout le journal. Date enregistrée avec les réglages du journal
   (user_preferences.journal_display.pnlDepuis), donc la même sur l ordinateur et dans l appli. */
(function () {
  'use strict';
  const valide = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  const fr = (d) => d.split('-').reverse().join('/');
  const filtres = () => { try { return getFilteredTrades() || []; } catch (e) { return []; } };
  const depuisLe = (d) => filtres().filter((t) => String(t.date) >= d);
  const somme = (l) => l.reduce((s, t) => s + (parseFloat(t.pnl) || 0), 0);
  const argent = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2);
  let boite = null;

  window.T360PnlDepuis = window.T360PnlDepuis || null;
  // Lu par showNetPnlWithPrior : le Net P&L depuis la date choisie, ou null si tout le journal est compté.
  window.pnlDepuisDate = () => (valide(window.T360PnlDepuis) ? { total: somme(depuisLe(window.T360PnlDepuis)), note: 'depuis le ' + fr(window.T360PnlDepuis) } : null);
  window.appliquerPnlDepuis = (d) => {
    window.T360PnlDepuis = valide(d) ? d : null;
    if (window.showNetPnlWithPrior) window.showNetPnlWithPrior(somme(filtres()));
  };

  function apercu() {
    const d = boite.querySelector('input').value; const p = boite.querySelector('[data-pd-apercu]');
    const ok = valide(d); boite.querySelector('[data-pd-ok]').disabled = !ok;
    if (!ok) { p.textContent = 'Choisis une date.'; return; }
    const l = depuisLe(d);
    p.textContent = l.length ? `${l.length} trade${l.length > 1 ? 's' : ''} depuis le ${fr(d)}, ${argent(somme(l))}` : `Aucun trade depuis le ${fr(d)}`;
  }
  function choisir(d) { window.appliquerPnlDepuis(d); if (window.saveJournalDisplay) window.saveJournalDisplay(); boite.close(); }
  function ouvrir() {
    if (!boite) {
      const st = document.createElement('style');
      st.textContent = '#pnlDepuis{margin:auto;border:1px solid rgba(212,175,55,.35);border-radius:16px;padding:22px;width:min(420px,calc(100vw - 32px));box-sizing:border-box;background:#121419;color:#f2f2f2;font:15px/1.5 Inter,sans-serif}#pnlDepuis::backdrop{background:rgba(0,0,0,.6)}#pnlDepuis h3{margin:0 0 6px;font-size:18px;font-weight:700;color:inherit}#pnlDepuis p{margin:0 0 16px;color:#b9bdc6;font-size:14px}#pnlDepuis label{display:block;font-size:14px;font-weight:600;color:inherit;margin-bottom:6px}#pnlDepuis input{-webkit-appearance:none;appearance:none;display:block;width:100%;min-width:0;box-sizing:border-box;min-height:46px;border-radius:10px;border:1px solid #3a3f4b;background:#1b1e25;color:#f2f2f2;color-scheme:dark;padding:0 12px;font:16px "JetBrains Mono",monospace;font-feature-settings:"tnum" 1}#pnlDepuis [data-pd-apercu]{margin:10px 0 18px;font-size:14px;color:#e8c766}#pnlDepuis div{display:flex;gap:10px}#pnlDepuis button{flex:1;min-height:46px;border-radius:10px;border:1px solid #3a3f4b;background:transparent;color:inherit;font:600 15px Inter,sans-serif;cursor:pointer}#pnlDepuis button.or{background:#d4af37;border-color:#d4af37;color:#14110a}#pnlDepuis button[disabled]{opacity:.45;cursor:default}#pnlDepuis .pd-fin{width:100%;margin-top:8px;border-color:transparent;color:#b9bdc6}#pnlDepuis :focus-visible{outline:2px solid #d4af37;outline-offset:2px}'
        + 'body:not(.dark-mode) #pnlDepuis{background:#FFFCF6;color:#2D281F}body:not(.dark-mode) #pnlDepuis p,body:not(.dark-mode) #pnlDepuis .pd-fin{color:#6E6555}body:not(.dark-mode) #pnlDepuis [data-pd-apercu]{color:#8A6512}body:not(.dark-mode) #pnlDepuis input{background:#fff;color:#2D281F;border-color:#E2D5BE;color-scheme:light}body:not(.dark-mode) #pnlDepuis button:not(.or):not(.pd-fin){border-color:#E2D5BE}';
      document.head.appendChild(st);
      boite = document.createElement('dialog'); boite.id = 'pnlDepuis'; boite.setAttribute('aria-labelledby', 'pnlDepuisTitre');
      boite.innerHTML = '<h3 id="pnlDepuisTitre">Net P&amp;L à partir de quand ?</h3><p>Seul le Net P&amp;L change. Tes trades et tes autres chiffres restent les mêmes.</p><label for="pnlDepuisDate">Date de départ</label><input type="date" id="pnlDepuisDate"><p data-pd-apercu aria-live="polite"></p><div><button type="button" data-pd-tout>Tout le journal</button><button type="button" class="or" data-pd-ok>Enregistrer</button></div><button type="button" class="pd-fin" data-pd-fermer>Annuler</button>';
      document.body.appendChild(boite);
      boite.querySelector('input').addEventListener('input', apercu);
      boite.addEventListener('click', (e) => {
        if (e.target === boite || e.target.closest('[data-pd-fermer]')) boite.close();
        else if (e.target.closest('[data-pd-tout]')) choisir(null);
        else if (e.target.closest('[data-pd-ok]')) choisir(boite.querySelector('input').value);
      });
    }
    boite.querySelector('input').value = window.T360PnlDepuis || '';
    apercu();
    if (!boite.open) boite.showModal();
  }
  // ── Les « i » des blocs du haut du journal (Manu 23/12 00h41 : au doigt, ils ne s ouvraient pas).
  // iPhone n a pas de survol : un toucher sur le « i » ou sur le titre du bloc ouvre une bulle posée au-dessus de
  // tout, toujours entière à l écran. Chaque bulle dit depuis quand le chiffre est compté.
  const BLOCS = '#dashboard .traderzella-banner:has(#netPnlValue)';
  const periode = (i) => {
    const d = window.T360PnlDepuis; const premier = filtres().reduce((m, t) => (valide(String(t.date)) && (!m || t.date < m) ? t.date : m), null);
    if (i.closest('.metric-item').querySelector('#netPnlValue') && valide(d)) return 'Compté depuis le ' + fr(d) + ', la date choisie avec le pignon.';
    return premier ? 'Compté sur tout le journal, depuis le ' + fr(premier) + '.' : '';
  };
  const dater = (i) => {
    const t = i.querySelector('.tooltip'); if (!t) return;
    let l = t.querySelector('[data-pd-periode]');
    if (!l) { l = document.createElement('span'); l.dataset.pdPeriode = ''; l.style.cssText = 'display:block;margin-top:6px;font-weight:600'; t.appendChild(l); }
    l.style.color = getComputedStyle(t).backgroundImage !== 'none' || document.body.classList.contains('dark-mode') ? '#e8c766' : '#8A6512';
    const p = periode(i); if (l.textContent !== p) l.textContent = p; l.style.display = p ? 'block' : 'none';
  };
  let bulle = null; let bulleDe = null;
  const fermerBulle = () => { if (bulle) bulle.style.display = 'none'; bulleDe = null; };
  const doigt = () => window.matchMedia && matchMedia('(hover: none)').matches;
  function ouvrirBulle(i) {
    if (bulleDe === i) { fermerBulle(); return; }
    dater(i);
    if (!bulle) {
      bulle = document.createElement('div'); bulle.id = 'pnlBulle'; bulle.setAttribute('role', 'status'); document.body.appendChild(bulle);
      bulle.style.cssText = 'position:fixed;z-index:2147483000;box-sizing:border-box;width:min(280px,calc(100vw - 24px));padding:12px 14px;border-radius:12px;background:#14161c;border:1px solid rgba(212,175,55,.6);color:#f2f2f2;font:14px/1.45 Inter,sans-serif;text-align:left;box-shadow:0 12px 30px rgba(0,0,0,.5)';
    }
    bulle.innerHTML = i.querySelector('.tooltip').innerHTML; bulle.style.display = 'block'; bulleDe = i;
    const sombre = document.body.classList.contains('dark-mode');
    bulle.style.background = sombre ? '#14161c' : '#FFFCF6'; bulle.style.color = sombre ? '#f2f2f2' : '#2D281F';
    const l = bulle.querySelector('[data-pd-periode]'); if (l) l.style.color = sombre ? '#e8c766' : '#8A6512';
    const r = i.getBoundingClientRect(); const b = bulle.getBoundingClientRect();
    bulle.style.left = Math.max(12, Math.min(innerWidth - b.width - 12, r.left + r.width / 2 - b.width / 2)) + 'px';
    bulle.style.top = (r.bottom + 10 + b.height > innerHeight - 12 ? Math.max(12, r.top - b.height - 10) : r.bottom + 10) + 'px';
  }
  document.addEventListener('mouseover', (e) => { const i = e.target.closest && e.target.closest(BLOCS + ' .info-icon'); if (i) dater(i); });
  document.addEventListener('click', (e) => {
    const el = e.target; if (!el.closest || !doigt() || document.querySelector('#dashboard.dash-edit')) { fermerBulle(); return; }
    const tete = !el.closest('[data-pnl-depuis]') && el.closest(BLOCS + ' .metric-header'); const i = tete && tete.querySelector('.info-icon');
    if (i) ouvrirBulle(i); else fermerBulle();
  });
  document.addEventListener('scroll', fermerBulle, true);

  // En capture : sur l Accueil de l appli, le pignon est posé sur un bloc qui ouvre le journal.
  const geste = (e) => {
    const b = e.target.closest && e.target.closest('[data-pnl-depuis]');
    if (b) fermerBulle();
    if (!b || (e.type === 'keydown' && (b.tagName === 'BUTTON' || (e.key !== 'Enter' && e.key !== ' ')))) return;
    e.preventDefault(); e.stopPropagation(); ouvrir();
  };
  document.addEventListener('click', geste, true);
  document.addEventListener('keydown', geste, true);
})();
