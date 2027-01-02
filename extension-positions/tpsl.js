// Positions by Trader 360 · règle le TP/SL de Tradovate à la distance du dessin.
// Tourne dans la page de Tradovate, parce que son menu « TP/SL » n'est lisible que de là.
// N'envoie aucun ordre, ne clique sur rien et ne lit ni identifiant ni mot de passe.
// Il change seulement la distance du stop et de l'objectif du préréglage déjà choisi sur ce module, sans toucher
// au préréglage enregistré : « rendre » remet les valeurs enregistrées.
(function () {
    "use strict";
    if (window.__pos360tpsl) return;
    window.__pos360tpsl = true;

    var MENU = '[data-testid="simple-tpsl-bracket-dropdown"]';

    // Le composant du menu TP/SL de ce module. Ses props sont toujours les valeurs du moment.
    function menuDe(mod) {
        var noeuds = mod ? mod.querySelectorAll(MENU) : [];
        if (noeuds.length !== 1) return null;
        var cle = Object.keys(noeuds[0]).filter(function (k) {
            return k.indexOf("__reactFiber$") === 0;
        })[0];
        var f = cle ? noeuds[0][cle] : null;
        for (var i = 0; f && i < 8; i++) {
            var c = f.stateNode;
            if (c && c.props && typeof c.props.onConfigChanged === "function" && c.props.config && c.state && c.state.bracketTemplates) return c;
            f = f.return;
        }
        return null;
    }

    function appliquer(c, mb) {
        // même geste que le menu de Tradovate quand on choisit un préréglage
        c.props.onConfigChanged(Object.assign({}, c.props.config, { multibracketConfig: mb }));
    }

    // Rend "" si c'est demandé, sinon la raison du refus.
    function regler(c, d, attendu) {
        var mb = c.props.config.multibracketConfig;
        var tick = c.props.tickSize;
        if (!mb || !mb.enabled || !mb.baseTemplate || !c.state.bracketTemplates[mb.baseTemplate]) return "eteint";
        if (!Array.isArray(mb.brackets) || mb.brackets.length !== 1) return "plusieurs";
        if (mb.units !== "T" || !(tick > 0)) return "unite";
        var b = mb.brackets[0];
        if (b.type === 2) return "sansStop";
        var s = Math.round(d.stop / tick);
        var o = d.obj === null || b.type === 1 ? null : Math.round(d.obj / tick);
        if (!(s >= 1) || (o !== null && !(o >= 1))) return "distance";
        var n = Object.assign({}, b, { stopLoss: s });
        if (o !== null) n.takeProfit = o;
        attendu.stop = s;
        attendu.obj = o;
        if (b.stopLoss !== s || (o !== null && b.takeProfit !== o)) appliquer(c, Object.assign({}, mb, { brackets: [n] }));
        return "";
    }

    function rendre(c) {
        var mb = c.props.config.multibracketConfig;
        var modele = mb && mb.enabled && c.state.bracketTemplates[mb.baseTemplate];
        if (modele && JSON.stringify([mb.units, mb.brackets]) !== JSON.stringify([modele.units, modele.brackets])) {
            appliquer(c, Object.assign(JSON.parse(JSON.stringify(modele)), { enabled: true, baseTemplate: mb.baseTemplate }));
        }
        return "";
    }

    document.addEventListener("pos360-tpsl", function (ev) {
        var d;
        try {
            d = JSON.parse(ev.detail);
        } catch (err) {
            return;
        }
        if (!d || typeof d.id !== "string" || !(d.n >= 1 && d.n <= 40)) return;
        var suivi = [];
        for (var i = 0; i < d.n; i++) {
            var r = { raison: "introuvable", mod: document.querySelector('[data-pos360-tpsl="' + d.id.replace(/[^a-z0-9-]/gi, "") + "-" + i + '"]'), attendu: {} };
            try {
                var c = menuDe(r.mod);
                if (c) r.raison = d.rendre ? rendre(c) : regler(c, d, r.attendu);
            } catch (err) {
                r.raison = "erreur";
            }
            suivi.push(r);
        }
        // relecture : le module porte-t-il vraiment ces distances ?
        setTimeout(function () {
            var res = suivi.map(function (r) {
                if (r.raison || d.rendre) return r.raison;
                try {
                    var b = menuDe(r.mod).props.config.multibracketConfig.brackets[0];
                    return b.stopLoss === r.attendu.stop && (r.attendu.obj === null || b.takeProfit === r.attendu.obj) ? "" : "nonPris";
                } catch (err) {
                    return "nonPris";
                }
            });
            document.dispatchEvent(new CustomEvent("pos360-tpsl-rep", { detail: JSON.stringify({ id: d.id, res: res }) }));
        }, 250);
    });
})();
