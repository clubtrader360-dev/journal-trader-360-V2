/**
 * LA CHECKLIST AVANT SÉANCE DU JOURNAL (30/11/2026).
 *
 * Consigne de Nadir et Manu :
 *   · Retirer l ancienne checklist (10 points : État mental + Préparation de séance).
 *   · La remplacer par la rubrique « Avant la séance » du PDF de la formation
 *     (`assets/formation/checklist-avant-seance-trader360.pdf`) : 9 points, même forme.
 *   · 23/12/2026, 17h58 à 18h01 (Manu) : « Risque maximal défini » remplace « Plan écrit »,
 *     « Indicateur vérifié » passe en dernier. Le PDF de la formation a été refait pareil.
 *   · Pas obligatoire pour entrer dans le live : un simple rappel dans le bloc Live
 *     du tableau de bord (`#t360LiveBloc`, branche de Manu) ; si elle n est pas
 *     remplie, le rappel du journal (bannière à l ajout d un trade) reste.
 *   · Garder l historique : la table `checklist_validations` ne perd rien.
 *
 * ── CE QUI EST ENREGISTRÉ ───────────────────────────────────────────────────
 *   · L état du JOUR, case par case, dans ce navigateur (clé par date LOCALE) : page
 *     vierge chaque jour. ⛔ L ancienne checklist gardait les cases de la veille.
 *   · « Valider ma checklist » (tous les points cochés) écrit la ligne du jour dans
 *     `checklist_validations`, comme avant : le tableau de bord coach la lit sans
 *     changement. La colonne `details` garde le détail des cases.
 *
 * ── VUE COACH ───────────────────────────────────────────────────────────────
 *   En vue élève (CoachView), on lit la ligne du jour de L ÉLÈVE en base, jamais le
 *   navigateur du coach, et rien n est modifiable.
 */
(function () {
  'use strict';

  const POINTS = [
    ['coherence', 'Cohérence cardiaque', '5 secondes d’inspiration, 5 secondes d’expiration. Entre 1 et 5 minutes, jamais zéro.'],
    ['etat', 'État du jour', '« Est-ce que je suis dans un bon état aujourd’hui ? » Si la réponse est non, tu ne trades pas.'],
    ['journal-veille', 'Journal de la veille', 'Tes qualités à garder, les défauts à éviter aujourd’hui.'],
    ['anti-tilt', 'Feuille anti-tilt', 'Sous les yeux. Tu la lis avant que ça dérape, pas après.'],
    ['risque', 'Risque maximal défini', 'Sécurité mise en place avant la séance, avec le lock et la limite de perte du jour.'],
    ['annonces', 'Annonces 3 étoiles', 'Celles de la journée, contrôlées juste avant d’ouvrir ton graphique.'],
    ['niveaux', 'Tendance et niveaux', 'Clôture de la veille, VWAP, moyennes mobiles, bandes de Bollinger, points pivots, POC.'],
    ['zones', 'Zones d’achat et de vente', 'Repérées en 30 minutes, affinées en 5 minutes. Tu sais à l’avance où acheter et où vendre.'],
    ['indicateur', 'Indicateur vérifié', 'L’indicateur Trader 360 est une aide. Tu vérifies et tu valides ce qu’il te donne.'],
  ];
  const NB = POINTS.length;
  // Les plateformes s ouvrent d ici, une fois la checklist validée (Manu, 23/12/2026, 18h08).
  const PLATEFORMES = [
    // Dernier champ : le fond du bloc, à la couleur de la marque, écriture noire (Manu, 23/12/2026, 19h50)
    ['Tradovate', 'https://trader.tradovate.com/', '/assets/marque/tradovate-rond.png', 'bleu'],
    ['TopstepX', 'https://topstepx.com/', '/assets/marque/topstepx-rond.png', 'blanc'],
  ];
  const CLE_JOUR = (d) => 't360.checklist.v2.' + d;

  /** Date LOCALE. ⛔ Pas toISOString (UTC) : entre minuit et 1 h à Paris, on était encore la veille. */
  const jourLocal = (dt) => {
    const d = dt || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const vide = () => ({ v: 2, avant: [], valide_a: null });
  const ordonner = (ids) => POINTS.map(([k]) => k).filter((k) => ids.includes(k));

  const sb = () => window.supabaseClient || null;
  const coachVue = () => !!(window.CoachView && typeof window.CoachView.isActive === 'function' && window.CoachView.isActive());
  const uuidEleve = () => (window.currentUser && window.currentUser.uuid) || window.currentUserUuid || null;

  let etat = vide();
  let jour = jourLocal();

  function lireLocal() {
    try {
      const v = JSON.parse(localStorage.getItem(CLE_JOUR(jour)) || 'null');
      if (v && v.v === 2 && Array.isArray(v.avant)) return { v: 2, avant: ordonner(v.avant), valide_a: v.valide_a || null };
    } catch (e) { /* navigation privée stricte */ }
    return vide();
  }
  function ecrireLocal() {
    if (coachVue()) return;
    try { localStorage.setItem(CLE_JOUR(jour), JSON.stringify(etat)); } catch (e) { /* rien */ }
  }
  /** Le registre que lit l alerte « trade ajouté sans checklist » (index.html). */
  function marquerValidationLocale() {
    try {
      const v = JSON.parse(localStorage.getItem('checklist_validations') || '{}');
      v[jour] = { timestamp: Date.now(), completed: true, items_checked: etat.avant.length, total_items: NB, completion_rate: 100 };
      localStorage.setItem('checklist_validations', JSON.stringify(v));
    } catch (e) { /* rien */ }
  }

  /** Écrit la ligne du jour. ⚠️ Seulement une fois validée : c est ce que compte le coach. */
  async function ecrireBase() {
    if (coachVue() || !etat.valide_a) return;
    const c = sb(), u = uuidEleve();
    if (!c || !u) return;
    const ligne = {
      user_id: u, validation_date: jour,
      items_checked: etat.avant.length, total_items: NB,
      completion_rate: Math.round((etat.avant.length / NB) * 100),
      details: etat,
    };
    try {
      let { error } = await c.from('checklist_validations').upsert(ligne, { onConflict: 'user_id,validation_date' });
      // ⚠️ Filet : sans la colonne `details`, on garde au moins la validation (ce que lit le coach).
      if (error && /details/i.test(error.message || '')) {
        delete ligne.details;
        ({ error } = await c.from('checklist_validations').upsert(ligne, { onConflict: 'user_id,validation_date' }));
      }
      if (error) {
        console.warn('[CHECKLIST] enregistrement refusé :', error.message);
        signaler('Ta checklist est gardée sur cet appareil, mais pas encore enregistrée en ligne. Réessaie dans un instant.');
      } else { signaler(''); if (window.T360RelireChecklists) window.T360RelireChecklists(); } // la note « Tenue du journal » suit
    } catch (e) {
      console.warn('[CHECKLIST] enregistrement :', e);
      signaler('Pas de connexion : ta checklist est gardée sur cet appareil.');
    }
  }

  /* ── Le rendu : la rubrique 1 du PDF ───────────────────────────────────── */
  const ICONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function rendre() {
    const racine = document.getElementById('checklistSeance');
    if (!racine) return;
    const vue = coachVue();
    const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    // Le titre reste dans la colonne de gauche (choix de Nadir, 30/11). Un emplacement
    // #checklistSeanceTete, s il existait, le recevrait à la place : il n existe pas aujourd hui.
    const tete = document.getElementById('checklistSeanceTete');
    const htmlTete = `
      <div class="cs-eyebrow">La méthode Trader 360</div>
      <h2 class="cs-titre">Ta checklist <span>avant séance.</span></h2>
      <p class="cs-sous">${vue ? 'Vue coach : la checklist du jour de l’élève, en lecture seule.' : 'Coche chaque point avant d’ouvrir ta plateforme. Elle repart à zéro chaque jour.'}</p>`;
    if (tete) tete.innerHTML = htmlTete;
    racine.innerHTML = `
      ${tete ? '' : `<header class="cs-haut">${htmlTete}</header>`}
      <p class="cs-signal" data-signal hidden></p>
      <div class="cs-tete">
        <span class="cs-num">1</span><h3>Avant la séance</h3><span class="cs-trait"></span>
        <span class="cs-compte" data-compte>0 / ${NB}</span>
      </div>
      <div class="cs-carte" role="group" aria-label="Avant la séance, ${NB} points à cocher">
        ${POINTS.map(([id, titre, aide]) => `
        <label class="cs-ligne">
          <input type="checkbox" data-id="${esc(id)}" ${vue ? 'disabled' : ''}>
          <span class="cs-case" aria-hidden="true">${ICONE}</span>
          <span class="cs-titre-point">${esc(titre)}</span>
          <span class="cs-aide">${esc(aide)}</span>
        </label>`).join('')}
      </div>
      <div class="cs-pied">
        <div class="cs-jour">
          <i class="far fa-calendar" aria-hidden="true"></i>
          <p><span class="cs-date">${esc(date.charAt(0).toUpperCase() + date.slice(1))}</span><span class="cs-etat" data-etat></span></p>
          ${vue ? '' : '<button type="button" class="cs-reset" data-reset>Tout décocher</button>'}
        </div>
        ${vue ? '' : `<div class="cs-blocs" data-blocs>
          <button type="button" class="cs-btn" data-valider>Valider ma checklist</button>
          ${PLATEFORMES.map(([nom, url, logo, fond]) => `<a class="cs-ouvrir cs-ouvrir--${fond}" href="${url}" target="_blank" rel="noopener" hidden><img src="${logo}" alt="" width="26" height="26">Ouvrir ${nom}</a>`).join('')}
        </div>`}
      </div>`;
    maj();
    requestAnimationFrame(alignerDroite);
  }

  /** Aligne le cadre de droite (Qualités / Défauts) sur le haut du cadre de la checklist. */
  function alignerDroite() {
    const racine = document.getElementById('checklistSeance');
    const grille = racine && racine.closest('.cs-grille');
    const carte = racine && racine.querySelector('.cs-carte');
    if (!grille || !carte) return;
    const deuxColonnes = getComputedStyle(grille).gridTemplateColumns.trim().split(/\s+/).length > 1;
    // ⚠️ Le zoom du journal (#61, CSS `zoom` sur .main-content) : la mesure est faite À L ÉCRAN
    // (zoomée) mais la marge s applique AVANT le zoom. À 70 %, 120 px mesurés devenaient 84 px
    // posés : 36 px d écart (mesuré sur l aperçu). On ramène la mesure à l échelle de la mise en page.
    const echelle = racine.offsetWidth ? racine.getBoundingClientRect().width / racine.offsetWidth : 1;
    const ecran = carte.getBoundingClientRect().top - racine.getBoundingClientRect().top;
    const d = deuxColonnes ? Math.max(0, Math.round(ecran / (echelle || 1))) : 0;
    grille.style.setProperty('--cs-decalage', d + 'px');
  }

  function maj() {
    const racine = document.getElementById('checklistSeance');
    if (racine) {
      racine.querySelectorAll('input[data-id]').forEach((i) => {
        const c = etat.avant.includes(i.dataset.id);
        i.checked = c;
        i.closest('.cs-ligne').classList.toggle('est-coche', c);
      });
      const compte = racine.querySelector('[data-compte]');
      if (compte) compte.textContent = etat.avant.length + ' / ' + NB + (etat.avant.length === NB ? ' · complet' : '');
      const btn = racine.querySelector('[data-valider]');
      if (btn) {
        btn.disabled = etat.avant.length < NB || !!etat.valide_a;
        btn.textContent = etat.valide_a ? 'Checklist validée' : 'Valider ma checklist';
        racine.querySelector('[data-blocs]').classList.toggle('est-ouvert', !!etat.valide_a);
        racine.querySelectorAll('.cs-ouvrir').forEach((a) => { a.hidden = !etat.valide_a; });
        btn.classList.toggle('est-valide', !!etat.valide_a);
      }
      const e = racine.querySelector('[data-etat]');
      if (e) {
        const reste = NB - etat.avant.length;
        e.textContent = etat.valide_a
          ? 'Validée à ' + new Date(etat.valide_a).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '. Bonne séance.'
          : reste === 0 ? 'Les ' + NB + ' points sont cochés : valide ta checklist.'
          : (coachVue() ? (etat.avant.length ? etat.avant.length + ' point' + (etat.avant.length > 1 ? 's' : '') + ' coché' + (etat.avant.length > 1 ? 's' : '') + ', non validée.' : 'Pas encore remplie aujourd’hui.')
            : 'Encore ' + reste + ' point' + (reste > 1 ? 's' : '') + ' à cocher.');
        e.classList.toggle('est-ok', !!etat.valide_a);
      }
    }
    rappelLive();
  }

  function signaler(msg) {
    const el = document.querySelector('#checklistSeance [data-signal]');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  /* ── Les gestes ────────────────────────────────────────────────────────── */
  function brancher() {
    const racine = document.getElementById('checklistSeance');
    if (!racine || racine.dataset.branche) return;
    racine.dataset.branche = '1';
    racine.addEventListener('change', (e) => {
      const i = e.target.closest('input[data-id]');
      if (!i || coachVue()) return;
      verifierJour();
      const ids = new Set(etat.avant);
      if (i.checked) ids.add(i.dataset.id); else ids.delete(i.dataset.id);
      etat.avant = ordonner([...ids]);
      // ⚠️ Décocher après validation : la validation tombe pour aujourd hui, en local.
      //    La ligne en base reste (historique) ; elle sera réécrite à la prochaine validation.
      if (etat.avant.length < NB) etat.valide_a = null;
      ecrireLocal();
      maj();
    });
    racine.addEventListener('click', (e) => {
      if (e.target.closest('[data-valider]')) valider();
      if (e.target.closest('[data-reset]')) reinitialiser();
    });
  }

  function valider() {
    if (coachVue() || etat.avant.length < NB) return;
    etat.valide_a = new Date().toISOString();
    ecrireLocal();
    marquerValidationLocale();
    maj();
    ecrireBase();
    majKPIs();
    if (typeof window.dismissChecklistAlert === 'function') window.dismissChecklistAlert();
  }

  function reinitialiser() {
    if (coachVue()) return;
    if (!confirm('Décocher les ' + NB + ' points de la checklist ?')) return;
    etat = vide();
    ecrireLocal();
    maj();
  }

  /** Onglet resté ouvert après minuit : page vierge pour le nouveau jour. */
  function verifierJour() {
    const j = jourLocal();
    if (j !== jour) { jour = j; etat = lireLocal(); rendre(); }
  }

  /** Charge le jour : navigateur de l élève, complété par la base (autre appareil, vue coach). */
  async function charger() {
    jour = jourLocal();
    etat = coachVue() ? vide() : lireLocal();
    rendre();
    const c = sb(), u = uuidEleve();
    if (!c || !u) return;
    try {
      const { data } = await c.from('checklist_validations').select('details, validated_at, items_checked, total_items')
        .eq('user_id', u).eq('validation_date', jour).maybeSingle();
      if (!data) return;
      if (data.details && data.details.v === 2 && Array.isArray(data.details.avant)) {
        const base = { v: 2, avant: ordonner(data.details.avant), valide_a: data.details.valide_a || data.validated_at };
        if (coachVue() || (!etat.valide_a && base.valide_a)) { etat = base; ecrireLocal(); }
      } else if (coachVue()) {
        // Validée aujourd hui avec l ANCIENNE checklist (avant ce module) : on le dit, sans inventer de cases.
        etat = { v: 2, avant: [], valide_a: null };
        const e = document.querySelector('#checklistSeance [data-etat]');
        maj();
        if (e) e.textContent = 'Validée aujourd’hui avec l’ancienne checklist (' + (data.items_checked || '?') + ' / ' + (data.total_items || '?') + ').';
        return;
      }
      maj();
    } catch (e) { /* hors ligne : l état local suffit */ }
  }

  /* ── Les trois KPI du haut, calculés sur l historique EN BASE (et ce navigateur) ── */
  async function majKPIs() {
    const today = new Date();
    const jours = new Set();
    if (!coachVue()) {
      try {
        const v = JSON.parse(localStorage.getItem('checklist_validations') || '{}');
        Object.keys(v).forEach((d) => { if (v[d] && v[d].completed) jours.add(d); });
      } catch (e) { /* rien */ }
    }
    const c = sb(), u = uuidEleve();
    if (c && u) {
      try {
        const depuis = new Date(today.getFullYear(), today.getMonth() - 3, 1);
        const { data } = await c.from('checklist_validations').select('validation_date').eq('user_id', u).gte('validation_date', jourLocal(depuis));
        (data || []).forEach((r) => jours.add(r.validation_date));
      } catch (e) { /* rien */ }
    }
    let ouvres = 0, valides = 0;
    for (let d = new Date(today.getFullYear(), today.getMonth(), 1); d <= today; d.setDate(d.getDate() + 1)) {
      const w = d.getDay();
      if (w >= 1 && w <= 5) { ouvres++; if (jours.has(jourLocal(d))) valides++; }
    }
    let serie = 0;
    for (let d = new Date(today), g = 0; g < 400; g++, d.setDate(d.getDate() - 1)) {
      const w = d.getDay();
      if (w === 0 || w === 6) continue;
      if (jours.has(jourLocal(d))) serie++;
      else if (jourLocal(d) === jourLocal(today)) continue; // aujourd hui pas encore validé : la série tient
      else break;
    }
    const taux = ouvres ? Math.round((valides / ouvres) * 100) : 0;
    const set = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
    set('checklistCompletedCount', valides + '/' + ouvres);
    set('checklistCompletionRate', taux + '%');
    set('checklistStreak', serie + ' 🔥');
    const barre = document.getElementById('checklistCompletionBar');
    if (barre) barre.style.width = taux + '%';
  }

  /* ── Le rappel dans le bloc Live du tableau de bord (non bloquant) ─────── */
  function rappelLive() {
    // Bouton Checklist en haut du menu du journal : stylo à faire, coche une fois validée (Manu, 23/12 17h39).
    const m = document.getElementById('menuChecklist');
    if (m) {
      m.classList.toggle('est-ok', !!etat.valide_a);
      m.setAttribute('aria-label', etat.valide_a ? 'Checklist du jour validée, la revoir' : 'Remplir la checklist du jour');
    }
    const bloc = document.getElementById('t360LiveBloc');
    if (!bloc || coachVue()) return;
    let r = bloc.querySelector('.t360-live-checklist');
    if (!r) {
      r = document.createElement('button');
      r.type = 'button';
      r.className = 't360-live-checklist';
      r.addEventListener('click', () => { if (typeof window.showSection === 'function') window.showSection('checklist'); });
      bloc.appendChild(r);
    }
    const ok = !!etat.valide_a;
    r.classList.toggle('est-ok', ok);
    r.textContent = ok ? '✓ Checklist avant séance validée' : 'Pense à ta checklist avant séance (' + etat.avant.length + ' / ' + NB + ')';
    r.title = ok ? 'Checklist du jour validée' : 'Ouvrir la checklist avant séance';
  }

  // ⚠️ Remplace les fonctions de l ancienne checklist (index.html), appelées ailleurs par leur nom.
  window.updateChecklistKPIs = () => { majKPIs(); charger(); };
  window.checkTodayChecklistValidation = () => {
    if (etat.valide_a && jour === jourLocal()) return true;
    try { const v = JSON.parse(localStorage.getItem('checklist_validations') || '{}'); return !!(v[jourLocal()] && v[jourLocal()].completed); }
    catch (e) { return false; }
  };
  window.validateChecklist = valider;
  window.resetChecklist = reinitialiser;
  window.ChecklistSeance = { charger, points: POINTS, estValidee: () => !!etat.valide_a };

  function demarrer() {
    // Le décalage suit la largeur : fenêtre redimensionnée, titre qui passe sur deux lignes.
    window.addEventListener('resize', () => requestAnimationFrame(alignerDroite));
    if (window.ResizeObserver) {
      const r = document.getElementById('checklistSeance');
      if (r) new ResizeObserver(() => alignerDroite()).observe(r);
    }
    brancher();
    charger();
    majKPIs();
    // Le bloc Live est rendu par un autre script, parfois après nous : on le surveille.
    if (window.MutationObserver) {
      const obs = new MutationObserver(() => { if (document.getElementById('t360LiveBloc') && !document.querySelector('#t360LiveBloc .t360-live-checklist')) rappelLive(); });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
