/* LECTURE DE LA PAGE « PERFORMANCE » DE TOPSTEPX (topstepx.com/stats), dans la page ouverte par le membre.
   ⛔ LECTURE SEULE. Ce fichier ne clique que sur trois choses : la liste des comptes, un compte dans cette liste,
   un bouton de période. Il ne touche jamais un bouton d ordre, ne lit aucun mot de passe, aucun jeton.
   ⛔ Il ne travaille que sur la page Performance, jamais sur la page de trading : le compte choisi ici ne change pas
   celui de l onglet de trading (vérifié le 22/12/2026). Il est quand même remis et VÉRIFIÉ à la fin. */
var T360Lecture = (() => {
  'use strict';
  const PERIODES = { Today: 'today', 'Last week': 'last week', 'Last month': 'last month', ecran: null };
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  async function jusqua(test, max, quoi) {
    const fin = Date.now() + max;
    for (;;) { const v = test(); if (v) return v; if (Date.now() > fin) throw new Error(quoi); await attendre(120); }
  }
  const surPage = () => /^\/stats\/?$/.test(location.pathname);
  const ici = () => { if (!surPage()) throw new Error('la page Performance n’est plus affichée, clique sur l’icône Trader 360 en haut de Chrome'); };
  const selecteur = () => document.querySelector('[data-testid="account-selector-input-select-account"]');
  const DEBUT = 'account-dropdown-row-click-button-account-';
  const options = () => [...document.querySelectorAll('[role="option"][data-testid^="' + DEBUT + '"]')];
  /** Connecté = le sélecteur de compte est là. */
  const compteActif = () => (selecteur() && selecteur().getAttribute('aria-label')) || null;
  const numero = (o) => (/—\s*([A-Za-z0-9_.-]{3,60})\s*—/.exec(o.getAttribute('aria-label') || '') || [])[1];
  async function deplier() {
    ici();
    if (!options().length) selecteur().click();
    await jusqua(() => options().length, 8000, 'la liste des comptes TopstepX ne s’ouvre pas');
    await attendre(250);
    return options();
  }
  async function replier() {
    const o = options()[0]; if (!o) return;
    o.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    await jusqua(() => !options().length, 4000, 'ferme la liste des comptes à la main');
  }
  /** La liste complète des comptes : le vrai numéro, et le nom que le membre voit. */
  async function comptes() {
    const l = (await deplier()).map((o) => ({ id: o.dataset.testid.slice(DEBUT.length), nom: numero(o), libelle: (o.getAttribute('aria-label') || '').split('—')[0].trim(), choisi: o.getAttribute('aria-selected') === 'true' }));
    await replier();
    if (l.some((c) => !c.nom)) throw new Error('la liste des comptes TopstepX a changé de forme');
    return l;
  }
  // La page redemande ses trades à chaque changement : on suit la fin de cette demande (son nom et son heure, jamais son contenu).
  const finie = (depuis) => performance.getEntriesByType('resource').some((e) => e.startTime >= depuis && e.responseEnd > 0 && /\/Trade\/range/i.test(e.name));
  async function calme(depuis) {
    const debut = Date.now();
    while (!finie(depuis) && Date.now() - debut < 6000) await attendre(150); // déjà en mémoire dans la page : pas de nouvelle demande
    await attendre(900);
  }
  async function aller(c) {
    if (titre(c.nom)) return;
    const o = (await deplier()).find((x) => x.dataset.testid === DEBUT + c.id);
    if (!o) throw new Error('compte TopstepX introuvable');
    const t = performance.now(); o.click();
    await jusqua(() => titre(c.nom), 15000, 'TopstepX ne répond pas');
    await jusqua(() => !options().length, 4000, 'ferme la liste des comptes à la main');
    await calme(t);
  }
  const titre = (nom) => [...document.querySelectorAll('p,h1,h2,h3,h4,h5,h6')].some((x) => x.textContent.trim() === nom);
  async function regler(periode) {
    const mot = PERIODES[periode]; if (!mot) return;
    const b = await jusqua(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim().toLowerCase() === mot && !x.closest('.rs-calendar')), 8000, 'le choix de la période TopstepX est introuvable');
    if (/selected/i.test(b.className)) return;
    const t = performance.now(); b.click();
    await jusqua(() => /selected/i.test(b.className), 5000, 'la période TopstepX ne change pas');
    await calme(t);
  }
  const tableau = () => new Promise((ok, non) => {
    const f = (e) => { clearTimeout(t); ok(JSON.parse(e.detail)); };
    const t = setTimeout(() => { document.removeEventListener('t360-topstepx-lignes', f); non(new Error('recharge la page TopstepX puis recommence')); }, 1500);
    document.addEventListener('t360-topstepx-lignes', f, { once: true });
    document.dispatchEvent(new CustomEvent('t360-topstepx-lire'));
  });
  /** Le tableau affiché, relu jusqu à être stable, du bon compte et complet. */
  async function lireTrades(c) {
    let avant = '';
    for (let i = 0; i < 20; i += 1) {
      ici();
      const l = await tableau(); const cle = JSON.stringify(l);
      if (l && cle === avant) {
        if (l.some((x) => x.compte !== c.id)) throw new Error('le tableau affiche un autre compte');
        const total = /(\d[\d\s.,]*)$/.exec((document.querySelector('.MuiTablePagination-displayedRows') || {}).textContent || '');
        if (total ? Number(total[1].replace(/\D/g, '')) !== l.length : l.length) throw new Error('le tableau TopstepX est incomplet, recommence');
        return l.filter((x) => !x.annule && x.sortie).map(({ annule, compte, ...x }) => x);
      }
      avant = cle; await attendre(700);
    }
    throw new Error('le tableau des trades TopstepX ne se stabilise pas');
  }
  async function lire(periode, noms, dire) {
    if (!(periode in PERIODES)) throw new Error('période inconnue');
    ici();
    const depart = compteActif(); if (!depart) throw new Error('TopstepX n’est pas connecté');
    const tous = await comptes(); const origine = tous.find((c) => c.choisi); const tout = [];
    try {
      for (const nom of noms) {
        const c = tous.find((x) => x.nom === nom); if (!c) throw new Error('compte TopstepX introuvable');
        if (dire) dire(c.libelle);
        await aller(c); await regler(periode);
        tout.push({ compte: nom, plateforme: 'topstepx', trades: await lireTrades(c) });
      }
    } finally { if (origine && compteActif() !== depart && surPage()) await aller(origine).catch(() => {}); }
    if (compteActif() !== depart) { const e = new Error('Le compte affiché dans cet onglet TopstepX a changé. Vérifie ton compte avant de trader.'); e.compteChange = true; throw e; }
    return tout;
  }
  return {
    cle: 'topstepx', nom: 'TopstepX', comptes, compteActif, lire, surPage, page: '/stats',
    choix: [['Today', 'Aujourd’hui'], ['Last week', 'Les 7 derniers jours'], ['Last month', 'Le dernier mois'], ['ecran', 'La période affichée à l’écran']],
    attente: 'La page Performance change de compte toute seule, puis revient sur le tien.',
  };
})();
