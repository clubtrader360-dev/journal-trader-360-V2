/**
 * LES DEUX DROITS : formation et journal.
 *
 * ── ⛔ CE FICHIER NE PROTÈGE RIEN ────────────────────────────────────────────
 *
 * Il décide quels boutons montrer, et rien d'autre. ⛔ MASQUER UN BOUTON N'EST
 * PAS UNE PROTECTION : qui connaît l'adresse entre quand même, et cela ne lève
 * d'erreur chez personne. La barrière réelle est dans les politiques RLS, posées
 * par `migrations/01-acces-membre.sql` : une donnée de journal n'est lisible que
 * si `a_acces_journal()` rend vrai, quel que soit ce que fait l'interface.
 *
 * Ce module sert donc le confort, pas la sécurité, et c'est dit ici pour que
 * personne ne s'appuie dessus en croyant s'appuyer sur une serrure.
 *
 * ── ⚠️ UNE LIGNE ABSENTE VAUT REFUS. UNE ERREUR DE REQUÊTE, NON ─────────────
 *
 * Les deux cas se ressemblent et ne veulent pas dire la même chose :
 *
 *   requête réussie, aucune ligne  →  la personne n'a pas le droit  →  REFUS
 *   requête en erreur              →  on ne SAIT pas                →  pas un refus
 *
 * ⚠️ LA SECONDE BRANCHE EST UNE PRÉCAUTION DE TRANSITION, ET ELLE EST TEMPORAIRE.
 * Tant que `acces_membre` n'est pas appliquée en base, toute requête échoue avec
 * `42P01 relation inexistante`. Traiter cela comme un refus fermerait le journal
 * aux 102 élèves au premier déploiement, pour une table pas encore créée.
 *
 * ⛔ À RETIRER UNE FOIS LA MIGRATION APPLIQUÉE ET VÉRIFIÉE (102 lignes). Tant que
 * cette branche existe, une panne de base ouvre les deux portes. Le défaut est
 * borné par les politiques RLS, qui elles ne cèdent pas : sans droit, l'interface
 * s'ouvre mais les données ne viennent pas.
 */
(function () {
  'use strict';

  /**
   * ── ⛔ LE CLIENT EST `window.supabaseClient`, PAS `window.supabase` ────────
   *
   * ⚠️ C'EST LE DEFAUT QUI A FAIT DIRE A NADIR, AVEC SES DEUX DROITS, QU IL
   * N OUVRAIT AUCUN DES DEUX ESPACES. Mesure du 11/10/2026, dans le navigateur :
   *
   *     window.supabase        la BIBLIOTHEQUE UMD du CDN
   *                            cles : createClient, SupabaseClient, Functions*
   *                            .auth  absent      .from  undefined
   *     window.supabaseClient  le CLIENT, avec .auth et .from
   *
   * Ce fichier lisait le global nu `supabase`. `cli().auth.getUser()` levait
   * donc une exception, le `try/catch` la rattrapait, et `uid` valait null : le
   * code concluait « aucune session » et affichait l absence de droits.
   *
   * ⛔ ET MES SONDES NE POUVAIENT PAS LE VOIR : elles remplacaient
   * `window.supabase` par un double qui, lui, portait `.auth` et `.from`. Le banc
   * d essai rendait vrai le global fautif. ⚠️ Un double qui repare ce qu il devait
   * eprouver est pire qu absent : il rend un rapport vert sur du code casse.
   * Les deux sondes doublent desormais `window.supabaseClient`.
   *
   * Tous les autres modules du depot font exactement cette ligne. Cette fois, ce
   * fichier aussi.
   */
  /**
   * ⚠️ RESOLU A CHAQUE APPEL, PAS CAPTURE AU CHARGEMENT. Deux raisons :
   *   1. Plus de dependance a l ordre des scripts. `supabase-config.js` pose
   *      `window.supabaseClient` ; si un jour il le posait plus tard, ce fichier
   *      garderait une reference morte sans que rien ne le signale.
   *   2. ⛔ C est ce qui rend ce fichier EPROUVABLE. Un double pose apres le
   *      chargement est pris en compte ; une reference capturee ne l aurait
   *      jamais ete, et la sonde aurait mesure le vrai client en croyant mesurer
   *      le sien.
   */
  const cli = () => {
    const c = window.supabaseClient;
    if (!c) console.error('[ACCES] ⛔ window.supabaseClient manquant : config non chargee ?');
    return c;
  };

  /** Ce qu'on sait des droits de la personne connectée. */
  let _droits = null;

  /** ⛔ Transition. Voir l'en-tête : à retirer après application de la migration. */
  const TOLERER_TABLE_ABSENTE = true;

  /** Fait-il partie du programme des anciens membres ? ⛔ Le cadenas ne concerne QUE ces 23 personnes (Manu, 28/12,
   *  05h20) : personne d autre ne voit de changement. Demandé seulement quand le journal est fermé, colonne absente = non. */
  async function duProgramme(uid, d) {
    if (!d || !d.formation_actif || d.journal_actif || !d.journal_retire_le) return false;
    const { data, error } = await cli().from('acces_membre').select('programme_anciens').eq('user_id', uid).maybeSingle();
    return !error && !!data && data.programme_anciens === true;
  }
  async function charger() {
    let uid = null;
    try {
      const { data } = await cli().auth.getUser();
      uid = data?.user?.id || null;
    } catch { uid = null; }
    // ⚠️ VUE COACH (21/10) : les droits lus sont ceux de l ELEVE consulte, pas
    // ceux du coach. Sinon l espace formation s ouvrirait selon les droits du
    // coach. La session reste celle du coach : la RLS `is_coach()` autorise la lecture.
    if (uid && window.CoachView && window.CoachView.isActive()) uid = window.CoachView.getViewedUuid() || uid;

    if (!uid) {
      // ⛔ `connu: false`, ET PAS `true`. Ne pas avoir de session n est PAS la
      // meme chose que ne pas avoir de droits, et affirmer savoir revient a dire
      // a quelqu un qui a paye qu il n a rien. ⚠️ C etait ecrit `connu: true`, et
      // c est ce qui transformait une ignorance en refus.
      _droits = { formation: false, journal: false, connu: false, motif: 'aucune session' };
      return _droits;
    }

    const { data, error } = await cli()
      .from('acces_membre')
      .select('formation_actif, journal_actif, communaute_actif, journal_demande_le, journal_retire_le, niveau')
      .eq('user_id', uid)
      .maybeSingle();

    if (error) {
      const absente = error.code === '42P01' || /acces_membre/i.test(error.message || '');
      console.error(`[ACCES] ⚠️ droits illisibles : ${error.message}`);
      if (absente && TOLERER_TABLE_ABSENTE) {
        console.warn('[ACCES] ⛔ table absente : les deux espaces sont ouverts par TOLÉRANCE '
          + 'de transition. Les politiques RLS restent la vraie barrière.');
        _droits = { formation: true, journal: true, connu: false, motif: 'table absente' };
      } else {
        // ⛔ Une erreur qui n'est pas « table absente » ne s'interprète pas : on ne
        // sait pas, donc on ne prétend pas savoir.
        _droits = { formation: false, journal: false, connu: false, motif: 'erreur' };
      }
      return _droits;
    }

    // ⚠️ Requête réussie SANS ligne : c'est un refus, pas une inconnue.
    _droits = {
      formation: !!(data && data.formation_actif),
      journal: !!(data && data.journal_actif),
      communaute: !data || data.communaute_actif !== false,
      demandeLe: (data && data.journal_demande_le) || null,
      retireLe: (data && data.journal_retire_le) || null,
      programme: await duProgramme(uid, data),
      // ⚠️ Le niveau pose par le coach (#54). NULL : le niveau LearnyBox fait foi.
      niveau: (data && data.niveau) || null,
      connu: true,
      motif: data ? 'lu en base' : 'aucune ligne',
    };
    return _droits;
  }

  /** Applique les droits à l'interface : les portes fermées ne se montrent pas. */
  function appliquer() {
    const d = _droits || { formation: false, journal: false };
    document.querySelectorAll('[data-droit="formation"]').forEach((el) => {
      el.hidden = !d.formation;
    });
    document.querySelectorAll('[data-droit="journal"]').forEach((el) => {
      el.hidden = !d.journal;
    });
    // ⚠️ Le bouton a quatre etats : il ne se masque pas, il change de libelle.
    rendreBoutonJournal();
    // ⚠️ Et le chemin de retour, pour qu'il ne puisse pas diverger de `data-droit`.
    majRetour();
    poserCadenas();
  }

  /**
   * ⛔ `setProperty(..., 'important')` ET PAS `style.display = ...`.
   * `index.html` porte `#mainApp.flex, #coachApp.flex { display: block !important }`.
   * Un style en ligne ordinaire PERD contre `!important` : l'interface resterait
   * affichee alors que l'attribut `style` dirait « none », et ⛔ RIEN NE LE
   * SIGNALERAIT. C'est la meme classe de defaut que `[hidden]` neutralise par une
   * classe d'auteur, rencontree deux fois sur ces deux depots.
   */
  /**
   * ⚠️ LE MODE D'AFFICHAGE EST UN PARAMÈTRE, ET CE N'EST PAS DU CONFORT.
   * `#mainApp` et `#coachApp` sont des `flex` (barre latérale + contenu).
   * `#formationApp` est une PAGE : en `flex`, son en-tête et son contenu se
   * mettraient côte à côte au lieu de s'empiler. ⛔ Rien ne l'aurait signalé :
   * la page se serait simplement affichée de travers.
   */
  const montrer = (id, oui, mode) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.setProperty('display', oui ? (mode || 'flex') : 'none', 'important');
    // ⛔ 04/12/2026 : supabase-auth.js pose aussi `visibility:hidden` / `opacity:0` sur l'espace
    // qu'il n'affiche pas (#coachApp au login élève, #mainApp au login coach). `display` seul
    // laissait donc un espace « affiché » mais invisible : page blanche sur « Espace coach » et
    // sur « Mon journal ». Montrer un espace, c'est aussi le rendre visible.
    if (oui) { el.style.visibility = 'visible'; el.style.opacity = '1'; }
  };

  /** Les trois espaces, pour n'en laisser qu'un. ⛔ Aucun ne se masque tout seul. */
  function masquerTout() {
    // ⚠️ Le marqueur tombe des qu on quitte : les elements du journal
    // reviennent exactement comme avant.
    delete document.body.dataset.espace;
    finAttente();
    montrer('choixEspace', false);
    montrer('authScreen', false);
    montrer('coachApp', false);
    montrer('mainApp', false);
    montrer('formationApp', false);
  }

  /** D'ou l'on venait avant d'entrer dans la formation : 'coach' ou 'journal'. */
  let _origine = 'journal';

  /**
   * Fait entrer dans un espace. ⛔ Ne vérifie rien : la vérification a eu lieu
   * avant, et surtout elle a lieu en base. Cette fonction n'est qu'un aiguillage.
   */
  /**
   * ── ⚠️ DEUX ESPACES, PLUS DEUX ONGLETS ───────────────────────────────────
   *
   * ⛔ `entrer('formation')` NE PASSE PLUS PAR `showSection`. Tant que la
   * formation etait une `section` de `#mainApp`, y entrer voulait dire ouvrir un
   * onglet du journal : elle heritait de sa barre laterale et de son en-tete.
   * Retour de Nadir : « si je suis sur l espace formation, je suis sur l espace
   * formation ». Elle a donc son propre conteneur de premier niveau,
   * `#formationApp`, et `showSection` ne la connait plus.
   */
  /**
   * ── ⚠️ L ESPACE DEMANDE SUR L ECRAN DE CONNEXION, ET LE DERNIER OUVERT ────
   *
   * Demande de Nadir du 14/10 : « deux boutons, et c est direct, il n y a pas
   * d ecran intermediaire ». Le bouton presse retient l espace VOULU pour la
   * session de navigateur ; `orienter()` le lit une fois et l efface. Et chaque
   * entree retient le DERNIER espace ouvert : au rechargement, un eleve qui a
   * les deux droits revient la ou il etait, sans qu on le lui redemande.
   * ⛔ Ni l un ni l autre n ouvre quoi que ce soit : le droit est verifie dans
   * `orienter()`, comme avant. Un espace voulu sans droit mene a l ecran qui
   * l explique, pas a l espace.
   */
  const CLE_VOULU = 't360.espaceVoulu';
  const CLE_DERNIER = 't360.dernierEspace';
  const ESPACES = ['formation', 'journal'];

  /**
   * ── ⚠️ L ATTENTE DE L ESPACE MEMBRE, ET LE FOND BLEU NUIT ──────────────────
   *
   * Retour de Nadir du 14/10 : « au chargement de l espace membre, il y a des
   * fois un petit décalage et on a un fond bleu nuit ». Mesure dans le code :
   * `login()` et `restoreSession()` (supabase-auth.js) AFFICHENT `#mainApp`
   * des que la session est ouverte, puis `orienter()` lit les droits en base et
   * seulement alors entre dans la formation. Entre les deux, le journal et son
   * fond bleu nuit sont a l ecran, le temps d une requete.
   * Le marqueur `data-attente="formation"` sur `<html>` couvre cette fenetre :
   * assets/connexion.css masque `#mainApp` et peint le fond sombre tant qu il
   * est pose. ⚠️ Sur `<html>` et pas sur `<body>` : ce fichier est charge dans
   * `<head>`, le corps n existe pas encore quand il s execute.
   * ⛔ Il tombe a CHAQUE sortie d `orienter()` et dans `masquerTout()` : un
   * marqueur qui resterait masquerait le journal a qui y a droit.
   */
  const racineHtml = document.documentElement;
  function attendre(espace) {
    if (espace === 'formation') racineHtml.dataset.attente = 'formation';
    else delete racineHtml.dataset.attente;
  }
  function finAttente() { delete racineHtml.dataset.attente; }

  function vouloir(espace) {
    if (!ESPACES.includes(espace)) return;
    try { sessionStorage.setItem(CLE_VOULU, espace); } catch { /* navigation privee stricte : on continue sans */ }
    // ⚠️ Des le clic : la fenetre a couvrir s ouvre avant meme la session.
    attendre(espace);
  }
  function espaceVoulu() {
    let v = null;
    try { v = sessionStorage.getItem(CLE_VOULU); sessionStorage.removeItem(CLE_VOULU); } catch { v = null; }
    return ESPACES.includes(v) ? v : null;
  }
  /** Lit l espace voulu SANS le consommer : pour poser l attente au chargement. */
  function espaceVouluSansConsommer() {
    let v = null;
    try { v = sessionStorage.getItem(CLE_VOULU); } catch { v = null; }
    return ESPACES.includes(v) ? v : null;
  }
  function dernierEspace() {
    let v = null;
    try { v = localStorage.getItem(CLE_DERNIER); } catch { v = null; }
    return ESPACES.includes(v) ? v : null;
  }
  /**
   * ── ⚠️ LE LIEN DIRECT https://journaltrader360.fr/#parrainage (brief v22, 26/11/2026) ──
   *
   * Bouton « Mon lien » du brief marché. Connecte, l eleve arrive dans l espace
   * Formation, sur la section « parrainage ». Non connecte, il se connecte, PUIS il y
   * arrive : l ancre est retenue pour la session de navigateur, comme l espace voulu,
   * et consommee a l entree dans la formation.
   * ⛔ Le droit reste verifie par `orienter()` : le lien ne contourne rien.
   * Le fragment est retire de l adresse, pour qu un rechargement ne ramene pas
   * l eleve sur la section quand il navigue ailleurs.
   */
  const CLE_ANCRE = 't360.ancreFormation';
  const ANCRES = ['parrainage'];
  function lireAncreAdresse() {
    const a = (window.location.hash || '').replace(/^#/, '');
    if (!ANCRES.includes(a)) return false;
    try { sessionStorage.setItem(CLE_ANCRE, a); } catch { /* rien */ }
    vouloir('formation');
    try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* rien */ }
    return true;
  }
  function ancreVoulue() {
    let a = null;
    try { a = sessionStorage.getItem(CLE_ANCRE); sessionStorage.removeItem(CLE_ANCRE); } catch { a = null; }
    return ANCRES.includes(a) ? a : null;
  }
  lireAncreAdresse();
  // Le lien ouvert dans un onglet ou l eleve est DEJA connecte : on y va tout de suite.
  window.addEventListener('hashchange', () => {
    if (lireAncreAdresse() && _droits && _droits.formation) entrer(espaceVoulu() || 'formation');
  });

  // ⚠️ Au chargement, si la derniere fois c etait la formation, on couvre tout
  // de suite : `restoreSession()` affichera le journal avant qu on ait les droits.
  attendre(espaceVouluSansConsommer() || dernierEspace());

  /**
   * 22/12 13h24 (Manu) : sur le SITE, « Mon journal » d un coach s ouvrait vide (aucun compte, tout à zéro).
   * À la connexion, un coach atterrit dans le back-office et ses propres données ne sont jamais chargées ;
   * seule l appli les chargeait (04/12). 23/12 : l Accueil les demande aussi, il restait à 0. Un seul chargement par page, jamais pendant la vue d un élève.
   */
  let _journalCoach = false;
  function chargerJournalCoach() {
    const moi = window.currentUser;
    if (_journalCoach || !moi || moi.role !== 'coach' || !moi.uuid || typeof window.refreshAllModules !== 'function') return;
    if (window.CoachView && window.CoachView.isActive && window.CoachView.isActive()) return;
    _journalCoach = true;
    Promise.resolve().then(() => window.refreshAllModules()).catch((e) => { _journalCoach = false; console.warn('[ACCES] journal coach', e && e.message); });
  }

  /* ══ LES CADENAS (Manu, 28/12/2026) ═════════════════════════════════════════
   * Un ancien membre sans abonnement garde la formation. Les autres rubriques restent VISIBLES, figées,
   * avec un cadenas à côté. Il arrive directement dans la formation, l Accueil aussi est sous cadenas.
   * Même écran pour un abonnement terminé et pour une pause après un impayé.
   * ⛔ Confort d affichage seulement : la vraie serrure reste en base (a_acces_journal, can_view_replays).
   * ⚠️ `programme` : les 23 du programme seulement. Tous les autres gardent l écran d avant.
   */
  const CADENAS = '<svg class="t360-cadenas" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5.200a3 3 0 0 1 6 0V7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><rect x="3" y="6.800" width="10" height="7.200" rx="2" fill="currentColor"/></svg>';
  function estGele() {
    const d = _droits;
    if (!d || d.connu !== true || !d.formation || d.journal || !d.programme) return false;
    if (['coach', 'admin'].includes((window.currentUser || {}).role)) return false;
    return !(window.CoachView && window.CoachView.isActive && window.CoachView.isActive());
  }
  function styleCadenas() {
    if (document.getElementById('t360CadenasStyle')) return;
    const s = document.createElement('style'); s.id = 't360CadenasStyle';
    s.textContent = `.t360-cadenas{width:13px!important;height:13px!important;flex:none;color:#e8b84b;filter:none!important;padding:0!important}
#t360Nav button.est-gele>span,#t360Nav button.est-gele>svg.t3{opacity:.5}
@media (max-width:1023.98px){#t360Nav button.est-gele .t360-cadenas{position:absolute;top:6px;left:calc(50% + 9px)}}
html.t360-appli #t360Barre button.est-gele>svg:not(.t360-cadenas){opacity:.42}
html.t360-appli #t360Barre button.est-gele .t360-cadenas{position:absolute;top:9px;left:calc(50% + 9px);width:15px!important;height:15px!important}
#formationApp button.est-gele .t360-cadenas{margin-left:7px;vertical-align:-1px}
html.t360-gele #t360Bandeau .t360-bd-cloche,html.t360-gele #t360Nav [data-nav-perso],html.t360-gele #t360Nav .t360-nav__zoom{display:none!important}
#t360CadenasPop{position:fixed;inset:0;z-index:2147483200;display:grid;place-items:center;padding:20px;font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif}
#t360CadenasPop .cd-voile{position:absolute;inset:0;background:rgba(0,0,0,.66)}
#t360CadenasPop .cd-carte{position:relative;width:min(100%,390px);box-sizing:border-box;background:#151518;border:1px solid rgba(232,184,75,.4);border-radius:22px;padding:28px 22px 22px;text-align:center;color:#ececee;box-shadow:0 30px 60px -20px rgba(0,0,0,.9)}
#t360CadenasPop .cd-carte>.t360-cadenas{display:block;margin:0 auto;width:38px!important;height:38px!important}
#t360CadenasPop h3{margin:12px 0 8px;font-size:21px;line-height:1.25;font-weight:700;color:#fff}
#t360CadenasPop p{margin:0 0 18px;font-size:16px;line-height:1.5;color:#c9c9cc}
#t360CadenasPop button,#t360CadenasPop a{display:block;width:100%;box-sizing:border-box;height:50px;line-height:50px;border-radius:14px;font-size:16px;font-weight:700;text-align:center;text-decoration:none;cursor:pointer}
#t360CadenasPop button{border:0;background:#e8b84b;color:#1a1306}
#t360CadenasPop a{margin-top:10px;border:1px solid rgba(255,255,255,.18);color:#ececee;line-height:48px;font-weight:600}`;
    document.head.appendChild(s);
  }
  /** Touche une rubrique sous cadenas : on dit ce qui reste ouvert, jamais un clic sans réponse. */
  function cadenas(nom) {
    styleCadenas();
    const vieux = document.getElementById('t360CadenasPop'); if (vieux) vieux.remove();
    const avant = document.activeElement;
    const f = document.createElement('div'); f.id = 't360CadenasPop';
    f.innerHTML = `<div class="cd-voile" data-cd-fermer></div><div class="cd-carte" role="dialog" aria-modal="true" aria-labelledby="t360CadenasT">${CADENAS}<h3 id="t360CadenasT"></h3><p>Ta formation reste ouverte. Ce que tu as enregistré n’est pas effacé, tu le retrouves si tu reviens.</p><button type="button" data-cd-fermer>Continuer ma formation</button><a href="mailto:contact@trader360.fr">Nous écrire</a></div>`;
    f.querySelector('h3').textContent = `${nom}, rubrique fermée`;
    const fermer = () => { f.remove(); document.removeEventListener('keydown', echap); if (avant && avant.focus) avant.focus(); };
    const echap = (e) => { if (e.key === 'Escape') fermer(); };
    f.addEventListener('click', (e) => { if (e.target.closest('[data-cd-fermer]')) { fermer(); versFormation(); } });
    document.addEventListener('keydown', echap);
    document.body.appendChild(f); f.querySelector('button').focus();
  }
  /** Ramène un membre sous cadenas dans la formation, sans la recharger s il y est déjà. */
  function versFormation() {
    const el = document.getElementById('formationApp');
    if (!el || getComputedStyle(el).display === 'none') entrer('formation');
  }
  /** Les boutons Live de la page formation, eux aussi sous cadenas. Rejouable : se défait si les droits reviennent. */
  function poserCadenas() {
    const gele = estGele();
    if (gele) styleCadenas();
    document.documentElement.classList.toggle('t360-gele', gele);
    document.querySelectorAll('#formationApp [data-go="live"]').forEach((b) => {
      const pose = b.classList.contains('est-gele');
      if (gele && !pose) { b.classList.add('est-gele'); b.insertAdjacentHTML('beforeend', CADENAS); b.setAttribute('aria-label', 'Live, rubrique fermée'); }
      if (!gele && pose) { b.classList.remove('est-gele'); b.removeAttribute('aria-label'); const c = b.querySelector('.t360-cadenas'); if (c) c.remove(); }
    });
  }
  // En capture : passe avant l ouverture de la page Live (site) et de l onglet Live (appli).
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#formationApp [data-go="live"]');
    if (b && estGele()) { e.preventDefault(); e.stopImmediatePropagation(); cadenas('Live'); }
  }, true);

  function entrer(espace) {
    // Sous cadenas, le journal n ouvre rien : la formation, sans la recharger si elle est déjà là.
    if (espace === 'journal' && estGele()) { versFormation(); return; }
    try { localStorage.setItem(CLE_DERNIER, espace); } catch { /* rien */ }
    const coach = document.getElementById('coachApp');
    // ⚠️ On retient d'ou l'on vient AVANT de masquer : le chemin de retour de la
    // formation ne mene pas au meme endroit pour un coach et pour un eleve.
    _origine = (coach && getComputedStyle(coach).display !== 'none') ? 'coach' : 'journal';
    masquerTout();
    if (espace === 'formation') {
      // ⚠️ `block` et pas `flex` : c'est une page, en-tete au-dessus du contenu.
      montrer('formationApp', true, 'block');
      /**
       * ⚠️ UN MARQUEUR SUR LE CORPS, parce que deux elements du journal vivent
       * HORS de `#mainApp` et restaient donc affiches par-dessus l espace
       * formation. Mesure du 11/10/2026, elements visibles hors
       * `#formationApp` : le pied de page legal (1440x61) et l horloge
       * `.aube-clock` (120x18). ⛔ Le pied de page apparaissait en bleu sous la
       * maquette, et la capture le montrait.
       * ⚠️ Le journal n est pas touche : la regle CSS ne mord que tant que cet
       * attribut est pose, et `masquerTout()` le retire.
       */
      document.body.dataset.espace = 'formation';
      appliquer();
      nommerEleve();
      if (window.Formation) window.Formation.ouvrir(ancreVoulue() || 'accueil');
      else console.error('[ACCES] ⛔ supabase-formation.js non charge');
      return;
    }
    sortirDeLaFormation();
    montrer('mainApp', true);
    appliquer();
    if (window.showSection) window.showSection('dashboard');
    window.scrollTo({ top: 0, behavior: 'instant' }); // on entre toujours dans le journal par le haut
  }

  /**
   * Le chemin de retour, selon d'ou l'on vient. ⛔ Appele par `appliquer()` et
   * pas seulement par `entrer()` : sinon un rechargement des droits reafficherait
   * « Revenir au journal » a un coach, puisque `appliquer()` ne regarde que
   * `data-droit`. Les deux ne peuvent plus diverger.
   */
  function majRetour() {
    const versJournal = document.querySelector('.formation-retour-journal');
    const versCoach = document.querySelector('.formation-retour-coach');
    if (versJournal) versJournal.hidden = _origine === 'coach' || !aJournal();
    if (versCoach) versCoach.hidden = _origine !== 'coach';
  }

  /** Le prenom dans la tete de page. ⚠️ Vide plutot que faux si on ne le sait pas. */
  function nommerEleve() {
    const el = document.getElementById('formationTeteNom');
    if (!el) return;
    const u = window.currentUser || {};
    el.textContent = u.first_name || u.prenom || u.full_name || '';
  }

  /**
   * ⛔ ON ARRETE LES ANIMATIONS DE LA FORMATION AVANT DE SORTIR, et c est une
   * correction mesuree le 11/10/2026. `Formation.arreterAnimations()` existait,
   * ecrite expres pour cela, et ⚠️ ELLE N ETAIT BRANCHEE A RIEN. Mesure du banc,
   * encre du canevas des confettis apres le retour au journal :
   *
   *     2550  ->  1142  ->  183        la boucle tournait toujours
   *
   * Elle s eteignait d elle-meme au bout de 130 trames, donc personne n aurait
   * rien vu : juste deux secondes de calcul derriere une interface masquee, a
   * chaque celebration. ⛔ C est le motif « module ecrit, teste, mais jamais
   * cable » de ce depot.
   */
  function sortirDeLaFormation() {
    // ⚠️ Lot 18 : `quitter()` arrete les animations ET ferme le lecteur
    // Vimeo, en ecrivant sa position. L ancien nom reste en repli.
    if (window.Formation && window.Formation.quitter) {
      window.Formation.quitter();
    } else if (window.Formation && window.Formation.arreterAnimations) {
      window.Formation.arreterAnimations();
    }
  }

  /** Ramene l'eleve a son journal. ⛔ Ne verifie rien : la serrure est en base. */
  function retourJournal() {
    sortirDeLaFormation();
    masquerTout();
    montrer('mainApp', true);
    if (window.showSection) window.showSection('dashboard');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /**
   * Se deconnecter depuis l espace membre. ⚠️ Le lecteur est ferme d abord,
   * pour que la position de lecture soit ecrite avant que `logout()` recharge
   * la page ; sinon la derniere minute regardee serait perdue sans erreur.
   * ⛔ `logout()` est celui du depot (supabase-auth.js) : un seul chemin de
   * deconnexion, pas deux a tenir en accord.
   */
  async function deconnecter() {
    try {
      // ⚠️ On ATTEND l ecriture (au plus 600 ms + une requete) : `logout()`
      // recharge la page, et un rechargement coupe une requete en vol.
      if (window.Formation && window.Formation.quitter) await window.Formation.quitter();
      else sortirDeLaFormation();
    } catch (e) { console.warn('[ACCES] fermeture du lecteur avant deconnexion :', e); }
    if (typeof window.logout === 'function') window.logout();
    else console.error('[ACCES] ⛔ window.logout absent : supabase-auth.js non charge ?');
  }

  /** Ramene le coach a son espace. ⛔ Ne touche pas aux droits : il n'en a pas. */
  function retourCoach() {
    // ⛔ 22/12 17h52 (Manu) : garde-fou, jamais l espace coach pour un élève (la base refuse aussi ses données).
    const vueCoach = !!(window.CoachView && window.CoachView.isActive && window.CoachView.isActive());
    if (!vueCoach && !['coach', 'admin'].includes((window.currentUser || {}).role)) return;
    sortirDeLaFormation();
    masquerTout();
    montrer('coachApp', true);
  }

  /**
   * Oriente après l'ouverture d'une session.
   *
   * ── ⛔ POURQUOI CETTE FONCTION ATTEND, ET POURQUOI ELLE LIT LE RÔLE ─────────
   *
   * La première version décidait tout de suite et regardait si `#coachApp` était
   * visible pour savoir si elle avait affaire à un coach. ⛔ LES DEUX ÉTAIENT
   * FAUX, et le second à cause du premier.
   *
   * `onAuthStateChange` passe dès que la session est connue. `restoreSession()`,
   * elle, interroge encore `public.users` et ne pose l'interface qu'ensuite. Au
   * moment où cette fonction s'exécutait, AUCUNE des deux interfaces n'était
   * affichée : le test « le coach est-il à l'écran » rendait donc toujours non,
   * et un coach se voyait proposer le choix entre deux espaces d'élève.
   *
   * ⚠️ MESURÉ le 10/10/2026, les deux chemins en concurrence, à 1440 px :
   *
   *     coach  : choixEspace visible ET coachApp visible   deux écrans empilés
   *     élève  : choixEspace visible ET mainApp visible    deux écrans empilés
   *
   * Dans les deux cas, l'écran de choix se posait par-dessus une interface déjà
   * en place. ⛔ Aucune erreur, aucun message : juste un écran de trop.
   *
   * La correction tient en deux points. On ATTEND que `restoreSession()` ait posé
   * `window.currentUser`, qui est le signal que le rôle est connu et l'interface
   * choisie. Et on lit le RÔLE, à la même source que `restoreSession()` et que
   * `is_coach()`, au lieu de deviner depuis l'écran.
   */
  async function attendreSession(msMax = 6000) {
    const debut = Date.now();
    while (!window.currentUser && Date.now() - debut < msMax) {
      await new Promise((r) => setTimeout(r, 60));
    }
    return window.currentUser || null;
  }

  /**
   * ⚠️ UNE ORIENTATION PAR SESSION, pas une par evenement. `onAuthStateChange`
   * (supabase-auth.js) appelle `orienter()` a INITIAL_SESSION, a SIGNED_IN et a
   * chaque TOKEN_REFRESHED, soit toutes les heures environ. Sans ce garde, un
   * eleve en plein journal etait ramene au tableau de bord (ou, avant le 14/10,
   * a l ecran de choix) au premier rafraichissement du jeton, sans rien avoir
   * fait. On ne reoriente que si personne n est oriente, ou si la personne a
   * change, ou si aucun espace n est a l ecran (apres une deconnexion).
   */
  let _orienteId = null;
  function espaceAffiche() {
    return ['formationApp', 'mainApp', 'coachApp'].some((id) => {
      const el = document.getElementById(id);
      return el && getComputedStyle(el).display !== 'none';
    });
  }

  async function orienter() {
    // ⚠️ Le marqueur d attente tombe quoi qu il arrive a la sortie : voir
    // `attendre()`. Un `return` oublie dans une branche ne peut plus le laisser.
    try {
      await orienterVraiment();
    } finally {
      finAttente();
    }
  }

  async function orienterVraiment() {
    const u = await attendreSession();
    const idSession = u ? (u.id || u.auth_id || u.email || null) : null;
    if (u && idSession && _orienteId === idSession && espaceAffiche()) {
      console.log('[ACCES] orientation deja faite pour cette session, rien a refaire');
      return;
    }
    if (u) _orienteId = idSession;

    // ⛔ UN COACH N'EST PAS ORIENTÉ. Son interface est `#coachApp`, `restoreSession`
    // l'a déjà posée, et son entrée « Formation » vit dans sa propre barre
    // latérale. Lui proposer un choix entre deux espaces d'élève n'a pas de sens.
    if (u && ['coach', 'admin'].includes(u.role)) {
      await charger();
      appliquer();
      return;
    }

    // ⚠️ Pas de `currentUser` après six secondes : `restoreSession` a échoué ou
    // n'a pas rendu la main. ⛔ On ne pose RIEN par-dessus ce qui est à l'écran :
    // écraser une interface qu'on n'a pas comprise est pire que de s'abstenir.
    if (!u) {
      // ⚠️ `orienter()` n est appelee QUE lorsqu une session existe. Depasser le
      // delai veut donc dire que `restoreSession()` a echoue, pas que la personne
      // n est pas connectee : lui laisser l ecran de connexion serait trompeur.
      // ⛔ ET SURTOUT PAS « tu n as aucun acces » : on ne sait pas, on le dit.
      console.error('[ACCES] ⛔ session non restaurée après 6 s : message d incertitude');
      const bloc = document.getElementById('choixAucunDroit');
      const blocErreur = document.getElementById('choixErreur');
      if (bloc) bloc.hidden = true;
      if (blocErreur) blocErreur.hidden = false;
      // ⚠️ masquerTout() et pas seulement authScreen + mainApp : l'interface coach et
      // la formation restaient sinon sous l'écran de choix (téléphone, 30/11/2026).
      masquerTout();
      montrer('choixEspace', true);
      // ⛔ Et aucune porte n est montree : on ne sait pas lesquelles existent.
      document.querySelectorAll('[data-droit], [data-journal-bouton]').forEach((e) => { e.hidden = true; });
      return;
    }

    await charger();
    const d = _droits;

    // ⚠️ TROIS CAS, ET ILS NE SE RESSEMBLENT QUE DE LOIN. Une lecture qui rend
    // zéro ligne dit « pas de droits ». Une lecture en ERREUR ne dit rien du tout,
    // et annoncer « tu n'as aucun droit » à quelqu'un dont la requête a échoué
    // serait un mensonge poli.
    // ⛔ TOUT CE QUI N EST PAS CONNU EST UNE INCERTITUDE, JAMAIS UN REFUS.
    // Une session absente, une requete en erreur : dans les deux cas on ne SAIT
    // pas, et un faux « tu n as aucun acces » est pire qu une seconde d attente,
    // parce que la personne croit avoir perdu ce qu elle a paye.
    const erreur = d.connu === false;
    const aucun = !erreur && !d.formation && !d.journal;

    const bloc = document.getElementById('choixAucunDroit');
    const blocErreur = document.getElementById('choixErreur');
    if (bloc) bloc.hidden = !aucun;
    if (blocErreur) blocErreur.hidden = !erreur;

    if (aucun || erreur) {
      masquerTout();
      montrer('choixEspace', true);
      appliquer();
      return;
    }

    // ⚠️ Un seul droit : on entre directement. Faire choisir entre une porte et
    // un mur serait une question dont on connaît déjà la réponse.
    if (d.formation !== d.journal) {
      const voulu = espaceVoulu();
      // ⛔ Sauf si l eleve a demande PRECISEMENT l autre : on lui montre
      // pourquoi elle est fermee (et, pour le journal, comment la demander).
      // Un ancien membre arrive toujours dans sa formation, jamais devant un écran de refus (Manu, 28/12).
      if (voulu && !d[voulu] && !estGele()) {
        masquerTout();
        montrer('choixEspace', true);
        appliquer();
        return;
      }
      entrer(d.formation ? 'formation' : 'journal');
      return;
    }

    // ⚠️ Les deux droits : l espace demande sur l ecran de connexion, sinon le
    // dernier ouvert, sinon seulement l ecran de choix. Demande de Nadir du
    // 14/10 : « c est direct, il n y a pas d ecran intermediaire ».
    // 03/12/2026 : une seule porte d entree (Accueil par-dessus) : plus d ecran de choix, le journal par defaut.
    const direct = espaceVoulu() || dernierEspace() || 'journal';
    if (direct) { entrer(direct); return; }

    masquerTout();

    montrer('choixEspace', true);
    appliquer();
  }

  const aJournal = () => !!(_droits && _droits.journal);

  /**
   * ── ⚠️ LE BOUTON « JOURNAL » A QUATRE ÉTATS, PAS DEUX ─────────────────────
   *
   * ⛔ CECI REMPLACE LA RÈGLE « ne montre jamais une porte fermée ». Ici la porte
   * fermée EST la demande : c'est par elle qu'un élève obtient le journal. Ce
   * qu'il ne faut pas, c'est une porte qui ne dit rien quand on la pousse.
   *
   * ⚠️ `retire` PRIME sur `demande` : qui a perdu le droit puis redemande reste
   * dans le cas « retiré », parce que c'est le message qui le concerne.
   */
  function etatJournal() {
    const d = _droits || {};
    if (d.journal) return 'actif';
    if (d.retireLe) return 'retire';
    if (d.demandeLe) return 'attente';
    return 'jamais';
  }

  const LIBELLES = {
    actif: 'Journal de trading',
    jamais: "Demander l acces au journal",
    attente: 'Demande envoyee',
    // ⚠️ Le quatrieme n est PAS un bouton grise : il reste cliquable et EXPLIQUE.
    // Arbitrage de Nadir. ⛔ Pas de refus muet.
    retire: 'Journal de trading',
  };

  /**
   * ⚠️ TEXTE QUI PARLE AU NOM DE NADIR, repris tel quel. ⛔ Ne le reformule pas.
   */
  const MESSAGE_RETIRE = "Tu n'es plus abonné aux outils. Recontacte les coachs "
    + "pour l'accompagnement.";

  function rendreBoutonJournal() {
    const etat = etatJournal();
    document.querySelectorAll('[data-journal-bouton]').forEach((b) => {
      b.textContent = LIBELLES[etat];
      b.dataset.etatJournal = etat;
      // ⛔ `disabled` SEULEMENT en attente : c est le seul etat ou cliquer ne
      // mene nulle part et n apprend rien. Les trois autres font quelque chose.
      b.disabled = etat === 'attente';
      b.hidden = false;
    });
    const msg = document.getElementById('journalMessageRetire');
    if (msg) { msg.textContent = MESSAGE_RETIRE; msg.hidden = true; }
  }

  /** Le clic, selon l etat. ⛔ Ne touche NI `public.users.status` NI la formation. */
  async function cliquerJournal() {
    const etat = etatJournal();
    if (etat === 'actif') return entrer('journal');
    if (etat === 'attente') return;
    if (etat === 'retire') {
      const msg = document.getElementById('journalMessageRetire');
      if (msg) msg.hidden = false;
      return;
    }
    // ── « jamais demandé » : on pose la demande, et RIEN d autre ────────────
    const { data } = await cli().auth.getUser();
    const uid = data?.user?.id;
    if (!uid) return;
    // ⚠️ UNE SEULE COLONNE EST ÉCRITE, et le `grant update (journal_demande_le)`
    // de la migration 03 fait que c est la seule qui PUISSE l etre. L interface
    // ne se protege pas elle-meme : la barriere est dans le grant.
    const { error } = await cli().from('acces_membre')
      .update({ journal_demande_le: new Date().toISOString() })
      .eq('user_id', uid);
    if (error) {
      console.error('[ACCES] ⚠️ demande NON enregistree :', error.message);
      return;
    }
    _droits.demandeLe = new Date().toISOString();
    rendreBoutonJournal();
  }


  window.Acces = {
    charger,
    appliquer,
    orienter,
    entrer,
    chargerJournalCoach,
    vouloir,
    etatJournal,
    rendreBoutonJournal,
    cliquerJournal,
    MESSAGE_RETIRE,
    retourCoach,
    majRetour,
    retourJournal,
    deconnecter,
    estGele,
    cadenas,
    versFormation,
    CADENAS,
    droits: () => _droits,
    aFormation: () => !!(_droits && _droits.formation),
    aJournal: () => !!(_droits && _droits.journal),
    aCommunaute: () => !!(_droits && _droits.journal && _droits.communaute !== false),
    /** Pour la sonde uniquement. ⛔ Ne pas appeler depuis l'interface. */
    _poser: (d) => { _droits = Object.assign({ connu: true, motif: 'sonde' }, d); },
  };
})();
