/* LECTURE DU RAPPORT « FILLS » DE TRADOVATE, dans la page ouverte par le membre.
   ⛔ LECTURE SEULE. Ce fichier ne clique que dans la fenêtre des rapports du compte (.report-modal) et sur
   la roue qui l ouvre. Il ne touche jamais un bouton d ordre, ne lit aucun mot de passe, aucun jeton.
   ⛔ Le compte sélectionné dans Tradovate est celui où partent les ordres : il est remis et VÉRIFIÉ à la fin. */
var T360Lecture = (() => {
  'use strict';
  const PERIODES = ['Today', 'Yesterday', 'This week', 'Last week', 'This month', 'Last month'];
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  const modale = () => document.querySelector('.report-modal');
  async function jusqua(test, max, quoi) {
    const fin = Date.now() + max;
    for (;;) { const v = test(); if (v) return v; if (Date.now() > fin) throw new Error(quoi); await attendre(120); }
  }
  /** Connecté = le sélecteur de compte est là. */
  const comptes = () => [...document.querySelectorAll('.account-selector [data-testid^="account-item-"]')]
    .map((li) => ({ nom: li.dataset.testid.slice('account-item-'.length), choisi: li.classList.contains('selected') }));
  const compteActif = () => (comptes().find((c) => c.choisi) || {}).nom || null;
  const selCompte = () => modale() && modale().querySelector('.account-status select');
  // Un seul compte : Tradovate n affiche pas de liste, juste « Démo •DEMO123 ». Le compte est alors le dernier nom écrit.
  const nomSeul = () => { const m = modale(); const e = m && !selCompte() && [...m.querySelectorAll('.account-status small span')].pop(); return e ? e.textContent.trim() : ''; };
  const compteRapporte = () => (selCompte() ? selCompte().value : nomSeul());
  async function prendreCompte(nom) {
    if (compteRapporte() === nom) return;
    if (!selCompte()) throw new Error('le rapport affiche un autre compte');
    choisir(selCompte(), nom); await attendre(700);
  }
  const selPeriode = () => modale() && [...modale().querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'This month'));
  const boutonAller = () => modale() && [...modale().querySelectorAll('.btn-group > button.btn-lg')][0];
  function choisir(sel, valeur) {
    if (![...sel.options].some((o) => o.value === valeur)) throw new Error('choix introuvable : ' + valeur);
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, valeur);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const tables = () => [...modale().querySelectorAll('table')].filter((t) => t.rows.length && /^fill\s*id$/i.test(t.rows[0].cells[0].textContent.trim()));
  const COLONNES = ['fill id', 'order id', 'b/s', 'quantity', 'price', 'contract', 'timestamp', 'account'];
  function lireTables() {
    const lignes = [];
    for (const t of tables()) {
      const tete = [...t.rows[0].cells].map((c) => c.textContent.trim().toLowerCase());
      if (COLONNES.some((c, i) => tete[i] !== c)) throw new Error('le rapport Tradovate a changé de forme');
      for (const r of [...t.rows].slice(1)) {
        const c = [...r.cells].map((x) => x.textContent.trim());
        lignes.push({ id: c[0], ordre: c[1], sens: c[2], quantite: c[3], prix: c[4], contrat: c[5], heure: enIso(c[6]), compte: c[7] });
      }
    }
    // Tradovate écrit le total sous le rapport : sans lui, ou s il ne tombe pas juste, on n envoie rien.
    const total = /total:?\s*([\d,]+)\s*fills?/i.exec(modale().textContent);
    if (!total || Number(total[1].replace(/,/g, '')) !== lignes.length) throw new Error('le rapport Tradovate est incomplet, recommence');
    return lignes;
  }
  /** Le rapport « Cash History » : les VRAIS frais prélevés et les gains bruts, mouvement par mouvement. */
  const COL_CASH = ['transaction id', 'contract', 'timestamp', 'delta', 'amount', 'currency', 'cash change type'];
  function lireMouvements() {
    const l = [];
    for (const t of [...modale().querySelectorAll('table')].filter((x) => x.rows.length && /^transaction\s*id$/i.test(x.rows[0].cells[0].textContent.trim()))) {
      const tete = [...t.rows[0].cells].map((c) => c.textContent.trim().toLowerCase());
      if (COL_CASH.some((c, i) => tete[i] !== c)) throw new Error('le rapport des frais Tradovate a changé de forme');
      for (const r of [...t.rows].slice(1)) { const c = [...r.cells].map((x) => x.textContent.trim()); l.push({ id: c[0], contrat: c[1], heure: enIso(c[2]), montant: c[3], devise: c[5], type: c[6] }); }
    }
    const total = /total:?\s*([\d,]+)\s*transactions?/i.exec(modale().textContent);
    if (!total || Number(total[1].replace(/,/g, '')) !== l.length) throw new Error('le rapport des frais Tradovate est incomplet, recommence');
    return l;
  }
  async function onglet(nom) {
    const a = await jusqua(() => [...modale().querySelectorAll('ul.nav-tabs li a')].find((x) => x.textContent.trim().toLowerCase() === nom), 5000, 'onglet ' + nom + ' introuvable');
    a.click(); await attendre(500);
  }
  /** « 12/22/2026 12:35:01 » est à l heure de l ordinateur du membre : on en fait une heure universelle. */
  function enIso(t) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(t);
    if (!m) throw new Error('date illisible : ' + t);
    return new Date(+m[3], +m[1] - 1, +m[2], +m[4], +m[5], +m[6]).toISOString();
  }
  /** Lance le rapport et attend que la fenêtre ait bougé puis se soit calmée. */
  async function lancer() {
    let dernier = 0;
    const o = new MutationObserver(() => { dernier = Date.now(); });
    o.observe(modale(), { childList: true, subtree: true, characterData: true });
    try {
      boutonAller().click();
      await jusqua(() => dernier && Date.now() - dernier > 1500, 25000, 'Tradovate ne répond pas');
    } finally { o.disconnect(); }
  }
  async function ouvrir() {
    if (!modale()) {
      const roue = document.querySelector('.account-selector [data-testid^="account-item-"].selected .icon-config');
      if (!roue) throw new Error('roue du compte introuvable');
      roue.closest('.btn').click();
    }
    await jusqua(() => modale() && compteRapporte() && selPeriode(), 10000, 'la fenêtre des rapports ne s’ouvre pas');
  }
  async function fermer() {
    const m = modale(); if (!m) return;
    const x = m.querySelector('button.close'); if (x) x.click();
    await jusqua(() => !modale(), 5000, 'ferme la fenêtre des rapports à la main');
  }
  async function lire(periode, noms, dire) {
    if (!PERIODES.includes(periode)) throw new Error('période inconnue');
    const depart = compteActif();
    if (!depart) throw new Error('Tradovate n est pas connecté');
    const tout = [];
    await ouvrir();
    const compteRapport = compteRapporte();
    try {
      for (const nom of noms) {
        if (dire) dire(nom);
        await prendreCompte(nom);
        await onglet('fills');
        choisir(selPeriode(), periode); await attendre(400);
        await lancer();
        const l = lireTables();
        // Jamais les lignes d un autre compte : si le rapport n a pas suivi le choix, on s arrête.
        if (l.some((x) => x.compte !== nom)) throw new Error('le rapport affiche un autre compte');
        let mouvements = [];
        if (l.length) {
          await onglet('cash history');
          if (compteRapporte() !== nom) throw new Error('le rapport affiche un autre compte');
          choisir(selPeriode(), periode); await attendre(400);
          await lancer();
          mouvements = lireMouvements();
        }
        tout.push({ compte: nom, lignes: l, mouvements });
      }
    } finally {
      if (modale() && selCompte()) await prendreCompte(compteRapport);
      await fermer().catch(() => {});
    }
    const apres = compteActif();
    if (apres !== depart) { const e = new Error('Le compte affiché dans Tradovate est passé de ' + depart + ' à ' + apres + '. Remets le bon compte avant de trader.'); e.compteChange = true; throw e; }
    return tout;
  }
  return {
    PERIODES, comptes, compteActif, lire, enIso, cle: 'tradovate', nom: 'Tradovate',
    choix: [['Today', 'Aujourd’hui'], ['Yesterday', 'Hier'], ['This week', 'Cette semaine'], ['Last week', 'La semaine dernière'], ['This month', 'Ce mois-ci'], ['Last month', 'Le mois dernier']],
    attente: 'La fenêtre des rapports s’ouvre et se referme toute seule.', autre: true,
  };
})();
