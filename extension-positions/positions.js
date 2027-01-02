// ═══════════════════════════════════════════════════════════════════════════════
// POSITIONS BY TRADER 360 · QUANTITÉ AUTO · extension Chrome des membres
// Version membres (01/01/2027), tirée de l'extension d'essai 0.2.0 d'Emmanuel.
//
// Ce qu'elle fait : quand tu poses ou déplaces l'outil de dessin
// « Positions by Trader 360 » sur un graphique Tradovate, elle écrit le nombre
// de contrats calculé par l'outil dans la case quantité de CE graphique.
//
// Ce qu'elle ne fait JAMAIS : cliquer sur un bouton, envoyer, modifier ou annuler
// un ordre, lire ton compte ou tes trades. Elle n'écrit que dans la case quantité.
//
// Réservée aux membres : elle ne pose rien tant que le journal Trader 360 n'a pas
// confirmé un compte actif. Le journal remet un laissez-passer à l'extension quand
// tu y es connecté, et c'est le serveur du journal qui dit oui ou non (voir fond.js).
//
// Elle dort tant qu'aucun outil « Positions by Trader 360 » n'est sur un graphique :
// pas de bandeau, rien à l'écran. L'import des trades est une autre extension, « Journal Trader 360 ».
//
// Comment : Tradovate fait tourner les outils de dessin dans une boîte fermée
// (iframe « jailed ») qui renvoie à la page ce qu'il faut dessiner. L'extension
// lit ce renvoi, y trouve l'étiquette invisible de notre outil (v1.1 ou plus),
// « pos360|numéro du dessin|contrats|ES ou MES|... », et en tire le nombre de
// contrats. Aucun calcul n'est refait ici.
//
// Règle de prudence : elle ne pose un nombre que pour le dessin que TU viens de
// poser ou de modifier. Un dessin déjà là, un changement d'onglet, un déplacement
// du graphique ou une nouvelle bougie ne changent jamais ta case quantité.
//
// Bandeau : 2 clics = remet le nombre de l'outil, 3 clics = réglages (ON / OFF),
// rester appuyé et glisser = le déplacer. 1 clic seul ne fait rien.
// ═══════════════════════════════════════════════════════════════════════════════
(function () {
    "use strict";

    var VERSION = "0.3.5";
    try {
        VERSION = chrome.runtime.getManifest().version;
    } catch (err) {
        /* hors Chrome (tests) */
    }
    var PREFIXE = "pos360|";
    // Compte réel et compte DEMO se comportent pareil (Emmanuel, 02/01/2027, 09h28,
    // « il ne doit pas y avoir de différence »). Remettre true refermerait le réel.
    var DEMO_SEULEMENT = false;
    var CONTRATS_MAX = 999; // garde-fou de lecture, pas une limite de trading
    var SUIVI_MS = 5000; // apres ton relachement, on suit les renvois de l'outil pendant ce temps
    var ATTENTE_MS = 120; // petit delai pour prendre le dernier renvoi d'une serie
    var APERCU_MAX_MS = 60000; // un apercu plus vieux que ca avant ton clic n'est pas pris
    var CLICS_MS = 380; // delai entre deux clics du bandeau pour compter 2 ou 3 clics
    var GLISSE_PX = 5; // au-dela, un appui sur le bandeau devient un deplacement
    var MEMBRE_FRAIS_MS = 15 * 60 * 1000; // on redemande au fond de l'extension au plus tous les quarts d'heure
    var MEMBRE_ATTENTE_MS = 10000; // une position refusée faute de réponse est posée si le oui arrive dans ce délai

    var etat = {
        actif: true,
        place: null, // place du bandeau choisie a la souris { x, y }
        taille: 1, // taille du bandeau, de 0.7 a 2, avec les boutons moins et plus
        tpsl: false, // régler aussi le TP/SL à la distance du dessin, au choix dans les réglages, OFF au départ
        dom: false, // remplir aussi la case du DOM, au choix dans les réglages, OFF au départ
        reduit: false, // bandeau reduit au logo, un clic le rouvre
        deplie: false, // rouvert quelques secondes pour une alerte alors qu'il est reduit
        parDessin: {}, // numero du dessin -> { sig, ne, n }
        nbDessins: 0,
        tAppui: 0, // heure de ton dernier appui dans un graphique ou une fenetre de reglages
        boutonEnfonce: false, // appui maintenu, commence dans un graphique
        dernierClicGraphique: false, // ton dernier relachement etait dans un graphique ou une fenetre de reglages
        suiviJusqua: 0, // on suit les renvois de l'outil jusqu'a cette heure
        moduleClique: null, // le graphique de ton dernier appui
        enAttente: null, // position changee par toi, pas encore ecrite
        apercu: null, // nouveau dessin en cours : son stop suit la souris avant ton 2e clic
        dernierVu: null, // derniere position recue, pour les 2 clics sur le bandeau
        derniereSignaturePosee: null,
        reveille: false, // un outil Positions a été vu sur cette page
        muet: false, // l'extension d'essai d'Emmanuel est chargée aussi : on la laisse faire seule
        membre: null, // null = pas encore de réponse, true = compte actif confirmé, false = non
        raison: "",
        membreVu: 0,
        membreDemande: 0,
        attenteMembre: null // position en attente de la réponse « membre »
    };

    // ── Journal de diagnostic (lu par Claude, rien ne sort du navigateur) ────

    var journal = [];
    var journalSale = false;

    function noter(cle, detail) {
        try {
            var t = Date.now();
            var d = journal[journal.length - 1];
            if (d && d.c === cle) {
                d.n++;
                d.t2 = t;
                d.d = detail;
            } else {
                journal.push({ t: t, c: cle, d: detail, n: 1 });
                if (journal.length > 300) journal.shift();
            }
            journalSale = true;
        } catch (err) {
            /* le journal ne doit jamais gener */
        }
    }

    function viderJournal() {
        if (!journalSale || etat.muet || !etat.reveille) return; // rien dans la page tant qu'aucun outil n'est vu
        journalSale = false;
        try {
            document.documentElement.setAttribute("data-pos360-journal", JSON.stringify(journal.slice(-150)));
        } catch (err) {
            /* rien */
        }
    }

    function resume(p) {
        return p ? p.id + " " + p.contrats + " " + p.nom + " " + p.entree + "/" + p.stop : "";
    }

    // ── Lecture du renvoi de l'outil ─────────────────────────────────────────

    function estLaBoite(source) {
        if (!source) return false;
        var cadres = document.querySelectorAll("iframe");
        for (var i = 0; i < cadres.length; i++) {
            if (cadres[i].contentWindow === source && /\/jailed\//.test(cadres[i].src)) {
                return true;
            }
        }
        return false;
    }

    // Message attendu : { type:"message", data:{ type:"callback", args:{ args:[ { type:"argument", value:{ rendered:{ items:[...] } } } ] } } }
    function trouverItems(d) {
        if (!d || d.type !== "message" || !d.data || d.data.type !== "callback") return null;
        var a = d.data.args && d.data.args.args;
        if (!Array.isArray(a)) return null;
        for (var i = 0; i < a.length; i++) {
            var v = a[i] && a[i].type === "argument" ? a[i].value : null;
            if (v && v.rendered && Array.isArray(v.rendered.items)) return v.rendered.items;
        }
        return null;
    }

    function lirePosition(items) {
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (!it || it.tag !== "Text" || typeof it.key !== "string" || it.key.indexOf(PREFIXE) !== 0) {
                continue;
            }
            var c = it.key.split("|");
            if (c.length < 8) return null;
            var contrats = parseInt(c[2], 10);
            if (!/^\d+$/.test(c[2]) || !(contrats >= 0 && contrats <= CONTRATS_MAX)) return null;
            if (c[3] !== "ES" && c[3] !== "MES") return null;
            if (c[4] !== "Achat" && c[4] !== "Vente") return null;
            return {
                id: c[1],
                contrats: contrats,
                nom: c[3],
                sens: c[4],
                entree: String(c[5]).slice(0, 12),
                stop: String(c[6]).slice(0, 12),
                objectif: String(c[7] || "").slice(0, 12),
                deux: lireDeux(c[9]),
                signature: it.key
            };
        }
        return null;
    }

    // Outil v1.4, réglage « Repartir Sur Es Et Mes » : « ES:2,MES:8 », un risque réparti sur deux trades.
    // Absent = un seul contrat, comme avant.
    function lireDeux(champ) {
        var m = /^ES:(\d{1,4}),MES:(\d{1,4})$/.exec(champ || "");
        if (!m) return null;
        var es = parseInt(m[1], 10);
        var mes = parseInt(m[2], 10);
        return es <= CONTRATS_MAX && mes <= CONTRATS_MAX ? { ES: es, MES: mes } : null;
    }

    function recevoir(e) {
        try {
            if (!estLaBoite(e.source)) return;
            var items = trouverItems(e.data);
            if (!items) return;
            var p = lirePosition(items);
            if (!p) return;
            if (!etat.reveille) reveiller();
            if (etat.muet) return;

            var t = Date.now();
            var d = etat.parDessin[p.id];
            if (d && d.sig === p.signature) return; // meme dessin, rien de change (nouvelle bougie, deplacement du graphique)
            if (!d) {
                if (etat.nbDessins > 3000) {
                    etat.parDessin = {};
                    etat.nbDessins = 0;
                }
                etat.nbDessins++;
                d = { sig: null, ne: t, n: 0 };
                etat.parDessin[p.id] = d;
            }
            d.sig = p.signature;
            d.n++;
            p.ne = d.ne;
            p.t = t;
            etat.dernierVu = p;

            if (d.ne < etat.tAppui) {
                // Le dessin existait avant ton dernier appui : c'est toi qui le modifies.
                if (etat.boutonEnfonce) {
                    etat.enAttente = p; // on ecrira a ton relachement
                    noter("glisse", resume(p));
                } else if (t < etat.suiviJusqua) {
                    etat.enAttente = p; // renvoi arrive apres ton relachement, ou fenetre de reglages
                    noter("suivi", resume(p));
                    planifier();
                } else {
                    noter("hors geste", resume(p));
                }
            } else if (d.n >= 2 && etat.dernierClicGraphique) {
                // Dessin ne apres ton dernier appui et qui change : 1er clic d'un nouveau
                // dessin, le stop suit la souris. On le garde pour ton 2e clic.
                etat.apercu = p;
                noter("apercu", resume(p));
            } else {
                // Dessin tout neuf vu une seule fois : rechargement, changement d'onglet, fin de pose.
                noter("nouveau", resume(p));
            }
        } catch (err) {
            /* ne jamais gener Tradovate */
        }
    }

    // ── Tes gestes ───────────────────────────────────────────────────────────

    function dansBandeau(cible) {
        return !!(cible && cible.closest && cible.closest("#positions-360-bandeau, #positions-360-reglages"));
    }

    function moduleGraphique(cible) {
        if (!cible || !cible.closest) return null;
        var mod = cible.closest(".module.chart");
        if (!mod) return null;
        if (cible.closest(".header")) return null; // boutons d'ordre et case quantite : pas la zone du graphique
        return mod;
    }

    function dansReglages(cible) {
        return !!(cible && cible.closest && cible.closest(".modal"));
    }

    function appui(e) {
        if (dansBandeau(e.target)) return;
        fermerReglages();
        if (e.button !== 0) return;
        var mod = moduleGraphique(e.target);
        if (mod) {
            etat.tAppui = Date.now();
            etat.boutonEnfonce = true;
            etat.moduleClique = mod;
            noter("appui graphique", "");
        } else if (dansReglages(e.target)) {
            etat.tAppui = Date.now();
            etat.boutonEnfonce = false;
            noter("appui reglages", "");
        } else {
            etat.boutonEnfonce = false;
        }
    }

    function relache(e) {
        if (dansBandeau(e.target)) return;
        if (e.type !== "pointercancel" && e.button !== 0) return;
        var t = Date.now();
        if (etat.boutonEnfonce) {
            // Appui commence dans un graphique : c'est un geste sur le graphique, ou que tu relaches.
            etat.boutonEnfonce = false;
            etat.dernierClicGraphique = true;
            etat.suiviJusqua = t + SUIVI_MS;
            var a = etat.apercu;
            etat.apercu = null;
            if (!etat.enAttente && a && a.ne < etat.tAppui && etat.tAppui - a.t < APERCU_MAX_MS) {
                etat.enAttente = a; // 2e clic d'un nouveau dessin : le stop est pose
                noter("apercu pris", resume(a));
            }
            noter("relache graphique", "");
            if (etat.enAttente) planifier();
        } else if (dansReglages(e.target)) {
            // Fenetre de reglages de l'outil (double-clic puis Enregistrer) : le nombre peut changer.
            etat.dernierClicGraphique = true;
            etat.suiviJusqua = t + SUIVI_MS;
            noter("relache reglages", "");
            if (etat.enAttente) planifier();
        } else {
            // Clic ailleurs (onglet, menu, bouton d'ordre) : on oublie toute position en attente.
            etat.dernierClicGraphique = false;
            etat.suiviJusqua = 0;
            etat.enAttente = null;
            etat.apercu = null;
            noter("clic ailleurs", "");
        }
    }

    function touche(e) {
        if (e.key === "Delete" || e.key === "Backspace") {
            etat.enAttente = null;
            etat.apercu = null;
        } else if (e.key === "Escape") {
            etat.apercu = null; // un dessin en cours est abandonne ou termine
            fermerReglages();
        }
    }

    function abandon() {
        etat.enAttente = null;
        etat.apercu = null;
    }

    var minuteriePose = null;

    function planifier() {
        if (minuteriePose) clearTimeout(minuteriePose);
        minuteriePose = setTimeout(function () {
            minuteriePose = null;
            if (etat.boutonEnfonce) return; // tu as repris un point : on attend ton relachement
            var p = etat.enAttente;
            etat.enAttente = null;
            if (p && etat.actif) poser(p, etat.moduleClique, false);
        }, ATTENTE_MS);
    }

    // ── Réservé aux membres ──────────────────────────────────────────────────

    // Premier outil Positions vu sur cette page : le bandeau apparaît et on demande si le compte est actif.
    function reveiller() {
        etat.reveille = true;
        if (document.getElementById("positions-360-bandeau")) {
            etat.muet = true; // l'extension d'essai (dossier chargé à la main) est là : un seul bandeau, le sien
            return;
        }
        creerBandeau();
        demanderMembre();
    }

    // La réponse vient du fond de l'extension, qui fait contrôler le laissez-passer par le serveur du journal.
    function demanderMembre() {
        var t = Date.now();
        if (etat.membreDemande && t - etat.membreDemande < 3000) return; // une demande est déjà partie
        etat.membreDemande = t;
        try {
            var port = chrome.runtime.connect({ name: "pos360" });
            var fini = false;
            port.onMessage.addListener(function (r) {
                fini = true;
                verdict(!!(r && r.membre === true), r && r.raison ? String(r.raison) : "");
                try {
                    port.disconnect();
                } catch (err) {
                    /* rien */
                }
            });
            port.onDisconnect.addListener(function () {
                try {
                    void chrome.runtime.lastError;
                } catch (err) {
                    /* rien */
                }
                if (!fini) sansReponse();
            });
            port.postMessage({ type: "membre" });
        } catch (err) {
            sansReponse();
        }
    }

    // Extension mise à jour ou rechargée pendant que Tradovate est ouvert : le dernier oui de cette page tient,
    // sinon on demande de recharger.
    function sansReponse() {
        noter("membre sans reponse", "");
        if (etat.membre === true) return;
        verdict(false, "recharger");
    }

    function verdict(oui, raison) {
        var change = etat.membre !== oui;
        etat.membre = oui;
        etat.raison = raison || "";
        etat.membreVu = Date.now();
        noter(oui ? "membre oui" : "membre non", etat.raison);
        var a = etat.attenteMembre;
        etat.attenteMembre = null;
        if (change) {
            dernierMessage = "";
            majBandeau(false);
        }
        if (oui && a && Date.now() - a.t < MEMBRE_ATTENTE_MS) poser(a.p, a.mod, a.force);
        else if (!oui && a) dire(messageNonMembre(), true);
    }

    function messageNonMembre() {
        if (etat.raison === "refuse") return "Compte membre non actif. Quantité non changée.";
        if (etat.raison === "injoignable") return "Journal injoignable. Réessaie dans un instant.";
        if (etat.raison === "recharger") return "Extension mise à jour. Recharge Tradovate.";
        return "Ouvre ton journal Trader 360 et connecte-toi pour l'activer.";
    }

    // ── Ecriture dans la case quantite ───────────────────────────────────────

    function racineContrat(symbole) {
        // MESH7 -> MES, ESH7 -> ES
        return String(symbole || "")
            .trim()
            .replace(/[FGHJKMNQUVXZ]\d{1,2}$/, "");
    }

    function symboleDe(mod) {
        var sym = mod ? mod.querySelector('[data-testid="contract-symbol"]') : null;
        return racineContrat(sym ? sym.textContent : "");
    }

    function compteDemo() {
        var sel = document.querySelector('[data-testid^="account-item-"].selected');
        return !!(sel && /^account-item-DEMO/.test(sel.getAttribute("data-testid") || ""));
    }

    // force = demande par tes 2 clics sur le bandeau : on ecrit meme si rien n'a change.
    function poser(p, mod, force) {
        try {
            if (!mod || !document.contains(mod)) {
                if (force) dire("Graphique introuvable. Clique une fois dans le graphique.", true);
                noter("pas de graphique", resume(p));
                return;
            }
            if (etat.membre !== true) {
                // Pas de compte membre confirmé : rien n'est écrit. Si le oui arrive tout de suite, on posera.
                etat.attenteMembre = { p: p, mod: mod, force: force, t: Date.now() };
                noter("pas membre", resume(p));
                if (etat.membre === false) dire(messageNonMembre(), true);
                demanderMembre();
                return;
            }
            if (Date.now() - etat.membreVu > MEMBRE_FRAIS_MS) demanderMembre(); // contrôle de fond, sans attendre la réponse
            if (!force && p.signature === etat.derniereSignaturePosee) {
                noter("deja pose", resume(p));
                return;
            }
            etat.derniereSignaturePosee = p.signature;

            var racine = symboleDe(mod);
            if (p.deux && (racine === "ES" || racine === "MES")) {
                poserDeux(p, mod, racine, force);
                return;
            }
            if (racine !== p.nom) {
                dire("Outil réglé sur " + p.nom + ", graphique " + (racine || "?") + ". Quantité non changée.", true);
                noter("mauvais contrat", resume(p));
                return;
            }
            if (p.contrats < 1) {
                dire("0 contrat pour ce stop. Quantité non changée.", true);
                noter("0 contrat", resume(p));
                return;
            }
            if (DEMO_SEULEMENT && !compteDemo()) {
                dire("Compte réel : quantité auto coupée (compte DEMO seulement). L'outil dit " + p.contrats + " " + p.nom + ".", true);
                noter("compte reel", resume(p));
                return;
            }
            var champ = caseQuantite(mod);
            if (!champ) {
                dire("Case quantité introuvable. Tape " + p.contrats + " toi-même.", true);
                noter("case introuvable", resume(p));
                return;
            }
            var voulu = String(p.contrats);
            ecrireQuantite(champ, voulu);
            var cibles = [{ mod: mod, nom: p.nom }];
            var doms = lesDom(p.nom, mod).map(function (d) {
                var c = caseDom(d);
                cibles.push({ mod: d, nom: p.nom, dom: true });
                if (c) ecrireQuantite(c, voulu);
                return c;
            });
            noter(force ? "pose (2 clics)" : "pose", resume(p) + (doms.length ? " dom x" + doms.length : ""));
            setTimeout(function () {
                var domRate = doms.some(function (c) {
                    return !c || c.value !== voulu;
                });
                if (champ.value !== voulu) {
                    noter("non posee", resume(p));
                    conclure(p, "", ["Quantité NON posée. Tape " + voulu + " toi-même" + (doms.length && !domRate ? ", le DOM est bon" : "")], cibles);
                } else if (domRate) {
                    noter("dom non pose", resume(p));
                    conclure(p, "Quantité posée : " + voulu + " " + p.nom, ["DOM " + p.nom + " NON posé, tape " + voulu + " toi-même"], cibles);
                } else {
                    conclure(p, "Quantité posée : " + voulu + " " + p.nom + (doms.length ? ", DOM compris" : ""), [], cibles);
                }
            }, 300);
        } catch (err) {
            dire("Erreur, quantité non changée.", true);
        }
    }

    function caseQuantite(mod) {
        var cases = mod.querySelectorAll(".header .select-input.combobox input.form-control");
        return cases.length === 1 ? cases[0] : null;
    }

    // Dit ce qui est posé, après avoir réglé le TP/SL si l'option est sur ON.
    function conclure(p, texte, problemes, cibles) {
        reglerTpsl(p, cibles, function (fait, ennuis) {
            var soucis = problemes.concat(ennuis);
            var debut = [texte, fait].filter(Boolean);
            if (soucis.length) {
                dire(debut.concat(soucis).join(". ") + ".", true);
            } else {
                dire(texte + " · " + p.sens + " " + p.entree + " · stop " + p.stop + (fait ? " · " + fait : ""), false);
            }
        });
    }

    var TPSL_DEMO_SEULEMENT = false; // réel comme démo, même décision
    var nbTpsl = 0;

    // Passe la main à tpsl.js, qui tourne dans la page. Il répond pour chaque module, sans réponse = non réglé.
    function demanderTpsl(cibles, ordre, suite) {
        var id = "t" + ++nbTpsl + "-" + Date.now();
        var rep = null;
        function recu(ev) {
            try {
                var d = JSON.parse(ev.detail);
                if (d && d.id === id && Array.isArray(d.res)) rep = d.res;
            } catch (err) {
                /* pas pour nous */
            }
        }
        cibles.forEach(function (c, i) {
            c.mod.setAttribute("data-pos360-tpsl", id + "-" + i);
        });
        ordre.id = id;
        ordre.n = cibles.length;
        document.addEventListener("pos360-tpsl-rep", recu);
        document.dispatchEvent(new CustomEvent("pos360-tpsl", { detail: JSON.stringify(ordre) }));
        setTimeout(function () {
            document.removeEventListener("pos360-tpsl-rep", recu);
            cibles.forEach(function (c) {
                if (String(c.mod.getAttribute("data-pos360-tpsl")).indexOf(id) === 0) c.mod.removeAttribute("data-pos360-tpsl");
            });
            suite(rep);
        }, 500);
    }

    function reglerTpsl(p, cibles, suite) {
        if (!etat.tpsl || !cibles.length) return suite("", []);
        if (TPSL_DEMO_SEULEMENT && !compteDemo()) return suite("", ["TP/SL non réglé, compte DEMO seulement pour l'instant"]);
        var sens = p.sens === "Achat" ? 1 : -1;
        var stop = (parseFloat(p.entree) - parseFloat(p.stop)) * sens;
        var obj = p.objectif ? (parseFloat(p.objectif) - parseFloat(p.entree)) * sens : null;
        if (!(stop > 0) || (obj !== null && !(obj > 0))) return suite("", ["TP/SL non réglé, regarde ton stop et ton objectif"]);
        demanderTpsl(cibles, { stop: stop, obj: obj }, function (rep) {
            var valeurs = "stop " + stop.toFixed(2) + (obj === null ? "" : " et objectif " + obj.toFixed(2));
            var ennuis = [];
            var faits = 0;
            cibles.forEach(function (c, i) {
                var raison = rep ? rep[i] : "sansReponse";
                var ou = "TP/SL " + (c.dom ? "du DOM " : "") + c.nom;
                var dit = {
                    eteint: ou + " éteint, non réglé",
                    plusieurs: ou + " à plusieurs sorties, non réglé",
                    unite: ou + " pas en ticks, non réglé",
                    sansStop: ou + " sans stop, non réglé"
                };
                if (raison === "") faits++;
                else ennuis.push(dit[raison] || ou + " NON réglé, mets " + valeurs + " toi-même");
            });
            noter("tpsl", valeurs + " x" + faits + (ennuis.length ? " / " + JSON.stringify(rep) : ""));
            suite(faits ? "TP/SL réglé, " + valeurs : "", ennuis);
        });
    }

    // Option remise sur OFF : chaque module retrouve les valeurs de son TP/SL enregistré.
    function rendreTpsl() {
        var cibles = [].map.call(document.querySelectorAll(".module.chart, .module.module-dom"), function (m) {
            return { mod: m };
        });
        cibles = cibles.filter(function (c) {
            return c.mod.querySelector('[data-testid="simple-tpsl-bracket-dropdown"]');
        });
        if (!cibles.length) return;
        demanderTpsl(cibles, { rendre: true }, function (rep) {
            var ok = rep && rep.every(function (x) {
                return x === "";
            });
            noter("tpsl rendu", JSON.stringify(rep));
            dire(ok ? "Tes TP/SL enregistrés sont remis." : "TP/SL à remettre toi-même, choisis ton réglage dans le menu TP/SL.", !ok);
        });
    }

    // Le DOM a sa propre case. Le flux de ticks porte la même classe mais n'a pas de case : il est ignoré.
    function caseDom(mod) {
        var cases = mod.querySelectorAll('[data-testid="dom-order-qty"] .select-input.combobox input.form-control');
        return cases.length === 1 ? cases[0] : null;
    }

    // Les DOM affichés de ce contrat, à la même échéance que le graphique du dessin. Rien si l'option est sur OFF.
    function lesDom(nom, mod) {
        if (!etat.dom) return [];
        var ech = echeanceDe(mod);
        return [].filter.call(document.querySelectorAll(".module.module-dom"), function (d) {
            return d.querySelector('[data-testid="dom-order-qty"]') && symboleDe(d) === nom && echeanceDe(d) === ech && !cache(d);
        });
    }

    function echeanceDe(mod) {
        // ESH7 -> H7
        var sym = mod ? mod.querySelector('[data-testid="contract-symbol"]') : null;
        var t = String(sym ? sym.textContent : "").trim();
        return t.slice(racineContrat(t).length);
    }

    function ecrireQuantite(champ, voulu) {
        if (champ.value === voulu) return;
        var ecrire = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        ecrire.call(champ, voulu);
        champ.dispatchEvent(new Event("input", { bubbles: true }));
        champ.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function cache(el) {
        for (var x = el; x && x.nodeType === 1; x = x.parentElement) {
            if (window.getComputedStyle(x).display === "none") return true;
        }
        return false;
    }

    // Risque réparti : 2 ES sur le graphique ES et 8 MES sur le graphique MES, deux trades pris ensemble.
    // Le graphique du dessin reçoit son nombre, et chaque graphique affiché de l'autre contrat le sien.
    // 0 contrat = la case garde son ancien nombre, et le bandeau dit de ne pas prendre ce trade.
    function poserDeux(p, mod, racine, force) {
        if (DEMO_SEULEMENT && !compteDemo()) {
            dire("Compte réel : quantité auto coupée (compte DEMO seulement). L'outil dit " + p.deux.ES + " ES et " + p.deux.MES + " MES.", true);
            noter("compte reel", resume(p));
            return;
        }
        if (p.deux.ES + p.deux.MES < 1) {
            dire("0 contrat pour ce stop. Quantité non changée.", true);
            noter("0 contrat", resume(p));
            return;
        }
        var autre = racine === "ES" ? "MES" : "ES";
        var cibles = [{ mod: mod, nom: racine }];
        var tous = document.querySelectorAll(".module.chart");
        for (var i = 0; i < tous.length; i++) {
            if (tous[i] !== mod && symboleDe(tous[i]) === autre && !cache(tous[i])) cibles.push({ mod: tous[i], nom: autre });
        }
        ["ES", "MES"].forEach(function (nom) {
            lesDom(nom, mod).forEach(function (d) {
                cibles.push({ mod: d, nom: nom, dom: true });
            });
        });
        var faits = [];
        var problemes = [];
        ["ES", "MES"].forEach(function (nom) {
            var n = p.deux[nom];
            var ici = cibles.filter(function (c) {
                return c.nom === nom;
            });
            if (n < 1) {
                var avecDom = ici.some(function (c) {
                    return c.dom;
                });
                if (ici.length) problemes.push("0 " + nom + " : ne prends pas de trade " + nom + ", sa case " + (avecDom ? "et son DOM n'ont" : "n'a") + " pas changé");
                return;
            }
            if (!ici.length) {
                problemes.push("Pas de graphique " + (etat.dom ? "ni de DOM " : "") + nom + " affiché, il manque " + n + " " + nom);
                return;
            }
            ici.forEach(function (c) {
                var champ = c.dom ? caseDom(c.mod) : caseQuantite(c.mod);
                if (!champ) {
                    problemes.push((c.dom ? "Case du DOM " : "Case ") + nom + " introuvable, tape " + n + " toi-même");
                    return;
                }
                ecrireQuantite(champ, String(n));
                faits.push({ champ: champ, voulu: String(n), nom: nom, dom: !!c.dom });
            });
        });
        noter(force ? "pose deux (2 clics)" : "pose deux", resume(p) + " ES" + p.deux.ES + " MES" + p.deux.MES + " x" + faits.length);
        setTimeout(function () {
            var ok = [];
            faits.forEach(function (f) {
                if (f.champ.value !== f.voulu) problemes.push((f.dom ? "Case du DOM " : "Case ") + f.nom + " NON posée, tape " + f.voulu + " toi-même");
                else if (ok.indexOf(f.voulu + " " + f.nom) < 0) ok.push(f.voulu + " " + f.nom);
            });
            var dom = faits.some(function (f) {
                return f.dom && f.champ.value === f.voulu;
            });
            var texte = ok.length ? "Quantité posée : " + ok.join(" et ") + (dom ? ", DOM compris" : "") : "";
            if (problemes.length) noter("deux, probleme", problemes.join(" / "));
            conclure(
                p,
                texte,
                problemes,
                cibles.filter(function (c) {
                    return p.deux[c.nom] >= 1;
                })
            );
        }, 300);
    }

    // 2 clics sur le bandeau : on remet le nombre du dernier outil vu, meme si l'auto est sur OFF.
    function forcer() {
        var p = etat.dernierVu;
        if (!p) {
            dire("Aucun outil vu. Bouge un point de l'outil.", true);
            return;
        }
        var mod = etat.moduleClique && document.contains(etat.moduleClique) ? etat.moduleClique : null;
        var convient = function (m) {
            var n = symboleDe(m);
            return p.deux ? n === "ES" || n === "MES" : n === p.nom;
        };
        if (!mod || !convient(mod)) {
            // pas de graphique clique, ou pas le bon contrat : on prend le seul graphique du bon contrat
            var bons = [];
            var tous = document.querySelectorAll(".module.chart");
            for (var i = 0; i < tous.length; i++) {
                if (convient(tous[i]) && !(p.deux && cache(tous[i]))) bons.push(tous[i]);
            }
            if (bons.length === 1 || (p.deux && bons.length)) mod = bons[0];
        }
        poser(p, mod, true);
    }

    // ── Bandeau : 2 clics = mise a jour, 3 clics = reglages, appui + glisser = deplacer ──

    var TAILLE_MIN = 0.7; // memes bornes que la fenetre de l'extension Journal
    var TAILLE_MAX = 2;
    var bandeau = null;
    var texteBandeau = null;
    var logoBandeau = null;
    var outilsBandeau = null; // moins, plus, reduire
    var boutonMoins = null;
    var boutonPlus = null;
    var panneau = null;
    var dernierMessage = "";
    var minuterie = null;
    var prise = null; // appui en cours sur le bandeau
    var nbClics = 0;
    var minuterieClics = null;

    function garder(cles) {
        try {
            chrome.storage.local.set(cles);
        } catch (err) {
            /* sans stockage, le choix vaut jusqu'au rechargement */
        }
    }

    function trait(chemin) {
        var ns = "http://www.w3.org/2000/svg";
        var svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        svg.style.cssText = "width:1.1em;height:1.1em;display:block;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;";
        var p = document.createElementNS(ns, "path");
        p.setAttribute("d", chemin);
        svg.appendChild(p);
        return svg;
    }

    function petitBouton(id, titre, chemin, action) {
        var b = document.createElement("button");
        b.type = "button";
        b.id = id;
        b.title = titre;
        b.setAttribute("aria-label", titre);
        b.style.cssText =
            "flex:none;display:flex;align-items:center;justify-content:center;width:1.7em;height:1.7em;margin:0;padding:0;" +
            "border:0;border-radius:50%;background:transparent;color:#e8e2cf;font:inherit;cursor:pointer;";
        b.appendChild(trait(chemin));
        // un appui sur ces boutons n'est ni un clic du bandeau ni un deplacement
        ["pointerdown", "pointerup"].forEach(function (n) {
            b.addEventListener(n, function (ev) {
                ev.stopPropagation();
            });
        });
        b.addEventListener("click", function (ev) {
            ev.stopPropagation();
            action();
        });
        return b;
    }

    function creerBandeau() {
        if (bandeau || etat.muet || !document.body) return;
        bandeau = document.createElement("div");
        bandeau.id = "positions-360-bandeau";
        bandeau.setAttribute("role", "status");
        bandeau.style.cssText =
            "position:fixed;left:50%;bottom:6px;transform:translateX(-50%);z-index:2147483000;box-sizing:border-box;" +
            "display:flex;align-items:center;background:#0b0b0b;color:#d4af37;border:1px solid #d4af37;" +
            "font:12px/1.4 -apple-system,Helvetica,Arial,sans-serif;touch-action:none;" +
            "cursor:pointer;user-select:none;max-width:90vw;white-space:nowrap;overflow:hidden;";
        logoBandeau = document.createElement("img");
        logoBandeau.id = "positions-360-logo";
        logoBandeau.alt = "Positions 360";
        logoBandeau.draggable = false;
        logoBandeau.style.cssText = "display:none;width:100%;height:100%;pointer-events:none;";
        try {
            logoBandeau.src = chrome.runtime.getURL("icone-128.png");
        } catch (err) {
            /* sans image, le texte de remplacement s'affiche */
        }
        texteBandeau = document.createElement("span");
        texteBandeau.style.cssText = "min-width:0;overflow:hidden;text-overflow:ellipsis;";
        outilsBandeau = document.createElement("span");
        outilsBandeau.style.cssText = "flex:none;display:flex;align-items:center;margin-left:.6em;";
        boutonMoins = petitBouton("positions-360-moins", "Plus petit", "M6 12h12", function () {
            changerTaille(-0.1);
        });
        boutonPlus = petitBouton("positions-360-plus", "Plus grand", "M6 12h12M12 6v12", function () {
            changerTaille(0.1);
        });
        outilsBandeau.appendChild(boutonMoins);
        outilsBandeau.appendChild(boutonPlus);
        outilsBandeau.appendChild(
            petitBouton("positions-360-reduire", "Réduire au logo", "M6 9.5l6 6 6-6", function () {
                reduire(true);
            })
        );
        bandeau.appendChild(logoBandeau);
        bandeau.appendChild(texteBandeau);
        bandeau.appendChild(outilsBandeau);
        bandeau.addEventListener("pointerdown", debutBandeau);
        bandeau.addEventListener("pointermove", bougeBandeau);
        bandeau.addEventListener("pointerup", finBandeau);
        bandeau.addEventListener("pointercancel", finBandeau);
        bandeau.addEventListener("click", function (ev) {
            ev.stopPropagation();
        });
        document.body.appendChild(bandeau);
        majBandeau();
        mettreEnForme();
    }

    function ecritureActive() {
        return etat.membre === true && etat.actif;
    }

    function enPetit() {
        return etat.reduit && !etat.deplie;
    }

    // Forme du bandeau : logo seul ou texte avec ses boutons, a la taille choisie.
    function mettreEnForme() {
        if (!bandeau) return;
        var z = etat.taille;
        var petit = enPetit();
        bandeau.style.fontSize = Math.round(12 * z * 10) / 10 + "px";
        bandeau.style.width = petit ? Math.round(40 * z) + "px" : "";
        bandeau.style.height = petit ? Math.round(40 * z) + "px" : "";
        bandeau.style.padding = petit ? "0" : ".2em .4em .2em 1em";
        bandeau.style.borderRadius = petit ? "0" : "1.4em";
        // reduit : le bloc vert et rouge seul, sans fond ni cadre, attenue quand la quantite auto est coupee
        bandeau.style.background = petit ? "transparent" : "#0b0b0b";
        bandeau.style.borderWidth = petit ? "0" : "1px";
        bandeau.style.opacity = petit && !ecritureActive() ? "0.45" : "1";
        logoBandeau.style.display = petit ? "block" : "none";
        texteBandeau.style.display = petit ? "none" : "";
        outilsBandeau.style.display = petit ? "none" : "flex";
        boutonMoins.disabled = z <= TAILLE_MIN + 0.01;
        boutonPlus.disabled = z >= TAILLE_MAX - 0.01;
        boutonMoins.style.opacity = boutonMoins.disabled ? "0.35" : "1";
        boutonPlus.style.opacity = boutonPlus.disabled ? "0.35" : "1";
        bandeau.title = petit
            ? "Positions 360. Clique pour rouvrir. Reste appuyé et glisse pour le déplacer."
            : "2 clics : remet le nombre de l'outil. 3 clics : réglages. Reste appuyé et glisse pour le déplacer.";
        appliquerPlace();
        placerPanneau();
    }

    function lireTaille(v) {
        v = Number(v);
        if (!isFinite(v) || v <= 0) return 1;
        return Math.round(Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, v)) * 10) / 10;
    }

    function changerTaille(pas) {
        etat.taille = lireTaille(etat.taille + pas);
        garder({ pos360Taille: etat.taille });
        mettreEnForme();
        noter("taille", String(etat.taille));
    }

    function reduire(oui) {
        etat.reduit = oui;
        etat.deplie = false;
        if (oui) fermerReglages();
        garder({ pos360Reduit: oui });
        mettreEnForme();
        noter(oui ? "reduit" : "rouvert", "");
    }

    // Pose le bandeau a l'ecran sans jamais sortir de la fenetre. Rend la place reelle.
    function placer(x, y) {
        if (!bandeau) return null;
        var r = bandeau.getBoundingClientRect();
        var maxX = Math.max(0, (window.innerWidth || 0) - r.width);
        var maxY = Math.max(0, (window.innerHeight || 0) - r.height);
        x = Math.round(Math.min(Math.max(0, x), maxX));
        y = Math.round(Math.min(Math.max(0, y), maxY));
        bandeau.style.left = x + "px";
        bandeau.style.top = y + "px";
        bandeau.style.bottom = "auto";
        bandeau.style.transform = "none";
        return { x: x, y: y };
    }

    // La place choisie a la souris reste en memoire telle quelle : reduit puis rouvert, il revient au meme endroit.
    function appliquerPlace() {
        if (!bandeau) return;
        var p = etat.place;
        if (p && typeof p.x === "number" && typeof p.y === "number") placer(p.x, p.y);
    }

    function debutBandeau(ev) {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        var r = bandeau.getBoundingClientRect();
        prise = { x: ev.clientX, y: ev.clientY, gauche: r.left, haut: r.top, glisse: false };
        try {
            bandeau.setPointerCapture(ev.pointerId);
        } catch (err) {
            /* rien */
        }
    }

    function bougeBandeau(ev) {
        if (!prise) return;
        var dx = ev.clientX - prise.x;
        var dy = ev.clientY - prise.y;
        if (!prise.glisse && Math.abs(dx) < GLISSE_PX && Math.abs(dy) < GLISSE_PX) return;
        prise.glisse = true;
        fermerReglages();
        etat.place = placer(prise.gauche + dx, prise.haut + dy);
    }

    function finBandeau(ev) {
        if (!prise) return;
        ev.stopPropagation();
        var p = prise;
        prise = null;
        try {
            bandeau.releasePointerCapture(ev.pointerId);
        } catch (err) {
            /* rien */
        }
        if (p.glisse) {
            garder({ pos360Place: etat.place });
            noter("bandeau deplace", "");
            return;
        }
        if (ev.type === "pointerup") clicBandeau();
    }

    function clicBandeau() {
        if (enPetit()) {
            nbClics = 0;
            reduire(false); // reduit : un clic le rouvre
            return;
        }
        nbClics++;
        if (minuterieClics) clearTimeout(minuterieClics);
        minuterieClics = null;
        if (nbClics >= 3) {
            nbClics = 0;
            ouvrirReglages();
            return;
        }
        minuterieClics = setTimeout(function () {
            var n = nbClics;
            nbClics = 0;
            minuterieClics = null;
            if (n === 2) forcer(); // 1 clic seul ne fait rien
        }, CLICS_MS);
    }

    function basculer() {
        etat.actif = !etat.actif;
        if (!etat.actif) etat.enAttente = null;
        garder({ pos360Actif: etat.actif });
        dernierMessage = "";
        majBandeau();
        noter(etat.actif ? "ON" : "OFF", "");
    }

    function ouvrirReglages() {
        if (!bandeau || !document.body) return;
        fermerReglages();
        panneau = document.createElement("div");
        panneau.id = "positions-360-reglages";
        panneau.style.cssText =
            "position:fixed;z-index:2147483001;background:#0b0b0b;color:#e8e2cf;border:1px solid #d4af37;" +
            "border-radius:10px;padding:.8em 1em;font:12px/1.5 -apple-system,Helvetica,Arial,sans-serif;" +
            "min-width:17.5em;box-shadow:0 6px 18px rgba(0,0,0,.45);user-select:none;";
        var titre = document.createElement("div");
        titre.textContent = "Positions 360 · réglages";
        titre.style.cssText = "color:#d4af37;font-weight:600;margin-bottom:8px;";
        var ligne = document.createElement("div");
        ligne.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:12px;";
        var nom = document.createElement("span");
        nom.textContent = "Quantité auto";
        var bouton = document.createElement("button");
        bouton.type = "button";
        bouton.id = "positions-360-onoff";
        function peindre(b, oui) {
            b.textContent = oui ? "ON" : "OFF";
            b.style.cssText =
                "cursor:pointer;border-radius:12px;padding:2px 14px;font:inherit;font-weight:600;border:1px solid " +
                (oui ? "#d4af37;background:#d4af37;color:#0b0b0b;" : "#8a8a8a;background:#0b0b0b;color:#8a8a8a;");
        }
        peindre(bouton, etat.actif);
        bouton.addEventListener("click", function (ev) {
            ev.stopPropagation();
            basculer();
            peindre(bouton, etat.actif);
        });
        var ligneDom = document.createElement("div");
        ligneDom.style.cssText = ligne.style.cssText + "margin-top:8px;";
        var nomDom = document.createElement("span");
        nomDom.textContent = "Remplir aussi le DOM";
        var boutonDom = document.createElement("button");
        boutonDom.type = "button";
        boutonDom.id = "positions-360-dom";
        peindre(boutonDom, etat.dom);
        boutonDom.addEventListener("click", function (ev) {
            ev.stopPropagation();
            etat.dom = !etat.dom;
            garder({ pos360Dom: etat.dom });
            noter("DOM " + (etat.dom ? "ON" : "OFF"), "");
            peindre(boutonDom, etat.dom);
        });
        ligneDom.appendChild(nomDom);
        ligneDom.appendChild(boutonDom);
        var avisDom = document.createElement("div");
        avisDom.textContent = "Dans le DOM, un clic envoie l'ordre. Lis sa case avant.";
        avisDom.style.cssText = "color:#8a8a8a;margin-top:2px;";
        ligne.appendChild(nom);
        ligne.appendChild(bouton);
        var ligneTpsl = document.createElement("div");
        ligneTpsl.style.cssText = ligneDom.style.cssText;
        var nomTpsl = document.createElement("span");
        nomTpsl.textContent = "Régler aussi le TP/SL";
        var boutonTpsl = document.createElement("button");
        boutonTpsl.type = "button";
        boutonTpsl.id = "positions-360-tpsl";
        peindre(boutonTpsl, etat.tpsl);
        boutonTpsl.addEventListener("click", function (ev) {
            ev.stopPropagation();
            etat.tpsl = !etat.tpsl;
            garder({ pos360Tpsl: etat.tpsl });
            noter("TPSL " + (etat.tpsl ? "ON" : "OFF"), "");
            peindre(boutonTpsl, etat.tpsl);
            if (!etat.tpsl) rendreTpsl();
        });
        ligneTpsl.appendChild(nomTpsl);
        ligneTpsl.appendChild(boutonTpsl);
        var avisTpsl = document.createElement("div");
        avisTpsl.textContent = "Distances de ton dessin. Sur OFF, tes TP/SL enregistrés reviennent.";
        avisTpsl.style.cssText = avisDom.style.cssText;
        var info = document.createElement("div");
        info.textContent = (DEMO_SEULEMENT ? "Écrit sur compte DEMO seulement" : "Écrit sur tous les comptes") + " · v" + VERSION;
        info.style.cssText = "color:#8a8a8a;margin-top:2px;";
        var fermer = document.createElement("button");
        fermer.type = "button";
        fermer.id = "positions-360-fermer";
        fermer.textContent = "Fermer";
        fermer.style.cssText =
            "cursor:pointer;margin-top:8px;border-radius:12px;padding:2px 14px;font:inherit;border:1px solid #8a8a8a;background:#0b0b0b;color:#e8e2cf;";
        fermer.addEventListener("click", function (ev) {
            ev.stopPropagation();
            fermerReglages();
        });
        var compte = document.createElement("div");
        compte.id = "positions-360-membre";
        compte.textContent = "Compte membre : " + (etat.membre === true ? "confirmé" : etat.membre === false ? "non confirmé" : "vérification");
        compte.style.cssText = "color:#8a8a8a;margin-top:8px;";
        panneau.appendChild(titre);
        panneau.appendChild(ligne);
        panneau.appendChild(ligneDom);
        panneau.appendChild(avisDom);
        panneau.appendChild(ligneTpsl);
        panneau.appendChild(avisTpsl);
        panneau.appendChild(compte);
        panneau.appendChild(info);
        panneau.appendChild(fermer);
        ["pointerdown", "pointerup"].forEach(function (n) {
            panneau.addEventListener(n, function (ev) {
                ev.stopPropagation();
            });
        });
        document.body.appendChild(panneau);
        placerPanneau();
        noter("reglages ouverts", "");
    }

    // au-dessus du bandeau s'il y a la place, sinon en dessous
    function placerPanneau() {
        if (!panneau || !bandeau) return;
        panneau.style.fontSize = Math.round(12 * etat.taille * 10) / 10 + "px";
        var rb = bandeau.getBoundingClientRect();
        var rp = panneau.getBoundingClientRect();
        var gauche = Math.min(Math.max(4, rb.left), Math.max(4, (window.innerWidth || 0) - rp.width - 4));
        var haut = rb.top - rp.height - 6;
        if (haut < 4) haut = rb.bottom + 6;
        panneau.style.left = Math.round(gauche) + "px";
        panneau.style.top = Math.round(haut) + "px";
    }

    function fermerReglages() {
        if (panneau && panneau.parentNode) panneau.parentNode.removeChild(panneau);
        panneau = null;
    }

    function majBandeau(alerte) {
        if (!bandeau) return;
        var base =
            "Positions 360 · " +
            (etat.membre === true ? "quantité auto " + (etat.actif ? "ON" : "OFF") : etat.membre === false ? "réservé aux membres" : "vérification du compte membre");
        texteBandeau.textContent = dernierMessage ? base + " · " + dernierMessage : base;
        var vif = etat.membre === true && etat.actif;
        bandeau.style.color = alerte ? "#ff6b6b" : vif ? "#d4af37" : "#8a8a8a";
        bandeau.style.borderColor = alerte ? "#ff6b6b" : vif ? "#d4af37" : "#8a8a8a";
        bandeau.style.opacity = enPetit() && !ecritureActive() ? "0.45" : "1";
    }

    function dire(message, alerte) {
        creerBandeau();
        dernierMessage = message;
        majBandeau(alerte);
        // reduit : une alerte le rouvre le temps de la lire, une pose reussie le laisse reduit
        etat.deplie = etat.reduit && !!alerte;
        mettreEnForme();
        if (minuterie) clearTimeout(minuterie);
        minuterie = setTimeout(function () {
            dernierMessage = "";
            etat.deplie = false;
            majBandeau(false);
            mettreEnForme();
        }, 12000);
    }

    // ── Branchement ──────────────────────────────────────────────────────────

    function demarrer() {
        window.addEventListener("message", recevoir, false);
        window.addEventListener("pointerdown", appui, true);
        window.addEventListener("pointerup", relache, true);
        window.addEventListener("pointercancel", relache, true);
        window.addEventListener("keydown", touche, true);
        window.addEventListener("contextmenu", abandon, true);
        window.addEventListener("resize", appliquerPlace, false);
        setInterval(viderJournal, 700);
        try {
            chrome.storage.local.get({ pos360Actif: true, pos360Place: null, pos360Taille: 1, pos360Reduit: false, pos360Dom: false, pos360Tpsl: false }, function (v) {
                etat.actif = !!(v && v.pos360Actif);
                etat.place = v && v.pos360Place ? v.pos360Place : null;
                etat.taille = lireTaille(v && v.pos360Taille);
                etat.reduit = !!(v && v.pos360Reduit);
                etat.dom = !!(v && v.pos360Dom);
                etat.tpsl = !!(v && v.pos360Tpsl);
                majBandeau();
                mettreEnForme();
            });
            // Le membre vient d'ouvrir son journal, ou le serveur vient de répondre : on redemande tout de suite.
            chrome.storage.onChanged.addListener(function (ch, zone) {
                if (zone === "local" && ch && (ch.pos360Passe || ch.pos360Verdict) && etat.reveille && !etat.muet) {
                    etat.membreDemande = 0;
                    demanderMembre();
                }
            });
        } catch (err) {
            /* valeurs par defaut : ON, en bas au centre */
        }
        noter("demarrage v" + VERSION, "");
    }

    if (window.top === window) demarrer();

    // Pour les tests hors Chrome uniquement.
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { trouverItems: trouverItems, lirePosition: lirePosition, racineContrat: racineContrat, etat: etat };
    }
})();
