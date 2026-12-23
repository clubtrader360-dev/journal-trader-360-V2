/* ============================================================================
   TENUE DU JOURNAL, note sur 100 (décidé par Manu le 23/12/2026, 14h39 et 14h42).
   ⛔ La SEULE formule. Elle sert à la carte du tableau de bord, à la 6e branche du Trader 360 Score (à la place de
   la Récupération, 10 %), à la page coach, au rapport du dimanche et à la note envoyée au tableur. Script ordinaire
   dans le navigateur, importé tel quel par les fonctions serveur (d où `globalThis`).

     40  journal rempli chaque jour de trade
     20  checklist validée ces jours-là
     25  séances détaillées : texte (50 caractères), émotions avant ET après, points positifs OU erreurs, capture
     15  trades détaillés : setup, stop, méthode ou hors méthode cochée

   ⚠️ Les checklists ne sont enregistrées que depuis le 29/06/2026. Avant, on ne sait pas : ces jours ne comptent ni
   pour ni contre, et si AUCUN jour n est connu, la note se fait sur les trois autres lignes.
   ============================================================================ */
(function (g) {
  'use strict';
  var CHECKLIST_DEPUIS = '2026-06-29';
  var plein = function (v) { return v != null && String(v).trim() !== ''; };
  var liste = function (v) { return Array.isArray(v) && v.length > 0; };
  var jour = function (v) { return String(v || '').slice(0, 10); };
  var part = function (l) { return l.filter(Boolean).length / l.length; };

  /** Une séance, de 0 à 1. */
  function detailSeance(e) {
    return part([String(e.content || '').length >= 50, plein(e.emotion_before) && plein(e.emotion_after), liste(e.positive_points) || liste(e.errors_committed), plein(e.image_url)]);
  }
  /** Un trade, de 0 à 1. Accepte une ligne de la base ou un trade du tableau de bord. */
  function detailTrade(t) {
    var s = String(t.setup || '').trim(), stop = t.stop_loss !== undefined ? t.stop_loss : t.stopLoss;
    return part([s && s !== 'N/A' && s !== 'Non spécifié', stop != null && stop !== '', t.is_methode === true || t.is_hors_methode === true]);
  }
  /**
   * trades : ceux du périmètre affiché. suivi : { entrees, checklists }.
   * Rend null sans trade ou si le suivi n a pas pu être lu : on n invente pas un zéro.
   */
  function calculer(trades, suivi) {
    if (!suivi || !Array.isArray(suivi.entrees) || !Array.isArray(suivi.checklists) || !trades || !trades.length) return null;
    var jours = {}, seances = {}, faites = {}, detail = 0;
    trades.forEach(function (t) { var d = jour(t.trade_date || t.date); if (d) jours[d] = 1; detail += detailTrade(t); });
    suivi.entrees.forEach(function (e) { var d = jour(e.entry_date); if (jours[d]) seances[d] = Math.max(seances[d] || 0, detailSeance(e)); });
    suivi.checklists.forEach(function (c) { faites[jour(c.validation_date)] = 1; });
    var l = Object.keys(jours); if (!l.length) return null;
    var connus = l.filter(function (d) { return d >= CHECKLIST_DEPUIS; });
    var remplis = Object.keys(seances), avec = connus.filter(function (d) { return faites[d]; });
    var pts = 40 * remplis.length / l.length + 25 * remplis.reduce(function (s, d) { return s + seances[d]; }, 0) / l.length + 15 * detail / trades.length;
    var sur = 80;
    if (connus.length) { pts += 20 * avec.length / connus.length; sur = 100; }
    return { note: pts / sur * 100, jours: l.length, journal: remplis.length, joursChecklist: connus.length, checklist: avec.length };
  }
  /** Le score sur 100. Sans tenue lisible, les cinq autres branches gardent leurs proportions. */
  var POIDS = { winRate: 0.20, profitFactor: 0.25, avgRatio: 0.20, consistency: 0.15, drawdown: 0.10, journal: 0.10 };
  function score(branches) {
    var s = 0, p = 0;
    Object.keys(POIDS).forEach(function (k) { if (branches[k] == null) return; s += branches[k] * POIDS[k]; p += POIDS[k]; });
    return p ? s / p : 0;
  }
  g.T360Tenue = { calculer: calculer, score: score, POIDS: POIDS };
})(globalThis);
