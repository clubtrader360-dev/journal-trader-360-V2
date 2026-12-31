// Bourse 360 : cours rafraîchis (table bourse_cours, Yahoo Finance) posés par-dessus data.js
// quand ils sont plus récents que la dernière publication. Manu, 21/12/2026 12h47.
(function () {
  var D = window.BOURSE; if (!D) return;
  function parisMs(jour, heure) { // "2026-12-21", "7h47" -> instant
    var p = String(heure || "0h00").split("h"), u = Date.UTC(+jour.slice(0, 4), +jour.slice(5, 7) - 1, +jour.slice(8, 10), +p[0] || 0, +p[1] || 0);
    try { var s = new Date(u).toLocaleString("en-US", { timeZone: "Europe/Paris" }); return u - (new Date(s).getTime() - new Date(new Date(u).toLocaleString("en-US", { timeZone: "UTC" })).getTime()); } catch (e) { return u - 3600e3; }
  }
  var PUB = parisMs(D.majLe, D.majHeure);
  function parisJH(ms) {
    var f = {}; new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).forEach(function (x) { f[x.type] = x.value; });
    return { j: f.year + "-" + f.month + "-" + f.day, h: (+f.hour) + "h" + f.minute };
  }
  function trouve(isin) { var L = D.champions.concat(D.etf, D.defensif || []); for (var i = 0; i < L.length; i++) if (L[i].isin === isin) return L[i]; return null; }
  function ecartOk(ancien, neuf, lim) { return !(ancien > 0) || Math.abs(neuf / ancien - 1) <= lim; }
  // Date de clôture écrite dans une source de data.js (« ... du 18/12/2026 »), au format AAAA-MM-JJ
  function dateSrc(t) { var m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(String(t || "")); return m ? m[3] + "-" + m[2] + "-" + m[1] : null; }
  function pareil(a, b) { return a > 0 && b > 0 && Math.abs(a / b - 1) < 0.0002; }
  // v146 (Manu, GO du 23/12) : jamais un cours remplacé par un plus ancien, et la date de clôture suit chaque cours.
  window.B360Overlay = function (rows) {
    var n = 0, der = 0, vu = 0;
    (rows || []).forEach(function (r) {
      if (!(Number(r.cours) > 0)) return;
      var t = new Date(r.maj).getTime(), neuf = t > PUB;
      var c = Number(r.cours), v = r.varj == null ? null : Number(r.varj), k = r.cle, ok = false;
      var pose = function (o, champVal, champSrc, lim) {
        if (!o) return;
        var dData = champSrc ? dateSrc(o[champSrc]) : null, vieux = dData && r.cloture && r.cloture < dData;
        if (neuf && !vieux && !pareil(o[champVal], c) && ecartOk(o[champVal], c, lim)) {
          o[champVal] = c; if (v != null) o.varJ = v; else delete o.varJ; if (champSrc && champSrc in o) o[champSrc] = r.src; ok = true;
        }
        var d = pareil(o[champVal], c) ? r.cloture : dData;
        if (d && (o.clot !== d || o.ancien !== !!(r.attendu && d < r.attendu))) { o.clot = d; o.ancien = !!(r.attendu && d < r.attendu); vu++; }
      };
      if (k === "eurusd") { if (neuf && c > 0.8 && c < 1.6 && !pareil(D.eurusd, c)) { D.eurusd = c; D.eurusdSource = r.src; ok = true; } }
      else if (k.indexOf("marche:") === 0) { var e = trouve(k.slice(7)); if (e && e.marche) pose(e.marche, "val", "src", e.court === "Bitcoin" ? 0.25 : 0.12); }
      else { var x = trouve(k); if (x) pose(x, "cours", "coursSrc" in x ? "coursSrc" : null, x.court === "Bitcoin" ? 0.25 : 0.12); }
      if (ok) { n++; if (t > der) der = t; }
    });
    if (n) {
      var jh = parisJH(der); D.majLe = jh.j; D.majHeure = jh.h; PUB = der;
      D.coursTexte = "Cours rafraîchis le " + jh.j.split("-").reverse().join("/") + " à " + jh.h + " : dernière clôture connue de chaque valeur et sa variation sur la séance (Boursorama pour Paris, Amsterdam et Milan, Yahoo Finance pour le reste).";
    }
    return n + vu;
  };
  try { var C = JSON.parse(localStorage.getItem("b360-cours") || "null"); if (C) window.B360Overlay(C); } catch (e) {}
})();
