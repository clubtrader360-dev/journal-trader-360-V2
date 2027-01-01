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

    var VERSION = "0.3.0";
    try {
        VERSION = chrome.runtime.getManifest().version;
    } catch (err) {
        /* hors Chrome (tests) */
    }
    var PREFIXE = "pos360|";
    // Tant que l'essai sur compte réel n'est pas validé par Emmanuel, l'extension n'écrit
    // que sur un compte DEMO. Passer à false seulement sur son GO.
    var DEMO_SEULEMENT = true;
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
                signature: it.key
            };
        }
        return null;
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
            var cases = mod.querySelectorAll(".header .select-input.combobox input.form-control");
            if (cases.length !== 1) {
                dire("Case quantité introuvable. Tape " + p.contrats + " toi-même.", true);
                noter("case introuvable", resume(p));
                return;
            }
            var champ = cases[0];
            var voulu = String(p.contrats);
            if (champ.value !== voulu) {
                var ecrire = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
                ecrire.call(champ, voulu);
                champ.dispatchEvent(new Event("input", { bubbles: true }));
                champ.dispatchEvent(new Event("change", { bubbles: true }));
            }
            noter(force ? "pose (2 clics)" : "pose", resume(p));
            setTimeout(function () {
                if (champ.value === voulu) {
                    dire("Quantité posée : " + voulu + " " + p.nom + " · " + p.sens + " " + p.entree + " · stop " + p.stop, false);
                } else {
                    dire("Quantité NON posée. Tape " + voulu + " toi-même.", true);
                    noter("non posee", resume(p));
                }
            }, 300);
        } catch (err) {
            dire("Erreur, quantité non changée.", true);
        }
    }

    // 2 clics sur le bandeau : on remet le nombre du dernier outil vu, meme si l'auto est sur OFF.
    function forcer() {
        var p = etat.dernierVu;
        if (!p) {
            dire("Aucun outil vu. Bouge un point de l'outil.", true);
            return;
        }
        var mod = etat.moduleClique && document.contains(etat.moduleClique) ? etat.moduleClique : null;
        if (!mod || symboleDe(mod) !== p.nom) {
            // pas de graphique clique, ou pas le bon contrat : on prend le seul graphique du bon contrat
            var bons = [];
            var tous = document.querySelectorAll(".module.chart");
            for (var i = 0; i < tous.length; i++) {
                if (symboleDe(tous[i]) === p.nom) bons.push(tous[i]);
            }
            if (bons.length === 1) mod = bons[0];
        }
        poser(p, mod, true);
    }

    // ── Bandeau : 2 clics = mise a jour, 3 clics = reglages, appui + glisser = deplacer ──

    var bandeau = null;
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

    function creerBandeau() {
        if (bandeau || etat.muet || !document.body) return;
        bandeau = document.createElement("div");
        bandeau.id = "positions-360-bandeau";
        bandeau.setAttribute("role", "status");
        bandeau.title = "2 clics : remet le nombre de l'outil. 3 clics : réglages. Reste appuyé et glisse pour le déplacer.";
        bandeau.style.cssText =
            "position:fixed;left:50%;bottom:6px;transform:translateX(-50%);z-index:2147483000;" +
            "background:#0b0b0b;color:#d4af37;border:1px solid #d4af37;border-radius:14px;" +
            "padding:3px 12px;font:12px/1.4 -apple-system,Helvetica,Arial,sans-serif;touch-action:none;" +
            "cursor:pointer;user-select:none;max-width:90vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
        bandeau.addEventListener("pointerdown", debutBandeau);
        bandeau.addEventListener("pointermove", bougeBandeau);
        bandeau.addEventListener("pointerup", finBandeau);
        bandeau.addEventListener("pointercancel", finBandeau);
        bandeau.addEventListener("click", function (ev) {
            ev.stopPropagation();
        });
        document.body.appendChild(bandeau);
        appliquerPlace();
        majBandeau();
    }

    function placer(x, y) {
        if (!bandeau) return;
        var r = bandeau.getBoundingClientRect();
        var maxX = Math.max(0, (window.innerWidth || 0) - r.width);
        var maxY = Math.max(0, (window.innerHeight || 0) - r.height);
        x = Math.min(Math.max(0, x), maxX);
        y = Math.min(Math.max(0, y), maxY);
        bandeau.style.left = Math.round(x) + "px";
        bandeau.style.top = Math.round(y) + "px";
        bandeau.style.bottom = "auto";
        bandeau.style.transform = "none";
        etat.place = { x: Math.round(x), y: Math.round(y) };
    }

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
        placer(prise.gauche + dx, prise.haut + dy);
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
            "border-radius:10px;padding:10px 12px;font:12px/1.5 -apple-system,Helvetica,Arial,sans-serif;" +
            "min-width:210px;box-shadow:0 6px 18px rgba(0,0,0,.45);user-select:none;";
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
        function peindre() {
            bouton.textContent = etat.actif ? "ON" : "OFF";
            bouton.style.cssText =
                "cursor:pointer;border-radius:12px;padding:2px 14px;font:inherit;font-weight:600;border:1px solid " +
                (etat.actif ? "#d4af37;background:#d4af37;color:#0b0b0b;" : "#8a8a8a;background:#0b0b0b;color:#8a8a8a;");
        }
        peindre();
        bouton.addEventListener("click", function (ev) {
            ev.stopPropagation();
            basculer();
            peindre();
        });
        ligne.appendChild(nom);
        ligne.appendChild(bouton);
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
        panneau.appendChild(compte);
        panneau.appendChild(info);
        panneau.appendChild(fermer);
        ["pointerdown", "pointerup"].forEach(function (n) {
            panneau.addEventListener(n, function (ev) {
                ev.stopPropagation();
            });
        });
        document.body.appendChild(panneau);
        // au-dessus du bandeau s'il y a la place, sinon en dessous
        var rb = bandeau.getBoundingClientRect();
        var rp = panneau.getBoundingClientRect();
        var gauche = Math.min(Math.max(4, rb.left), Math.max(4, (window.innerWidth || 0) - rp.width - 4));
        var haut = rb.top - rp.height - 6;
        if (haut < 4) haut = rb.bottom + 6;
        panneau.style.left = Math.round(gauche) + "px";
        panneau.style.top = Math.round(haut) + "px";
        noter("reglages ouverts", "");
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
        bandeau.textContent = dernierMessage ? base + " · " + dernierMessage : base;
        var vif = etat.membre === true && etat.actif;
        bandeau.style.color = alerte ? "#ff6b6b" : vif ? "#d4af37" : "#8a8a8a";
        bandeau.style.borderColor = alerte ? "#ff6b6b" : vif ? "#d4af37" : "#8a8a8a";
    }

    function dire(message, alerte) {
        creerBandeau();
        dernierMessage = message;
        majBandeau(alerte);
        if (minuterie) clearTimeout(minuterie);
        minuterie = setTimeout(function () {
            dernierMessage = "";
            majBandeau(false);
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
            chrome.storage.local.get({ pos360Actif: true, pos360Place: null }, function (v) {
                etat.actif = !!(v && v.pos360Actif);
                etat.place = v && v.pos360Place ? v.pos360Place : null;
                appliquerPlace();
                majBandeau();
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
