/* Présentation ordinateur de Bourse 360 (Emmanuel, 31/12/2026, 17h24) : menu en bandeau en haut, pages en largeur.
   Ce fichier ne calcule rien. Il range les blocs déjà écrits par app.js et profil.js, seulement à partir de 1024 px.
   Sous 1024 px, il remet tout dans l'ordre d'origine : le téléphone garde sa présentation. */
(function () {
  "use strict";
  var LARGE = window.matchMedia("(min-width:1024px)");
  // Pour chaque page : les blocs qui vont dans la colonne de gauche. Le reste va à droite.
  var PAGES = {
    portefeuille: { teteGauche: true, gauche: /pas encore de compte|mes comptes|versement du mois|j'attends|points d'entrée|avec quel argent|où acheter|éclair|cycle/i },
    champions: { seule: true },
    zones: { gauche: /la séance/i },
    projection: { gauche: /^dans |moyennes/i },
    methode: { egal: function () { return window.innerWidth >= 1500 ? 3 : 2; } },
    alertes: { egal: function () { return 2; } },
    profil: { egal: function () { return 2; } }
  };
  var vus = {};
  function el(c) { var d = document.createElement("div"); d.className = c; return d; }
  function range(v) { return v.querySelector(":scope > .bu"); }
  function defaire(v) {
    var g = range(v); if (!g) return;
    var blocs = [].slice.call(g.querySelectorAll(".bu-b")).sort(function (a, b) { return a.dataset.n - b.dataset.n; });
    var f = document.createDocumentFragment();
    blocs.forEach(function (b) { while (b.firstChild) f.appendChild(b.firstChild); });
    v.insertBefore(f, g); v.removeChild(g);
  }
  function faire(v, regle) {
    var enfants = [].slice.call(v.childNodes); if (!v.firstElementChild) return;
    var blocs = [], b = null;
    enfants.forEach(function (n) {
      var titre = n.nodeType === 1 && n.classList.contains("sec");
      // Un bloc qui contient déjà son titre (les comptes réels, dans Projection) reste entier
      var entier = n.nodeType === 1 && !titre && n.firstElementChild && n.firstElementChild.classList.contains("sec");
      if (!b || titre || entier) { b = el("bu-b"); b.dataset.n = blocs.length; b.titre = titre || entier ? ((titre ? n : n.firstElementChild).querySelector(".eyebrow") || n).textContent.trim() : ""; blocs.push(b); }
      b.appendChild(n);
    });
    var g = el("bu"), tete = blocs[0].titre ? null : blocs.shift();
    if (tete) { tete.classList.add("bu-tete"); }
    v.appendChild(g);
    if (regle.seule || blocs.length < 2) {
      g.classList.add("bu-1"); if (tete) g.appendChild(tete);
      blocs.forEach(function (x) { g.appendChild(x); });
      return;
    }
    var i, cols = [];
    if (regle.egal) {
      var n = Math.min(regle.egal(), blocs.length); g.classList.add("bu-egal"); g.style.setProperty("--n", n);
      if (tete) g.appendChild(tete);
      for (i = 0; i < n; i++) { cols.push(el("bu-c")); g.appendChild(cols[i]); }
      // Chaque bloc va dans la colonne la plus courte, dans l'ordre de lecture
      var visible = v.classList.contains("on"), h = cols.map(function () { return 0; });
      blocs.forEach(function (x, k) {
        var c = visible ? h.indexOf(Math.min.apply(null, h)) : k % n;
        cols[c].appendChild(x); h[c] += visible ? x.offsetHeight + 24 : 1;
      });
      v.dataset.bu = visible ? "ok" : "a-refaire";
      return;
    }
    var a = el("bu-c bu-g"), d = el("bu-c bu-d");
    if (tete && regle.teteGauche) a.appendChild(tete); else if (tete) g.appendChild(tete);
    blocs.forEach(function (x) { (regle.gauche.test(x.titre) ? a : d).appendChild(x); });
    g.appendChild(a); g.appendChild(d);
  }
  // Au clavier et à la souris on clique, on ne « touche » pas
  var MOTS = [["Tape pour ouvrir", "Clique pour ouvrir"], ["Touche pour voir", "Clique pour voir"], ["Touche la photo", "Clique sur la photo"]];
  function mots(v, large) {
    var w = document.createTreeWalker(v, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) MOTS.forEach(function (m) { var a = m[large ? 0 : 1], b = m[large ? 1 : 0]; if (n.nodeValue.indexOf(a) >= 0) n.nodeValue = n.nodeValue.replace(a, b); });
  }
  // La colonne la plus courte suit le défilement au lieu de laisser un vide
  var suivi = window.ResizeObserver ? new ResizeObserver(function (L) { L.forEach(function (x) { caler(x.target); }); }) : null;
  function caler(c) {
    var haut = document.querySelector("header.top").offsetHeight + 4;
    c.style.top = Math.min(haut, window.innerHeight - c.offsetHeight - 24) + "px";
  }
  function page(nom) {
    var v = document.getElementById("v-" + nom); if (!v) return;
    var o = vus[nom]; if (o) o.disconnect();
    defaire(v); mots(v, LARGE.matches);
    if (LARGE.matches) { faire(v, PAGES[nom]); if (suivi) [].forEach.call(v.querySelectorAll(".bu-c"), function (c) { suivi.observe(c); }); }
    if (!o) o = vus[nom] = new MutationObserver(function () { page(nom); });
    o.observe(v, { childList: true });
  }
  function toutes() { document.documentElement.classList.toggle("bureau", LARGE.matches); Object.keys(PAGES).forEach(page); }
  // Une page cachée n'a pas de hauteur : ses colonnes sont équilibrées quand elle s'ouvre
  document.addEventListener("click", function () {
    var v = document.querySelector(".view.on"); if (v && v.dataset.bu === "a-refaire") page(v.id.slice(2));
  });
  var t; window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(function () { if (!LARGE.matches) return; page("methode"); [].forEach.call(document.querySelectorAll(".view.on .bu-c"), caler); }, 150); });
  if (LARGE.addEventListener) LARGE.addEventListener("change", toutes); else LARGE.addListener(toutes);
  toutes();
})();
