/**
 * LA RUBRIQUE « BONUS » DE L ESPACE FORMATION (Emmanuel, 31/12/2026, 11h39 et 11h41).
 * Deux portes, Bourse 360 et Swing 360. Rien n est changé dans ces deux applis : on y mène, c est tout.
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
 *   · toute autre panne de lecture : la rubrique ne se montre pas, plutôt que de se tromper.
 * Comme partout dans cet espace, une porte fermée ne se montre pas : ni rubrique, ni entrée de menu.
 * ⚠️ Ceci cache la porte. La serrure est dans chaque appli.
 */
(function () {
  const SWING_OUVERT = false;
  const APPLIS = [
    { cle: 'bourse', nom: 'Bourse 360', url: 'https://t360-bourse.vercel.app', logo: '/assets/marque/bonus-bourse-360.png',
      phrase: 'Un portefeuille d’exemple et sa méthode, expliqués pas à pas, pour comprendre l’investissement sur le long terme.' },
    { cle: 'swing', nom: 'Swing 360', url: 'https://t360-swing.vercel.app', logo: '/assets/marque/bonus-swing-360.png',
      phrase: 'Un compte d’exemple sur le DAX, avec sa méthode et ses zones, pour comprendre une position gardée plusieurs jours.' },
  ];
  const ABSENTE = ['42703', 'PGRST204'];
  let _ouvert = false;

  const apercuSwing = () => /\.vercel\.app$/.test(location.hostname) && new URLSearchParams(location.search).get('swing') === '1';
  const visibles = () => APPLIS.filter((a) => a.cle !== 'swing' || SWING_OUVERT || apercuSwing());

  async function charger(cli, uid) {
    _ouvert = false;
    try {
      const { data, error } = await cli.from('acces_membre').select('fin_abonnement_le').eq('user_id', uid).maybeSingle();
      if (error && !ABSENTE.includes(error.code)) { console.warn('[BONUS] droits illisibles :', error.message); return; }
      const d = (window.Acces && window.Acces.droits && window.Acces.droits()) || {};
      _ouvert = !(data && data.fin_abonnement_le) && !(d.connu && d.journal === false && d.communaute === false);
    } catch (e) { console.warn('[BONUS] droits illisibles :', e); }
  }

  /** L entrée du menu suit la rubrique. */
  function majMenu() { document.querySelectorAll('#formationApp [data-bonus-menu]').forEach((b) => { b.hidden = !_ouvert; }); }

  function section(fleche) {
    majMenu();
    if (!_ouvert) return '';
    const L = visibles();
    return `<section id="bonus">
      <div class="sec-head">
        <div><div class="eyebrow">Bonus</div><h2>En plus de<br>ta formation.</h2><p class="bonus-sous">Outils pédagogiques</p></div>
        <p>Tu te connectes avec le même e-mail et le même mot de passe qu’ici.</p>
      </div>
      <div class="bonus-grille">
        ${L.map((a) => `<article class="bonus-carte" data-bonus="${a.cle}">
          <img class="bonus-logo" src="${a.logo}" alt="" width="72" height="72" loading="lazy" decoding="async">
          <div class="bonus-txt"><h3>${a.nom}</h3><p>${a.phrase}</p></div>
          <a class="btn btn-gold bonus-btn" href="${a.url}" target="_blank" rel="noopener">Ouvrir ${a.nom} ${fleche || ''}</a>
        </article>`).join('')}
      </div>
      <p class="bonus-mention">Rien n’y est un conseil en investissement.</p>
    </section>`;
  }

  window.FormationBonus = { charger, section, ouvert: () => _ouvert };
})();
