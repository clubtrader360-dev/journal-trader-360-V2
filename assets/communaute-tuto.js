/* LE TOUR DU NOUVEL ESPACE (lot 6, 03/12/2026, Nadir).
 *
 * À la première arrivée sur l Accueil, une vidéo de 3 minutes présente l espace (Accueil,
 * Communauté, Live, journal). Décision de Nadir (03/12) : elle est OBLIGATOIRE la première fois.
 * 17/12/2026 (Manu) : vidéo de Manu « la visite » (9 min), bouton « Continuer » actif tout de suite,
 * case « À regarder plus tard » qui rappelle que la vidéo est dans le profil, et « Revoir la vidéo de
 * présentation de ta plateforme » toujours présent dans le menu du profil.
 * 17/12 22h20 (Manu) : un seul bouton « À regarder plus tard · Continuer vers mon espace » (première connexion et profil),
 * puis une fenêtre qui montre en image où retrouver la vidéo (menu de la photo de profil), puis la bulle sur la photo.
 * Avant : ni « Plus tard », ni fermeture par le fond ou Échap, bouton actif à 90 %. C est alors enregistré dans profils.tuto_vu_le
 * et elle ne revient plus jamais. On la revoit librement (fermable) depuis le panneau du profil.
 * Les coachs ne sont jamais bloqués. Filet : si le lecteur Vimeo ne répond pas, le bouton s active
 * après la durée de la vidéo, pour qu aucun membre ne reste enfermé.
 *
 * ⚠️ La vidéo attend la validation de Manu. Tant que TUTO.actif est faux, rien ne s ouvre tout
 * seul : seul ?tuto=1 dans l adresse l affiche, pour la relire sur la preview.
 * Inspirations : l accueil vidéo de Loom et la visite guidée de Linear (une seule fois, fermable,
 * à retrouver dans les réglages).
 */
(function () {
  'use strict';
  const TUTO = {
    actif: true, // validée par Nadir le 04/12/2026
    // 17/12/2026 (Manu) : la visite complète de Manu remplace le tuto de Nadir.
    // 01/01/2027 (Manu) : visite refaite (v4). Seuls le numéro, la clé et la durée changent.
    vimeo: '1259130401', hash: '39e5ad7388', // « Ton espace Trader 360 · la visite (v4) » (Vimeo, 9 min 39)
    // 17/12/2026 (Manu) : nouvelle vidéo, donc imposée de nouveau à tout le monde à la prochaine connexion.
    // Une vue enregistrée avant cette date (l ancienne vidéo de Nadir) ne compte plus.
    // 01/01/2027 (Manu) : « ne les oblige pas à tout revoir ». Cette date ne bouge PAS avec la v4.
    depuis: '2026-12-17T20:45:00Z',
  };
  const sb = () => window.supabaseClient || null;
  const DUREE_S = 579; // durée de la vidéo : sert au filet si le lecteur ne répond pas
  const T = { moi: null, vu: null, ouvert: false, lecteur: null, marque: false, obligatoire: false, filet: null };
  const estCoach = () => !!(window.currentUser && window.currentUser.role === 'coach');

  async function lireVu(moi) {
    try {
      const { data, error } = await sb().from('profils').select('tuto_vu_le').eq('user_id', moi).maybeSingle();
      if (error) return true; // en cas de doute, on ne force rien sur le membre
      return !!(data && data.tuto_vu_le && new Date(data.tuto_vu_le) >= new Date(TUTO.depuis));
    } catch (e) { return true; }
  }
  async function marquerVu() {
    if (T.marque || !T.moi) return;
    T.marque = true; T.vu = true;
    try {
      const { error } = await sb().from('profils').upsert({ user_id: T.moi, tuto_vu_le: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) { T.marque = false; console.warn('[TUTO] non enregistré', error.message); }
    } catch (e) { T.marque = false; }
  }

  function boite() {
    let el = document.getElementById('t360Tuto');
    if (el) return el;
    el = document.createElement('div'); el.id = 't360Tuto'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 't360TutoTitre');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tuto-vu]');
      if (b) {
        if (b.disabled) return;
        marquerVu(); fermer();
        setTimeout(montrerOu, 250); // 17/12 22h20 (Manu) : un seul bouton, puis une fenêtre qui montre où retrouver la vidéo
        return;
      }
      if (e.target.closest('[data-tuto-plustard]')) return; // la case se coche normalement
      if (T.obligatoire) return; // la première fois : on ne sort que par « Continuer »
      if (e.target.closest('[data-tuto-fermer]') || e.target.classList.contains('tu-voile')) fermer();
    });
    return el;
  }
  /** Le bouton de sortie se libère : vidéo regardée, ou filet. */
  function liberer() {
    const b = document.querySelector('#t360Tuto [data-tuto-vu]'); if (!b || !b.disabled) return;
    b.disabled = false; b.removeAttribute('aria-disabled');
    const n = document.querySelector('#t360Tuto [data-tuto-attente]'); if (n) n.textContent = 'Merci ! Tu pourras la revoir à tout moment depuis ton profil.';
  }
  function ouvrir(obligatoire) {
    T.obligatoire = !!obligatoire && (!estCoach() || T.essai); // ?tuto=1 : même un coach voit la version imposée
    const el = boite();
    const p = new URLSearchParams({ h: TUTO.hash, dnt: '1', title: '0', byline: '0', portrait: '0', transparent: '0', autoplay: '1' });
    el.innerHTML = `<div class="tu-voile"></div><div class="tu-carte">
      ${T.obligatoire ? '' : '<button type="button" class="tu-x" data-tuto-fermer aria-label="Fermer la vidéo">✕</button>'}
      <p class="tu-sur">${T.obligatoire ? 'Bienvenue' : 'Le tour de l’espace'}</p>
      <h2 id="t360TutoTitre">La visite de ta plateforme</h2>
      <p class="tu-sous">Neuf minutes pour voir où tout se trouve : l’Accueil, la Formation, ton journal, la Communauté et le Live.</p>
      <div class="tu-video"><iframe src="https://player.vimeo.com/video/${TUTO.vimeo}?${p}" title="Le tour du nouvel espace Trader 360" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe></div>
      <div class="tu-actions">
        <button type="button" class="tu-b tu-b--or tu-b--plein" data-tuto-vu>À regarder plus tard · Continuer vers mon espace</button>
      </div>
      <p class="tu-note" data-tuto-attente>Tu peux la revoir à tout moment depuis ton profil.</p>
    </div>`;
    el.hidden = false; T.ouvert = true;
    document.documentElement.classList.add('tu-ouvert');
    // Regardée jusqu au bout (ou presque) : c est vu, sans avoir à cliquer.
    try {
      if (window.Vimeo && window.Vimeo.Player) {
        T.lecteur = new window.Vimeo.Player(el.querySelector('iframe'));
        T.lecteur.on('ended', () => { marquerVu(); });
      }
    } catch (e) { /* le filet ci-dessous prend le relais */ }
    // 17/12 (Manu) : plus besoin de regarder la vidéo pour passer au site, le bouton est actif tout de suite.
    setTimeout(() => { const b = el.querySelector('[data-tuto-vu]'); if (b) b.focus({ preventScroll: true }); }, 50);
  }
  /** Après « À regarder plus tard · Continuer » : une fenêtre avec l image du menu de la photo de profil. */
  function montrerOu() {
    document.querySelectorAll('#t360TutoOu').forEach((x) => x.remove());
    const o = document.createElement('div'); o.id = 't360TutoOu';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 't360TutoOuTitre');
    o.innerHTML = `<div class="tu-voile" data-ou-fermer></div><div class="tu-carte tu-carte--ou">
      <p class="tu-sur">C’est noté</p>
      <h2 id="t360TutoOuTitre">Ta vidéo t’attend dans ton profil</h2>
      <p class="tu-sous">Clique sur ta photo de profil, puis sur « Revoir la vidéo de présentation de ta plateforme ».</p>
      <img class="tu-ou-img" src="/assets/mail/visite-profil.png?v=1" alt="Le menu de ta photo de profil, avec « Revoir la vidéo de présentation de ta plateforme » entouré en doré">
      <div class="tu-actions"><button type="button" class="tu-b tu-b--or tu-b--plein" data-ou-fermer>J’ai compris</button></div>
    </div>`;
    document.body.appendChild(o);
    document.documentElement.classList.add('tu-ouvert');
    const fin = () => { o.remove(); document.documentElement.classList.remove('tu-ouvert'); setTimeout(montrerRepere, 200); };
    o.addEventListener('click', (e) => { if (e.target.closest('[data-ou-fermer]')) fin(); });
    setTimeout(() => { const b = o.querySelector('button'); if (b) b.focus({ preventScroll: true }); }, 50);
  }
  /** Après la fenêtre : une bulle dorée montre la photo de profil, là où la vidéo l attend. */
  function montrerRepere() {
    const av = [...document.querySelectorAll('[data-profil-ouvrir]')].find((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && b.height > 0; });
    if (!av) return;
    document.querySelectorAll('.tu-repere').forEach((x) => x.remove());
    const r = av.getBoundingClientRect();
    const bulle = document.createElement('div');
    bulle.className = 'tu-repere'; bulle.setAttribute('role', 'status');
    bulle.innerHTML = '<b>Ta vidéo t’attend ici</b>Clique sur ta photo, puis sur « Revoir la vidéo de présentation ».';
    document.body.appendChild(bulle);
    const l = Math.max(12, Math.min(window.innerWidth - bulle.offsetWidth - 12, r.right - bulle.offsetWidth + 14));
    const dessous = r.bottom + 14 + bulle.offsetHeight < window.innerHeight - 8; // photo en bas de l écran (appli) : bulle au-dessus
    bulle.classList.toggle('tu-repere--haut', !dessous);
    bulle.style.left = l + 'px'; bulle.style.top = (dessous ? r.bottom + 14 : r.top - 14 - bulle.offsetHeight) + 'px';
    bulle.style.setProperty('--fl', Math.max(16, Math.min(bulle.offsetWidth - 16, r.left + r.width / 2 - l)) + 'px');
    av.classList.add('tu-av-repere');
    let fini = false;
    const finir = () => { if (fini) return; fini = true; bulle.remove(); av.classList.remove('tu-av-repere'); document.removeEventListener('click', finir, true); };
    setTimeout(() => document.addEventListener('click', finir, true), 300);
    setTimeout(finir, 15000);
  }
  function fermer() {
    const el = document.getElementById('t360Tuto'); if (!el) return;
    try { if (T.lecteur) T.lecteur.unload().catch(() => {}); } catch (e) { /* rien */ }
    clearTimeout(T.filet);
    T.lecteur = null; el.hidden = true; el.innerHTML = ''; T.ouvert = false; T.obligatoire = false;
    document.documentElement.classList.remove('tu-ouvert');
  }

  /** Appelé à l arrivée sur l Accueil : la vidéo une fois, obligatoire, si elle n a pas encore été vue.
   *  Relier son Discord se fait depuis le profil (Nadir, 04/12 : la vidéo dit d y aller). */
  async function peutEtre(moi) {
    if (!moi || T.ouvert) return;
    let force = false;
    try { force = new URLSearchParams(location.search).get('tuto') === '1'; } catch (e) { /* rien */ }
    if (T.moi !== moi) { T.moi = moi; T.vu = null; T.marque = false; }
    if (!TUTO.actif && !force) return;
    if (T.vu === null) T.vu = await lireVu(moi);
    if (T.vu && !force) return; // déjà vue : plus jamais imposée
    T.essai = force;
    ouvrir(true);
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tuto-ouvrir]'); if (!b) return;
    e.preventDefault();
    if (window.T360Profil && window.T360Profil.fermer) window.T360Profil.fermer();
    if (!T.moi && window.supabaseClient) {
      window.supabaseClient.auth.getSession().then(({ data }) => { T.moi = data && data.session && data.session.user && data.session.user.id; ouvrir(false); }).catch(() => ouvrir(false));
    } else ouvrir(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && T.ouvert && !T.obligatoire) fermer(); }, true);

  window.T360Tuto = { peutEtre, ouvrir, fermer, actif: () => TUTO.actif };
})();
