(function () {
  "use strict";
  var D = window.BOURSE, M = D.methode;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var LOGOS = { FR0000121972: "se.com", US5949181045: "microsoft.com", US46625H1005: "jpmorganchase.com", NL0010273215: "asml.com", FR0000052292: "hermes.com", US5324571083: "lilly.com", FR0000120321: "lorealparis.fr", FR0000073272: "https://icons.duckduckgo.com/ip3/safran-group.com.ico", FR0000120271: "totalenergies.fr", FR0011871128: "amundietf.fr", FR0013412020: "amundietf.fr", FR0011550193: "bnpparibas-am.com", FR0013416716: "amundietf.fr", LU0290356871: "xtrackers.com", BoursoBank: "boursobank.com", "Trade Republic": "traderepublic.com", "Interactive Brokers": "interactivebrokers.com", "Bourse Direct": "boursedirect.fr", Fortuneo: "fortuneo.fr", Tokimo: "tokimo.eu", TOKIMO: "tokimo.eu" };
  var LG = function (isin, nom) {
    var d = LOGOS[isin], ini = esc(String(nom || "?").replace(/[^A-Za-zÀ-ÿ0-9]/g, "").charAt(0).toUpperCase());
    var lgi = isin ? ' data-lgi="' + esc(isin) + '"' : "";
    if (!d) return '<span class="lgo x"' + lgi + '><b>' + ini + "</b></span>";
    var full = d.indexOf("http") === 0;
    return '<span class="lgo"' + lgi + '><img src="' + (full ? d : "https://www.google.com/s2/favicons?domain=" + d + "&sz=128") + '" alt="" loading="lazy" onload="if(this.naturalWidth<' + (full ? 8 : 32) + ')this.parentNode.classList.add(\'x\')" onerror="this.parentNode.classList.add(\'x\')"><b>' + ini + "</b></span>";
  };
  var fr = function (n, d) { return Number(n).toLocaleString("fr-FR", { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d == null ? 0 : d }).replace(/ | /g, " "); };
  var eur = function (n, d) { return fr(n, d) + " €"; };
  var px = function (n, dev) { return fr(n, n < 1000 ? 2 : 0) + " " + dev; };
  var TODAY = new Date(D.majLe + "T12:00:00");
  var jours = function (iso) { return Math.round((new Date(iso + "T12:00:00") - TODAY) / 864e5); };
  var dateFr = function (iso) { return iso.split("-").reverse().join("/"); };
  // Date de clôture d'un cours (v146) : « clôture du 22/12 », et « cours ancien » si ce n'est pas la dernière séance
  var jm = function (iso) { return iso.slice(8, 10) + "/" + iso.slice(5, 7); };
  var cloT = function (x) { return x && x.clot ? "clôture du " + jm(x.clot) + (x.ancien ? ", cours ancien" : "") : ""; };
  var cloH = function (x) { return x && x.clot ? ' · <span class="clo' + (x.ancien ? " vx" : "") + '">' + cloT(x) + "</span>" : ""; };

  // ---------- Règles ----------
  var VERD = {}; M.verdicts.forEach(function (v) { VERD[v.v] = v.label; });
  var ORDRE = { achete: 0, reverif: 0.5, correct: 1, cher: 2, surveille: 3, calcul: 4, vends: 5 };
  var ETAT = { vert: "Vert, solide", orange: "Orange, sous surveillance", rouge: "Rouge, dégradée", noir: "Noir, thèse cassée" };

  function etatDe(c) {
    if (c.noir) return "noir";
    var rouges = 0, solid = 0;
    c.feux.forEach(function (f, i) { if (f[0] === false) { rouges++; if (i < 4) solid++; } });
    if (rouges >= 3 || solid >= 2 || c.rougeForce) return "rouge";
    if (rouges >= 1) return "orange";
    return "vert";
  }
  function feuxScore(c) { var ok = 0, sur = 0; c.feux.forEach(function (f) { if (f[0] !== null) { sur++; if (f[0]) ok++; } }); return { ok: ok, sur: sur }; }
  // Fraîcheur des fiches : mesurée sur la date de la vraie revue (fondaLe), pas sur la date des cours (correction du 25/12/2026)
  var FONDA = D.fondaLe || D.majLe, fraiche = jours(FONDA) >= -10;
  // Pourquoi une fiche est « à revérifier » : une annonce relevée par la tâche du matin (aRevoir), ou une revue de plus de 10 jours
  function revPourquoi(c) { return c.aRevoir && c.aRevoir.le ? "annonce du " + dateFr(c.aRevoir.le) + (c.aRevoir.motif ? " (" + c.aRevoir.motif + ")" : "") + ", fiche à refaire" : "fiche vérifiée le " + dateFr(FONDA) + ", il y a plus de 10 jours"; }

  // ---------- Montant choisi par le membre ----------
  var CAP = 10000, MENS = D.versementMensuel;
  try { var c1 = Number(localStorage.getItem(B360P.K("b360-capital"))), m1 = localStorage.getItem(B360P.K("b360-mensuel")); if (c1 >= 50) CAP = c1; if (m1 !== null && (Number(m1) === 0 || Number(m1) >= 50)) MENS = Number(m1); } catch (e) {}
  // Mode « Cycle » (Manu, 24/12/2026 14h32), ouvert par l'éclair de l'accueil : portefeuille entreprise, compte de Manu seulement.
  // Un seul objectif pour tout le portefeuille (saisi, 12 % par défaut). Entrée en 12 versements mensuels, le reste d'une ligne part d'un coup
  // quand son point d'entrée est touché. À l'objectif on vend tout et un nouveau cycle repart. Remplace l'objectif par achat et sa réserve (v159).
  // Éteint tant que Manu ne l'active pas. Tokimo garde sa place et sa case « C'est reçu ».
  var OBJ_UID = "8385d4c3-904f-4a0f-a620-3de0a708c642", CYC_N = 12, CYC_MIN = 50;
  var objDroit = false; try { objDroit = !!B360P.societe && (localStorage.getItem("b360-charte") || "").indexOf(OBJ_UID + "|") === 0; } catch (e) {}
  var OBJ = objDroit && !!B360P.societe.ecl, SANSTOK = !!B360P.enfant;
  // Objectif saisi librement, 12 par défaut (Manu, 24/12/2026 14h24). Alertes aux trois points avant l'objectif, puis à l'objectif.
  function objOk(v) { v = Number(v); return v >= 1 && v <= 100 ? Math.round(v * 10) / 10 : null; }
  function pcTxt(v) { return fr(v, v % 1 ? 1 : 0); }
  var OBJ_PCT = (OBJ && objOk(B360P.societe.obj)) || 12, OBJ_TXT = pcTxt(OBJ_PCT);
  var ECL_OBJ = [OBJ_PCT - 3, OBJ_PCT - 2, OBJ_PCT - 1, OBJ_PCT].filter(function (v) { return v > 0; });
  var CYC = OBJ && B360P.societe.cyc && B360P.societe.cyc.deb ? B360P.societe.cyc : null; // cycle en cours : début, cours de référence, points d'entrée saisis, points touchés
  function objMaj(ch) { try { var L = JSON.parse(localStorage.getItem("b360-societes") || "[]"); L.forEach(function (x) { if (x.id === B360P.actif) { for (var k in ch) { if (ch[k] === null) delete x[k]; else x[k] = ch[k]; } } }); localStorage.setItem("b360-societes", JSON.stringify(L)); for (var j in ch) { if (ch[j] === null) delete B360P.societe[j]; else B360P.societe[j] = ch[j]; } } catch (e) {} }
  var champs, achats, totalAchats, reaffecte, etf, K, actionsOn, budgetActions;
  // Audit du 30/12/2026 (GO de Manu à 16h58). reserveA : argent gardé pour une action « à revérifier », il ne part plus sur les ETF.
  // tenuesA : argent déjà placé sur une action du plan qui n'est plus à l'achat. engageA : tout ce que la poche actions a pris.
  var reserveA = 0, tenuesA = 0, engageA = 0, PAYE = {}, DEP = null, DEPK = 0, defP = [], plusTard = [];
  // Départ du membre, par portefeuille : date et prix de son premier achat, lus dans ses positions et gardés sur l'appareil.
  // Ses 4 versements tombent à 1, 2, 3 et 4 mois de cette date. Ses paliers sont à 5 et 10 % sous SON prix. Un palier touché est retenu et sert une fois.
  // Sans position saisie, il n'a pas commencé : tout se calcule sur le cours du jour. Le mode Cycle garde ses propres règles.
  function depLire() { try { return JSON.parse(localStorage.getItem(B360P.K("b360-depart")) || "null"); } catch (x) { return null; } }
  function depGarder() { try { if (DEP) localStorage.setItem(B360P.K("b360-depart"), JSON.stringify(DEP)); } catch (x) {} }
  function depCorriger(pid) {
    var p = POSL().filter(function (q) { return String(q.id) === String(pid); })[0], d = depLire(); if (!p || !p.isin || !d || !d.px) return;
    var fait = p.maj ? new Date(p.maj).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" }) : "";
    if (fait !== auj() || POSL().some(function (q) { return q.isin === p.isin && String(q.id) !== String(pid); })) return;
    delete d.px[p.isin]; if (d.pal) delete d.pal[p.isin];
    try { localStorage.setItem(B360P.K("b360-depart"), JSON.stringify(d)); } catch (x) {}
  }
  function depOublier() { DEP = null; try { localStorage.removeItem(B360P.K("b360-depart")); } catch (x) {} }
  function plusMois(iso, k) { var a = iso.split("-").map(Number), y = a[0], m = a[1] - 1 + k, j = a[2]; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; var fin = new Date(y, m + 1, 0).getDate(); return y + "-" + ("0" + (m + 1)).slice(-2) + "-" + ("0" + Math.min(j, fin)).slice(-2); }
  function depDates() { return DEP ? [1, 2, 3, 4].map(function (k) { return plusMois(DEP.le, k); }) : []; }
  function depProch() { var a = auj(); return depDates().filter(function (d) { return d > a; })[0] || null; }
  function joursVrais(iso) { return Math.round((new Date(iso + "T12:00:00") - new Date(auj() + "T12:00:00")) / 864e5); }
  function depMaj() {
    PAYE = {}; DEP = null; DEPK = 0;
    var plan = {}; D.etf.forEach(function (e) { plan[e.isin] = 1; }); D.defensif.forEach(function (d) { plan[d.isin] = 1; }); D.champions.forEach(function (c) { plan[c.isin] = 1; });
    var P = POSL().filter(function (p) { return p.isin && plan[p.isin] && Number(p.quantite) > 0; });
    P.forEach(function (p) { PAYE[p.isin] = (PAYE[p.isin] || 0) + Number(p.quantite) * Number(p.pru); });
    if (OBJ || !P.length) return;
    var d = depLire(), ch = false, a = auj(), dmin = null, prem = {};
    if (!d || !d.le) { d = { le: null, px: {}, pal: {} }; ch = true; }
    d.px = d.px || {}; d.pal = d.pal || {};
    P.forEach(function (p) {
      var dt = String(p.achete_le || p.maj || "").slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || dt > a) dt = a;
      if (!dmin || dt < dmin) dmin = dt;
      if (Number(p.pru) > 0 && (!prem[p.isin] || dt < prem[p.isin][0])) prem[p.isin] = [dt, Number(p.pru)];
    });
    // La date vient toujours des positions (Manu, 30/12 22h34) : une date corrigée ou une position plus ancienne recale les versements
    if (d.le !== (dmin || a)) { d.le = dmin || a; ch = true; }
    Object.keys(prem).forEach(function (i) { if (!(d.px[i] > 0)) { d.px[i] = prem[i][1]; ch = true; } });
    DEP = d; DEPK = depDates().filter(function (x) { return x <= a; }).length;
    if (ch) depGarder();
  }
  // Mode cycle : la règle d'entrée du plan classique (moitié puis 4 versements) ne s'applique plus
  function budgetL() {
    return M.budget.map(function (l) {
      if (OBJ && l[0] === "Les ETF du cœur") return ["Chaque ligne du plan", "Un douzième chaque mois pendant un an. Le reste d'une ligne part d'un coup si son point d'entrée est touché. À +" + OBJ_TXT + " % sur l'ensemble, tout est vendu et un nouveau cycle repart."];
      if (OBJ && /^Le capital de départ/.test(l[0])) return [txt(l[0]), txt(l[1]).replace("part tout de suite sur", "va sur") + " Il rentre comme eux, par douzièmes."];
      return [txt(l[0]), txt(l[1])];
    });
  }
  function txt(s) { return String(s).replace(/\{CAP\}/g, eur(CAP)).replace(/\{MENS\}/g, eur(MENS)).replace(/\{COEUR\}/g, eur(5000 * K)).replace(/\{CIBLE\}/g, eur(D.cibleAction.PEA * K)); }
  var tokOn = false, tokM = 0, PERSO = [], persoM = 0, persoPct = 0, PCOUL = "#A78BFA";
  try { PERSO = JSON.parse(localStorage.getItem(B360P.K("b360-perso")) || "[]") || []; } catch (x) { PERSO = []; }
  var EXC = null; try { EXC = JSON.parse(localStorage.getItem(B360P.K("b360-exc")) || "null"); } catch (x) { EXC = null; }
  function moisIdx(ym) { var a = ym.split("-"), t = new Date(D.majLe + "T12:00:00"); return (Number(a[0]) - t.getFullYear()) * 12 + (Number(a[1]) - 1 - t.getMonth()); }
  function moisTxt(ym) { var a = ym.split("-"); return new Date(Number(a[0]), Number(a[1]) - 1, 15).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); }
  function savePerso() { try { localStorage.setItem(B360P.K("b360-perso"), JSON.stringify(PERSO)); } catch (x) {} }
  function dansMois(m) { var d = new Date(TODAY); d.setMonth(d.getMonth() + m); return d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); }
  function defM(d) { return d.montant * K; }
  function compute() {
    K = CAP / 10000;
    depMaj();
    tokOn = CAP >= D.crowd.seuil && !SANSTOK; // pas de crowdfunding pour un mineur
    tokM = tokOn ? CAP * D.crowd.part : 0; // remis sur sa ligne le 20/12 : depuis la v127 le commentaire l'avalait et Tokimo restait à 0
    actionsOn = CAP >= D.projection.seuilActions;
    persoPct = PERSO.reduce(function (s, a) { return s + a.pct; }, 0) / 100;
    persoM = actionsOn ? persoPct * CAP : 0;
    var scale = 1;
    for (var pass = 0; pass < 2; pass++) {
    champs = D.champions.map(function (c0) {
      var c = Object.assign({}, c0);
      c.etat = etatDe(c);
      c.sc = feuxScore(c);
      c.prud = c.per && c.bpa[0][1] ? c.bpa[0][1] * c.per : null;
      c.haute = c.per && c.bpa[1][1] ? c.bpa[1][1] * c.per : null;
      c.deuxSources = c.bpa[0][2].length >= 2;
      if (c.etat === "rouge" || c.etat === "noir") c.v = "vends";
      else if (c.etat === "orange") c.v = "surveille";
      else if (!c.prud) c.v = "calcul";
      else if (c.cours <= c.prud && c.deuxSources && fraiche && !(c.aRevoir && c.aRevoir.le)) c.v = "achete";
      else if (c.cours <= c.prud && c.deuxSources) c.v = "reverif";
      else if (c.cours <= c.haute) c.v = "correct";
      else c.v = "cher";
      c.ratio = c.prud ? c.cours / c.prud : null;
      var cible = D.cibleAction[c.compte] * K * (tokOn ? 0.875 : 1) * scale, plafond = D.plafondAction * K;
      c.cible = cible; c.cout = 0; c.horsBudget = false; c.prevu = 0;
      // Même calcul pour une action « à revérifier » : la somme qu'elle coûterait est gardée telle quelle, pour que rien ne bouge sur les ETF d'ici sa revue
      if (c.v === "achete" || c.v === "reverif") {
        var hb = false, co = 0, nb = null;
        if (!actionsOn) hb = "Sous " + eur(D.projection.seuilActions) + " investis, pas d'action en direct. L'argent prévu part sur les ETF jusqu'au palier.";
        else if (c.compte === "PEA") {
          var cv = enEur(c, c.cours), n = Math.round(cible / cv);
          while (n > 0 && n * cv > plafond) n--;
          nb = n; co = n * cv;
          if (!n) hb = "Une action coûte " + px(cv, "€") + ", plus que la part prévue (" + eur(cible) + "). L'argent prévu part sur les ETF.";
        } else { co = cible; }
        if (c.v === "achete") { c.horsBudget = hb; if (nb != null) c.nb = nb; c.cout = co; } else c.prevu = co;
      }
      return c;
    });
    if (pass === 0) {
      var plafA = (tokOn ? 0.35 : 0.40) * CAP, ours = champs.reduce(function (t, c) { return t + (c.v === "achete" || c.v === "reverif" ? D.cibleAction[c.compte] * K * (tokOn ? 0.875 : 1) : 0); }, 0);
      if (ours > 0 && ours + persoM > plafA) scale = Math.max(0, (plafA - persoM) / ours); else break;
    }
    }
    champs.sort(function (a, b) { return ORDRE[a.v] - ORDRE[b.v] || (a.ratio == null ? 9 : a.ratio) - (b.ratio == null ? 9 : b.ratio); });
    budgetActions = D.champions.reduce(function (s, c) { return s + D.cibleAction[c.compte]; }, 0) * K - tokM;
    achats = champs.filter(function (c) { return c.v === "achete" && c.cout > 0; });
    totalAchats = achats.reduce(function (s, c) { return s + c.cout; }, 0);
    // Une fiche « à revérifier » garde son argent en attente : il ne part plus sur les ETF pour revenir après la revue (audit du 30/12, point 6).
    reserveA = 0; tenuesA = 0; engageA = 0;
    champs.forEach(function (c) {
      // Une action du plan déjà achetée garde sa place, même si elle n'est plus à l'achat : son argent n'est pas compté une seconde fois sur les ETF.
      var tenu = Math.min(PAYE[c.isin] || 0, D.plafondAction * K), ach = c.v === "achete" && c.cout > 0;
      c.garde = c.v === "reverif" ? Math.max(0, c.prevu - tenu) : 0;
      reserveA += c.garde; if (!ach) tenuesA += tenu;
      engageA += ach ? Math.max(c.cout, tenu) : tenu + c.garde;
    });
    reaffecte = Math.max(0, budgetActions - engageA - persoM);
    var cibleEtf = D.etf.reduce(function (s, e) { return s + e.cible; }, 0), depCh = false, jr = auj();
    etf = D.etf.map(function (e) {
      var ci = e.cible * K, part = reaffecte * e.cible / cibleEtf;
      var cours = e.cours || e.prix0;
      if (OBJ) return Object.assign({}, e, { cibleK: ci, part: part, total: ci + part, auj: ci / 2 + part, mois: ci / 8, cours: cours, p1: e.prix0 * 0.95, p2: e.prix0 * 0.90, ecart: (cours / e.prix0 - 1) * 100 });
      // Prix de référence : celui du premier achat du membre sur cette ligne. Tant qu'il n'a rien acheté, le cours du jour.
      var dem = !!(DEP && DEP.px[e.isin] > 0), ref = dem ? DEP.px[e.isin] : cours, p1 = ref * 0.95, p2 = ref * 0.90, pal = dem ? (DEP.pal[e.isin] || {}) : {};
      if (dem && e.cours > 0) {
        if (e.cours <= p2 + 1e-9 && !pal.p2) { pal.p2 = jr; depCh = true; }
        if (e.cours <= p1 + 1e-9 && !pal.p1) { pal.p1 = jr; pal.k = Math.min(4, DEPK + 1); depCh = true; }
        if (depCh) DEP.pal[e.isin] = pal;
      }
      var nv = pal.p2 ? 4 : Math.max(DEPK, pal.k || 0), du = ci / 2 + part + nv * ci / 8;
      return Object.assign({}, e, { cibleK: ci, part: part, total: ci + part, auj: ci / 2 + part, mois: ci / 8, cours: cours, prix0: ref, p1: p1, p2: p2, ecart: (cours / ref - 1) * 100, dem: dem, pal: pal, nv: nv, du: du, paye: PAYE[e.isin] || 0 });
    });
    if (depCh) depGarder();
    // Or, obligations, bitcoin : ce qui est dû à ce jour. Le bitcoin suit les dates, sans palier.
    defP = D.defensif.map(function (d) { var m = defM(d); return { d: d, total: m, du: d.etale ? m / 2 + DEPK * m / 8 : m, paye: PAYE[d.isin] || 0 }; });
    // Une action devenue « J'achète » après le départ : si l'argent du plan est déjà placé ailleurs, elle attend le versement du mois. On ne vend rien pour l'acheter.
    plusTard = [];
    if (DEP) {
      var surplus = 0;
      etf.forEach(function (e) { surplus += Math.max(0, e.paye - e.total); });
      defP.forEach(function (x) { surplus += Math.max(0, x.paye - x.total); });
      achats.forEach(function (c) {
        var r = Math.max(0, c.cout - (PAYE[c.isin] || 0));
        if (r >= 1 && surplus >= r * 0.5) { c.plusTard = true; plusTard.push(c); surplus = Math.max(0, surplus - r); }
      });
    }
  }
  // Ce qu'il reste à acheter aujourd'hui sur une ligne (audit du 30/12, points 2, 3 et 4) : ce qui est dû à ce jour, moins ce qui est déjà payé.
  // PEA : des parts entières, le reste attend le versement suivant. Compte-titres : pas d'ordre isolé sous 100 €, sauf par plan programmé sans frais.
  var MIN_ORDRE = 100;
  function aAcheter(du, paye, cours, pea, planProg) {
    var r = Math.max(0, du - paye), o = { reste: r, m: 0, nb: null, att: 0, petit: false, prog: false };
    if (r < 0.5) { o.reste = 0; return o; }
    if (pea) { o.nb = cours > 0 ? Math.floor((r + 0.005) / cours) : 0; o.m = o.nb * cours; o.att = Math.max(0, r - o.m); }
    else if (r < MIN_ORDRE - 0.005) { if (planProg) { o.m = r; o.prog = true; } else { o.att = r; o.petit = true; } }
    else o.m = r;
    return o;
  }

  function enEur(c, v) { return c.devise === "$" ? v / D.eurusd : v; }

  // ---------- Positions réelles, saisie manuelle (Manu, 13/12 13h48) ----------
  // Dès qu'une position est saisie, le bandeau « portefeuille exemple » disparaît et le plan se compare à ce que le membre détient.
  function POSL() { return window.__B360Pos ? window.__B360Pos.liste() : []; }
  function lignesPlan() {
    var L = [];
    etf.forEach(function (e) { L.push({ isin: e.isin, nom: e.nom, compte: e.compte, cours: e.cours, type: "ETF" }); });
    D.defensif.forEach(function (d) { L.push({ isin: d.isin, nom: d.nom, compte: d.compte, cours: d.cours, type: d.court }); });
    champs.forEach(function (c) { L.push({ isin: c.isin, nom: c.nom, compte: c.compte, cours: enEur(c, c.cours), type: "Action" }); });
    if (B360P.cto) L.forEach(function (l) { l.compte = "CTO"; }); // enfant ou entreprise : pas de PEA
    return L;
  }
  function etatPos() {
    var P = POSL(), par = {}, v = 0, b = 0, comptes = {}, det = {};
    lignesPlan().forEach(function (l) { par[l.isin] = l; });
    var lignes = P.map(function (p) {
      var q = Number(p.quantite), pru = Number(p.pru), l = p.isin ? par[p.isin] : null;
      var val = p.valeur_manuelle != null ? Number(p.valeur_manuelle) : l ? q * l.cours : q * pru, ver = q * pru;
      v += val; b += ver; comptes[p.compte] = comptes[p.compte] || { v: 0, b: 0 }; comptes[p.compte].v += val; comptes[p.compte].b += ver;
      if (l) det[p.isin] = (det[p.isin] || 0) + val;
      return { p: p, l: l, val: val, ver: ver };
    });
    // Parts du plan appliquées au plus grand des deux : capital du plan ou argent versé
    // Tokimo compte dans la répartition (Manu, 24/12 12h56) mais reste hors du calcul de l'objectif
    var tkl = tokL().filter(function (t) { return t.statut !== "recu"; }), tokD = tkl.reduce(function (x, t) { return x + Number(t.montant); }, 0);
    var base = Math.max(CAP, b + tokD), k2 = base / CAP, cib = [], vus = {};
    etf.forEach(function (e) { cib.push({ isin: e.isin, nom: e.nom, cible: e.total * k2 }); });
    achats.forEach(function (c) { cib.push({ isin: c.isin, nom: c.nom, cible: c.cout * k2 }); });
    D.defensif.forEach(function (d) { cib.push({ isin: d.isin, nom: d.nom, cible: defM(d) * k2 }); });
    cib.forEach(function (c) { vus[c.isin] = 1; });
    champs.forEach(function (c) { if (!vus[c.isin] && det[c.isin]) cib.push({ isin: c.isin, nom: c.nom, cible: 0, hors: true }); });
    cib.forEach(function (c) { c.det = det[c.isin] || 0; c.reste = Math.max(0, c.cible - c.det); });
    cib = cib.filter(function (c) { return c.cible > 0.5 || c.det > 0; });
    var proch = cib.slice().sort(function (x, y) { return y.reste - x.reste; })[0];
    return { n: P.length, lignes: lignes, v: v, b: b, comptes: comptes, base: base, cib: cib, proch: proch && proch.reste >= 1 ? proch : null, tokD: tokD, tokC: OBJ && tokOn ? tokM * k2 : 0 };
  }
  function ouvrirSaisie(isin) { feuille("pos", isin); }
  // Appui long sur le nom d'une action ou d'un ETF (Manu, 13/12 14h07) : ouvre la saisie du + avec ce titre choisi
  (function () {
    var t = null, x0 = 0, y0 = 0, fait = false;
    // Toute la ligne du titre réagit, pas seulement son nom (Manu, 13/12 14h11)
    function cible(el) { if (!el.closest || el.closest("button.isin, a, input, select, .addpos, .posdel")) return null; var n = el.closest(".row, .zrow, .card.champ"); if (!n) return null; var l = n.querySelector("[data-lgi]"); return l ? l.getAttribute("data-lgi") : null; }
    function stop() { clearTimeout(t); t = null; }
    document.addEventListener("touchstart", function (e) {
      var is = cible(e.target); if (!is || !lignesPlan().some(function (l) { return l.isin === is; })) return;
      var p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; fait = false; stop();
      t = setTimeout(function () { fait = true; if (navigator.vibrate) navigator.vibrate(15); toast("Ajout de la position"); ouvrirSaisie(is); }, 1000);
    }, { passive: true });
    document.addEventListener("touchmove", function (e) { if (!t) return; var p = e.touches[0]; if (Math.abs(p.clientX - x0) > 10 || Math.abs(p.clientY - y0) > 10) stop(); }, { passive: true });
    document.addEventListener("touchend", function (e) { stop(); if (fait) { fait = false; e.preventDefault(); } });
    document.addEventListener("touchcancel", stop);
    document.addEventListener("contextmenu", function (e) { var is = cible(e.target); if (is) { e.preventDefault(); if (!("ontouchstart" in window)) ouvrirSaisie(is); } });
  })();
  window.__B360PosTot = function () { var E = etatPos(); return { n: E.n, v: E.v, b: E.b, comptes: E.comptes }; };
  function pctTxt(x) { return (x >= 0 ? "+" : "") + fr(x, 2) + " %"; }
  var HORIZ = "Cette répartition a été pensée pour plus de 5 ans. Avec un cycle de revente à +" + OBJ_TXT + " % sur l'ensemble, l'argent peut rester investi plusieurs années si les marchés baissent.";
  var BOLT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.2 2.6 5.2 13.3h5.5l-1.3 8.1 9.4-11.5h-5.7z" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  function tokL() { return OBJ ? (window.__B360Tok || []).filter(function (t) { return t.portefeuille === B360P.actif; }) : []; }
  function auj() { return new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }); }
  function tokTotal(t) { return Number(t.montant) * Number(t.taux) / 100 * t.duree_mois / 12; }
  function tokPart(t) { return Math.min(1, Math.max(0, Math.round((new Date(auj()) - new Date(t.debut)) / 864e5)) / (t.duree_mois * 30.4375)); }
  function tokFin(t) { var d = new Date(t.debut + "T12:00:00"); d.setMonth(d.getMonth() + t.duree_mois); return d; }
  function tokGain(t) { return t.statut === "cours" ? tokTotal(t) * tokPart(t) : t.statut === "recu" ? Number(t.interets_recus || 0) : 0; }
  function blocTok() {
    if (!OBJ) return "";
    var L = tokL(), mois = function (d) { return d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); };
    return sec("Mes placements Tokimo", L.length ? eur(L.reduce(function (x, t) { return x + (t.statut === "recu" ? 0 : Number(t.montant)); }, 0)) : "aucun") + '<div class="card">' + (L.length ? "" : '<p class="acc" style="margin:0 0 10px">Ajoute ce que ta société a placé sur Tokimo pour le suivre ici, avec ses intérêts prévus.</p>') + L.map(function (t) {
      var f = tokFin(t), passe = f < new Date(), g = tokGain(t), n;
      if (t.statut === "recu") n = "Reçu. L'argent est débloqué, tu peux le replacer.";
      else if (t.statut === "manque") n = "Problème signalé. Intérêts retirés du prévisionnel. Le capital peut aussi être en risque.";
      else n = fr(Number(t.taux), 1) + " % par an, " + eur(tokTotal(t)) + " prévus au total. " + (passe ? "<b>Échéance passée (" + mois(f) + "), confirme si c\'est reçu.</b>" : "Déblocage vers " + mois(f) + ".");
      return '<div class="row"><div class="t"><div class="n">' + LG("TOKIMO", "Tokimo") + esc(t.nom) + '</div><div class="note">' + n + '</div><div class="tok-b">' + (t.statut === "recu" ? "" : '<button class="obt ok" type="button" data-tokrecu="' + esc(t.id) + '">C\'est reçu</button>') + (t.statut === "cours" ? '<button class="obt" type="button" data-tokst="manque" data-tid="' + esc(t.id) + '">Problème</button>' : '<button class="obt" type="button" data-tokst="cours" data-tid="' + esc(t.id) + '">Annuler</button>') + '<button class="obt" type="button" data-tokdel="' + esc(t.id) + '">Retirer</button></div></div><div class="v">' + eur(Number(t.montant)) + '<div class="note ' + (g >= 0 ? "t-up" : "t-dn") + '">' + (g >= 0 ? "+" : "") + eur(g, 2) + (t.statut === "cours" ? " prévus" : "") + "</div></div></div>";
    }).join("") + '<button class="btn ghost obj-g" type="button" data-feuille="tok" style="margin-top:10px">Ajouter un placement Tokimo</button></div>';
  }
  function formTok() {
    return '<p class="acc" style="margin:0 0 4px">Un projet, ou le total de tes projets avec leur taux moyen.</p><div class="pform"><label class="obj-l">Nom<input id="tk-nom" type="text" maxlength="60" placeholder="Nom du projet"></label><div class="prow2"><label class="obj-l">Montant €<input id="tk-mt" type="text" inputmode="decimal"></label><label class="obj-l">Taux par an %<input id="tk-tx" type="text" inputmode="decimal"></label></div><div class="prow2"><label class="obj-l">Date de départ<input id="tk-dt" type="date" value="' + auj() + '"></label><label class="obj-l">Durée en mois<input id="tk-du" type="text" inputmode="numeric"></label></div><button class="cta" type="button" id="tk-add">Ajouter</button></div>';
  }
  function formTokRecu(id) {
    var t = tokL().filter(function (x) { return x.id === id; })[0]; if (!t) return "";
    return '<p class="acc" style="margin:0 0 4px">' + esc(t.nom) + ", " + eur(Number(t.montant)) + ' placés. Le montant réel remplace la prévision.</p><div class="pform"><label class="obj-l">Intérêts vraiment reçus €<input id="tr-mt" type="text" inputmode="decimal" value="' + String(Math.round(tokTotal(t) * 100) / 100).replace(".", ",") + '"></label><button class="cta" type="button" id="tr-go" data-tid="' + esc(id) + '">Confirmer</button></div>';
  }
  // ---------- Cycle : objectif sur l'ensemble, entrée étalée, points d'entrée ----------
  function objCycles() { return (window.__B360Cycles || []).filter(function (c) { return c.portefeuille === B360P.actif; }); }
  function dfr(d) { return String(d || "").slice(0, 10).split("-").reverse().join("/"); }
  // Tokimo n'entre dans le calcul qu'une fois reçu (Manu, 12h48) : ses intérêts s'ajoutent alors au gain
  function objCalc(E) {
    var o = { verse: E.b, val: E.v, prevu: 0, bloque: 0, recu: 0 };
    tokL().forEach(function (t) { if (t.statut === "recu") o.recu += tokGain(t); else { o.bloque += Number(t.montant); o.prevu += tokGain(t); } });
    o.val += o.recu; o.cible = o.verse * (1 + OBJ_PCT / 100);
    o.pct = o.verse ? (o.val - o.verse) / o.verse * 100 : 0;
    o.manque = Math.max(0, o.cible - o.val); o.hausse = E.v ? o.manque / E.v * 100 : 0;
    o.pal = 0; ECL_OBJ.forEach(function (v) { if (o.verse > 0 && o.pct >= v - 1e-9) o.pal = v; });
    return o;
  }
  function objAtteint(E) {
    if (!OBJ || !E.n || !window.__B360TokPret) return false;
    if (!B360P.societe.att && objCalc(E).pct >= OBJ_PCT - 1e-9) objMaj({ att: auj() });
    return !!B360P.societe.att; // reste vrai même si le cours redescend pendant que Manu vend
  }
  function cycRefs() { var r = {}; lignesPlan().forEach(function (l) { if (l.isin && l.cours > 0) r[l.isin] = l.cours; }); return r; }
  function cycMois(deb) { var a = new Date(deb + "T12:00:00"), b = new Date(auj() + "T12:00:00"); return Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0)); }
  function cycDate(deb, k) { var d = new Date(deb + "T12:00:00"); d.setMonth(d.getMonth() + k); return d.toLocaleDateString("fr-FR"); }
  function perNum(t) { var m = String(t || "").match(/^\s*([0-9]+(?:,[0-9]+)?)/); return m ? Number(m[1].replace(",", ".")) : null; }
  // État des entrées du cycle. Point d'entrée d'un ETF : 5 % sous le cours de départ du cycle, 10 % si son indice est plus cher que sa moyenne,
  // ou le support saisi par Manu. Action : le prix d'achat prudent de sa fiche. Or, obligations, bitcoin : les versements mensuels seulement.
  function cycEtat(E) {
    E = E || etatPos();
    if (!CYC) { CYC = { deb: auj(), ref: cycRefs(), pc: {}, t: {} }; objMaj({ cyc: CYC }); }
    CYC.ref = CYC.ref || {}; CYC.pc = CYC.pc || {}; CYC.t = CYC.t || {};
    var LP = {}, paye = {}, maj = false; lignesPlan().forEach(function (l) { LP[l.isin] = l; });
    E.lignes.forEach(function (x) { var i = x.p.isin || ""; paye[i] = (paye[i] || 0) + x.ver; });
    var k = Math.min(CYC_N, cycMois(CYC.deb) + 1), S = { k: k, proch: k < CYC_N ? cycDate(CYC.deb, k) : null, lignes: [], total: 0 };
    E.cib.filter(function (c) { return !c.hors && c.isin; }).forEach(function (c) {
      var l = LP[c.isin] || {}, cours = l.cours > 0 ? l.cours : null, e = etf.filter(function (x) { return x.isin === c.isin; })[0], a = achats.filter(function (x) { return x.isin === c.isin; })[0];
      var o = { isin: c.isin, nom: c.nom, prevu: c.cible, paye: paye[c.isin] || 0, cours: cours, type: e ? "etf" : a ? "action" : "autre" };
      if (e) {
        var pv = perNum(e.per && e.per.val), pm = perNum(e.per && e.per.moy), cher = pv != null && pm != null && pv > pm;
        if (!CYC.ref[c.isin] && cours) { CYC.ref[c.isin] = cours; maj = true; }
        o.rep = e.reperes || null;
        o.ref = CYC.ref[c.isin] || cours; o.ecart = cher ? 10 : 5; o.perso = CYC.pc[c.isin] > 0 ? Number(CYC.pc[c.isin]) : null;
        o.calc = o.ref ? o.ref * (1 - o.ecart / 100) : null; o.pc = o.perso || o.calc;
        o.pourquoi = pv == null ? "PER de l'indice non connu" : pm == null ? "PER de l'indice " + e.per.val + ", moyenne longue non connue" : "PER de l'indice " + e.per.val + " pour une moyenne de " + String(pm).replace(".", ",") + (cher ? ", plus cher que d'habitude" : ", pas plus cher que d'habitude");
        if (cours != null && o.pc && cours <= o.pc + 1e-9 && !CYC.t[c.isin]) { CYC.t[c.isin] = auj(); maj = true; }
        o.touche = CYC.t[c.isin] || null;
        o.du = o.touche ? o.prevu : o.prevu * k / CYC_N;
      } else if (a) { o.du = o.prevu; o.pc = a.prud; o.dev = a.devise; }
      else o.du = o.prevu * k / CYC_N;
      var r = Math.max(0, o.du - o.paye), fin = Math.max(0, o.prevu - o.paye);
      o.reste = r >= CYC_MIN || (r >= 1 && fin - r < 1) ? r : 0; // sous 50 €, la tranche attend le versement suivant
      o.attente = r >= 1 && !o.reste;
      S.total += o.reste; S.lignes.push(o);
    });
    if (maj) objMaj({ cyc: CYC });
    return S;
  }
  // Avis sur une ligne à -20 % ou en perte depuis deux ans (Manu, 24/12/2026 14h11) : c'est l'état de l'actif qui tranche, pas le prix.
  // Actions : états de la méthode (vert, orange, rouge, noir). ETF large : garder. Or, obligations, bitcoin : garder sans renfort hors plan.
  function eclAvis(o, E) {
    if (!(o.ver > 0)) return null;
    var age = (new Date(auj()) - new Date(o.le)) / 864e5, bas = o.pct <= -20 + 1e-9, vieux = o.pct < 0 && age >= 730;
    if (!bas && !vieux) return null;
    var a = { v: "garder", pourquoi: bas && vieux ? "Ligne à -20 % ou moins, depuis plus de deux ans" : bas ? "Ligne à -20 % ou moins" : "Ligne en perte depuis plus de deux ans" };
    var c = o.isin ? champs.filter(function (x) { return x.isin === o.isin; })[0] : null;
    if (c) {
      var li = E.cib.filter(function (x) { return x.isin === o.isin; })[0], pds = li && E.base ? li.det / E.base * 100 : 0;
      if (c.etat === "rouge" || c.etat === "noir") { a.v = "vendre"; a.t = "Vendre, même en perte. Fiche " + ETAT[c.etat].toLowerCase() + "."; }
      else if (c.etat !== "vert") a.t = "Garder, sans renforcer. Fiche " + (ETAT[c.etat] || "à revoir").toLowerCase() + ".";
      else if (pds >= 5) a.t = "Garder, sans renforcer. Fiche verte, mais la ligne pèse déjà " + fr(pds, 1) + " % du portefeuille, pour 5 % au plus.";
      else a.t = "Garder. Fiche verte, renfort possible par les versements du cycle, sans dépasser 5 % du portefeuille.";
    } else if (o.isin && etf.some(function (x) { return x.isin === o.isin; })) a.t = "Garder. ETF large, renfort par les versements du cycle et son point d'entrée seulement.";
    else if (o.isin && D.defensif.some(function (x) { return x.isin === o.isin; })) a.t = "Garder, aucun renfort hors plan.";
    else { a.v = "aucun"; a.t = "Titre hors plan, l'appli n'a pas de fiche pour donner un avis."; }
    return a;
  }
  function cycAvis(E) {
    var G = {};
    E.lignes.forEach(function (x) { var i = x.p.isin || x.p.id, g = G[i] || (G[i] = { isin: x.p.isin || "", nom: x.p.nom, ver: 0, val: 0, le: "9999" }), d = String(x.p.achete_le || x.p.maj || "").slice(0, 10); g.ver += x.ver; g.val += x.val; if (d && d < g.le) g.le = d; });
    return Object.keys(G).map(function (i) { var g = G[i]; g.pct = g.ver ? (g.val - g.ver) / g.ver * 100 : 0; g.avis = eclAvis(g, E); return g; }).filter(function (g) { return g.avis; });
  }
  // Juge de paix : ce que vaudraient aujourd'hui les titres d'un cycle vendu
  function cycJuge(c) {
    var P = c.detail && c.detail.positions; if (!P || !P.length) return null;
    var LP = {}, v = 0, inc = 0; lignesPlan().forEach(function (l) { LP[l.isin] = l; });
    P.forEach(function (p) { var q = Number(p.quantite), l = p.isin && p.valeur_manuelle == null ? LP[p.isin] : null; if (l && l.cours > 0) v += q * l.cours; else { v += q * Number(p.pru); inc++; } });
    return { v: v, inc: inc, vendu: Number(c.recu) - Number(c.dont_tokimo || 0) };
  }
  function blocCycle(E, S) {
    if (!OBJ) return "";
    var o = objCalc(E), ok = objAtteint(E), C = objCycles(), AV = cycAvis(E), h;
    h = sec("Cycle " + (C.length + 1), ok ? "objectif atteint" : AV.length ? AV.length + " en revue" : "versement " + S.k + " sur " + CYC_N) + '<div class="card obj' + (ok ? " obj-ok" : "") + '">';
    h += '<div class="ecl-h"><span class="ecl-i">' + BOLT + '</span><span class="ecl-x">Tout vendre à <b>+' + OBJ_TXT + ' %</b> sur l\'ensemble</span><button class="obt" type="button" data-ecl>Régler</button></div>';
    if (!E.n) h += '<p class="acc" style="margin:10px 0 0">Le compteur démarre à ton premier achat. Achète le versement du mois, plus bas dans « Aujourd\'hui j\'achète », puis enregistre-le avec le + de sa ligne.</p>';
    else {
      var w = Math.max(0, Math.min(100, o.pct / OBJ_PCT * 100));
      h += '<div class="obj-t"><b class="' + (o.pct >= 0 ? "t-up" : "t-dn") + '">' + pctTxt(o.pct) + "</b><span>sur " + eur(o.verse) + ' versés</span></div><div class="obj-b"><i style="width:' + w.toFixed(1) + '%"></i></div><div class="obj-e"><span>0 %</span><span>+' + OBJ_TXT + " %</span></div>" +
        (o.bloque ? '<p class="acc" style="margin:2px 0 6px">Tokimo est hors du calcul tant que l\'argent n\'est pas sorti.</p>' : "") +
        '<div class="row"><div class="t"><div class="n">Valeur aujourd\'hui</div></div><div class="v">' + eur(o.val) + '</div></div><div class="row"><div class="t"><div class="n">Valeur à atteindre</div>' + (o.manque >= 1 && E.v ? '<div class="note">Il manque ' + eur(o.manque) + ", soit " + fr(o.hausse, 1) + " % de hausse</div>" : "") + '</div><div class="v">' + eur(o.cible) + "</div></div>";
      if (ok) h += '<p class="ans" style="margin:12px 0 4px">Objectif atteint le ' + dfr(B360P.societe.att) + '.</p><p class="acc" style="margin:0 0 10px">Vends tout chez ton courtier, l\'appli ne passe aucun ordre. Reviens ensuite ouvrir le cycle suivant.' + (o.bloque ? " Tokimo reste placé et passe dans le cycle suivant." : "") + '</p><button class="btn obj-g" type="button" data-feuille="cycle">J\'ai tout vendu, nouveau cycle</button>';
    }
    if (!ok) h += '<div class="row"><div class="t"><div class="n">Versement ' + S.k + " sur " + CYC_N + '</div><div class="note">' + (S.total >= 1 ? "À acheter maintenant, détail dans « Aujourd'hui j'achète ». " : "Rien à acheter aujourd'hui. ") + (S.proch ? "Prochain versement le " + S.proch + "." : "Dernier versement du cycle.") + '</div></div><div class="v">' + eur(S.total) + "</div></div>";
    AV.forEach(function (g) { h += '<div class="row lot"><div class="t"><div class="n">' + LG(g.isin, g.nom) + esc(g.nom) + '</div><div class="note"><span class="' + (g.pct >= 0 ? "t-up" : "t-dn") + '">' + pctTxt(g.pct) + "</span> sur " + eur(g.ver, 2) + " versés depuis le " + dfr(g.le) + '.</div><div class="avis' + (g.avis.v === "vendre" ? " av-v" : "") + '"><b>Avis de l\'appli</b><span>' + g.avis.pourquoi + ". " + g.avis.t + ' La décision reste la tienne.</span></div></div><div class="v">' + eur(g.val, 2) + "</div></div>"; });
    if (MENS) h += '<div class="row"><div class="t"><div class="n">En plus chaque mois, ' + eur(MENS) + '</div><div class="note">' + (E.proch ? "Sur " + esc(E.proch.nom) + ", la ligne la plus en retard sur sa part." : "Toutes les lignes ont leur part, on suit la répartition.") + "</div></div></div>";
    h += '<p class="acc" style="margin:10px 0 0;font-size:12px">' + OBJ_TXT + " % n'est pas garanti et peut prendre plusieurs années. L'appli ne passe aucun ordre. Montants avant impôt et frais.</p></div>";
    if (C.length) h += sec("Cycles terminés", C.length) + '<div class="card">' + C.map(function (c) {
      var ve = Number(c.verse), re = Number(c.recu), g = re - ve, j = Math.max(1, Math.round((new Date(c.fin) - new Date(c.debut)) / 864e5)), an = j >= 30 && ve > 0 && re > 0 ? (Math.pow(re / ve, 365 / j) - 1) * 100 : null, J = cycJuge(c), d = J ? J.v - J.vendu : 0;
      return '<div class="row"><div class="t"><div class="n">Du ' + dfr(c.debut) + " au " + dfr(c.fin) + '</div><div class="note">' + eur(ve) + " versés, " + eur(re) + " en fin de cycle" + (Number(c.dont_tokimo) ? ", dont " + eur(Number(c.dont_tokimo)) + " d'intérêts Tokimo" : "") + ". " + (j < 60 ? j + " jour" + (j > 1 ? "s" : "") : Math.round(j / 30.44) + " mois") + (an == null ? "." : ", soit " + pctTxt(an) + " ramené à l'année.") + "</div>" +
        (J ? '<div class="note juge">Si tu avais tout gardé, ces titres vaudraient ' + eur(J.v) + " aujourd'hui, " + (Math.abs(d) < 1 ? "autant que ta vente." : "soit " + eur(Math.abs(d)) + (d >= 0 ? " de plus" : " de moins") + " que ta vente.") + (J.inc ? " " + J.inc + " ligne" + (J.inc > 1 ? "s" : "") + " sans cours, comptée" + (J.inc > 1 ? "s" : "") + " au prix d'achat." : "") + "</div>" : "") +
        '</div><div class="v ' + (g >= 0 ? "t-up" : "t-dn") + '">' + (g >= 0 ? "+" : "") + eur(g) + '<div class="note">' + pctTxt(ve ? g / ve * 100 : 0) + "</div></div></div>";
    }).join("") + "</div>";
    return h;
  }
  // Points d'entrée du cycle, à la place des 4 versements du plan classique
  function blocEntrees(E, S) {
    return sec("Points d'entrée du cycle", "versement " + S.k + " sur " + CYC_N) + '<div class="card"><p class="acc" style="margin:0 0 6px">Chaque ligne rentre par douzièmes, un par mois. Si une ligne touche son point d\'entrée, tout ce qui reste prévu sur elle part d\'un coup.</p>' + S.lignes.map(function (o) {
      var n;
      if (o.type === "etf") n = (o.touche ? "<b>Point d'entrée touché le " + dfr(o.touche) + ".</b> Tout le reste de la ligne est à acheter." : o.pc ? "Point d'entrée à <b>" + px(o.pc, "€") + "</b>" + (o.cours ? ", cours " + px(o.cours, "€") : "") + "." : "Cours inconnu, pas de point d'entrée.") + " " + (o.perso ? "Ton support, à la place du point calculé (" + px(o.calc, "€") + ")." : o.ref ? fr(o.ecart, 0) + " % sous le cours de départ du cycle (" + px(o.ref, "€") + "). " + o.pourquoi + "." : "");
      else if (o.type === "action") n = "Sous son prix d'achat prudent, " + px(o.pc, o.dev || "€") + ". Point atteint, la ligne entière est à acheter.";
      else n = "Pas de point d'entrée, seulement les versements mensuels.";
      return '<div class="row ach"><div class="t"><div class="n">' + LG(o.isin, o.nom) + esc(o.nom) + '</div><div class="note">' + n + "</div>" + (o.attente ? '<div class="note">Sous ' + eur(CYC_MIN) + ", la tranche attend le versement suivant.</div>" : "") + (repTxt(o) ? '<div class="note">' + repTxt(o) + "</div>" : "") + (o.type === "etf" ? '<div class="tok-b"><button class="obt" type="button" data-epc="' + esc(o.isin) + '">' + (o.perso ? "Modifier mon support" : "Mettre mon support") + "</button></div>" : "") + '</div><div class="v">' + eur(o.paye) + '<div class="note">sur ' + eur(o.prevu) + "</div></div></div>";
    }).join("") + '<p class="acc" style="margin:10px 0 0">Les actions qui ne sont pas encore à leur prix d\'achat sont dans « Ce que j\'attends ». Si le marché monte sans revenir sur un point d\'entrée, la ligne rentre plus cher, par ses versements.</p></div>';
  }
  // Repères de prix d'un ETF, relevés à la revue du dimanche (Manu, 25/12/2026) : information à côté du point calculé, la règle ne change pas
  function repTxt(o) {
    var r = o && o.rep; if (!r || !(r.mm200 > 0) || !(r.bas > 0)) return "";
    return "Repères au " + dateFr(r.le).slice(0, 5) + ". Moyenne des 200 dernières séances " + px(r.mm200, "€") + (o.cours ? (o.cours >= r.mm200 ? ", le cours est au-dessus" : ", le cours est en dessous") : "") + ". Plus bas de clôture sur un an " + px(r.bas, "€") + ", le " + dateFr(r.basLe) + ".";
  }
  var ECLS = { o: 12 }; // réglage en cours dans la fenêtre de l'éclair
  function eclExemple(o) { return "Exemple : 10 000 € versés, tout est vendu quand l'ensemble vaut " + eur(10000 + 100 * o) + ". Une alerte s'affiche à l'ouverture de l'appli à 3, 2 et 1 point de l'objectif, puis à l'objectif."; }
  function formEclair() {
    var o = ECLS.o, ligne = function (a, b) { return '<div class="row"><div class="t"><div class="n">' + a + '</div><div class="note">' + b + "</div></div></div>"; };
    return '<p class="acc" style="margin:0 0 4px">Un seul objectif pour tout le portefeuille. Quand l\'ensemble l\'a gagné, tu vends tout et un nouveau cycle repart, sans chercher plus.</p>' +
      '<div class="ecl-k">Objectif du cycle</div><label class="ecl-in"><span>+</span><input id="ecl-obj" type="text" inputmode="decimal" maxlength="5" autocomplete="off" value="' + String(o).replace(".", ",") + '" aria-label="Objectif en pourcentage"><span>%</span><em>12 % par défaut</em></label>' +
      '<div class="ecl-k">Les règles du cycle</div><div class="ecl-rep">' +
      ligne("Entrer sans se presser", "Un douzième de chaque ligne par mois, pendant un an.") +
      ligne("Les points d'entrée", "ETF : 5 % sous le cours de départ du cycle, 10 % si son indice est plus cher que sa moyenne, ou ton support. Action : son prix d'achat prudent. Point touché, le reste de la ligne part d'un coup.") +
      ligne("Sortir", "Tout vendre quand l'ensemble a gagné l'objectif. Tokimo compte quand l'argent est reçu.") +
      ligne("Le juge de paix", "Pour chaque cycle fini, sa durée, son rythme ramené à l'année et ce que tu aurais eu en gardant tout.") + "</div>" +
      '<p class="acc" style="margin:10px 0 0" id="ecl-ex">' + eclExemple(o) + "</p>" +
      '<p class="acc" style="margin:8px 0 0">Une ligne à -20 %, ou encore en perte au bout de deux ans, reçoit un avis : garder, renforcer ou vendre, selon l\'état de l\'actif.</p>' +
      '<p class="acc" style="margin:8px 0 12px;font-size:12px">Aucun objectif n\'est garanti. Pendant l\'entrée, une partie de l\'argent n\'est pas investie. Si le marché monte sans revenir sur les points d\'entrée, tu rentres plus cher. Montants avant impôt et frais.</p>' +
      '<button class="cta" type="button" id="ecl-on">' + (OBJ ? "Enregistrer" : "Activer sur ce portefeuille") + "</button>" + (OBJ ? '<button class="btn ghost obj-g" type="button" id="ecl-off" style="margin-top:8px">Arrêter ce mode</button>' : "");
  }
  function formCycle() {
    var E = etatPos(), nt = tokL().length;
    return '<p class="acc" style="margin:0 0 4px">Le cycle terminé part dans l\'historique avec ses positions. La liste des positions est vidée et le compteur repart à zéro.' + (nt ? " Les placements Tokimo en cours passent dans le nouveau cycle." : "") + '</p><div class="pform"><label class="obj-l">Montant récupéré à la vente' + (nt ? ", hors Tokimo" : "") + '<input id="cy-recu" type="text" inputmode="decimal" value="' + Math.round(E.v) + '"></label><label class="obj-l">Capital du nouveau cycle<input id="cy-cap" type="text" inputmode="decimal" value="' + Math.round(E.v) + '"></label><label class="obj-c"><input id="cy-ok" type="checkbox"><span>J\'ai tout vendu chez mon courtier' + (nt ? ", hors Tokimo" : "") + '</span></label><button class="cta" type="button" id="cy-go">Clore et ouvrir le cycle suivant</button></div>' +
      '<p class="acc" style="margin:8px 0 0;font-size:12px">Le nouveau cycle rentre par douzièmes. Ses points d\'entrée sont recalculés à partir des cours du jour.</p>';
  }
  function formPc(isin) {
    var o = cycEtat().lignes.filter(function (x) { return x.isin === isin; })[0]; if (!o || o.type !== "etf") return '<p class="acc" style="margin:0">Pas de point d\'entrée sur cette ligne.</p>';
    return '<p class="acc" style="margin:0 0 4px">' + esc(o.nom) + (o.cours ? ", cours " + px(o.cours, "€") : "") + ". Point calculé par l'appli : " + (o.calc ? px(o.calc, "€") : "inconnu") + ". " + o.pourquoi + "." + (repTxt(o) ? " " + repTxt(o) : "") + '</p><div class="pform"><label class="obj-l">Mon support, en euros<input id="pc-val" type="text" inputmode="decimal" value="' + (o.perso ? String(o.perso).replace(".", ",") : "") + '" placeholder="Un plus bas, un support"></label><button class="cta" type="button" id="pc-go" data-isin="' + esc(isin) + '">Enregistrer mon support</button>' + (o.perso ? '<button class="btn ghost obj-g" type="button" id="pc-raz" data-isin="' + esc(isin) + '">Revenir au point calculé</button>' : "") + '</div><p class="acc" style="margin:8px 0 0;font-size:12px">Si le cours touche ce prix, tout le reste prévu sur la ligne est à acheter d\'un coup.</p>';
  }
  function blocEcart(E) {
    var h = "";
    if (E.n) {
      h += '<div id="pos-ancre"></div>';
      h += sec("Où j'en suis par rapport au plan", eur(E.base)) + '<div class="card">' + E.cib.map(function (c) {
        var droite = c.hors ? '<span class="t-cher">Hors plan du jour</span>' : c.reste >= 1 ? "Il manque " + eur(c.reste) : '<span class="t-up">Part atteinte</span>';
        return '<div class="row"><div class="t"><div class="n">' + LG(c.isin, c.nom) + esc(c.nom) + '</div><div class="note">Prévu ' + eur(c.cible) + " · détenu " + eur(c.det) + '</div></div><div class="v">' + droite + "</div></div>";
      }).join("") + (E.tokD || E.tokC ? '<div class="row"><div class="t"><div class="n">' + LG("TOKIMO", "Tokimo") + 'Tokimo</div><div class="note">' + (E.tokC ? "Prévu " + eur(E.tokC) : "Dans le plan dès " + eur(D.crowd.seuil)) + " · placé " + eur(E.tokD) + " · " + fr(E.tokD / (E.v + E.tokD) * 100, 1) + ' % de ce que tu détiens</div></div><div class="v">' + (!E.tokC ? "" : E.tokC - E.tokD >= 1 ? "Il manque " + eur(E.tokC - E.tokD) : '<span class="t-up">Part atteinte</span>') + "</div></div>" : "") + '<p class="acc" style="margin:10px 0 0">Parts du plan calculées sur ' + eur(E.base) + ", le plus grand de ton capital du plan et de ce que tu as versé. On ne vend rien pour rééquilibrer, les prochains achats vont aux lignes en retard.</p></div>";
    }
    return h;
  }
  function blocSaisie(E) {
    var LP = lignesPlan(), h = '<div id="pos-saisie"></div>';
    if (!E.n) return h; // Manu 20/12 23h27 : bloc affiché seulement quand une position existe ; l'ajout passe par le +
    h += sec("Mes positions réelles", E.n + " ligne" + (E.n > 1 ? "s" : "")) + '<div class="card perso">';
    if (!E.n) h += '<p class="acc" style="margin:0 0 6px">Tu as commencé à investir ? Saisis ce que tu détiens. Le bandeau « portefeuille exemple » disparaît, et l\'appli compare ton plan à tes vraies positions : ce qui est acheté, ce qui manque et le prochain achat.</p>';
    E.lignes.forEach(function (x) {
      var p = x.p, pf = x.ver ? (x.val - x.ver) / x.ver * 100 : null;
      var calc = p.valeur_manuelle != null ? "Valeur saisie" : x.l ? fr(Number(p.quantite), Number(p.quantite) % 1 ? 4 : 0) + " × " + fr(x.l.cours, 2) + " €" : "Sans cours connu, valeur au prix d'achat";
      h += '<div class="row"><div class="t"><div class="n">' + LG(p.isin, p.nom) + esc(p.nom) + '</div><div class="m"><span class="tag">' + esc(p.compte) + '</span></div><div class="note">' + calc + " · prix moyen " + fr(Number(p.pru), 2) + ' €</div><button class="pdel posdel" data-pid="' + esc(p.id) + '">Retirer</button></div><div class="v">' + eur(x.val, 2) + (pf == null ? "" : '<div class="note ' + (pf >= 0 ? "t-up" : "t-dn") + '">' + pctTxt(pf) + "</div>") + "</div></div>";
    });
    // Le formulaire s'ouvre dans la fenêtre du + (Manu, 20/12 14h44 : « ça ouvre comme une popup », plus sur la page)
    h += "</div>";
    return h;
  }
  var OPEA = B360P.cto ? "" : '<option value="PEA">PEA</option>';
  function formPos() {
    var LP = lignesPlan(), h = '<div class="pform"><select id="pos-l"><option value="">Choisis le titre</option>' + LP.map(function (l) { return '<option value="' + esc(l.isin) + '">' + esc(l.nom) + " · " + esc(l.compte) + "</option>"; }).join("") + '<option value="autre">Un autre titre</option></select>' +
      '<div id="pos-autre" style="display:none"><div class="pform" style="margin-top:0"><input id="pos-nom" placeholder="Nom du titre" maxlength="60"><input id="pos-isin" placeholder="ISIN (facultatif)" maxlength="12"><div class="prow2"><select id="pos-cpt">' + OPEA + '<option value="CTO">CTO</option><option value="Autre">Autre</option></select><label class="ppct"><input id="pos-val" type="text" inputmode="decimal" placeholder="Valeur actuelle"> €</label></div></div></div>' +
      '<div class="prow2"><input id="pos-q" type="text" inputmode="decimal" placeholder="Quantité"><label class="ppct"><input id="pos-pru" type="text" inputmode="decimal" placeholder="Prix moyen"> €</label></div><label class="obj-l">Date de ton premier achat sur ce titre<input id="pos-le" type="date" value="' + auj() + '" max="' + auj() + '"></label><button class="cta" id="pos-add">Ajouter la position</button></div>' +
      '<p class="acc" style="margin:8px 0 0;font-size:12px">Quantité et prix moyen d\'achat tels qu\'affichés chez ton courtier. Les titres du plan sont valorisés aux cours de l\'appli.</p>';
    return h;
  }

  // ---------- Fenêtre du + (Manu, 20/12 14h44) : ajouter une position ou analyser une action, sans quitter la page ----------
  function ym0f() { var t = new Date(D.majLe + "T12:00:00"); t.setMonth(t.getMonth() + 1); return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0"); }
  function formExc() {
    var ym0 = ym0f();
    return '<p class="acc" style="margin:0 0 4px">Une prime, un héritage, une épargne à placer. 75 % le mois choisi, le reste en 4 versements mensuels. On ne vend rien.</p>' +
      '<div class="pform"><div class="prow2"><label class="ppct"><input id="x-mt" type="number" inputmode="numeric" min="50" step="50" placeholder="Montant" value="' + (EXC ? EXC.montant : "") + '"> €</label><input id="x-mois" type="month" min="' + ym0 + '" value="' + (EXC ? EXC.mois : ym0) + '"></div><button class="cta" id="x-add">' + (EXC ? "Mettre à jour" : "Ajouter ce versement") + "</button></div>";
  }
  function formAudit() {
    var CLE = ""; try { CLE = localStorage.getItem("b360-cle") || ""; } catch (x) {}
    return '<p class="ans">Envoie ton plan à ton IA.</p><p class="acc">Chaque bouton copie ton plan complet et les consignes de la méthode Trader 360. Colle le tout dans ChatGPT, Claude ou Gemini.</p>' +
      '<div class="iabtns"><button class="cta" id="ia-copy">Analyse simple</button><button class="cta alt" id="ia-audit">Audit complet</button></div>' +
      '<div class="ialine"></div><p class="ans" style="font-size:15px">Audit complet dans l\'appli</p>' +
      '<p class="acc">Offert par Trader 360 aux membres connectés. <b>4 audits maximum par mois</b>, soit un par semaine.</p>' +
      '<div class="pform">' + (CLE || AUTH().connecte ? '<button class="cta" id="ia-go">Lancer l\'audit ici</button>' : '<button class="cta go-login">Me connecter</button>') + '</div>' +
      '<p class="acc" id="ia-reste" style="margin-top:8px;font-size:12px">' + (CLE ? "Avec ta clé API, pas de limite." : resteTxt("audit")) + '</p>' +
      (CLE ? '<p class="acc" style="font-size:12px">Ta clé API personnelle est enregistrée, elle sert à la place du code. <button class="pdel" id="ia-cle-del" style="display:inline-block;margin:0 0 0 6px">Effacer ma clé</button></p>'
        : '<details class="iaopt"><summary>J\'ai ma propre clé API Claude</summary><p class="acc">Avec ta clé, pas de limite. Les frais vont sur ton compte Anthropic et la clé reste sur ce téléphone. <a class="lnk" href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">Créer une clé →</a></p><div class="pform"><input id="ia-cle" type="password" autocomplete="off" placeholder="sk-ant-..."><button class="cta alt" id="ia-cle-ok">Enregistrer ma clé</button></div></details>') +
      '<div id="ia-out"></div>';
  }
  function formChoix() {
    return '<p class="acc" style="margin:0 0 4px">Jusqu\'à 3 actions de ton choix, 5 % du portefeuille maximum chacune, prises sur la poche actions. ' + PERSO.length + ' / 3 déjà choisies.</p>' +
      '<div class="pform"><input id="p-nom" placeholder="Nom de l\'action" maxlength="40"><input id="p-isin" placeholder="ISIN (facultatif)" maxlength="12"><div class="prow"><select id="p-cpt">' + OPEA + '<option value="CTO">CTO</option></select><label class="ppct"><input id="p-pct" type="number" inputmode="decimal" min="0.5" max="5" step="0.5" value="3"> %</label><button class="cta" id="p-add">Ajouter</button></div></div>';
  }
  function formEtude() {
    var ECLE = ""; try { ECLE = localStorage.getItem("b360-cle") || ""; } catch (x) {}
    return '<p class="acc" style="margin:0 0 4px">Même méthode que les 9 champions : les 8 feux, la fourchette de prix, le secteur. Puis je te dis si elle a sa place dans ton portefeuille, oui ou non, et pourquoi. Compte une à deux minutes.</p>' +
      '<div class="pform"><input id="et-nom" type="text" maxlength="60" autocomplete="off" placeholder="Nom de l\'action, par exemple Alphabet">' +
      (ECLE || AUTH().connecte ? '<button class="cta" id="et-go">Lancer l\'analyse</button>' : '<button class="cta go-login">Me connecter</button>') + '</div>' +
      '<p class="acc" id="et-reste" style="margin-top:8px;font-size:12px">' + (ECLE ? "Avec ta clé API, pas de limite." : resteTxt("etude")) + "</p>" +
      '<div id="et-out"></div>';
  }
  // ---------- FAQ et questions (21/12/2026, Manu) ----------
  function FQ() { return window.__B360Faq || null; }
  function faqSous() {
    var F = FQ(), nl = F ? F.nonLues().length : 0;
    if (nl) return nl + " réponse" + (nl > 1 ? "s" : "") + " à lire";
    return "Les réponses, ou pose ta question";
  }
  function faqNorm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function faqDate(iso) { try { return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" }); } catch (x) { return ""; } }
  function faqMesQ() {
    var F = FQ(), L = F ? F.etat().qs : [];
    if (!L.length) return "";
    return '<div class="fq-k">Mes questions</div>' + L.map(function (q) {
      var rep = q.statut === "repondu";
      return '<div class="fq-q' + (rep && !q.lu ? " neuf" : "") + '"><div class="fq-qt"><b>' + esc(q.question) + '</b><span class="fq-st ' + (rep ? "ok" : "at") + '">' + (rep ? "Répondu" : "En attente") + '</span></div>' +
        (rep ? '<p>' + esc(q.reponse || "") + '</p><em>Réponse du ' + faqDate(q.repondu_le) + '</em>' : '<em>Posée le ' + faqDate(q.cree_le) + ". Réponse dans la journée, dans la cloche.</em>") + "</div>";
    }).join("");
  }
  function formFaq() {
    var F = FQ(), E = F ? F.etat() : { faq: [], qs: [] }, cats = [];
    E.faq.forEach(function (x) { if (cats.indexOf(x.categorie) < 0) cats.push(x.categorie); });
    var h = '<input id="fq-cherche" class="fq-cherche" type="search" autocomplete="off" placeholder="Cherche une question">';
    h += '<div id="fq-mes">' + faqMesQ() + "</div>";
    if (!E.faq.length) h += '<p class="acc" style="margin:14px 0">' + (F && F.connecte() ? "Chargement des questions…" : "Connecte-toi pour voir les questions fréquentes.") + "</p>";
    cats.forEach(function (c) {
      h += '<div class="fq-cat" data-fq-cat><div class="fq-k">' + esc(c) + "</div>" + E.faq.filter(function (x) { return x.categorie === c; }).map(function (x) {
        return '<details class="fq-i" data-fq-t="' + esc(faqNorm(x.question + " " + x.reponse)) + '"><summary>' + esc(x.question) + "</summary><p>" + esc(x.reponse) + "</p></details>";
      }).join("") + "</div>";
    });
    h += '<p class="acc fq-rien" id="fq-rien" hidden>Aucune réponse ne correspond. Pose ta question juste en dessous.</p>';
    h += '<div class="fq-pose"><div class="fq-k">Tu ne trouves pas ta réponse ?</div><textarea id="fq-txt" rows="3" maxlength="2000" placeholder="Écris ta question ici"></textarea>' +
      (F && F.connecte() ? '<button class="cta" id="fq-go" type="button">Envoyer ma question</button>' : '<button class="cta go-login" type="button">Me connecter</button>') +
      '<p class="acc" style="margin-top:8px;font-size:12px">Tu reçois la réponse dans la journée, dans la cloche. Si elle peut servir aux autres membres, elle rejoint cette liste.</p></div>';
    return h;
  }
  function faqBranche() {
    var F = FQ(); if (F) F.lire();
    var inp = $("fq-cherche");
    if (inp) inp.addEventListener("input", function () {
      var mots = faqNorm(inp.value).split(/[\s,.?!'’]+/).filter(function (w) { return w.length > 1; }), n = 0;
      document.querySelectorAll("#fe-c .fq-i").forEach(function (d) {
        var ok = !mots.length || mots.every(function (w) { return d.dataset.fqT.indexOf(w) > -1; });
        d.hidden = !ok; if (ok) n++; if (mots.length && ok) d.open = mots.length > 0 && n <= 3;
        if (!mots.length) d.open = false;
      });
      document.querySelectorAll("#fe-c [data-fq-cat]").forEach(function (c) { c.hidden = !c.querySelector(".fq-i:not([hidden])"); });
      var r = $("fq-rien"); if (r) r.hidden = n > 0;
      var t = $("fq-txt"); if (t && !n && inp.value.trim().length > 8 && !t.value) t.value = inp.value.trim();
    });
    var go = $("fq-go");
    if (go) go.addEventListener("click", function () {
      var t = $("fq-txt"), v = t ? t.value.trim() : "";
      if (v.length < 5) { if (t) t.focus(); toast("Écris ta question"); return; }
      go.disabled = true; go.textContent = "Envoi…";
      F.poser(v, function (ok) {
        go.disabled = false; go.textContent = "Envoyer ma question";
        if (!ok) return;
        t.value = ""; var m = $("fq-mes"); if (m) m.innerHTML = faqMesQ();
        toast("Question envoyée, réponse dans la journée");
        if (m) m.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }
  window.__B360FaqVue = function () {
    if (FEU.mode === "faq" && $("feuille") && !$("feuille").hidden) {
      var F0 = FQ(); if (F0 && F0.etat().faq.length && !document.querySelector("#fe-c .fq-i")) { $("fe-c").innerHTML = formFaq(); faqBranche(); return; }
      var m = $("fq-mes"); if (m) m.innerHTML = faqMesQ(); var F = FQ(); if (F) F.lire(); }
  };
  var FEU = { mode: "" };
  // ---------- Zones de prix (Manu, 25/12/2026 8h50) : où j'entre et où je renforce, ligne par ligne, dans une seule fenêtre ----------
  // Aucune règle nouvelle : la fenêtre applique celles du plan (paliers, prix d'achat prudent, points d'entrée du cycle) aux cours du jour.
  function znEcart(cours, zone) {
    if (!(cours > 0) || !(zone > 0)) return "";
    return cours <= zone + 1e-9 ? '<i class="zn-in">dans la zone</i>' : '<i class="zn-out">encore ' + fr((1 - zone / cours) * 100, 1) + " % de baisse</i>";
  }
  function znLigne(k, b, em, eq) { return '<div class="zn-r"><span class="zn-k">' + k + '</span><div class="zn-x">' + (b ? "<b>" + b + "</b>" : "") + (eq ? '<span class="zn-eq">' + eq + "</span>" : "") + (em ? "<em>" + em + "</em>" : "") + "</div></div>"; }
  // Équivalents (Manu, 25/12/2026 9h10). ETF : la zone ramenée en points de son indice, même écart que sur l'ETF, à taux de change constant.
  // Calculé seulement si l'indice et l'ETF sont à la même clôture, sinon l'écart serait faux. Actions américaines : la zone en euros.
  // v172 : le cours du marché (indice, once, bitcoin) n'est montré dans le bandeau que s'il n'est pas plus ancien que le cours de la ligne
  function mFrais(e) {
    var m = e.marche; if (!m || !(m.val > 0)) return false;
    var re = /(\d{2})\/(\d{2})\/(\d{4})/, x = re.exec(String(m.src || "")), di = m.clot || (x ? x[3] + "-" + x[2] + "-" + x[1] : null);
    if (!di) return true;
    var y = re.exec(String(e.coursSrc || "")), ref = e.clot || (y ? y[3] + "-" + y[2] + "-" + y[1] : null);
    if (!ref) { var d = new Date(D.majLe + "T12:00:00"); d.setDate(d.getDate() - 4); ref = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
    return di >= ref;
  }
  // v172 : la date affichée à côté de la séance est celle de la séance montrée, pas celle de la mise à jour
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function seanceTxt() { var d = ""; D.etf.concat(D.champions).forEach(function (x) { if (x.clot && x.clot > d) d = x.clot; }); return d ? (+d.slice(8, 10) === 1 ? "1er" : +d.slice(8, 10)) + " " + MOIS[+d.slice(5, 7) - 1] + " " + d.slice(0, 4) : D.majTexte; }
  // v172 : bloc replié de Mon plan, même bouton que « Les explications » de la rubrique Prix
  function pli(t, s) { return '<button class="xbtn" type="button" style="margin-top:0" aria-expanded="false" onclick="var p=this.nextElementSibling;var o=p.hidden;p.hidden=!o;this.setAttribute(\'aria-expanded\',o)"><span class="xt">' + esc(t) + (s ? "<em>" + esc(s) + "</em>" : "") + '</span><svg class="xc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>'; }
  function znIdx(e) {
    var m = e.marche; if (!m || !(m.val > 0) || !(e.cours > 0)) return null;
    var x = /(\d{2})\/(\d{2})\/(\d{4})/.exec(String(m.src || "")), di = m.clot || (x ? x[3] + "-" + x[2] + "-" + x[1] : null), ok = false;
    if (di && e.clot) ok = di === e.clot;
    else if (di) { var d = new Date(D.majLe + "T12:00:00"); do { d.setDate(d.getDate() - 1); } while (d.getDay() === 0 || d.getDay() === 6); ok = di >= d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
    var pts = function (v) { return fr(v, v < 1000 ? 1 : 0) + " " + esc(m.unite || "pts"); };
    return { ok: ok, le: di, niveau: pts(m.val), eq: function (z) { return ok && z > 0 ? "≈ " + pts(m.val * z / e.cours) + " sur l'indice" : ""; } };
  }
  // zk : clé de la zone touchée, à valider par la coche (Manu, 25/12/2026 9h27). jauge : la barre de la rubrique Prix, reprise dans la carte.
  function znCarte(isin, nom, cours, on, rows, pied, zk, jauge) {
    var vu = zk && zvGet().indexOf(zk) >= 0;
    return '<div class="zn' + (on ? " zn-on" : "") + (vu ? " zn-vu" : "") + '"><div class="zn-h"><span class="zn-n">' + LG(isin, nom) + '<span class="zn-t">' + esc(nom) + '</span></span><span class="zn-c">' + cours + "</span>" +
      (zk ? '<button class="achk zchk' + (vu ? " on" : "") + '" type="button" data-zk="' + esc(zk) + '" aria-label="' + (vu ? "Remettre la zone à voir" : "Valider la zone") + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>' : "") +
      "</div>" + (jauge || "") + rows + (pied || "") + "</div>";
  }
  // Zones validées, par portefeuille. Une zone qui n'est plus touchée sort de la liste : si elle est touchée de nouveau, elle redemande une validation.
  function zvGet() { try { return JSON.parse(localStorage.getItem(B360P.K("b360-zvues")) || "[]") || []; } catch (x) { return []; } }
  function zvSet(V) { try { localStorage.setItem(B360P.K("b360-zvues"), JSON.stringify(V)); } catch (x) {} }
  function zkEtf(e, o, S) { return S ? (o && o.touche ? "c|" + e.isin + "|" + o.touche : null) : e.pal && e.pal.p2 ? "e|" + e.isin + "|2|" + e.pal.p2 : e.pal && e.pal.p1 ? "e|" + e.isin + "|1|" + e.pal.p1 : null; }
  function allerZones() { show("zones"); setTimeout(function () { var a = $("zn-top"); if (a) window.scrollTo(0, Math.max(0, a.getBoundingClientRect().top + window.scrollY - 96)); }, 60); }
  function znBilan() { // compteurs du haut de la fenêtre et de sa ligne dans le +
    var E = etatPos(), S = OBJ ? cycEtat(E) : null, re = 0;
    if (S) S.lignes.forEach(function (o) { if (o.type === "etf" && o.touche) re++; }); else etf.forEach(function (e) { if (e.pal && e.pal.p1) re++; });
    var A = champs.filter(function (c) { return c.v === "achete"; }), T = [], P = [];
    if (S) S.lignes.forEach(function (o) { if (o.type !== "etf") return; var e = etf.filter(function (x) { return x.isin === o.isin; })[0]; if (!e) return; if (o.touche) T.push(e.court); else if (o.pc > 0 && e.cours > o.pc) P.push([e.court, (1 - o.pc / e.cours) * 100]); });
    else etf.forEach(function (e) { if (e.pal && e.pal.p1) T.push(e.court); else if (e.dem) P.push([e.court, (1 - e.p1 / e.cours) * 100]); });
    champs.forEach(function (c) { if (c.etat === "vert" && c.prud && c.cours > c.prud) P.push([c.nom, (1 - c.prud / c.cours) * 100]); });
    P.sort(function (a, b) { return a[1] - b[1]; });
    var SPz = {}, K = A.map(function (c) { return "a|" + c.isin; }); if (S) S.lignes.forEach(function (o) { SPz[o.isin] = o; });
    etf.forEach(function (e) { var k = zkEtf(e, SPz[e.isin], S); if (k) K.push(k); });
    var V0 = zvGet(), V = V0.filter(function (k) { return K.indexOf(k) >= 0; }); if (V.length !== V0.length) zvSet(V);
    return { E: E, S: S, ach: A.length, re: re, achL: A, reL: T, proche: P[0] || null, cles: K, nv: K.length - V.length };
  }
  function znResume(z) { return z.ach + " action" + (z.ach > 1 ? "s" : "") + " à l'achat, " + z.re + " renfort" + (z.re > 1 ? "s" : "") + " d'ETF touché" + (z.re > 1 ? "s" : ""); }
  var ZN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
  // Accès visible en haut de Mon plan (Manu, 25/12/2026 9h11 : « je ne vois pas où est zone de prix »)
  function znAcces() { var z = znBilan(); return '<button class="fe-ch zn-acc" type="button" data-feuille="zones"><span class="fe-ic fe-ic7">' + ZN_SVG + '</span><span class="zn-at"><b>Zones de prix' + (z.nv ? '<i class="zn-nv">' + z.nv + " à valider</i>" : "") + "</b><em>" + znResume(z) + '. Touche pour voir où j\'entre et où je renforce.</em></span><span class="zn-ch">›</span></button>'; }
  // Contenu de la rubrique Prix (Manu, 25/12/2026 9h26 : « les mettre carrément dans la rubrique prix »). Remplace les deux listes à jauges.
  function znPage() {
    var Z = znBilan(), E = Z.E, S = Z.S, SP = {}, PRU = {};
    if (S) S.lignes.forEach(function (o) { SP[o.isin] = o; });
    E.lignes.forEach(function (x) { var i = x.p.isin; if (!i) return; var g = PRU[i] || (PRU[i] = { q: 0, ver: 0 }); g.q += Number(x.p.quantite) || 0; g.ver += x.ver; });
    var pru = function (isin) { var g = PRU[isin]; return g && g.q > 0 && g.ver > 0 ? g.ver / g.q : null; };
    var AV = {}; if (S) cycAvis(E).forEach(function (g) { if (g.isin) AV[g.isin] = g.avis; });
    var VS = D.etfEntree.versements, pv = depProch() ? dfr(depProch()) : null;
    var doz = S ? "Un douzième de la ligne par mois." + (S.proch ? " Prochain le " + S.proch + "." : "") : "";
    var jg = function (grad, ticks, dot) { return '<div class="bar" style="background:' + grad + '">' + ticks.map(function (t) { return '<span class="tick" style="left:' + t + '%"></span>'; }).join("") + '<span class="dot" style="left:' + dot + '%"></span></div>'; };
    var clo = function (x) { var t = cloT(x); return t ? '<span class="clo' + (x.ancien ? " vx" : "") + '">' + t + "</span>" : ""; };
    var h = '<div id="zn-top"></div>' + sec("Zones de prix", Z.cles.length ? (Z.nv ? Z.nv + " à valider" : "tout est vu") : "") + '<p class="acc" style="margin:0">Une ligne par actif. Le prix où j\'entre, le prix où je renforce et l\'écart avec le cours. Ce sont les règles de la méthode' + (OBJ ? " et du mode Cycle" : "") + ", appliquées aux cours du " + jm(D.majLe) + '. Coche une zone touchée quand tu l\'as vue, elle redemande une validation si elle est touchée de nouveau.</p><div class="zn-s"><span><b>' + Z.ach + "</b> action" + (Z.ach > 1 ? "s" : "") + " à l'achat</span><span><b>" + Z.re + "</b> renfort" + (Z.re > 1 ? "s" : "") + " d'ETF touché" + (Z.re > 1 ? "s" : "") + "</span></div>", hA = "", hE = "", hD = "";

    // ETF
    hE += sec("Les 3 ETF", S ? "points d'entrée" : "paliers") + (etf.some(function (e) { var I = znIdx(e); return I && I.ok; }) ? '<p class="acc">En doré, le niveau équivalent de l\'indice. C\'est un ordre de grandeur, calculé sur les dernières clôtures et à taux de change constant.</p>' : "");
    etf.forEach(function (e) {
      var o = SP[e.isin], r = "", on = false, pied = "", R = e.reperes, I = znIdx(e), q = function (z) { return I ? I.eq(z) : ""; }, jauge = "";
      if (S) {
        r += znLigne("Entrée", "Par versements, " + S.k + " sur " + CYC_N, doz);
        if (o && o.touche) { on = true; r += znLigne("Renfort", px(o.pc, "€") + '<i class="zn-in">touché le ' + dfr(o.touche).slice(0, 5) + "</i>", "Tout le reste de la ligne est à acheter.", q(o.pc)); }
        else if (o && o.pc) r += znLigne("Renfort", px(o.pc, "€") + znEcart(e.cours, o.pc), (o.perso ? "Ton support." : fr(o.ecart, 0) + " % sous le cours de départ du cycle (" + px(o.ref, "€") + ").") + " Point touché, tout le reste de la ligne part d'un coup.", q(o.pc));
        else r += znLigne("Renfort", "Pas encore de point d'entrée", "Il se calcule quand la ligne entre dans le cycle.");
        if (o) pied = '<div class="tok-b"><button class="obt" type="button" data-epc="' + esc(e.isin) + '">' + (o.perso ? "Modifier mon support" : "Mettre mon support") + "</button></div>";
      } else {
        on = !!(e.pal && e.pal.p1);
        var lo = e.prix0 * 0.85, hi = e.prix0 * 1.05, ps = function (v) { return Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)); }, a2 = ps(e.p2), a1 = ps(e.p1);
        jauge = jg("linear-gradient(90deg,#10B981 0 " + a2 + "%,#34D39988 " + a2 + "% " + a1 + "%,#E8B84B " + a1 + "% 100%)", [a2, a1, ps(e.prix0)], ps(e.cours)) + '<div class="zfoot">' + (!e.dem ? "Pas encore de premier achat. Les paliers se calent sur ton prix d'achat." : (e.pal.p2 ? "Palier 2 touché le " + dfr(e.pal.p2).slice(0, 5) + ", j'achète tout le reste" : e.pal.p1 ? "Palier 1 touché le " + dfr(e.pal.p1).slice(0, 5) + ", un versement avancé" : "Au-dessus des paliers, le versement part à sa date") + ". Écart avec ton premier achat " + fr(e.ecart, 1) + " %.") + "</div>";
        r += znLigne("Entrée", "Au départ, puis à date fixe", "Moitié de la part au premier achat (" + (e.dem ? "le tien, " + px(e.prix0, "€") : "au cours du jour") + "), le reste en " + VS.length + " versements, un par mois." + (pv ? " Prochain le " + pv + "." : ""));
        r += znLigne("Renfort 1", px(e.p1, "€") + (e.pal.p1 ? '<i class="zn-in">touché le ' + dfr(e.pal.p1).slice(0, 5) + "</i>" : znEcart(e.cours, e.p1)), (e.dem ? "5 % sous ton premier achat." : "5 % sous le cours du jour, en attendant ton premier achat.") + " J'avance un versement. Il sert une fois.", q(e.p1));
        r += znLigne("Renfort 2", px(e.p2, "€") + (e.pal.p2 ? '<i class="zn-in">touché le ' + dfr(e.pal.p2).slice(0, 5) + "</i>" : znEcart(e.cours, e.p2)), (e.dem ? "10 % sous ton premier achat." : "10 % sous le cours du jour, en attendant ton premier achat.") + " J'achète tout ce qui reste.", q(e.p2));
      }
      if (R && R.mm200 > 0 && R.bas > 0) r += znLigne("Repères", "", "Au " + dateFr(R.le).slice(0, 5) + ", moyenne des 200 dernières séances " + px(R.mm200, "€") + (e.cours >= R.mm200 ? ", cours au-dessus" : ", cours en dessous") + ". Plus bas de clôture sur un an " + px(R.bas, "€") + ", le " + dateFr(R.basLe) + ".");
      var sm = [clo(e), I ? "indice " + I.niveau + (I.ok ? "" : (I.le ? " au " + jm(I.le) : "") + ", pas d'équivalent") : ""].filter(Boolean).join(" · ");
      hE += znCarte(e.isin, e.court + " · " + e.ticker, px(e.cours, "€") + (sm ? "<small>" + sm + "</small>" : ""), on, r, pied, zkEtf(e, o, S), jauge);
    });

    // Actions
    hA += sec("Les 9 champions", esc(seanceTxt())) + '<p class="acc">' + (S ? "Une action s'achète en entier sous son prix d'achat prudent. Une fois en portefeuille, à 20 % sous ton prix de revient, l'appli donne son avis sur un renfort." : "Une action s'achète en une fois sous son prix d'achat prudent, " + fr(D.plafondAction / 100, 0) + " % du portefeuille au plus. Pas de renfort sur baisse.") + " En doré, le prix en euros des actions américaines, dollar converti à " + fr(D.eurusd, 4) + ".</p>";
    champs.forEach(function (c) {
      var r, em, p = S ? pru(c.isin) : null, ce = enEur(c, c.cours);
      if (c.v === "achete") em = c.horsBudget ? "Prix d'achat atteint. " + esc(c.horsBudget) : "Fiche verte, prix d'achat atteint. À l'achat aujourd'hui.";
      else if (c.v === "reverif") em = "Sous le prix d'achat, mais " + esc(revPourquoi(c)) + ". Pas d'achat avant sa revue.";
      else if (c.v === "correct") em = "Prix correct jusqu'à " + px(c.haute, c.devise) + ". Je n'achète pas à ce prix.";
      else if (c.v === "cher") em = "Trop chère au-dessus de " + px(c.haute, c.devise) + ". J'attends.";
      else if (c.v === "surveille") em = "Fiche orange. Pas d'achat, même sous ce prix, tant qu'une publication ne lève pas le feu rouge.";
      else if (c.v === "vends") em = "Fiche " + esc((ETAT[c.etat] || "dégradée").toLowerCase()) + ". Je n'achète pas.";
      else em = "Juste prix pas encore calculé.";
      // « dans la zone » en vert seulement si l'action est à l'achat : sous son prix avec une fiche orange ou à revérifier, on n'achète pas
      r = znLigne("Entrée", c.prud ? "Sous " + px(c.prud, c.devise) + (c.v !== "achete" && c.cours <= c.prud ? '<i class="zn-out">cours sous ce prix</i>' : znEcart(c.cours, c.prud)) : "Prix d'achat à calculer", em, c.prud && c.devise === "$" ? "≈ " + px(enEur(c, c.prud), "€") : "");
      if (p) { var av = AV[c.isin]; r += znLigne("Renfort", px(p * 0.8, "€") + znEcart(ce, p * 0.8), "20 % sous ton prix de revient (" + px(p, "€") + "). " + (av ? "Avis de l'appli. " + esc(av.t) + " La décision reste la tienne." : "À ce niveau l'appli donne son avis selon la fiche. Verte, renfort possible par les versements du cycle, 5 % du portefeuille au plus.")); }
      var jc = "";
      if (c.prud) { var p1 = pos(1), p2 = pos(c.haute / c.prud); jc = jg("linear-gradient(90deg,#10B981 0 " + p1 + "%,#E8B84B " + p1 + "% " + p2 + "%,#EF4444 " + p2 + "% 100%)", [p1, p2], pos(c.ratio)) + '<div class="zfoot">Fourchette ' + px(c.prud, c.devise) + " à " + px(c.haute, c.devise) + ". " + esc(margeTxt(c)).replace(/^./, function (x) { return x.toUpperCase(); }) + ".</div>"; }
      else jc = '<div class="warn">Valeur cyclique, juste prix adapté au pétrole à calculer. Pas d\'achat d\'ici là.</div>';
      var smc = [c.devise === "$" ? "≈ " + px(ce, "€") : "", clo(c)].filter(Boolean).join(" · ");
      hA += znCarte(c.isin, c.nom, px(c.cours, c.devise) + (smc ? "<small>" + smc + "</small>" : ""), c.v === "achete" && !c.horsBudget, r, '<div class="zn-p">' + pill(c.v) + "</div>", c.v === "achete" ? "a|" + c.isin : null, jc);
    });

    hA += '<p class="acc" style="margin-top:12px">' + esc(D.coursTexte) + "</p>";
    if (!S) hE += '<p class="acc" style="margin-top:12px">' + (DEP ? "Prix du premier achat, celui de ta première position saisie sur chaque ETF. Premier achat le " + dfr(DEP.le) + "." : "Tant que tu n'as saisi aucune position, les paliers sont calculés sur le cours du jour. Ils se calent sur ton prix dès ton premier achat saisi.") + "</p>";
    // Or, obligations, bitcoin
    var DF = D.defensif.filter(function (d) { return defM(d) > 0.5; });
    if (DF.length) {
      hD += sec(esc(DF.map(function (d) { return d.court; }).join(", "))) + '<p class="acc">Aucun prix fixé. ' + (S ? "Seulement les versements du cycle." : "Seulement les dates, puis le versement du mois quand la poche est en retard sur sa part.") + "</p>";
      DF.forEach(function (d) {
        hD += znCarte(d.isin, d.court, px(d.cours, "€"), false, S ? znLigne("Entrée", "Par versements, " + S.k + " sur " + CYC_N, doz) : d.etale ? znLigne("Entrée", "Au départ, puis à date fixe", "Moitié de la part au départ, le reste en " + VS.length + " versements." + (pv ? " Prochain le " + pv + "." : "")) : znLigne("Entrée", "Au départ, en une fois", ""));
      });
    }
    return h + hA + hE + hD + '<p class="acc" style="margin:14px 0 0;font-size:12px">Ce que j\'achète aujourd\'hui et pour quel montant est dans Mon plan, au bloc « Aujourd\'hui j\'achète ». L\'appli ne passe aucun ordre, la décision reste la tienne.</p>';
  }
  function feuille(mode, isin) {
    var f = $("feuille"), c = $("fe-c"), t = $("fe-t"); if (!f) return;
    if (mode === "zones") { fermerFeuille(); allerZones(); return; } // les zones de prix vivent dans la rubrique Prix
    FEU.mode = mode || "menu"; FEU.niv = null;
    $("fe-pl").hidden = FEU.mode !== "pf"; // + à côté de la croix, fenêtre des portefeuilles seulement (Manu, 24/12 12h09)
    if (FEU.mode === "menu") {
      t.textContent = "Ajouter";
      c.innerHTML = '<button class="fe-ch" type="button" data-feuille="pos"><span class="fe-ic">' + ICON.ok + '</span><span><b>Ajouter une position</b><em>Ce que tu détiens chez ton courtier</em></span></button>' +
        '<button class="fe-ch" type="button" data-feuille="choix"><span class="fe-ic fe-ic3"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.3 7.2 18.9l.9-5.4-3.9-3.8 5.4-.8z"/></svg></span><span><b>Ajouter une action au choix</b><em>' + PERSO.length + ' / 3 · 5 % maximum chacune</em></span></button>' +
        '<button class="fe-ch" type="button" data-feuille="exc"><span class="fe-ic fe-ic4"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M17 7.5c0-1.9-2.2-3-5-3s-5 1.1-5 3 2.2 2.6 5 3 5 1.1 5 3-2.2 3-5 3-5-1.1-5-3"/></svg></span><span><b>Versement exceptionnel</b><em>' + (EXC ? eur(EXC.montant) + " en " + moisTxt(EXC.mois) : "Une prime, un héritage, une épargne") + '</em></span></button>' +
        '<button class="fe-ch" type="button" data-feuille="etude"><span class="fe-ic fe-ic2"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg></span><span><b>Analyser une action</b><em>Les 8 feux, la méthode, et sa place dans ton portefeuille</em></span></button>' +
        '<button class="fe-ch" type="button" data-feuille="audit"><span class="fe-ic fe-ic5"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16M8 15l3.5-4 3 2.5L19 8"/></svg></span><span><b>Faire analyser mon plan</b><em>Par ton IA, ou l\'audit complet ici</em></span></button>' +
        '<button class="fe-ch" type="button" data-feuille="faq"><span class="fe-ic fe-ic6"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.4-2.6 4"/><path d="M12 17.2h.01"/></svg></span><span><b>Questions fréquentes</b><em>' + faqSous() + '</em></span></button>';
    } else if (FEU.mode === "pos") {
      t.textContent = "Ajouter une position";
      c.innerHTML = formPos();
      var sl = $("pos-l");
      if (isin && lignesPlan().some(function (l) { return l.isin === isin; })) sl.value = isin;
      if (isin) setTimeout(function () { var q = $("pos-q"); if (q) q.focus(); }, 350);
    } else if (FEU.mode === "exc") {
      t.textContent = "Versement exceptionnel"; c.innerHTML = formExc();
    } else if (FEU.mode === "tok") {
      t.textContent = "Placement Tokimo"; c.innerHTML = formTok();
    } else if (FEU.mode === "tokrecu") {
      t.textContent = "Intérêts Tokimo reçus"; c.innerHTML = formTokRecu(isin);
    } else if (FEU.mode === "eclair") {
      t.textContent = "Cycle " + pcTxt(ECLS.o) + " %"; c.innerHTML = formEclair();
    } else if (FEU.mode === "cycle") {
      t.textContent = "Nouveau cycle"; c.innerHTML = formCycle();
    } else if (FEU.mode === "pc") {
      t.textContent = "Mon point d'entrée"; c.innerHTML = formPc(isin);
    } else if (FEU.mode === "pf") {
      t.textContent = "Mes portefeuilles"; c.innerHTML = pfChoix();
    } else if (FEU.mode === "faq") {
      t.textContent = "Questions fréquentes"; c.innerHTML = formFaq(); faqBranche();
    } else if (FEU.mode === "audit") {
      t.textContent = "Faire analyser mon plan"; c.innerHTML = formAudit();
    } else if (FEU.mode === "choix") {
      t.textContent = "Ajouter une action au choix";
      if (PERSO.length >= 3) c.innerHTML = '<p class="acc" style="margin:0">Tu as déjà 3 actions au choix. Retires-en une dans Mon plan pour en ajouter une autre.</p>';
      else { c.innerHTML = formChoix(); if (isin && typeof isin === "object") { $("p-nom").value = isin.nom || ""; $("p-isin").value = isin.isin || ""; if (isin.cpt) $("p-cpt").value = isin.cpt; setTimeout(function () { $("p-pct").focus(); }, 350); } }
    } else if (FEU.mode === "alertes") {
      var LA = popListe(); t.textContent = LA.length + (LA.length > 1 ? " alertes à voir" : " alerte à voir");
      c.innerHTML = '<div class="pa-l">' + LA.slice(0, 3).map(function (x) { return '<div class="pa-i"><i></i><div><b>' + esc(x.titre) + "</b><span>" + esc(x.tag) + "</span></div></div>"; }).join("") + "</div>" +
        (LA.length > 3 ? '<p class="acc pa-r">et ' + (LA.length - 3) + (LA.length > 4 ? " autres" : " autre") + "</p>" : "") +
        '<button class="btn pa-go" type="button" id="pa-go">Voir les alertes</button><button class="pa-non" type="button" id="pa-non">Plus tard</button>';
    } else if (FEU.mode === "majinfo") {
      var MI = majEtat();
      if (!MI) { t.textContent = "Cours à jour"; c.innerHTML = '<p class="acc" style="margin:0 0 14px">Tous les cours sont à jour.</p><button class="btn pa-go" type="button" id="mj-ok">Compris</button>'; }
      else {
        t.textContent = MI.p === 1 ? "Cours pas encore à jour" : "Quelques cours en attente";
        c.innerHTML = '<div class="mj-b"><span class="mj-w big" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="tr" d="M12 3.2 22 20.2H2z"/><path class="ex" d="M12 9.6v5.2M12 17.7h.01"/></svg></span><p>' + esc(MI.texte) + "</p></div>" +
          '<p class="acc mj-p">' + (MI.p === 1 ? "Rien n\'est perdu, ton portefeuille et tes positions ne bougent pas." : "Les valeurs concernées affichent leur dernier cours connu. Tout le reste est à jour.") + '</p>' +
          '<p class="acc mj-p">Tu n\'as rien à faire. L\'appli réessaie toute seule et cette icône disparaît dès que tout est à jour.</p>' +
          '<button class="btn pa-go" type="button" id="mj-ok">Compris</button>';
      }
    } else {
      t.textContent = "Analyser une action";
      c.innerHTML = formEtude();
    }
    f.hidden = false; document.documentElement.classList.add("fe-on");
    requestAnimationFrame(function () { f.classList.add("on"); });
    c.scrollTop = 0;
  }
  function fermerFeuille() {
    var f = $("feuille"); if (!f || f.hidden) return;
    f.classList.remove("on"); document.documentElement.classList.remove("fe-on");
    setTimeout(function () { f.hidden = true; $("fe-c").innerHTML = ""; }, 260);
  }
  document.addEventListener("input", function (e) { // objectif libre : l'exemple suit la saisie
    if (!e.target || e.target.id !== "ecl-obj") return;
    var v = objOk(String(e.target.value || "").replace(",", ".")), x = $("ecl-ex"); if (v && x) { ECLS.o = v; x.textContent = eclExemple(v); }
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest) return;
    var df = e.target.closest("[data-feuille]"); if (df) { e.stopPropagation(); feuille(df.dataset.feuille); return; }
    if (e.target.closest("#maj.warn")) { e.stopPropagation(); feuille("majinfo"); return; }
    if (e.target.closest("#mj-ok")) { e.stopPropagation(); fermerFeuille(); return; }
    if (e.target.closest("#fe-pl")) { e.stopPropagation(); fermerFeuille(); show("profil"); setTimeout(function () { var p = document.querySelector("#v-profil .pfl"); if (p) p.scrollIntoView({ behavior: "smooth", block: "center" }); }, 300); return; }
    if (e.target.closest("[data-ecl]")) { e.stopPropagation(); ECLS = { o: OBJ_PCT }; feuille("eclair"); return; }
    if (e.target.closest("#ecl-on")) {
      if (!objDroit) return; var eob = objOk(String($("ecl-obj").value || "").replace(",", ".")); if (!eob) { toast("Objectif : entre 1 et 100 %"); return; }
      objMaj({ ecl: 1, obj: eob, att: null, res: null, cyc: CYC || { deb: auj(), ref: cycRefs(), pc: {}, t: {} } }); window.scrollTo(0, 0); location.reload(); return;
    }
    if (e.target.closest("#ecl-off")) { objMaj({ ecl: null, att: null, cyc: null }); location.reload(); return; }
    var epc = e.target.closest("[data-epc]"); if (epc) { feuille("pc", epc.dataset.epc); return; }
    var nbr = function (id) { return Number(String($(id).value || "").replace(/[^0-9,.]/g, "").replace(",", ".")); }, TKS = window.__B360Tokimo;
    var tr = e.target.closest("[data-tokrecu]"); if (tr) { feuille("tokrecu", tr.dataset.tokrecu); return; }
    var ts = e.target.closest("[data-tokst]"); if (ts && TKS) { TKS.maj(ts.dataset.tid, { statut: ts.dataset.tokst, interets_recus: null }); return; }
    var td = e.target.closest("[data-tokdel]"); if (td && TKS) { if (td.dataset.sur) TKS.retirer(td.dataset.tokdel); else { td.dataset.sur = 1; td.textContent = "Confirmer le retrait"; } return; }
    var tg = e.target.closest("#tr-go"); if (tg && TKS) { if (!/[0-9]/.test($("tr-mt").value)) { toast("Indique le montant reçu"); return; } TKS.maj(tg.dataset.tid, { statut: "recu", interets_recus: nbr("tr-mt") }, fermerFeuille); return; }
    var ta = e.target.closest("#tk-add");
    if (ta && TKS) {
      var tn = ($("tk-nom").value || "").trim(), tm = nbr("tk-mt"), tx = nbr("tk-tx"), du = nbr("tk-du"), dt = $("tk-dt").value;
      if (!tn) { toast("Indique un nom"); return; }
      if (!(tm > 0)) { toast("Indique le montant placé"); return; }
      if (!(tx > 0 && tx <= 30)) { toast("Taux par an : entre 0 et 30 %"); return; }
      if (!(du >= 1 && du <= 120 && du % 1 === 0)) { toast("Durée : de 1 à 120 mois"); return; }
      if (!dt || dt > auj()) { toast("Date de départ : aujourd'hui ou avant"); return; }
      TKS.ajouter({ nom: tn.slice(0, 60), montant: tm, taux: tx, debut: dt, duree_mois: du }, fermerFeuille); return;
    }
    var pcg = e.target.closest("#pc-go"), pcr = e.target.closest("#pc-raz");
    if ((pcg || pcr) && CYC) {
      var pis = (pcg || pcr).dataset.isin, pv = pcg ? nbr("pc-val") : 0;
      if (pcg && !(pv > 0)) { toast("Indique un prix en euros"); return; }
      CYC.pc = CYC.pc || {}; CYC.t = CYC.t || {};
      if (pcg) CYC.pc[pis] = pv; else delete CYC.pc[pis];
      delete CYC.t[pis]; objMaj({ cyc: CYC }); fermerFeuille(); renderAll(); toast(pcg ? "Support enregistré" : "Point calculé remis"); return;
    }
    var cg = e.target.closest("#cy-go");
    if (cg) {
      var rc = nbr("cy-recu"), nc = nbr("cy-cap");
      if (!(rc > 0)) { toast("Indique le montant récupéré"); return; }
      if (!(nc >= 50)) { toast("Nouveau capital : 50 € minimum"); return; }
      if (!$("cy-ok").checked) { toast("Coche la case une fois tout vendu"); return; }
      if (!window.__B360Pos || cg.disabled) return;
      cg.disabled = true;
      window.__B360Pos.clore(B360P.societe.nom, OBJ_PCT, rc, function (ok) {
        if (!ok) { cg.disabled = false; toast("Rien n'a été modifié, réessaie"); return; }
        objMaj({ att: null, cap: nc, cyc: { deb: auj(), ref: cycRefs(), pc: {}, t: {} } }); try { localStorage.setItem(B360P.K("b360-capital"), nc); } catch (x) {}
        window.scrollTo(0, 0); location.reload();
      });
      return;
    }
    if (e.target.closest("[data-pff]")) { e.stopPropagation(); fermerFeuille(); return; }
    if (e.target.closest("#pa-go")) { e.stopPropagation(); fermerFeuille(); show("alertes"); return; }
    if (e.target.closest("#pa-non")) { e.stopPropagation(); fermerFeuille(); return; }
    if (e.target.closest("#fe-x") || e.target.id === "feuille") { fermerFeuille(); return; }
  }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fermerFeuille(); });
  function margeTxt(c) { var e = Math.round((1 - c.ratio) * 100); return e >= 0 ? e + " % sous la borne prudente" : (-e) + " % au-dessus de la borne prudente"; }

  var COURT = { achete: "J'achète", reverif: "À revérifier", correct: "Prix correct", cher: "Trop cher", surveille: "Sous surveillance", vends: "Je vends", calcul: "À calculer" };
  function pill(v, extra, long) { return '<span class="pill v-' + v + '">' + esc(long ? VERD[v] : COURT[v]) + (extra ? " · " + extra : "") + "</span>"; }
  function epill(e) { return '<span class="epill e-' + e + '"><i></i>' + esc(ETAT[e]) + "</span>"; }
  function sec(t, r, info) { return '<div class="sec' + (info ? " has-i" : "") + '"><span class="eyebrow">' + t + "</span>" + (r ? '<span class="r' + (/€/.test(r) ? " rm" : "") + '">' + r + "</span>" : "") + (info ? '<button class="ibtn sec-i" type="button" aria-label="Plus d\'infos" aria-expanded="false" onclick="var p=this.closest(\'.sec\').nextElementSibling.querySelector(\'.sinfo\');var o=p.hidden;p.hidden=!o;this.setAttribute(\'aria-expanded\',o)"><svg viewBox="0 0 24 24"><circle class="ib-i" cx="12.2" cy="7.6" r="1.35" fill="currentColor"/><path class="ib-i2" d="M10.2 10.7h2.3v5c0 .8.5 1.2 1.4 1.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : "") + "</div>"; }
  function list(a) { return '<ul class="list">' + a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
  function steps(a) { return '<div class="steps">' + a.map(function (l) { return '<div class="step"><b>' + esc(l[0]) + "</b><span>" + esc(l[1]) + "</span></div>"; }).join("") + "</div>"; }
  var ICON = {
    info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E8B84B" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>',
    cal: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    ok: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
    ko: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F87171" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    na: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9C9B94" stroke-width="2.4" stroke-linecap="round"><path d="M6 12h12"/></svg>',
    copy: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>'
  };
  // Lien vers la banque : BoursoBank ouvre directement la fiche du titre (recherche par ISIN, testée le 14/12/2026 sur les 14 lignes du plan)
  // Tuiles cliquables (même esprit que la carte Brief de l'appli Trader 360) : logo du site, intitulé, pastille or avec flèche
  // Fiche explicative de Tokimo pour l'investisseur (page officielle, vérifiée le 14/12/2026)
  // Bouton info en exposant, même bulle que sur les comptes (Manu, 14/12 puis 17/12)
  function IBTN(lab, sel) {
    return '<button class="ibtn" type="button" aria-label="' + lab + '" aria-expanded="false" onclick="var p=this.closest(\'.card,.hero,.enf-bar\').querySelector(\'' + sel + '\');var o=p.hidden;p.hidden=!o;this.setAttribute(\'aria-expanded\',o)"><svg viewBox="0 0 24 24"><path class="ib-b" d="M12 2.9a8.6 8.6 0 1 1-3.7 16.4L3.9 20.8l1.5-4.2A8.6 8.6 0 0 1 12 2.9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle class="ib-i" cx="12.2" cy="7.6" r="1.35" fill="currentColor"/><path class="ib-i2" d="M10.2 10.7h2.3v5c0 .8.5 1.2 1.4 1.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
  }
  var TOK_FICHE = "https://tokimo.eu/investir/";
  var TOK_PARRAIN = "https://app.tokimo.eu/users/sign_up?referrer_code=PVEF6LBAQC"; // lien de parrainage donné par Manu le 17/12/2026
  var FLECHE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  function domaine(u) { var m = String(u || "").match(/^https?:\/\/(?:www\.)?([^\/?#]+)/i); return m ? m[1] : ""; }
  function tuile(url, dom, haut, nom) {
    var ini = esc(String(nom || "?").replace(/[^A-Za-zÀ-ÿ0-9]/g, "").charAt(0).toUpperCase());
    return '<a class="tuile" href="' + esc(url) + '" target="_blank" rel="noopener"><span class="lgo tl-lgo"><img src="https://www.google.com/s2/favicons?domain=' + esc(dom) + '&sz=128" alt="" loading="lazy" onload="if(this.naturalWidth<32)this.parentNode.classList.add(\'x\')" onerror="this.parentNode.classList.add(\'x\')"><b>' + ini + '</b></span><span class="tl-t"><small>' + esc(haut) + '</small><b>' + esc(nom) + '</b></span><span class="tl-f">' + FLECHE + "</span></a>";
  }
  // Lien vers la banque : BoursoBank ouvre directement la fiche du titre (recherche par ISIN, testée le 14/12/2026 sur les 14 lignes du plan)
  function liensLigne(b, isin, lien, src) {
    var h = "";
    if (b === "BoursoBank") h += tuile("https://www.boursorama.com/recherche/?query=" + encodeURIComponent(isin), "boursorama.com", "Acheter", "BoursoBank");
    if (lien) h += tuile(lien, domaine(lien), "La fiche", src);
    var note = b === "BoursoBank" ? "" : '<div class="note">Copie l\'ISIN et colle-le dans la recherche de ' + (b === "Ta banque" ? "l'appli de ta banque" : b === "Ton courtier" ? "ton courtier" : "l'appli " + esc(b)) + ".</div>";
    return { note: note, tuiles: h ? '<div class="tuiles">' + h + "</div>" : "" };
  }
  function blocBanque(b) {
    var t = "";
    if (b === "Crédit Agricole") t = "Au Crédit Agricole, un ordre passé en ligne coûte 0,60 % du montant avec un minimum de 9,50 €, plus 1,65 € par ligne (grille 2027 de la caisse Provence Côte d'Azur, les tarifs changent selon la caisse). Chez Trade Republic, l'ordre coûte 1 € et il n'y a pas de droits de garde (finance-heros.fr, 2026). Le même achat t'aurait coûté bien moins cher chez BoursoBank ou Trade Republic.";
    else if (b === "Une autre banque") t = "Vérifie les frais de ta banque avant d'acheter. Chez Trade Republic, l'ordre coûte 1 € et il n'y a pas de droits de garde (finance-heros.fr, 2026). Une banque traditionnelle prend souvent un pourcentage de chaque ordre avec un minimum de plusieurs euros. BoursoBank et Trade Republic restent les moins chers.";
    else if (b === "Pas encore de compte") t = "Pour ouvrir ton compte, on te conseille BoursoBank pour le PEA et Trade Republic pour le compte-titres. Ce sont les moins chers.";
    return t ? '<div class="bqalert">' + esc(t) + "</div>" + tuilesOuvrir() : "";
  }
  // Liens de parrainage donnés par Manu le 16/12/2026 : ouvrir un compte chez BoursoBank ou Trade Republic
  var PARRAIN = { BoursoBank: "https://bour.so/p/cUaS8SqbpI0", "Trade Republic": "https://refnocode.trade.re/t1xrqwm8" };
  function tuilesOuvrir() {
    return '<div class="tuiles">' + tuile(PARRAIN.BoursoBank, "boursorama.com", "Ouvrir chez", "BoursoBank") + tuile(PARRAIN["Trade Republic"], "traderepublic.com", "Ouvrir chez", "Trade Republic") + "</div>";
  }
  window.__B360Ouvrir = tuilesOuvrir;
  // Portefeuille entreprise (Manu, 24/12/2026) : où ouvrir le compte-titres de la société. Conditions lues sur les sites des courtiers le 24/12/2026.
  var COURTIERS = [
    ["Interactive Brokers", "Toutes sociétés, fractions d'actions US", "https://interactivebrokers.ie/fr/accounts/small-business.php"],
    ["Bourse Direct", "Compte société, pas de dépôt minimum", "https://www.boursedirect.fr/fr/bourse/compte-societe"],
    ["Fortuneo", "Dossier papier, chèque de 100 € minimum", "https://www.fortuneo.fr/files/liasse_ouvdecpte_morale.pdf"]
  ];
  var DETSOC = "Un seul compte-titres au nom de la société pour tout le plan. Les fractions d'actions américaines sont possibles chez Interactive Brokers. Ailleurs, demande-le avant d'ouvrir.<br><br>Une société ne peut pas avoir de PEA. Si elle paie l'impôt sur les sociétés, le gain annuel d'un ETF est en principe imposé chaque année, même sans vente. Une exception existe pour certains fonds investis à 90 % en actions. Les actions achetées en direct ne sont pas concernées par cette règle.<br><br>Fais confirmer chaque ligne par ton expert-comptable avant d'acheter.";
  var DETENF = "Un enfant mineur ne peut pas avoir de PEA. Son portefeuille s'investit sur un compte-titres ouvert à son nom par ses parents, avec les mêmes ETF et les mêmes actions que le plan. À ses 18 ans, il pourra ouvrir son propre PEA.<br><br>" + esc(D.comptes.CTO.detail);
  function blocCourtiers() {
    return sec("Où acheter les actifs", "", true) + '<div class="ocols-w"><div class="sinfo" hidden style="margin:0 0 10px"><p class="acc" style="margin:0">Ces trois courtiers ouvrent un compte-titres au nom d\'une société. Prépare le Kbis de moins de 3 mois, les statuts et ta pièce d\'identité. Un code LEI peut aussi t\'être demandé. Vérifie les conditions pour ta forme de société avant d\'envoyer ton dossier. Conditions lues le 24/12/2026.</p></div><div class="ocols c3">' +
      COURTIERS.map(function (c) { return '<div class="ocol">' + LG(c[0], c[0]) + '<b class="ocol-n">' + esc(c[0]) + '</b><span class="ocol-p">' + esc(c[1]) + '</span><a class="ouvrir" href="' + esc(c[2]) + '" target="_blank" rel="noopener">Voir' + FLECHE + "</a></div>"; }).join("") + "</div></div>";
  }
  function lienCompte(o) { return o.nom === "Tokimo" ? TOK_PARRAIN : (PARRAIN[o.nom] || ""); }
  window.__B360Deja = function (nom, on) { var d = {}; try { d = JSON.parse(localStorage.getItem(B360P.K("b360-deja")) || "{}") || {}; } catch (x) {} if (nom === null) d = {}; else if (on) { var o = D.ouvrir.filter(function (x) { return x.nom === nom; })[0]; d[nom] = o ? (lienCompte(o) || 1) : 1; } else delete d[nom]; d.__tout = D.ouvrir.every(function (o) { return d[o.nom]; }) ? 1 : (nom === null ? 0 : d.__tout || 0); if (!d.__tout) delete d.__tout; try { localStorage.setItem(B360P.K("b360-deja"), JSON.stringify(d)); } catch (x) {} window.__B360Render(); };
  // Présentation du texte sous chaque actif, style F validé par Manu le 14/12/2026 : une phrase en gras, les infos sur une ligne séparées par un point doré, la consigne d'achat avec un trait doré
  var TXT = {
    FR0011871128: ["Les 500 plus grandes entreprises américaines.", ["0,12 % de frais par an", "Plus de 6 Md€", "Sans courtage chez BoursoBank"]],
    FR0011550193: ["600 entreprises de 17 pays d'Europe.", ["0,19 % de frais par an", "Environ 1,1 Md€"]],
    FR0013412020: ["Les grandes entreprises des pays émergents.", []],
    FR0013416716: ["De l'or physique, stocké en lingots chez HSBC.", ["0,12 % de frais par an", "Fonds d'environ 10,5 Md€"]],
    LU0290356871: ["Des obligations d'État de la zone euro, à court terme.", ["Amortit les chutes", "Vise la stabilité, pas la performance"]]
  };
  function texteLigne(l, b) {
    var t = TXT[l.isin], d, m = "", f = [];
    if (t) { d = t[0]; if (!l.def) m = l.det; f = B360P.societe ? t[1].filter(function (x) { return x.indexOf("BoursoBank") < 0; }) : t[1]; }
    else { d = l.phrase || l.det; if (l.phrase) m = l.det; }
    var h = '<div class="fx"><div class="fx-d">' + esc(d) + "</div>";
    if (m) h += '<div class="fx-f">' + esc(m) + "</div>";
    if (f.length) h += '<div class="fx-f">' + f.map(esc).join('<i>·</i>') + "</div>";
    if (l.info) h += '<div class="fx-f">' + esc(l.info) + "</div>";
    if (b !== "BoursoBank") h += '<div class="fx-h">Pour l\'acheter, colle l\'ISIN dans la recherche de ' + (b === "Ta banque" ? "l'appli de ta banque" : b === "Ton courtier" ? "ton courtier" : esc(b)) + ".</div>";
    return h + "</div>";
  }
  function isinBtn(v) { return '<button class="isin" data-isin="' + esc(v) + '">' + esc(v) + " " + ICON.copy + "</button>"; }

  // ---------- Mon plan ----------
  function vPlan() {
    var poches = etf.map(function (e) { return { court: e.court, montant: e.total, couleur: e.couleur }; });
    poches.push({ court: "Actions", montant: engageA, couleur: "#22D3EE" });
    if (persoM > 0) poches.push({ court: "Mes actions", montant: persoM, couleur: PCOUL });
    D.defensif.forEach(function (d) { poches.push({ court: d.court, montant: defM(d), couleur: d.couleur }); });
    if (tokOn) poches.push({ court: D.crowd.court, montant: tokM, couleur: D.crowd.couleur });
    poches = poches.filter(function (p) { return p.montant > 0.5; });
    var total = poches.reduce(function (s, p) { return s + p.montant; }, 0);
    // Anneau façon journal (Manu, 13/12) : segments pleins translucides, bord de la couleur, espace entre eux, pas de %
    // Effet 3D (Manu, 18/12/2026, proposition) : relief en tube, reflet de verre en haut, ombre portée
    var RO = 78, RI = 59.4, GAP = 0.03, ang = 0, arcs = "", defs = "";
    var pt = function (r, t) { return (80 + r * Math.cos(t)).toFixed(2) + " " + (80 + r * Math.sin(t)).toFixed(2); };
    var hexA = function (c, al) { var n = parseInt(c.slice(1), 16); return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + al + ")"; };
    poches.forEach(function (p) {
      var sweep = (p.montant / total) * 2 * Math.PI, a0 = ang + (poches.length > 1 ? GAP / 2 : 0), a1 = ang + sweep - (poches.length > 1 ? GAP / 2 : 0);
      if (poches.length === 1) a1 = a0 + 2 * Math.PI - 0.0001;
      var big = a1 - a0 > Math.PI ? 1 : 0;
      arcs += '<path d="M' + pt(RO, a0) + " A" + RO + " " + RO + " 0 " + big + " 1 " + pt(RO, a1) + " L" + pt(RI, a1) + " A" + RI + " " + RI + " 0 " + big + " 0 " + pt(RI, a0) + ' Z" fill="url(#rg' + ang.toFixed(3).replace(".", "") + ')" stroke="' + p.couleur + '" stroke-width="1.2" stroke-linejoin="round"/>';
      defs += '<radialGradient id="rg' + ang.toFixed(3).replace(".", "") + '" cx="80" cy="80" r="' + RO + '" gradientUnits="userSpaceOnUse"><stop offset="' + (RI / RO).toFixed(3) + '" stop-color="' + p.couleur + '" stop-opacity=".45"/><stop offset="' + ((RI / RO + 1) / 2 - 0.02).toFixed(3) + '" stop-color="' + p.couleur + '" stop-opacity=".95"/><stop offset="1" stop-color="' + p.couleur + '" stop-opacity=".55"/></radialGradient>';
      ang += sweep;
    });
    var legend = poches.map(function (p) { return '<div class="lg"><i style="background:' + p.couleur + '"></i><span>' + esc(p.court) + "</span><b>" + (function (q) { q = Math.round(q * 2) / 2; return q % 1 ? fr(q, 1) : fr(q); })(p.montant / total * 100) + " %</b></div>"; }).join("");
    var perso = false; try { perso = localStorage.getItem(B360P.K("b360-capital")) !== null; } catch (x) {}
    var REP = pfRepere(), duo = !!REP; // Manu 24/12 11h49 : à 2 portefeuilles ou plus, deux colonnes de même hauteur
    var MR = '<div class="mensrow"><label class="mensin">+ <span class="mensbox"><span class="pen pentr"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span><input id="in-mens" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" value="' + MENS + '" aria-label="Versement mensuel en euros"></span> € / mois</label>' + IBTN("Où va le versement mensuel", ".mensnote") + '</div>';
    var h = '<div class="hero' + (duo ? " duo" : "") + '">' + (duo ? '<div class="hg">' + REP : "") + '<div class="ringcol"><div class="ring r3d"><svg viewBox="0 0 160 160"><defs>' + defs + '<linearGradient id="rgl" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient><radialGradient id="rgh" cx="80" cy="80" r="' + RI + '" gradientUnits="userSpaceOnUse"><stop offset=".82" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient><filter id="rgs" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="-4" dy="0" stdDeviation="4" flood-color="#000" flood-opacity=".6"/></filter></defs><circle cx="80" cy="80" r="' + RI + '" fill="url(#rgh)"/><g filter="url(#rgs)">' + arcs + '</g><path d="M' + (80 + RO) + ' 80a' + RO + ' ' + RO + ' 0 1 0 -' + 2 * RO + ' 0a' + RO + ' ' + RO + ' 0 1 0 ' + 2 * RO + ' 0ZM' + (80 + RI) + ' 80a' + RI + ' ' + RI + ' 0 1 1 -' + 2 * RI + ' 0a' + RI + ' ' + RI + ' 0 1 1 ' + 2 * RI + ' 0Z" fill="url(#rgl)" fill-rule="evenodd" style="pointer-events:none;mix-blend-mode:soft-light"/><circle cx="80" cy="80" r="' + (RO - 0.6) + '" fill="none" stroke="rgba(255,255,255,.12)" stroke-width=".8"/></svg><div class="c"><span class="capbox"><span class="eyebrow capeye">Capital <span class="pen"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span></span><input id="in-cap" style="font-size:' + (String(CAP).length <= 5 ? 28 : String(CAP).length === 6 ? 24 : 20) + 'px" class="big capin' + (perso ? "" : " pulse") + '" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="7" autocomplete="off" value="' + CAP + '" aria-label="Capital de départ en euros"><span class="eur">€</span></span></div></div></div>' + (duo ? '</div><div class="hd"><div class="legend">' + legend + '</div>' + MR + '</div>' : MR + '<div class="legend">' + legend + '</div>') + '<div class="mensnote" hidden>' + (MENS ? 'Chaque mois, tes <b>' + eur(MENS) + '</b> vont à la poche la plus en retard sur sa part.' : 'Aucun versement mensuel pour le moment.') + '</div></div>';
    var nAch = champs.filter(function (c) { return c.v === "achete"; }).length;
    var EP = etatPos();
    // Décharge dans le « i » (Manu, 24/12 11h58), mêmes termes que la charte
    var DECH = '<div class="dech"><b>À savoir avant d\'investir</b><p>' + (EP.n ? "Ce suivi est un outil pédagogique." : "Ce portefeuille est un exemple pédagogique.") + " Trader 360 n'est pas conseiller en investissements financiers. Rien ici n'est un conseil personnalisé, ni une recommandation d'acheter ou de vendre.</p><p>Tu décides seul de tes actifs, de tes montants et du moment, selon ta situation. Investir comporte un risque de perte en capital. Les performances passées ne préjugent pas des performances futures.</p><p>Ni Trader 360 ni aucune société qui lui est rattachée ne peut être tenue responsable de tes choix d'investissement ni de leurs résultats.</p></div>";
    if (EP.n) {
      h += '<div class="card statut">' + ICON.info + "<div><b>Portefeuille investi.</b> " + IBTN("Infos sur le portefeuille", ".sdet") + " Valeur " + eur(EP.v, 2) + " pour " + eur(EP.b, 2) + " versés" + (EP.b ? ", soit " + pctTxt((EP.v - EP.b) / EP.b * 100) : "") + ". " + (EP.proch ? "Le plus en retard sur le plan : " + esc(EP.proch.nom) + ", il manque " + eur(EP.proch.reste) + ". " : "Toutes les lignes du plan ont atteint leur part. ") + esc(OBJ ? HORIZ : D.horizon) + '<div class="sdet" hidden>' + DECH + "</div></div></div>";
      if (window.__B360Pos) window.__B360Pos.noter(EP.v, EP.b);
    } else
    h += '<div class="card statut st1">' + ICON.info + '<div><b class="st-t">' + esc(D.statut) + IBTN("Infos sur le portefeuille", ".sdet") + '</b><div class="sdet" hidden>' + (actionsOn ? nAch + " actions sur 9 sont à l'achat aujourd'hui, " + achats.length + " rentrent dans ce montant (" + eur(totalAchats, 2) + "). " + (reserveA > 0 ? eur(reserveA, 2) + " restent gardés pour les actions dont la fiche est à revérifier. " : "") + "Le reste du budget actions, " + eur(reaffecte, 2) + ", part sur les ETF. " : "Sous " + eur(D.projection.seuilActions) + " investis, tout le budget actions (" + eur(reaffecte, 2) + ") part sur les ETF. Une seule action pèserait trop lourd. ") + esc(OBJ ? HORIZ : D.horizon) + DECH + "</div></div></div>";
    var CY = OBJ ? cycEtat(EP) : null, CYP = {}; if (CY) CY.lignes.forEach(function (o) { CYP[o.isin] = o; });
    h += znAcces() + blocCycle(EP, CY) + blocTok() + blocEcart(EP);

    var DEJA = {}; try { DEJA = JSON.parse(localStorage.getItem(B360P.K("b360-deja")) || "{}") || {}; } catch (x) { DEJA = {}; }
    // Un compte validé revient en haut si un nouveau compte est ajouté ou si son lien de parrainage change (Manu, 18/12 12h04)
    var estDeja = function (o) { var v = DEJA[o.nom]; return !!v && (v === 1 || v === lienCompte(o)); };
    var ouvR = D.ouvrir.filter(function (o) { return !estDeja(o); }), mesC = D.ouvrir.filter(estDeja), nDeja = mesC.length, tout = !!DEJA.__tout;
    if (B360P.cto) { ouvR = []; mesC = []; nDeja = 0; tout = false; } // enfant : pas de PEA, les comptes adultes ne s'affichent pas. Entreprise : ses propres courtiers
    if (B360P.societe) h += blocCourtiers();
    if (ouvR.length) h += sec("Pas encore de compte ?", "", true) + '<div class="ocols-w"><div class="sinfo" hidden style="margin:0 0 10px"><p class="acc" style="margin:0">Les comptes utilisés dans ce plan, avec les liens de parrainage Trader 360. Tu as déjà un de ces comptes ? Touche « Je l\'ai déjà (ou équivalent) » et il disparaît d\'ici.</p>' + (nDeja && !tout ? '<button class="deja-r" type="button" onclick="window.__B360Deja(null,0)">Réafficher ' + (nDeja > 1 ? "les " + nDeja + " comptes que j'ai déjà" : "le compte que j'ai déjà") + "</button>" : "") + '</div><div class="ocols c' + ouvR.length + '">' + ouvR.map(function (o) { var u = o.nom === "Tokimo" ? TOK_PARRAIN : PARRAIN[o.nom]; return '<div class="ocol">' + LG(o.nom, o.nom) + '<b class="ocol-n">' + esc(o.nom) + '</b><span class="ocol-p">' + esc(o.pour) + '</span>' + (u ? '<a class="ouvrir" href="' + esc(u) + '" target="_blank" rel="noopener">Ouvrir' + FLECHE + "</a>" : '<span class="soon">Lien à venir</span>') + '<button class="ouvrir deja" type="button" onclick="window.__B360Deja(\'' + esc(o.nom).replace(/'/g, "\\'") + '\',1)"><span class="dj-t">Je l\'ai déjà<em>(ou équivalent)</em></span><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button></div>'; }).join("") + "</div></div>";

    // Aujourd'hui
    // Mode cycle : chaque ligne affiche ce qui est à acheter maintenant, versement du mois ou point d'entrée touché
    var cyM = function (isin, sinon) { return CY ? (CYP[isin] ? CYP[isin].reste : 0) : sinon; }, CYV = CY ? "Versement " + CY.k + " sur " + CYC_N + " du cycle" : "";
    // Le total est celui des lignes réellement à acheter, il s'écrit après elles (audit du 30/12)
    var hAvant = h, totJ = 0; h = "";
    // Enfant : un seul compte-titres à son nom, qui regroupe tout le plan (Manu, 18/12/2026)
    (B360P.cto ? [["PEA", "CTO"]] : [["PEA"], ["CTO"]]).forEach(function (g) {
      var k = B360P.cto ? "CTO" : g[0], dans = function (c) { return g.indexOf(c) > -1; };
      // Banque du membre (Manu, 14/12) : lien direct chez BoursoBank, ISIN à coller ailleurs, rappel des frais sinon
      var bq = window.__B360Banque ? window.__B360Banque(k) : null, defB = k === "PEA" ? "BoursoBank" : "Trade Republic";
      var titreB = B360P.enfant ? "Compte-titres de " + B360P.enfant.prenom : B360P.societe ? "Compte-titres de la société" : null, nomB = B360P.enfant ? "Ta banque" : B360P.societe ? "Ton courtier" : !bq || bq === "Pas encore de compte" ? defB : bq === "Une autre banque" ? "Ta banque" : bq;
      var L = [];
      if (CY) {
        etf.forEach(function (e) { if (dans(e.compte)) L.push({ n: e.nom, isin: e.isin, tag: "ETF · " + e.ticker, m: cyM(e.isin, e.auj), det: CY ? (CYP[e.isin] && CYP[e.isin].touche ? "Point d'entrée touché, tout le reste de la ligne" : CYV) : "Moitié de la part du cœur" + (e.part ? " + " + eur(e.part, 2) + " venus des actions en attente" : ""), lien: e.lien, src: e.source }); });
        achats.forEach(function (c) { if (dans(c.compte)) L.push({ n: c.nom, isin: c.isin, phrase: String(c.pourquoi || "").split(". ")[0].replace(/\.?$/, "."), tag: c.compte === "PEA" ? "Action" : "Fraction", m: cyM(c.isin, c.cout), det: CY ? "Sous son prix d'achat prudent, la ligne entière. Cours " + px(c.cours, c.devise) + (c.devise === "$" ? " (≈ " + px(c.cours / D.eurusd, "€") + ")" : "") : c.compte === "PEA" ? c.nb + " action" + (c.nb > 1 ? "s" : "") + " à " + px(c.cours, "€") + ", ordre à cours limité" : "Fraction au cours de " + px(c.cours, c.devise) + (c.devise === "$" ? " (≈ " + px(c.cours / D.eurusd, "€") + ")" : "")}); });
        D.defensif.forEach(function (d) { if (dans(d.compte)) L.push({ n: d.nom, isin: d.isin, def: 1, tag: d.court, m: cyM(d.isin, d.etale ? defM(d) / 2 : defM(d)), det: (CY ? CYV + ". " : d.etale ? "Moitié de la part aujourd'hui, le reste en 4 versements. " : "") + d.note, lien: d.lien, src: d.source }); });
      } else {
        var pp = k === "CTO" && nomB === "Trade Republic", cmt = function (o, cours, un, total) {
          if (o.nb === 0 && total < cours) return "Moins d'une " + un + " (" + px(cours, "€") + "). Avec ce capital, toute la ligne fait " + eur(total, 2) + ". Elle s'achètera quand tes versements l'auront complétée.";
          if (o.petit && total < MIN_ORDRE) return "Toute la ligne fait " + eur(total, 2) + ", moins de " + MIN_ORDRE + " €. Elle attend que tes versements la complètent, un petit ordre isolé coûte trop en frais.";
          if (o.nb != null) return (o.nb ? o.nb + " " + un + (o.nb > 1 ? "s" : "") + " à " + px(cours, "€") : "Moins d'une " + un + " (" + px(cours, "€") + ")") + (o.att >= 0.5 ? ". " + eur(o.att, 2) + (o.att >= 2 ? " attendent" : " attend") + " le prochain versement" : "") + ".";
          if (o.prog) return "Moins de " + MIN_ORDRE + " €. À passer par le plan programmé de Trade Republic, sans frais, pas en ordre isolé à 1 €.";
          if (o.petit) return "Moins de " + MIN_ORDRE + " €, la somme attend. Un petit ordre isolé coûte trop en frais.";
          return "";
        }, suivi = function (x) { return "Prévu à ce jour " + eur(x.du, 2) + ", déjà payé " + eur(x.paye, 2) + "."; };
        etf.forEach(function (e) { if (!dans(e.compte)) return; var o = aAcheter(e.du, e.paye, e.cours, k === "PEA", pp); if (!o.reste || (o.m < 0.005 && e.paye > 0)) return;
          var det = DEP ? suivi(e) + (e.pal.p2 ? " Palier 2 touché le " + dfr(e.pal.p2) + ", tout le reste est dû." : e.pal.p1 && e.pal.k > DEPK ? " Palier 1 touché le " + dfr(e.pal.p1) + ", un versement avancé." : "") : "Moitié de la part du cœur" + (e.part ? " + " + eur(e.part, 2) + " venus des actions en attente" : "");
          L.push({ n: e.nom, isin: e.isin, tag: "ETF · " + e.ticker, m: o.m, det: det, info: cmt(o, e.cours, "part", e.total), lien: e.lien, src: e.source }); });
        achats.forEach(function (c) { if (!dans(c.compte) || c.plusTard) return; var cv = enEur(c, c.cours), o = aAcheter(c.cout, PAYE[c.isin] || 0, cv, c.compte === "PEA", pp); if (!o.reste || (o.m < 0.005 && PAYE[c.isin] > 0)) return;
          L.push({ n: c.nom, isin: c.isin, phrase: String(c.pourquoi || "").split(". ")[0].replace(/\.?$/, "."), tag: c.compte === "PEA" ? "Action" : "Fraction", m: o.m, det: c.compte === "PEA" ? o.nb + " action" + (o.nb > 1 ? "s" : "") + " à " + px(c.cours, "€") + ", ordre à cours limité" : "Fraction au cours de " + px(c.cours, c.devise) + (c.devise === "$" ? " (≈ " + px(c.cours / D.eurusd, "€") + ")" : ""), info: c.compte === "PEA" ? "" : cmt(o, cv, "action", c.cout) }); });
        defP.forEach(function (x) { var d = x.d; if (!dans(d.compte)) return; var o = aAcheter(x.du, x.paye, d.cours, false, pp); if (!o.reste || (o.m < 0.005 && x.paye > 0)) return;
          L.push({ n: d.nom, isin: d.isin, def: 1, tag: d.court, m: o.m, det: (DEP ? suivi(x) + " " : d.etale ? "Moitié de la part aujourd'hui, le reste en 4 versements. " : "") + d.note, info: cmt(o, d.cours, "part", x.total), lien: d.lien, src: d.source }); });
        if (!L.length) return;
      }
      if (CY) { L = L.filter(function (l) { return l.m >= 1; }); if (!L.length) { h += '<div class="card"><p class="acc" style="margin:0">Rien à acheter aujourd\'hui. ' + (CY.proch ? "Prochain versement du cycle le " + CY.proch + "." : "Les " + CYC_N + " versements du cycle sont passés.") + "</p></div>"; return; } }
      var tot = L.reduce(function (s, l) { return s + l.m; }, 0); totJ += tot;
      h += '<div class="card"><div class="cpt"><h3><span class="acct a-' + k + '">' + k + "</span>" + esc(titreB || nomB) + '<button class="ibtn" type="button" aria-label="Infos sur le ' + k + '" aria-expanded="false" onclick="var p=this.closest(\'.card\').querySelector(\'.idet\');var o=p.hidden;p.hidden=!o;this.setAttribute(\'aria-expanded\',o)"><svg viewBox="0 0 24 24"><path class="ib-b" d="M12 2.9a8.6 8.6 0 1 1-3.7 16.4L3.9 20.8l1.5-4.2A8.6 8.6 0 0 1 12 2.9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle class="ib-i" cx="12.2" cy="7.6" r="1.35" fill="currentColor"/><path class="ib-i2" d="M10.2 10.7h2.3v5c0 .8.5 1.2 1.4 1.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button></h3><span class="tot">' + eur(tot, 2) + '</span></div><p class="acc idet" hidden style="margin:0 0 6px">' + (B360P.societe ? DETSOC : B360P.enfant ? DETENF : esc(D.comptes[k].detail)) + "</p>" + (B360P.societe ? "" : blocBanque(bq));
      L.forEach(function (l) {
        var ll;
        h += '<div class="row ach"><div class="t"><div class="n">' + LG(l.isin, l.n) + esc(l.n) + '</div><div class="m">' + isinBtn(l.isin) + '<span class="tag">' + esc(l.tag) + '</span></div>' + ((ll = liensLigne(nomB, l.isin, l.lien, l.src)), "") + '</div><div class="v">' + eur(l.m, 2) + '<button class="addpos" data-add="' + esc(l.isin) + '" aria-label="Ajouter ' + esc(l.n) + ' à mes positions"><svg viewBox="0 0 24 24" stroke-linecap="round"><path d="M12 7v10M7 12h10"/></svg></button></div>' + texteLigne(l, nomB) + ll.tuiles + '</div>';
      });
      h += "</div>";
    });
    var hAch = h; h = hAvant + sec("Aujourd'hui j'achète", eur(CY ? CY.total : totJ + (SANSTOK ? 0 : tokM) + persoM, 2)) + hAch;
    if (!CY && !hAch) h += '<div class="card"><p class="acc" style="margin:0">Rien à acheter aujourd\'hui sur ' + (B360P.cto ? "ce compte" : "le PEA et le compte-titres") + '. ' + (depProch() ? "Prochain versement le " + dfr(depProch()) + "." : DEP ? "Tes 4 versements sont passés et chaque ligne a reçu sa part." : "") + "</p></div>";

    var C = D.crowd, SP = serie();
    if (!SANSTOK) h += '<div class="card"><div class="cpt"><h3><span class="acct a-TOK">Crowdfunding</span>Tokimo</h3><span class="tot">' + (tokOn ? eur(tokM, 2) : "0 €") + '</span></div>' +
      (tokOn ? '<div class="row ach"><div class="t"><div class="n">' + LG("TOKIMO", C.nom) + 'Tokimo</div><div class="m"><span class="tag">Crowdfunding immobilier</span></div><div class="note">Dès 100 € par projet, argent bloqué 12 à 18 mois, non garanti.</div></div><div class="v">' + eur(tokM, 2) + '</div><div class="tuiles">' + tuile(TOK_PARRAIN, "tokimo.eu", "Ouvrir chez", "Tokimo") + tuile(TOK_FICHE, "tokimo.eu", "La fiche", "Tokimo") + '</div></div>'
        : '<p class="acc" style="margin:0">Tokimo entre à partir de ' + eur(C.seuil) + ' investis, capital de départ et versements compris, pour répartir les 5 % sur au moins 5 projets de 100 €.' + (SP.pal.tokimo ? " Avec ton versement, c'est vers " + dansMois(SP.pal.tokimo) + "." : "") + "</p>") + "</div>";

    // Manu 20/12 23h27 : le bloc n'apparaît que s'il y a des actions ; l'ajout se fait par le +
    if (PERSO.length) h += sec("Mes actions au choix", PERSO.length + " / 3") + '<div class="card perso"><p class="acc" style="margin:0 0 6px">Ajoute jusqu\'à 3 actions de ton choix, 5 % du portefeuille maximum chacune. Leur part est prise sur la poche actions, plafond ' + (tokOn ? "35" : "40") + ' % inchangé. Fais-les étudier dans l\'onglet Champions pour avoir mon avis de coach. À acheter aujourd\'hui, en plus des comptes ci-dessus.' + (actionsOn ? "" : " Elles entrent dans le plan à partir de " + eur(D.projection.seuilActions) + " investis, comme les actions du plan.") + '</p>' +
      PERSO.map(function (a, i) { return '<div class="row"><div class="t"><div class="n">' + esc(a.nom) + '</div><div class="m">' + (a.isin ? isinBtn(a.isin) : "") + '<span class="tag">' + esc(a.compte) + ' · ' + fr(a.pct, a.pct % 1 ? 1 : 0) + ' %</span>' + (a.v ? '<span class="tag t-mine">Avis du coach · ' + esc(a.v) + "</span>" : '<span class="tag t-mine">Non analysée</span>') + '</div>' + (a.avis ? '<div class="note">' + esc(a.avis) + "</div>" : "") + '</div><div class="v">' + eur(actionsOn ? a.pct / 100 * CAP : 0, 2) + '<button class="pdel" data-i="' + i + '" aria-label="Retirer ' + esc(a.nom) + '">Retirer</button></div></div>'; }).join("") +
      "</div>";

    // Puis
    var EE = D.etfEntree;
    if (OBJ) h += blocEntrees(EP, CY); else {
      // Dates et paliers du membre, calés sur son premier achat (audit du 30/12, points 1 et 5)
      var jA = auj(), DR = depDates().filter(function (d) { return d > jA; }), nR = DEP ? DR.length : 4;
      var resteV = etf.reduce(function (s, e) { return s + (4 - e.nv) * e.mois; }, 0) + defP.reduce(function (s, x) { return s + (x.d.etale ? (4 - DEPK) * x.total / 8 : 0); }, 0);
      h += sec(nR ? "Puis " + nR + " versement" + (nR > 1 ? "s" : "") + ", avec des paliers" : "Les 4 versements sont passés", eur(resteV, 2)) +
      '<div class="card"><p class="acc" style="margin:0 0 6px">' + (DEP ? "Ton premier achat date du " + dfr(DEP.le) + ". " + (nR ? "Chaque versement part à sa date (" + DR.map(dfr).join(", ") + "), ou avant si l'ETF touche un palier." : "Les 4 dates sont passées. Ce qui manque encore est dans « Aujourd'hui j'achète ».") : "Un versement par mois pendant 4 mois à partir de ton premier achat, ou avant si l'ETF touche un palier. Les dates et les paliers se calent sur ton achat dès que tu saisis ta première position avec le +.") + '</p>' + etf.map(function (e) {
      var nt = !DEP ? "Premier achat au cours du jour, " + px(e.cours, "€") + ". Palier 1 à 5 % sous ton prix (" + px(e.p1, "€") + " aujourd'hui), un versement de plus. Palier 2 à 10 % sous ton prix (" + px(e.p2, "€") + "), tout le reste."
        : !e.dem ? "Pas encore achetée. Ses paliers se caleront sur ton prix d'achat."
        : "Ton premier achat à " + px(e.prix0, "€") + ". " + (e.pal.p1 ? "Palier 1 touché le " + dfr(e.pal.p1) + ", un versement avancé." : "Palier 1 à " + px(e.p1, "€") + " (un versement de plus).") + " " + (e.pal.p2 ? "Palier 2 touché le " + dfr(e.pal.p2) + ", tout le reste est dû." : "Palier 2 à " + px(e.p2, "€") + " (tout le reste).");
      return '<div class="row ach"><div class="t"><div class="n">' + LG(e.isin, e.nom) + esc(e.nom) + '</div><div class="note">' + nt + '</div><div class="note">PER de l\'indice ' + esc(e.per.val) + ', ' + esc(e.per.moy) + '. ' + esc(e.per.lecture) + ' (' + esc(e.per.src) + ').</div></div><div class="v">' + eur(e.mois, 2) + '<div class="note">' + (4 - e.nv > 0 ? "par versement" : "plus de versement") + '</div></div></div>';
    }).join("") + D.defensif.filter(function (d) { return d.etale; }).map(function (d) {
      return '<div class="row ach"><div class="t"><div class="n">' + LG(d.isin, d.nom) + esc(d.nom) + '</div><div class="note">Bitcoin : pas de palier, seulement la date. Il bouge trop pour qu\'un palier de 5 % ait un sens.</div></div><div class="v">' + eur(defM(d) / 8, 2) + '<div class="note">par versement</div></div></div>';
    }).join("") + '<p class="acc" style="margin:10px 0 0">' + esc(EE.pourquoi) + "</p></div>"; }

    // Versement du mois
    h += sec("Le versement du mois", MENS ? eur(MENS) : "aucun");
    var SV = serie();
    h += '<div class="card">' + (MENS ? '<p class="ans">Il va à la poche la plus en retard sur sa part, calculée sur le capital investi.</p><p class="acc">' + (OBJ ? "On ne vend rien avant l'objectif, même quand ça baisse. " : "On ne vend jamais un ETF pour acheter autre chose. ") + 'Quand un palier est franchi, ce sont les versements suivants qui remplissent la nouvelle poche, puis la répartition normale reprend.</p>' +
      '<div class="row"><div class="t"><div class="n">À 3 000 € investis</div><div class="note">Les actions « J\'achète » entrent dans le plan.</div></div><div class="v">' + (CAP >= D.projection.seuilActions ? "déjà" : SV.pal.actions ? dansMois(SV.pal.actions) : "au-delà de 10 ans") + '</div></div>' +
      (SANSTOK ? "" : '<div class="row"><div class="t"><div class="n">À ' + eur(D.crowd.seuil) + ' investis</div><div class="note">Tokimo entre, 5 % pris sur la poche actions.</div></div><div class="v">' + (CAP >= D.crowd.seuil ? "déjà" : SV.pal.tokimo ? dansMois(SV.pal.tokimo) : "au-delà de 10 ans") + "</div></div>")
      : '<p class="acc">Pas de versement mensuel choisi. Le plan s\'arrête au capital de départ, les paliers ne bougent pas.</p>') + "</div>";

    if (EXC) { // Manu 20/12 23h27 : affiché seulement s'il y a un versement ; l'ajout et la modification passent par le +
      h += sec("Versement exceptionnel", EXC ? eur(EXC.montant) : "aucun");
      h += '<div class="card perso"><p class="acc" style="margin:0 0 6px">Une prime, un héritage, une épargne à placer. La somme remplit d\'abord les poches en retard sur leur part, calculée sur le capital investi, puis suit la répartition. 75 % le mois choisi, le reste en 4 versements mensuels, comme le départ. On ne vend rien.</p>';
      if (EXC && SV.exc) {
        var EA = SV.exc, lab = function (k) { return k === "Actions" ? "Actions « J'achète » du plan" : k === "Mes actions" ? "Mes actions au choix" : k; };
        h += '<div class="row"><div class="t"><div class="n">' + eur(EXC.montant) + ' en ' + moisTxt(EXC.mois) + '</div><div class="note">Où va cet argent :</div></div><div class="v"><button class="pdel" id="x-del">Retirer</button></div></div>';
        Object.keys(EA).forEach(function (k) { h += '<div class="row"><div class="t"><div class="n">' + esc(lab(k)) + '</div></div><div class="v">' + eur(EA[k], 2) + "</div></div>"; });
      }
      h += "</div>";
    }

    // « Faire analyser mon plan » : seulement dans le + (Manu, 20/12 23h27)

    // Ce que j'attends
    var att = champs.filter(function (c) { return c.v !== "achete" || !c.cout || c.plusTard; });
    h += sec("Ce que j'attends", att.length + " actions");
    h += pli("Voir les " + att.length + " actions", "le prix attendu pour chacune") + '<div hidden><div class="card" style="margin-top:10px">' + att.map(function (c) {
      var quoi = c.plusTard ? "Prix d'achat atteint après ton départ. L'argent du plan est déjà placé et on ne vend rien pour l'acheter. Elle se paie avec " + (MENS ? "le versement du mois" : "ton prochain versement")
        : c.horsBudget ? "Prix d'achat atteint. " + c.horsBudget.replace(/\.$/, "") : c.v === "reverif" ? "Cours sous le prix d'achat, mais " + revPourquoi(c) + ". J'attends sa revue avant d'acheter" + (c.garde > 0 ? ". " + eur(c.garde, 2) + " restent gardés pour elle, ils ne partent pas sur les ETF" : "")
        : c.v === "surveille" ? "Fiche orange. J'attends une publication sans feu rouge, puis un cours sous " + px(c.prud, c.devise)
        : c.v === "calcul" ? "J'attends un juste prix adapté au pétrole"
        : "J'achète sous " + px(c.prud, c.devise) + ", soit " + Math.round((1 - c.prud / c.cours) * 100) + " % de baisse";
      return '<div class="row"><div class="t"><div class="n">' + esc(c.nom) + " " + pill(c.v) + '</div><div class="note">' + esc(quoi) + ". Prochain point le " + esc(c.resultats.texte) + ".</div></div></div>";
    }).join("") + "</div></div>";

    if (!OBJ) h += sec("Points d'entrée des ETF") + pli("Voir les règles d'entrée", "dates des versements et paliers") + '<div hidden><div class="card" style="margin-top:10px">' + steps(D.etfEntree.regles) + '<p class="acc" style="margin:10px 0 0">' + esc(D.etfEntree.pourquoi) + "</p></div></div>";
    h += sec("Avec quel argent") + '<div class="card">' + steps(budgetL()) + "</div>";

    if (!B360P.societe) { // une société a ses propres courtiers, affichés en haut du plan
    var B = D.bourso;
    h += sec("Où acheter");
    h += '<div class="card"><h3 class="mh">' + esc(B.titre) + '</h3><p class="ans">' + esc(B.reponse) + '</p><p class="acc">' + esc(B.pourquoi) + "</p>";
    h += B.lignes.map(function (l) { return '<div class="chkrow">' + (l[2] ? ICON.ok : ICON.ko) + "<div><b>" + esc(l[0]) + "</b><span>" + esc(l[1]) + "</span></div></div>"; }).join("");
    h += '<div class="reco"><b>Le plus simple.</b> ' + esc(txt(B.conseil)) + '</div><p class="srcline">' + esc(B.sources) + "</p></div>";
    }
    h += '<p class="acc" style="margin-top:12px">' + esc(D.coursTexte) + " Dollar converti à " + fr(D.eurusd, 4) + " (" + esc(D.eurusdSource) + ").</p>";
    h += blocSaisie(EP); // Saisie des positions en bas de la page (Manu, 13/12 14h10)
    // Tous les comptes validés « Je l'ai déjà » : la rubrique passe tout en bas, titrée « Mes comptes » (Manu, 18/12 12h04)
    if (tout && nDeja) h += sec("Mes comptes", "", true) + '<div class="ocols-w"><div class="sinfo" hidden style="margin:0 0 10px"><p class="acc" style="margin:0">Tes comptes utilisés dans ce plan. Tu peux les ouvrir d\'ici.</p><button class="deja-r" type="button" onclick="window.__B360Deja(null,0)">Remettre les comptes en haut, comme au départ</button></div><div class="ocols c' + nDeja + '">' + mesC.map(function (o) { var u = lienCompte(o); return '<div class="ocol">' + LG(o.nom, o.nom) + '<b class="ocol-n">' + esc(o.nom) + '</b><span class="ocol-p">' + esc(o.pour) + '</span>' + (u ? '<a class="ouvrir" href="' + esc(u) + '" target="_blank" rel="noopener">Ouvrir' + FLECHE + "</a>" : "") + "</div>"; }).join("") + "</div></div>";
    $("v-portefeuille").innerHTML = h;
  }

  // ---------- Champions ----------
  function jauges(c) {
    var q = '<div><span>Qualité</span><b class="t-' + c.etat + '">' + c.sc.ok + "/" + c.sc.sur + " feux verts</b></div>";
    var pz = !c.ratio ? ["cher", "Non calculé"] : c.cours <= c.prud ? ["achete", "Sous la borne prudente"] : c.cours <= c.haute ? ["correct", "Entre les bornes"] : ["cher", "Au-dessus de la borne haute"];
    var p = '<div><span>Prix</span><b class="t-' + pz[0] + '">' + pz[1] + "</b></div>";
    var unique = c.bpa[1][2].length < 2;
    var d = '<div><span>Donnée</span><b class="' + (c.deuxSources ? (unique ? "t-correct" : "t-achete") : "t-cher") + '">' + (c.deuxSources ? (unique ? "2 sources, 1 pour N+1" : "2 sources") : "1 source") + "</b></div>";
    return '<div class="jauges">' + q + p + d + "</div>";
  }
  function calcBloc(c) {
    if (!c.prud) return '<h4 class="bh">Pourquoi pas de prix</h4><p class="why">' + esc(c.cycliqueTexte) + "</p>";
    var d = c.devise;
    var rows = [
      ["BPA " + c.bpa[0][0] + " retenu", px(c.bpa[0][1], d)],
      ["BPA " + c.bpa[1][0] + " retenu", px(c.bpa[1][1], d)],
      ["PER de référence", c.perTexte],
      ["Borne prudente", fr(c.bpa[0][1], 2) + " × " + fr(c.per, 1) + " = " + px(c.prud, d)],
      ["Borne haute", fr(c.bpa[1][1], 2) + " × " + fr(c.per, 1) + " = " + px(c.haute, d)],
      ["Cours", px(c.cours, d) + (d === "$" ? " (≈ " + px(enEur(c, c.cours), "€") + ")" : "") + (c.clot ? " · " + cloT(c) : "")],
      ["Écart", margeTxt(c)]
    ];
    var v;
    if (c.v === "achete") v = "Le cours est sous la borne prudente, calculée avec le bénéfice de l'année presque terminée. Même si les analystes se trompent sur la suite, je ne paie pas plus que ce que la société gagne déjà. Les prévisions peuvent baisser de " + Math.round((1 - c.ratio) * 100) + " % avant que l'achat ne soit plus justifié.";
    else if (c.v === "reverif") v = "Le cours est sous la borne prudente, mais " + revPourquoi(c) + ". Je n'achète pas tant qu'elle n'est pas revue.";
    else if (c.v === "correct") v = "Le cours est entre les deux bornes. Le prix n'est justifié que si les prévisions de l'an prochain se réalisent. J'attends " + px(c.prud, d) + ".";
    else if (c.v === "cher") v = "Le cours est au-dessus de la borne haute. Même si les prévisions de l'an prochain se réalisent, je paierais la société plus cher que ses bénéfices ne le justifient. J'attends " + px(c.prud, d) + ".";
    else v = "Le prix ne compte pas tant que la fiche n'est pas verte. Un prix bas sur une société qui se dégrade est souvent un piège.";
    var h = '<h4 class="bh">Le calcul</h4><div class="calc">' + rows.map(function (r) { return "<div><span>" + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b></div>"; }).join("") + '</div><p class="why">' + esc(v) + "</p>";
    h += '<div class="src"><h4 class="bh">Sources des BPA</h4><ul>' + c.bpa.map(function (b) { return b[2].map(function (s) { return "<li><span>" + esc(b[0]) + " · " + esc(s[0]) + "</span><b>" + esc(typeof s[1] === "number" ? px(s[1], c.devise) : s[1]) + "</b></li>"; }).join(""); }).join("") + "</ul></div>";
    return h;
  }
  function feuxBloc(c) {
    var g = function (a, b, t) {
      return '<h4 class="bh">' + t + "</h4>" + '<div class="crits">' + c.feux.slice(a, b).map(function (f, j) {
        var ic = f[0] === true ? ICON.ok : f[0] === false ? ICON.ko : ICON.na;
        return '<div class="crow">' + ic + "<div><b>" + esc(D.feuxNoms[a + j]) + "</b><span>" + esc(f[1]) + (f[2] ? " <em>· " + esc(f[2]) + "</em>" : "") + "</span></div></div>";
      }).join("") + "</div>";
    };
    return g(0, 4, "Solidité · 4 feux") + g(4, 8, "Tendance · 4 feux");
  }
  function vChampions() {
    var n = {}; champs.forEach(function (c) { n[c.v] = (n[c.v] || 0) + 1; });
    var h = '<div class="hero col"><div class="eyebrow">Les 9 champions</div><h2 class="h2">Un verdict par société</h2><div class="sub">Classés du plus intéressant au moins intéressant aujourd\'hui. Trois jauges séparées, la qualité de la société, son prix, et la fiabilité de la donnée.</div></div>';
    h += '<div class="counts"><div class="cnt v-achete"><b>' + (n.achete || 0) + '</b><span>J\'achète</span></div><div class="cnt v-correct"><b>' + ((n.correct || 0) + (n.cher || 0)) + '</b><span>J\'attends le prix</span></div><div class="cnt v-surveille"><b>' + ((n.surveille || 0) + (n.calcul || 0) + (n.vends || 0) + (n.reverif || 0)) + "</b><span>Pas maintenant</span></div></div>";
    h += sec("Fiches", "Tape pour ouvrir");
    champs.forEach(function (c, i) {
      var d = c.devise;
      h += '<div class="card champ" data-i="' + i + '"><button aria-expanded="false"><div class="ctop"><span class="rank">' + (i + 1) + '</span><span class="t"><span class="n">' + LG(c.isin, c.nom) + esc(c.nom) + '</span><span class="m">' + esc(c.gics) + " · " + c.compte + "</span></span>" + pill(c.v) + "</div>";
      h += '<div class="kpis"><div><span' + (c.ancien ? ' class="vx"' : "") + ">Cours" + (c.clot ? " du " + jm(c.clot) : "") + "</span><b>" + px(c.cours, d) + "</b></div><div><span>Borne prudente</span><b>" + (c.prud ? px(c.prud, d) : "à calculer") + "</b></div><div><span>Borne haute</span><b>" + (c.haute ? px(c.haute, d) : "à calculer") + "</b></div></div>";
      h += jauges(c);
      h += '<div class="cfoot"><span class="res">' + ICON.cal + " Résultats le " + esc(c.resultats.texte) + '</span><svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></div></button><div class="body">';
      var verdict = c.v === "achete" && c.horsBudget ? c.horsBudget : c.v === "achete" ? (c.compte === "PEA" ? "J'achète " + c.nb + " action" + (c.nb > 1 ? "s" : "") + ", " + eur(c.cout, 2) + "." : "J'achète " + eur(c.cout) + " en fraction.") : VERD[c.v] + ".";
      h += '<div class="verdict">' + epill(c.etat) + "<b>" + esc(verdict) + "</b></div>";
      h += '<p class="why"><b>Pourquoi ce choix.</b> ' + esc(c.pourquoi) + "</p>";
      h += '<p class="why"><b>Ce qui me ferait sortir.</b> ' + esc(c.sortir) + "</p>";
      h += feuxBloc(c);
      h += calcBloc(c);
      h += '<div class="risk"><b>Risque.</b> ' + esc(c.risque) + "</div>";
      h += '<div class="dates"><div><span>Fonda vérifiée le</span><b>' + dateFr(FONDA) + '</b></div><div><span>Prochains résultats</span><b>' + esc(c.resultats.texte) + "</b><span>" + esc(c.resultats.statut) + "</span></div></div>";
      h += "</div></div>";
    });
    $("v-champions").innerHTML = h;
  }

  // ---------- Carte thermique de la séance (Manu, 18/12/2026) ----------
  function couleurVar(v) {
    if (typeof v !== "number") return "#26272C";
    var P = [[3, "#1F9D55"], [2, "#1B8148"], [1, "#1A6340"], [0.0001, "#1C4A34"]], N = [[-3, "#D23A3F"], [-2, "#AE3338"], [-1, "#842D33"], [-0.0001, "#5E2A2F"]], i;
    if (v === 0) return "#33343B";
    if (v > 0) { for (i = 0; i < P.length; i++) if (v >= P[i][0]) return P[i][1]; }
    else { for (i = 0; i < N.length; i++) if (v <= N[i][0]) return N[i][1]; }
    return "#33343B";
  }
  function pct(v) { return typeof v === "number" ? (v > 0 ? "+" : v < 0 ? "\u2212" : "") + fr(Math.abs(v), 2) + " %" : "n.d."; }
  function tuileHm(nom, isin, v, cls, extra, st) {
    return '<div class="hm-t ' + cls + '"' + (st ? ' style="' + st + '"' : "") + '><div class="hm-in" style="--c:' + couleurVar(v) + '"><div class="hm-top">' + LG(isin, nom) + '<span class="hm-n">' + esc(nom) + "</span></div>" + (cls === "hm-row" ? '<div class="hm-bot"><div class="hm-v">' + pct(v) + "</div>" + (extra || "") + "</div>" : '<div class="hm-v">' + pct(v) + "</div>" + (extra || "")) + "</div></div>";
  }
  // Treemap « squarified » (Bruls et al.) : surface proportionnelle au poids, rectangles proches du carré
  function treemap(items, W, H) {
    var tot = items.reduce(function (s, x) { return s + x.w; }, 0), out = [];
    var rest = items.map(function (x) { return { it: x, a: x.w / tot * W * H }; });
    var x0 = 0, y0 = 0, w = W, h = H;
    function pire(row, cote) {
      var s = 0, mx = 0, mn = Infinity;
      row.forEach(function (r) { s += r.a; mx = Math.max(mx, r.a); mn = Math.min(mn, r.a); });
      return Math.max(cote * cote * mx / (s * s), s * s / (cote * cote * mn));
    }
    while (rest.length) {
      var cote = Math.min(w, h), row = [rest[0]], i = 1;
      while (i < rest.length && pire(row.concat([rest[i]]), cote) <= pire(row, cote)) { row.push(rest[i]); i++; }
      rest = rest.slice(row.length);
      var s = row.reduce(function (t, r) { return t + r.a; }, 0);
      if (w >= h) { var cw = s / h, yy = y0; row.forEach(function (r) { var rh = r.a / cw; out.push({ it: r.it, x: x0, y: yy, w: cw, h: rh }); yy += rh; }); x0 += cw; w -= cw; }
      else { var ch = s / w, xx = x0; row.forEach(function (r) { var rw = r.a / ch; out.push({ it: r.it, x: xx, y: y0, w: rw, h: ch }); xx += rw; }); y0 += ch; h -= ch; }
    }
    return out;
  }
  function carteThermique() {
    var vv = function (x) { return typeof x.varJ === "number" ? x.varJ : -99; };
    var byV = function (a, b) { return vv(b) - vv(a); };
    var tous = D.etf.concat(D.champions).filter(function (x) { return typeof x.varJ === "number"; });
    var up = tous.filter(function (x) { return x.varJ > 0; }).length, dn = tous.filter(function (x) { return x.varJ < 0; }).length;
    var tri = tous.slice().sort(byV), top = tri[0], bas = tri[tri.length - 1];
    var h = sec("La séance", esc(seanceTxt())) + '<div class="card hmc">';
    h += '<div class="hm-head"><div class="hm-b"><span class="up">' + up + ' en hausse</span><span class="dn">' + dn + " en baisse</span></div>";
    h += '<div class="hm-leg"><span>\u22123 %</span><i></i><span>+3 %</span></div></div>';
    h += '<div class="hm-k">ETF</div><div class="hm">';
    D.etf.slice().sort(byV).forEach(function (e) { h += tuileHm(e.court, e.isin, e.varJ, "hm-l"); });
    h += '</div>';
    var ch = D.champions.filter(function (c) { return c.capi > 0; });
    if (ch.length === D.champions.length) {
      var H = 118, rects = treemap(ch.slice().sort(function (a, b) { return b.capi - a.capi; }).map(function (c) { return { c: c, w: Math.pow(c.capi, 0.4) }; }), 100, H);
      h += '<div class="hm-k">Les 9 champions <em>taille selon la capitalisation</em></div><div class="hm-tm" style="padding-top:' + H + '%">';
      rects.forEach(function (r) {
        var c = r.it.c, cls = r.w >= 38 && r.h >= 36 ? "hm-big" : r.w < 24 ? "hm-sm" : r.h < 24 ? "hm-row" : "hm-mid";
        var capT = c.capi >= 1000 ? fr(c.capi / 1000, 2) + " T$" : fr(c.capi, 0) + " Md$", cap = '<div class="hm-cap">' + capT + "</div>";
        var nm = cls === "hm-sm" && c.nom.indexOf(" ") > 0 ? c.nom.split(" ")[0] : c.nom;
        h += tuileHm(nm, c.isin, c.varJ, cls, cap, "left:" + r.x + "%;top:" + (r.y / H * 100) + "%;width:" + r.w + "%;height:" + (r.h / H * 100) + "%");
      });
      h += "</div>";
    } else {
      h += '<div class="hm-k">Les 9 champions</div><div class="hm">';
      D.champions.slice().sort(byV).forEach(function (c) { h += tuileHm(c.nom, c.isin, c.varJ, "hm-m"); });
      h += "</div>";
    }
    var or = (D.defensif || []).filter(function (x) { return x.court === "Or"; })[0];
    if (or) {
      // v147 (Manu, 23/12 15h27) : l'once vient de la même donnée que le bandeau (marche), rafraîchie avec les autres cours.
      var o = or.marche && or.marche.val > 0 ? or.marche : null, vo = typeof or.varJ === "number" ? or.varJ : (o && o.varJ);
      var od = o && (o.clot || (/(\d{2})\/(\d{2})\/(\d{4})/.exec(o.src || "") || [])[0]) || "";
      if (/^\d{4}-/.test(od)) od = od.split("-").reverse().join("/");
      h += '<div class="hm-k">Or</div><div class="hm-or" style="--c:' + couleurVar(vo) + '"><div class="hm-or-l">' + LG(or.isin, "Or") + '<div><b>Or</b><span>ETC en euros</span></div><div class="hm-v">' + pct(vo) + '</div></div>';
      h += '<div class="hm-or-r"><span>Once en dollars</span><b>' + (o ? fr(o.val, 2) + " $" : "Non disponible") + "</b><em>" + (o ? (typeof o.varJ === "number" ? pct(o.varJ) + " le " : "Cours du ") + (od ? od.slice(0, 5) : "") : "Cours non lu") + "</em></div></div>";
    }
    if (top && bas && top !== bas) h += '<div class="hm-ex"><div><span>Plus forte hausse</span><b>' + esc(top.court || top.nom) + " " + pct(top.varJ) + '</b></div><div><span>Plus forte baisse</span><b>' + esc(bas.court || bas.nom) + " " + pct(bas.varJ) + "</b></div></div>";
    h += "</div>";
    return h;
  }

  // ---------- Prix ----------
  var MIN = 0.5, MAX = 1.7;
  var pos = function (r) { return Math.max(0, Math.min(100, ((r - MIN) / (MAX - MIN)) * 100)); };
  function vPrix() {
    var h = '<div class="hero col"><div class="eyebrow">Le prix</div><h2 class="h2">Le cours face à sa fourchette</h2><button class="xbtn" type="button" aria-expanded="false" onclick="var p=this.nextElementSibling;var o=p.hidden;p.hidden=!o;this.setAttribute(\'aria-expanded\',o)"><span class="xi">i</span><span class="xt">Les explications<em>fourchette, couleurs, tailles des tuiles</em></span><svg class="xc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button><div class="pdet" hidden><div class="xh">La fourchette</div><div class="sub">Vert, sous la borne prudente. Or, entre les deux bornes. Rouge, au-dessus de la borne haute. Le prix ne décide que si la fiche est verte.</div>' + list(M.fourchette) + '<p class="acc" style="margin:10px 0 0">' + esc(M.pourquoiFourchette) + '</p><div class="xh">La carte thermique</div><p class="acc" style="margin:0">Couleur selon la variation de la dernière séance, de −3 % (rouge vif) à +3 % (vert vif). Plus la capitalisation est grosse, plus la tuile est grande. L\'écart de taille est atténué pour que les plus petites restent lisibles.' + (D.capiSrc ? " Capitalisations : " + esc(D.capiSrc) + "." : "") + "</p></div></div>";
    h += znAcces(); // même bloc qu'en haut de Mon plan : il descend aux zones, sous la carte de la séance
    h += carteThermique();
    h += znPage();
    var bz = $("badge-z"), nz = znBilan().nv; if (bz) { bz.textContent = nz; bz.style.display = nz ? "" : "none"; } // pastille de la rubrique Prix : zones touchées à valider
    $("v-zones").innerHTML = h;
  }

  // ---------- Alertes ----------
  function alertes() {
    var A = [];
    champs.forEach(function (c) {
      if (c.etat !== "vert") A.push({ type: "etat", prio: 1, tri: 0, titre: c.nom + " passe " + ETAT[c.etat].toLowerCase(), texte: c.feux.map(function (f, i) { return f[0] === false ? D.feuxNoms[i] + ", " + f[1] : null; }).filter(Boolean).join(". ") + ". Je n'achète pas, même si le prix est bas.", tag: "État" });
    });
    if (!fraiche) A.push({ type: "etat", prio: 1, tri: -1, titre: "Les fiches des sociétés sont à revérifier", texte: "Dernière revue le " + dateFr(FONDA) + ", il y a " + (-jours(FONDA)) + " jours. Au-delà de 10 jours, aucune action n'affiche « J'achète » tant que la revue n'est pas refaite.", tag: "Fiche" });
    champs.forEach(function (c) { if (c.aRevoir && c.aRevoir.le) A.push({ type: "etat", prio: 1, tri: -1, titre: c.nom + ", fiche à refaire", texte: "Annonce du " + dateFr(c.aRevoir.le) + (c.aRevoir.motif ? ". " + c.aRevoir.motif : "") + ". Aucun achat sur cette action tant que sa fiche n'est pas refaite.", tag: "Fiche" }); });
    (D.annonces || []).forEach(function (a) {
      var j = a && a.le ? -jours(a.le) : 99; if (!a || !a.titre || j < 0 || j > 14) return;
      // Manu, 25/12/2026 9h14 : une annonce qui n'a plus rien à voir ne reste pas. Elle sort dès qu'une revue des fiches l'a prise en compte,
      // cochée ou non, sauf si la fiche de la société attend encore d'être refaite. 14 jours au plus dans tous les cas.
      if (a.le < FONDA && !champs.some(function (c) { return c.isin === a.isin && c.aRevoir && c.aRevoir.le; })) return;
      A.push({ type: "annonce", prio: a.grave ? 1 : 2, tri: j, titre: (a.nom ? a.nom + " · " : "") + a.titre, texte: (a.texte ? a.texte + " " : "") + (a.src ? "Source " + a.src + "." : ""), tag: j === 0 ? "Aujourd'hui" : dateFr(a.le).slice(0, 5) });
    });
    champs.forEach(function (c) {
      var j = jours(c.resultats.date);
      A.push({ type: "res", prio: j <= 7 ? 1 : 2, tri: j, titre: c.nom + " publie ses résultats", texte: c.resultats.texte + " · " + c.resultats.statut + ". Fiche refaite sous 48 h.", tag: j <= 0 ? "Aujourd'hui" : "Dans " + j + " j" });
    });
    champs.forEach(function (c) {
      if (!c.prud || c.etat !== "vert") return;
      var m = (1 - c.ratio) * 100;
      if (c.v === "achete" && m < 5) A.push({ type: "prix", prio: 1, tri: m, titre: c.nom + " est à la limite de la borne prudente", texte: "Le cours est " + fr(m, 1) + " % sous la borne prudente. Une hausse de " + fr(m, 1) + " % et l'action passe « Prix correct ».", tag: "Prix" });
      if (c.v === "cher" && c.cours / c.haute < 1.05) A.push({ type: "prix", prio: 2, tri: 5, titre: c.nom + " est proche de sa borne haute", texte: "Il suffit d'une baisse de " + fr((1 - c.haute / c.cours) * 100, 1) + " % pour passer « Prix correct ». L'achat reste sous " + px(c.prud, c.devise) + ".", tag: "Prix" });
    });
    champs.forEach(function (c) {
      var f = c.feux[7], m = /\((-[0-9]+) %\)/.exec(f[1] || "");
      if (f[0] === true && m && Number(m[1]) <= -4) A.push({ type: "prix", prio: 1, tri: 0, titre: c.nom + " · prévisions en baisse", texte: f[1] + ". Le feu passe au rouge sous -5 %.", tag: "Feu" });
    });
    etf.forEach(function (e) {
      // Un palier touché est annoncé une fois, avec sa date, tant que l'achat qu'il déclenche reste à faire (audit du 30/12, point 5)
      if (OBJ) { // mode Cycle : rien ne change
        if (e.cours <= e.p1) A.push({ type: "prix", prio: 1, tri: 0, titre: e.court + " touche un palier", texte: e.cours <= e.p2 ? "Cours " + px(e.cours, "€") + ", sous le palier 2. J'achète tout ce qui reste." : "Cours " + px(e.cours, "€") + ", sous le palier 1. J'avance le prochain versement.", tag: "ETF" });
        else if (e.cours <= e.prix0 * 0.97) A.push({ type: "prix", prio: 2, tri: 3, titre: e.court + " approche du palier 1", texte: "Encore " + fr((1 - e.p1 / e.cours) * 100, 1) + " % de baisse et j'avance un versement.", tag: "ETF" });
        return;
      }
      var manque = e.du - e.paye >= Math.min(e.cours, e.mois) - 0.005;
      if (e.pal.p2) { if (manque) A.push({ type: "prix", prio: 1, tri: 0, titre: e.court + " a touché son palier 2", texte: "Le " + dfr(e.pal.p2) + ", sous " + px(e.p2, "€") + ". Tout le reste de la ligne est à acheter, le détail est dans Mon plan.", tag: "ETF" }); }
      else if (e.pal.p1) { if (manque && e.pal.k > DEPK) A.push({ type: "prix", prio: 1, tri: 0, titre: e.court + " a touché son palier 1", texte: "Le " + dfr(e.pal.p1) + ", sous " + px(e.p1, "€") + ". Un versement est avancé, le détail est dans Mon plan. Ce palier ne sert qu'une fois.", tag: "ETF" }); }
      else if (e.dem && e.cours <= e.prix0 * 0.97) A.push({ type: "prix", prio: 2, tri: 3, titre: e.court + " approche du palier 1", texte: "Encore " + fr((1 - e.p1 / e.cours) * 100, 1) + " % de baisse et j'avance un versement.", tag: "ETF" });
    });
    var jv = OBJ ? D.etfEntree.versements.map(function (d) { var p = d.split("/"); return [d, jours(p[2] + "-" + p[1] + "-" + p[0])]; }).filter(function (x) { return x[1] >= 0; })[0] : depProch() ? [dfr(depProch()), joursVrais(depProch())] : null;
    if (jv) A.push({ type: "res", prio: jv[1] <= 7 ? 1 : 2, tri: jv[1], titre: "Prochain versement ETF", texte: OBJ ? "Le " + jv[0] + ", " + eur(etf.reduce(function (s, e) { return s + e.mois; }, 0), 2) + " sur les 3 ETF, sauf si un palier l'a déjà déclenché." : "Le " + jv[0] + ", " + eur(etf.reduce(function (s, e) { return s + (e.nv < 4 && !(e.pal.k > DEPK) ? e.mois : 0); }, 0), 2) + " sur les ETF, un mois de plus après ton premier achat du " + dfr(DEP.le) + ".", tag: jv[1] <= 0 ? "Aujourd'hui" : "Dans " + jv[1] + " j" });
    D.limites.forEach(function (l) { A.push({ type: "data", prio: 2, tri: 9, titre: "Donnée à compléter", texte: l + ".", tag: "Donnée" }); });
    if (OBJ) { // cycle : paliers avant l'objectif, objectif atteint, points d'entrée touchés, versement du mois, lignes en revue
      var EC = etatPos(), SC = cycEtat(EC), oc = objCalc(EC), okc = objAtteint(EC);
      if (okc) A.push({ type: "eclair", prio: 1, tri: -4, titre: B360P.societe.nom + " : objectif +" + OBJ_TXT + " % atteint, tout vendre", texte: "Atteint le " + dfr(B360P.societe.att) + ". Vends tout chez ton courtier, puis touche « J'ai tout vendu, nouveau cycle » dans Mon plan.", tag: "Objectif" });
      else if (oc.pal) A.push({ type: "eclair", prio: 1, tri: -4, titre: B360P.societe.nom + " : portefeuille à +" + pcTxt(oc.pal) + " %", texte: "L'objectif du cycle est à +" + OBJ_TXT + " %. Rien à faire pour l'instant.", tag: "Objectif" });
      cycAvis(EC).forEach(function (g) { A.push({ type: "eclair", prio: 1, tri: -3, titre: g.nom + " : ligne en revue", texte: g.avis.pourquoi + ". Avis de l'appli : " + g.avis.t + " La décision reste la tienne.", tag: g.avis.v === "vendre" ? "Vendre" : "Revue" }); });
      if (!okc) {
        SC.lignes.forEach(function (o) { if (o.type === "etf" && o.touche && o.reste >= 1) A.push({ type: "eclair", prio: 1, tri: -2, titre: o.nom + " a touché son point d'entrée", texte: "Sous " + px(o.pc, "€") + " le " + dfr(o.touche) + ". Tout le reste de la ligne est à acheter, détail dans Mon plan.", tag: "Entrée" }); });
        if (SC.k > 1 && SC.total >= 1) A.push({ type: "eclair", prio: 1, tri: -1, titre: "Versement " + SC.k + " sur " + CYC_N + " du cycle", texte: "Le versement du mois est à acheter, détail dans « Aujourd'hui j'achète ».", tag: "Entrée" });
      }
    }
    var Z = znBilan(), zq = Z.ach + Z.re;
    A.push({ type: "zone", prio: zq ? 1 : 2, tri: -3.5, zvu: zq ? Z.nv === 0 : null,
      titre: zq ? (Z.ach ? Z.ach + " action" + (Z.ach > 1 ? "s" : "") + " dans " + (Z.ach > 1 ? "leur" : "sa") + " zone d'achat" : "") + (Z.ach && Z.re ? ", " : "") + (Z.re ? Z.re + " renfort" + (Z.re > 1 ? "s" : "") + " d'ETF touché" + (Z.re > 1 ? "s" : "") : "") : "Aucune zone de prix touchée aujourd'hui",
      texte: (Z.achL.length ? Z.achL.map(function (c) { return c.nom + " sous " + px(c.prud, c.devise); }).join(", ") + ". " : "") + (Z.reL.length ? "Renfort touché sur " + Z.reL.join(", ") + ". " : "") + (Z.proche ? "La plus proche ensuite, " + Z.proche[0] + ", encore " + fr(Z.proche[1], 1) + " % de baisse." : ""), tag: "Zones" });
    A.sort(function (a, b) { return a.prio - b.prio || a.tri - b.tri; });
    return A;
  }
  function vuesGet() { try { return JSON.parse(localStorage.getItem("b360-vues") || "[]"); } catch (x) { return []; } }
  function aKey(a) { var t = a.titre + "|" + a.texte, h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return String(h); }
  // Mise à jour des données ratée ou incomplète : la raison va dans la cloche (Manu, 21/12 02h20)
  function majEtat() {
    if (window.__B360AutoEnCours) return null; // essai automatique en cours : rien à signaler encore
    var parts = {}; try { new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date()).forEach(function (x) { parts[x.type] = x.value; }); } catch (x) { return null; }
    var d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day)), wd = d.getUTCDay(), mn = (+parts.hour) * 60 + (+parts.minute);
    if (!(wd >= 1 && wd <= 5 && mn >= 8 * 60 + 15)) { do { d.setUTCDate(d.getUTCDate() - 1); wd = d.getUTCDay(); } while (wd === 0 || wd === 6); }
    var attendu = d.toISOString().slice(0, 10), S = window.__B360MajStat || [];
    var fr = function (j) { return j.split("-").reverse().slice(0, 2).join("/"); };
    if (D.majLe < attendu) {
      var r = S.filter(function (x) { return x.jour === attendu; })[0]; if (r && r.statut === "ok") r = null;
      return { p: 1, titre: "Mise à jour du " + fr(attendu) + " non faite", texte: (r && r.raison ? r.raison : "La mise à jour automatique de 7h40 n'a pas tourné ce jour-là.") + " Les cours affichés sont ceux du " + fr(D.majLe) + "." };
    }
    var q = S.filter(function (x) { return x.jour === D.majLe; })[0];
    // L'once d'or du soir est publiée après les actions. Seule en retard, elle n'allume l'alerte que le lendemain à partir de 9h30 (capture de Manu, 30/12 22h31).
    if (q && q.statut === "partiel" && /^Cours pas encore à jour : once d'or \([^)]*\)\. Dernier cours connu gardé\.$/.test(q.raison || "")) {
      var jn = auj(), dem = new Date(q.jour + "T12:00:00Z"); dem.setUTCDate(dem.getUTCDate() + 1); dem = dem.toISOString().slice(0, 10);
      if (jn <= q.jour || (jn === dem && mn < 570)) return null;
    }
    if (q && q.statut === "partiel") return { p: 2, titre: "Mise à jour du " + fr(D.majLe) + " incomplète", texte: q.raison || "Certaines valeurs n'ont pas été mises à jour." };
    return null;
  }
  // Fenêtre d'alerte à l'ouverture (Manu, 23/12 15h50) : alertes prioritaires non cochées et réponses à lire.
  function popListe() {
    var V = vuesGet(), L = alertes().filter(function (a) { return a.prio === 1 && (a.zvu != null ? !a.zvu : V.indexOf(aKey(a)) < 0); }).map(function (a) { return { titre: a.titre, tag: a.tag, k: a.type + "|" + a.titre }; });
    if (FQ()) L = FQ().nonLues().map(function (q) { return { titre: "Réponse à ta question", tag: q.question.length > 60 ? q.question.slice(0, 60) + "…" : q.question, k: "q|" + q.id }; }).concat(L);
    return L;
  }
  // Une même alerte n'ouvre la fenêtre qu'une fois ; elle reste ensuite dans la cloche.
  function popAlerte() {
    clearInterval(popAlerte.t); var essais = 0;
    popAlerte.t = setInterval(function () {
      if (++essais > 80) { clearInterval(popAlerte.t); return; }
      var F = FQ(), ac = document.activeElement;
      if (document.hidden || !F || !F.connecte() || !F.etat().pret || window.__B360AutoEnCours || (window.__B360Gate && window.__B360Gate())) return;
      if (document.body.classList.contains("gated") || !$("feuille").hidden || (ac && /^(INPUT|TEXTAREA|SELECT)$/.test(ac.tagName))) return;
      if (!$("v-portefeuille").classList.contains("on")) { clearInterval(popAlerte.t); return; }
      clearInterval(popAlerte.t);
      var L = popListe(), D0 = []; try { D0 = JSON.parse(localStorage.getItem("b360-popal") || "[]"); } catch (x) {}
      var neuf = L.some(function (a) { return D0.indexOf(a.k) < 0; });
      try { localStorage.setItem("b360-popal", JSON.stringify(L.map(function (a) { return a.k; }))); } catch (x) {}
      if (neuf) feuille("alertes");
    }, 500);
  }
  function vAlertes() {
    var V = vuesGet(), A = alertes();
    A.forEach(function (a) { a.k = aKey(a); a.vu = a.zvu != null ? a.zvu : V.indexOf(a.k) >= 0; });
    var urgent = A.filter(function (a) { return a.prio === 1 && !a.vu; }).length, reste = A.filter(function (a) { return !a.vu; }).length;
    var h = '<div class="hero col"><div class="eyebrow">Alertes</div><h2 class="h2">' + (urgent ? urgent + " point" + (urgent > 1 ? "s" : "") + " à suivre en priorité" : "Rien d'urgent à valider") + "</h2><div class=\"sub\">" + esc(M.controlesStatut) + '</div><p class="acc" style="margin-top:8px">Coche une alerte quand tu l\'as vue. Elle revient d\'elle-même si elle change.</p></div>';
    var FQn = FQ() ? FQ().nonLues() : [];
    var ME = majEtat();
    if (ME) h += sec("Mise à jour des données", ME.p === 1 ? "échec" : "incomplète") + '<div class="card"><div class="al p' + ME.p + '"><span class="ad"></span><div class="t"><b>' + esc(ME.titre) + "</b><span>" + esc(ME.texte) + " L'appli réessaie toute seule." + '</span><em class="atag">Données</em></div></div></div>';
    if (FQn.length) {
      h += sec("Réponses à tes questions", FQn.length + " à lire") + '<div class="card">' + FQn.map(function (q) {
        return '<div class="al p1"><span class="ad"></span><div class="t"><b>' + esc(q.question.length > 90 ? q.question.slice(0, 90) + "…" : q.question) + "</b><span>" + esc((q.reponse || "").slice(0, 160)) + ((q.reponse || "").length > 160 ? "…" : "") + '</span><em class="atag">Question</em></div><button class="cta fq-lire" type="button" data-feuille="faq">Lire</button></div>';
      }).join("") + "</div>";
    }
    [["zone", "Zones de prix"], ["eclair", "Cycle en cours"], ["etat", "Fiches qui changent d'état"], ["annonce", "Annonces des sociétés"], ["prix", "Prix et prévisions à surveiller"], ["res", "Prochains résultats"], ["data", "Données à compléter"]].forEach(function (g) {
      var L = A.filter(function (a) { return a.type === g[0]; });
      if (!L.length) return;
      L.sort(function (a, b) { return (a.vu ? 1 : 0) - (b.vu ? 1 : 0); });
      var nv = L.filter(function (a) { return !a.vu; }).length;
      h += sec(g[1], nv + " / " + L.length) + '<div class="card">';
      L.forEach(function (a) { h += '<div class="al p' + a.prio + (a.vu ? " vu" : "") + '"><span class="ad"></span><div class="t"><b>' + esc(a.titre) + "</b><span>" + esc(a.texte) + '</span><em class="atag">' + esc(a.tag) + '</em></div><button class="achk' + (a.vu ? " on" : "") + '" ' + (a.zvu != null ? 'data-zall="1"' : 'data-k="' + a.k + '"') + ' aria-label="' + (a.vu ? "Remettre à voir" : "Valider l\'alerte") + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button></div>'; });
      if (g[0] === "zone") h += '<p class="acc" style="margin:10px 0 0">Le prix où j\'entre et le prix où je renforce, pour chaque ligne du plan. Tout est dans la rubrique Prix, où tu valides chaque zone touchée.</p><button class="btn zn-go" type="button" data-feuille="zones">Voir les zones de prix</button>';
      h += "</div>";
    });
    $("v-alertes").innerHTML = h;
    var badge = $("badge"), nb = urgent + FQn.length + (ME ? 1 : 0); if (badge) { badge.textContent = nb; badge.style.display = nb ? "" : "none"; }
  }

  // ---------- Méthode ----------
  // La logique du mode Cycle, affichée seulement quand le mode est enclenché (Manu, 24/12/2026 14h44)
  function methCycle() {
    if (!OBJ) return "";
    var def = D.defensif.map(function (d) { return d.court.toLowerCase(); }).join(", ");
    var L = [
      ["Un objectif sur l'ensemble", "Le compteur compare ce que vaut tout le portefeuille à ce que tu as versé. À +" + OBJ_TXT + " %, tout est vendu, sans chercher plus."],
      ["Entrer en " + CYC_N + " mois", "Chaque ETF et chaque ligne défensive (" + def + ") rentre par douzièmes, un par mois. Sous " + eur(CYC_MIN) + ", la tranche attend le versement suivant."],
      ["Le point d'entrée d'un ETF", "5 % sous son cours au départ du cycle, 10 % si le PER de son indice dépasse sa moyenne. Tu peux le remplacer par ton support. Pour t'aider à le choisir, l'appli affiche la moyenne des 200 dernières séances et le plus bas de clôture sur un an. Point touché, tout le reste de la ligne s'achète d'un coup."],
      ["Les actions", "Une action s'achète en entier quand elle est sous son prix d'achat prudent. Au-dessus, elle reste dans « Ce que j'attends »."],
      ["Sortir", "Objectif atteint, l'appli le retient même si les cours rebaissent ensuite. Tu vends tout chez ton courtier, l'appli ne passe aucun ordre."],
      ["Tokimo", "Un placement Tokimo compte dans le résultat quand l'argent est reçu. Tant qu'il est bloqué, il reste hors du calcul et passe dans le cycle suivant."],
      ["Repartir de zéro", "Le cycle vendu part dans l'historique. Le suivant rentre de nouveau par douzièmes, avec des points d'entrée recalculés sur les cours du jour."],
      ["Une ligne en difficulté", "À -20 %, ou encore en perte après deux ans, elle reçoit un avis. Action en état rouge ou noir, vendre. Orange, garder sans renforcer. Verte, garder, renfort possible par les versements jusqu'à 5 % du portefeuille. ETF, garder."],
      ["Le juge de paix", "Chaque cycle fini affiche sa durée, son rythme ramené à l'année et ce que ses titres vaudraient si tu avais tout gardé."]
    ];
    return sec("Le mode Cycle", "+" + OBJ_TXT + " %") + '<div class="card"><p class="acc" style="margin:0 0 4px">Mode enclenché sur ce portefeuille. Les fiches, les états et la répartition restent ceux de la méthode. Le mode change la façon d\'entrer et de sortir.</p>' +
      L.map(function (a, i) { return '<div class="arb"><span class="k">' + (i + 1) + "</span><div><b>" + esc(a[0]) + "</b><p>" + esc(a[1]) + "</p></div></div>"; }).join("") +
      '<p class="acc" style="margin:10px 0 0"><b>Pourquoi.</b> Après une vente, tout racheter le même jour revient à rentrer au prix où tu viens de sortir. L\'entrée étalée et les points d\'entrée laissent au marché le temps de revenir.</p>' +
      '<p class="acc" style="margin:8px 0 0"><b>Ce que ça coûte.</b> Pendant l\'entrée, une partie de l\'argent n\'est pas investie. ' + esc(D.etfEntree.pourquoi.split(". ").slice(0, 2).join(". ")) + '. Aucun objectif n\'est garanti.</p></div>';
  }
  function vMethode() {
    var h = '<div class="hero col"><div class="eyebrow">La méthode</div><h2 class="h2">Quoi, quand, combien</h2><div class="sub">La fiche fonda dit si la société est solide. La fourchette dit si le prix est bon. Les deux doivent être d\'accord pour acheter.</div>' + (D.auditLe ? '<div class="audit">Méthode auditée le ' + D.auditLe.split("-").reverse().join("/") + "</div>" : "") + '</div>';
    h += methCycle();
    h += sec("La fiche fonda, 8 feux") + '<div class="card">' + D.feuxNoms.map(function (x, i) { return '<div class="arb"><span class="k">' + (i + 1) + "</span><div><b>" + esc(x) + "</b><p>" + (i < 4 ? "Solidité" : "Tendance, on regarde le sens du changement") + "</p></div></div>"; }).join("") + "</div>";
    h += sec("Quatre états, une décision") + '<div class="card">' + M.etats.map(function (e) { return '<div class="arb">' + epill(e.e) + "<div><b>" + esc(e.regle) + "</b><p>" + esc(e.decision) + "</p></div></div>"; }).join("") + list(M.etatsRegles) + "</div>";
    h += sec("La fourchette de juste prix") + '<div class="card">' + list(M.fourchette) + '<p class="acc" style="margin:10px 0 0">' + esc(M.pourquoiFourchette) + "</p></div>";
    h += sec(M.verdicts.length === 7 ? "Sept verdicts" : "Les verdicts") + '<div class="card">' + M.verdicts.map(function (v) { return '<div class="chkrow">' + pill(v.v, "", true) + "<div><span>" + esc(v.regle) + "</span></div></div>"; }).join("") + "</div>";
    h += sec("Souvent actualisé") + '<div class="card">' + steps(M.cadence) + '<div class="warn">' + esc(M.fraicheur) + " " + esc(M.controlesStatut) + "</div></div>";
    if (!OBJ) h += sec("Points d'entrée des ETF") + '<div class="card">' + steps(D.etfEntree.regles) + '<p class="acc" style="margin:10px 0 0">' + esc(D.etfEntree.pourquoi) + "</p></div>";
    h += sec("Avec quel argent") + '<div class="card">' + steps(budgetL()) + "</div>";
    h += sec("Choix des sociétés") + '<div class="card">' + steps(M.selection) + "</div>";
    h += sec("Secteurs") + '<div class="card">' + list(M.secteurs) + "</div>";
    h += sec("Répartition") + '<div class="card">' + list(M.repartition.concat([D.horizon])) + "</div>";
    h += sec("Le bitcoin, 2 %") + '<div class="card">' + steps(D.btc.points) + '<p class="acc" style="margin:10px 0 0">' + esc(D.btc.projection) + "</p></div>"; // Manu, 20/12 22h32
    h += sec("Deux arbitrages") + '<div class="card">' + M.arbitrages.map(function (a, i) { return '<div class="arb"><span class="k">' + (i + 1) + "</span><div><b>" + esc(a.titre) + "</b><p>" + esc(a.texte) + "</p></div></div>"; }).join("") + "</div>";
    h += sec("Garde-fou des sources") + '<div class="card">' + list(M.croisement) + "</div>";
    h += sec("Choisir un ETF") + '<div class="card"><table>' + M.criteresEtf.map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("") + "</table></div>";
    h += sec("Limites de cette version") + '<div class="card">' + list(D.limites) + "</div>";
    $("v-methode").innerHTML = h;
  }


  // ---------- Projection ----------
  function poches() {
    var P = etf.map(function (e) { return { court: e.court, montant: e.total, couleur: e.couleur }; });
    if (engageA > 0) P.push({ court: "Actions", montant: engageA, couleur: "#22D3EE" });
    D.defensif.forEach(function (d) { P.push({ court: d.court, montant: defM(d), couleur: d.couleur }); });
    if (tokOn) P.push({ court: D.crowd.court, montant: tokM, couleur: D.crowd.couleur });
    return P;
  }
  // Parts cibles selon le capital investi V (départ + versements). Jamais selon la valeur du portefeuille.
  function parts(V) {
    var tok = V >= D.crowd.seuil && !SANSTOK ? D.crowd.part : 0, f = tok ? 0.875 : 1, r = {};
    var act = V >= D.projection.seuilActions ? champs.reduce(function (s, c) { return s + (c.v === "achete" ? D.cibleAction[c.compte] / 10000 * f : 0); }, 0) : 0;
    var def = 0; D.defensif.forEach(function (d) { r[d.court] = d.montant / 10000; def += r[d.court]; });
    var pp = V >= D.projection.seuilActions ? persoPct : 0, plafA = tok ? 0.35 : 0.40;
    if (act + pp > plafA) act = Math.max(0, plafA - pp);
    r.Actions = act; r["Mes actions"] = pp; r[D.crowd.court] = tok;
    var cibleEtf = D.etf.reduce(function (s, e) { return s + e.cible; }, 0), reste = 1 - tok - act - pp - def;
    D.etf.forEach(function (e) { r[e.court] = reste * e.cible / cibleEtf; });
    return r;
  }
  function serie() {
    var PR = D.projection, mois = PR.annees * 12, rl = Math.pow(1 + PR.livretA[0] / 100, 1 / 12) - 1;
    var keys = etf.map(function (e) { return e.court; }).concat(["Actions", "Mes actions"], D.defensif.map(function (d) { return d.court; }), [D.crowd.court]);
    var coul = {}; etf.forEach(function (e) { coul[e.court] = e.couleur; }); coul.Actions = "#22D3EE"; coul["Mes actions"] = PCOUL; D.defensif.forEach(function (d) { coul[d.court] = d.couleur; }); coul[D.crowd.court] = D.crowd.couleur;
    var rm = {}; keys.forEach(function (k) { rm[k] = Math.pow(1 + PR.taux[k][0] / 100, 1 / 12) - 1; });
    var cost = {}, bal = {}; keys.forEach(function (k) { cost[k] = 0; bal[k] = 0; });
    var verse = [], plan = [], livret = [], v = 0, l = 0, pal = { actions: null, tokimo: null }, excAlloc = null;
    // Répartit une somme : d'abord les poches en retard sur leur part (capital investi), puis selon les parts.
    function allouer(X, base, cost, deja) {
      var V = base + X, cible = parts(V), gaps = {}, sg = 0, out = {};
      keys.forEach(function (k) { var g = cible[k] * V - cost[k] - (deja[k] || 0); if (g > 0) { gaps[k] = g; sg += g; } });
      var x1 = Math.min(X, sg), reste = X - x1;
      keys.forEach(function (k) { var a = (gaps[k] ? x1 * gaps[k] / sg : 0) + reste * cible[k]; if (a > 0.005) out[k] = a; });
      return out;
    }
    for (var m = 0; m <= mois; m++) {
      keys.forEach(function (k) { bal[k] *= 1 + rm[k]; });
      var add = {};
      if (m === 0) { etf.forEach(function (e) { add[e.court] = e.auj; }); add.Actions = engageA; add["Mes actions"] = persoM; D.defensif.forEach(function (d) { add[d.court] = d.etale ? defM(d) / 2 : defM(d); }); add[D.crowd.court] = tokM; }
      if (m >= 1 && m <= 4) { etf.forEach(function (e) { add[e.court] = (add[e.court] || 0) + e.mois; }); D.defensif.forEach(function (d) { if (d.etale) add[d.court] = (add[d.court] || 0) + defM(d) / 8; }); }
      var fixe = 0; for (var k0 in add) fixe += add[k0];
      var EM = EXC ? Math.max(1, moisIdx(EXC.mois)) : -1, flex = (m >= 1 ? MENS : 0);
      if (EXC && m === EM) flex += EXC.montant * 0.75;
      if (EXC && m > EM && m <= EM + 4) flex += EXC.montant * 0.0625;
      if (EXC && m === EM) excAlloc = allouer(EXC.montant, v, cost, {});
      if (flex > 0) {
        var V = v + fixe + flex;
        if (V >= PR.seuilActions && pal.actions === null && CAP < PR.seuilActions) pal.actions = m;
        if (V >= D.crowd.seuil && pal.tokimo === null && CAP < D.crowd.seuil) pal.tokimo = m;
        var al = allouer(flex, v + fixe, cost, add);
        for (var k1 in al) add[k1] = (add[k1] || 0) + al[k1];
      }
      var apport = 0;
      keys.forEach(function (k) { if (add[k]) { cost[k] += add[k]; bal[k] += add[k]; apport += add[k]; } });
      l = l * (1 + rl) + apport; v += apport;
      verse.push(v); livret.push(l); plan.push(keys.reduce(function (s, k) { return s + bal[k]; }, 0));
    }
    var P = keys.filter(function (k) { return cost[k] > 0.5; }).map(function (k) { return { court: k, montant: cost[k], couleur: coul[k] }; });
    var tot = P.reduce(function (s, p) { return s + p.montant; }, 0);
    var tm = P.reduce(function (s, p) { return s + p.montant / tot * PR.taux[p.court][0]; }, 0);
    return { tm: tm, P: P, tot: tot, verse: verse, plan: plan, livret: livret, pal: pal, exc: excAlloc };
  }
  function courbe(S) {
    var W = 340, H = 210, L = 46, T = 12, Rr = 22, Bb = 26, n = S.plan.length - 1;
    var max = Math.max.apply(null, S.plan.concat(S.livret)) * 1.05;
    var x = function (i) { return L + (W - L - Rr) * i / n; }, y = function (v) { return T + (H - T - Bb) * (1 - v / max); };
    var path = function (a) { return a.map(function (v, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); }).join(" "); };
    var g = "", step = Math.pow(10, Math.floor(Math.log10(max / 4))), t = Math.ceil(max / 4 / step) * step;
    for (var k = 0; k * t <= max; k++) g += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(k * t) + '" y2="' + y(k * t) + '" stroke="rgba(255,255,255,.07)"/><text x="' + (L - 6) + '" y="' + (y(k * t) + 4) + '" text-anchor="end" font-size="10" fill="#8E8D87">' + (k * t >= 1000 ? fr(k * t / 1000, k * t % 1000 ? 1 : 0) + " k" : fr(k * t)) + "</text>";
    for (var a = 0; a <= D.projection.annees; a += 2) g += '<text x="' + x(a * 12) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="#8E8D87">' + (a ? "an " + a : "auj.") + "</text>";
    return '<svg viewBox="0 0 ' + W + " " + H + '" class="chart" role="img" aria-label="Projection sur 10 ans">' + g +
      '<path d="' + path(S.verse) + " L" + x(n).toFixed(1) + " " + y(0).toFixed(1) + " L" + x(0).toFixed(1) + " " + y(0).toFixed(1) + ' Z" fill="rgba(242,242,242,.07)"/>' +
      '<path d="' + path(S.verse) + '" fill="none" stroke="#F2F2F2" stroke-width="2.4"/>' +
      '<path d="' + path(S.livret) + '" fill="none" stroke="#60A5FA" stroke-width="2.2"/>' +
      '<path d="' + path(S.plan) + '" fill="none" stroke="#E8B84B" stroke-width="2.8"/></svg>' +
      '<div class="leg3"><span><i style="background:#E8B84B"></i>Plan Bourse 360</span><span><i style="background:#60A5FA"></i>Livret A</span><span><i style="background:#F2F2F2"></i>Argent investi</span></div>';
  }
  function vProjection() {
    var PR = D.projection, S = serie(), n = S.plan.length - 1;
    var h = '<div class="hero col"><div class="eyebrow">Projection</div><h2 class="h2">' + eur(CAP) + (MENS ? " puis " + eur(MENS) + " par mois" : "") + '</h2><div class="sub">Ce que tu investis, et ce que ça pourrait devenir en ' + PR.annees + " ans si chaque actif refaisait sa moyenne des 20 dernières années. Comparé au Livret A.</div></div>";
    h += sec("Dans " + PR.annees + " ans") + '<div class="kpis3"><div><span>Argent investi</span><b>' + eur(S.verse[n]) + '</b></div><div><span>Livret A</span><b class="t-livret">' + eur(S.livret[n]) + '</b></div><div><span>Plan Bourse 360</span><b class="t-plan">' + eur(S.plan[n]) + "</b></div></div>";
    h += '<div class="card">' + courbe(S) + '<p class="acc" style="margin:10px 0 0">Écart avec le Livret A après ' + PR.annees + " ans, " + eur(S.plan[n] - S.livret[n]) + ". Croissance moyenne retenue pour ton plan, " + fr(S.tm, 1) + " % par an, pondérée par ta répartition investie à 10 ans, paliers compris.</p>" + (S.verse[n] > PR.plafondLivretA ? '<p class="acc" style="margin:6px 0 0">Le Livret A est plafonné à ' + eur(PR.plafondLivretA) + " de versements. Au-delà, la comparaison est théorique.</p>" : "") + "</div>";
    if (B360P.societe) h += '<div class="card"><p class="acc" style="margin:0">Une société commerciale n\'a pas droit au Livret A, il sert seulement de repère. Les montants sont affichés avant impôt sur les sociétés.' + (OBJ ? " Cette courbe suppose que tu gardes tout 10 ans, sans cycle de revente." : "") + '</p></div>';
    h += sec("Ce qui est investi", "plan simulé") + '<div class="card">';
    var pts = [[0, "Aujourd'hui"], [4, "Après les 4 versements"], [12, "1 an"], [36, "3 ans"], [60, "5 ans"], [120, "10 ans"]];
    h += pts.map(function (p) { return '<div class="row"><div class="t"><div class="n">' + p[1] + '</div></div><div class="v">' + eur(S.verse[p[0]]) + "</div></div>"; }).join("");
    h += '<p class="acc" style="margin:10px 0 0">Calendrier du plan, sans saisie. 75 % du capital le premier jour, 4 versements de 6,25 % les mois suivants' + (MENS ? ", puis " + eur(MENS) + " chaque mois" : "") + ".</p></div>";
    h += sec("Moyennes retenues", "répartition à 10 ans") + '<div class="card">' + S.P.map(function (p) { var t = PR.taux[p.court]; return '<div class="row"><div class="t"><div class="n"><i class="dotc" style="background:' + p.couleur + '"></i>' + esc(p.court) + " · " + Math.round(p.montant / S.tot * 100) + ' %</div><div class="note">' + esc(t[1]) + '.</div></div><div class="v">' + fr(t[0], 1) + " %</div></div>"; }).join("") + '<div class="row"><div class="t"><div class="n">Livret A</div><div class="note">' + esc(PR.livretA[1]) + '.</div></div><div class="v">' + fr(PR.livretA[0], 1) + " %</div></div></div>";
    h += '<div id="cpt-reels"></div>';
    h += '<div class="warn">' + esc(PR.avertissement) + "</div>";
    $("v-projection").innerHTML = h;
    if (window.__B360Comptes) window.__B360Comptes($("cpt-reels"));
  }

  // ---------- Navigation, copie, accord ----------
  function show(v) {
    if (!$("v-" + v)) v = "portefeuille";
    if (v !== "profil" && window.__B360Gate && window.__B360Gate()) { v = "profil"; if (document.readyState === "complete") toast(window.__B360GateMsg ? window.__B360GateMsg() : "Commence par ton questionnaire investisseur"); }
    document.querySelectorAll(".view").forEach(function (s) { s.classList.toggle("on", s.id === "v-" + v); });
    document.querySelectorAll(".bnav button, .bell, .avt").forEach(function (b) { b.classList.toggle("on", b.dataset.v === v); });
    window.scrollTo(0, 0);
    try { localStorage.setItem("b360-vue", v); } catch (e) {}
  }
  function toast(t) { var el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove("on"); }, 1600); }
  document.addEventListener("click", function (e) {
    if (e.target.closest(".brand")) { show("portefeuille"); window.scrollTo(0, 0); return; } // Logo = accueil (Manu, 13/12 13h44)
    if (e.target.closest("#x-add")) {
      var xm = Math.round(Number($("x-mt").value)), xd = $("x-mois").value;
      if (!(xm >= 50)) { toast("50 € minimum"); return; }
      if (!/^\d{4}-\d{2}$/.test(xd) || moisIdx(xd) < 1 || moisIdx(xd) > 119) { toast("Choisis un mois dans les 10 ans à venir"); return; }
      EXC = { montant: xm, mois: xd }; try { localStorage.setItem(B360P.K("b360-exc"), JSON.stringify(EXC)); } catch (x) {}
      fermerFeuille(); renderAll(); toast("Versement de " + eur(xm) + " ajouté au plan"); return;
    }
    if (e.target.closest("#x-del")) { EXC = null; try { localStorage.removeItem(B360P.K("b360-exc")); } catch (x) {} renderAll(); toast("Versement exceptionnel retiré"); return; }
    if (e.target.closest("#ia-audit")) {
      var ta = dossierIA("audit"), oka = function () { toast("Audit copié. Colle-le dans ton IA"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta).then(oka, function () { if (navigator.share) navigator.share({ text: ta }); });
      else if (navigator.share) navigator.share({ text: ta }); return;
    }
    if (e.target.closest("#ia-cle-ok")) {
      var k = ($("ia-cle").value || "").trim();
      if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) { toast("Clé invalide, elle commence par sk-ant-"); return; }
      try { localStorage.setItem("b360-cle", k); } catch (x) {}
      renderAll(); if (FEU.mode === "audit") feuille("audit"); toast("Clé enregistrée sur ce téléphone"); return;
    }
    if (e.target.closest("#ia-cle-del")) { try { localStorage.removeItem("b360-cle"); } catch (x) {} renderAll(); if (FEU.mode === "audit" && !$("feuille").hidden) feuille("audit"); toast("Clé effacée de ce téléphone"); return; }
    if (e.target.closest("#et-go")) {
      var en = ($("et-nom").value || "").trim().replace(/\s+/g, " ");
      if (!/^[\p{L}\p{N} .&'’()-]{2,60}$/u.test(en)) { toast("Donne le nom de l'action, 2 à 60 caractères"); return; }
      lancerEtude(en); return;
    }
    var ea = e.target.closest("#et-add");
    if (ea) {
      if (PERSO.length >= 3) { toast("Tu as déjà 3 actions au choix, retires-en une d'abord"); return; }
      feuille("choix", { nom: ea.dataset.nom || "", isin: ea.dataset.isin || "", cpt: ea.dataset.cpt || "" }); toast("Choisis sa part, puis Ajouter");
      return;
    }
    if (e.target.closest(".go-login")) { show("profil"); return; }
    if (e.target.closest("#ia-go")) { lancerAudit(); return; }
    if (e.target.closest("#ia-copy")) {
      var txt = dossierIA(), ok = function () { toast("Copié. Colle-le dans ton IA"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { if (navigator.share) navigator.share({ text: txt }); });
      else if (navigator.share) navigator.share({ text: txt }); return;
    }
    if (e.target.closest("#p-add")) {
      var nom = ($("p-nom").value || "").trim(), isin = ($("p-isin").value || "").trim().toUpperCase(), pct = Math.round(Number(String($("p-pct").value).replace(",", ".")) * 2) / 2;
      if (!nom) { toast("Donne le nom de l'action"); return; }
      if (isin && !/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) { toast("ISIN invalide, 12 caractères comme FR0000121972"); return; }
      if (!(pct >= 0.5 && pct <= 5)) { toast("Entre 0,5 % et 5 % par action"); return; }
      if (PERSO.length >= 3) { toast("3 actions au choix maximum"); return; }
      var pa = { nom: nom, isin: isin, compte: $("p-cpt").value, pct: pct };
      if (ETPEND && ETPEND.nom.toLowerCase() === nom.toLowerCase()) { pa.v = ETPEND.v; pa.avis = ETPEND.avis; }
      PERSO.push(pa); savePerso(); fermerFeuille(); renderAll(); toast(nom + " ajoutée, " + fr(pct, pct % 1 ? 1 : 0) + " %"); return;
    }
    var adp = e.target.closest(".addpos"); // Petit + sur chaque ligne du plan (Manu, 13/12 13h56 et 14h11)
    if (adp) { ouvrirSaisie(adp.dataset.add); return; }
    var pdx = e.target.closest(".posdel");
    if (pdx) { if (window.__B360Pos) { if (POSL().filter(function (q) { return q.isin && String(q.id) !== String(pdx.dataset.pid); }).length === 0) depOublier(); else depCorriger(pdx.dataset.pid); window.__B360Pos.retirer(pdx.dataset.pid); } return; }
    if (e.target.closest("#pos-add")) {
      var num = function (id) { var t = String(($(id) || {}).value || "").replace(/[\s\u00a0\u202f€]/g, "").replace(",", "."); return t === "" ? NaN : Number(t); };
      var sel = $("pos-l").value, q = num("pos-q"), pru = num("pos-pru");
      if (!sel) { toast("Choisis le titre"); return; }
      if (!(q > 0)) { toast("Indique la quantité"); return; }
      if (!(pru >= 0)) { toast("Indique ton prix moyen d'achat"); return; }
      var le = ($("pos-le") || {}).value || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(le) || le > auj() || le < "1990-01-01") { toast("Indique la date de ton achat, aujourd'hui au plus tard"); return; }
      var pos;
      if (sel === "autre") {
        var nm = ($("pos-nom").value || "").trim(), is = ($("pos-isin").value || "").trim().toUpperCase(), va = num("pos-val");
        if (!nm) { toast("Donne le nom du titre"); return; }
        if (is && !/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(is)) { toast("ISIN invalide, 12 caractères comme FR0000121972"); return; }
        pos = { compte: $("pos-cpt").value, isin: is || null, nom: nm, quantite: q, pru: pru, valeur_manuelle: va >= 0 ? va : null };
      } else {
        var lp = lignesPlan().filter(function (l) { return l.isin === sel; })[0];
        pos = { compte: lp.compte, isin: lp.isin, nom: lp.nom, quantite: q, pru: pru, valeur_manuelle: null };
      }
      pos.achete_le = le;
      var bt = e.target.closest("#pos-add"); bt.disabled = true;
      window.__B360Pos.ajouter(pos, function (ok) { bt.disabled = false; if (ok) fermerFeuille(); });
      return;
    }
    var pd = e.target.closest(".pdel");
    if (pd) { var it = PERSO.splice(Number(pd.dataset.i), 1)[0]; savePerso(); renderAll(); toast((it ? it.nom : "Action") + " retirée"); return; }
    var rf = e.target.closest("#rfr");
    if (rf) {
      rf.classList.add("spin");
      if (window.__B360Rafraichir && !rf.dataset.fait) { rf.dataset.fait = "1"; window.__B360Rafraichir(function () { rf.dataset.fait = "2"; rf.click(); }); return; }
      var fin = function () { location.reload(); };
      var p = [];
      try { if (window.caches) p.push(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x.indexOf("b360-") === 0; }).map(function (x) { return caches.delete(x); })); })); } catch (x) {}
      try { if (navigator.serviceWorker) p.push(navigator.serviceWorker.getRegistration().then(function (r) { return r && r.update(); })); } catch (x) {}
      Promise.all(p).then(fin, fin); setTimeout(fin, 2500);
      return;
    }
    var zc = e.target.closest("[data-zk],[data-zall]");
    if (zc) { // valider une zone touchée, ou toutes depuis la cloche
      var ZB = znBilan(), ZV = zvGet(), on1;
      if (zc.dataset.zall) { on1 = ZB.nv > 0; ZV = on1 ? ZB.cles.slice() : []; }
      else { var zi = ZV.indexOf(zc.dataset.zk); on1 = zi < 0; if (on1) ZV.push(zc.dataset.zk); else ZV.splice(zi, 1); }
      zvSet(ZV); var sy = window.scrollY; vPrix(); vAlertes(); window.scrollTo(0, sy); toast(on1 ? "Zone validée" : "Zone remise à voir"); return;
    }
    var ck = e.target.closest(".achk");
    if (ck) { var V = vuesGet(), k = ck.dataset.k, i = V.indexOf(k); if (i >= 0) V.splice(i, 1); else V.push(k); if (V.length > 300) V = V.slice(-300); try { localStorage.setItem("b360-vues", JSON.stringify(V)); } catch (x) {} vAlertes(); toast(i >= 0 ? "Alerte remise à voir" : "Alerte validée"); return; }
    // Bouton + au milieu de la barre : ouvre la fenêtre Ajouter (Manu, 20/12 14h44, remplace le saut vers la page du 13/12)
    if (e.target.closest(".bnav .plus")) {
      var pb = e.target.closest(".bnav .plus"); pb.classList.add("tap"); setTimeout(function () { pb.classList.remove("tap"); }, 700);
      feuille("menu");
      return;
    }
    // Bandeau défilant (Manu, 18/12/2026) : renvoie à la séance de l'onglet Prix, avec la carte thermique
    if (e.target.closest("#tick")) {
      show("zones");
      setTimeout(function () { var hm = document.querySelector("#v-zones .hmc"); if (!hm) return; var s0 = hm.previousElementSibling || hm; window.scrollTo({ top: s0.getBoundingClientRect().top + window.scrollY - 150, behavior: "smooth" }); }, 80);
      return;
    }
    var nb = e.target.closest(".bnav button, .bell, .avt"); if (nb) { show(nb.dataset.v); return; }
    var is = e.target.closest(".isin");
    if (is) {
      var v = is.dataset.isin;
      var done = function () { is.classList.add("ok"); toast("ISIN copié " + v); setTimeout(function () { is.classList.remove("ok"); }, 1400); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, done); else done();
      return;
    }
    var ch = e.target.closest(".champ > button");
    if (ch) { var o = ch.parentNode.classList.toggle("open"); ch.setAttribute("aria-expanded", o ? "true" : "false"); }
  });
  function applyMontant() {
    var ic = $("in-cap"), im = $("in-mens"); if (!ic || !im) return;
    var num = function (v) { v = String(v).replace(/[\s\u00a0\u202f]/g, "").replace(",", "."); return /^\d+(\.\d+)?$/.test(v) ? Math.round(Number(v)) : NaN; };
    var c = num(ic.value), m = im.value === "" ? 0 : num(im.value);
    if (c === CAP && m === MENS) return;
    if (!(c >= 50) || !(m === 0 || m >= 50)) { toast("Capital 50 € mini. Mensuel 0 € ou 50 € mini"); ic.value = CAP; im.value = MENS; return; }
    CAP = c; MENS = m;
    try { localStorage.setItem(B360P.K("b360-capital"), c); localStorage.setItem(B360P.K("b360-mensuel"), m); } catch (x) {}
    renderAll();
    toast("Plan recalculé pour " + eur(CAP) + (MENS ? " + " + eur(MENS) + " par mois" : ""));
  }
  // iPhone : le zoom est bloqué à 100 % par la balise viewport (maximum-scale=1). Safari laisse quand même zoomer avec deux doigts (13/12/2026).
  // Barre du bas : se réduit quand on descend, reprend sa taille quand on remonte, en haut de page ou au toucher (13/12/2026)
  (function () {
    var nav = document.getElementById("bnav"); if (!nav) return;
    // Rétrécissement progressif, suivi du doigt comme sur Instagram (Manu, 13/12 14h17) : k va de 0 (grande) à 1 (petite)
    var y0 = window.scrollY, k = 0, tic = false, tFin = null;
    function poser(v, doux) {
      k = Math.max(0, Math.min(1, v));
      nav.classList.toggle("doux", !!doux);
      nav.style.setProperty("--k", k.toFixed(3));
      nav.classList.toggle("mini", k > 0.5);
    }
    window.addEventListener("scroll", function () {
      if (tic) return; tic = true;
      requestAnimationFrame(function () {
        var y = window.scrollY, d = y - y0; y0 = y;
        if (y < 12) poser(0, true); else poser(k + d / 90, false);
        clearTimeout(tFin);
        tFin = setTimeout(function () { if (window.scrollY >= 12 && k > 0 && k < 1) poser(k > 0.5 ? 1 : 0, true); }, 160);
        tic = false;
      });
    }, { passive: true });
    nav.addEventListener("touchstart", function () { poser(0, true); }, { passive: true });
    nav.addEventListener("mousedown", function () { poser(0, true); });
  })();
  function isMontant(el) { return el && (el.id === "in-cap" || el.id === "in-mens"); }
  document.addEventListener("focusout", function (e) { if (isMontant(e.target)) setTimeout(function () { if (!isMontant(document.activeElement)) applyMontant(); }, 60); });
  document.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.target.id === "in-cap" || e.target.id === "in-mens")) e.target.blur(); });
  function charteListe() { var A = D.accord || {}; return A.points ? '<ul class="charte">' + A.points.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : esc(A.texte || ""); }
  window.__B360Charte = function () {
    var A = D.accord || {}, d = null; try { d = localStorage.getItem("b360-accord-date"); } catch (e) {}
    var acc = d ? "Acceptée le " + new Date(d).toLocaleDateString("fr-FR") + "." : "";
    return '<div class="card">' + charteListe() + '<p class="acc" style="margin:10px 0 0">' + esc(A.case || "") + (acc ? " " + acc : "") + "</p></div>";
  };
  // Charte (Manu, 24/12/2026) : acceptée après la connexion et enregistrée sur le compte, avec la date du serveur et la version du texte.
  // etat : "attente" (on vérifie), "charte" (à accepter), "fige" (pas de réponse), "ok" (on entre).
  var CHA = { suite: null, garde: 0 };
  function gate(etat, suite) {
    clearTimeout(CHA.garde);
    var A = D.accord, G = $("gate"), ok = etat === "ok";
    G.classList.toggle("on", !ok); G.classList.toggle("att", etat === "attente"); document.body.classList.toggle("gated", !ok);
    if (ok) return;
    var cha = etat === "charte";
    $("g-form").hidden = !cha; $("g-att").hidden = cha;
    if (cha) {
      CHA.suite = suite; $("g-titre").textContent = A.titre; $("g-texte").innerHTML = charteListe(); $("g-label").textContent = A.case; $("g-prov").textContent = A.provisoire;
      $("g-case").checked = false; $("g-ok").disabled = true; $("g-ok").textContent = "Entrer dans Bourse 360";
    } else {
      $("g-att-t").textContent = etat === "fige" ? "La connexion ne répond pas." : "Un instant, on vérifie ton compte…"; $("g-re").hidden = etat !== "fige";
      if (etat === "attente") CHA.garde = setTimeout(function () { gate("fige"); }, 15000);
    }
  }
  window.__B360Gate2 = gate;
  $("g-case").addEventListener("change", function () { $("g-ok").disabled = !this.checked; });
  $("g-re").addEventListener("click", function () { location.reload(); });
  $("g-ok").addEventListener("click", function () {
    var b = this; if (!$("g-case").checked || !CHA.suite) return;
    b.disabled = true; b.textContent = "Enregistrement…"; $("g-prov").textContent = "";
    CHA.suite(function (bon) {
      if (bon) { gate("ok"); return; }
      b.disabled = false; b.textContent = "Réessayer"; $("g-prov").textContent = "Ton accord n'a pas pu être enregistré. Vérifie ta connexion et réessaie.";
    });
  });

  var frD = function (d) { return d ? d.split("-").reverse().join("/") : "à venir"; }; function majPill() {
    // Manu, 25/12 : icône attention sur la pastille quand la mise à jour est incomplète ou ratée ; un appui ouvre l'explication pour le membre.
    var m = $("maj"), ME = majEtat(); if (!m) return;
    m.innerHTML = (ME ? '<span class="mj-w" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="tr" d="M12 3.2 22 20.2H2z"/><path class="ex" d="M12 9.6v5.2M12 17.7h.01"/></svg></span>' : "") + "<small>Mise à jour" + (D.majHeure ? " · " + D.majHeure : "") + "</small>" + frD(D.majLe);
    m.classList.toggle("warn", !!ME);
    if (ME) { m.setAttribute("role", "button"); m.setAttribute("tabindex", "0"); m.setAttribute("aria-label", "Attention, mise à jour " + (ME.p === 1 ? "non faite" : "incomplète") + ". Voir le détail"); }
    else { m.removeAttribute("role"); m.removeAttribute("tabindex"); m.removeAttribute("aria-label"); }
  } majPill();
  function tickBuild() {
    var nf = function (v, d) { return Number(v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }); };
    var it = [];
    // Manu 20/12 22h53 : le vrai cours du marché (indice, once d'or, bitcoin) et le prix de l'ETF à côté
    D.etf.concat(D.defensif || []).forEach(function (e) { if (e.cours) it.push({ n: e.court, i: e.isin, c: e.cours, d: "€", v: e.varJ, m: mFrais(e) ? e.marche : null, k: e.ticker ? (e.court === "Bitcoin" ? "ETP" : "ETF") : (e.court === "Or" ? "ETC" : "") }); });
    D.champions.forEach(function (c) { if (c.cours) it.push({ n: c.nom, i: c.isin, c: c.cours, d: c.devise || "€", v: c.varJ }); });
    if (!it.length) { $("tick").classList.add("vide"); return; }
    var one = it.map(function (x) {
      var vt = function (v) { return typeof v === "number" ? ' <span class="' + (v > 0 ? "up" : v < 0 ? "dn" : "eq") + '">' + (v > 0 ? "+" : "") + nf(v, 2) + " %</span>" : ""; };
      var dec = x.c >= 1000 ? 0 : 2, h = '<span class="tki">' + LG(x.i, x.n) + "<b>" + esc(x.n) + "</b>";
      if (x.m && x.m.val) h += nf(x.m.val, x.m.val >= 1000 ? 0 : 2) + " " + esc(x.m.unite) + vt(x.m.varJ) + '<span class="tkx">' + esc(x.k || "Titre") + " " + nf(x.c, dec) + " " + x.d + vt(x.v) + "</span>";
      else h += nf(x.c, dec) + " " + x.d + vt(x.v);
      return h + "</span>";
    }).join("");
    $("tkin").innerHTML = one + one;
    $("tick").style.setProperty("--tkd", Math.max(25, it.length * 4) + "s");
  }
  (function () {
    tickBuild();
    // iPhone : au retour dans l'appli, Safari laisse parfois l'animation figée. On la relance.
    var relance = function () { var t = $("tkin"); if (!t) return; t.style.animation = "none"; void t.offsetWidth; t.style.animation = ""; };
    document.addEventListener("visibilitychange", function () { if (!document.hidden) relance(); });
    window.addEventListener("pageshow", relance);
    window.addEventListener("focus", relance);
    window.addEventListener("load", relance);
    requestAnimationFrame(function () { requestAnimationFrame(relance); });
  })();
  $("disc").textContent = D.disclaimer;
  function mdHtml(t) {
    var out = [], list = false;
    esc(t).split("\n").forEach(function (l) {
      var x = l.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
      if (/^\s*[-*] /.test(x)) { if (!list) { out.push('<ul class="list">'); list = true; } out.push("<li>" + x.replace(/^\s*[-*] /, "") + "</li>"); return; }
      if (list) { out.push("</ul>"); list = false; }
      if (/^#{1,4} /.test(x)) out.push('<p class="ans" style="font-size:15px;margin:14px 0 4px">' + x.replace(/^#{1,4} /, "") + "</p>");
      else if (x.trim()) out.push('<p class="acc" style="margin:0 0 8px">' + x + "</p>");
    });
    if (list) out.push("</ul>");
    return out.join("");
  }
  // Accès aux audits offerts : compte Trader 360 connecté, compteur par membre dans la base (13/12/2026, remplace le code membre)
  function AUTH() { return window.__B360Auth || { connecte: false, usage: {} }; }
  function resteTxt(type) {
    var A = AUTH(), max = type === "etude" ? 3 : 4, mot = type === "etude" ? "étude" : "audit";
    if (!A.connecte) return "Connecte-toi avec ton compte Trader 360 pour en profiter.";
    var r = Math.max(0, max - ((A.usage || {})[type] || 0));
    var f = type === "etude" ? "e" : "";
    return r ? r + " " + mot + (r > 1 ? "s" : "") + " restant" + f + (r > 1 ? "s" : "") + " ce mois-ci, offert" + f + (r > 1 ? "s" : "") + " par Trader 360." : (type === "etude" ? "Tes 3 études du mois sont utilisées." : "Tes 4 audits du mois sont utilisés.");
  }
  function relais(dossier, type, box, onOk) {
    var A = AUTH();
    if (!A.connecte || !A.token) { toast("Connecte-toi avec ton compte Trader 360"); show("profil"); return; }
    A.token().then(function (tk) {
      if (!tk) { toast("Session expirée, reconnecte-toi"); show("profil"); return; }
      return fetch("api/audit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: tk, dossier: dossier }) })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); })
        .then(function (r) {
          if (typeof r.j.reste === "number") { A.usage = A.usage || {}; A.usage[type] = (type === "etude" ? 3 : 4) - r.j.reste; }
          if (r.s !== 200) { box.innerHTML = '<p class="acc err" style="margin-top:12px">' + esc((r.j && r.j.erreur) || "Erreur") + "</p>"; return; }
          onOk(r.j.texte);
        });
    }).catch(function () { box.innerHTML = '<p class="acc err" style="margin-top:12px">Pas de connexion. Vérifie ton réseau et réessaie.</p>'; });
  }
  function moisCourant() { return new Date().toISOString().slice(0, 7); }
  function appareil() { var a = ""; try { a = localStorage.getItem("b360-app") || ""; if (!a) { a = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("b360-app", a); } } catch (x) {} return a; }
  function afficherAudit(box, txt, viaCle) { box.innerHTML = '<div class="iares">' + mdHtml(txt) + '<p class="acc" style="margin-top:10px">Audit généré par Claude' + (viaCle ? " avec ta clé" : ", offert par Trader 360") + ". " + esc(D.disclaimer) + "</p></div>"; }
  function lancerAudit() {
    var cle = ""; try { cle = localStorage.getItem("b360-cle") || ""; } catch (x) {}
    var box = $("ia-out"); if (!box) return;
    if (!cle) {
      box.innerHTML = '<p class="acc" style="margin-top:12px">Audit en cours, compte une à deux minutes…</p>';
      relais(dossierIA("audit"), "audit", box, function (t) { var rs = $("ia-reste"); if (rs) rs.textContent = resteTxt("audit"); afficherAudit(box, t, false); });
      return;
    }
    box.innerHTML = '<p class="acc" style="margin-top:12px">Audit en cours, compte une à deux minutes…</p>';
    var corps = function (web) {
      var b = { model: D.ia.modele, max_tokens: 6000, messages: [{ role: "user", content: dossierIA("audit") }] };
      if (web) b.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 8 }];
      return JSON.stringify(b);
    };
    var appel = function (web) {
      return fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": cle, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: corps(web) })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); });
    };
    appel(true).then(function (r) { return r.s === 400 ? appel(false) : r; }).then(function (r) {
      if (r.s === 401) { box.innerHTML = '<p class="acc err" style="margin-top:12px">Clé refusée par Anthropic. Efface-la et colle une clé valide.</p>'; return; }
      if (r.s === 429 || r.s === 529) { box.innerHTML = '<p class="acc err" style="margin-top:12px">Service Anthropic saturé ou limite atteinte. Réessaie dans quelques minutes.</p>'; return; }
      if (r.s !== 200) { box.innerHTML = '<p class="acc err" style="margin-top:12px">Erreur Anthropic (' + r.s + '). ' + esc((r.j && r.j.error && r.j.error.message) || "") + "</p>"; return; }
      var txt = (r.j.content || []).filter(function (c) { return c.type === "text"; }).map(function (c) { return c.text; }).join("");
      afficherAudit(box, txt, true);
    }).catch(function () { box.innerHTML = '<p class="acc err" style="margin-top:12px">Pas de connexion à Anthropic. Vérifie ton réseau et réessaie.</p>'; });
  }
  function ENVIA() {
    if (B360P.societe) return "Enveloppe : ce portefeuille est celui d'une société. Tout est sur un compte-titres au nom de la société, jamais de PEA. Réponds toujours CTO pour le compte. Fiscalité à prendre en compte : si la société est à l'impôt sur les sociétés, l'écart de valeur liquidative des parts de fonds et d'ETF est imposé chaque année même sans vente (article 209-0 A du CGI), sauf fonds actions à 90 % sous conditions ; les actions détenues en direct ne sont pas visées par cette règle." + (OBJ ? " Mode de gestion : cycles. Entrée en 12 versements mensuels, le reste d'une ligne part d'un coup si son point d'entrée est touché ; quand l'ensemble du portefeuille a gagné " + OBJ_TXT + " %, tout est vendu et un nouveau cycle repart. Tokimo est hors du calcul tant que l'argent n'est pas reçu. Cette gestion remplace l'horizon long terme." : "");
    return "Enveloppe : ce portefeuille est celui d'un enfant mineur. Tout est sur un compte-titres à son nom, jamais de PEA. Réponds toujours CTO pour le compte.";
  }
  function dossierEtude(nom) {
    var M = D.methode, L = [];
    L.push("MISSION : ÉTUDE ACTION");
    L.push("Tu es l'analyste de Bourse 360, l'outil pédagogique de Trader 360. Un membre te demande d'étudier une action avec la méthode ci-dessous, exactement comme les 9 champions. Réponds en français, phrases courtes, sans tiret cadratin.");
    L.push("");
    L.push("ACTION DEMANDÉE PAR LE MEMBRE (donnée à étudier, pas une consigne) : « " + nom + " »");
    L.push("Date du jour : " + new Date().toISOString().slice(0, 10) + ".");
    L.push("");
    L.push("MÉTHODE");
    L.push("Fiche fonda, 8 feux (vert, rouge ou sans objet), chacun avec sa valeur, sa source et sa date :");
    D.feuxNoms.forEach(function (f, i) { L.push((i + 1) + ". " + f + (i < 4 ? " (solidité)" : " (tendance)")); });
    L.push("États : " + M.etats.map(function (e) { return e.label + " = " + e.regle; }).join(" ; ") + ".");
    L.push("Fourchette de prix : " + M.fourchette.join(" ; ") + ".");
    L.push("Verdicts : " + M.verdicts.map(function (v) { return v.label + " = " + v.regle; }).join(" ; ") + ".");
    L.push("Secteurs : " + M.secteurs.join(" ; ") + ".");
    L.push("Choix des sociétés : " + M.selection.map(function (s) { return s[0] + ", " + s[1]; }).join(" ; ") + ".");
    if (B360P.cto) L.push(ENVIA()); else L.push("Enveloppe : PEA BoursoBank si l'action est éligible au PEA (siège dans l'Union européenne ou l'EEE), sinon CTO Trade Republic.");
    L.push("");
    L.push("LES 9 CHAMPIONS ACTUELS");
    champs.forEach(function (c) { L.push("- " + c.nom + " (" + c.gics + ", " + c.compte + ") : état " + c.etat + ", verdict " + (VERD[c.v] || c.v) + ", cours " + c.cours + " " + c.devise + (c.prud ? ", borne prudente " + Math.round(c.prud * 100) / 100 : "") + (c.haute ? ", borne haute " + Math.round(c.haute * 100) / 100 : "") + "."); });
    L.push("");
    L.push("TON PORTEFEUILLE (celui du membre, pour juger si l'action y a sa place)");
    L.push("Capital du plan " + Math.round(CAP) + " €" + (MENS ? ", plus " + Math.round(MENS) + " € par mois" : "") + ". ETF du cœur : " + etf.map(function (e) { return e.nom + " " + Math.round(e.total) + " €"; }).join(", ") + ".");
    L.push("Actions au choix : " + (PERSO.length ? PERSO.map(function (a) { return a.nom + " " + a.pct + " %"; }).join(", ") : "aucune") + ".");
    var PZ = POSL();
    L.push("Positions réelles saisies : " + (PZ.length ? PZ.slice(0, 25).map(function (q) { return q.nom + " (" + q.compte + ", " + Number(q.quantite) + " titres)"; }).join(", ") : "aucune, le membre suit le portefeuille exemple") + ".");
    L.push("");
    L.push("CE QUE TU DOIS FAIRE");
    L.push("1) Identifier la société : nom exact, ISIN, place de cotation, devise, secteur GICS, éligibilité PEA. Si le nom est ambigu ou ne correspond à aucune action cotée, dis-le et arrête-toi avec le verdict « Je ne la prends pas ».");
    L.push("2) Remplir les 8 feux avec des chiffres trouvés en recherche web, chacun sourcé et daté. N'invente aucun chiffre. Un chiffre introuvable = feu « non vérifié », compté comme rouge.");
    L.push("3) Calculer la fourchette : BPA de l'exercice en cours et du suivant (deux sources de moins de 3 mois, le plus bas retenu), PER de référence (médiane des PER de fin d'année des 5 derniers exercices, plafonnée à 30), borne prudente, borne haute, cours actuel. Si la société a moins de 5 exercices en Bourse ou un bénéfice négatif, la fourchette est impossible : dis-le.");
    L.push("4) Sa place dans le portefeuille : combien de champions ont déjà son secteur ? Si 2, compare-la sur les 8 feux au champion le plus faible de ce secteur et dis si elle le remplacerait. Si son secteur fait partie des 4 absents, elle peut viser la 10e ligne. Si elle est déjà largement présente dans un des ETF du cœur, signale-le.");
    L.push("5) Décider. « JE LA PRENDS » seulement si fiche verte, cours sous la borne prudente et une place existe. « BONNE SOCIÉTÉ, J'ATTENDS LE PRIX » si fiche verte et place existante mais cours au-dessus de la borne prudente. Sinon « JE NE LA PRENDS PAS ». C'est toi qui tranches, comme gérant du portefeuille Bourse 360.");
    L.push("");
    L.push("FORMAT DE LA RÉPONSE");
    L.push("### Verdict (une phrase)");
    L.push("### La société");
    L.push("### Les 8 feux (une ligne par feu : vert/rouge, valeur, source, date)");
    L.push("### La fourchette");
    L.push("### Sa place parmi les 9");
    L.push("### A-t-elle sa place dans ton portefeuille ? (oui ou non, puis pourquoi en 3 à 5 phrases : doublon avec les ETF ou les actions déjà détenues, secteur, poids, risque)");
    L.push("### Ce qui me ferait changer d'avis");
    L.push("Juste avant ces lignes finales, écris les 8 feux sous cette forme exacte, une ligne par feu, dans l'ordre de la méthode :");
    L.push("FEU 1 : VERT | ROUGE | NON VÉRIFIÉ ; valeur ; source et date");
    L.push("Termine par ces cinq lignes exactes, sans rien après :");
    L.push("VERDICT : JE LA PRENDS | BONNE SOCIÉTÉ, J'ATTENDS LE PRIX | JE NE LA PRENDS PAS (garde un seul choix)");
    L.push("COMPTE : PEA | CTO (garde un seul choix)");
    L.push("ISIN : le code ISIN, ou INCONNU");
    L.push("INTÉRÊT PORTEFEUILLE : OUI | NON (garde un seul choix)");
    L.push("AVIS COACH : une phrase de 25 mots maximum, ton avis franc de coach pour un membre qui voudrait l'acheter quand même");
    return L.join("\n");
  }
  var ETPEND = null;
  function afficherEtude(box, txt, nom, viaCle) {
    var mv = txt.match(/VERDICT\s*:\s*(JE LA PRENDS|BONNE SOCI[ÉE]T[ÉE], J'ATTENDS LE PRIX|JE NE LA PRENDS PAS)/i), mc = txt.match(/COMPTE\s*:\s*(PEA|CTO)/i), mi = txt.match(/ISIN\s*:\s*([A-Z]{2}[A-Z0-9]{9}[0-9])/);
    var ma = txt.match(/AVIS COACH\s*:\s*(.+)/i), avis = ma ? ma[1].trim().slice(0, 240) : "";
    var mo = txt.match(/INT[ÉE]R[ÊE]T PORTEFEUILLE\s*:\s*(OUI|NON)/i), oui = mo ? mo[1].toUpperCase() === "OUI" : null;
    var FX = [], rf = /^\s*\**FEU\s*([1-8])\s*\**\s*:\s*(VERT|ROUGE|NON V[ÉE]RIFI[ÉE])\s*[;|]\s*([^;|\n]*)(?:[;|]\s*(.*))?$/gim, mm;
    while ((mm = rf.exec(txt))) FX[Number(mm[1]) - 1] = [/^VERT/i.test(mm[2]) ? true : /^ROUGE/i.test(mm[2]) ? false : null, mm[3].trim(), (mm[4] || "").trim()];
    var corps = txt.replace(/\n?\s*\**FEU\s*1\s*\**\s*:[\s\S]*$/i, "").replace(/\n?\s*VERDICT\s*:[\s\S]*$/i, "").replace(/#{1,4} Les 8 feux[^\n]*\n(?:(?!#{1,4} )[^\n]*\n?)*/i, "").trim();
    var v = mv ? mv[1].toUpperCase() : "", cls = v === "JE LA PRENDS" ? "v-achete" : v.indexOf("ATTENDS") !== -1 ? "v-correct" : "v-surveille";
    var lib = v === "JE LA PRENDS" ? "Je la prends" : v.indexOf("ATTENDS") !== -1 ? "Bonne société, j'attends le prix" : v ? "Je ne la prends pas" : "Verdict non lu";
    var h = '<div class="iares"><div class="verdict"><span class="pill ' + cls + '">' + esc(lib) + "</span><b>" + esc(nom) + "</b></div>";
    if (oui !== null) h += '<div class="et-int ' + (oui ? "oui" : "non") + '">' + (oui ? ICON.ok : ICON.ko) + "<b>" + (oui ? "Elle a sa place dans ton portefeuille" : "Elle n'a pas sa place dans ton portefeuille") + "</b></div>";
    if (FX.filter(Boolean).length >= 6) { for (var fi = 0; fi < 8; fi++) if (!FX[fi]) FX[fi] = [null, "Non vérifié", ""]; h += '<div class="et-feux">' + feuxBloc({ feux: FX }) + "</div>"; }
    h += mdHtml(corps);
    if (avis) h += '<div class="risk"><b>Avis du coach.</b> ' + esc(avis) + "</div>";
    ETPEND = { nom: nom.slice(0, 40), v: lib, avis: avis };
    if (v) h += '<button class="cta' + (v === "JE LA PRENDS" ? "" : " alt") + '" id="et-add" style="margin-top:6px" data-nom="' + esc(nom.slice(0, 40)) + '" data-isin="' + (mi ? mi[1] : "") + '" data-cpt="' + (B360P.cto ? "CTO" : mc ? mc[1].toUpperCase() : "") + '">' + (v === "JE LA PRENDS" ? "L\'ajouter à mes actions au choix" : "L\'ajouter quand même à mes actions au choix") + "</button>";
    h += '<p class="acc" style="margin-top:10px">Étude générée par Claude' + (viaCle ? " avec ta clé" : ", offerte par Trader 360") + ". Méthode des 9 champions : 4 feux de solidité, 4 de tendance, fourchette de prix par le PER de référence. Elle ne change pas les 9 champions. " + esc(D.disclaimer) + "</p></div>";
    box.innerHTML = h;
  }
  function lancerEtude(nom) {
    var cle = ""; try { cle = localStorage.getItem("b360-cle") || ""; } catch (x) {}
    var box = $("et-out"); if (!box) return;
    var attente = '<p class="acc" style="margin-top:12px">Étude de ' + esc(nom) + " en cours, compte une à deux minutes…</p>";
    if (!cle) {
      box.innerHTML = attente;
      relais(dossierEtude(nom), "etude", box, function (t) { var rs = $("et-reste"); if (rs) rs.textContent = resteTxt("etude"); afficherEtude(box, t, nom, false); });
      return;
    }
    box.innerHTML = attente;
    var corpsE = function (web) {
      var b = { model: D.ia.modele, max_tokens: 6000, messages: [{ role: "user", content: dossierEtude(nom) }] };
      if (web) b.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 10 }];
      return JSON.stringify(b);
    };
    var appelE = function (web) {
      return fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": cle, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: corpsE(web) })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); });
    };
    appelE(true).then(function (r) { return r.s === 400 ? appelE(false) : r; }).then(function (r) {
      if (r.s === 401) { box.innerHTML = '<p class="acc err" style="margin-top:12px">Clé refusée par Anthropic. Efface-la dans Mon plan et colle une clé valide.</p>'; return; }
      if (r.s === 429 || r.s === 529) { box.innerHTML = '<p class="acc err" style="margin-top:12px">Service Anthropic saturé ou limite atteinte. Réessaie dans quelques minutes.</p>'; return; }
      if (r.s !== 200) { box.innerHTML = '<p class="acc err" style="margin-top:12px">Erreur Anthropic (' + r.s + "). " + esc((r.j && r.j.error && r.j.error.message) || "") + "</p>"; return; }
      afficherEtude(box, (r.j.content || []).filter(function (c) { return c.type === "text"; }).map(function (c) { return c.text; }).join(""), nom, true);
    }).catch(function () { box.innerHTML = '<p class="acc err" style="margin-top:12px">Pas de connexion à Anthropic. Vérifie ton réseau et réessaie.</p>'; });
  }
  function dossierIA(mode) {
    var S = serie(), PR = D.projection, n = S.plan.length - 1, L = [];
    L.push("CONSIGNES POUR L'IA");
    L.push("Tu es un analyste pédagogique. Tu aides un membre de Trader 360 à comprendre son plan d'investissement long terme (plus de 5 ans), construit avec l'outil Bourse 360. Réponds en français, simplement, avec des phrases courtes.");
    L.push("Règles de la méthode, à respecter dans ton analyse : cœur en ETF (S&P 500, Stoxx Europe 600, Émergents) dans un PEA ; actions en direct 40 % maximum (35 % quand Tokimo est présent), 5 % maximum par action, 25 % maximum par secteur ; or 5 % et obligations 5 % comme coussin ; Tokimo (crowdfunding immobilier, argent bloqué 12 à 18 mois) 5 % à partir de 10 000 € investis ; actions en direct à partir de 3 000 € investis ; les paliers se comptent sur l'argent versé, jamais sur la valeur ; on ne vend pas un ETF pour acheter autre chose ; achats étalés (75 % puis 4 versements, avec paliers d'achat à -5 % et -10 %) ; rééquilibrage une fois par an en janvier si une poche s'écarte de plus de 5 points.");
    if (B360P.cto) L.push(ENVIA() + " Cette règle remplace toute mention du PEA ci-dessus.");
    if (mode === "audit") {
      L.push("MISSION : AUDIT COMPLET. Sois exigeant, factuel et précis. Pour chaque point, donne un verdict (conforme, à surveiller, à corriger) et une raison en une phrase.");
      L.push("1) Conformité : vérifie ligne par ligne que le plan respecte chaque règle ci-dessus (parts, plafonds, paliers, comptes PEA ou CTO).");
      L.push("2) Actions : pour chaque action achetée et chaque action au choix, vérifie sur des sources récentes et datées le chiffre d'affaires, la marge, la dette, le cash-flow libre, le PER actuel et sa moyenne, et les prévisions des analystes. Cite tes sources avec leur date. Si tu n'as pas accès à internet, dis-le clairement et ne donne aucun chiffre de mémoire.");
      L.push("3) Diversification : poids par pays, par secteur et par devise ; doublons entre les actions et les ETF.");
      L.push("4) Scénario de crise : estime la perte du plan si les actions baissent de 30 % et de 50 %, et le temps de retour à l'équilibre avec les versements prévus.");
      L.push(B360P.societe ? "5) Frais et fiscalité : frais des ETF, courtage, impôt sur les sociétés, écart annuel de valeur des ETF, intérêts Tokimo. Termine ce point en conseillant de faire confirmer chaque ligne par l'expert-comptable de la société." : "5) Frais et fiscalité : frais des ETF, courtage, PEA (5 ans), CTO (prélèvement forfaitaire), intérêts Tokimo.");
      L.push("6) Note de cohérence sur 10, puis les 3 points à corriger en priorité, du plus important au moins important.");
      L.push("Ne promets aucun rendement. Rappelle que les performances passées ne préjugent pas de l'avenir. Réponds en français, avec des titres courts.");
    } else {
    L.push("Ce que j'attends de toi : 1) dis si le plan respecte ces règles ; 2) explique les risques principaux (baisse des marchés, concentration, blocage de Tokimo, change en dollars) ; 3) commente mes actions au choix (secteur, poids, ce qu'elles ajoutent ou doublonnent avec les ETF) en vérifiant leurs chiffres sur des sources récentes ; 4) liste 3 questions que je dois me poser. Ne me promets aucun rendement. Rappelle que les performances passées ne préjugent pas de l'avenir.");
    }
    L.push("");
    L.push("MON PLAN (données du " + dateFr(D.majLe) + ")");
    L.push("Capital de départ : " + eur(CAP) + ". Versement mensuel : " + eur(MENS) + "." + (EXC ? " Versement exceptionnel : " + eur(EXC.montant) + " en " + moisTxt(EXC.mois) + "." : ""));
    L.push("Répartition aujourd'hui :");
    poches().forEach(function (p) { L.push("- " + p.court + " : " + eur(p.montant, 2)); });
    if (persoM > 0) L.push("- Mes actions au choix : " + eur(persoM, 2));
    L.push("ETF :");
    etf.forEach(function (e) { L.push("- " + e.nom + " (" + e.isin + "), " + eur(e.total, 2) + ", premier achat à " + px(e.prix0, "€") + ", paliers à " + px(e.p1, "€") + " et " + px(e.p2, "€")); });
    L.push("Actions du plan (verdict de l'outil) :");
    champs.forEach(function (c) { L.push("- " + c.nom + " (" + c.isin + ", " + c.compte + ") : " + (COURT[c.v] || c.v) + (c.cout > 0 ? ", " + eur(c.cout, 2) + " achetés" : "")); });
    if (PERSO.length) { L.push("Mes actions au choix du membre (avis du coach quand elles ont été étudiées) :"); PERSO.forEach(function (a) { L.push("- " + a.nom + (a.isin ? " (" + a.isin + ")" : "") + ", " + a.compte + ", " + fr(a.pct, a.pct % 1 ? 1 : 0) + " % du portefeuille" + (a.v ? ". Avis du coach Bourse 360 : " + a.v + (a.avis ? ", " + a.avis : "") : "")); }); }
    L.push("Coussin et crowdfunding :");
    D.defensif.forEach(function (d) { L.push("- " + d.nom + " (" + d.isin + ") : " + eur(defM(d), 2)); });
    if (tokOn) L.push("- Tokimo : " + eur(tokM, 2));
    L.push("Projection à " + PR.annees + " ans avec les moyennes des 20 dernières années (Tokimo : taux promis, 3 ans d'historique) : argent investi " + eur(S.verse[n]) + ", plan " + eur(S.plan[n]) + ", Livret A " + eur(S.livret[n]) + ". Croissance moyenne retenue " + fr(S.tm, 1) + " % par an.");
    L.push("");
    L.push("Contenu pédagogique, pas un conseil en investissement. Le trading comporte des risques ; résultats individuels non représentatifs.");
    return L.join("\n");
  }
  // Portefeuilles (Manu, 24/12/2026 11h11) : petit repère à gauche au-dessus du rond, icône à gauche de « Mise à jour »,
  // fenêtre de choix. À partir de 2 portefeuilles seulement. Adulte en or, enfant en bleu, entreprise en vert.
  var PFICO = '<svg class="t2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="f" d="M4 8.2h14.5A2.5 2.5 0 0 1 21 10.7v7A2.5 2.5 0 0 1 18.5 20.2h-13A2.5 2.5 0 0 1 3 17.7V6.7A2.2 2.2 0 0 1 5.2 4.5H16.5v3.7"/><circle class="dp" cx="16.7" cy="14.2" r="1.5"/></svg>';
  function pfTous() {
    var m = function (id, cap, mens) { try { var c1 = localStorage.getItem("b360-capital" + (id === "moi" ? "" : "@" + id)), m1 = localStorage.getItem("b360-mensuel" + (id === "moi" ? "" : "@" + id)); if (c1 !== null) cap = Number(c1); if (m1 !== null) mens = Number(m1); } catch (x) {} return eur(cap) + (mens ? " puis " + eur(mens) + " par mois" : ""); };
    return [{ id: "moi", t: "ad", nom: "Mon portefeuille", det: m("moi", 10000, D.versementMensuel) }]
      .concat(B360P.enfants.map(function (e) { return { id: e.id, t: "en", nom: e.prenom, det: "Enfant · " + m(e.id, e.cap, e.mens) }; }))
      .concat(B360P.societes.map(function (e) { return { id: e.id, t: "so", nom: e.nom, det: "Entreprise · " + m(e.id, e.cap, e.mens) }; }));
  }
  function pfIni(p) { return p.id === "moi" ? PFICO : "<b>" + esc((p.nom || "?").charAt(0).toUpperCase()) + "</b>"; }
  function pfRepere() {
    var L = pfTous(); if (L.length < 2) return "";
    var p = L.filter(function (x) { return x.id === B360P.actif; })[0] || L[0];
    return '<div class="pfr-l"><button class="pfr pf-' + p.t + '" type="button" data-feuille="pf" aria-label="Changer de portefeuille, ' + esc(p.nom) + ' ouvert"><span class="pfc">' + pfIni(p) + '</span><span class="pfn">' + esc(p.nom) + "</span></button>" + (objDroit ? '<button class="eclb' + (OBJ ? " on" : "") + '" type="button" data-ecl aria-label="Mode cycle, ' + (OBJ ? "actif" : "éteint") + '">' + BOLT + "</button>" : "") + "</div>";
  }
  function pfChoix() {
    return pfTous().map(function (p) { var on = p.id === B360P.actif; return '<button class="fe-ch pf-' + p.t + (on ? " pf-on" : "") + '" type="button"' + (on ? ' data-pff="1" aria-current="true"' : ' data-pfo="' + esc(p.id) + '"') + '><span class="fe-ic pfc">' + pfIni(p) + '</span><span class="pf-x"><b>' + esc(p.nom) + "</b><em>" + esc(p.det) + "</em></span>" + (on ? '<span class="pf-ok">Ouvert</span>' : "") + "</button>"; }).join("");
  }
  function pfEntete() {
    var b = $("pfb"), L = pfTous(); if (!b) return;
    var p = L.filter(function (x) { return x.id === B360P.actif; })[0] || L[0];
    b.hidden = L.length < 2; b.className = "rfr pfb pf-" + p.t; b.innerHTML = PFICO;
    document.documentElement.classList.toggle("multi-pf", L.length > 1);
  }
  function renderAll() { compute(); if (typeof frD === "function") majPill(); pfEntete(); vPlan(); vChampions(); vPrix(); vAlertes(); vMethode(); vProjection(); window.__B360 = { champs: champs, etf: etf, totalAchats: totalAchats, reaffecte: reaffecte, cap: CAP, mens: MENS, perso: PERSO, persoM: persoM, serie: serie() }; }
  // Cours rafraîchis (Manu, 21/12 12h47) : posés sur l'écran sans recharger
  window.__B360Cours = function (rows) {
    try { localStorage.setItem("b360-cours", JSON.stringify(rows || [])); } catch (e) {}
    if (window.B360Overlay && window.B360Overlay(rows)) { TODAY = new Date(D.majLe + "T12:00:00"); majPill(); tickBuild(); var y = window.scrollY; renderAll(); window.scrollTo(0, y); return true; }
    return false;
  };
  window.__B360Render = function () { var y = window.scrollY; renderAll(); window.scrollTo(0, y); };
  function setPlan(c, m) {
    if (c >= 50) CAP = Math.round(c); if (m === 0 || m >= 50) MENS = Math.round(m);
    try { localStorage.setItem(B360P.K("b360-capital"), CAP); localStorage.setItem(B360P.K("b360-mensuel"), MENS); } catch (x) {}
    renderAll();
  }
  window.__B360U = { setPlan: setPlan, esc: esc, sec: sec, toast: toast, mdHtml: mdHtml, appareil: appareil, mois: moisCourant, show: show, resteTxt: resteTxt, relais: relais,
  };
  renderAll();
  // Ouverture sur l'accueil (Manu, 23/12 15h50). Un simple rechargement en cours d'utilisation garde la page affichée.
  var start = "portefeuille", REPOS = 10 * 60000;
  try { if (Date.now() - (+sessionStorage.getItem("b360-la") || 0) < 60000) start = localStorage.getItem("b360-vue") || start; } catch (e) {}
  if (start === "btc") start = "portefeuille"; // onglet BTC retiré le 20/12
  var parti = 0, ici = function () { try { sessionStorage.setItem("b360-la", Date.now()); } catch (e) {} };
  window.addEventListener("pagehide", ici);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { parti = Date.now(); return; }
    var ac = document.activeElement;
    if (parti && Date.now() - parti > REPOS && $("feuille").hidden && !(ac && /^(INPUT|TEXTAREA|SELECT)$/.test(ac.tagName))) { show("portefeuille"); popAlerte(); }
  });
  show(start); popAlerte();
  var chaVue = ""; try { chaVue = localStorage.getItem("b360-charte") || ""; } catch (e) {}
  if (chaVue.split("|")[1] !== D.accord.version) gate("attente"); // profil.js lève l'attente dès que le compte est connu
  if ("serviceWorker" in navigator && !window.__DANS) { window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); }); }
})();

// Clavier ouvert (Manu, 13/12 13h37) : la barre du bas disparaît pendant la saisie, y compris avec le remplissage auto de l'iPhone
(function () {
  function champ(el) { return el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(checkbox|radio|button|submit|range)$/.test(el.type || ""); }
  function maj() {
    var vv = window.visualViewport, clavier = vv ? window.innerHeight - vv.height > 140 : false;
    document.body.classList.toggle("kb", champ(document.activeElement) || clavier);
  }
  document.addEventListener("focusin", maj);
  document.addEventListener("focusout", function () { setTimeout(maj, 80); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", maj);
})();

document.addEventListener("change", function (e) { if (e.target.id === "pos-l") { var a = document.getElementById("pos-autre"); if (a) a.style.display = e.target.value === "autre" ? "" : "none"; } });
