/* LE TOUR DU NOUVEL ESPACE (lot 6, 03/12/2026, Nadir).
 *
 * À la première arrivée sur l Accueil, une vidéo de 3 minutes présente l espace (Accueil,
 * Communauté, Live, journal). Décision de Nadir (03/12) : elle est OBLIGATOIRE la première fois.
 * Ni « Plus tard », ni fermeture par le fond ou Échap : le bouton « Continuer vers mon espace »
 * ne s active qu une fois la vidéo regardée (90 %). C est alors enregistré dans profils.tuto_vu_le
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
    actif: false, // ⛔ passer à true quand Manu a validé la vidéo
    vimeo: '1252532808', hash: 'dc938b5034', // « Tuto_T360_Nouvel_espace_membre » (Vimeo, 2 min 58)
  };
  const sb = () => window.supabaseClient || null;
  const DUREE_S = 178; // durée de la vidéo : sert au filet si le lecteur ne répond pas
  const T = { moi: null, vu: null, ouvert: false, lecteur: null, marque: false, obligatoire: false, filet: null };
  const estCoach = () => !!(window.currentUser && window.currentUser.role === 'coach');

  async function lireVu(moi) {
    try {
      const { data, error } = await sb().from('profils').select('tuto_vu_le').eq('user_id', moi).maybeSingle();
      if (error) return true; // en cas de doute, on ne force rien sur le membre
      return !!(data && data.tuto_vu_le);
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
      if (b) { if (b.disabled) return; marquerVu(); fermer(); return; }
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
      <h2 id="t360TutoTitre">Le tour de ton nouvel espace</h2>
      <p class="tu-sous">Trois minutes pour voir où tout se trouve : l’Accueil, la Communauté, le Live et ton journal.${T.obligatoire ? ' Regarde-la jusqu’au bout pour accéder à ton espace.' : ''}</p>
      <div class="tu-video"><iframe src="https://player.vimeo.com/video/${TUTO.vimeo}?${p}" title="Le tour du nouvel espace Trader 360" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe></div>
      <div class="tu-actions">
        ${T.obligatoire ? '' : '<button type="button" class="tu-b tu-b--l" data-tuto-fermer>Fermer</button>'}
        <button type="button" class="tu-b tu-b--or" data-tuto-vu ${T.obligatoire ? 'disabled aria-disabled="true"' : ''}>${T.obligatoire ? 'Continuer vers mon espace' : 'C’est vu'}</button>
      </div>
      <p class="tu-note" data-tuto-attente>${T.obligatoire ? 'Le bouton s’active à la fin de la vidéo.' : 'Tu peux la revoir à tout moment depuis ton profil.'}</p>
    </div>`;
    el.hidden = false; T.ouvert = true;
    document.documentElement.classList.add('tu-ouvert');
    // Regardée jusqu au bout (ou presque) : c est vu, sans avoir à cliquer.
    try {
      if (window.Vimeo && window.Vimeo.Player) {
        T.lecteur = new window.Vimeo.Player(el.querySelector('iframe'));
        T.lecteur.on('timeupdate', (d) => { if (d && d.percent >= 0.9) { marquerVu(); liberer(); } });
        T.lecteur.on('ended', () => { marquerVu(); liberer(); });
      }
    } catch (e) { /* le filet ci-dessous prend le relais */ }
    // Filet : lecteur absent ou muet, le membre n est jamais enfermé (durée de la vidéo + 20 s).
    clearTimeout(T.filet);
    if (T.obligatoire) T.filet = setTimeout(liberer, ((window.Vimeo && window.Vimeo.Player) ? DUREE_S + 20 : 15) * 1000);
    setTimeout(() => { const b = el.querySelector(T.obligatoire ? '.tu-video iframe' : '[data-tuto-vu]'); if (b) b.focus({ preventScroll: true }); }, 50);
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
