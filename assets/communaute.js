/**
 * LA COMMUNAUTÉ TRADER 360, v1 (01/12/2026). Elle remplacera Discord.
 *
 * Dossier : maquettes/DOSSIER-APP-TRADER360.md et maquettes/app-communaute-ordinateur.html.
 *
 * ── CE QUI EST LÀ ───────────────────────────────────────────────────────────
 *   · Un espace plein écran, au-dessus du journal, de la formation ou de l espace coach :
 *     on l ouvre depuis la barre latérale (« Communauté ») ou l en-tête de la formation,
 *     on le referme et on retrouve exactement l écran d où l on venait.
 *   · L ACCUEIL : la vue d ensemble (annonces, questions sans réponse, derniers échanges,
 *     raccourcis, salons et leurs messages non lus).
 *   · Les SALONS du dossier, rangés par groupe, chacun avec son fil : messages, réponses
 *     en fil, réactions, épingles (coachs), modification et suppression.
 *   · Le TEMPS RÉEL : un message posté apparaît chez tout le monde sans recharger.
 *
 * ── LES DROITS SONT EN BASE, PAS ICI ────────────────────────────────────────
 *   RLS (migration communaute_v1) : seuls les membres actifs lisent ; les salons « coachs »
 *   n acceptent que des RÉPONSES des membres ; l auteur, son rôle et l épingle sont posés par
 *   la base (déclencheur), jamais par ce fichier. Ce fichier ne fait qu afficher ce que la base
 *   accepte, et masque les boutons qu elle refuserait.
 *
 * ⛔ Jamais `style.display` pour masquer : l attribut `hidden`, tenu par une règle `!important`
 *    dans communaute.css (CLAUDE.md, quatre fois rencontré).
 */
// 16/12 19h44 (Manu) : la vue élève est mémorisée dès l arrivée sur la page, avant la connexion
// (sinon le ?vue=eleve se perdait au moment de se connecter). Elle reste jusqu au bouton « revenir en vue coach ».
try {
  const vueQ = new URLSearchParams(location.search).get('vue');
  if (vueQ === 'eleve') localStorage.setItem('t360.vueEleve', '1');
  else if (vueQ === 'coach') localStorage.removeItem('t360.vueEleve');
} catch (e) { /* rien */ }
(function () {
  'use strict';

  const EMOJIS = ['👍', '🔥', '🙏', '💡', '🎉', '❤️'];
  const PAGE = 60;
  const STOCKAGE_PHOTOS = 'https://zgihbpgoorymomtsbxpz.supabase.co/storage/v1/object/public/communaute-fichiers/';
  /* Les salons en FORUM (réunion du 02/12) : la liste des publications à gauche, la publication
     ouverte à droite avec ses réponses, comme les salons forum de Discord. Ils chargent plus de
     publications (le calendrier des résultats remonte sur plusieurs mois). */
  const FORUMS = ['annonces', 'positions', 'questions', 'succes', 'faq']; // Résultats a sa propre vue (mois → séances)
  const FORUM_RECENT_EN_HAUT = ['faq']; // 25/12 (Manu) : partout ailleurs, l ordre de Discord (ancien en haut, récent en bas)
  const PAGE_FORUM = { resultats: 600, annonces: 200, positions: 200, questions: 200, succes: 300, faq: 300 };
  const SALONS_RISQUE = ['resultats', 'succes', 'podiums', 'positions'];

  const sb = () => window.supabaseClient || null;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** Texte d un message : échappé, liens cliquables, retours à la ligne.
      16/12 (Manu) : aussi **gras** et liens nommés [Libellé](https://adresse), sur le texte DÉJÀ échappé
      (aucune balise ni attribut ne peut venir du contenu ; seules les adresses http(s) deviennent des liens).
      Un lien nommé est mis de côté le temps de l autolien, pour que son adresse ne soit pas reliée deux fois. */
  const texte = (s) => {
    const nommes = [];
    return esc(s)
      .replace(/\[([^\]\n]{1,80})\]\((https?:\/\/[^\s()<]+)\)/g, (t, lib, url) => { nommes.push(`<a href="${url}" target="_blank" rel="noopener noreferrer">${lib}</a>`); return `\u0000${nommes.length - 1}\u0000`; })
      .replace(/(https?:\/\/[^\s<\u0000]+[^\s<.,;:!?)\]\u0000])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
      // Les mentions (« @Prénom N. », « @trader360 ») ressortent en or, jamais sur un fond (Manu, 22/12)
      .replace(/(^|[\s(>])@(trader360|[A-Za-zÀ-ÖØ-öø-ÿ'-]{2,30}(?:\s[A-ZÀ-Ö]\.)?)/g, (t, av, nom) => `${av}<span class="cm-mention">@${nom}</span>`)
      .replace(/\n/g, '<br>')
      .replace(/\u0000(\d+)\u0000/g, (t, i) => nommes[+i] || '');
  };
  const initiales = (nom) => String(nom || '?').replace(/\./g, '').split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const quand = (iso) => {
    const d = new Date(iso), maintenant = new Date();
    const memeJour = d.toDateString() === maintenant.toDateString();
    const hier = new Date(maintenant); hier.setDate(hier.getDate() - 1);
    const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (memeJour) return 'aujourd’hui à ' + h;
    if (d.toDateString() === hier.toDateString()) return 'hier à ' + h;
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' à ' + h;
  };

  /* ── L état ─────────────────────────────────────────────────────────────── */
  const S = {
    pret: false, moi: null, coach: false, prenom: '',
    salons: [], lectures: {}, nonLus: {},
    vue: 'accueil',            // 'accueil' ou l id d un salon
    messages: [], reponses: {}, reactions: {}, ouverts: new Set(),
    repondreA: null, canal: null, chargement: null,
    onglet: 'tous',            // l onglet ouvert dans le salon courant
    selection: null,           // forum : la publication ouverte
    photos: [],                // les photos jointes au message en cours d écriture (URL publiques)
    nouvelle: false,           // forum : le formulaire de nouvelle publication est ouvert
    enLigne: [],               // présence temps réel (prénoms), pour le panneau Questions / FAQ
    faq: [],                   // les dernières réponses de la FAQ, pour le panneau de droite
  };

  /* ── Le squelette, créé une fois ───────────────────────────────────────── */
  function squelette() {
    if (document.getElementById('communauteApp')) return;
    const el = document.createElement('div');
    el.id = 'communauteApp';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Accueil et communauté Trader 360');
    el.hidden = true;
    el.innerHTML = `
      <div class="cm-corps">
        <aside class="cm-salons" data-cm-salons aria-label="Salons"></aside>
        <div class="cm-poignee" data-cm-poignee role="separator" aria-orientation="vertical" aria-label="Largeur de la liste des salons" tabindex="0"></div>
        <div class="cm-voile" data-cm-voile></div>
        <main class="cm-centre" data-cm-centre tabindex="-1"></main>
      </div>
      <button type="button" class="cm-burger" data-cm-menu aria-label="Liste des salons">☰ Salons</button>
      <button type="button" class="cm-tiroir-fermer" data-cm-menu aria-label="Fermer la liste des salons">✕</button>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (S.appuiLong && Date.now() - S.appuiLong < 700 && e.target.closest('[data-cm-menu-salon]')) { e.preventDefault(); e.stopPropagation(); return; }
      // Le doigt qui se lève après l appui long sur une réaction ne doit pas retirer ou poser la réaction.
      if (S.appuiReac && Date.now() - S.appuiReac < 700 && e.target.closest('.cm-reac[data-cm-reac]')) { e.preventDefault(); e.stopPropagation(); return; }
      clic(e);
    }, true);
    brancherQuiAReagi(el);
    brancherMenuSalon(el);
    el.addEventListener('keydown', clavier);
    el.addEventListener('submit', (e) => { e.preventDefault(); envoyer(); });
    brancherPoignee(el);
    el.addEventListener('change', (e) => { if (e.target.matches('[data-cm-photos]')) { joindrePhotos(e.target.files || []); e.target.value = ''; } });
    // Coller une capture d écran directement dans le champ
    el.addEventListener('paste', (e) => {
      if (!e.target.matches('[data-cm-saisie]')) return;
      const imgs = [...((e.clipboardData && e.clipboardData.files) || [])].filter((f) => /^image\//.test(f.type));
      if (imgs.length) { e.preventDefault(); joindrePhotos(imgs); }
    });
  }

  /* ── Les photos jointes à un message (réunion du 02/12) ──
     Réduites dans le navigateur à 1600 px au plus, en WebP, puis déposées dans
     communaute-fichiers/membres/<id>/ : la politique de stockage n accepte que ce dossier. */
  function htmlApercus() {
    return S.photos.map((u, i) => `<span class="cm-apercu"><img src="${esc(u)}" alt=""><button type="button" data-cm-photo-retirer="${i}" aria-label="Retirer la photo">✕</button></span>`).join('')
      + (S.photosEnCours ? '<span class="cm-apercu cm-apercu--charge" aria-label="Envoi en cours">…</span>' : '');
  }
  function majApercus() { const a = document.querySelector('#communauteApp [data-cm-apercus]'); if (a) a.innerHTML = htmlApercus(); }
  function reduire(fichier) {
    return new Promise((ok, ko) => {
      const img = new Image(); const url = URL.createObjectURL(fichier);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        cv.toBlob((b) => (b && b.type === 'image/webp' ? ok({ b, ext: 'webp', type: 'image/webp' })
          : cv.toBlob((j) => (j ? ok({ b: j, ext: 'jpg', type: 'image/jpeg' }) : ko(new Error('image illisible'))), 'image/jpeg', 0.85)), 'image/webp', 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('ce fichier n’est pas une image lisible')); };
      img.src = url;
    });
  }
  async function joindrePhotos(fichiers) {
    const err = document.querySelector('#communauteApp [data-cm-erreur]');
    const liste = [...fichiers].filter((f) => /^image\//.test(f.type)).slice(0, 4 - S.photos.length);
    if (!liste.length) return;
    S.photosEnCours = true; majApercus();
    try {
      for (const f of liste) {
        if (f.size > 20 * 1024 * 1024) throw new Error('photo trop lourde (20 Mo au plus)');
        const { b, ext, type } = await reduire(f);
        const chemin = `membres/${S.moi}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await sb().storage.from('communaute-fichiers').upload(chemin, b, { contentType: type, upsert: false, cacheControl: '31536000' });
        if (error) throw error;
        S.photos.push(sb().storage.from('communaute-fichiers').getPublicUrl(chemin).data.publicUrl);
      }
      if (err) err.hidden = true;
    } catch (e) {
      console.warn('[COMMUNAUTÉ] photo :', e && e.message);
      if (err) { err.textContent = 'Photo non envoyée : ' + ((e && e.message) || 'réessaie'); err.hidden = false; }
    }
    S.photosEnCours = false; majApercus();
  }

  /** Réduit et dépose des photos ; rend leurs adresses. Le nom de fichier est aléatoire (UUID) :
      introuvable sans le lien, ce qui compte pour les photos envoyées en message privé. */
  async function televerserPhotos(fichiers, max) {
    const urls = [];
    for (const f of [...fichiers].filter((x) => /^image\//.test(x.type)).slice(0, max || 4)) {
      if (f.size > 20 * 1024 * 1024) throw new Error('photo trop lourde (20 Mo au plus)');
      const { b, ext, type } = await reduire(f);
      const chemin = `membres/${S.moi}/${(crypto.randomUUID && crypto.randomUUID()) || Date.now() + '-' + Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await sb().storage.from('communaute-fichiers').upload(chemin, b, { contentType: type, upsert: false, cacheControl: '31536000' });
      if (error) throw error;
      urls.push(sb().storage.from('communaute-fichiers').getPublicUrl(chemin).data.publicUrl);
    }
    return urls;
  }

  /* La messagerie privée : ce dont elle a besoin du reste de la communauté */
  function ctxMP() { return { sb, moi: S.moi, televerserPhotos, majNonLus: (n) => { S.nonLus = S.nonLus || {}; S.nonLus.messages = n; majBadges(); } }; }

  /* La colonne des salons se redimensionne à la souris, comme sur Discord et Slack.
     La largeur est retenue sur ce navigateur (une préférence d affichage, rien en base). */
  function brancherPoignee(el) {
    const CLE = 't360.salonsLargeur';
    const borne = (x) => Math.max(200, Math.min(420, Math.round(x)));
    const poser = (x) => el.style.setProperty('--cm-salons-l', borne(x) + 'px');
    try { const v = parseInt(localStorage.getItem(CLE), 10); if (v) poser(v); } catch (e) { /* rien */ }
    const p = el.querySelector('[data-cm-poignee]');
    const garder = () => { try { localStorage.setItem(CLE, parseInt(el.style.getPropertyValue('--cm-salons-l'), 10) || 264); } catch (e) { /* rien */ } };
    p.addEventListener('pointerdown', (e) => {
      e.preventDefault(); p.setPointerCapture(e.pointerId);
      const x0 = e.clientX; const l0 = el.querySelector('[data-cm-salons]').getBoundingClientRect().width;
      el.classList.add('en-redimension');
      const bouge = (ev) => poser(l0 + ev.clientX - x0);
      const fin = () => { p.removeEventListener('pointermove', bouge); el.classList.remove('en-redimension'); garder(); };
      p.addEventListener('pointermove', bouge);
      p.addEventListener('pointerup', fin, { once: true });
      p.addEventListener('pointercancel', fin, { once: true });
    });
    p.addEventListener('dblclick', () => { poser(264); garder(); });
    p.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const l = el.querySelector('[data-cm-salons]').getBoundingClientRect().width;
      poser(l + (e.key === 'ArrowRight' ? 16 : -16)); garder();
    });
  }

  /* ── Identité : la session réelle (jamais currentUser, qui est l élève en vue coach) ── */
  async function identifier() {
    const c = sb();
    if (!c) return false;
    const { data, error: errUser } = await c.auth.getUser();
    const u = data && data.user;
    // 13/12 (Manu, appli bloquée sur « La page n'a pas pu s'ouvrir ») : une session supprimée côté
    // serveur (déconnexion sur un autre appareil) garde un jeton encore valide dans le téléphone.
    // Le journal la croit vivante, l'Accueil est refusé. On la retire de CET appareil et on recharge :
    // l'écran de connexion s'affiche. Une seule fois par minute, pour ne jamais tourner en boucle.
    if (!u && errUser && (errUser.status === 401 || errUser.status === 403 || /session_not_found|bad_jwt/.test(errUser.code || ''))) {
      let dernier = 0; try { dernier = Number(sessionStorage.getItem('t360.sessionMorte')) || 0; } catch (e) { /* rien */ }
      if (Date.now() - dernier > 60000) {
        try { sessionStorage.setItem('t360.sessionMorte', String(Date.now())); } catch (e) { /* rien */ }
        try { await c.auth.signOut({ scope: 'local' }); } catch (e) { /* rien */ }
        location.reload();
        await new Promise(() => {}); // la page se recharge, rien d'autre ne doit s'afficher
      }
    }
    if (!u) return false;
    S.moi = u.id;
    try { const r = await c.rpc('is_coach'); S.coach = r.data === true; } catch (e) { S.coach = false; }
    try { const r = await c.rpc('est_admin_communaute'); S.admin = r.data === true; } catch (e) { S.admin = false; }
    try { const r = await c.rpc('est_moderateur'); S.modo = r.data === true; } catch (e) { S.modo = false; }
    // 16/12 19h39 (Manu) : « vue élève » pour les coachs. Avec ?vue=eleve dans l adresse, la communauté s affiche
    // comme pour un membre (sans les outils de coach). Ça ne donne aucun droit : ça en retire seulement à l écran.
    try {
      if (localStorage.getItem('t360.vueEleve') === '1') { S.coach = false; S.admin = false; S.modo = false; S.vueEleve = true;
        if (!document.getElementById('t360VueEleve')) {
          const b = document.createElement('a'); b.id = 't360VueEleve'; b.href = location.pathname + '?vue=coach';
          b.textContent = 'Vue élève · revenir en vue coach';
          b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom));z-index:5000;padding:9px 16px;border-radius:999px;background:#000B25;color:#E8B84B;border:1px solid rgba(232,184,75,.6);font:600 13px Inter,-apple-system,sans-serif;text-decoration:none;box-shadow:0 6px 20px rgba(0,0,0,.45)';
          document.body.appendChild(b);
        }
      }
    } catch (e) { /* rien */ }
    try {
      const { data: me } = await c.from('users').select('name').eq('uuid', u.id).maybeSingle();
      S.prenom = String((me && me.name) || '').trim().split(/\s+/)[0] || '';
      const { data: pf } = await c.from('profils').select('prenom').eq('user_id', u.id).maybeSingle();
      if (pf && pf.prenom) S.prenom = pf.prenom;
    } catch (e) { /* rien */ }
    return true;
  }

  async function chargerSalons() {
    const c = sb();
    const { data: salons, error } = await c.from('communaute_salons').select('*').eq('actif', true).order('ordre');
    if (error) throw error;
    S.salons = salons || [];
    // Mes droits de publication, salon par salon (rôles, catégorie ou salon : calculés en base)
    const { data: droits } = await c.rpc('communaute_mes_droits');
    S.ecrire = {}; (droits || []).forEach((d) => { S.ecrire[d.salon_id] = d.ecrire === true; });
    // Les rôles (Modérateur, Ambassadeur…) : une pastille de couleur à côté du nom, comme sur Discord
    const [{ data: roles }, { data: rm }] = await Promise.all([c.from('communaute_roles').select('id, nom, couleur, ordre'), c.from('communaute_roles_membres').select('user_id, role_id')]);
    S.roles = {}; (roles || []).forEach((r) => { S.roles[r.id] = r; });
    S.rolesDe = {}; (rm || []).forEach((x) => { (S.rolesDe[x.user_id] = S.rolesDe[x.user_id] || []).push(x.role_id); });
    // coupe_jusqua (12/12) : si la colonne n existe pas encore, on relit sans elle.
    let { data: al, error: eAl } = await c.from('communaute_alertes').select('salon_id, niveau, coupe_jusqua');
    if (eAl) ({ data: al } = await c.from('communaute_alertes').select('salon_id, niveau'));
    S.alertes = {}; S.coupes = {}; (al || []).forEach((a) => { S.alertes[a.salon_id] = a.niveau; if (a.coupe_jusqua) S.coupes[a.salon_id] = a.coupe_jusqua; });
    const { data: lect } = await c.from('communaute_lectures').select('salon_id, lu_a');
    S.lectures = {};
    (lect || []).forEach((l) => { S.lectures[l.salon_id] = l.lu_a; });
    await compterNonLus();
  }

  async function compterNonLus() {
    const c = sb();
    const { data } = await c.from('communaute_messages').select('salon_id, created_at, user_id')
      .is('parent_id', null).eq('supprime', false).order('created_at', { ascending: false }).limit(400);
    const n = {};
    (data || []).forEach((m) => {
      if (m.user_id === S.moi) return;
      const lu = S.lectures[m.salon_id];
      if (!lu || new Date(m.created_at) > new Date(lu)) n[m.salon_id] = (n[m.salon_id] || 0) + 1;
    });
    n.messages = (S.nonLus && S.nonLus.messages) || 0; // les messages privés se comptent à part
    S.nonLus = n;
    majBadges();
  }

  async function marquerLu(salonId) {
    const c = sb();
    S.lectures[salonId] = new Date().toISOString();
    S.nonLus[salonId] = 0;
    majBadges();
    try { await c.from('communaute_lectures').upsert({ user_id: S.moi, salon_id: salonId, lu_a: S.lectures[salonId] }, { onConflict: 'user_id,salon_id' }); } catch (e) { /* rien */ }
  }

  /* ── Les badges : dans la liste des salons ET sur les entrées « Communauté » de l application ── */
  function majBadges() {
    const total = Object.values(S.nonLus).reduce((a, b) => a + (b || 0), 0);
    document.querySelectorAll('[data-communaute-badge]').forEach((b) => { b.textContent = total > 99 ? '99+' : String(total); b.hidden = !total; });
    document.querySelectorAll('#communauteApp [data-cm-salon]').forEach((a) => {
      const k = S.nonLus[a.dataset.cmSalon] || 0;
      const b = a.querySelector('.cm-salon__nb');
      if (b) { b.textContent = k; b.hidden = !k; }
    });
  }

  /* ── La liste des salons ──────────────────────────────────────────────── */
  function rendreSalons() {
    const box = document.querySelector('#communauteApp [data-cm-salons]');
    if (!box) return;
    const groupes = [];
    S.salons.forEach((s) => { let g = groupes.find((x) => x.nom === s.groupe); if (!g) groupes.push(g = { nom: s.groupe, salons: [] }); g.salons.push(s); });
    const saisie = box.querySelector('[data-cm-recherche]');
    const valeur = saisie ? saisie.value : '';
    box.innerHTML = `
      <label class="cm-recherche"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input type="search" data-cm-recherche placeholder="Rechercher dans la communauté" aria-label="Rechercher dans la communauté" value="${esc(valeur)}"><kbd>⌘K</kbd></label>
      <button type="button" class="cm-salon cm-salon--mp ${S.vue === 'messages' ? 'est-actif' : ''}" data-cm-salon="messages" data-cm-aller="messages">
        <span class="cm-salon__ic">💬</span><span class="cm-salon__nom">Messages privés</span><span class="cm-salon__nb" hidden>0</span></button>
      ${groupes.map((g) => `
        <div class="cm-groupe" ${S.admin ? `data-cm-menu-groupe="${esc(g.nom)}" title="Clic droit : déplacer la catégorie"` : ''}>${esc(g.nom)}</div>
        ${g.salons.map((s) => s.lien ? `
          <a class="cm-salon" href="${esc(s.lien)}" target="_blank" rel="noopener"><span class="cm-salon__ic">${esc(s.icone)}</span><span class="cm-salon__nom">${esc(s.nom)}</span><span class="cm-salon__ext" aria-hidden="true">↗</span></a>` : `
          <button type="button" class="cm-salon ${S.vue === s.id ? 'est-actif' : ''} ${estCoupe(s.id) ? 'est-coupe' : ''}" data-cm-salon="${esc(s.id)}" data-cm-aller="${esc(s.id)}" data-cm-menu-salon="${esc(s.id)}">
            <span class="cm-salon__ic">${esc(s.icone)}</span><span class="cm-salon__nom">${esc(s.nom)}</span>
            ${estCoupe(s.id) ? '<span class="cm-salon__coupe" title="Notifications coupées">' + ICONE_COUPE + '</span>' : ''}
            ${S.coach && !s.herite && !(s.lecture_roles || []).includes('trader360') ? '<span class="cm-salon__cadenas" title="Réservé à certains rôles">🔒</span>' : ''}
            <span class="cm-salon__nb" hidden>0</span>
          </button>`).join('')}
      `).join('')}
      ${S.coach ? `<div class="cm-groupe">Coachs</div>
        ${S.admin ? `<button type="button" class="cm-salon ${S.vue === 'admin' ? 'est-actif' : ''}" data-cm-aller="admin"><span class="cm-salon__ic">⚙️</span><span class="cm-salon__nom">Administration</span></button>` : ''}
        <a class="cm-salon" href="/back-office.html#/academie/membres" target="_blank" rel="noopener"><span class="cm-salon__ic">👥</span><span class="cm-salon__nom">Accès des membres</span><span class="cm-salon__ext" aria-hidden="true">↗</span></a>` : ''}`;
    const champ = box.querySelector('[data-cm-recherche]');
    let att = null;
    champ.addEventListener('input', () => { clearTimeout(att); att = setTimeout(() => { if (champ.value.trim().length >= 2) rechercher(champ.value.trim()); else if (S.vue === 'recherche') aller('annonces'); }, 280); });
    majBadges();
  }

  /** La recherche dans toute la communauté (messages et réponses), comme ⌘K dans Slack ou Linear. */
  async function rechercher(q) {
    const centre = document.querySelector('#communauteApp [data-cm-centre]');
    const app = document.getElementById('communauteApp');
    S.vue = 'recherche';
    app.classList.remove('mode-accueil');
    document.querySelectorAll('#communauteApp .cm-salon.est-actif').forEach((b) => b.classList.remove('est-actif'));
    fermerTiroir();
    const motif = '%' + q.replace(/[%_\\]/g, (c) => '\\' + c) + '%';
    const { data, error } = await sb().from('communaute_messages').select('id, salon_id, parent_id, auteur_nom, auteur_role, contenu, created_at')
      .ilike('contenu', motif).eq('supprime', false).order('created_at', { ascending: false }).limit(40);
    if (S.vue !== 'recherche') return;
    const nom = (id) => { const x = S.salons.find((y) => y.id === id); return x ? x.icone + ' ' + x.nom : id; };
    const motCle = q.replace(/[&<>"']/g, '');
    const surligner = (t) => (motCle.length < 2 ? esc(t) : esc(t).replace(new RegExp(motCle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`));
    centre.innerHTML = `<div class="cm-salon-vue"><header class="cm-salon-tete"><div><h1>🔎 Recherche</h1><p>${error ? 'La recherche a échoué. Réessaie.' : `${(data || []).length} résultat${(data || []).length > 1 ? 's' : ''} pour « ${esc(q)} »`}</p></div></header>
      <div class="cm-resultats">${(data || []).map((m) => `
        <button type="button" class="cm-ligne" data-cm-aller="${esc(m.salon_id)}" data-cm-cible="${esc(m.id)}">
          ${window.T360Profil ? window.T360Profil.avatar(m.user_id, m.auteur_nom, 'cm-av' + (m.auteur_role === 'coach' ? ' cm-av--coach' : '')) : `<span class="cm-av ${m.auteur_role === 'coach' ? 'cm-av--coach' : ''}">${esc(initiales(m.auteur_nom))}</span>`}
          <span class="cm-ligne__txt"><b>${esc(m.auteur_nom)}${m.parent_id ? ' <small>a répondu</small>' : ''}</b><span>${surligner(String(m.contenu).slice(0, 220))}</span><small>${esc(nom(m.salon_id))} · ${esc(quand(m.created_at))}</small></span>
        </button>`).join('') || '<p class="cm-vide">Rien trouvé. Essaie un autre mot.</p>'}</div></div>`;
  }

  /* ── L ACCUEIL : la vue d ensemble ─────────────────────────────────────── */
  async function rendreAccueil() {
    const centre = document.querySelector('#communauteApp [data-cm-centre]');
    if (!window.CommunauteAccueil) { centre.innerHTML = '<p class="cm-vide">L’accueil n’a pas pu se charger. Recharge la page.</p>'; return; }
    await window.CommunauteAccueil.afficher(centre, { S, quand, marquerLu });
  }

  /* ── Arriver en bas, et y rester ───────────────────────────────────────────
     25/12 8h05 (Manu) : « je dois être au dernier message et pas au milieu ». On descendait UNE fois, avant que
     les captures et les vidéos du salon soient chargées : en arrivant, elles allongeaient la page et on se
     retrouvait au milieu. On reste maintenant collé en bas tant que le contenu grandit, jusqu au premier
     geste du lecteur (ou 8 secondes), sans jamais lui reprendre la main ensuite. */
  let colle = null;
  function decoller() { if (colle) { const f = colle; colle = null; f(); } }
  function collerEnBas(centre) {
    decoller();
    const bas = () => { centre.scrollTop = centre.scrollHeight; };
    bas(); requestAnimationFrame(bas);
    const surMedia = (e) => { if (e.target && /^(IMG|VIDEO|IFRAME|AUDIO)$/.test(e.target.tagName)) bas(); };
    centre.addEventListener('load', surMedia, true); centre.addEventListener('loadedmetadata', surMedia, true);
    let ro = null;
    const fil = centre.firstElementChild;
    if (window.ResizeObserver && fil) { ro = new ResizeObserver(bas); ro.observe(fil); }
    const gestes = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    gestes.forEach((g) => centre.addEventListener(g, decoller, { passive: true }));
    const fin = setTimeout(decoller, 8000);
    colle = () => { centre.removeEventListener('load', surMedia, true); centre.removeEventListener('loadedmetadata', surMedia, true); if (ro) ro.disconnect(); gestes.forEach((g) => centre.removeEventListener(g, decoller)); clearTimeout(fin); };
  }

  /* ── Un SALON ──────────────────────────────────────────────────────────── */
  async function chargerSalon(id) {
    const c = sb();
    const jeton = Symbol('chargement');
    S.chargement = jeton;
    const { data: msgs, error } = await c.from('communaute_messages')
      .select('id, salon_id, user_id, auteur_nom, auteur_role, contenu, epingle, supprime, created_at, edited_at, parent_id, onglet, piece, source')
      .eq('salon_id', id).is('parent_id', null).order('created_at', { ascending: false }).limit(PAGE_FORUM[id] || PAGE);
    if (S.chargement !== jeton) return false;
    if (error) throw error;
    // ⛔ 16/12 (Nadir : « novembre compte les séances en double ») : deux chargements du même salon
    // peuvent se croiser (clic sur un mois, temps réel, retour sur le salon). Le premier, devenu
    // périmé, continuait d ajouter SES réponses dans les tableaux remis à zéro par le second :
    // chaque réponse apparaissait deux fois, donc chaque séance comptait double, jusqu au
    // rafraîchissement. On remplit maintenant des tableaux LOCAUX, on vérifie après chaque attente
    // que ce chargement est toujours le bon, et on ne publie le résultat qu à la fin.
    const messages = (msgs || []).reverse();
    const ids = messages.map((m) => m.id);
    const reponses = {}; const reactions = {};
    const ajouter = (table, cle, x) => { const l = (table[cle] = table[cle] || []); if (!l.some((y) => (y.id && y.id === x.id) || (!y.id && y.message_id === x.message_id && y.user_id === x.user_id && y.emoji === x.emoji))) l.push(x); };
    if (ids.length) {
      // Par paquets de 120 identifiants : une liste .in() trop longue dépasse la taille d URL
      // acceptée et la requête échoue en silence (Résultats compte ~300 fils et ~1 500 réponses).
      const parPaquets = async (liste, f) => {
        const lots = []; for (let i = 0; i < liste.length; i += 120) lots.push(liste.slice(i, i + 120));
        const rs = await Promise.all(lots.map(f));
        const err = rs.find((r) => r.error); if (err) throw err.error;
        return { data: rs.flatMap((r) => r.data || []) };
      };
      const CHAMPS = 'id, salon_id, user_id, auteur_nom, auteur_role, contenu, supprime, created_at, edited_at, parent_id, piece, source';
      const [rep, reac] = await Promise.all([
        parPaquets(ids, (p) => c.from('communaute_messages').select(CHAMPS).in('parent_id', p).order('created_at', { ascending: true })),
        parPaquets(ids, (p) => c.from('communaute_reactions').select('message_id, user_id, emoji').in('message_id', p)),
      ]);
      if (S.chargement !== jeton) return false;
      (rep.data || []).forEach((r) => ajouter(reponses, r.parent_id, r));
      // Un second niveau : les commentaires posés sur une réponse (une séance de Résultats, qui était une réponse dans le fil Discord du mois).
      if ((rep.data || []).length) {
        const { data: rep2 } = await parPaquets(rep.data.map((r) => r.id), (p) => c.from('communaute_messages').select(CHAMPS).in('parent_id', p).order('created_at', { ascending: true }));
        if (S.chargement !== jeton) return false;
        (rep2 || []).forEach((r) => ajouter(reponses, r.parent_id, r));
      }
      (reac.data || []).forEach((r) => ajouter(reactions, r.message_id, r));
      if ((rep.data || []).length) {
        const { data: reac2 } = await parPaquets((rep.data || []).map((r) => r.id), (p) => c.from('communaute_reactions').select('message_id, user_id, emoji').in('message_id', p));
        if (S.chargement !== jeton) return false;
        (reac2 || []).forEach((r) => ajouter(reactions, r.message_id, r));
      }
    }
    if (S.chargement !== jeton) return false;
    S.messages = messages; S.reponses = reponses; S.reactions = reactions;
    if (window.T360Profil) await window.T360Profil.chargerPhotos(S.messages.map((m) => m.user_id).concat(Object.values(S.reponses).flat().map((r) => r.user_id)));
    return true;
  }

  function salonCourant() { return S.salons.find((s) => s.id === S.vue) || null; }

  function htmlReactions(m) {
    const liste = S.reactions[m.id] || [];
    const par = {};
    liste.forEach((r) => { (par[r.emoji] = par[r.emoji] || []).push(r.user_id); });
    const posees = Object.keys(par).map((e) => `<button type="button" class="cm-reac ${par[e].includes(S.moi) ? 'est-mien' : ''}" data-cm-reac="${esc(m.id)}" data-emoji="${e}" aria-label="${esc(e + ' : ' + texteQuiAReagi(m.id, e))}">${e} <b>${par[e].length}</b></button>`).join('');
    // 16/12 (Nadir) : toute la palette, comme Discord. Les six rapides restent ; « ＋ » ouvre le
    // sélecteur complet (assets/communaute-emoji.js, mode réaction).
    const plus = window.T360Emoji ? `<button type="button" class="cm-reac cm-reac--plus" data-emoji-reaction="${esc(m.id)}" aria-label="Choisir un autre emoji" title="Tous les emojis">＋<span aria-hidden="true">😊</span></button>` : '';
    return `<div class="cm-reacs">${posees}<span class="cm-reac-choix">${EMOJIS.map((e) => `<button type="button" class="cm-reac cm-reac--ajout" data-cm-reac="${esc(m.id)}" data-emoji="${e}" aria-label="Réagir ${e}">${e}</button>`).join('')}${plus}</span></div>`;
  }

  /** Les pièces jointes reprises de Discord : images (galerie), fichiers, liens. */
  function htmlPieces(m) {
    const p = m.piece;
    if (!p || !(p.discord || p.app)) return '';
    // Une photo envoyée depuis l application ne peut venir que de notre stockage.
    const imgs = (p.images || []).filter((u) => (p.app ? String(u).startsWith(STOCKAGE_PHOTOS) : /^https:\/\//.test(u)));
    // 31/12 : une adresse de fichier est toujours en http(s), sinon seul le nom s affiche.
    const fic = (p.fichiers || []).filter((f) => f && f.nom).map((f) => (/^https?:\/\//i.test(String(f.url || '')) ? f : { nom: f.nom }));
    const liens = (p.liens || []).filter((l) => l && /^https?:\/\//.test(l.url));
    // Un vocal : seulement depuis notre stockage (comme les photos).
    const audio = p.app && p.audio && String(p.audio.url || '').startsWith(STOCKAGE_PHOTOS) ? p.audio : null;
    const vocal = audio ? `<div class="cm-vocal"><span class="cm-vocal__ic" aria-hidden="true">🎤</span><audio controls preload="metadata" src="${esc(audio.url)}"></audio>${audio.duree ? `<span class="cm-vocal__d">${esc(window.T360Vocal ? window.T360Vocal.duree(audio.duree) : audio.duree + ' s')}</span>` : ''}</div>` : '';
    return `${vocal}${imgs.length ? `<div class="cm-images cm-images--${Math.min(imgs.length, 3)}">${imgs.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy" decoding="async"></a>`).join('')}</div>` : ''}
      ${fic.length ? `<div class="cm-fichiers">${fic.map((f) => (f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">📎 ${esc(f.nom)}</a>` : `<span>📎 ${esc(f.nom)} (non repris)</span>`)).join('')}</div>` : ''}
      ${liens.length ? `<div class="cm-fichiers">${liens.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">🔗 ${esc(l.titre || l.url)}</a>`).join('')}</div>` : ''}`;
  }

  function htmlMessage(m, estReponse, opt) {
    opt = opt || {};
    if (m.supprime) return `<article class="cm-msg cm-msg--supprime ${estReponse ? 'cm-msg--reponse' : ''}" id="cm-m-${esc(m.id)}"><p>Message supprimé.</p></article>`;
    const mien = m.user_id === S.moi;
    const reps = S.reponses[m.id] || [];
    const ouvert = S.ouverts.has(m.id);
    const visibles = estReponse ? [] : (ouvert ? reps : reps.slice(-2));
    return `
      <article class="cm-msg ${estReponse ? 'cm-msg--reponse' : ''} ${m.epingle ? 'est-epingle' : ''} ${m.auteur_role === 'coach' ? 'cm-msg--coach' : ''} ${opt.classe || ''}" id="cm-m-${esc(m.id)}" data-id="${esc(m.id)}">
        ${window.T360Profil ? window.T360Profil.avatar(m.user_id, m.auteur_nom, 'cm-av' + (m.auteur_role === 'coach' ? ' cm-av--coach' : '')) : `<span class="cm-av ${m.auteur_role === 'coach' ? 'cm-av--coach' : ''}">${esc(initiales(m.auteur_nom))}</span>`}
        <div class="cm-msg__corps">
          <div class="cm-msg__tete"><b>${esc(m.auteur_nom || 'Membre')}</b>${m.auteur_role === 'coach' ? '<em class="cm-coach">Coach</em>' : ''}${htmlRoles(m.user_id)}
            <time datetime="${esc(m.created_at)}">${esc(quand(m.created_at))}</time>${m.source === 'discord' ? '<small class="cm-src" title="Repris du Discord Trader 360">Discord</small>' : ''}${m.edited_at ? '<small>(modifié)</small>' : ''}${m.epingle ? '<span class="cm-epingle">📌 Épinglé</span>' : ''}${opt.badge || ''}</div>
          ${opt.decor || ''}
          ${opt.sansTexte || !String(m.contenu || '').trim() ? '' : `<div class="cm-msg__texte" data-cm-texte>${texte(m.contenu)}</div>`}
          ${htmlPieces(m)}
          ${opt.apres || ''}
          ${htmlReactions(m)}
          <div class="cm-actions">
            ${estReponse ? '' : `<button type="button" data-cm-repondre="${esc(m.id)}">Répondre${reps.length ? ' · ' + reps.length : ''}</button>`}
            ${mien ? `<button type="button" data-cm-modifier="${esc(m.id)}">Modifier</button>` : ''}
            ${mien || S.coach || S.modo ? `<button type="button" data-cm-supprimer="${esc(m.id)}">Supprimer</button>` : ''}
            ${(S.coach || S.modo) && !estReponse ? `<button type="button" data-cm-epingler="${esc(m.id)}">${m.epingle ? 'Désépingler' : 'Épingler'}</button>` : ''}
            ${opt.actions || ''}
          </div>
          ${estReponse ? '' : `<div class="cm-fil">
            ${!ouvert && reps.length > 2 ? `<button type="button" class="cm-fil__plus" data-cm-deplier="${esc(m.id)}">Voir les ${reps.length} réponses</button>` : ''}
            ${visibles.map((r) => htmlMessage(r, true)).join('')}
          </div>`}
        </div>
      </article>`;
  }

  /** Les onglets d un salon : « Tous » + ceux de la base. Les onglets « statut » se calculent. */
  /* 25/12 9h05 (Manu, Bibliothèque > Reels éducatifs) : « c est pas propre. Regroupe tous les Reels sur les
     positions dans un même bloc, comme les blocs des séries. Crée une nouvelle rubrique comme Reels éducatifs
     mais avec un autre nom. Pas besoin de la rubrique Tous, c est déjà bien trié. »
     Les Reels « Séance du JJ/MM/AAAA expliquée en vidéo » sortent de Reels éducatifs et vont dans leur propre
     rubrique. Rien n est réécrit en base : c est l affichage qui les range (la production ne bouge pas tant que
     ce code n est pas publié). Une rubrique « seances » créée un jour dans le réglage des salons prend le relais. */
  const SANS_TOUS = ['bibliotheque', 'presentations'];
  /* 25/12 10h54 (Manu, appli) : « dans Présentations, la carte et les membres à part, c est pas visuel sinon.
     Des sous-rubriques comme dans la Bibliothèque. » Deux rubriques d affichage, sans « Toutes ». Rien n est
     écrit en base : toutes les présentations sont dans « Membres », la carte est seule dans « Carte ».
     « Membres » est la première : le salon s ouvre toujours sur la dernière présentation, en bas (règle de
     Discord actée le matin même pour tous les salons). L ordre des deux rubriques reste à trancher par Manu. */
  // 31/12 (Manu) : « Carte » affichée avant « Membres ». Le salon s'ouvre toujours sur Membres, au dernier message.
  const ONGLETS_PRESENTATIONS = [{ id: 'carte', nom: 'Carte', icone: '🗺️', type: 'vue' }, { id: 'membres', nom: 'Membres', icone: '👋', type: 'vue', ouverture: true }];
  const ONGLET_SEANCES = { id: 'seances', nom: 'Reels des séances', icone: '🎥' };
  /* 25/12 9h24 (Manu, capture des cartes restées sous les séries) : « mets ça ailleurs, range-moi tout ».
     Reels éducatifs ne garde que les séries. Les vidéos isolées vont dans leur rubrique « Autres vidéos ». */
  const ONGLET_VIDEOS = { id: 'videos', nom: 'Autres vidéos', icone: '📺' };
  function estReelSeance(m) {
    return !!m && m.salon_id === 'bibliotheque' && (m.onglet === 'seances' || (m.onglet === 'reels' && /^\**\s*S[ée]ance du \d{1,2}\/\d{1,2}\/\d{2,4}/i.test(String(m.contenu || ''))));
  }
  /** La rubrique où une ressource de la Bibliothèque s affiche (celle de la base, sauf pour les Reels). */
  function rubriqueDe(m) {
    if (m && m.salon_id === 'presentations') return m.onglet || 'membres';
    if (!m || m.salon_id !== 'bibliotheque' || m.onglet !== 'reels') return m ? m.onglet : null;
    if (estReelSeance(m)) return 'seances';
    const serie = !!(m.piece && (m.piece.reels_serie || m.piece.reels_nouveau)) || /^\**\s*(nouveau\s*·\s*)?S[ée]rie\s+\d+\s*·/i.test(String(m.contenu || ''));
    return serie ? 'reels' : 'videos';
  }
  function ongletsDe(s) {
    const l = Array.isArray(s.onglets) ? s.onglets : [];
    if (s.id === 'presentations') return l.length ? l : ONGLETS_PRESENTATIONS;
    if (s.id !== 'bibliotheque') return l;
    const i = l.findIndex((o) => o.id === 'reels');
    if (i < 0) return l;
    const plus = [ONGLET_SEANCES, ONGLET_VIDEOS].filter((x) => !l.some((o) => o.id === x.id));
    return plus.length ? [...l.slice(0, i + 1), ...plus, ...l.slice(i + 1)] : l;
  }
  /** Un fil est « résolu » quand un coach y a répondu (questions, positions à corriger). */
  const resolu = (m) => (S.reponses[m.id] || []).some((r) => r.auteur_role === 'coach' && !r.supprime);
  function dansOnglet(m, o) {
    if (!o || o === 'tous') return true;
    if (o === 'sans' || o === 'attente') return !resolu(m);
    if (o === 'resolues' || o === 'corrigees') return resolu(m);
    if (o === 'miennes') return m.user_id === S.moi;
    return rubriqueDe(m) === o;
  }
  function htmlRoles(uid) {
    const ids = ((S.rolesDe || {})[uid] || []).filter((id) => S.roles && S.roles[id]).sort((a, b) => S.roles[a].ordre - S.roles[b].ordre);
    return ids.map((id) => `<em class="cm-role" style="--role:${esc(S.roles[id].couleur)}">${esc(S.roles[id].nom)}</em>`).join('');
  }
  /* La cloche d un salon : ce que ce salon m envoie comme notifications. Par défaut (Manu, 10/12) :
     toutes les publications ; chacun peut baisser salon par salon. */
  const NIVEAUX = [['tout', 'Toutes les publications', 'Chaque nouvelle publication du salon (par défaut)'], ['mentions', 'Mentions et réponses', 'Quand on te cite ou te répond'], ['rien', 'Rien', 'Plus de « @trader360 » ici, seulement si on te cite']];
  function htmlAlerte(s) {
    const n = (S.alertes || {})[s.id] || 'tout';
    return `<div class="cm-alerte"><button type="button" class="cm-alerte__b ${n === 'tout' ? 'est-tout' : n === 'rien' ? 'est-rien' : ''}" data-cm-alertes aria-haspopup="menu" aria-expanded="${S.menuAlerte ? 'true' : 'false'}" title="Notifications de ce salon">${n === 'rien' ? '🔕' : '🔔'}<span>${n === 'tout' ? 'Tout' : n === 'rien' ? 'Coupé' : 'Mentions'}</span></button>
      ${S.menuAlerte ? `<div class="cm-alerte__menu" role="menu">${NIVEAUX.map(([k, l, d]) => `<button type="button" role="menuitemradio" aria-checked="${k === n}" data-cm-alerte-niveau="${k}"><b>${k === n ? '✓ ' : ''}${l}</b><small>${d}</small></button>`).join('')}</div>` : ''}</div>`;
  }
  /* ── Le menu d un salon (12/12, Manu : « comme Discord ») ─────────────────
     Clic droit sur le nom du salon (site) ou appui long (appli), dans la liste des salons. Il remplace
     la cloche de l en-tête. Pour tout le monde : notifications du salon, couper pour un temps, marquer
     comme lu. En plus pour les administrateurs : modifier, droits, masquer (dans l administration, rien
     n est enregistré avant « Enregistrer »). Inspiration : le menu contextuel d un salon sur Discord. */
  const ICONE_COUPE = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 9.3-5"/><path d="M18 8c0 7 3 8 3 8H8"/><path d="M6 8c0 7-3 8-3 8"/><path d="M10 20a2 2 0 0 0 4 0"/><path d="m3 3 18 18"/></svg>';
  const coupeActive = (id) => { const t = (S.coupes || {})[id]; return !!t && new Date(t) > new Date(); };
  function estCoupe(id) { return ((S.alertes || {})[id] === 'rien') || coupeActive(id); }
  const DUREES = [[1, 'Pendant 1 heure'], [8, 'Pendant 8 heures'], [24, 'Pendant 24 heures']];
  function fermerMenuSalon() { document.querySelectorAll('.cm-menu-salon, .cm-menu-salon__voile').forEach((x) => x.remove()); document.removeEventListener('keydown', echapMenuSalon, true); }
  function echapMenuSalon(e) { if (e.key === 'Escape') { e.stopPropagation(); fermerMenuSalon(); } }
  function htmlMenuSalon(s) {
    const n = (S.alertes || {})[s.id] || 'tout';
    const coupe = coupeActive(s.id);
    const jusqua = coupe ? new Date(S.coupes[s.id]).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    return `<div class="cm-menu-salon__t"><span>${esc(s.icone || '')}</span><b>${esc(s.nom)}</b></div>
      <div class="cm-menu-salon__g">Notifications</div>
      ${NIVEAUX.map(([k, l, d]) => `<button type="button" role="menuitemradio" aria-checked="${k === n}" data-ms-niveau="${k}"><span class="cm-menu-salon__coche">${k === n ? '✓' : ''}</span><span><b>${l}</b><small>${d}</small></span></button>`).join('')}
      <div class="cm-menu-salon__g">${coupe ? 'Coupé jusqu’à ' + esc(jusqua) : 'Couper ce salon'}</div>
      ${coupe ? '<button type="button" role="menuitem" data-ms-couper="0"><span class="cm-menu-salon__coche"></span><span><b>Réactiver maintenant</b></span></button>'
        : DUREES.map(([h, l]) => `<button type="button" role="menuitem" data-ms-couper="${h}"><span class="cm-menu-salon__coche"></span><span><b>${l}</b></span></button>`).join('')}
      <div class="cm-menu-salon__sep"></div>
      <button type="button" role="menuitem" data-ms-lu ${(S.nonLus || {})[s.id] ? '' : 'disabled'}><span class="cm-menu-salon__coche"></span><span><b>Marquer comme lu</b></span></button>
      ${S.admin ? `<div class="cm-menu-salon__sep"></div><div class="cm-menu-salon__g">Administration</div>
        <button type="button" role="menuitem" data-ms-admin="modifier"><span class="cm-menu-salon__coche"></span><span><b>Modifier le salon</b><small>Nom, description, icône</small></span></button>
        <button type="button" role="menuitem" data-ms-admin="droits"><span class="cm-menu-salon__coche"></span><span><b>Droits du salon</b><small>Qui le voit, qui publie</small></span></button>
        <button type="button" role="menuitem" data-ms-admin="masquer"><span class="cm-menu-salon__coche"></span><span><b>Masquer le salon</b><small>À confirmer avec « Enregistrer »</small></span></button>
        <button type="button" role="menuitem" data-ms-admin="ouvrir"><span class="cm-menu-salon__coche"></span><span><b>Ouvrir l’administration</b></span></button>` : ''}`;
  }
  function ouvrirMenuSalon(id, x, y) {
    const s = S.salons.find((z) => z.id === id); if (!s) return;
    fermerMenuSalon();
    const etroit = window.matchMedia('(max-width: 700px)').matches;
    const voile = document.createElement('div'); voile.className = 'cm-menu-salon__voile' + (etroit ? ' est-sombre' : '');
    const m = document.createElement('div'); m.className = 'cm-menu-salon' + (etroit ? ' est-feuille' : ''); m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Options du salon ' + s.nom); m.dataset.salon = id;
    m.innerHTML = htmlMenuSalon(s);
    // Le doigt qui se lève après l appui long tombe sur le voile : ce clic-là ne ferme pas le menu.
    voile.addEventListener('click', () => { if (S.appuiLong && Date.now() - S.appuiLong < 700) return; fermerMenuSalon(); }); voile.addEventListener('contextmenu', (e) => { e.preventDefault(); fermerMenuSalon(); });
    (document.getElementById('communauteApp') || document.body).append(voile, m);
    if (!etroit) {
      const r = m.getBoundingClientRect();
      m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
      m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
    }
    m.addEventListener('click', (e) => actionMenuSalon(e, s));
    document.addEventListener('keydown', echapMenuSalon, true);
    const premier = m.querySelector('button:not([disabled])'); if (premier) premier.focus({ preventScroll: true });
  }
  async function enregistrerAlerte(id, champs) {
    const ligne = { user_id: S.moi, salon_id: id, niveau: (S.alertes || {})[id] || 'tout', ...champs };
    const { error } = await sb().from('communaute_alertes').upsert(ligne, { onConflict: 'user_id,salon_id' });
    if (error) console.warn('[COMMUNAUTÉ] alertes :', error.message);
    return !error;
  }
  async function actionMenuSalon(e, s) {
    // Le doigt qui se lève après l appui long peut tomber sur une ligne du menu : on l ignore.
    if (S.appuiLong && Date.now() - S.appuiLong < 700) return;
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.msNiveau) { S.alertes = S.alertes || {}; S.alertes[s.id] = d.msNiveau; fermerMenuSalon(); rendreSalons(); await enregistrerAlerte(s.id, { niveau: d.msNiveau }); return; }
    if (d.msCouper !== undefined) {
      const h = Number(d.msCouper); const t = h ? new Date(Date.now() + h * 3600e3).toISOString() : null;
      S.coupes = S.coupes || {}; if (t) S.coupes[s.id] = t; else delete S.coupes[s.id];
      fermerMenuSalon(); rendreSalons(); await enregistrerAlerte(s.id, { coupe_jusqua: t });
      if (t) setTimeout(() => rendreSalons(), h * 3600e3 + 1000);
      return;
    }
    if (d.msLu !== undefined) { fermerMenuSalon(); marquerLu(s.id); return; }
    if (d.msAdmin) { fermerMenuSalon(); S.cibleAdmin = { salon: s.id, action: d.msAdmin }; aller('admin'); return; }
  }
  /* Ouverture : clic droit, ou appui long au doigt (iOS n envoie pas de clic droit). */
  /* Le menu d une catégorie (12/12, Manu : « comme Discord ») : administrateurs seulement. Monter ou
     descendre la catégorie s enregistre aussitôt (même fonction que l administration). */
  function ouvrirMenuGroupe(nom, x, y) {
    const groupes = [...new Set(S.salons.map((z) => z.groupe))];
    const i = groupes.indexOf(nom); if (i < 0) return;
    fermerMenuSalon();
    const etroit = window.matchMedia('(max-width: 700px)').matches;
    const voile = document.createElement('div'); voile.className = 'cm-menu-salon__voile' + (etroit ? ' est-sombre' : '');
    const m = document.createElement('div'); m.className = 'cm-menu-salon' + (etroit ? ' est-feuille' : ''); m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Options de la catégorie ' + nom);
    m.innerHTML = `<div class="cm-menu-salon__t"><b>${esc(nom)}</b></div><div class="cm-menu-salon__g">Catégorie</div>
      <button type="button" role="menuitem" data-mg="-1" ${i === 0 ? 'disabled' : ''}><span class="cm-menu-salon__coche">↑</span><span><b>Monter la catégorie</b></span></button>
      <button type="button" role="menuitem" data-mg="1" ${i === groupes.length - 1 ? 'disabled' : ''}><span class="cm-menu-salon__coche">↓</span><span><b>Descendre la catégorie</b></span></button>
      <div class="cm-menu-salon__sep"></div>
      <button type="button" role="menuitem" data-mg-admin><span class="cm-menu-salon__coche"></span><span><b>Ouvrir l’administration</b><small>Renommer, droits, nouvelle catégorie</small></span></button>
      <p class="cm-menu-salon__info" hidden></p>`;
    voile.addEventListener('click', () => { if (S.appuiLong && Date.now() - S.appuiLong < 700) return; fermerMenuSalon(); });
    voile.addEventListener('contextmenu', (e) => { e.preventDefault(); fermerMenuSalon(); });
    (document.getElementById('communauteApp') || document.body).append(voile, m);
    if (!etroit) { const r = m.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px'; }
    document.addEventListener('keydown', echapMenuSalon, true);
    m.addEventListener('click', async (e) => {
      if (S.appuiLong && Date.now() - S.appuiLong < 700) return;
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.mgAdmin !== undefined) { fermerMenuSalon(); aller('admin'); return; }
      const info = m.querySelector('.cm-menu-salon__info');
      m.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      info.hidden = false; info.textContent = 'Enregistrement…';
      const r = window.CommunauteAdmin && window.CommunauteAdmin.deplacerCategorie ? await window.CommunauteAdmin.deplacerCategorie({ sb }, nom, Number(b.dataset.mg)) : { erreur: 'administration indisponible' };
      if (r.erreur) { info.textContent = 'Rien n’a été enregistré : ' + r.erreur; return; }
      fermerMenuSalon(); await chargerSalons(); rendreSalons();
    });
    const premier = m.querySelector('button:not([disabled])'); if (premier) premier.focus({ preventScroll: true });
  }
  function brancherMenuSalon(el) {
    el.addEventListener('contextmenu', (e) => {
      const g = e.target.closest('[data-cm-menu-groupe]');
      if (g) { e.preventDefault(); ouvrirMenuGroupe(g.dataset.cmMenuGroupe, e.clientX || g.getBoundingClientRect().left + 12, e.clientY || g.getBoundingClientRect().bottom); return; }
    });
    el.addEventListener('contextmenu', (e) => {
      const b = e.target.closest('[data-cm-menu-salon]'); if (!b) return;
      e.preventDefault();
      // Touche « menu » du clavier : pas de position de souris, on ouvre sous le salon.
      if (!e.clientX && !e.clientY) { const r = b.getBoundingClientRect(); ouvrirMenuSalon(b.dataset.cmMenuSalon, r.left + 12, r.bottom); }
      else ouvrirMenuSalon(b.dataset.cmMenuSalon, e.clientX, e.clientY);
    });
    let minuteur = null, depart = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const b = e.target.closest('[data-cm-menu-salon], [data-cm-menu-groupe]'); if (!b) return;
      depart = { x: e.clientX, y: e.clientY };
      minuteur = setTimeout(() => {
        minuteur = null; S.appuiLong = Date.now();
        if (navigator.vibrate) try { navigator.vibrate(10); } catch (_) { /* rien */ }
        if (b.dataset.cmMenuGroupe) ouvrirMenuGroupe(b.dataset.cmMenuGroupe, depart.x, depart.y);
        else ouvrirMenuSalon(b.dataset.cmMenuSalon, depart.x, depart.y);
      }, 480);
    });
    const annuler = () => { if (minuteur) { clearTimeout(minuteur); minuteur = null; } };
    el.addEventListener('pointermove', (e) => { if (minuteur && depart && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 10) annuler(); });
    ['pointerup', 'pointercancel', 'scroll'].forEach((t) => el.addEventListener(t, annuler, true));
  }

  function htmlOnglets(s) {
    const ong = ongletsDe(s);
    if (!ong.length) return '';
    const vivants = S.messages.filter((m) => !m.supprime);
    const compte = (id) => vivants.filter((m) => dansOnglet(m, id)).length;
    return `<nav class="cm-onglets" role="tablist" aria-label="Onglets du salon">
      ${SANS_TOUS.includes(s.id) ? '' : `<button type="button" role="tab" class="cm-onglet ${S.onglet === 'tous' ? 'est-actif' : ''}" aria-selected="${S.onglet === 'tous'}" data-cm-onglet="tous">${s.id === 'pieges' ? 'Tous' : 'Toutes'}<b class="cm-onglet__n">${vivants.length}</b></button>`}
      ${ong.map((o) => { const n = compte(o.id); return `<button type="button" role="tab" class="cm-onglet ${S.onglet === o.id ? 'est-actif' : ''}" aria-selected="${S.onglet === o.id}" data-cm-onglet="${esc(o.id)}"><span aria-hidden="true">${esc(o.icone || '')}</span> ${esc(o.nom)}${n ? `<b class="cm-onglet__n">${n}</b>` : ''}</button>`; }).join('')}
    </nav>`;
  }
  /** Le panneau de droite, seulement dans Questions et FAQ (dossier du 27/11). */
  function htmlPanneau(s) {
    if (s.id !== 'questions' && s.id !== 'faq') return '';
    const faq = S.faq.filter((m) => !m.supprime).slice(0, 6);
    const enLigne = S.enLigne.slice(0, 12);
    return `<aside class="cm-panneau" aria-label="FAQ et membres en ligne">
      ${s.id === 'questions' ? `<section class="cm-panneau__bloc"><h2>💡 Déjà répondu dans la FAQ</h2>
        ${faq.length ? faq.map((m) => `<button type="button" class="cm-panneau__faq" data-cm-aller="faq" data-cm-cible="${esc(m.id)}">${esc(String(m.contenu).split('\n')[0].slice(0, 90))}</button>`).join('') : '<p class="cm-panneau__vide">La FAQ se remplit avec les meilleures réponses des coachs.</p>'}
      </section>` : ''}
      <section class="cm-panneau__bloc"><h2><span class="cm-point"></span>En ligne · ${enLigne.length}</h2>
        ${enLigne.length ? `<ul class="cm-enligne">${enLigne.map((p) => `<li><span class="cm-av cm-av--xs ${p.coach ? 'cm-av--coach' : ''}">${esc(initiales(p.nom))}</span>${esc(p.nom)}${p.coach ? ' <em class="cm-coach">Coach</em>' : ''}</li>`).join('')}</ul>` : '<p class="cm-panneau__vide">Personne d’autre pour le moment.</p>'}
      </section>
    </aside>`;
  }

  /** Les outils prêtés aux vues de salon (assets/communaute-salons.js). */
  function outils() {
    return { S, esc, texte, quand, initiales, sb, htmlMessage, dansOnglet, resolu, ongletsDe, estReelSeance, rubriqueDe,
      recharger: async () => { await chargerSalon(S.vue); rendreSalon(); },
      aller, quitterVers: (c) => quitterVers(c), rendreSalon, deposerPhotos: (f) => televerserPhotos(f, 4) };
  }

  function rendreSalon() {
    const centre = document.querySelector('#communauteApp [data-cm-centre]');
    const s = salonCourant();
    if (!s) { centre.innerHTML = '<p class="cm-vide">Ce salon n’existe pas, ou tu n’y as pas accès.</p>'; return; }
    // Un salon sans « Toutes » (la Bibliothèque) s ouvre sur sa première rubrique.
    if (SANS_TOUS.includes(s.id) && S.onglet === 'tous' && ongletsDe(s).length) S.onglet = (ongletsDe(s).find((o) => o.ouverture) || ongletsDe(s)[0]).id;
    const reserve = !S.coach && S.ecrire && S.ecrire[s.id] === false;
    const reponse = S.repondreA ? (S.messages.find((m) => m.id === S.repondreA) || null) : null;
    const epingles = S.messages.filter((m) => m.epingle && !m.supprime);
    const visibles = S.messages.filter((m) => dansOnglet(m, S.onglet));
    const rubriques = ongletsDe(s).filter((o) => o.type !== 'statut' && o.type !== 'vue');
    const ongletActuel = ongletsDe(s).find((o) => o.id === S.onglet);
    const panneau = ''; // le panneau « en ligne » est retiré (réunion du 02/12)
    const forum = FORUMS.includes(s.id);
    // La vue propre au salon (maquette du 27/11) ; sans vue, le fil de discussion classique.
    const V = (window.CommunauteSalons && window.CommunauteSalons.vue(s, outils(), visibles)) || {};
    // Un salon publié par les coachs : un membre n y voit pas de bouton « Publier » (il commente par « Répondre »).
    // Forum : la publication ouverte (par défaut la plus récente de l onglet).
    let sel = null;
    if (forum) {
      sel = visibles.find((m) => m.id === S.selection) || (S.nouvelle ? null : visibles[visibles.length - 1]) || null;
      if (sel && !S.nouvelle) { S.selection = sel.id; S.ouverts.add(sel.id); }
    }
    const reponseForum = forum && sel && !S.nouvelle ? sel
      : (s.id === 'resultats' && S.resParent ? (S.messages.concat(...Object.values(S.reponses)).find((m) => m.id === S.resParent) || null) : null);
    const composer = forum ? (S.nouvelle ? (reserve ? 'aucun' : 'bas') : (sel ? 'bas' : 'aucun')) : (reponse ? 'bas' : (V.composer === 'replie' && reserve ? 'aucun' : (V.composer || 'bas')));
    const vide = `<div class="cm-vide cm-vide--grand"><span>${esc(ongletActuel ? ongletActuel.icone || s.icone : s.icone)}</span><b>${S.onglet === 'tous' ? 'Aucun message pour l’instant.' : 'Rien dans cet onglet pour l’instant.'}</b><small>${V.videAide || (reserve ? 'Les coachs publieront ici.' : S.onglet === 'miennes' ? 'Ce que tu publies ici apparaîtra dans cet onglet.' : 'Lance la conversation.')}</small></div>`;
    // 25/12 (Manu, ordre de Discord) : sur téléphone, dans la liste des questions, on écrit EN BAS, là où on arrive.
    const petitEcran = !!(window.matchMedia && window.matchMedia('(max-width: 1023.98px)').matches) && !S.forumDetail && !S.nouvelle;
    const titreDe = (m) => { const l = String(m.contenu || '').split('\n').map((x) => x.trim()).filter(Boolean)[0] || (m.piece && m.piece.audio ? '🎤 Message vocal' : m.piece && m.piece.images && m.piece.images.length ? '📷 Image' : '…'); return l.replace(/[*_`#>]/g, '').slice(0, 90); };
    const fil = forum
      ? `<div class="cm-forum ${S.forumDetail || S.nouvelle ? 'mob-detail' : 'mob-liste'}">
          <div class="cm-forum__liste" role="list">${visibles.length ? (FORUM_RECENT_EN_HAUT.includes(s.id) ? visibles.slice().reverse() : visibles).map((m) => {
            const o = V.options ? (V.options(m) || {}) : {};
            const n = (S.reponses[m.id] || []).filter((r) => !r.supprime).length;
            return `<button type="button" role="listitem" class="cm-post ${sel && sel.id === m.id && !S.nouvelle ? 'est-actif' : ''}" data-cm-sel="${esc(m.id)}" data-cm-texte="${esc(String(m.contenu || '').toLowerCase().slice(0, 600))}">
              <span class="cm-post__t">${m.epingle ? '📌 ' : ''}${esc(titreDe(m))}</span>
              <span class="cm-post__m">${esc(m.auteur_nom || 'Membre')} · ${esc(quand(m.created_at))}${n ? ` · 💬 ${n}` : ''}</span>
              ${o.badge || o.liste ? `<span class="cm-post__b">${o.liste || ''}${o.badge || ''}</span>` : ''}</button>`;
          }).join('') : '<p class="cm-vide">Aucune publication dans cet onglet.</p>'}</div>
          <div class="cm-forum__detail"><button type="button" class="cm-forum__retour" data-cm-forum-retour>← Toutes les publications</button>${S.nouvelle ? `<div class="cm-forum__nouvelle"><b>Nouvelle publication</b><button type="button" class="cm-lien-sourd" data-cm-nouvelle-annuler>Annuler</button></div>`
            : sel ? htmlMessage(sel, false, Object.assign({ classe: 'cm-msg--ouvert' }, V.options ? V.options(sel) : {})) : vide}</div>
        </div>`
      : V.corps != null ? V.corps
      : (visibles.length ? visibles.map((m) => htmlMessage(m, false, V.options ? V.options(m) : null)).join('') : vide);
    const formulaire = composer === 'aucun' ? '' : `
        <form class="cm-composer ${reserve && !reponse ? 'est-reserve' : ''} ${composer === 'replie' ? 'est-replie' : ''}" data-cm-composer>
          ${composer === 'replie' ? `<button type="button" class="cm-composer__ouvrir" data-cm-composer-ouvrir>✎ ${esc(V.publier || 'Publier dans ce salon')}</button>` : ''}
          ${reponseForum ? `<div class="cm-composer__reponse">Répondre à <b>${esc(reponseForum.auteur_nom)}</b> dans cette publication</div>` : ''}
          ${reponse && !reponseForum ? `<div class="cm-composer__reponse">Réponse à <b>${esc(reponse.auteur_nom)}</b> : ${esc(String(reponse.contenu).slice(0, 80))}… <button type="button" data-cm-annuler-reponse aria-label="Annuler la réponse">✕</button></div>` : ''}
          ${reserve && !reponse && !reponseForum
            ? '<p class="cm-composer__info">Seuls les coachs publient dans ce salon. Clique sur « Répondre » sous un message pour le commenter.</p>'
            : `${!reponse && !reponseForum && rubriques.length ? `<label class="cm-rubrique">Rubrique <select data-cm-rubrique><option value="">Aucune</option>${rubriques.map((o) => `<option value="${esc(o.id)}" ${S.onglet === o.id ? 'selected' : ''}>${esc(o.icone || '')} ${esc(o.nom)}</option>`).join('')}</select></label>` : ''}
               ${!reponse && !reponseForum && V.aide ? `<p class="cm-composer__aide">${V.aide}</p>` : ''}
               <div class="cm-apercus" data-cm-apercus>${htmlApercus()}</div>
               <div class="cm-outils"><label class="cm-photo-btn" title="Joindre des photos (4 au plus)" aria-label="Joindre des photos"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/></svg><input type="file" accept="image/*" multiple data-cm-photos hidden></label>${window.T360Emoji ? window.T360Emoji.bouton('[data-cm-saisie]') : ''}${window.T360Vocal ? window.T360Vocal.bouton() : ''}</div>
               <textarea data-cm-saisie rows="1" maxlength="4000" placeholder="${esc(reponse || reponseForum ? 'Ta réponse…' : (V.placeholder || 'Écris dans ' + s.nom + '…'))}" aria-label="Message"></textarea>
               <button type="submit" class="cm-envoyer" aria-label="Envoyer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg></button>`}
          <p class="cm-composer__erreur" data-cm-erreur hidden></p>
        </form>`;
    centre.innerHTML = `
      <div class="cm-salon-vue ${forum ? 'est-forum' + (S.forumDetail || S.nouvelle ? ' forum-detail' : ' forum-liste') : ''} cm-vue--${esc(s.id)}">
       <div class="cm-salon-principal">
        <div class="cm-entete">
        <header class="cm-salon-tete">
          <div class="cm-salon-titre"><h1>${esc(s.icone)} ${esc(s.nom)}</h1>${s.description ? `<button type="button" class="cm-info" aria-label="À propos de ce salon" aria-expanded="false" onclick="const e=this.closest('.cm-entete');this.setAttribute('aria-expanded',e.classList.toggle('info-ouverte'))">i</button><p>${esc(s.description)}</p>` : ''}</div>
          <div class="cm-salon-tete__actions">${forum && !reserve && !V.sansNouvelle ? '<button type="button" class="cs-btn-l" data-cm-nouvelle>✎ Nouvelle publication</button>' : ''}${V.action || (reserve ? '<span class="cm-officiel">Publié par l’équipe</span>' : '')}</div>
        </header>
        ${htmlOnglets(s)}
        </div>
        ${V.enBasAuTelephone && petitEcran ? '' : (V.avant || '')}
        ${!forum && !V.sansEpingles && epingles.length && (S.onglet === 'tous' || (s.id === 'presentations' && S.onglet === 'membres')) ? `<div class="cm-epingles">${epingles.map((m) => `<button type="button" class="cm-epingles__item" data-cm-cible="${esc(m.id)}">📌 Épinglé · ${esc(String(m.contenu).slice(0, 90))}${String(m.contenu).length > 90 ? '…' : ''}</button>`).join('')}</div>` : ''}
        <div class="cm-fil-principal ${V.classeFil || ''}" data-cm-fil>${fil}</div>
        ${SALONS_RISQUE.includes(s.id) ? '<p class="cm-risque">Résultats passés, non représentatifs des résultats futurs. Le trading comporte un risque de perte en capital.</p>' : ''}
        ${V.enBasAuTelephone && petitEcran ? (V.avant || '') : ''}
        ${formulaire}
       </div>
       ${panneau}
      </div>`;
    const ent = centre.querySelector('.cm-entete');
    if (ent) centre.style.setProperty('--cm-entete-h', ent.offsetHeight + 'px');
    // 25/12 (Manu) : l ordre de Discord. Le plus ancien en haut, le plus récent en bas, et on arrive EN BAS,
    // sur le dernier message. Exceptions voulues : Résultats, FAQ et Boutique (pages qu on consulte), et les
    // pages qui ne sont pas des suites de messages (Événements, Podiums, Pièges), qui s ouvrent en haut.
    // 25/12 : la rubrique ouverte reste visible dans la bande des rubriques (sur téléphone elle défile de côté).
    const oa = centre.querySelector('.cm-onglets .cm-onglet.est-actif');
    if (oa && oa.parentElement.scrollWidth > oa.parentElement.clientWidth + 1) oa.parentElement.scrollLeft = Math.max(0, oa.offsetLeft - 16);
    const liste = forum ? centre.querySelector('.cm-forum__liste') : null;
    const detail = forum ? centre.querySelector('.cm-forum__detail') : null;
    const listeSeule = !!(liste && detail && getComputedStyle(detail).display === 'none'); // téléphone : la liste des publications
    if (!forum && !V.hautDePage && centre.querySelector('[data-cm-fil]')) collerEnBas(centre);
    else if (forum && !FORUM_RECENT_EN_HAUT.includes(s.id) && listeSeule) collerEnBas(centre);
    else { decoller(); centre.scrollTop = 0; }
    if (liste && !FORUM_RECENT_EN_HAUT.includes(s.id) && !listeSeule) liste.scrollTop = liste.scrollHeight; // ordinateur : la colonne des publications
    const t = centre.querySelector('[data-cm-saisie]');
    if (t) { t.addEventListener('input', () => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 220) + 'px'; }); if (reponse || S.nouvelle) t.focus(); }
    if (window.CommunauteSalons && window.CommunauteSalons.brancher) window.CommunauteSalons.brancher(centre, s, outils());
  }

  /* ── La navigation ─────────────────────────────────────────────────────── */
  async function aller(vue, cible) {
    fermerMenuSalon(); // 12/12 (Manu) : le menu d un salon ne reste jamais ouvert en changeant de page
    // Déjà dans la salle live : « Live » dans le menu n la recharge pas (on y reste).
    // 11/12 (Manu) : comme Discord, la salle reste connectée quand on va sur le journal ou ailleurs.
    // Retour sur « Live » = on la retrouve telle quelle (pas de rechargement, pas de reconnexion).
    if (vue === 'live' && Salle.dedans()) { S.vue = 'live'; Salle.montrer(); majNav('live'); return; }
    Salle.auFond();
    if (S.vue !== vue) { S.forumDetail = false; S.onglet = 'tous'; S.prVille = null; S.selection = null; S.nouvelle = false; S.resSeance = null; S.resParent = null; S.menuAlerte = false; }
    S.vue = vue;
    S.repondreA = null;
    S.ouverts = new Set();
    fermerTiroir();
    rendreSalons();
    const app = document.getElementById('communauteApp');
    if (app) app.classList.toggle('mode-accueil', (vue === 'accueil' || vue === 'live' || vue === 'brief'));
    if (!['accueil', 'live', 'brief'].includes(vue)) { try { localStorage.setItem('t360.communaute.vue', vue); } catch (e) { /* rien */ } }
    majNav();
    if (vue === 'accueil') { await rendreAccueil(); return; }
    if (vue === 'live') { await rendreLive(); return; }
    if (vue === 'brief') { await rendreBrief(); return; }
    const centre = document.querySelector('#communauteApp [data-cm-centre]');
    if (vue === 'messages') {
      if (!window.CommunauteMP) { centre.innerHTML = '<p class="cm-vide">La messagerie n’a pas pu se charger.</p>'; return; }
      await window.CommunauteMP.rendre(centre, ctxMP(), cible || null);
      return;
    }
    if (vue === 'admin') {
      if (!S.admin || !window.CommunauteAdmin) { centre.innerHTML = '<p class="cm-vide">Cette page est réservée aux administrateurs de la communauté.</p>'; return; }
      const cible = S.cibleAdmin; S.cibleAdmin = null;
      await window.CommunauteAdmin.rendre(centre, { sb, cible, apresEnregistrement: async () => { await chargerSalons(); rendreSalons(); } });
      return;
    }
    centre.innerHTML = '<p class="cm-attente">Chargement…</p>';
    try {
      if (!(await chargerSalon(vue))) return;
      if (vue === 'questions' || vue === 'faq') {
        const { data: faq } = await sb().from('communaute_messages').select('id, contenu, supprime').eq('salon_id', 'faq').is('parent_id', null).eq('supprime', false).order('created_at', { ascending: false }).limit(8);
        S.faq = faq || [];
      }
      S.luAvant = S.lectures[vue] || null; // « Nouveau » sous les annonces : lu AVANT cette ouverture
      if (cible && vue === 'resultats') S.resSeance = cible;
      if (cible && FORUMS.includes(vue)) {
        const racine = S.messages.find((m) => m.id === cible) ? cible : Object.keys(S.reponses).find((p) => (S.reponses[p] || []).some((r) => r.id === cible));
        if (racine) { S.selection = racine; S.onglet = 'tous'; }
      }
      // Un lien vers une ressource d un salon sans « Toutes » : on ouvre SA rubrique.
      if (cible && SANS_TOUS.includes(vue)) { const mc = S.messages.find((m) => m.id === cible); if (mc && rubriqueDe(mc)) { S.onglet = rubriqueDe(mc); S.prVille = null; } }
      rendreSalon();
      marquerLu(vue);
      if (cible) {
        const parent = S.messages.find((m) => m.id === cible) ? cible : Object.keys(S.reponses).find((p) => (S.reponses[p] || []).some((r) => r.id === cible));
        if (parent && parent !== cible) { S.ouverts.add(parent); rendreSalon(); }
        const el = document.getElementById('cm-m-' + cible);
        if (el && el.tagName === 'DETAILS') el.open = true;
        if (el) { decoller(); el.scrollIntoView({ block: 'center' }); el.classList.add('est-cible'); setTimeout(() => el.classList.remove('est-cible'), 2200); }
      }
    } catch (e) {
      console.error('[COMMUNAUTÉ] salon', vue, e);
      centre.innerHTML = '<p class="cm-vide">Ce salon n’a pas pu être chargé. Vérifie ta connexion et réessaie.</p>';
    }
  }

  /** Un vocal enregistré : on le dépose dans le stockage, puis on l envoie comme un message. */
  async function envoyerVocal(blob, type, duree, ext) {
    const app = document.getElementById('communauteApp');
    const err = app && app.querySelector('[data-cm-erreur]');
    try {
      if (blob.size > 24 * 1024 * 1024) throw new Error('vocal trop long');
      const chemin = `membres/${S.moi}/${(crypto.randomUUID && crypto.randomUUID()) || Date.now() + '-' + Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await sb().storage.from('communaute-fichiers').upload(chemin, blob, { contentType: type.split(';')[0], upsert: false, cacheControl: '31536000' });
      if (error) throw error;
      S.vocal = { url: sb().storage.from('communaute-fichiers').getPublicUrl(chemin).data.publicUrl, duree };
      await envoyer();
    } catch (e) {
      console.warn('[COMMUNAUTÉ] vocal :', e && e.message);
      if (err) { err.textContent = 'Vocal non envoyé : ' + ((e && e.message) || 'réessaie'); err.hidden = false; }
    } finally { S.vocal = null; }
  }

  async function envoyer() {
    const app = document.getElementById('communauteApp');
    const t = app.querySelector('[data-cm-saisie]');
    const err = app.querySelector('[data-cm-erreur]');
    if (!t) return;
    const contenu = t.value.trim();
    if (!contenu && !S.photos.length && !S.vocal) return;
    if (S.photosEnCours) { if (err) { err.textContent = 'Attends la fin de l’envoi des photos.'; err.hidden = false; } return; }
    t.disabled = true;
    const ligne = { salon_id: S.vue, contenu };
    if (S.photos.length || S.vocal) {
      ligne.piece = { app: true, images: S.photos.slice(0, 4) };
      if (S.vocal) ligne.piece.audio = { url: S.vocal.url, duree: S.vocal.duree };
    }
    const enForum = FORUMS.includes(S.vue);
    if (enForum && !S.nouvelle && S.selection) ligne.parent_id = S.selection;
    else if (S.vue === 'resultats' && S.resParent && !S.repondreA) ligne.parent_id = S.resParent;
    else if (S.repondreA) ligne.parent_id = S.repondreA;
    const rub = app.querySelector('[data-cm-rubrique]');
    if (!S.repondreA && rub && rub.value) ligne.onglet = rub.value;
    // 07/12 (Nadir) : le message envoyé restait dans la zone de saisie. Le rafraîchissement en
    // direct (notre propre message qui revient) gardait le texte comme « brouillon » et le remettait.
    // Le texte en cours d envoi est donc retenu, et le champ vidé dès que l envoi a réussi.
    S.enEnvoi = contenu;
    const { data: cree, error } = await sb().from('communaute_messages').insert(ligne).select('id').maybeSingle();
    t.disabled = false;
    if (!error) { t.value = ''; S.dernierEnvoye = contenu; }
    S.enEnvoi = null;
    if (error) {
      console.warn('[COMMUNAUTÉ] envoi refusé :', error.message);
      if (err) { err.textContent = 'Message non envoyé : ' + (/row-level|policy/i.test(error.message) ? 'tu ne peux pas écrire ici.' : 'vérifie ta connexion et réessaie.'); err.hidden = false; }
      return;
    }
    const parent = S.repondreA;
    S.repondreA = null;
    S.photos = [];
    if (enForum && S.nouvelle) { S.nouvelle = false; if (cree) S.selection = cree.id; }
    if (parent) S.ouverts.add(parent);
    await chargerSalon(S.vue);
    rendreSalon();
    marquerLu(S.vue);
    const champ = document.querySelector('#communauteApp [data-cm-saisie]');
    if (champ) champ.focus();
  }

  /* ── Les gestes ────────────────────────────────────────────────────────── */
  async function clic(e) {
    const b = e.target.closest('button, a');
    if (!b) { if (e.target.closest('[data-cm-voile]')) fermerTiroir(); return; }
    const d = b.dataset;
    if (d.cmMenu !== undefined) return document.getElementById('communauteApp').classList.toggle('tiroir-ouvert');
    if (d.cmQuitterVers) return quitterVers(d.cmQuitterVers);
    if (d.cmAller) return aller(d.cmAller, d.cmCible);
    if (d.cmCible) {
      const el = document.getElementById('cm-m-' + d.cmCible);
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('est-cible'); setTimeout(() => el.classList.remove('est-cible'), 2200); }
      return;
    }
    if (d.cmComposerOuvrir !== undefined) { const f = b.closest('[data-cm-composer]'); f.classList.remove('est-replie'); const t = f.querySelector('[data-cm-saisie]'); if (t) t.focus(); return; }
    if (d.cmMp) { aller('messages', d.cmMp); return; }
    if (d.cmAlertes !== undefined) { S.menuAlerte = !S.menuAlerte; rendreSalon(); return; }
    if (d.cmAlerteNiveau) {
      const niveau = d.cmAlerteNiveau; S.alertes = S.alertes || {}; S.alertes[S.vue] = niveau; S.menuAlerte = false; rendreSalon();
      const { error } = await sb().from('communaute_alertes').upsert({ user_id: S.moi, salon_id: S.vue, niveau }, { onConflict: 'user_id,salon_id' });
      if (error) console.warn('[COMMUNAUTÉ] alertes :', error.message);
      return;
    }
    if (d.cmPhotoRetirer !== undefined) { S.photos.splice(Number(d.cmPhotoRetirer), 1); majApercus(); return; }
    if (d.cmForumRetour !== undefined) { S.forumDetail = false; S.nouvelle = false; rendreSalon(); return; } // rendreSalon place l écran (en bas, ordre de Discord ; en haut pour la FAQ)
    if (d.cmSel) { S.forumDetail = true; S.selection = d.cmSel; S.nouvelle = false; S.repondreA = null; rendreSalon(); const det = document.querySelector('#communauteApp .cm-forum__detail'); if (det) { decoller(); det.scrollIntoView({ block: 'start' }); } return; }
    if (d.cmNouvelle !== undefined) { S.nouvelle = true; S.repondreA = null; rendreSalon(); return; }
    if (d.cmNouvelleAnnuler !== undefined) { S.nouvelle = false; rendreSalon(); return; }
    if (d.cmOnglet) { if (!(S.onglet === 'carte' && d.cmOnglet === 'membres')) S.prVille = null; /* 30/12 : la ville choisie sur la carte suit dans « Membres » */ S.onglet = d.cmOnglet; S.selection = null; S.nouvelle = false; S.resSeance = null; rendreSalon(); return; }
    if (d.cmRepondre) { S.repondreA = d.cmRepondre; S.ouverts.add(d.cmRepondre); rendreSalon(); return; }
    if (d.cmAnnulerReponse !== undefined) { S.repondreA = null; rendreSalon(); return; }
    if (d.cmDeplier) { S.ouverts.add(d.cmDeplier); rendreSalon(); return; }
    if (d.cmReac) return reagir(d.cmReac, d.emoji);
    if (d.cmVocal !== undefined && window.T360Vocal) { const f = b.closest('form'); if (f) window.T360Vocal.demarrer(f, envoyerVocal); return; }
    if (d.emojiReaction && window.T360Emoji) { const id = d.emojiReaction; window.T360Emoji.choisir(b, (e) => reagir(id, e)); return; }
    if (d.cmEditionAnnuler !== undefined) return finEdition(b.closest('.cm-msg'), false);
    if (d.cmEditionOk !== undefined) return finEdition(b.closest('.cm-msg'), true);
    if (d.cmSupprimer) {
      if (!confirm('Supprimer ce message ?')) return;
      await sb().from('communaute_messages').update({ supprime: true }).eq('id', d.cmSupprimer);
      await chargerSalon(S.vue); rendreSalon(); return;
    }
    if (d.cmEpingler) {
      const m = S.messages.find((x) => x.id === d.cmEpingler);
      await sb().from('communaute_messages').update({ epingle: !(m && m.epingle) }).eq('id', d.cmEpingler);
      await chargerSalon(S.vue); rendreSalon(); return;
    }
    if (d.cmModifier) return modifier(d.cmModifier);
  }

  document.addEventListener('keydown', (e) => {
    const app = document.getElementById('communauteApp');
    if (!app || app.hidden || S.vue === 'accueil') return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); const r = app.querySelector('[data-cm-recherche]'); if (r) { app.classList.add('tiroir-ouvert'); r.focus(); r.select(); } }
  });

  function clavier(e) {
    if (e.key === 'Escape') {
      if (document.getElementById('communauteApp').classList.contains('tiroir-ouvert')) return fermerTiroir();
      if (S.repondreA) { S.repondreA = null; return rendreSalon(); }
      return;
    }
    // Entrée envoie, Maj + Entrée va à la ligne (comme Discord et Slack).
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches('[data-cm-saisie]')) { e.preventDefault(); envoyer(); }
  }

  /* 17/12 17h10 (Manu) : « comme sur Discord », en passant sur une réaction on voit QUI a réagi.
     Souris : survol. Doigt : appui long (le simple appui pose ou retire toujours la réaction).
     Les noms viennent de l annuaire de la communauté (rpc communaute_annuaire), chargé une fois,
     et en attendant des auteurs des messages déjà affichés. */
  let annuaireReac = null;
  function chargerNomsReac() {
    if (!annuaireReac) annuaireReac = sb().rpc('communaute_annuaire').then(({ data }) => { S.noms = S.noms || {}; (data || []).forEach((x) => { if (x.id && x.nom) S.noms[x.id] = x.nom; }); }).catch(() => {});
    return annuaireReac;
  }
  function nomReac(uid) {
    if (uid === S.moi) return 'Toi';
    if (S.noms && S.noms[uid]) return S.noms[uid];
    const m = S.messages.find((x) => x.user_id === uid) || Object.values(S.reponses).flat().find((x) => x.user_id === uid);
    return (m && m.auteur_nom) || 'Un membre';
  }
  // Discord : 3 noms au survol, puis « et N autres » ; un clic sur « N autres » donne toute la liste.
  const QUI_MAX = 3;
  function nomsQuiAReagi(id, emoji) {
    const qui = (S.reactions[id] || []).filter((r) => r.emoji === emoji).map((r) => r.user_id);
    return qui.sort((a, b) => (a === S.moi) - (b === S.moi)).map(nomReac);
  }
  function texteQuiAReagi(id, emoji) {
    const noms = nomsQuiAReagi(id, emoji);
    const vus = noms.slice(0, QUI_MAX); const reste = noms.length - vus.length;
    const liste = vus.length > 1 ? `${vus.slice(0, -1).join(', ')}${reste ? ', ' + vus[vus.length - 1] : ' et ' + vus[vus.length - 1]}` : (vus[0] || '');
    return `${liste}${reste ? ` et ${reste} autre${reste > 1 ? 's' : ''}` : ''}`;
  }
  function brancherQuiAReagi(racine) {
    let bulle = null; let minuteur = 0; let appui = 0; let courant = null;
    const cible = (e) => { const b = e.target.closest && e.target.closest('.cm-reac[data-cm-reac]:not(.cm-reac--ajout)'); return b && racine.contains(b) ? b : null; };
    const cacher = () => { clearTimeout(minuteur); courant = null; if (bulle) { bulle.remove(); bulle = null; } };
    const cacherBientot = () => { clearTimeout(minuteur); minuteur = setTimeout(cacher, 250); };
    const placer = (b) => {
      const r = b.getBoundingClientRect(); const rr = racine.getBoundingClientRect();
      const w = bulle.offsetWidth; const h = bulle.offsetHeight;
      let x = r.left + r.width / 2 - w / 2; x = Math.max(8, Math.min(x, window.innerWidth - w - 8));
      let y = r.top - h - 8; if (y < 8) y = r.bottom + 8;
      bulle.style.left = (x - rr.left) + 'px'; bulle.style.top = (y - rr.top) + 'px';
    };
    const creer = () => {
      if (bulle) return;
      bulle = document.createElement('div'); bulle.className = 'cm-qui-reac'; bulle.setAttribute('role', 'tooltip');
      bulle.addEventListener('mouseenter', () => clearTimeout(minuteur));
      bulle.addEventListener('mouseleave', () => { if (!bulle || !bulle.classList.contains('est-liste')) cacherBientot(); });
      bulle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (e.target.closest('[data-qui-fermer]')) return cacher();
        if (e.target.closest('[data-qui-tous]') && courant) liste(courant);
      });
      racine.appendChild(bulle);
    };
    const resume = (b) => {
      if (!b.isConnected) return;
      const noms = nomsQuiAReagi(b.dataset.cmReac, b.dataset.emoji); if (!noms.length) return;
      creer(); bulle.classList.remove('est-liste');
      const vus = noms.slice(0, QUI_MAX); const reste = noms.length - vus.length;
      let txt;
      if (noms.length === 1 && noms[0] === 'Toi') txt = '<b>Tu</b> as réagi';
      else {
        const t = reste ? vus.map(esc).join(', ') : (vus.length > 1 ? `${vus.slice(0, -1).map(esc).join(', ')} et ${esc(vus[vus.length - 1])}` : esc(vus[0]));
        txt = `<b>${t}</b>${reste ? ` et <button type="button" class="cm-qui-reac__autres" data-qui-tous>${reste} autre${reste > 1 ? 's' : ''}</button>` : ''} ${noms.length > 1 ? 'ont' : 'a'} réagi`;
      }
      bulle.innerHTML = `<span class="cm-qui-reac__t">${txt}</span>`;
      placer(b);
    };
    const liste = (b) => {
      const noms = nomsQuiAReagi(b.dataset.cmReac, b.dataset.emoji);
      creer(); clearTimeout(minuteur); bulle.classList.add('est-liste');
      bulle.innerHTML = `<div class="cm-qui-reac__tete"><span>${noms.length} réaction${noms.length > 1 ? 's' : ''}</span><button type="button" class="cm-qui-reac__x" data-qui-fermer aria-label="Fermer">✕</button></div><ul class="cm-qui-reac__l">${noms.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`;
      placer(b);
    };
    const montrer = async (b) => { cacher(); courant = b; resume(b); await chargerNomsReac(); if (courant === b && bulle && !bulle.classList.contains('est-liste')) resume(b); };
    racine.addEventListener('mouseover', (e) => { const b = cible(e); if (b && !b.contains(e.relatedTarget)) { if (courant === b && bulle) { clearTimeout(minuteur); return; } clearTimeout(minuteur); minuteur = setTimeout(() => montrer(b), 250); } });
    racine.addEventListener('mouseout', (e) => { const b = cible(e); if (b && !b.contains(e.relatedTarget) && !(bulle && bulle.contains(e.relatedTarget))) { if (bulle && bulle.classList.contains('est-liste')) return; cacherBientot(); } });
    racine.addEventListener('touchstart', (e) => {
      if (bulle && !bulle.contains(e.target) && !cible(e)) cacher();
      const b = cible(e); if (!b) return; clearTimeout(appui);
      appui = setTimeout(() => { S.appuiReac = Date.now(); montrer(b); }, 450);
    }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach((t) => racine.addEventListener(t, () => clearTimeout(appui), { passive: true }));
    document.addEventListener('mousedown', (e) => { if (bulle && bulle.classList.contains('est-liste') && !bulle.contains(e.target)) cacher(); });
    racine.addEventListener('scroll', (e) => { if (bulle && !bulle.contains(e.target)) cacher(); }, true);
  }

  async function reagir(id, emoji) {
    const mien = (S.reactions[id] || []).some((r) => r.user_id === S.moi && r.emoji === emoji);
    const c = sb();
    if (mien) await c.from('communaute_reactions').delete().eq('message_id', id).eq('user_id', S.moi).eq('emoji', emoji);
    else await c.from('communaute_reactions').insert({ message_id: id, emoji });
    const { data } = await c.from('communaute_reactions').select('message_id, user_id, emoji').eq('message_id', id);
    S.reactions[id] = data || [];
    const el = document.querySelector(`#cm-m-${CSS.escape(id)} .cm-reacs`);
    const m = S.messages.find((x) => x.id === id) || Object.values(S.reponses).flat().find((x) => x.id === id);
    if (el && m) el.outerHTML = htmlReactions(m);
  }

  /* ── MODIFIER UN MESSAGE, SUR PLACE (16/12, Nadir : « comme Discord », plus de fenêtre du navigateur) ──
     Le texte devient un champ à la même place. Entrée enregistre, Maj + Entrée va à la ligne,
     Échap annule. Inspiration : l édition en ligne de Discord et de Slack. */
  function modifier(id) {
    const m = S.messages.find((x) => x.id === id) || Object.values(S.reponses).flat().find((x) => x.id === id);
    const art = document.getElementById('cm-m-' + id);
    if (!m || !art || art.querySelector('.cm-edition')) return;
    const zone = art.querySelector('.cm-msg__corps'); if (!zone) return;
    const texteEl = art.querySelector('[data-cm-texte]');
    const form = document.createElement('div'); form.className = 'cm-edition';
    form.innerHTML = `<textarea data-cm-edition rows="2" maxlength="4000" aria-label="Modifier ton message"></textarea>
      <div class="cm-edition__pied"><span>Échap pour <button type="button" class="cm-lien" data-cm-edition-annuler>annuler</button> · Entrée pour <button type="button" class="cm-lien" data-cm-edition-ok>enregistrer</button></span>${window.T360Emoji ? window.T360Emoji.bouton('[data-cm-edition]') : ''}</div>`;
    const t = form.querySelector('textarea'); t.value = m.contenu || '';
    if (texteEl) { texteEl.hidden = true; texteEl.after(form); }
    else { const tete = zone.querySelector('.cm-msg__tete'); (tete || zone.firstChild).after(form); }
    art.dataset.edition = id;
    const ajuster = () => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 320) + 'px'; };
    t.addEventListener('input', ajuster);
    t.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finEdition(art, false); }
      else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); finEdition(art, true); }
    });
    ajuster(); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
  }
  async function finEdition(art, enregistrer) {
    if (!art) return;
    const id = art.dataset.edition; const form = art.querySelector('.cm-edition');
    const t = form && form.querySelector('textarea');
    const m = S.messages.find((x) => x.id === id) || Object.values(S.reponses).flat().find((x) => x.id === id);
    const fin = () => { if (form) form.remove(); const tx = art.querySelector('[data-cm-texte]'); if (tx) tx.hidden = false; delete art.dataset.edition; };
    if (!enregistrer || !t || !m) return fin();
    const nouveau = t.value.trim();
    if (!nouveau || nouveau === String(m.contenu || '').trim()) return fin();
    t.disabled = true;
    const { error } = await sb().from('communaute_messages').update({ contenu: nouveau.slice(0, 4000) }).eq('id', id);
    if (error) { t.disabled = false; const p = form.querySelector('.cm-edition__pied span'); if (p) p.textContent = 'Pas enregistré : ' + error.message; return; }
    await chargerSalon(S.vue); rendreSalon();
  }

  function fermerTiroir() { const a = document.getElementById('communauteApp'); if (a) a.classList.remove('tiroir-ouvert'); }

  /* ── Le temps réel ─────────────────────────────────────────────────────── */
  function brancherTempsReel() {
    const c = sb();
    if (!c || S.canal || !c.channel) return;
    let attente = null;
    const rafraichir = (salon) => {
      clearTimeout(attente);
      attente = setTimeout(async () => {
        const app = document.getElementById('communauteApp');
        const ouvert = app && !app.hidden;
        if (ouvert && salon && salon === S.vue) {
          const centre = app.querySelector('[data-cm-centre]');
          const enBas = centre.scrollHeight - centre.scrollTop - centre.clientHeight < 140;
          const position = centre.scrollTop;
          const saisie = app.querySelector('[data-cm-saisie]');
          let brouillon = saisie ? saisie.value : '';
          // Un texte qu on vient d envoyer (ou en cours d envoi) n est pas un brouillon à remettre.
          if (brouillon && (brouillon.trim() === S.enEnvoi || brouillon.trim() === S.dernierEnvoye)) brouillon = '';
          await chargerSalon(S.vue); rendreSalon();
          const t = app.querySelector('[data-cm-saisie]');
          if (t && brouillon && brouillon.trim() !== S.dernierEnvoye) t.value = brouillon;   // ⚠️ un message entrant n efface pas ce qu on écrivait
          if (!enBas) { decoller(); centre.scrollTop = position; } // ⚠️ on garde la position de lecture
          marquerLu(S.vue);
        } else {
          await compterNonLus();
          if (ouvert && S.vue === 'accueil') rendreAccueil();
        }
      }, 250);
    };
    S.canal = c.channel('communaute')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'communaute_messages' }, (p) => rafraichir((p.new && p.new.salon_id) || (p.old && p.old.salon_id)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'communaute_reactions' }, () => { if (S.vue !== 'accueil') rafraichir(S.vue); })
      // Les membres en ligne (présence Supabase) : prénom et rôle seulement, jamais l email.
      .on('presence', { event: 'sync' }, () => {
        const etat = S.canal.presenceState();
        const vus = new Map();
        Object.values(etat).flat().forEach((p) => { if (p && p.id && p.id !== S.moi && !vus.has(p.id)) vus.set(p.id, { nom: p.nom, coach: !!p.coach }); });
        S.enLigne = [...vus.values()].sort((a, b) => (b.coach - a.coach) || String(a.nom).localeCompare(String(b.nom)));
        const app = document.getElementById('communauteApp');
        if (app && !app.hidden && (S.vue === 'questions' || S.vue === 'faq')) {
          const p = app.querySelector('.cm-panneau'); const s = salonCourant();
          if (p && s) p.outerHTML = htmlPanneau(s);
        }
      })
      .subscribe((statut) => {
        if (statut === 'SUBSCRIBED') S.canal.track({ id: S.moi, nom: S.prenom || 'Membre', coach: S.coach }).catch(() => null);
      });
  }

  /* ── Ouvrir, fermer, quitter vers un autre espace ──────────────────────── */
  let dejaInitialise = null;
  async function initialiser() {
    if (dejaInitialise) return dejaInitialise;
    dejaInitialise = (async () => {
      squelette();
      if (!(await identifier())) throw new Error('session absente');
      await chargerSalons();
      brancherTempsReel();
      if (window.CommunauteMP) window.CommunauteMP.compter(ctxMP()).then((n) => { S.nonLus.messages = n; majBadges(); }).catch(() => null);
      S.pret = true;
    })();
    // 04/12 : une initialisation bloquée (session en cours de rafraîchissement à l ouverture de l appli)
    // ne doit plus figer l Accueil ; après 10 s on abandonne et le prochain essai repart de zéro.
    const enCours = dejaInitialise;
    try { await Promise.race([enCours, new Promise((_, ko) => setTimeout(() => ko(new Error('initialisation trop longue')), 10000))]); }
    catch (e) { if (dejaInitialise === enCours && !S.pret) dejaInitialise = null; throw e; }
  }

  /** Ouvre la page Accueil ou Communauté (au-dessus de l espace courant, sous le menu). */
  /* Dans l'appli installée de Manu (html.t360-appli) : sa barre du bas fait le menu. Le Live passe
     par son onglet (la salle intégrée) ; Journal et Formation aussi, pour que l'onglet allumé suive. */
  const appli = () => document.documentElement.classList.contains('t360-appli') && window.T360Appli;
  /* 25/12 8h34 (Manu, capture) : dans le navigateur d un iPhone, la page entière avait glissé sous la barre
     d adresse, avec le titre du salon et le bouton des salons. Tant que la communauté est ouverte, la page
     entière n a aucune raison de défiler : si elle a bougé, on la remet en haut. Jamais pendant une saisie,
     le clavier du téléphone déplace l écran exprès pour montrer le champ. */
  function pageEnHaut() {
    const h = document.documentElement.classList;
    if (!h.contains('cm-ouverte') || h.contains('t360-appli')) return; // 25/12 10h52 : jamais dans l appli installée (pas de barre d adresse, et l iPhone floutait le bandeau du haut)
    const a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    const vv = window.visualViewport;
    if (window.scrollY > 0 || (vv && vv.offsetTop > 0)) window.scrollTo(0, 0);
  }
  window.addEventListener('scroll', pageEnHaut, { passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener('scroll', pageEnHaut, { passive: true });
  async function ouvrir(vue) {
    if (vue === 'live' && appli()) { window.T360Appli.aller('live'); finArrivee(); return; }
    squelette();
    const app = document.getElementById('communauteApp');
    app.hidden = false;
    document.documentElement.classList.add('cm-ouverte');
    if (window.reappliquerZoom) setTimeout(window.reappliquerZoom, 0); // 12/12 : le zoom choisi vaut aussi ici
    // 04/12 : l Accueil est à l écran, l attente de la formation ne doit plus tenir le voile.
    delete document.documentElement.dataset.attente;
    const centre = app.querySelector('[data-cm-centre]');
    // 07/12 (Manu, capture 12h20) : le bouton « Salons » s affichait aussi pendant le chargement de
    // l Accueil. Le mode Accueil est posé tout de suite, avant même le chargement.
    // 07/12, 13h39 (Manu) : seulement dans l appli, le site reste comme avant.
    if (appli() && (vue === 'accueil' || vue === 'live' || vue === 'brief')) app.classList.add('mode-accueil');
    // 07/12 (Manu) : sur l Accueil, le logo seul pendant le chargement, sans message.
    if (!S.pret) centre.innerHTML = vue === 'accueil' && appli() ? '<div class="ac-logo-attente" role="status" aria-label="Chargement de ton accueil"><span class="ac-logo-attente__marque"></span></div>' : '<p class="cm-attente">Chargement…</p>';
    majNav(vue === 'accueil' || vue === 'live' ? vue : vue === 'brief' ? 'accueil' : 'communaute');
    try {
      await initialiser();
    } catch (e) {
      console.error('[COMMUNAUTÉ] ouverture', e);
      centre.innerHTML = '<p class="cm-vide">La page n’a pas pu s’ouvrir. Reconnecte-toi, ou réessaie dans un instant.</p>';
      finArrivee();
      return;
    }
    let v = vue;
    if (!v) { try { v = localStorage.getItem('t360.communaute.vue'); } catch (e) { v = null; } }
    if (!v || (!['accueil', 'live', 'brief', 'messages'].includes(v) && !(v === 'admin' && S.admin) && !S.salons.some((s) => s.id === v))) v = ['accueil', 'live', 'brief'].includes(vue) ? vue : 'annonces';
    // ⛔ 04/12 (appli de Manu, ouverture à froid) : l Accueil restait sur l écran noir « TRADER 360 ».
    // L appli l ouvre 600 ms après la connexion, avant que tout soit chargé ; une erreur dans le rendu
    // sortait d ici sans retirer le voile de l arrivée. Le voile tombe maintenant QUOI QU IL ARRIVE,
    // et une page qui a échoué est redemandée une fois, un peu plus tard.
    try { await aller(v); }
    catch (e) {
      console.warn('[COMMUNAUTÉ] rendu de', v, 'en échec, nouvel essai :', e && e.message);
      setTimeout(() => { if (S.vue === v && !app.hidden) aller(v).catch((x) => console.error('[COMMUNAUTÉ] second essai', x)); }, 1500);
    } finally { finArrivee(); }
    centre.focus({ preventScroll: true });
  }
  /** Le voile de l arrivée (html[data-arrivee], posé dans le <head>) tombe : la page est prête. */
  function finArrivee() { document.documentElement.removeAttribute('data-arrivee'); }

  function fermer() {
    const app = document.getElementById('communauteApp');
    if (!app) return;
    app.hidden = true;
    app.classList.remove('tiroir-ouvert');
    Salle.auFond(); // 11/12 (Manu) : la salle reste connectée en arrière-plan, comme Discord
    document.documentElement.classList.remove('cm-ouverte');
    majNav();
  }

  const visible = (id) => { const el = document.getElementById(id); return !!el && getComputedStyle(el).display !== 'none'; };

  /** Va vers un espace de l application (journal, formation, live, espace coach). */
  function quitterVers(cible) {
    // ⛔ 22/12 17h52 (Manu) : l espace coach n est QUE pour les coachs (Manu, Nadir, compte club), quoi qu il arrive.
    if (cible === 'coach' && !S.coach && !['coach', 'admin'].includes((window.currentUser || {}).role)) return;
    // 18/12 19h36 (Manu) : checklist ouverte depuis l Accueil = retour à l Accueil une fois validée (voir validateChecklist).
    try {
      const a = document.getElementById('communauteApp');
      window.T360RetourAccueilChecklist = (cible === 'checklist' && a && !a.hidden && S.vue === 'accueil') ? Date.now() : 0;
    } catch (e) { /* rien */ }
    if (appli() && ['journal', 'formation', 'live'].includes(cible)) { fermer(); window.T360Appli.aller(cible); return; }
    fermer();
    const A = window.Acces || {};
    if (cible === 'coach') {
      if (appli() && window.T360Appli.versCoach) window.T360Appli.versCoach();
      if (A.retourCoach) A.retourCoach();
      // ⛔ 02/12 : « Espace coach » affichait une page blanche. L espace était bien rendu visible,
      // mais aucune de ses sections ne l était encore. On ouvre le tableau de bord coach s il
      // n y a aucune section visible (et on ne touche à rien sinon).
      setTimeout(() => {
        const ouverte = [...document.querySelectorAll('#coachApp .section')].some((x) => getComputedStyle(x).display !== 'none');
        if (!ouverte && typeof window.showCoachSection === 'function') window.showCoachSection('coachDashboard');
      }, 0);
      return majNav();
    }
    // LIVE = LA SALLE LIVE TRADER 360 de Manu (LiveKit, PR #192), ouverte dans un nouvel onglet,
    // exactement comme le bouton « Entrer › » du bloc du tableau de bord. Sans salle joignable,
    // on retombe sur l ancienne page Live de la formation.
    if (cible === 'live') return ouvrir('live');
    if (cible === 'formation' || cible === 'live') {
      if (!visible('formationApp') && A.entrer) A.entrer('formation');
      if (cible === 'live' && window.Formation && window.Formation.ouvrir) window.Formation.ouvrir('live');
      return majNav();
    }
    // journal ou checklist
    // ⚠️ Un coach qui regarde le journal d un élève (vue coach) en sort d abord : « Mon journal »
    // doit montrer SES trades, jamais ceux de l élève consulté.
    if (window.CoachView && window.CoachView.isActive && window.CoachView.isActive() && S.coach) { window.CoachView.exit('/journal'); return; }
    if (!visible('mainApp') && A.entrer) A.entrer('journal');
    if (window.showSection) window.showSection(cible === 'checklist' ? 'checklist' : 'dashboard');
    if (A.chargerJournalCoach) A.chargerJournalCoach();
    majNav();
  }

  /* ── LE MENU PRINCIPAL : Accueil · Journal · Formation · Communauté · Live ──
     En haut sur ordinateur, en bas de l écran sur téléphone (comme une application).
     Il n apparaît qu une fois la personne connectée (classe html.t360-nav). */
  /* 14/12 12h56 (Manu) : icônes « en volume » (voir communaute.css, .t3). Dégradés partagés dans T3_DEFS. */
  const T3_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs><linearGradient id="t3gFace" x1="0" y1="0" x2="0" y2="1"><stop class="s1" offset="0"/><stop class="s2" offset=".55"/><stop class="s3" offset="1"/></linearGradient><linearGradient id="t3gFond" x1="0" y1="0" x2="0" y2="1"><stop class="s1" offset="0"/><stop class="s2" offset="1"/></linearGradient><linearGradient id="t3gFaceOr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#f0c457"/><stop offset="1" stop-color="#a8721a"/></linearGradient><linearGradient id="t3gFondOr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8902a"/><stop offset="1" stop-color="#6f4a0e"/></linearGradient><radialGradient id="t3gBoule" cx=".35" cy=".3" r=".8"><stop class="s1" offset="0"/><stop class="s2" offset="1"/></radialGradient><radialGradient id="t3gBouleOr" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#b47c1e"/></radialGradient></defs></svg>`;
  const ICONES = {
  accueil: '<path class="fond" d="M3 11.2 12 3.6l9 7.6-1.6 1.7L12 6.7l-7.4 6.2z"/><path class="face" d="M5.2 11.6 12 6.1l6.8 5.5V19a1.6 1.6 0 0 1-1.6 1.6H6.8A1.6 1.6 0 0 1 5.2 19z"/><rect class="det" x="10" y="14.2" width="4" height="6.4" rx="1"/><path class="lum" d="M7 12.4 12 8.3l1.2 1L7.8 13.6z"/>',
  coach: '<rect class="face" x="3" y="3.4" width="18" height="17.2" rx="4"/><rect class="det" x="6.6" y="12.4" width="2.6" height="5" rx="1.1"/><rect class="det" x="10.7" y="9.6" width="2.6" height="7.8" rx="1.1"/><rect class="det" x="14.8" y="6.8" width="2.6" height="10.6" rx="1.1"/><path class="lum" d="M5.6 5h12.8a1.6 1.6 0 0 1 1.5 1H4.1a1.6 1.6 0 0 1 1.5-1z"/>',
  journal: '<rect class="fond" x="4.4" y="3" width="15.6" height="18" rx="2.6"/><rect class="face" x="6.4" y="3" width="13.6" height="18" rx="2.4"/><rect class="det" x="9.2" y="7.4" width="7.8" height="1.8" rx=".9"/><rect class="det" x="9.2" y="11" width="5.6" height="1.8" rx=".9"/><path class="lum" d="M8.6 4.4h9.2c.6 0 1 .3 1.1.7H8.3c.1-.4.2-.7.3-.7z"/>',
  formation: '<path class="fond" d="M6.4 11.4v4.6c3.2 2.6 8 2.6 11.2 0v-4.6L12 14.2z"/><path class="face" d="M1.8 9.3 12 4.2l10.2 5.1L12 14.4z"/><path class="det" d="M20.4 10.1v5.3" style="stroke-width:1.4;stroke-linecap:round"/><circle class="det" cx="20.4" cy="16.2" r="1.2"/><path class="lum" d="M6.2 8.8 12 5.9l3.2 1.6L9 10.4z"/>',
  communaute: '<path class="fond" d="M12.6 4.4h5.8A3.2 3.2 0 0 1 21.6 7.6v4.6a3.2 3.2 0 0 1-3.2 3.2h-.4v2.4l-3-2.4h-2.4z"/><path class="face" d="M5.4 6.8h8.4a3.2 3.2 0 0 1 3.2 3.2v4.8a3.2 3.2 0 0 1-3.2 3.2H9.2l-4 3v-3h.2a3.2 3.2 0 0 1-3.2-3.2V10a3.2 3.2 0 0 1 3.2-3.2z"/><circle class="det" cx="6.8" cy="12.4" r="1.1"/><circle class="det" cx="9.6" cy="12.4" r="1.1"/><circle class="det" cx="12.4" cy="12.4" r="1.1"/><path class="lum" d="M5.6 8h8a2 2 0 0 1 1.8 1.1H3.8A2 2 0 0 1 5.6 8z"/>',
  live: '<path class="fond" d="m16.4 10.2 4.4-2.6a.6.6 0 0 1 .9.5v7.8a.6.6 0 0 1-.9.5l-4.4-2.6z"/><rect class="face" x="2.2" y="6" width="15" height="12" rx="3.4"/><circle class="det" cx="9.7" cy="12" r="3.2"/><circle class="boule" cx="9.7" cy="12" r="1.9"/><circle class="rec" cx="14.6" cy="8.6" r="1"/><path class="lum" d="M5 7.2h9.4a2 2 0 0 1 1.6.8H3.4a2 2 0 0 1 1.6-.8z"/>',
  admin: '<path class="face" d="M12 2.8 19.6 5.8v5.8c0 4.6-3.2 8.2-7.6 9.6-4.4-1.4-7.6-5-7.6-9.6V5.8z"/><path class="det" d="m8.6 12.1 2.4 2.4 4.4-4.6" style="fill:none;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round"/><path class="lum" d="M6.2 6.9 12 4.6v2L6.2 8.6z"/>',
  perso: '<rect class="fond" x="3.4" y="6" width="17.2" height="2" rx="1"/><rect class="fond" x="3.4" y="11" width="17.2" height="2" rx="1"/><rect class="fond" x="3.4" y="16" width="17.2" height="2" rx="1"/><circle class="boule" cx="15" cy="7" r="2.8"/><circle class="boule" cx="8.6" cy="12" r="2.8"/><circle class="boule" cx="16.6" cy="17" r="2.8"/>',
  cloche: '<path class="face" d="M12 3.2a6.4 6.4 0 0 1 6.4 6.4v4.6l1.8 2.4a.7.7 0 0 1-.6 1.1H4.4a.7.7 0 0 1-.6-1.1l1.8-2.4V9.6A6.4 6.4 0 0 1 12 3.2z"/><circle class="boule" cx="12" cy="19.6" r="2"/><path class="lum" d="M8.4 6.4A4.6 4.6 0 0 1 12 4.8v1.6a3.2 3.2 0 0 0-2.4 1.1z"/>',
};
  /**
   * Les entrées du menu selon les droits (Nadir, 01/12/2026) : l accompagnement (journal,
   * communauté, live) et la formation sont deux droits séparés. Quand l accompagnement se
   * termine, le membre garde la formation seule : Accueil · Formation.
   * ⚠️ La communauté refuse aussi côté base (est_membre_actif exige a_acces_journal) :
   * le menu n est qu un confort, la sécurité est dans la RLS.
   */
  function entreesNav() {
    const A = window.Acces || {};
    const droitsConnus = !!(A.droits && A.droits());
    const accompagne = S.coach || !droitsConnus || !!(A.aJournal && A.aJournal());
    const formation = S.coach || !droitsConnus || !!(A.aFormation && A.aFormation());
    const e = [['accueil', 'Accueil']];
    // Coachs : l espace coach ET leur propre journal (« mode perso », Nadir 02/12).
    if (S.coach) { e.push(['coach', 'Espace coach']); e.push(['journal', 'Mon journal']); }
    else if (accompagne) e.push(['journal', 'Journal']);
    if (formation) e.push(['formation', window.FormationBonus ? window.FormationBonus.libelle() : 'Formation']); // 31/12 19h19 (Emmanuel) : « Formation et bonus »
    // Le droit Communauté du back-office (03/12) : décoché, l onglet disparaît (la base refuse de toute façon)
    const communaute = S.coach || !droitsConnus || !A.aCommunaute || A.aCommunaute();
    if (accompagne && communaute) e.push(['communaute', 'Communauté']);
    if (accompagne) e.push(['live', 'Live']);
    return e;
  }
  function poserNav() {
    if (!S.moi) return;
    let nav = document.getElementById('t360Nav');
    const entrees = entreesNav();
    const cle = entrees.map((x) => x.join(':')).join(',');
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 't360Nav';
      nav.setAttribute('aria-label', 'Menu principal');
      nav.addEventListener('click', (e) => {
        if (e.target.closest('[data-nav-theme]')) { basculerTheme(); return; }
        if (e.target.closest('[data-nav-perso]')) { personnaliserAccueil(); return; }
        if (e.target.closest('[data-nav-admin]')) { if (window.T360AdminSite) window.T360AdminSite.ouvrir(); return; }
        const b = e.target.closest('[data-nav]');
        if (!b) return;
        const v = b.dataset.nav;
        if (v === 'accueil' || v === 'live') return ouvrir(v);
        if (v === 'communaute') return ouvrir();
        // 31/12 19h19 (Emmanuel) : une fenêtre propose Espace Formation, Espace Bourse et Espace Swing.
        if (v === 'formation' && window.FormationBonus) return window.FormationBonus.choisir(() => quitterVers('formation'));
        quitterVers(v);
      });
      document.body.appendChild(nav);
      if (window.FormationBonus) window.FormationBonus.preparer().then(poserNav); // le libellé suit l accès aux bonus
    }
    if (nav.dataset.cle !== cle) {
      nav.dataset.cle = cle;
      nav.innerHTML = `${T3_DEFS}<span class="t360-nav__marque marque marque--verrou" role="img" aria-label="Trader 360"></span>
        <div class="t360-nav__liens">${entrees.map(([k, l]) => `
          <button type="button" data-nav="${k}" title="${l}"><svg class="t3" viewBox="0 0 24 24" aria-hidden="true">${ICONES[k]}</svg><span>${l}</span>${k === 'communaute' ? '<b class="t360-nav__nb" data-communaute-badge hidden>0</b>' : ''}</button>`).join('')}</div>
        <div class="t360-nav__droite">
          <span class="t360-nav__heure" data-nav-heure aria-hidden="true"></span>
          ${S.coach && window.T360AdminSite ? '<button type="button" class="t360-nav__ib t360-nav__admin" data-nav-admin title="Admin (CEO, Rapport, Brief, Replays)" aria-label="Admin"><svg class="t3" viewBox="0 0 24 24" aria-hidden="true">' + ICONES.admin + '</svg><b class="t360-nav__nb" data-admin-nb hidden>0</b></button>' : ''}
          <button type="button" class="t360-nav__ib" data-nav-perso title="Personnaliser le dashboard" aria-label="Personnaliser le dashboard"><svg class="t3" viewBox="0 0 24 24" aria-hidden="true">${ICONES.perso}</svg></button>
          <div class="t360-nav__zoom" role="group" aria-label="Zoom de l’affichage"><button type="button" class="t360-nav__loupe t360-nav__loupe--petite" onclick="window.zoomOut && zoomOut()" aria-label="Dézoomer" title="Dézoomer (Cmd −)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.5 10.5h6"/></svg></button><span class="zoom-level" title="Revenir à la taille normale" onclick="window.zoomReset && zoomReset()" style="cursor:pointer">100%</span><button type="button" class="t360-nav__loupe t360-nav__loupe--grande" onclick="window.zoomIn && zoomIn()" aria-label="Zoomer" title="Zoomer (Cmd +)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.5 10.5h6M10.5 7.5v6"/></svg></button></div>
          <button type="button" class="t360-nav__theme" data-nav-theme role="switch" aria-label="Thème clair"><span class="t360-nav__ic">${'<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'}</span><span class="t360-nav__piste"><i></i></span><span class="t360-nav__ic">${'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'}</span></button>
          ${entrees.some((x) => x[0] === 'communaute') ? '<button type="button" class="t360-nav__ib t360-nav__cloche" data-notif-ouvrir aria-haspopup="dialog" aria-expanded="false" aria-label="Notifications" title="Notifications"><svg class="t3" viewBox="0 0 24 24" aria-hidden="true">' + ICONES.cloche + '</svg><b class="t360-nav__nb" data-notif-nb hidden>0</b></button>' : ''}
          <button type="button" class="t360-nav__av" data-profil-ouvrir data-profil-rond aria-haspopup="dialog" aria-expanded="false" aria-label="Mon profil">${esc(initiales(S.prenom || '?'))}</button>
        </div>`;
      { const z = document.getElementById('zoomLevel'); nav.querySelectorAll('.zoom-level').forEach((x) => { if (z) x.textContent = z.textContent; }); }
      if (window.T360AdminSite && window.T360AdminSite.compter) window.T360AdminSite.compter();
    }
    document.documentElement.classList.add('t360-nav');
    majTheme(); horloge();
    if (window.T360Profil && !poserNav.photo) { poserNav.photo = true; window.T360Profil.preparerRonds(); }
    else if (window.T360Profil) window.T360Profil.majRonds();
    majBadges();
    majNav();
    if (window.T360Notifs && entrees.some((x) => x[0] === 'communaute')) window.T360Notifs.demarrer(S.moi, S.coach);
  }
  /** Site sur ordinateur : la barre du haut ne déborde jamais. On mesure la place réelle et on resserre
      cran par cran (voir communaute.css) : onglets, puis l heure, puis la date, puis les icônes seules. */
  function serrerNav() {
    const nav = document.getElementById('t360Nav'); if (!nav) return;
    if (!serrerNav.vigie && window.ResizeObserver) {
      serrerNav.vigie = new ResizeObserver(() => requestAnimationFrame(serrerNav));
    }
    if (serrerNav.vigie && serrerNav.suivi !== nav) {
      serrerNav.suivi = nav; serrerNav.vigie.disconnect(); serrerNav.vigie.observe(nav);
      nav.querySelectorAll('.t360-nav__liens, .t360-nav__droite').forEach((x) => serrerNav.vigie.observe(x));
    }
    if (window.innerWidth < 1024 || document.documentElement.classList.contains('t360-appli')) { delete nav.dataset.cran; return; }
    const liens = nav.querySelector('.t360-nav__liens'), droite = nav.querySelector('.t360-nav__droite'); if (!liens || !droite) return;
    const tient = () => {
      const vus = [...droite.children].map((x) => x.getBoundingClientRect()).filter((r) => r.width);
      const fin = Math.max(...[...liens.children].map((x) => x.getBoundingClientRect().right));
      const bord = nav.getBoundingClientRect().right - parseFloat(getComputedStyle(nav).paddingRight);
      return !vus.length || (Math.max(...vus.map((r) => r.right)) <= bord + 1 && Math.min(...vus.map((r) => r.left)) - fin >= 8);
    };
    for (let cran = 0; cran <= 4; cran++) { nav.dataset.cran = cran; if (tient()) break; }
  }
  /** La date du jour et l heure de Paris dans la barre du haut (« Vendredi 4 décembre · 15:42:07 Paris »).
      04/12, 14h52 (Manu) : la date est ici, plus dans l en-tête de l Accueil. */
  function horloge() {
    if (horloge.minuteur) return;
    const tic = () => {
      const el = document.querySelector('#t360Nav [data-nav-heure]'); if (!el) return;
      const d = new Date();
      // 31/12 19h20 (Emmanuel) : « Jeudi 31-12-2026 », plus court. Fenêtre étroite : heure sans les secondes.
      const court = window.innerWidth < 1500;
      const jour = d.toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' }) + ' ' + d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Paris' }).replace(/\//g, '-');
      const heure = d.toLocaleTimeString('fr-FR', court ? { timeZone: 'Europe/Paris', hour12: false, hour: '2-digit', minute: '2-digit' } : { timeZone: 'Europe/Paris', hour12: false });
      if (!el.firstElementChild) el.innerHTML = '<span></span><span class="t360-nav__h"></span>';
      const texte = jour.charAt(0).toUpperCase() + jour.slice(1), neuf = el.firstElementChild.textContent !== texte;
      el.firstElementChild.textContent = texte;
      el.lastElementChild.textContent = ' · ' + heure + (court ? '' : ' Paris');
      if (neuf) serrerNav();
    };
    tic(); horloge.minuteur = setInterval(tic, 1000);
  }

  /* ── UN SEUL THÈME pour toute l application (Nadir, 02/12) ──────────────────
     L interrupteur du menu pilote le journal (body.dark-mode, toggleTheme du dépôt) ET l espace
     membre (son attribut data-theme et sa clé formationTheme), qui avaient chacun le leur. */
  function majTheme() {
    const sombre = document.body.classList.contains('dark-mode');
    const f = document.getElementById('formationApp');
    if (f) { if (sombre) f.removeAttribute('data-theme'); else f.setAttribute('data-theme', 'clair'); }
    try { localStorage.setItem('formationTheme', sombre ? 'sombre' : 'clair'); } catch (e) { /* rien */ }
    const b = document.querySelector('#t360Nav [data-nav-theme]');
    if (b) { b.setAttribute('aria-checked', sombre ? 'false' : 'true'); b.title = sombre ? 'Thème sombre (cliquer pour le clair)' : 'Thème clair (cliquer pour le sombre)'; }
  }
  function basculerTheme() { if (typeof window.toggleTheme === 'function') window.toggleTheme(); majTheme(); }
  /* Le zoom reste dans le journal (Nadir, 02/12) : l Accueil, la Communauté et l espace membre
     sont à taille réelle, le zoom ne sert qu au journal. */

  /** 14/12 (Manu) : l engrenage est un interrupteur. S il est déjà en mode personnalisation, il vaut « Terminé »
      (le même bouton que celui de la page : l Accueil referme, le journal enregistre). */
  function persoEnCours() {
    if (document.querySelector('#communauteApp:not([hidden]) [data-ac-dispo-fin]')) return 'accueil';
    if (document.body.classList.contains('t360-dash-edit') || document.querySelector('#dashboard.dash-edit, #coachDashboard.dash-edit')) return 'journal';
    return '';
  }
  function majBoutonPerso() {
    const b = document.querySelector('#t360Nav [data-nav-perso]');
    if (!b) return;
    const on = !!persoEnCours();
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Terminer la personnalisation' : 'Personnaliser le dashboard';
  }
  document.addEventListener('click', () => setTimeout(majBoutonPerso, 60), true);
  async function personnaliserAccueil() {
    const enCours = persoEnCours();
    if (enCours === 'accueil') { document.querySelector('#communauteApp [data-ac-dispo-fin]').click(); setTimeout(majBoutonPerso, 60); return; }
    if (enCours === 'journal') { if (window.dashAct) window.dashAct('save'); setTimeout(majBoutonPerso, 60); return; }
    setTimeout(majBoutonPerso, 400);
    // Sur le journal, l engrenage ouvre la personnalisation du tableau de bord du journal.
    if (document.getElementById('communauteApp').hidden !== false && visible('mainApp') && typeof window.personnaliserDashboard === 'function') { window.personnaliserDashboard(); return; }
    if (S.vue !== 'accueil' || document.getElementById('communauteApp').hidden) await ouvrir('accueil');
    if (window.CommunauteAccueil && window.CommunauteAccueil.personnaliser) window.CommunauteAccueil.personnaliser(true);
  }

  /** Le bouton actif du menu, d après ce qui est réellement à l écran. */
  function majNav(force) {
    if (appli()) {
      const app = document.getElementById('communauteApp');
      if (app && !app.hidden) window.T360Appli.marquer(S.vue === 'accueil' || S.vue === 'brief' ? 'accueil' : 'communaute');
    }
    const nav = document.getElementById('t360Nav');
    if (!nav) return;
    const app = document.getElementById('communauteApp');
    let actif = force;
    if (!actif) {
      if (app && !app.hidden) actif = S.vue === 'accueil' || S.vue === 'live' ? S.vue : S.vue === 'brief' ? 'accueil' : 'communaute';
      else if (visible('formationApp')) actif = 'formation';
      else if (visible('coachApp')) actif = 'coach';
      else if (visible('mainApp')) actif = 'journal';
    }
    nav.querySelectorAll('[data-nav]').forEach((b) => { b.classList.toggle('est-actif', b.dataset.nav === actif); b.setAttribute('aria-current', b.dataset.nav === actif ? 'page' : 'false'); });
    // Le menu se cache sur les écrans de connexion et de choix.
    const surAuth = visible('authScreen') || visible('choixEspace');
    document.documentElement.classList.toggle('t360-nav', !!S.moi && !surAuth);
    if (!surAuth) majChemin(actif);
  }

  /* ── LES ADRESSES PROPRES (04/12, Nadir : « journaltrader360.fr/index.html, c est pas propre ») ──
     Une adresse par espace : /accueil, /espace-coach, /journal, /formation, /communaute, /live.
     Les sous-pages d un espace sont gardées (/journal/tradelog, /espace-coach/students : posées par
     showSection et showCoachSection dans index.html). Changer d espace ajoute une entrée à
     l historique (le bouton Retour du navigateur ramène à l espace d avant) ; le reste remplace.
     ⚠️ /live : la page Live de l application. La salle de Manu, elle, est servie sous /live/
     (avec la barre finale), c est l adresse que chargent les cadres (vercel.json). */
  const CHEMINS = { accueil: '/accueil', coach: '/espace-coach', journal: '/journal', formation: '/formation', communaute: '/communaute', live: '/live' };
  function espaceDuChemin(p) {
    const m = String(p || '').match(/^\/(accueil|espace-coach|journal|formation|communaute|live)(\/|$)/);
    return m ? (m[1] === 'espace-coach' ? 'coach' : m[1]) : null;
  }
  function majChemin(actif) {
    const base = CHEMINS[actif]; if (!base || !S.moi) return;
    if (window.CoachView && window.CoachView.isActive && window.CoachView.isActive()) return; // journal d un élève : on ne touche pas
    const p = location.pathname;
    if (p === base || p.startsWith(base + '/')) { majChemin.dernier = actif; return; }
    const url = base + location.search + location.hash;
    try {
      if (majChemin.dernier && majChemin.dernier !== actif) history.pushState({ t360: actif }, '', url);
      else history.replaceState({ t360: actif }, '', url);
    } catch (e) { /* rien */ }
    majChemin.dernier = actif;
  }
  /** Retour / Suivant du navigateur entre espaces. */
  function suivreChemin() {
    const cible = espaceDuChemin(location.pathname);
    if (!cible || !S.moi) return;
    majChemin.dernier = cible;
    const app = document.getElementById('communauteApp');
    const ouvertSur = app && !app.hidden ? (S.vue === 'accueil' || S.vue === 'live' ? S.vue : S.vue === 'brief' ? 'accueil' : 'communaute') : null;
    if (cible === ouvertSur) return;
    if (cible === 'accueil' || cible === 'live') return ouvrir(cible);
    if (cible === 'communaute') return ouvrir();
    if (cible === 'coach' && !S.coach) return;
    const sous = location.pathname; // quitterVers ne doit pas écraser la sous-page demandée
    quitterVers(cible);
    if (sous !== CHEMINS[cible] && typeof window.routeFromUrl === 'function') setTimeout(() => { try { history.replaceState(history.state, '', sous); window.routeFromUrl(); } catch (e) { /* rien */ } }, 50);
  }
  window.addEventListener('popstate', suivreChemin);

  /* ── L ARRIVÉE : après la connexion, on atterrit sur l Accueil (une fois par onglet) ──
     Ou sur la page que l adresse demande : /#accueil (retour du back-office), /#live, /#brief,
     /#communaute, et ?retour=live (la salle renvoie ici pour la connexion, puis on y retourne).
     Tant que ce n est pas fait, le voile de chargement cache le journal (html[data-arrivee]). */
  async function atterrir() {
    let deja = null;
    try { deja = sessionStorage.getItem('t360.accueil.vu'); } catch (e) { /* rien */ }
    const q = new URLSearchParams(location.search);
    const salle = q.get('retour') === 'live';
    const ancre = (location.hash.match(/^#(accueil|live|brief|communaute)$/) || [])[1] || (q.get('tuto') === '1' ? 'accueil' : null);
    // L adresse propre (/journal, /formation, /espace-coach…) : un rechargement reste où l on était.
    // ⛔ 04/12 (Nadir) : le chemin DEMANDÉ au chargement (capturé dans le <head>), pas location.pathname.
    // Au lancement, le journal pose lui-même /journal (ou /espace-coach) en affichant sa section par
    // défaut : lire l adresse ensuite faisait croire à une demande explicite et refermait l Accueil.
    // (Le correctif « appli installée » ci-dessous ne couvre que l appli ; celui-ci couvre le reste.)
    const initial = window.T360_CHEMIN_INITIAL || location.pathname;
    window.T360_CHEMIN_INITIAL = null; // une seule fois
    let chemin = espaceDuChemin(initial);
    // Dans l appli installée, une ouverture (pas un rechargement) arrive toujours sur l Accueil,
    // même si le téléphone a gardé en mémoire la dernière adresse (/journal, /espace-coach…).
    try {
      const appliInstallee = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
      const typeNav = ((performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}).type;
      if (appliInstallee && typeNav !== 'reload' && chemin !== 'live') chemin = null;
    } catch (e) { /* rien */ }
    if (window.CoachView && window.CoachView.isActive && window.CoachView.isActive()) return finArrivee();
    if (chemin && !ancre && !salle && q.get('tuto') !== '1') {
      for (let i = 0; i < 40; i++) {
        if (visible('choixEspace')) return finArrivee();
        if (visible('mainApp') || visible('formationApp') || visible('coachApp')) break;
        await new Promise((r) => setTimeout(r, 150));
      }
      try { sessionStorage.setItem('t360.accueil.vu', '1'); } catch (e) { /* rien */ }
      majChemin.dernier = chemin;
      if (chemin === 'accueil' || chemin === 'live') { await ouvrir(chemin); if (chemin === 'accueil' && window.T360Tuto) window.T360Tuto.peutEtre(S.moi); return finArrivee(); }
      if (chemin === 'communaute') { await ouvrir(); return finArrivee(); }
      const sous = initial;
      if (chemin !== 'coach' || S.coach) quitterVers(chemin);
      if (sous !== CHEMINS[chemin] && typeof window.routeFromUrl === 'function') { try { history.replaceState(null, '', sous + location.search); window.routeFromUrl(); } catch (e) { /* rien */ } }
      // Un élève qui n a pas encore vu la vidéo la voit aussi en arrivant directement sur un espace.
      if (window.T360Tuto && !deja) window.T360Tuto.peutEtre(S.moi);
      return finArrivee();
    }
    // 04/12, 17h01 (Manu) : à chaque ouverture (site ou appli), on arrive sur l Accueil, coachs compris.
    // Avant, « une fois par onglet » : sur iPhone la mémoire de l onglet survit, on retombait sur le journal
    // ou l espace coach. Seule une adresse d espace explicite (/journal, /espace-coach…) garde son espace.
    // On attend que l orientation ait posé un espace (ou l écran de choix, qu on ne recouvre pas).
    for (let i = 0; i < 40; i++) {
      if (visible('choixEspace')) return finArrivee();
      if (visible('mainApp') || visible('formationApp') || visible('coachApp')) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    try { sessionStorage.setItem('t360.accueil.vu', '1'); } catch (e) { /* rien */ }
    if (salle) q.delete('retour');
    if (salle || ancre) history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
    if (salle) { await ouvrir('live'); Salle.integrer(); return; }
    if (ancre === 'communaute') return ouvrir();
    // 25/12 (Manu) : dans l appli, on revient là où on était (onglet, section du journal, salon). L appli
    // remet la place elle-même (assets/appli-trader360.js) : ouvrir l Accueil ici la recouvrait à chaque retour.
    if (!ancre && appli() && window.T360Appli.aSaPlace && window.T360Appli.aSaPlace()) return finArrivee();
    await ouvrir(ancre || 'accueil');
    // Lot 6 : la vidéo du tour de l espace, une fois, à la première arrivée (assets/communaute-tuto.js).
    if (window.T360Tuto && (!ancre || ancre === 'accueil')) window.T360Tuto.peutEtre(S.moi);
  }

  /** Après la session : menu, badges, et l arrivée sur l Accueil. */
  async function apresSession() {
    try {
      const c = sb();
      if (!c) return;
      const { data } = await c.auth.getSession();
      if (!data || !data.session) return;
      await initialiser();
      poserNav();
      Salle.demarrer();
      setTimeout(finArrivee, 8000); // filet : un voile qui ne tomberait jamais serait pire qu un flash
      atterrir();
    } catch (e) { /* silencieux : le reste de l application fonctionne sans */ }
  }

  /* ── LA PAGE LIVE (02/12/2026, demande de Nadir) ────────────────────────────
     En direct → « Rejoindre » (la salle de Manu, nouvel onglet). Sinon → le prochain live du
     planning, avec le compte à rebours et le rappel agenda, puis le reste de la semaine. */
  async function rendreLive() {
    const centre = document.querySelector('#communauteApp [data-cm-centre]');
    centre.innerHTML = '<div class="ac"><div class="ac-wrap"><p class="ac-attente">Chargement du live<span class="t360-points" aria-hidden="true"><i></i><i></i><i></i></span></p></div></div>';
    const maintenant = Date.now();
    const [, cr] = await Promise.all([
      Salle.lire(),
      sb().from('planning_creneaux').select('id, debut, fin, type, titre, animateur').gte('fin', new Date(maintenant).toISOString()).lt('debut', new Date(maintenant + 14 * 86400000).toISOString()).order('debut').then((r) => r.data || [], () => []),
    ]);
    if (S.vue !== 'live') return;
    const P = 'Europe/Paris';
    const nom = { live: 'Live', coaching: 'Coaching', webinaire: 'Webinaire', evenement: 'Événement' };
    const titreDe = (x) => `${nom[x.type] || 'Live'}${x.animateur ? ' avec ' + x.animateur : ''}${x.titre ? ' · ' + x.titre : ''}`;
    const jour = (iso) => { const t = new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: P }); return t.charAt(0).toUpperCase() + t.slice(1); };
    const h = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: P }).replace(':', 'h');
    const enCours = cr.find((x) => new Date(x.debut) <= maintenant && new Date(x.fin) > maintenant);
    const prochain = cr.find((x) => new Date(x.debut) > maintenant);
    const direct = Salle.enDirect;
    const carte = direct ? `
      <section class="ac-card ac-live lv-carte lv-carte--direct"><div class="ac-in">
        <div class="ac-k"><span class="lv-point"></span>En direct maintenant</div>
        <h3>${esc(Salle.sujet || (enCours ? titreDe(enCours) : 'La salle live est ouverte'))}</h3>
        <p>${Salle.connectes ? `${Salle.connectes} connecté${Salle.connectes > 1 ? 's' : ''} · ` : ''}${enCours ? `jusqu’à ${h(enCours.fin)}, heure de Paris` : 'rejoins la séance en cours'}</p>
        <button type="button" class="ac-btn-g lv-rejoindre" data-lv-rejoindre>Rejoindre le live</button>
        <p class="ac-live__aide">La salle s’ouvre ici, sous le menu. Tu y es déjà connecté.</p>
      </div></section>`
      : prochain ? `
      <section class="ac-card ac-live lv-carte"><div class="ac-in">
        <div class="ac-k">Prochain live</div>
        <h3>${esc(titreDe(prochain))}</h3>
        <p>${esc(jour(prochain.debut))} de ${h(prochain.debut)} à ${h(prochain.fin)}, heure de Paris.</p>
        <div class="ac-count" data-lv-compte="${esc(prochain.debut)}"><div><b class="ac-num">00</b><span>jours</span></div><div><b class="ac-num">00</b><span>heures</span></div><div><b class="ac-num">00</b><span>minutes</span></div><div><b class="ac-num">00</b><span>secondes</span></div></div>
        ${Salle.url ? '<button type="button" class="ac-btn-g lv-entrer" data-lv-rejoindre><svg class="ac-i" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>Entrer dans la salle</button>' : ''}
      </div></section>`
      : `<section class="ac-card ac-live lv-carte"><div class="ac-in"><div class="ac-k">Prochain live</div><h3>Pas de live programmé</h3><p>Le planning de la semaine arrive le dimanche.</p>${Salle.url ? '<button type="button" class="ac-btn-g lv-entrer" data-lv-rejoindre><svg class="ac-i" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>Entrer dans la salle</button>' : ''}</div></section>`;
    const suite = cr.filter((x) => x !== prochain && x !== enCours).slice(0, 6);
    centre.innerHTML = `<div class="ac"><div class="ac-wrap lv">
      <section class="ac-hello"><div><p class="ac-eyebrow">Salle live Trader 360</p><h1>Live</h1><p class="ac-sub">Les séances commentées en direct avec les coachs.</p></div></section>
      ${carte}
      ${suite.length ? `<section class="ac-card lv-suite"><div class="ac-ch"><h2>Les prochains lives</h2><span class="ac-quiet">Heure de Paris</span></div>
        ${suite.map((x) => `<div class="ac-row"><span class="ac-jour ac-num">${esc(jour(x.debut).split(' ').slice(0, 2).join(' '))}</span><div class="ac-x"><div class="ac-t">${esc(titreDe(x))}</div><div class="ac-s">${h(x.debut)} → ${h(x.fin)}</div></div></div>`).join('')}</section>` : ''}
    </div></div>`;
    centre.querySelectorAll('[data-lv-rejoindre]').forEach((b) => b.addEventListener('click', async () => { b.disabled = true; if (!(await Salle.integrer())) { b.disabled = false; b.textContent = 'Salle injoignable, réessaie dans un instant'; } }));
    centre.querySelectorAll('[data-lv-rappel]').forEach((b) => b.addEventListener('click', () => agenda(b.dataset.lvRappel, b.dataset.fin, b.dataset.titre)));
    const box = centre.querySelector('[data-lv-compte]');
    if (box) {
      const cible = new Date(box.dataset.lvCompte).getTime(); const bs = box.querySelectorAll('b');
      const tic = () => {
        if (!document.contains(box) || S.vue !== 'live') return clearInterval(id);
        let x = Math.max(0, Math.floor((cible - Date.now()) / 1000));
        const j = Math.floor(x / 86400); x -= j * 86400; const hh = Math.floor(x / 3600); x -= hh * 3600; const m = Math.floor(x / 60); x -= m * 60;
        [j, hh, m, x].forEach((v, i) => { bs[i].textContent = String(v).padStart(2, '0'); });
        box.classList.toggle('sans-jours', j === 0);
        if (cible - Date.now() <= 0) { clearInterval(id); if (!Salle.dedans()) rendreLive(); } // l heure est venue : on relit l état de la salle
      };
      const id = setInterval(tic, 1000); tic();
    }
    // Pendant qu on regarde la page, la salle peut s ouvrir : on relit toutes les 30 s.
    clearTimeout(rendreLive.relire);
    rendreLive.relire = setTimeout(() => { const app = document.getElementById('communauteApp'); if (S.vue === 'live' && app && !app.hidden && !Salle.dedans()) rendreLive(); }, 30000);
  }
  /* ── LE BRIEF DU JOUR, LU DANS L APPLICATION (Nadir, 02/12) ──────────────────
     Le courriel tel qu il est parti, repris de l archive du site par le serveur, affiché dans
     une iframe ISOLÉE (srcdoc, sans script) : ni le CSS de l application ne le déforme, ni
     lui ne touche à l application. Les liens s ouvrent dans un nouvel onglet. */
  async function rendreBrief() {
    const centre = document.querySelector('#communauteApp [data-cm-centre]');
    centre.innerHTML = '<div class="ac"><div class="ac-wrap"><p class="ac-attente">Chargement du brief<span class="t360-points" aria-hidden="true"><i></i><i></i><i></i></span></p></div></div>';
    let b = null;
    try {
      const r = await fetch('/api/coach/membres', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'brief_du_jour' }) });
      const j = await r.json(); if (r.ok && j.ok) b = j.resultat;
    } catch (e) { /* plus bas */ }
    if (S.vue !== 'brief') return;
    if (!b || b.indisponible || !b.html) { centre.innerHTML = '<div class="ac"><div class="ac-wrap"><p class="cm-vide">Le brief n’a pas pu être chargé. <a href="https://www.trader360.fr/brief/" target="_blank" rel="noopener">Le lire sur le site</a>.</p></div></div>'; return; }
    const quandB = new Date(b.jour + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    const aujB = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    centre.innerHTML = `<div class="ac"><div class="ac-wrap bf">
      <section class="bf-tete"><div><p class="ac-eyebrow">Le brief${b.jour === aujB ? ' du jour' : ''}</p><h1>${esc(quandB.charAt(0).toUpperCase() + quandB.slice(1))}</h1>
        ${b.jour !== aujB ? '<p class="ac-sub">Le brief d’aujourd’hui n’est pas encore paru : voici le plus récent.</p>' : ''}</div>
        <div class="bf-actions"><button type="button" class="ac-btn-l" data-cm-aller="accueil">← Accueil</button><a class="ac-btn-l" href="https://www.trader360.fr/brief/" target="_blank" rel="noopener">Tous les briefs</a></div></section>
      <iframe class="bf-cadre" title="Le brief marché" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe>
      <p class="bf-risque">Le brief est informatif et ne constitue pas un conseil en investissement. Le trading comporte un risque de perte en capital.</p>
    </div></div>`;
    // 14/12 13h54 (Manu) : la bannière manquait. Les images du courriel sont en chemins relatifs (/courriel/…) :
    // sans adresse de base, le cadre les cherchait sur le journal. La base = la page du brief sur le site.
    const fr = centre.querySelector('.bf-cadre');
    fr.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><base href="${esc(b.url || 'https://www.trader360.fr/brief/')}" target="_blank"><style>html,body{margin:0;padding:0;background:transparent}body{display:flex;justify-content:center;font-family:Arial,Helvetica,sans-serif;color:#1a1208}img{max-width:100%;height:auto}</style></head><body><div id="c">${b.html}</div></body></html>`;
    // La hauteur suit le contenu ; sous 640 px, le courriel (600 px) est réduit comme dans un client mail.
    const ajuster = () => {
      try {
        const d = fr.contentDocument; if (!d || !d.body) return;
        const larg = fr.clientWidth; const z = larg < 620 ? Math.max(0.5, (larg - 8) / 610) : 1;
        d.body.style.zoom = z;
        fr.style.height = Math.ceil(d.documentElement.scrollHeight * (CSS.supports('zoom', '1') ? 1 : z)) + 20 + 'px';
      } catch (e) { fr.style.height = '2400px'; }
    };
    fr.addEventListener('load', () => { ajuster(); setTimeout(ajuster, 600); setTimeout(ajuster, 2000); });
  }

  function agenda(debut, fin, titre) {
    const fmt = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const corps = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Trader 360//Live//FR', 'BEGIN:VEVENT', `UID:live-${fmt(debut)}@journaltrader360.fr`, `DTSTAMP:${fmt(Date.now())}`,
      `DTSTART:${fmt(debut)}`, `DTEND:${fmt(fin || new Date(new Date(debut).getTime() + 7200000))}`, `SUMMARY:${String(titre).replace(/[,;]/g, ' ')}`, `URL:${location.origin}/#live`,
      'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:Le live Trader 360 commence dans 10 minutes', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([corps], { type: 'text/calendar' })); a.download = 'live-trader-360.ics';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ── LA SALLE LIVE (02/12/2026) ───────────────────────────────────────────
     Même mécanique que assets/salle-live-bloc.js (Manu) : l adresse vient de /api/live/etat
     (variable T360_SALLE_URL, jamais une adresse libre), le jeton de session part APRÈS le #
     (jamais envoyé au serveur ; la salle l efface dès l arrivée).
     ⚠️ Le jeton et l adresse sont préparés À L AVANCE : l onglet s ouvre pendant le clic, sans
     attente, sinon Safari le bloque comme une fenêtre surgissante. */
  const Salle = {
    url: '', jeton: '', enDirect: false, sujet: '', minuteur: null,
    async lire() {
      try {
        const c = sb(); if (!c) return;
        const { data } = await c.auth.getSession();
        const jeton = data && data.session && data.session.access_token;
        if (!jeton) return;
        const r = await fetch('/api/live/etat', { headers: { Authorization: 'Bearer ' + jeton }, cache: 'no-store' });
        if (!r.ok) return;
        const d = await r.json();
        this.jeton = jeton;
        this.url = /^https:\/\/[a-z0-9.-]+(\/live)?$/i.test(String(d.salle_url || '')) ? d.salle_url : ''; // 04/12 (Manu) : la salle est servie sous /live par le journal
        this.enDirect = !!d.en_direct; this.sujet = d.sujet || ''; this.connectes = d.connectes || 0;
        const b = document.querySelector('#t360Nav [data-nav="live"]');
        if (b) { b.classList.toggle('est-direct', this.enDirect); b.title = this.enDirect ? 'En direct' + (this.sujet ? ' : ' + this.sujet : '') : 'Salle live'; }
      } catch (e) { /* la salle est injoignable : le menu retombe sur la page Live de la formation */ }
    },
    demarrer() { if (this.minuteur) return; this.lire(); this.minuteur = setInterval(() => this.lire(), 60000); },
    /* 03/12 (Nadir) : la salle ne s ouvre plus dans un nouvel onglet. Elle s affiche DANS la page
       Live, sous le menu du haut, comme dans l appli de Manu (même cadre, mêmes autorisations).
       Ses boutons « Journal » / « Formation » arrivent par message et passent par quitterVers :
       on revient au journal AVEC le menu. */
    ouvrir() {
      if (appli()) { fermer(); window.T360Appli.aller('live'); return true; }
      ouvrir('live').then(() => this.integrer());
      return true;
    },
    // 11/12 (Manu) : la salle vit dans un cadre posé sur la page, jamais déplacé (déplacer un cadre le
    // recharge). Hors de la page Live, elle passe au fond : son, micro et caméra continuent, une
    // pastille « En live » permet d y revenir ou de la quitter, comme la barre « Voix connectée » de Discord.
    dedans() { return !!document.querySelector('#lvGarde iframe'); },
    montrer() { const g = document.getElementById('lvGarde'); if (g) g.classList.remove('lv-fond'); const p = document.getElementById('lvRetour'); if (p) p.hidden = true; },
    auFond() {
      const g = document.getElementById('lvGarde'); if (!g) return;
      g.classList.add('lv-fond');
      let p = document.getElementById('lvRetour');
      if (!p) {
        p = document.createElement('div'); p.id = 'lvRetour';
        p.innerHTML = '<span class="lvr-point" aria-hidden="true"></span><span class="lvr-txt">En live</span><button type="button" class="lvr-revenir">Revenir au live</button><button type="button" class="lvr-quitter" aria-label="Quitter le live" title="Quitter le live">Quitter</button>';
        p.querySelector('.lvr-revenir').addEventListener('click', () => quitterVers('live'));
        p.querySelector('.lvr-quitter').addEventListener('click', () => this.quitter());
        document.body.appendChild(p);
      }
      p.hidden = false;
    },
    async integrer() {
      if (appli()) { fermer(); window.T360Appli.aller('live'); return true; }
      await this.lire(); // un jeton frais à chaque entrée
      const centre = document.querySelector('#communauteApp [data-cm-centre]');
      if (!centre || S.vue !== 'live') return false;
      if (!this.url || !this.jeton) return false;
      let g = document.getElementById('lvGarde');
      if (!g) {
        g = document.createElement('div'); g.id = 'lvGarde'; g.className = 'lv-salle';
        g.innerHTML = '<iframe title="Salle live Trader 360" allow="camera; microphone; display-capture; autoplay; fullscreen; clipboard-write; picture-in-picture; screen-wake-lock" allowfullscreen></iframe>';
        document.body.appendChild(g);
      }
      g.querySelector('iframe').src = this.url + '/#at=' + encodeURIComponent(this.jeton);
      this.montrer();
      return true;
    },
    // Quitter pour de bon : la salle se coupe (caméra, micro, son).
    quitter() { const g = document.getElementById('lvGarde'); if (g) g.remove(); const p = document.getElementById('lvRetour'); if (p) p.hidden = true; },
  };
  // Ouvre la section Checklist une fois l espace Journal affiché (essais pendant 3 s, sans erreur si absente).
  function ouvrirChecklistApres() {
    let n = 0;
    const essai = () => { if (typeof window.showSection === 'function') { try { window.showSection('checklist'); } catch (x) { /* rien */ } return; } if (++n < 15) setTimeout(essai, 200); };
    setTimeout(essai, 250);
  }
  // Messages de la salle intégrée (même protocole que l appli de Manu) : changer d espace, ou
  // redonner une session fraîche. Seule l adresse exacte de la salle est écoutée.
  window.addEventListener('message', (e) => {
    let o = ''; try { o = new URL(Salle.url).origin; } catch (x) { /* rien */ }
    if (appli() || !o || e.origin !== o || !e.data || e.data.t360 !== 'salle') return;
    if (e.data.onglet === 'journal' || e.data.onglet === 'formation') quitterVers(e.data.onglet);
    // 18/12 19h30 (Manu) : le bouton Checklist de la salle ouvre directement la checklist, pas le tableau de bord du journal.
    if (e.data.onglet === 'journal' && e.data.section === 'checklist') ouvrirChecklistApres();
    if (e.data.connexion && Salle.dedans()) Salle.integrer();
  });
  window.T360Salle = Salle;

  window.Communaute = { ouvrir, fermer, aller, quitterVers };

  function demarrer() {
    // Filet du voile de l arrivée (04/12) : hors écran de connexion, il ne reste jamais plus de 10 s.
    let voileDepuis = 0;
    setInterval(() => {
      const h = document.documentElement;
      if (!h.hasAttribute('data-arrivee') || visible('authScreen') || visible('choixEspace')) { voileDepuis = 0; return; }
      voileDepuis += 1;
      if (voileDepuis >= 10) { console.warn('[COMMUNAUTÉ] voile de l arrivée retiré par le filet'); finArrivee(); voileDepuis = 0; }
    }, 1000);
    setTimeout(apresSession, 1200);
    if (sb() && sb().auth && sb().auth.onAuthStateChange) {
      sb().auth.onAuthStateChange((ev) => {
        if (ev === 'SIGNED_IN') setTimeout(apresSession, 800);
        if (ev === 'SIGNED_OUT') {
          fermer(); Salle.quitter();
          document.documentElement.classList.remove('t360-nav');
          // Une autre personne peut se connecter sur ce navigateur : on repart de zéro.
          try { sessionStorage.removeItem('t360.accueil.vu'); } catch (e) { /* rien */ }
          document.documentElement.setAttribute('data-arrivee', '1'); // la prochaine connexion arrive aussi sur l Accueil
          if (S.canal && sb()) { try { sb().removeChannel(S.canal); } catch (e) { /* rien */ } }
          Object.assign(S, { pret: false, moi: null, coach: false, prenom: '', salons: [], lectures: {}, nonLus: {}, canal: null });
          dejaInitialise = null;
        }
      });
    }
    // Le menu suit les changements d espace faits ailleurs (boutons du journal, de la formation…).
    if (window.MutationObserver) {
      let t = null;
      const suivre = () => { clearTimeout(t); t = setTimeout(() => { poserNav(); }, 120); };
      ['mainApp', 'formationApp', 'coachApp', 'authScreen', 'choixEspace'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) new MutationObserver(suivre).observe(el, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
      });
    }
    // Liens directs (/#accueil, /#live, /#brief, /#communaute) et ?retour=live : voir atterrir().
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
