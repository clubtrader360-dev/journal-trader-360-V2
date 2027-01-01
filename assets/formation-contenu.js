/**
 * ══ LE CONTENU DE LA FORMATION RÉGLÉ DEPUIS LE BACK-OFFICE, CÔTÉ PAGE (01/01/2027) ══
 *
 * Emmanuel, 23h07 : « on aurait même 2 choix. Le publié et la préversion ! »
 * Lit `formation_contenu` et pose les réglages sur `FormationDonnees`.
 *
 * ⛔ C'EST LA BASE QUI TRIE, pas cette page : la règle de lecture ne rend à un élève que la
 * ligne `publie`. Demander la préversion avec un compte élève ne montre donc rien de plus.
 * ⛔ SANS RÉPONSE, RIEN NE CHANGE : la formation reste celle de `formation-donnees.js`.
 */
(function () {
  'use strict';

  const CLE = 't360.formation.version';
  const lire = () => { try { return sessionStorage.getItem(CLE); } catch { return null; } };
  const ecrire = (v) => { try { if (v) sessionStorage.setItem(CLE, v); else sessionStorage.removeItem(CLE); } catch { /* rien */ } };

  // `?version=preversion&lecon=m05-l3` : les liens du back-office. Lus une fois, puis retirés de l'adresse.
  let _lecon = null;
  let _parLien = false;
  try {
    const q = new URLSearchParams(location.search);
    const v = q.get('version');
    if (v === 'preversion' || v === 'publie') {
      ecrire(v); _parLien = true;
      _lecon = /^m\d{2}[a-z]*-[a-z0-9-]+$/.test(q.get('lecon') || '') ? q.get('lecon') : null;
      q.delete('version'); q.delete('lecon');
      history.replaceState(history.state, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
    }
  } catch { /* rien */ }

  let _lignes = {};
  let _montre = 'publie';
  let _promesse = null;

  const eleveConsulte = () => !!(window.CoachView && window.CoachView.isActive && window.CoachView.isActive());

  /** @param {boolean} [force] relire la base même si c'est déjà fait dans cette page */
  function charger(force) {
    if (_promesse && !force) return _promesse;
    _promesse = (async () => {
      const cli = window.supabaseClient;
      const D = window.FormationDonnees;
      if (!cli || !D || !D.appliquer) return;
      const { data, error } = await cli.from('formation_contenu').select('etat, reglages, revision');
      if (error) { console.warn('[FORMATION] réglages illisibles, contenu de départ :', error.message); return; }
      _lignes = {};
      (data || []).forEach((l) => { _lignes[l.etat] = l; });
      _montre = lire() === 'preversion' && _lignes.preversion && !eleveConsulte() ? 'preversion' : 'publie';
      D.appliquer((_lignes[_montre] || {}).reglages || {});
    })().catch((e) => { console.warn('[FORMATION] réglages illisibles, contenu de départ :', e && e.message); });
    return _promesse;
  }

  window.FormationContenu = {
    charger,
    /** Ce que la page montre : 'preversion' ou 'publie'. */
    montre: () => _montre,
    /** Vrai pour un coach venu du back-office comparer les deux versions. Jamais pour un élève. */
    enComparaison: () => !!lire() && !!_lignes.preversion && !eleveConsulte(),
    async montrer(v) { ecrire(v); await charger(true); },
    quitter() { ecrire(null); },
    /** Vrai si cette page a été ouverte par un lien du back-office : on reste alors sur la formation. */
    parLien: () => _parLien,
    /** La leçon demandée par le lien du back-office, une seule fois. */
    leconDemandee() { const l = _lecon; _lecon = null; return l; },
  };
})();
