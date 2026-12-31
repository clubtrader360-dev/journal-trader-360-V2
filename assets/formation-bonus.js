/**
 * « FORMATION ET BONUS » (Emmanuel, 31/12/2026, 19h19) : une seule entrée dans le menu, entre Journal et
 * Communauté. Elle ouvre une fenêtre avec les espaces du membre : Formation, Bourse, Swing.
 * Remplace la rubrique « Bonus » du bas de l espace formation (11h39), retirée le même jour.
 *
 * ── OÙ S OUVRENT BOURSE ET SWING ──────────────────────────────────────────────
 * Dans l espace membre, même onglet, à /bourse/ et /swing/ (vercel.json renvoie vers les deux applis).
 * Même domaine, donc même session : pas de deuxième connexion. Un nouvel onglet perdrait la session du site.
 * Le lien « Espace membre » en haut des applis ramène ici.
 *
 * ── OUVRIR SWING 360 AUX MEMBRES ─────────────────────────────────────────────
 * SWING_OUVERT = true, et rien d autre. ⛔ Seulement sur le GO écrit d Emmanuel (carte NSIhK37K).
 * Tant que c est false, le bloc Swing entier est absent. Pour le regarder avant : `?swing=1`,
 * qui ne marche QUE sur la préversion.
 *
 * ── QUI LES VOIT ─────────────────────────────────────────────────────────────
 * ⛔ « Un membre dont l abonnement est terminé garde sa formation, mais les deux bonus sont fermés. »
 *   · `acces_membre.fin_abonnement_le` posée : fermé ;
 *   · journal ET communauté fermés (accès retirés à la main par un coach) : fermé ;
 *   · colonne absente, avant la migration du 23/12 : personne n est terminé, ouvert ;
 *   · toute autre panne de lecture : fermé, plutôt que de se tromper.
 * Fermé : le menu dit « Formation » et y mène directement, sans fenêtre.
 * ⚠️ Ceci cache la porte. La serrure est dans chaque appli.
 */
(function () {
  const SWING_OUVERT = false;
  const ESPACES = [
    { cle: 'formation', nom: 'Espace Formation', phrase: 'Tes modules, tes notes et tes badges.',
      image: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9.4 12 4.6l10 4.8-10 4.8z"/><path d="M6.4 11.8v4.6c3.2 2.4 8 2.4 11.2 0v-4.6M21 10v5.6"/></svg>' },
    { cle: 'bourse', nom: 'Espace Bourse', url: '/bourse/', image: '<img src="/assets/marque/bonus-bourse-360.png" alt="" width="64" height="64">',
      phrase: 'Bourse 360, un portefeuille d’exemple et sa méthode sur le long terme.' },
    { cle: 'swing', nom: 'Espace Swing', url: '/swing/', image: '<img src="/assets/marque/bonus-swing-360.png" alt="" width="64" height="64">',
      phrase: 'Swing 360, un compte d’exemple sur le DAX, avec sa méthode et ses zones.' },
  ];
  const ABSENTE = ['42703', 'PGRST204'];
  let _base = null, _lecture = null, fen = null, versFormation = null, rappel = null;

  const apercuSwing = () => {
    if (!/\.vercel\.app$/.test(location.hostname)) return false;
    try { if (new URLSearchParams(location.search).get('swing') === '1') sessionStorage.setItem('t360.swing', '1'); return sessionStorage.getItem('t360.swing') === '1'; } catch (e) { return false; }
  };
  apercuSwing(); // retenu dès l ouverture : le menu réécrit l adresse
  const visibles = () => ESPACES.filter((a) => a.cle !== 'swing' || SWING_OUVERT || apercuSwing());

  /** Lit une seule fois par page si les bonus sont ouverts à cette personne. */
  function preparer() {
    if (_lecture) return _lecture;
    const cli = window.supabaseClient, moi = window.currentUser;
    if (!cli || !moi || !moi.uuid) return Promise.resolve();
    _lecture = (async () => {
      try {
        const { data, error } = await cli.from('acces_membre').select('fin_abonnement_le').eq('user_id', moi.uuid).maybeSingle();
        if (error && !ABSENTE.includes(error.code)) { console.warn('[BONUS] droits illisibles :', error.message); _base = false; return; }
        _base = !(data && data.fin_abonnement_le);
      } catch (e) { console.warn('[BONUS] droits illisibles :', e); _base = false; }
    })();
    return _lecture;
  }
  function ouvert() {
    if (_base === false) return false;
    const d = (window.Acces && window.Acces.droits && window.Acces.droits()) || {};
    return !(d.connu && d.journal === false && d.communaute === false);
  }
  const libelle = () => (ouvert() ? 'Formation et bonus' : 'Formation');

  const STYLE = `
  .t360-esp{--e-fond:#0f0f13;--e-carte:rgba(255,255,255,.04);--e-ligne:rgba(232,184,75,.26);--e-encre:#f5f3ee;--e-doux:#b3afa6;--e-or:#e8b84b;border:0;padding:0;margin:auto;width:min(980px,calc(100vw - 32px));max-width:none;max-height:calc(100dvh - 32px);overflow:auto;border-radius:24px;background:var(--e-fond);color:var(--e-encre);box-shadow:0 0 0 1px var(--e-ligne),0 40px 90px -30px #000;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
  body:not(.dark-mode) .t360-esp{--e-fond:#fbf6ec;--e-carte:#fffdf8;--e-ligne:#e2d5b8;--e-encre:#1b1710;--e-doux:#5f5a50;--e-or:#a87a22;box-shadow:0 0 0 1px var(--e-ligne),0 40px 90px -40px rgba(60,45,15,.6)}
  .t360-esp::backdrop{background:rgba(5,5,8,.66);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px)}
  .t360-esp__in{padding:28px}
  .t360-esp__tete{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px}
  .t360-esp h2,.t360-esp h2:focus,.t360-esp h2:focus-visible{outline:0!important;box-shadow:none!important}.t360-esp h2{margin:0;font-size:26px;line-height:1.15;font-weight:800;letter-spacing:-.02em;color:var(--e-encre)}
  .t360-esp__x{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid var(--e-ligne);background:none;color:var(--e-doux);display:grid;place-items:center;cursor:pointer}
  .t360-esp__x svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
  .t360-esp__grille{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:14px}
  .t360-esp__carte{display:flex;flex-direction:column;align-items:flex-start;gap:16px;padding:22px;border-radius:18px;border:1px solid var(--e-ligne);background:var(--e-carte);color:var(--e-encre);text-align:left;text-decoration:none;font:inherit;cursor:pointer;transition:border-color .3s cubic-bezier(0.16,1,0.3,1),transform .3s cubic-bezier(0.16,1,0.3,1)}
  .t360-esp__carte:hover{border-color:var(--e-or);transform:translateY(-2px)}
  .t360-esp__carte:focus-visible,.t360-esp__x:focus-visible{outline:2px solid var(--e-or);outline-offset:3px}
  .t360-esp__img{flex:none;width:64px;height:64px;border-radius:16px;overflow:hidden;border:1px solid var(--e-ligne);background:#0b0b0e;display:grid;place-items:center}
  .t360-esp__img img{width:100%;height:100%;display:block}
  .t360-esp__img svg{width:36px;height:36px;fill:none;stroke:#e8b84b;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
  .t360-esp__carte b{display:block;font-size:19px;font-weight:800;letter-spacing:-.01em;margin-bottom:5px}
  .t360-esp__carte small{display:block;font-size:14.5px;line-height:1.45;color:var(--e-doux)}
  .t360-esp__note{margin:16px 0 0;font-size:13px;color:var(--e-doux)}
  @media (max-width:720px){.t360-esp{width:calc(100vw - 24px)}.t360-esp__in{padding:20px 16px}.t360-esp__tete{margin-bottom:14px}.t360-esp h2{font-size:21px}.t360-esp__grille{grid-template-columns:minmax(0,1fr);gap:10px}.t360-esp__carte{flex-direction:row;align-items:center;gap:14px;padding:14px}.t360-esp__img{width:56px;height:56px;border-radius:14px}.t360-esp__carte b{font-size:17px;margin-bottom:3px}.t360-esp__carte small{font-size:13.5px}}
  @media (prefers-reduced-motion:reduce){.t360-esp__carte{transition:none}.t360-esp__carte:hover{transform:none}}`;

  function montrer() {
    if (!fen) {
      const st = document.createElement('style'); st.textContent = STYLE; document.head.appendChild(st);
      fen = document.createElement('dialog'); fen.className = 't360-esp'; fen.setAttribute('aria-labelledby', 't360-esp-titre');
      document.body.appendChild(fen);
      fen.addEventListener('click', (e) => {
        if (e.target === fen || e.target.closest('[data-esp-fermer]')) return fen.close();
        if (e.target.closest('[data-esp="formation"]')) { fen.close(); if (versFormation) versFormation(); }
      });
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fen.open) { e.preventDefault(); e.stopImmediatePropagation(); fen.close(); } }, true);
      fen.addEventListener('close', () => { if (rappel && rappel.isConnected) rappel.focus({ preventScroll: true }); });
      window.addEventListener('pageshow', () => { if (fen.open) fen.close(); }); // retour depuis Bourse ou Swing
    }
    const L = visibles();
    const dedans = (a) => `<span class="t360-esp__img">${a.image}</span><span><b>${a.nom}</b><small>${a.phrase}</small></span>`;
    fen.innerHTML = `<div class="t360-esp__in"><div class="t360-esp__tete"><h2 id="t360-esp-titre" tabindex="-1">Où veux-tu aller ?</h2>
      <button type="button" class="t360-esp__x" data-esp-fermer aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="t360-esp__grille" style="--n:${L.length}">${L.map((a) => (a.url ? `<a class="t360-esp__carte" data-esp="${a.cle}" href="${a.url}">${dedans(a)}</a>` : `<button type="button" class="t360-esp__carte" data-esp="${a.cle}">${dedans(a)}</button>`)).join('')}</div>
      <p class="t360-esp__note">${L.length > 2 ? 'Bourse 360 et Swing 360 sont des outils pédagogiques, pas un conseil en investissement.' : 'Bourse 360 est un outil pédagogique, pas un conseil en investissement.'}</p></div>`;
    rappel = document.activeElement;
    fen.showModal();
    fen.querySelector('h2').focus({ preventScroll: true }); // pas de cadre autour de la croix à l ouverture
  }

  /** Clic sur l entrée du menu. `aller` ouvre l espace formation, sur le site ou dans l appli. */
  async function choisir(aller) {
    versFormation = aller;
    await preparer();
    if (fen && fen.open) return;
    if (ouvert() && window.HTMLDialogElement) montrer(); else aller();
  }

  window.FormationBonus = { preparer, choisir, libelle, ouvert };
})();
