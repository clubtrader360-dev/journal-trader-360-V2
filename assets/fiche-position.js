/* FICHE D'UNE POSITION (Manu, 23/12/2026, 12h34)
   Un clic sur une position, partout dans le journal quotidien : tout le détail en fenêtre, et ce que le trader décide
   (setup, protections, tendance, méthode, RR, stop, objectif, notes) se modifie sur place, en un toucher.
   Écrit dans la table trades : le journal des trades affiche donc la même chose. Prix, quantité, heures et frais ne
   se changent pas ici, seulement par « Tout modifier » (formulaire complet existant). */
(function () {
  'use strict';
  const SETUPS = ['Retournement', 'Pullback', 'Cassure', 'Ordre limite', 'Range'];
  const PROTECTIONS = ['Extrémité bougie', 'VWAP', 'MM20', 'Pivot', 'Clôture veille', 'Liquidité 30m/H1/H4', 'Liquidité 5m', 'Liquidité 1m'];
  const ANCIENS = { Breakout: 'Cassure', Reversal: 'Retournement', 'Range Trading': 'Range' };
  const E = (v) => window.escapeHtml(v == null ? '' : v);
  const argent = (v) => (v >= 0 ? '+' : '-') + Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  const prix = (v) => { const n = Number(v); return v == null || v === '' || !isFinite(n) ? '' : n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }); };
  const setups = (t) => String(t.setup || '').split(',').map((x) => x.trim()).filter((x) => x && x !== 'N/A').map((x) => ANCIENS[x] || x);
  function protections(t) {
    let p = t.protections; if (!p) return [];
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { p = p.split(','); } }
    return (Array.isArray(p) ? p : [p]).map((x) => String(x).trim()).filter(Boolean);
  }
  const vente = (t) => /short|sell|vente/i.test(String(t.type || t.direction || ''));
  const rr = (t) => (String(t.type || '').match(/RR([12]) atteint/) || [])[1] || '';
  const racine = (s) => String(s || '').toUpperCase().replace(/^M(ES|NQ|GC)/, '$1').slice(0, 2);
  const tous = () => (Array.isArray(window.trades) ? window.trades : []);
  const trouver = (id) => tous().find((t) => String(t.id) === String(id));
  const jumeaux = (t) => tous().filter((x) => x.id !== t.id && x.date === t.date && t.entryTime && t.entryTime !== '00:00' && x.entryTime === t.entryTime && vente(x) === vente(t) && racine(x.symbol) === racine(t.symbol));
  const lecture = () => !!(window.CoachView && window.CoachView.isActive());

  const groupe = (nom, titre, choix, pris, seul) => `<fieldset class="fp-g" data-fp="${nom}"${seul ? ' data-seul' : ''}><legend>${titre}</legend><div class="jq-cs">${[...choix, ...pris.filter((x) => !choix.includes(x))].map((c) => `<button type="button" class="fp-c" data-v="${E(c)}" aria-pressed="${pris.includes(c)}">${E(c)}</button>`).join('')}</div></fieldset>`;

  function ouvrir(id) {
    const t = trouver(id); if (!t) return;
    let d = document.getElementById('fichePosition');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'fichePosition'; d.setAttribute('aria-labelledby', 'fpTitre'); document.body.appendChild(d);
      d.addEventListener('click', (ev) => {
        if (ev.target === d || ev.target.closest('[data-fp-fermer]')) { d.close(); return; }
        const c = ev.target.closest('.fp-c');
        if (c) { const p = c.getAttribute('aria-pressed') === 'true'; if (c.closest('[data-seul]')) c.closest('.jq-cs').querySelectorAll('.fp-c').forEach((x) => x.setAttribute('aria-pressed', 'false')); c.setAttribute('aria-pressed', String(!p)); return; }
        if (ev.target.closest('[data-fp-tout]')) { d.close(); const j = document.getElementById('jqJour'); if (j && j.open) j.close(); window.editTrade(Number(d.dataset.id)); return; }
        const b = ev.target.closest('[data-fp-enregistrer]'); if (b) enregistrer(d, b);
      });
    }
    d.dataset.id = t.id;
    const n = jumeaux(t).length; const seul = lecture();
    const pris = (v) => (v ? [v] : []);
    const pts = (Number(t.exitPrice) - Number(t.entryPrice)) * (vente(t) ? -1 : 1);
    const tendance = ['Tendance', 'Contre-tendance', 'Neutre'].includes(t.trade_trend_type) ? t.trade_trend_type : (t.trade_trend_type && t.trade_trend_type !== 'Non spécifié' ? t.trade_trend_type : '');
    d.innerHTML = `<div class="fp-h"><h3 id="fpTitre">${E(t.symbol)} ${vente(t) ? 'Short' : 'Long'}<small>${E(new Date(t.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}, ${E(t.accountName || '')}</small></h3><button type="button" data-fp-fermer aria-label="Fermer">×</button></div>
      <div class="fp-c0">
        <p class="fp-p jq-n ${t.pnl >= 0 ? 'jq-plus' : 'jq-moins'}">${argent(Number(t.pnl) || 0)}</p>
        <dl class="fp-f"><div><dt>Heures</dt><dd class="jq-n">${E(t.entryTime || '')} à ${E(t.exitTime || '')}</dd></div><div><dt>Quantité</dt><dd class="jq-n">${prix(t.quantity)}</dd></div><div><dt>Entrée</dt><dd class="jq-n">${prix(t.entryPrice)}</dd></div><div><dt>Sortie</dt><dd class="jq-n">${prix(t.exitPrice)}</dd></div><div><dt>Points</dt><dd class="jq-n">${isFinite(pts) ? (pts > 0 ? '+' : '') + prix(pts) : ''}</dd></div><div><dt>Frais</dt><dd class="jq-n">${prix(t.fees)} $</dd></div></dl>
        ${groupe('setup', 'Type d’entrée', SETUPS, setups(t))}
        ${groupe('protections', 'Protections', PROTECTIONS, protections(t))}
        ${groupe('tendance', 'Tendance', ['Tendance', 'Contre-tendance', 'Neutre'], pris(tendance), true)}
        ${groupe('methode', 'Méthode', ['Dans la méthode', 'Hors méthode'], pris(t.is_methode ? 'Dans la méthode' : t.is_hors_methode ? 'Hors méthode' : ''), true)}
        ${groupe('rr', 'RR atteint', ['RR1', 'RR2'], pris(rr(t) && 'RR' + rr(t)), true)}
        ${groupe('be', 'Sortie', ['Break-even'], pris(t.is_break_even ? 'Break-even' : ''), true)}
        <div class="fp-n"><label>Stop<input type="number" inputmode="decimal" step="0.01" data-fp-n="stop_loss" value="${E(t.stopLoss ?? '')}"></label><label>Objectif<input type="number" inputmode="decimal" step="0.01" data-fp-n="take_profit" value="${E(t.takeProfit ?? '')}"></label><label>RR théorique<input type="number" inputmode="decimal" step="0.1" data-fp-n="theoretical_r" value="${E(t.theoreticalR ?? '')}"></label></div>
        <label class="fp-t">Notes<textarea rows="3" data-fp-notes placeholder="Zone, bougie, protection, leçon">${E(t.notes || '')}</textarea></label>
        ${n && !seul ? `<label class="fp-j"><input type="checkbox" data-fp-jumeaux><span>${n > 1 ? `Appliquer aussi aux ${n} autres positions prises` : 'Appliquer aussi à l’autre position prise'} à la même heure, dans le même sens</span></label>` : ''}
      </div>
      ${seul ? '' : '<div class="fp-b"><button type="button" class="trader-btn" data-fp-enregistrer>Enregistrer</button><button type="button" class="trader-btn-secondary" data-fp-tout>Tout modifier</button></div>'}`;
    if (seul) d.querySelectorAll('.fp-c,input,textarea').forEach((x) => { x.disabled = true; });
    if (!d.open) d.showModal(); d.querySelector('.fp-c0').scrollTop = 0;
  }

  // Seulement ce qui a changé : on ne réécrit jamais une case que le trader n'a pas touchée.
  function changements(d, t) {
    const l = (nom) => [...d.querySelectorAll(`[data-fp="${nom}"] [aria-pressed="true"]`)].map((x) => x.dataset.v);
    const u = {};
    const s = l('setup'); if (s.join() !== setups(t).join()) u.setup = s.join(', ') || null;
    const p = l('protections'); if ([...p].sort().join() !== [...protections(t)].sort().join()) u.protections = p.length ? JSON.stringify(p) : null;
    const te = l('tendance')[0] || 'Non spécifié'; if (te !== (t.trade_trend_type || 'Non spécifié')) u.trade_trend_type = te;
    const m = l('methode')[0] || ''; if ((m === 'Dans la méthode') !== !!t.is_methode || (m === 'Hors méthode') !== !!t.is_hors_methode) { u.is_methode = m === 'Dans la méthode'; u.is_hors_methode = m === 'Hors méthode'; }
    const be = !!l('be')[0]; if (be !== !!t.is_break_even) u.is_break_even = be;
    const r = (l('rr')[0] || '').slice(2); if (r !== rr(t)) u._rr = r;
    d.querySelectorAll('[data-fp-n]').forEach((i) => { const av = { stop_loss: t.stopLoss, take_profit: t.takeProfit, theoretical_r: t.theoreticalR }[i.dataset.fpN]; const v = i.value === '' ? null : Number(i.value); if (v !== (av == null || av === '' ? null : Number(av))) u[i.dataset.fpN] = v; });
    const no = d.querySelector('[data-fp-notes]').value.trim(); if (no !== String(t.notes || '').trim()) u.notes = no || null;
    return u;
  }
  async function enregistrer(d, bouton) {
    const t = trouver(d.dataset.id); if (!t || !window.supabaseClient || !window.currentUser) return;
    const u = changements(d, t); if (!Object.keys(u).length) { d.close(); return; }
    const cibles = [t, ...(d.querySelector('[data-fp-jumeaux]')?.checked ? jumeaux(t) : [])];
    bouton.disabled = true; bouton.textContent = 'Enregistrement…';
    let rate = '';
    for (const c of cibles) {
      const v = Object.assign({}, u);
      if ('_rr' in v) { v.type = (vente(c) ? 'Short' : 'Long') + (v._rr ? ` (RR${v._rr} atteint)` : ''); delete v._rr; }
      const { data, error } = await window.supabaseClient.from('trades').update(v).eq('id', c.id).eq('user_id', window.currentUser.uuid).select('id');
      if (error || !data || !data.length) { rate = (error && error.message) || 'position introuvable'; break; }
    }
    bouton.disabled = false; bouton.textContent = 'Enregistrer';
    if (rate) { alert('Pas enregistré : ' + rate); return; }
    d.close();
    if (typeof window.refreshAllModules === 'function') await window.refreshAllModules();
    if (window.rafraichirSeances) window.rafraichirSeances();
  }

  // Une ligne par position : cliquable, avec ce qui est noté ou « À compléter ».
  function lignes(trades, max) {
    const l = trades.map((t, i) => { const note = [...setups(t), ...protections(t)].join(', ');
      return `<li${max && i >= max ? ' hidden' : ''}><button type="button" class="fp-l" data-position="${E(t.id)}"><span class="jq-n">${E(t.entryTime || '')}</span><span><b>${E(t.symbol)} ${vente(t) ? 'Short' : 'Long'}</b> <em>${E(t.accountName || '')}</em><small class="${note ? '' : 'fp-v'}">${note ? E(note) : 'À compléter'}</small></span><b class="jq-n ${t.pnl >= 0 ? 'jq-plus' : 'jq-moins'}">${argent(Number(t.pnl) || 0)}</b><i class="fas fa-chevron-right" aria-hidden="true"></i></button></li>`; }).join('');
    return `<ul>${l}</ul>${max && trades.length > max ? `<button type="button" class="jq-lire fp-plus" data-positions-toutes>${trades.length - max > 1 ? `Voir les ${trades.length - max} autres` : 'Voir la dernière'}</button>` : ''}`;
  }
  document.addEventListener('click', (ev) => {
    const p = ev.target.closest && ev.target.closest('[data-position]'); if (p) { ouvrir(p.dataset.position); return; }
    const v = ev.target.closest && ev.target.closest('[data-positions-toutes]'); if (v) { v.previousElementSibling.querySelectorAll('li[hidden]').forEach((x) => { x.hidden = false; }); v.remove(); }
  });
  window.FichePosition = { ouvrir, lignes };
})();
