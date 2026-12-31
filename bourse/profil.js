// Bourse 360 · Profil investisseur (photo, renseignements, questionnaire de type MiFID, repères pédagogiques, audit IA)
// Étape 1 : enregistrement sur le téléphone. Étape 2 : synchro base Trader 360 et rapport par mail.
(function () {
  "use strict";
  var U = window.__B360U, D = window.BOURSE;
  if (!U) return;
  var $ = function (id) { return document.getElementById(id); }, esc = U.esc;
  var CLE = "b360-profil";
  var P = {}; try { P = JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch (e) { P = {}; }
  P.rep = P.rep || {};
  // Compte : le même que l'espace membre Trader 360 (Supabase, e-mail et mot de passe)
  var SB = null, USER = null, CHARGE = false, AUTHVU = false;
  try { SB = window.supabase.createClient("https://zgihbpgoorymomtsbxpz.supabase.co", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpnaWhicGdvb3J5bW9tdHNieHB6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM1NTkyODgsImV4cCI6MjA3OTEzNTI4OH0.eGTwcpYON_uP3ppOhVIWs4qKJLjn9TyE7usGnvU4oRA", { auth: window.__DANS ? window.__DANS.auth : { storageKey: "b360-auth", persistSession: true, autoRefreshToken: true } }); } catch (e) { SB = null; }
  // Réglages d'affichage (Manu, 12/12) : bandeau des cours affiché ou non, et sa taille
  // Réglages d'affichage (Manu, 12/12 15h32) : bandeau affiché ou non ; taille Normale (par défaut, l'ancienne « grande ») ou Petite
  var RG = { bandeau: true, petit: false }; try { var rg0 = JSON.parse(localStorage.getItem("b360-reglages2") || "{}"); if (rg0 && typeof rg0 === "object") { if (rg0.bandeau === false) RG.bandeau = false; if (rg0.petit === true) RG.petit = true; } else { var rgA = JSON.parse(localStorage.getItem("b360-reglages") || "{}"); if (rgA && rgA.bandeau === false) RG.bandeau = false; } } catch (e) {}
  function appliquerRG() { var tk = $("tick"); if (tk) tk.style.display = RG.bandeau ? "" : "none"; document.body.classList.toggle("tkgrand", !RG.petit); }
  function vReglages() {
    // Curseurs (Manu, 13/12 13h30 et 13h37) : un mot de chaque côté, curseurs alignés ; bouton à droite = option de droite
    var sw = function (k, droite, lab) { return '<button class="rgs' + (droite ? " on" : "") + '" data-k="' + k + '" role="switch" aria-checked="' + droite + '" aria-label="' + lab + '"><i></i></button>'; };
    var ligne = function (titre, k, g, d, droite, off) { return '<div class="rgl' + (off ? " off" : "") + '"><span>' + titre + '</span><div class="rgg"><em class="g' + (droite ? "" : " act") + '">' + g + "</em>" + sw(k, droite, titre + " : " + (droite ? d : g)) + '<em class="d' + (droite ? " act" : "") + '">' + d + "</em></div></div>"; };
    return U.sec("Réglages") + '<div class="card">' + ligne("Bandeau des cours", "bandeau", "Visible", "Non visible", !RG.bandeau, false) + ligne("Taille du bandeau", "taille", "Normal", "Petit", RG.petit, !RG.bandeau) + "</div>" +
      U.sec("Mes banques") + '<div class="card"><p class="acc" style="margin:0 0 8px">' + BQAIDE + "</p>" + (window.__B360Ouvrir ? window.__B360Ouvrir() : "") + [["bqPea", "PEA"], ["bqCto", "Compte-titres"]].map(function (x) { var v = P.rep[x[0]]; return '<div class="rgl"><span>' + x[1] + '</span><select class="bqsel" data-q="' + x[0] + '"><option value="">Choisis</option>' + BQ.map(function (b, i) { return '<option value="' + i + '"' + (v === i ? " selected" : "") + ">" + b + "</option>"; }).join("") + "</select></div>"; }).join("") + "</div>";
  }
  // Banques (Manu, 14/12 15h03) : BoursoBank et Trade Republic mis en avant, Fortuneo accepté, Crédit Agricole affiché comme plus cher
  var BQ = ["BoursoBank", "Trade Republic", "Fortuneo", "Crédit Agricole", "Une autre banque", "Pas encore de compte"];
  var BQAIDE = "BoursoBank et Trade Republic sont les moins chers. Si tu n'as pas encore de compte, c'est là qu'on te conseille de l'ouvrir.";
  window.__B360Banque = function (k) { var v = P.rep[k === "PEA" ? "bqPea" : "bqCto"]; return typeof v === "number" && BQ[v] ? BQ[v] : null; };
  var etape = null; // null = fiche, sinon index de section du questionnaire
  var tSync = null;
  function save() {
    try { localStorage.setItem(CLE, JSON.stringify(P)); } catch (e) {}
    if (!SB || !USER) return;
    clearTimeout(tSync);
    tSync = setTimeout(function () {
      var row = { user_id: USER.id, reponses: P.rep, fait_le: P.fait || null, audit: P.audit || null, maj: new Date().toISOString() };
      if (complet()) { var R = resultat(); row.resultat = { profil: R.p.n, risque: +R.tol.toFixed(2), capacite: +R.capa.toFixed(2), connaissances: R.kOk, experience: +R.exp.toFixed(2), versement: [R.mMin, R.mMax], capital: [R.cMin, R.cMax] }; }
      SB.from("bourse_profils").upsert(row, { onConflict: "user_id" }).then(function (r) { if (r.error) U.toast("Enregistrement en ligne impossible, réessaie"); });
    }, 600);
  }
  // Charte : une ligne par compte et par version, date posée par le serveur, ni modifiable ni supprimable depuis l'appli.
  function charte() {
    var V = window.BOURSE.accord.version, G = window.__B360Gate2, moi = USER && USER.id, K = "b360-charte";
    if (!G) return;
    if (!moi) { G("ok"); return; } // pas connecté : seule la page de connexion est accessible
    var vue = ""; try { vue = localStorage.getItem(K) || ""; } catch (e) {}
    if (vue === moi + "|" + V) { G("ok"); return; }
    G("attente");
    var garder = function (le) { try { localStorage.setItem(K, moi + "|" + V); localStorage.setItem("b360-accord-date", le || new Date().toISOString()); } catch (e) {} };
    var lire = function () { return SB.from("bourse_charte_acceptations").select("accepte_le").eq("user_id", moi).eq("version", V).maybeSingle(); };
    var demander = function () {
      G("charte", function (fin) {
        var rendu = false, f = function (bon) { if (rendu) return; rendu = true; clearTimeout(t); fin(bon); }, t = setTimeout(function () { f(false); }, 12000);
        SB.from("bourse_charte_acceptations").insert({ version: V }).then(function (r) {
          if (r.error && r.error.code !== "23505") { f(false); return; }
          return lire().then(function (x) { if (x.error || !x.data) { f(false); return; } garder(x.data.accepte_le); f(true); render(); });
        }).catch(function () { f(false); });
      });
    };
    lire().then(function (r) {
      if (!USER || USER.id !== moi) return;
      if (r.data) { garder(r.data.accepte_le); G("ok"); render(); } else if (r.error) G("fige"); else demander();
    }).catch(function () { G("fige"); });
  }
  function chargerCompte() {
    if (!SB || !USER) { CHARGE = true; render(); return; }
    Promise.all([
      SB.from("profils").select("photo_url, prenom, nom_famille").eq("user_id", USER.id).maybeSingle(),
      SB.from("bourse_profils").select("reponses, fait_le, audit").eq("user_id", USER.id).maybeSingle()
    ]).then(function (res) {
      var pr = res[0].data, bp = res[1].data;
      P.email = USER.email;
      if (pr) { P.photo = pr.photo_url || ""; P.prenom = pr.prenom || P.prenom || ""; P.nom = pr.nom_famille || P.nom || ""; }
      if (bp) { P.rep = bp.reponses || {}; P.fait = bp.fait_le || null; P.audit = bp.audit || null; }
      else if (Object.keys(P.rep).length) save();
      try { localStorage.setItem(CLE, JSON.stringify(P)); } catch (e) {}
      CHARGE = true; render(); verrou(); posCharger();
    }, function () { CHARGE = true; render(); verrou(); posCharger(); });
  }
  var MAIL_ACTIF = false; // Manu, 12/12 : l'envoi par mail sera activé plus tard (secret Brevo à ajouter)
  function mailer(type, texte) {
    if (!MAIL_ACTIF || !SB || !USER) return;
    SB.functions.invoke("bourse-profil-mail", { body: { type: type, texte: texte, prenom: P.prenom || "" } }).then(function (r) {
      if (r.error) { U.toast(type === "audit" ? "Audit prêt, mais l'envoi du mail a échoué" : "Profil enregistré, mais l'envoi du mail a échoué"); return; }
      U.toast((type === "audit" ? "Audit envoyé" : "Rapport envoyé") + " sur " + (USER.email || "ton e-mail"));
    });
  }
  function texteRapport() {
    var R = resultat(), L = [];
    L.push("**Ton profil : " + R.p.n + "**"); L.push(R.p.txt);
    L.push("- Rapport au risque : " + Math.round(R.tol / 3 * 100) + " %\n- Capacité à encaisser une baisse : " + Math.round(R.capa / 3 * 100) + " %\n- Connaissances : " + R.kOk + "/6\n- Expérience : " + Math.round(R.exp / 3 * 100) + " %");
    L.push("## Tes repères");
    var rp = ["- Part en actions et ETF actions : " + R.p.act, "- Part sur des supports peu risqués : " + R.p.sur];
    if (R.reste > 0) rp.push("- Versement mensuel : " + eur(R.mMin) + " à " + eur(R.mMax) + " (25 à 50 % de ce qui te reste après tes charges)");
    if (num("epargne") > 0) rp.push("- Capital de départ : " + (R.cMax > 0 ? eur(R.cMin) + " à " + eur(R.cMax) : "0 €") + " (ton épargne moins 3 à 6 mois de charges)");
    L.push(rp.join("\n"));
    if (R.alertes.length) { L.push("## Points d'attention"); L.push(R.alertes.map(function (a) { return "- " + a; }).join("\n")); }
    L.push("Ces repères sont pédagogiques et calculés à partir de tes réponses. Tu peux refaire le questionnaire à tout moment dans l'appli Bourse 360, onglet profil.");
    return L.join("\n\n");
  }

  // Questionnaire en 7 parties, sur le modèle des questionnaires investisseur MiFID II
  var Q = [
    { t: "Ta situation", s: "Pour situer ton projet.", q: [
      { id: "age", l: "Ton âge", o: ["Moins de 25 ans", "25 à 34 ans", "35 à 49 ans", "50 à 64 ans", "65 ans et plus"] },
      { id: "famille", l: "Ta situation familiale", o: ["Seul, sans enfant", "En couple, sans enfant", "Seul, avec enfant(s)", "En couple, avec enfant(s)"] },
      { id: "pro", l: "Ta situation professionnelle", o: ["Salarié en CDI ou fonctionnaire", "CDD, intérim ou indépendant", "Chef d'entreprise", "Étudiant", "Retraité", "Sans activité"] }
    ] },
    { t: "Tes finances", s: "Ta capacité à investir et à encaisser une baisse.", q: [
      { id: "rev", l: "Revenus nets du foyer, par mois (€)", n: true },
      { id: "chg", l: "Charges fixes du foyer, par mois (€), loyer ou crédit compris", n: true },
      { id: "stab", l: "Tes revenus sont…", o: ["Très stables", "Plutôt stables", "Variables", "Incertains"], sc: [3, 2, 1, 0] },
      { id: "precau", l: "Ton épargne de précaution, disponible tout de suite, couvre…", o: ["Plus de 6 mois de dépenses", "3 à 6 mois", "1 à 3 mois", "Moins d'un mois"], sc: [3, 2, 1, 0] },
      { id: "epargne", l: "Épargne totale disponible, hors immobilier (€)", n: true },
      { id: "credit", l: "Tes crédits (hors immobilier) représentent…", o: ["Aucun crédit", "Moins de 10 % de mes revenus", "10 à 33 % de mes revenus", "Plus d'un tiers de mes revenus"], sc: [3, 2, 1, 0] }
    ] },
    { t: "Tes objectifs", s: "Ce que tu veux faire de cet argent, et quand.", q: [
      { id: "obj", l: "Ton objectif principal", o: ["Préparer la retraite", "Faire grossir mon capital", "Un projet précis (achat, études)", "Compléter mes revenus", "Transmettre"] },
      { id: "hor", l: "Dans combien de temps pourrais-tu avoir besoin de cet argent ?", o: ["Plus de 8 ans", "5 à 8 ans", "2 à 5 ans", "Moins de 2 ans"], sc: [3, 2, 1, 0] },
      { id: "liq", l: "Pouvoir récupérer cet argent à tout moment, c'est…", o: ["Pas important", "Assez important", "Indispensable"], sc: [3, 2, 0] },
      { id: "cap0", l: "Montant que tu envisages de placer au départ (€)", n: true },
      { id: "mens0", l: "Montant que tu envisages de verser chaque mois (€)", n: true }
    ] },
    { t: "Tes connaissances", s: "Vrai ou faux. Il n'y a pas de piège, ça sert à adapter les explications.", q: [
      { id: "k1", l: "Une action peut perdre toute sa valeur.", o: ["Vrai", "Faux", "Je ne sais pas"], ok: 0 },
      { id: "k2", l: "Un ETF cherche à reproduire un indice, comme le S&P 500.", o: ["Vrai", "Faux", "Je ne sais pas"], ok: 0 },
      { id: "k3", l: "Répartir son argent sur beaucoup d'entreprises réduit le risque.", o: ["Vrai", "Faux", "Je ne sais pas"], ok: 0 },
      { id: "k4", l: "Un placement qui promet beaucoup sans aucun risque, ça existe.", o: ["Vrai", "Faux", "Je ne sais pas"], ok: 1 },
      { id: "k5", l: "Quand les taux d'intérêt montent, le prix des obligations déjà émises baisse.", o: ["Vrai", "Faux", "Je ne sais pas"], ok: 0 },
      { id: "k6", l: "Sur un PEA, les gains sont exonérés d'impôt sur le revenu après 5 ans (seuls les prélèvements sociaux restent).", o: ["Vrai", "Faux", "Je ne sais pas"], ok: 0 }
    ] },
    { t: "Ton expérience", s: "Ce que tu as déjà fait.", q: [
      { id: "prod", l: "Ce que tu détiens déjà (plusieurs choix possibles)", m: true, o: ["Livrets (A, LDDS…)", "Assurance vie en fonds euros", "Assurance vie en unités de compte", "Actions", "ETF", "Obligations", "Cryptomonnaies", "Crowdfunding", "Rien de tout ça"] },
      { id: "depuis", l: "Tu investis en bourse depuis…", o: ["Jamais", "Moins d'un an", "1 à 5 ans", "Plus de 5 ans"], sc: [0, 1, 2, 3] },
      { id: "ops", l: "Nombre d'achats ou de ventes en bourse sur les 12 derniers mois", o: ["Aucun", "1 à 5", "6 à 20", "Plus de 20"], sc: [0, 1, 2, 3] },
      { id: "gestion", l: "Tu préfères…", o: ["Décider seul", "Suivre une méthode claire"] },
      { id: "bqPea", l: "Ton PEA est (ou sera) chez…", o: BQ, aide: BQAIDE },
      { id: "bqCto", l: "Ton compte-titres est (ou sera) chez…", o: BQ, aide: BQAIDE }
    ] },
    { t: "Ton rapport au risque", s: "La question la plus importante : comment tu vis une baisse.", q: [
      { id: "baisse", l: "Ton portefeuille perd 20 % en quelques mois. Tu…", o: ["Vends tout", "Vends une partie", "Ne touches à rien", "Rachètes, c'est moins cher"], sc: [0, 1, 2, 3] },
      { id: "perte", l: "Sur une année, la baisse maximale que tu peux supporter sans paniquer", o: ["5 %", "10 %", "20 %", "30 % ou plus"], sc: [0, 1, 2, 3] },
      { id: "choix", l: "Pour 10 000 € placés un an, tu choisis…", o: ["Entre −2 % et +4 %", "Entre −10 % et +12 %", "Entre −20 % et +25 %", "Entre −35 % et +45 %"], sc: [0, 1, 2, 3] },
      { id: "perso", l: "Les gens qui te connaissent te décrivent comme…", o: ["Très prudent", "Prudent", "Prêt à prendre des risques mesurés", "Joueur"], sc: [0, 1, 2, 3] }
    ] },
    { t: "Tes préférences", s: "Pour finir.", q: [
      { id: "esg", l: "L'investissement responsable (critères environnementaux et sociaux), pour toi…", o: ["C'est important", "C'est un plus", "Indifférent"] },
      { id: "exclu", l: "Des secteurs que tu ne veux pas financer ? (facultatif)", txt: true }
    ] }
  ];
  var PROFILS = [
    { n: "Prudent", c: "#9BB3C9", act: "20 à 30 %", sur: "70 à 80 %", txt: "Priorité à la sécurité. La bourse reste minoritaire, le reste sur des supports peu risqués (livrets, fonds euros, obligations courtes)." },
    { n: "Équilibré", c: "#E8B84B", act: "40 à 60 %", sur: "40 à 60 %", txt: "Un partage entre la croissance de la bourse et la stabilité. Tu acceptes des baisses passagères pour un meilleur rendement sur la durée." },
    { n: "Dynamique", c: "#34D399", act: "60 à 80 %", sur: "20 à 40 %", txt: "La bourse est le moteur du patrimoine. Tu acceptes des baisses marquées en échange d'un potentiel plus élevé sur 8 ans et plus." },
    { n: "Offensif", c: "#F87171", act: "80 à 100 %", sur: "0 à 20 %", txt: "Recherche de performance maximale sur le long terme. Une baisse de 30 % ou plus est possible et doit être supportable pour toi." }
  ];

  function qs() { var L = []; Q.forEach(function (s) { s.q.forEach(function (q) { L.push(q); }); }); return L; }
  function repondu(q) { var v = P.rep[q.id]; if (q.o && !q.m && typeof v === "number" && v >= q.o.length) return false; if (q.txt) return true; if (q.m) return v && v.length; return v !== undefined && v !== null && v !== ""; }
  function complet() { return qs().every(repondu); }
  function sc(id) { var q = qs().filter(function (x) { return x.id === id; })[0], v = P.rep[id]; return q && q.sc && v !== undefined ? q.sc[v] : null; }
  function moy(ids) { var t = 0, n = 0; ids.forEach(function (i) { var s = sc(i); if (s !== null) { t += s; n++; } }); return n ? t / n : 0; }
  function num(id) { var v = Number(P.rep[id]); return isFinite(v) && v >= 0 ? v : 0; }
  function eur(v) { return Math.round(v).toLocaleString("fr-FR") + " €"; }

  // Part de l'épargne calculée à partir des montants, au lieu de la demander (Manu, 13/12/2026)
  function partSc() { var ep = num("epargne"), c = num("cap0"); if (!(ep > 0) || P.rep.cap0 === undefined || P.rep.cap0 === "") return null; var r = c / ep; return r < 0.1 ? 3 : r < 0.25 ? 2 : r <= 0.5 ? 1 : 0; }
  function repere(id) {
    var rev = num("rev"), chg = num("chg"), ep = num("epargne"), reste = Math.max(0, rev - chg);
    if (id === "cap0") {
      var cMin = Math.max(0, ep - chg * 6), cMax = Math.max(0, ep - chg * 3), v = num("cap0"), t = [];
      if (ep > 0 && P.rep.cap0 !== undefined && P.rep.cap0 !== "") t.push("Soit " + Math.round(v / ep * 100) + " % de ton épargne.");
      t.push(cMax > 0 ? "Mon repère : " + eur(cMin) + " à " + eur(cMax) + ", ton épargne moins 3 à 6 mois de charges gardés de côté." : "Mon repère : garde d'abord 3 à 6 mois de charges de côté avant de placer un capital de départ.");
      if (cMax > 0 && v > cMax) t.push("C'est au-dessus de mon repère, tu entames ton épargne de précaution.");
      return t.join(" ");
    }
    if (id === "mens0") {
      var mMin = Math.round(reste * 0.25 / 10) * 10, mMax = Math.round(reste * 0.5 / 10) * 10, m = num("mens0");
      if (!(reste > 0)) return "Mon repère : il ne te reste rien après tes charges, commence sans versement mensuel.";
      return "Mon repère : " + eur(mMin) + " à " + eur(mMax) + " par mois, 25 à 50 % de ce qui te reste après tes charges." + (m > mMax ? " C'est au-dessus de mon repère." : "");
    }
    return "";
  }
  function resultat() {
    var tol = moy(["baisse", "perte", "choix", "perso"]), hor = sc("hor"), capa = (function () { var t = 0, n = 0; ["stab", "precau", "credit"].forEach(function (i) { var s = sc(i); if (s !== null) { t += s; n++; } }); var ps = partSc(); if (ps !== null) { t += ps; n++; } return n ? t / n : 0; })();
    var kOk = 0; ["k1", "k2", "k3", "k4", "k5", "k6"].forEach(function (k) { var q = qs().filter(function (x) { return x.id === k; })[0]; if (P.rep[k] === q.ok) kOk++; });
    var exp = moy(["depuis", "ops"]);
    var niv = Math.min(Math.round(tol), hor === null ? 3 : hor, Math.round(capa) + 1);
    if (sc("liq") === 0) niv = Math.min(niv, 1);
    niv = Math.max(0, Math.min(3, niv));
    var rev = num("rev"), chg = num("chg"), reste = Math.max(0, rev - chg), ep = num("epargne");
    var precMin = chg * 3, precMax = chg * 6;
    var alertes = [];
    if (sc("precau") !== null && sc("precau") < 2) alertes.push("Ton épargne de précaution couvre moins de 3 mois de dépenses. La première étape est de la constituer (3 à 6 mois de charges sur un livret) avant d'investir en bourse.");
    if (hor !== null && hor === 0) alertes.push("Ton horizon est de moins de 2 ans. La bourse n'est pas adaptée à un argent dont tu auras besoin aussi vite.");
    if (sc("credit") === 0) alertes.push("Tes crédits pèsent plus d'un tiers de tes revenus. Rembourser les crédits chers passe avant l'investissement.");
    if (kOk <= 3) alertes.push("Quelques notions de base sont à revoir. L'onglet Méthode et la formation t'aident à investir en comprenant ce que tu fais.");
    var mMin = Math.round(reste * 0.25 / 10) * 10, mMax = Math.round(reste * 0.5 / 10) * 10;
    var cMax = Math.max(0, ep - precMin), cMin = Math.max(0, ep - precMax);
    return { niv: niv, p: PROFILS[niv], tol: tol, capa: capa, hor: hor, kOk: kOk, exp: exp, reste: reste, mMin: mMin, mMax: mMax, cMin: cMin, cMax: cMax, alertes: alertes };
  }

  function avatar(sz) {
    if (P.photo) return '<img src="' + P.photo + '" alt="">';
    var i = ((P.prenom || "").charAt(0) + (P.nom || "").charAt(0)).toUpperCase();
    return i ? "<b>" + esc(i) + "</b>" : '<svg class="t2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><circle class="f" cx="12" cy="8" r="4"/><path class="f" d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6z"/></svg>';
  }
  function majAvatar() { var a = $("avt"); if (a) a.innerHTML = avatar(); }

  var MOI_MANU = "8385d4c3-904f-4a0f-a620-3de0a708c642";
  function infoBtn() {
    if (!P.fait) return "";
    var R = resultat();
    // Bouton de contrôle, compte de Manu seulement (24/12 12h02) : affiche l'appli comme un membre à un seul portefeuille
    var v = USER && USER.id === MOI_MANU ? '<button class="pfi pfv' + (B360P.seul ? " on" : "") + '" id="pf-seul" type="button" aria-pressed="' + B360P.seul + '" aria-label="' + (B360P.seul ? "Revenir à tous mes portefeuilles" : "Voir l'appli avec un seul portefeuille") + '"><svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.2h14.5A2.5 2.5 0 0 1 21 10.7v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.7V6.7a2.2 2.2 0 0 1 2.2-2.2h11.3v3.7"/><circle cx="16.7" cy="14.2" r="1" fill="currentColor"/></svg></button>' : "";
    return '<div class="pfitop' + (v ? " v3" : "") + '">' + v + '<span class="pfpill" style="--pc:' + R.p.c + '">Profil ' + esc(R.p.n) + '</span><button class="pfi' + (INFO ? " on" : "") + '" id="pf-info" aria-label="Mon profil investisseur et ses raisons">i</button></div>';
  }
  function lib(id) { var q = qs().filter(function (x) { return x.id === id; })[0], v = P.rep[id]; return q && q.o && v !== undefined && q.o[v] !== undefined ? q.o[v] : "non renseigné"; }
  function infoCarte() {
    if (!INFO || !P.fait) return "";
    var R = resultat(), B = window.__B360 || {}, cap = B.cap || 0, mens = B.mens || 0, ep = num("epargne"), chg = num("chg");
    var bloc = function (titre, lignes) { return '<div class="pfib"><b>' + titre + "</b>" + lignes.map(function (l) { return "<p>" + l + "</p>"; }).join("") + "</div>"; };
    var cmp = function (v, a, b, quoi) {
      if (b < 50) return v > 0 ? "<em>Attention, ton questionnaire ne conseille pas de " + quoi + " pour l'instant.</em>" : "Conforme à ton questionnaire.";
      if (v > b) return "<em>Attention, c'est plus que ce que ton questionnaire conseille (" + eur(b) + " au maximum).</em>";
      if (v < a) return "C'est sous le bas de ta fourchette, c'est prudent.";
      return "Dans ta fourchette.";
    };
    var H = [];
    // 1. Le profil et ses raisons
    var ps = partSc(), niv = R.niv, contraintes = [];
    var t1 = Math.round(R.tol), hz = R.hor === null ? 3 : R.hor, c1 = Math.round(R.capa) + 1;
    if (t1 === Math.min(t1, hz, c1)) contraintes.push("ton rapport au risque");
    if (hz === Math.min(t1, hz, c1)) contraintes.push("ton horizon");
    if (c1 === Math.min(t1, hz, c1)) contraintes.push("ta capacité à encaisser une baisse");
    H.push(bloc("Ton profil investisseur : " + esc(R.p.n), [
      esc(R.p.txt),
      "Rapport au risque " + R.tol.toFixed(1).replace(".", ",") + " sur 3. Il vient de tes réponses sur une baisse de 20 %, la perte que tu supportes sur un an, ton choix pour 10 000 € placés et la façon dont on te décrit.",
      "Capacité à encaisser une baisse " + R.capa.toFixed(1).replace(".", ",") + " sur 3. Elle vient de la stabilité de tes revenus (" + esc(lib("stab").toLowerCase()) + "), de ton épargne de précaution (" + esc(lib("precau").toLowerCase()) + "), de tes crédits (" + esc(lib("credit").toLowerCase()) + ")" + (ps !== null ? " et de la part de ton épargne que tu veux placer, " + Math.round(num("cap0") / ep * 100) + " %" : "") + ".",
      "Horizon : " + esc(lib("hor").toLowerCase()) + ".",
      "Je retiens le plus prudent des trois. Ici, c'est " + contraintes.join(" et ") + " qui fixe" + (contraintes.length > 1 ? "nt" : "") + " ton profil." + (sc("liq") === 0 ? " Comme tu veux pouvoir récupérer cet argent à tout moment, je plafonne à Équilibré." : ""),
      "Repère pour ce profil : " + R.p.act + " en actions, " + R.p.sur + " sur des supports peu risqués."
    ]));
    // 2. Capital et versement
    H.push(bloc("Capital de départ : " + eur(cap), [
      "Mon repère : " + (R.cMax > 0 ? eur(R.cMin) + " à " + eur(R.cMax) : "aucun pour l'instant") + ".",
      "Pourquoi : ton épargne (" + eur(ep) + ") moins 3 à 6 mois de tes charges (" + eur(chg) + " par mois), à garder sur un livret pour les imprévus. On n'investit en bourse que l'argent dont on n'aura pas besoin avant 5 ans.",
      cmp(cap, R.cMin, R.cMax, "capital de départ")
    ]));
    H.push(bloc("Versement mensuel : " + (mens ? eur(mens) : "aucun"), [
      "Mon repère : " + (R.mMax > 0 ? eur(R.mMin) + " à " + eur(R.mMax) + " par mois" : "aucun pour l'instant") + ".",
      "Pourquoi : 25 à 50 % de ce qui te reste chaque mois après tes charges (" + eur(R.reste) + "). Au-delà, un imprévu t'obligerait à vendre au mauvais moment.",
      cmp(mens, R.mMin, R.mMax, "versement mensuel")
    ]));
    // 3. Pourquoi chaque rubrique du plan
    var tok = cap >= (D.crowd && D.crowd.seuil || 10000), expo = tok ? 85 : 90, maxAct = parseInt(String(R.p.act).split("à")[1], 10) || 100;
    var rub = [
      "Le cœur en 3 ETF dans un PEA : S&P 500 (50 %), Stoxx Europe 600 (40 %) et émergents (10 %). Des milliers d'entreprises pour des frais très bas, et le PEA exonère d'impôt sur le revenu après 5 ans.",
      "Les actions en direct : 40 % maximum, 35 % quand Tokimo est présent, 5 % maximum par action et 2 lignes maximum par secteur. J'achète seulement une société solide (fiche verte) quand son prix est sous ma borne prudente.",
      "L'or et les obligations : 5 % chacun. Ils amortissent les baisses des actions.",
      "Tokimo : 5 % à partir de 10 000 € investis, pour répartir sur au moins 5 projets de 100 €. Argent bloqué 12 à 18 mois, risque de perte en capital.",
      "Le versement du mois va à la poche la plus en retard sur sa part, sans jamais vendre."
    ];
    rub.push(expo > maxAct ? "<em>Attention : ton plan a environ " + expo + " % en actions et ETF actions, plus que le repère de ton profil (" + R.p.act + "). Le portefeuille exemple est pensé pour un horizon de plus de 5 ans. Pour te rapprocher de ton profil, garde la différence sur des supports peu risqués, hors de l'appli.</em>" : "Ton plan a environ " + expo + " % en actions et ETF actions, dans le repère de ton profil (" + R.p.act + ").");
    H.push(bloc("Pourquoi chaque rubrique de ton plan", rub));
    // 4. Points d'attention
    if (R.alertes.length) H.push(bloc("Points d'attention", R.alertes.map(esc)));
    // 5. Actions ajoutées
    var pe = B.perso || [];
    H.push(bloc("Actions ajoutées : " + (pe.length || "aucune"), pe.length ? pe.map(function (a) { return esc(a.nom) + " · " + esc(a.compte) + " · " + String(a.pct).replace(".", ",") + " %. " + (a.v ? "Avis du coach : " + esc(a.v) + (a.avis ? ", " + esc(a.avis) : "") : "Non étudiée, fais-la étudier dans l'onglet Champions."); }) : ["Tu peux en ajouter jusqu'à 3 dans Mon plan, après les avoir fait étudier dans l'onglet Champions."]));
    return '<div class="card pfinfo"><p class="acc" style="margin:0 0 4px">Questionnaire du ' + P.fait.split("-").reverse().join("/") + '.</p>' + H.join("") + '<p class="acc" style="margin:12px 0 0">Repères pédagogiques tirés de ton questionnaire. ' + esc(D.disclaimer || "") + "</p></div>";
  }
  function vConnexion() {
    var h = '<div class="hero col"><div class="eyebrow">Bienvenue</div><h2 class="h2">Connecte-toi</h2><div class="sub">Avec ton compte Trader 360, le même e-mail et le même mot de passe que ton espace membre.</div></div>';
    h += '<div class="card pf"><div class="pfform"><label class="w">E-mail<input id="pf-lmail" type="email" autocomplete="username" inputmode="email"></label><label class="w">Mot de passe<input id="pf-lmdp" type="password" autocomplete="current-password"></label></div><button class="btn" id="pf-login">Me connecter</button><button class="lnk" id="pf-oubli">Mot de passe oublié ?</button></div>';
    $("v-profil").innerHTML = h;
  }
  function vFiche() {
    var h = '<div class="hero col">' + infoBtn() + '<div class="eyebrow">Mon profil</div><h2 class="h2">' + (P.prenom ? "Bonjour " + esc(P.prenom) : "Ton profil investisseur") + '</h2><div class="sub">Tes renseignements et ton questionnaire investisseur. Ils servent à te donner des repères adaptés à ta situation.</div></div>' + infoCarte();
    h += '<div class="card pf"><div class="pfhead"><label class="pfph">' + avatar() + '<input type="file" accept="image/*" id="pf-photo" hidden><span class="pfed"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg></span></label><div class="pfid"><b>' + esc(((P.prenom || "") + " " + (P.nom || "")).trim() || "Membre") + '</b><span class="pfbadge">Membre Trader 360</span><span>' + esc(P.email || "") + '</span></div></div><p class="acc" style="margin:0 0 10px">Ta photo et ton nom sont ceux de ton espace membre. Touche la photo pour la changer, elle change aussi dans ton espace membre.</p><button class="lnk" id="pf-out">Me déconnecter</button></div>';
    var n = qs().filter(repondu).length, tot = qs().length;
    if (!complet()) {
      h += U.sec("Questionnaire investisseur", n + "/" + tot) + '<div class="card"><p class="acc" style="margin:0 0 10px">Environ 5 minutes, ' + Q.length + " parties. Les mêmes thèmes que les questionnaires des banques : ta situation, tes finances, tes objectifs, tes connaissances, ton expérience et ton rapport au risque.</p>" +
        '<div class="pbar"><i style="width:' + Math.round(n / tot * 100) + '%"></i></div><button class="btn" id="pf-go">' + (qs().some(function (q) { return !q.txt && repondu(q); }) ? "Reprendre le questionnaire" : "Commencer le questionnaire") + "</button></div>";
    } else {
      var R = resultat();
      h += U.sec("Mon rapport", P.fait ? "fait le " + P.fait.split("-").reverse().join("/") : "") + '<div class="card"><div class="pfres" style="--pc:' + R.p.c + '"><span class="eyebrow">Ton profil</span><b>' + R.p.n + "</b><p>" + esc(R.p.txt) + "</p></div>";
      h += '<div class="pfjauges">' + jauge("Rapport au risque", R.tol / 3) + jauge("Capacité à encaisser une baisse", R.capa / 3) + jauge("Connaissances", R.kOk / 6) + jauge("Expérience", R.exp / 3) + "</div>";
      h += '<div class="row"><div class="t"><div class="n">Part en actions et ETF actions</div><div class="note">Repère habituel pour un profil ' + R.p.n.toLowerCase() + "</div></div><div class=\"v\">" + R.p.act + "</div></div>";
      h += '<div class="row"><div class="t"><div class="n">Part sur des supports peu risqués</div><div class="note">Livrets, fonds euros, obligations courtes</div></div><div class="v">' + R.p.sur + "</div></div>";
      if (R.reste > 0) h += '<div class="row"><div class="t"><div class="n">Versement mensuel</div><div class="note">Repère : 25 à 50 % de ce qui te reste chaque mois après tes charges (' + eur(R.reste) + ")</div></div><div class=\"v\">" + eur(R.mMin) + " à " + eur(R.mMax) + "</div></div>";
      if (num("epargne") > 0) h += '<div class="row"><div class="t"><div class="n">Capital de départ</div><div class="note">Repère : ton épargne moins 3 à 6 mois de charges gardés de côté</div></div><div class="v">' + (R.cMax > 0 ? eur(R.cMin) + " à " + eur(R.cMax) : "0 €") + "</div></div>";
      if (R.alertes.length) h += '<div class="pfal">' + R.alertes.map(function (a) { return "<p>" + esc(a) + "</p>"; }).join("") + "</div>";
      h += '<p class="acc" style="margin:12px 0 0">Ces repères sont pédagogiques, calculés à partir de tes réponses. ' + esc(D.disclaimer || "Contenu pédagogique, pas un conseil en investissement. Le trading comporte des risques ; résultats individuels non représentatifs.") + "</p>";
      h += '<div class="pfbtns"><button class="btn ghost" id="pf-redo">Refaire le questionnaire</button></div></div>';
      h += U.sec("Audit IA de mon profil") + '<div class="card"><p class="acc" style="margin:0 0 10px">Claude relit ton profil et ton plan, et te dit ce qui colle et ce qui est à revoir. Compte dans tes 4 audits du mois. ' + esc(U.resteTxt("audit")) + '</p><button class="btn" id="pf-ia">Lancer l\'audit de mon profil</button><div id="pf-iaout">' + (P.audit ? '<div class="iares">' + U.mdHtml(P.audit.texte) + '<p class="acc" style="margin-top:10px">Audit du ' + esc(P.audit.date.split("-").reverse().join("/")) + "</p></div>" : "") + "</div></div>";
    }
    h += vPortefeuilles();
    h += vReglages() + (window.__B360Charte ? U.sec("Charte d'utilisation") + window.__B360Charte() : "");
    $("v-profil").innerHTML = h;
  }
  function jauge(l, v) { v = Math.max(0, Math.min(1, v)); return '<div class="pj"><span>' + l + '</span><div class="pbar"><i style="width:' + Math.round(v * 100) + '%"></i></div></div>'; }

  function vEtape() {
    var s = Q[etape], h = '<div class="hero col"><div class="eyebrow">Questionnaire · ' + (etape + 1) + "/" + Q.length + '</div><h2 class="h2">' + s.t + '</h2><div class="sub">' + s.s + "</div></div>";
    h += '<div class="pbar big"><i style="width:' + Math.round(etape / Q.length * 100) + '%"></i></div>';
    s.q.forEach(function (q) {
      var v = P.rep[q.id];
      h += '<div class="card pq"><div class="pql">' + esc(q.l) + "</div>" + (q.aide ? '<p class="acc" style="margin:0 0 8px;font-size:13px">' + esc(q.aide) + "</p>" : "");
      if (q.n) h += '<input class="pfin" type="text" inputmode="numeric" data-q="' + q.id + '" value="' + (v !== undefined ? esc(String(v)) : "") + '" placeholder="Montant en €">' + (q.id === "cap0" || q.id === "mens0" ? '<p class="acc pfrep" id="rep-' + q.id + '" style="margin:8px 0 0;font-size:13px">' + esc(repere(q.id)) + "</p>" : "");
      else if (q.txt) h += '<input class="pfin" type="text" data-q="' + q.id + '" value="' + esc(v || "") + '">';
      else h += '<div class="pqo">' + q.o.map(function (o, i) { var on = q.m ? (v || []).indexOf(i) > -1 : v === i; return '<button class="pqb' + (on ? " on" : "") + '" data-q="' + q.id + '" data-i="' + i + '">' + esc(o) + "</button>"; }).join("") + "</div>";
      h += "</div>";
    });
    h += '<div class="pfbtns"><button class="btn ghost" id="pf-prev">' + (etape ? "Précédent" : "Retour") + '</button><button class="btn" id="pf-next">' + (etape === Q.length - 1 ? "Voir mon profil" : "Suivant") + "</button></div>";
    $("v-profil").innerHTML = h;
  }
  // Ouverture (Manu, 13/12/2026 13h20) : d'abord la connexion au compte Trader 360, puis le questionnaire s'il n'est pas fait
  var INFO = false;
  function pret() { return !SB || (AUTHVU && (!USER || CHARGE)); }
  window.__B360Gate = function () { return pret() && ((SB && !USER) || !P.fait); };
  window.__B360GateMsg = function () { return SB && !USER ? "Connecte-toi d'abord à ton compte Trader 360" : "Pour poursuivre, remplis ton questionnaire investisseur"; };
  var APRES = false;
  function verrou() { if (window.__B360Gate()) U.show("profil"); else if (APRES) { APRES = false; U.show("portefeuille"); } }
  function vIntro() {
    var h = '<div class="hero col"><div class="eyebrow">' + (P.prenom ? "Bienvenue " + esc(P.prenom) : "Bienvenue") + '</div><h2 class="h2">Pour poursuivre, remplis ton questionnaire</h2><div class="sub">Environ 5 minutes. Tes réponses règlent ton plan de départ sur ta situation. Tu pourras changer ton capital ensuite.</div></div>';
    h += '<div class="card"><p class="acc" style="margin:0 0 10px">' + Q.length + " parties, les mêmes thèmes que les questionnaires des banques : ta situation, tes finances, tes objectifs, tes connaissances, ton expérience et ton rapport au risque.</p>" +
      '<button class="btn" id="pf-go">' + (qs().filter(function (q) { return !q.txt && repondu(q); }).length ? "Reprendre le questionnaire" : "Commencer le questionnaire") + '</button>' +
      (USER ? '<button class="lnk" id="pf-out">Me déconnecter</button>' : "") + "</div>";
    $("v-profil").innerHTML = h;
  }
  function render() {
    if (SB && !USER) { vConnexion(); majAvatar(); return; }
    if (!P.fait && pret()) { if (etape === null) vIntro(); else vEtape(); majAvatar(); return; }
    if (SB && !CHARGE) $("v-profil").innerHTML = '<div class="hero col"><div class="eyebrow">Mon profil</div><h2 class="h2">Chargement…</h2></div>';
    else if (etape === null) vFiche(); else vEtape();
    majAvatar();
  }

  function lireNombres() {
    document.querySelectorAll("#v-profil input[data-q]").forEach(function (el) {
      var q = qs().filter(function (x) { return x.id === el.dataset.q; })[0];
      if (q.txt) { P.rep[q.id] = el.value.slice(0, 200); return; }
      var t = el.value.replace(/[\s  €]/g, "").replace(",", ".");
      if (t === "") delete P.rep[q.id]; else if (/^\d+(\.\d+)?$/.test(t)) P.rep[q.id] = Math.round(Number(t));
    });
  }
  function photo(f) {
    var rd = new FileReader();
    rd.onload = function () {
      var img = new Image();
      img.onload = function () {
        var s = 256, c = document.createElement("canvas"); c.width = c.height = s;
        var k = Math.max(s / img.width, s / img.height), w = img.width * k, hh = img.height * k;
        c.getContext("2d").drawImage(img, (s - w) / 2, (s - hh) / 2, w, hh);
        if (!SB || !USER) { P.photo = c.toDataURL("image/jpeg", 0.85); save(); render(); return; }
        U.toast("Envoi de la photo…");
        c.toBlob(function (blob) {
          var chemin = USER.id + "/photo-" + Date.now() + ".jpg";
          SB.storage.from("avatars").upload(chemin, blob, { contentType: "image/jpeg", upsert: false }).then(function (r) {
            if (r.error) { U.toast("Envoi de la photo impossible"); return; }
            var lien = SB.storage.from("avatars").getPublicUrl(chemin).data.publicUrl;
            SB.from("profils").update({ photo_url: lien, photo_source: "app", maj: new Date().toISOString() }).eq("user_id", USER.id).select("user_id").then(function (u) {
              var fin = function (e) { if (e) { U.toast("Photo envoyée, mais pas enregistrée sur ton profil"); return; } P.photo = lien; try { localStorage.setItem(CLE, JSON.stringify(P)); } catch (x) {} render(); U.toast("Photo enregistrée"); };
              if (u.error) return fin(u.error);
              if (!u.data || !u.data.length) SB.from("profils").insert({ user_id: USER.id, photo_url: lien, photo_source: "app" }).then(function (i) { fin(i.error); });
              else fin(null);
            });
          });
        }, "image/jpeg", 0.85);
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  }
  function dossier() {
    var R = resultat(), L = [];
    L.push("CONSIGNES POUR L'IA");
    L.push("Tu es un analyste pédagogique de Trader 360. Tu relis le profil investisseur d'un membre et son plan Bourse 360 (portefeuille long terme, plus de 5 ans : ETF S&P 500, Stoxx Europe 600 et Émergents dans un PEA, quelques actions en direct, or, obligations, crowdfunding Tokimo). Réponds en français, tutoiement, ton direct et bienveillant, sans tiret cadratin. Tu ne donnes pas de conseil personnalisé d'achat ou de vente : tu donnes des repères pédagogiques.");
    L.push("MISSION : AUDIT PROFIL. Dis en 6 à 10 points : la cohérence entre son rapport au risque, sa capacité à encaisser une baisse et son horizon ; si son plan (capital et versement) colle à sa situation ; les points d'attention (épargne de précaution, crédits, horizon, connaissances) ; ce qu'il peut faire concrètement dans l'ordre. Pour chaque point : verdict (cohérent, à surveiller, à revoir) et une raison en une phrase. Termine par : « Contenu pédagogique, pas un conseil en investissement. »");
    L.push("");
    L.push("PROFIL CALCULÉ : " + R.p.n + " (part actions repère " + R.p.act + "). Rapport au risque " + R.tol.toFixed(1) + "/3, capacité " + R.capa.toFixed(1) + "/3, connaissances " + R.kOk + "/6, expérience " + R.exp.toFixed(1) + "/3.");
    L.push("RÉPONSES AU QUESTIONNAIRE :");
    Q.forEach(function (s) { L.push("- " + s.t); s.q.forEach(function (q) { var v = P.rep[q.id], t; if (q.n) t = v !== undefined ? eur(v) : "non renseigné"; else if (q.txt) t = v || "rien"; else if (q.m) t = (v || []).map(function (i) { return q.o[i]; }).join(", "); else t = v !== undefined ? q.o[v] : "non renseigné"; L.push("  " + q.l + " : " + t); }); });
    var B = window.__B360 || {};
    L.push("");
    L.push("PLAN BOURSE 360 ACTUEL : capital " + eur(B.cap || 0) + ", versement mensuel " + eur(B.mens || 0) + ".");
    L.push("Repères calculés : versement " + eur(R.mMin) + " à " + eur(R.mMax) + " par mois, capital de départ " + eur(R.cMin) + " à " + eur(R.cMax) + ".");
    var t = L.join("\n"); while (t.length < 520) t += "\n";
    return t;
  }
  function audit() {
    var box = $("pf-iaout"); box.innerHTML = '<p class="acc" style="margin-top:12px">Audit en cours, compte une à deux minutes…</p>';
    U.relais(dossier(), "audit", box, function (t) {
      P.audit = { texte: t, date: new Date().toISOString().slice(0, 10) }; save(); render();
      mailer("audit", t);
    });
  }

  document.addEventListener("input", function (e) {
    var q = e.target.dataset && e.target.dataset.q;
    if (q !== "cap0" && q !== "mens0") return;
    var v = String(e.target.value).replace(/[\s\u00a0\u202f€]/g, "").replace(",", ".");
    P.rep[q] = /^\d+(\.\d+)?$/.test(v) ? Number(v) : "";
    var el = $("rep-" + q); if (el) el.textContent = repere(q);
  });
  document.addEventListener("change", function (e) {
    var bs = e.target.closest && e.target.closest(".bqsel");
    if (bs) { if (bs.value === "") delete P.rep[bs.dataset.q]; else P.rep[bs.dataset.q] = Number(bs.value); save(); if (window.__B360Render) window.__B360Render(); U.toast("Banque enregistrée"); }
  });
  document.addEventListener("change", function (e) { if (e.target.id === "pf-photo" && e.target.files && e.target.files[0]) photo(e.target.files[0]); });
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t.closest("#v-profil")) return;
    var rgb = t.closest(".rgs");
    if (rgb) {
      if (rgb.dataset.k === "bandeau") RG.bandeau = !RG.bandeau;
      if (rgb.dataset.k === "taille") RG.petit = !RG.petit;
      try { localStorage.setItem("b360-reglages2", JSON.stringify(RG)); } catch (x) {}
      appliquerRG(); var y0 = window.scrollY; render(); window.scrollTo(0, y0); return;
    }
    if (t.closest("#pf-login")) {
      var lm = ($("pf-lmail").value || "").trim(), mp = $("pf-lmdp").value || "";
      if (!lm || !mp) { U.toast("E-mail et mot de passe"); return; }
      t.closest("#pf-login").disabled = true; APRES = true;
      SB.auth.signInWithPassword({ email: lm, password: mp }).then(function (r) {
        if (r.error) { var bt = $("pf-login"); if (bt) bt.disabled = false; U.toast("E-mail ou mot de passe incorrect"); return; }
      });
      return;
    }
    if (t.closest("#pf-oubli")) {
      var om = ($("pf-lmail").value || "").trim();
      if (!om) { U.toast("Entre d'abord ton e-mail"); return; }
      SB.auth.resetPasswordForEmail(om).then(function () { U.toast("Si ce compte existe, un lien t'a été envoyé par mail"); });
      return;
    }
    if (t.closest("#pf-out")) { SB.auth.signOut(); try { localStorage.removeItem(CLE); localStorage.removeItem(B360P.K("b360-positions")); } catch (x) {} P = { rep: {} }; POS.liste = []; POS.hist = []; return; }
    if (t.closest("#pf-go")) { var i = 0; while (i < Q.length - 1 && Q[i].q.every(repondu)) i++; etape = i; render(); window.scrollTo(0, 0); return; }
    if (t.closest("#pf-info")) { INFO = !INFO; var y1 = window.scrollY; render(); window.scrollTo(0, y1); return; }
    if (t.closest("#pf-redo")) { etape = 0; render(); window.scrollTo(0, 0); return; }
    if (t.closest("#pf-ia")) { audit(); return; }
    var b = t.closest(".pqb");
    if (b) {
      lireNombres();
      var q = qs().filter(function (x) { return x.id === b.dataset.q; })[0], i2 = Number(b.dataset.i);
      if (q.m) { var v = (P.rep[q.id] || []).slice(), k = v.indexOf(i2), rien = q.o.length - 1; if (k > -1) v.splice(k, 1); else { if (i2 === rien) v = []; else v = v.filter(function (x) { return x !== rien; }); v.push(i2); } P.rep[q.id] = v; }
      else P.rep[q.id] = i2;
      save(); var y = window.scrollY; render(); window.scrollTo(0, y); return;
    }
    if (t.closest("#pf-prev")) { lireNombres(); save(); etape = etape ? etape - 1 : null; render(); window.scrollTo(0, 0); return; }
    if (t.closest("#pf-next")) {
      lireNombres();
      var manque = Q[etape].q.filter(function (q) { return !repondu(q); });
      if (manque.length) { save(); U.toast("Réponds à toutes les questions de cette partie"); return; }
      var fini = etape === Q.length - 1;
      if (fini) { P.fait = new Date().toISOString().slice(0, 10); etape = null; } else etape++;
      var applique = null;
      if (fini && !P.planRegle) {
        var Rf = resultat(), cap = Rf.cMax >= 50 ? Math.max(50, Math.floor(Rf.cMin)) : 50, mens = Rf.mMax >= 50 ? Math.max(50, Rf.mMin) : 0;
        P.planRegle = P.fait; applique = [cap, mens];
      }
      save(); render(); window.scrollTo(0, 0);
      if (fini) mailer("rapport", texteRapport());
      if (applique) { U.setPlan(applique[0], applique[1]); U.show("portefeuille"); U.toast("Plan réglé sur le bas de ta fourchette, " + eur(applique[0]) + (applique[1] ? " + " + eur(applique[1]) + " par mois" : "")); }
      return;
    }
  });
  if (SB) {
    SB.auth.onAuthStateChange(function (ev, session) {
      var u = session && session.user ? session.user : null;
      AUTHVU = true;
      if (window.__DANS && u && window.__DANS.proprio(u.id)) { location.reload(); return; }
      if ((u && u.id) === (USER && USER.id) && CHARGE) return;
      USER = u; CHARGE = false; setTimeout(charte, 0);
      if (B360P.seul && !(u && u.id === MOI_MANU)) { try { localStorage.removeItem("b360-vue-seul"); } catch (x) {} location.reload(); return; }
      if (USER) chargerCompte(); else { CHARGE = true; render(); verrou(); }
    });
  }
  // ---------- Mes comptes réels, PEA et CTO en lecture seule (Manu, 12/12 18h50) ----------
  // Alimenté plus tard par le service d'agrégation (Powens, devis demandé le 12/12). L'appli ne fait que lire.
  var CR = { charge: false, liste: [] };
  function eurC(n) { return (Math.round(n * 100) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"; }
  function rendreComptes(el) {
    el = el || $("cpt-reels"); if (!el) return;
    if (B360P.actif !== "moi") { el.innerHTML = ""; return; } // comptes bancaires reliés : portefeuille adulte seulement
    var h = U.sec("Mes comptes réels", "lecture seule") + '<div class="card cr">';
    var PT = window.__B360PosTot ? window.__B360PosTot() : null;
    if (USER && PT && PT.n) {
      var perfT = PT.b ? (PT.v - PT.b) / PT.b * 100 : null, H0 = POS.hist[0];
      h += '<p class="acc" style="margin:0 0 6px">Tes positions saisies dans Mon portefeuille, aux cours du ' + new Date(window.BOURSE.majLe + "T12:00:00").toLocaleDateString("fr-FR") + '.</p>';
      Object.keys(PT.comptes).forEach(function (k) { var c = PT.comptes[k], pf = c.b ? (c.v - c.b) / c.b * 100 : null; h += '<div class="row"><div class="t"><div class="n">' + U.esc(k) + ' · saisie manuelle</div><div class="note">Versé ' + eurC(c.b) + '</div></div><div class="v">' + eurC(c.v) + (pf == null ? "" : '<div class="note ' + (pf >= 0 ? "t-up" : "t-dn") + '">' + (pf >= 0 ? "+" : "") + pf.toFixed(2).replace(".", ",") + " %</div>") + "</div></div>"; });
      h += '<div class="row"><div class="t"><div class="n"><b>Total réel</b></div><div class="note">Versé ' + eurC(PT.b) + (H0 && H0.jour !== new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }) ? " · suivi depuis le " + H0.jour.split("-").reverse().join("/") + ", " + eurC(Number(H0.valeur)) + " ce jour-là" : "") + '</div></div><div class="v"><b>' + eurC(PT.v) + "</b>" + (perfT == null ? "" : '<div class="note ' + (perfT >= 0 ? "t-up" : "t-dn") + '">' + (perfT >= 0 ? "+" : "") + perfT.toFixed(2).replace(".", ",") + " %</div>") + '</div></div><div class="ialine"></div>';
    }
    if (!SB) { el.innerHTML = h + '<p class="acc" style="margin:0">Connexion indisponible pour le moment.</p></div>'; return; }
    if (!USER) {
      h += '<p class="acc" style="margin:0 0 10px">Relie ton PEA et ton compte-titres pour suivre leur vraie progression ici, à côté de la projection. Connecte-toi d\'abord avec ton compte Trader 360.</p><button class="btn" id="cr-login">Me connecter</button></div>';
      el.innerHTML = h; return;
    }
    if (!CR.charge) {
      el.innerHTML = h + '<p class="acc" style="margin:0">Chargement de tes comptes…</p></div>';
      SB.from("bourse_comptes_reels").select("banque, type_compte, valeur, versements, maj").eq("user_id", USER.id).order("type_compte").then(function (r) {
        CR.charge = true; CR.liste = r.error ? [] : (r.data || []); rendreComptes();
      });
      return;
    }
    if (!CR.liste.length) {
      h += '<p class="acc" style="margin:0 0 10px">Relie ton PEA et ton compte-titres (BoursoBank, Trade Republic et autres courtiers) pour voir leur valeur réelle et leur progression. Lecture seule, aucun ordre ni virement n\'est possible depuis l\'appli.</p>' +
        '<button class="btn" id="cr-relier">Relier mes comptes</button>' +
        '<p class="acc" id="cr-info" style="margin:10px 0 0;display:none">La connexion s\'ouvre bientôt avec notre partenaire agréé pour la lecture des comptes. Tu seras prévenu dès qu\'elle est disponible.</p></div>';
      el.innerHTML = h; return;
    }
    var tot = 0, ver = 0, okV = true;
    CR.liste.forEach(function (c) {
      var v = Number(c.valeur) || 0, b = c.versements == null ? null : Number(c.versements);
      tot += v; if (b == null) okV = false; else ver += b;
      var perf = b ? (v - b) / b * 100 : null;
      h += '<div class="row"><div class="t"><div class="n">' + U.esc(c.banque) + " · " + U.esc(c.type_compte) + '</div><div class="note">Mis à jour le ' + (c.maj ? new Date(c.maj).toLocaleDateString("fr-FR") : "?") + '</div></div><div class="v">' + eurC(v) + (perf == null ? "" : '<div class="note ' + (perf >= 0 ? "t-up" : "t-dn") + '">' + (perf >= 0 ? "+" : "") + perf.toFixed(2).replace(".", ",") + " %</div>") + "</div></div>";
    });
    h += '<div class="row"><div class="t"><div class="n"><b>Total</b></div>' + (okV ? '<div class="note">Versé ' + eurC(ver) + "</div>" : "") + '</div><div class="v"><b>' + eurC(tot) + "</b></div></div>";
    h += '<p class="acc" style="margin:10px 0 0">Valeurs lues chez ta banque, en lecture seule.</p><div class="crb"><button class="btn ghost" id="cr-maj">Mettre à jour</button><button class="btn ghost" id="cr-relier">Relier un autre compte</button></div></div>';
    el.innerHTML = h;
  }
  window.__B360Comptes = rendreComptes;

  // ---------- Mes positions réelles, saisie manuelle (Manu, 13/12 13h48) ----------
  // Table bourse_positions (une ligne par titre détenu) et bourse_positions_hist (une valeur par jour). L'appli calcule, le membre saisit.
  var POS = { liste: [], hist: [] }, HISTFAIT = false;
  try { POS.liste = JSON.parse(localStorage.getItem(B360P.K("b360-positions")) || "[]") || []; } catch (x) { POS.liste = []; }
  function posGarder() { try { localStorage.setItem(B360P.K("b360-positions"), JSON.stringify(POS.liste)); } catch (x) {} }
  function posRendu() { if (window.__B360Render) window.__B360Render(); rendreComptes(); }
  // Placements Tokimo du mode objectif (Manu, 24/12/2026 12h48)
  function tokCharger() { SB.from("bourse_tokimo").select("id, portefeuille, nom, montant, taux, debut, duree_mois, statut, interets_recus").eq("user_id", USER.id).order("cree_le").then(function (r) { if (r.error) return; window.__B360Tok = r.data || []; window.__B360TokPret = true; posRendu(); }); }
  function tokFait(fin) { return function (r) { if (r.error) { U.toast("Enregistrement impossible, réessaie"); return; } if (fin) fin(); tokCharger(); }; }
  window.__B360Tokimo = {
    ajouter: function (t, fin) { if (!SB || !USER) return; t.portefeuille = B360P.actif; SB.from("bourse_tokimo").insert(t).select("id").then(tokFait(fin)); },
    maj: function (id, ch, fin) { if (!SB || !USER) return; SB.from("bourse_tokimo").update(ch).eq("id", id).eq("user_id", USER.id).then(tokFait(fin)); },
    retirer: function (id) { if (!SB || !USER) return; SB.from("bourse_tokimo").delete().eq("id", id).eq("user_id", USER.id).then(tokFait()); }
  };
  // Achats vendus du mode objectif par achat (Manu, 24/12/2026 13h24)
  function cyclesCharger() { if (!SB || !USER || !B360P.societe || USER.id !== MOI_MANU) return; SB.from("bourse_cycles").select("portefeuille, nom, debut, fin, verse, recu, dont_tokimo, objectif, detail").eq("user_id", USER.id).order("fin", { ascending: false }).then(function (r) { if (!r.error && r.data) { window.__B360Cycles = r.data; posRendu(); } }); }
  function posCharger() {
    if (!SB || !USER) return;
    SB.from("bourse_positions").select("id, compte, isin, nom, quantite, pru, valeur_manuelle, maj, niveau, achete_le").eq("user_id", USER.id).eq("portefeuille", B360P.actif).order("maj").then(function (r) {
      if (r.error) return; POS.liste = r.data || []; posGarder(); posRendu();
    });
    if (B360P.societe && USER.id === MOI_MANU) tokCharger();
    cyclesCharger();
    if (B360P.actif === "moi") SB.from("bourse_positions_hist").select("jour, valeur, verse").eq("user_id", USER.id).order("jour").then(function (r) { if (!r.error) { POS.hist = r.data || []; rendreComptes(); } });
  }
  window.__B360Pos = {
    liste: function () { return POS.liste; },
    hist: function () { return POS.hist; },
    ajouter: function (p, fin) {
      if (!SB || !USER) { U.toast("Connecte-toi pour enregistrer tes positions"); return; }
      p.user_id = USER.id; p.portefeuille = B360P.actif;
      SB.from("bourse_positions").insert(p).select("id, compte, isin, nom, quantite, pru, valeur_manuelle, maj, niveau, achete_le").then(function (r) {
        if (r.error || !r.data || !r.data[0]) { U.toast("Enregistrement impossible, réessaie"); if (fin) fin(false); return; }
        POS.liste.push(r.data[0]); posGarder(); if (fin) fin(true); posRendu(); U.toast("Position enregistrée");
      });
    },
    retirer: function (id) {
      if (!SB || !USER) return;
      SB.from("bourse_positions").delete().eq("id", id).eq("user_id", USER.id).then(function (r) {
        if (r.error) { U.toast("Suppression impossible, réessaie"); return; }
        POS.liste = POS.liste.filter(function (x) { return x.id !== id; }); posGarder(); posRendu(); U.toast("Position retirée");
      });
    },
    // Clôture d'un cycle (mode cycle, 24/12/2026) : archive et vidage dans une seule opération côté serveur
    clore: function (nom, objectif, recu, fin) {
      if (!SB || !USER) { fin(false); return; }
      SB.rpc("bourse_clore_cycle", { p_portefeuille: B360P.actif, p_nom: nom, p_objectif: objectif, p_recu: recu }).then(function (r) {
        if (r.error) { fin(false); return; } POS.liste = []; posGarder(); fin(true);
      }, function () { fin(false); });
    },
    noter: function (valeur, verse) {
      if (HISTFAIT || !SB || !USER || !POS.liste.length || B360P.actif !== "moi") return; // historique : portefeuille adulte seulement HISTFAIT = true;
      var jour = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
      SB.from("bourse_positions_hist").upsert({ user_id: USER.id, jour: jour, valeur: Math.round(valeur * 100) / 100, verse: Math.round(verse * 100) / 100 }, { onConflict: "user_id,jour" }).then(function () {
        var i = POS.hist.findIndex(function (h) { return h.jour === jour; }), row = { jour: jour, valeur: valeur, verse: verse };
        if (i > -1) POS.hist[i] = row; else POS.hist.push(row);
      });
    }
  };
  // Compte connecté et compteur d'audits et d'études du membre (table bourse_usages, lecture seule pour lui)
  window.__B360Auth = { connecte: false, usage: {}, token: function () { return SB ? SB.auth.getSession().then(function (s) { return s && s.data && s.data.session ? s.data.session.access_token : ""; }) : Promise.resolve(""); } };
  // FAQ et questions du membre (21/12/2026, Manu) : tables faq et faq_questions, app « bourse ».
  // La réponse est écrite par la tâche de 8h et 18h ; elle arrive en direct (temps réel) dans la cloche.
  var FAQ = { faq: [], qs: [], pret: false, canal: null };
  function faqMaj() { if (window.__B360Render) window.__B360Render(); if (window.__B360FaqVue) window.__B360FaqVue(); }
  function majCharger(fin) {
    if (!SB) return;
    SB.from("bourse_maj").select("jour, le, statut, raison").order("le", { ascending: false }).limit(15).then(function (r) { if (!r.error) { window.__B360MajStat = r.data || []; faqMaj(); } if (fin) fin(); });
  }
  // Rafraîchir les cours à la demande (Manu, 21/12 12h47)
  // v149 (23/12) : au retour dans l'appli, iOS peut laisser la connexion figée. Sans réponse en 12 s, on rend la main.
  window.__B360Rafraichir = function (fini) {
    var rendu = false, fin = function (ok, msg, fige) { if (rendu) return; rendu = true; clearTimeout(garde); if (fini) fini(ok, msg, fige); };
    var garde = setTimeout(function () { fin(false, "Pas de réponse, l'appli se recharge", true); }, 12000);
    if (!SB || !USER) { if (fin) fin(false, "Connecte-toi pour rafraîchir les cours"); return; }
    SB.functions.invoke("bourse-cours", { body: {} }).then(function (r) {
      var d = r && r.data;
      if (r.error || !d || !d.cours) { majCharger(); if (fin) fin(false, "Rafraîchissement impossible, réessaie dans quelques minutes"); return; }
      var neuf = window.__B360Cours ? window.__B360Cours(d.cours) : false;
      majCharger(function () { if (fin) fin(true, d.manque && d.manque.length ? "Cours rafraîchis, sauf " + d.manque.join(", ") : neuf ? "Cours rafraîchis" : "Les cours sont déjà à jour"); });
    }, function () { if (fin) fin(false, "Rafraîchissement impossible, réessaie dans quelques minutes"); });
  };
  // v147 (Manu, 23/12 15h28) : la mise à jour se fait seule, sans action du membre.
  // À l'ouverture, au retour dans l'appli, puis toutes les 10 minutes : on lit les cours en base, et si un cours
  // est en retard, si le dernier passage est incomplet ou s'il date de plus d'une heure, on relance la lecture.
  var AUTO = { vu: 0, essai: 0, pose: false };
  function autoCours() {
    if (!SB || !USER || document.hidden || Date.now() - AUTO.vu < 60000) return;
    var ac = document.activeElement; if (ac && /^(INPUT|TEXTAREA|SELECT)$/.test(ac.tagName)) return; // jamais pendant une saisie
    AUTO.vu = Date.now();
    // Connexion figée : l'appli se recharge seule, une fois par 10 minutes au plus, jamais pendant une saisie.
    var recharge = function () {
      window.__B360AutoEnCours = false;
      var a = document.activeElement, t = 0; if (document.hidden || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
      try { t = +sessionStorage.getItem("b360-recharge") || 0; if (Date.now() - t < 600000) return; sessionStorage.setItem("b360-recharge", Date.now()); } catch (e) { return; }
      location.reload();
    };
    var garde = setTimeout(recharge, 12000);
    var fini = function (ok, msg, fige) { clearTimeout(garde); if (fige === true) { recharge(); return; } window.__B360AutoEnCours = false; majCharger(); };
    if (!AUTO.essai) window.__B360AutoEnCours = true;
    Promise.all([
      SB.from("bourse_cours").select("cle, cours, varj, cloture, attendu, src, maj"),
      SB.from("bourse_maj").select("jour, le, statut, raison").order("le", { ascending: false }).limit(1)
    ]).then(function (r) {
      clearTimeout(garde);
      var L = (!r[0].error && r[0].data) || [], m = !r[1].error && r[1].data && r[1].data[0];
      if (L.length && window.__B360Cours) window.__B360Cours(L);
      var der = L.reduce(function (x, y) { return Math.max(x, new Date(y.maj).getTime() || 0); }, 0);
      var faire = !L.length || Date.now() - der > 3600000 || (m && m.statut !== "ok") || L.some(function (y) { return y.attendu && y.cloture && y.cloture < y.attendu; });
      if (!faire || Date.now() - AUTO.essai < 5 * 60000) { fini(); return; }
      AUTO.essai = Date.now();
      window.__B360Rafraichir(fini);
    }).catch(function () { fini(); });
  }
  function faqCharger(u) {
    var moi = u || USER;
    if (!SB || !moi) { FAQ.qs = []; FAQ.pret = false; return; }
    autoCours();
    if (!AUTO.pose) { AUTO.pose = true; setInterval(autoCours, 10 * 60000); document.addEventListener("visibilitychange", autoCours); }
    Promise.all([
      SB.from("faq").select("id, categorie, question, reponse, ordre").eq("app", "bourse").order("ordre"),
      SB.from("faq_questions").select("id, question, statut, reponse, repondu_le, lu, cree_le").eq("app", "bourse").eq("user_id", moi.id).order("cree_le", { ascending: false }).limit(30)
    ]).then(function (r) {
      if (!r[0].error) FAQ.faq = r[0].data || [];
      if (!r[1].error) FAQ.qs = r[1].data || [];
      FAQ.pret = true; faqMaj();
    });
    if (!FAQ.canal) FAQ.canal = SB.channel("faq-" + moi.id).on("postgres_changes", { event: "UPDATE", schema: "public", table: "faq_questions", filter: "user_id=eq." + moi.id }, function (p) {
      var n = p.new || {}, i = FAQ.qs.findIndex(function (x) { return x.id === n.id; });
      if (i > -1) { var avant = FAQ.qs[i].statut; FAQ.qs[i] = Object.assign(FAQ.qs[i], n); if (avant !== "repondu" && n.statut === "repondu") U.toast("Tu as une réponse à ta question"); }
      faqMaj();
    }).subscribe();
  }
  window.__B360Faq = {
    etat: function () { return FAQ; },
    connecte: function () { return !!(SB && USER); },
    nonLues: function () { return FAQ.qs.filter(function (q) { return q.statut === "repondu" && !q.lu; }); },
    poser: function (texte, fin) {
      if (!SB || !USER) { U.toast("Connecte-toi pour poser ta question"); if (fin) fin(false); return; }
      SB.from("faq_questions").insert({ app: "bourse", question: texte }).select("id, question, statut, reponse, repondu_le, lu, cree_le").then(function (r) {
        if (r.error || !r.data || !r.data[0]) { U.toast(r.error && /5 questions/.test(r.error.message) ? "Tu as déjà posé 5 questions aujourd'hui" : "Envoi impossible, réessaie"); if (fin) fin(false); return; }
        FAQ.qs.unshift(r.data[0]); if (fin) fin(true); faqMaj();
      });
    },
    lire: function () {
      var ids = FAQ.qs.filter(function (q) { return q.statut === "repondu" && !q.lu; }).map(function (q) { return q.id; });
      if (!ids.length || !SB || !USER) return;
      FAQ.qs.forEach(function (q) { if (ids.indexOf(q.id) > -1) q.lu = true; });
      SB.from("faq_questions").update({ lu: true }).in("id", ids).then(function () {}); faqMaj();
    }
  };
  function majAuth(u) {
    var A = window.__B360Auth; A.connecte = !!u; A.usage = {};
    if (u) setTimeout(function () { faqCharger(u); }, 0); else { FAQ.qs = []; }
    var fin = function () { if (window.__B360Render) window.__B360Render(); if (u) render(); if (u) setTimeout(retourPowens, 0); };
    if (!u) { fin(); return; }
    var m = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }).slice(0, 7);
    SB.from("bourse_usages").select("type, n").eq("user_id", u.id).eq("mois", m).then(function (r) {
      (r.data || []).forEach(function (x) { A.usage[x.type] = x.n; }); fin();
    }, fin);
  }
  if (SB) SB.auth.onAuthStateChange(function (ev, session) { var u = session && session.user ? session.user : null; if (ev === "TOKEN_REFRESHED") return; setTimeout(function () { majAuth(u); }, 0); });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("#cr-login, #cr-relier, #cr-maj");
    if (!t) return;
    if (t.id === "cr-login") { U.show("profil"); window.scrollTo(0, 0); return; }
    if (t.id === "cr-maj") { synchro(true); return; }
    // Powens (14/12) : la fonction serveur crée l'accès lecture seule et renvoie l'adresse de la fenêtre de connexion bancaire
    if (!SB || !USER) { U.show("profil"); return; }
    t.disabled = true; t.textContent = "Ouverture…";
    SB.functions.invoke("bourse-powens", { body: { action: "lien", retour: location.origin + location.pathname + "?powens=1" } }).then(function (r) {
      var d = r.data || {};
      if (d.url) { location.href = d.url; return; }
      t.disabled = false; t.textContent = "Relier mes comptes";
      if (d.pas_pret) { var i = $("cr-info"); if (i) i.style.display = ""; return; }
      U.toast("Connexion bancaire indisponible, réessaie plus tard");
    }, function () { t.disabled = false; t.textContent = "Relier mes comptes"; U.toast("Connexion bancaire indisponible, réessaie plus tard"); });
  });
  // Retour de la fenêtre Powens (?powens=1&connection_id=… ou &error=…) puis relecture des comptes
  var RETOUR = /[?&]powens=1/.test(location.search), SYNC = false;
  function synchro(manuel) {
    if (!SB || !USER || SYNC) return; SYNC = true;
    if (manuel) U.toast("Mise à jour de tes comptes…");
    SB.functions.invoke("bourse-powens", { body: { action: "sync" } }).then(function (r) {
      SYNC = false; var d = r.data || {};
      if (d.erreur) U.toast("Lecture des comptes impossible pour le moment");
      else if (manuel || RETOUR) U.toast(d.comptes ? d.comptes + " compte" + (d.comptes > 1 ? "s" : "") + " à jour" : "Aucun PEA ni compte-titres trouvé");
      CR.charge = false; CR.liste = []; rendreComptes();
    }, function () { SYNC = false; U.toast("Lecture des comptes impossible pour le moment"); });
  }
  function retourPowens() {
    if (!RETOUR || !USER) return;
    var err = /[?&]error=/.test(location.search);
    try { history.replaceState(null, "", location.pathname); } catch (x) {}
    U.show("projection");
    if (err) { RETOUR = false; U.toast("Connexion bancaire annulée"); return; }
    synchro(false); RETOUR = false;
  }
  if (SB) SB.auth.onAuthStateChange(function () { CR.charge = false; CR.liste = []; setTimeout(function () { rendreComptes(); }, 0); });


  // ---------- Mes portefeuilles : le mien + enfants (Manu, 18/12/2026 15h29) ----------
  // Deux enfants maximum pour l'instant ; chaque enfant a son portefeuille, ouvert depuis le profil seulement.
  function vPortefeuilles() {
    var E = B360P.enfants, S = B360P.societes, a = B360P.actif;
    var ligne = function (id, nom, note) { return '<div class="row"><div class="t"><div class="n">' + nom + '</div>' + (note ? '<div class="note">' + note + "</div>" : "") + '</div><div class="v">' + (a === id ? '<span class="on">Ouvert</span>' : '<button class="btn sm" data-pfo="' + id + '">Ouvrir</button>') + "</div></div>"; };
    var h = U.sec("Mes portefeuilles", (B360P.societes.length ? "" : E.length + "/" + B360P.max + " enfants")) + '<div class="card pfl">' + ligne("moi", "Mon portefeuille", "");
    var montants = function (e) { var c = e.cap, m = e.mens; try { var c1 = localStorage.getItem("b360-capital@" + e.id), m1 = localStorage.getItem("b360-mensuel@" + e.id); if (c1 !== null) c = Number(c1); if (m1 !== null) m = Number(m1); } catch (x) {} return eurC(c).replace(",00 €", " €") + (m ? " puis " + eurC(m).replace(",00 €", " €") + " par mois" : ""); };
    E.forEach(function (e) { h += ligne(e.id, "Portefeuille de " + U.esc(e.prenom), (e.ne ? (new Date().getFullYear() - e.ne) + " ans · " : "") + montants(e)); });
    S.forEach(function (e) { h += ligne(e.id, U.esc(e.nom), "Entreprise · " + montants(e)); });
    if (E.length < B360P.max) h += '<button class="btn ghost" id="enf-add" style="margin-top:10px">Ajouter un enfant</button>' +
      '<div class="enf-form" id="enf-form" hidden><input id="enf-prenom" maxlength="30" placeholder="Prénom de l\'enfant" autocomplete="off">' +
      '<div class="g2"><input id="enf-ne" inputmode="numeric" maxlength="4" placeholder="Année de naissance"><input id="enf-cap" inputmode="decimal" placeholder="Capital de départ €"></div>' +
      '<input id="enf-mens" inputmode="decimal" placeholder="Versement mensuel € (0 si aucun)"><button class="btn" id="enf-ok">Créer son portefeuille</button></div>';
    else h += '<p class="acc" style="margin:10px 0 0">Deux enfants maximum pour l\'instant.</p>';
    // Entreprises : deux au maximum, même bascule que les enfants (Manu, 24/12/2026 11h08)
    if (S.length < B360P.maxS) h += '<button class="btn ghost" id="soc-add" style="margin-top:10px">Ajouter une entreprise</button>' +
      '<div class="enf-form" id="soc-form" hidden><input id="soc-nom" maxlength="30" placeholder="Nom de l\'entreprise" autocomplete="off">' +
      '<div class="g2"><input id="soc-cap" inputmode="decimal" placeholder="Capital de départ €"><input id="soc-mens" inputmode="decimal" placeholder="Par mois € (ou 0)"></div>' +
      '<button class="btn" id="soc-ok">Créer son portefeuille</button></div>';
    else h += '<p class="acc" style="margin:10px 0 0">Deux entreprises maximum.</p>';
    h += '<p class="acc" style="margin:10px 0 0">Chaque portefeuille a son plan, ses positions et sa projection. On passe de l\'un à l\'autre ici, ou avec l\'icône portefeuille en haut.</p></div>';
    return h;
  }
  function nb(v) { var n = Number(String(v || "").replace(/[\s  €]/g, "").replace(",", ".")); return isFinite(n) ? n : NaN; }
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("#pf-seul, #enf-add, #enf-ok, #soc-add, #soc-ok, [data-pfo]");
    if (!t) return;
    if (t.id === "pf-seul") { try { if (B360P.seul) localStorage.removeItem("b360-vue-seul"); else localStorage.setItem("b360-vue-seul", "1"); localStorage.setItem("b360-vue", "portefeuille"); } catch (x) {} window.scrollTo(0, 0); location.reload(); return; }
    // En vue de contrôle, les vrais portefeuilles sont masqués : pas d'ajout, sinon ils seraient écrasés
    if (B360P.seul) { U.toast("Quitte d'abord la vue à un portefeuille"); return; }
    if (t.id === "enf-add") { var f = $("enf-form"); if (f) { f.hidden = !f.hidden; if (!f.hidden) $("enf-prenom").focus(); } return; }
    if (t.id === "soc-add") { var fs = $("soc-form"); if (fs) { fs.hidden = !fs.hidden; if (!fs.hidden) $("soc-nom").focus(); } return; }
    if (t.id === "soc-ok") {
      var sn = ($("soc-nom").value || "").trim(), sc = nb($("soc-cap").value), sm = $("soc-mens").value.trim() === "" ? 0 : nb($("soc-mens").value);
      if (!sn) { U.toast("Indique le nom de l'entreprise"); return; }
      if (!(sc >= 50)) { U.toast("Capital de départ : 50 € minimum"); return; }
      if (!(sm === 0 || sm >= 50)) { U.toast("Versement mensuel : 0 ou 50 € minimum"); return; }
      var L = B360P.societes.slice(); if (L.length >= B360P.maxS) return;
      var ids = ["s1", "s2"].filter(function (k) { return !L.some(function (x) { return x.id === k; }); })[0];
      L.push({ id: ids, nom: sn.slice(0, 30), cap: sc, mens: sm });
      try { localStorage.setItem("b360-societes", JSON.stringify(L)); localStorage.setItem("b360-capital@" + ids, sc); localStorage.setItem("b360-mensuel@" + ids, sm); localStorage.setItem("b360-actif", ids); localStorage.setItem("b360-vue", "portefeuille"); } catch (x) {}
      window.scrollTo(0, 0); location.reload(); return;
    }
    if (t.dataset.pfo) { try { localStorage.setItem("b360-actif", t.dataset.pfo); localStorage.setItem("b360-vue", "portefeuille"); } catch (x) {} window.scrollTo(0, 0); location.reload(); return; }
    var pr = ($("enf-prenom").value || "").trim(), ne = nb($("enf-ne").value), cap = nb($("enf-cap").value), mens = $("enf-mens").value.trim() === "" ? 0 : nb($("enf-mens").value), an = new Date().getFullYear();
    if (!pr) { U.toast("Indique le prénom"); return; }
    if (!(ne >= an - 17 && ne <= an)) { U.toast("Année de naissance : un enfant de 0 à 17 ans"); return; }
    if (!(cap >= 50)) { U.toast("Capital de départ : 50 € minimum"); return; }
    if (!(mens === 0 || mens >= 50)) { U.toast("Versement mensuel : 0 ou 50 € minimum"); return; }
    var E = B360P.enfants.slice(); if (E.length >= B360P.max) return;
    var id = ["e1", "e2", "e3", "e4"].filter(function (k) { return !E.some(function (x) { return x.id === k; }); })[0];
    E.push({ id: id, prenom: pr.slice(0, 30), ne: ne, cap: cap, mens: mens });
    try { localStorage.setItem("b360-enfants", JSON.stringify(E)); localStorage.setItem("b360-capital@" + id, cap); localStorage.setItem("b360-mensuel@" + id, mens); localStorage.setItem("b360-actif", id); localStorage.setItem("b360-vue", "portefeuille"); } catch (x) {}
    location.reload();
  });
  appliquerRG();
  render();
  rendreComptes();
  if (!SB && window.__B360Gate2 && document.body.classList.contains("gated")) window.__B360Gate2("fige"); // sans connexion possible, pas d'entrée
})();
