// ═══════════════════════════════════════════════════════════════════════════════
// TRADER 360 · INDICATEURS · VERSION TRADOVATE (v1.0, 08/12/2026)
//
// Portage de « Trader 360 · Multi-Pro v2 · Indicateurs » (TradingView, Nadir, 12/11/2026).
// Indicateur UNIQUEMENT VISUEL : il ne place, ne modifie et ne ferme aucun ordre.
//
// Différence voulue par Manu (08/12/2026) : les pivots et la clôture de la veille ne sont
// PAS recalculés. Ce sont les niveaux ES publiés chaque matin dans le brief Trader 360
// (clôture, POC, R2, R1, pivot, S1, S2, niveaux psychologiques), saisis dans le champ
// « Niveaux du brief ». Tradovate interdit à un indicateur de lire Internet : le champ est
// rempli chaque matin dans Tradovate.
//
// Format du champ (ordre libre, virgule ou point pour les décimales) :
//   08/12 | Clôture 7231.25 | POC 7228 | R2 7378.75 | R1 7305 | Pivot 7257.25 | S1 7183.5 | S2 7135.75 | Psy 7300 7250 7200 7150
//
// Pièges Tradovate (relevés sur Dowbytrader360, 27/10/2026) :
//  · l'état du calculateur n'est pas fiable d'une bougie à l'autre : tout ce qui est dessin
//    est recalculé depuis la série à la dernière bougie ;
//  · coordonnée X des dessins = d.index(), différente de l'index de bougie (xShift) ;
//  · opacité des lignes en pourcentage (0-100), des remplissages entre 0 et 1 ;
//  · un nouveau paramètre n'arrive pas sur une instance déjà posée : valeur de repli.
// ═══════════════════════════════════════════════════════════════════════════════
const predef = require("./tools/predef");
const meta = require("./tools/meta");
const { px, du, op } = require("./tools/graphics");

const MIN = 60000;
const H = 3600000;
const JOUR = 86400000;

// ─── Heures de Paris et de New York (règles d'heure d'été codées, sans Intl) ───
function dimancheNumero(annee, mois, n) { // n-ième dimanche (1 = premier), mois 0-11
    const premier = new Date(Date.UTC(annee, mois, 1)).getUTCDay();
    return 1 + ((7 - premier) % 7) + (n - 1) * 7;
}
function dernierDimanche(annee, mois) {
    const dernierJour = new Date(Date.UTC(annee, mois + 1, 0));
    return dernierJour.getUTCDate() - dernierJour.getUTCDay();
}
function decalageParis(ms) {
    const a = new Date(ms).getUTCFullYear();
    const debut = Date.UTC(a, 2, dernierDimanche(a, 2), 1);
    const fin = Date.UTC(a, 9, dernierDimanche(a, 9), 1);
    return (ms >= debut && ms < fin) ? 2 : 1;
}
function decalageNY(ms) {
    const a = new Date(ms).getUTCFullYear();
    const debut = Date.UTC(a, 2, dimancheNumero(a, 2, 2), 7);
    const fin = Date.UTC(a, 10, dimancheNumero(a, 10, 1), 6);
    return (ms >= debut && ms < fin) ? -4 : -5;
}
function minutesLocales(ms, fuseau) {
    const dec = fuseau === "NY" ? decalageNY(ms) : decalageParis(ms);
    const local = ms + dec * H;
    return Math.floor((((local % JOUR) + JOUR) % JOUR) / MIN);
}
function jourLocal(ms, fuseau) {
    const dec = fuseau === "NY" ? decalageNY(ms) : decalageParis(ms);
    return Math.floor((ms + dec * H) / JOUR);
}
// Semaine du future : du dimanche 18 h New York au vendredi 17 h New York.
function cleSemaine(ms) {
    const jours = Math.floor((ms + decalageNY(ms) * H + 6 * H) / JOUR);
    return Math.floor((jours + 3) / 7); // lundi = début (époque Unix = jeudi)
}
function lirePlage(texte, repli) { // "0100-0700" → [60, 420]
    const m = /^(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(String(texte || "").trim());
    if (!m) return repli;
    return [Number(m[1]) * 60 + Number(m[2]), Number(m[3]) * 60 + Number(m[4])];
}
function dansPlage(min, plage) {
    return plage[0] <= plage[1] ? (min >= plage[0] && min < plage[1]) : (min >= plage[0] || min < plage[1]);
}

// ─── Lecture du champ « Niveaux du brief » ─────────────────────────────────────
function nombre(t) {
    const s = String(t).replace(/\s/g, "");
    if (!/^-?\d+([.,]\d+)?$/.test(s)) return null;
    const n = Number(s.replace(",", "."));
    return isFinite(n) ? n : null;
}
function lireBrief(texte) {
    const res = { date: null, niveaux: {}, psy: [], erreurs: [] };
    const cles = {
        "cloture": "cloture", "clôture": "cloture", "cv": "cloture",
        "poc": "poc", "r2": "r2", "r1": "r1", "pivot": "pivot", "pp": "pivot", "p": "pivot",
        "s1": "s1", "s2": "s2"
    };
    String(texte || "").split("|").map(s => s.trim()).filter(Boolean).forEach(morceau => {
        const date = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(morceau);
        if (date) { res.date = { j: Number(date[1]), m: Number(date[2]) }; return; }
        const m = /^([A-Za-zÀ-ÿ0-9]+)\s+(.+)$/.exec(morceau);
        if (!m) { res.erreurs.push(morceau); return; }
        const nom = m[1].toLowerCase();
        if (nom === "psy") {
            m[2].split(/[\s;]+/).forEach(v => { const n = nombre(v); if (n !== null) res.psy.push(n); });
            return;
        }
        const cle = cles[nom];
        const n = nombre(m[2]);
        if (!cle || n === null) { res.erreurs.push(morceau); return; }
        res.niveaux[cle] = n;
    });
    return res;
}

// ─── Calculateur ───────────────────────────────────────────────────────────────
class T360Indicateurs {
    init() {
        // Tradovate relance init() à chaque changement de réglage : cocher ou décocher
        // « recalculer » vide le cache et refait tout le calcul depuis la première bougie.
        this.cache = {};
        this.ut = 0;
        this.utIndex = -1;
    }

    p(nom, repli) {
        const v = this.props ? this.props[nom] : undefined;
        return (v === undefined || v === null || v === "") ? repli : v;
    }

    jourDeBourse(d) {
        if (typeof d.tradeDate === "function") {
            const t = d.tradeDate();
            if (t !== undefined && t !== null) return t;
        }
        return jourLocal(d.timestamp().getTime() + 6 * H, "NY");
    }

    // ── Courbes : VWAP, MM20, MM20 5 min, Bollinger, semaine en cours ──
    courbes(d, index, series) {
        const ts = d.timestamp().getTime();
        // le cache n'est repris que s'il décrit bien la bougie précédente (rechargement d'historique)
        const brut = this.cache[index - 1];
        const prec = (brut && index > 0 && brut.ts === series.get(index - 1).timestamp().getTime()) ? brut : undefined;
        const jour = this.jourDeBourse(d);
        const src = (d.high() + d.low() + d.close()) / 3;
        const vol = d.volume() || 0;
        const sem = cleSemaine(ts);
        // VWAP recalculée de zéro à chaque bougie depuis le début de la séance (Manu, 08/12/2026) :
        // aucune mémoire d'une bougie à l'autre, donc aucun décalage possible.
        const c = { jour, sv: 0, spv: 0, sp2v: 0 };
        for (let k = index; k >= 0; k--) {
            const b = k === index ? d : series.get(k);
            if (k !== index && this.jourDeBourse(b) !== jour) break;
            // Même calcul que la VWAP intégrée de Tradovate (builtin/vwap.js) : profil de volume
            // de la bougie (prix × volume de chaque niveau) quand il existe, sinon prix typique
            // (H + B + C) / 3 × volume. Remise à zéro sur la date de séance (tradeDate).
            const prof = typeof b.profile === "function" ? b.profile() : undefined;
            if (prof && prof.length) {
                for (let n = 0; n < prof.length; n++) {
                    const v = prof[n].vol || 0, px_ = prof[n].price;
                    c.sv += v; c.spv += px_ * v; c.sp2v += px_ * px_ * v;
                }
            } else {
                const s = (b.high() + b.low() + b.close()) / 3;
                const v = b.volume() || 0;
                c.sv += v; c.spv += s * v; c.sp2v += s * s * v;
            }
        }
        if (prec && prec.sem === sem) {
            c.wkHi = Math.max(prec.wkHi, d.high()); c.wkLo = Math.min(prec.wkLo, d.low());
        } else {
            c.wkHi = d.high(); c.wkLo = d.low();
        }
        c.sem = sem;
        c.ts = ts;
        this.cache[index] = c;

        const out = {};
        if (this.p("vwShow", true) && c.sv > 0) {
            const vwap = c.spv / c.sv;
            const ec = Math.sqrt(Math.max(0, c.sp2v / c.sv - vwap * vwap));
            out.vwap = vwap;
            if (this.p("vwB1", false)) { const m = this.p("vwM1", 1); out.vwUp1 = vwap + m * ec; out.vwLo1 = vwap - m * ec; }
            if (this.p("vwB2", false)) { const m = this.p("vwM2", 2); out.vwUp2 = vwap + m * ec; out.vwLo2 = vwap - m * ec; }
        }
        const moyenne = (n) => {
            if (index + 1 < n) return undefined;
            let s = 0;
            for (let k = index - n + 1; k <= index; k++) s += series.get(k).close();
            return s / n;
        };
        if (this.p("mmShow", true)) out.mm20 = moyenne(20);

        const ut = this.uniteMinutes(series, index);
        if (this.p("mm5Show", true) && ut > 0 && ut < 5) {
            if (this.p("mm5Mode", "lissee") === "lissee") {
                out.mm5 = moyenne(Math.max(1, Math.round(100 / ut)));
            } else {
                out.mm5 = this.mm5Exacte(series, index);
            }
        }
        if (this.p("bbShow", true)) {
            const n = Math.max(1, Math.round(this.p("bbLen", 20)));
            const m = moyenne(n);
            if (m !== undefined) {
                let s2 = 0;
                for (let k = index - n + 1; k <= index; k++) { const e = series.get(k).close() - m; s2 += e * e; }
                const ec = this.p("bbMult", 2) * Math.sqrt(s2 / n);
                out.bbUp = m + ec; out.bbLo = m - ec;
                if (this.p("bbMidShow", true)) out.bbMid = m;
            }
        }
        if (this.p("wkCurShow", false)) { out.wkHi = c.wkHi; out.wkLo = c.wkLo; }
        return out;
    }

    uniteMinutes(series, index) {
        if (this.ut && this.utIndex === index) return this.ut;
        const ecarts = [];
        for (let k = index; k > 0 && ecarts.length < 30; k--) {
            const e = series.get(k).timestamp().getTime() - series.get(k - 1).timestamp().getTime();
            if (e > 0) ecarts.push(e);
        }
        ecarts.sort((a, b) => a - b);
        this.ut = ecarts.length ? ecarts[Math.floor(ecarts.length / 2)] / MIN : 0;
        this.utIndex = index;
        return this.ut;
    }

    // Vraie MM20 du 5 minutes (escalier) : moyenne des 20 dernières bougies de 5 min CLOSES.
    mm5Exacte(series, index) {
        const fermetures = [];
        let seau = null;
        for (let k = index; k >= 0 && fermetures.length < 21; k--) {
            const b = series.get(k);
            const s = Math.floor(b.timestamp().getTime() / (5 * MIN));
            if (s !== seau) { fermetures.push({ seau: s, close: b.close(), k }); seau = s; }
        }
        // la bougie 5 min en cours n'est close que si la bougie actuelle est sa dernière minute
        const ut = this.uniteMinutes(series, index);
        const tsFin = series.get(index).timestamp().getTime() + ut * MIN;
        const enCoursClose = tsFin % (5 * MIN) === 0;
        const closes = (enCoursClose ? fermetures : fermetures.slice(1)).slice(0, 20);
        if (closes.length < 20) return undefined;
        return closes.reduce((a, b) => a + b.close, 0) / 20;
    }

    // ── Dessins, recalculés à la dernière bougie ──
    dessins(index, series, xShift) {
        const items = [];
        const X = k => du(k + xShift);
        const tsDe = k => series.get(k).timestamp().getTime();
        const kDuTemps = (t) => { // première bougie dont l'heure >= t
            let a = 0, b = index;
            while (a < b) { const m = (a + b) >> 1; if (tsDe(m) < t) a = m + 1; else b = m; }
            return a;
        };
        const ligne = (cle, k1, prix, couleur, largeur, trait, infini, k2) => ({
            tag: "LineSegments", key: cle,
            lines: [{ tag: "Line", a: { x: X(k1), y: du(prix) }, b: { x: X(k2 !== undefined ? k2 : k1 + 1), y: du(prix) }, infiniteStart: false, infiniteEnd: !!infini }],
            lineStyle: { lineWidth: largeur, color: couleur, opacity: 100, lineStyle: trait }
        });
        const texte = (cle, k, prix, txt, couleur, alignement, taille) => ({
            tag: "Text", key: cle,
            point: { x: X(k), y: du(prix) },
            text: txt, style: { fontSize: taille || 11, fill: couleur }, textAlignment: alignement
        });
        const rect = (cle, k1, k2, haut, bas, couleur, opacite, infini) => ({
            tag: "Shapes", key: cle,
            primitives: [{ tag: "Polygon", points: [
                { x: X(k1), y: du(haut) }, { x: infini ? op(X(index), "+", px(4000)) : X(k2), y: du(haut) },
                { x: infini ? op(X(index), "+", px(4000)) : X(k2), y: du(bas) }, { x: X(k1), y: du(bas) }
            ] }],
            fillStyle: { color: couleur, opacity: opacite }
        });
        const tick = this.p("tick", 0.25);
        // Épaisseur et type de trait réglables par famille de lignes (Manu, 08/12/2026)
        const TRAITS = { plein: 1, tirets: 5, pointilles: 3 };
        const style = (prefixe, largeurDef, traitDef) => ({
            w: Math.max(1, Math.min(5, Math.round(this.p(prefixe + "Epaisseur", largeurDef)))),
            t: TRAITS[this.p(prefixe + "Trait", traitDef)] || TRAITS[traitDef]
        });
        const tailleEtiq = Math.max(8, Math.min(20, Math.round(this.p("etiqTaille", 11))));
        const fmt = (v) => {
            const dec = Math.max(0, (String(tick).split(".")[1] || "").length);
            return v.toFixed(dec).replace(".", ",");
        };

        // ── 1. Niveaux du brief ──
        const jourActuel = this.jourDeBourse(series.get(index));
        let kJour = index;
        while (kJour > 0 && this.jourDeBourse(series.get(kJour - 1)) === jourActuel) kJour--;
        const brief = lireBrief(this.p("briefNiveaux", ""));
        let etatBrief = "Brief : champ vide";
        if (this.p("briefShow", true) && Object.keys(brief.niveaux).length) {
            const etiq = this.p("pivLabels", true), prixEt = this.p("pivPrices", true);
            const nomDe = { cloture: "Clôture veille", poc: "POC", r2: "R2", r1: "R1", pivot: "PP", s1: "S1", s2: "S2" };
            const coul = {
                cloture: this.p("pcColor", "#2962FF"), poc: this.p("pocColor", "#1E3A8A"), pivot: this.p("pivColor", "#9C27B0"),
                r1: this.p("resColor", "#F23645"), r2: this.p("resColor", "#F23645"), s1: this.p("supColor", "#089981"), s2: this.p("supColor", "#089981")
            };
            Object.keys(brief.niveaux).forEach(c => {
                if (c === "cloture" && !this.p("pcShow", true)) return;
                if (c === "poc" && !this.p("pocShow", true)) return;
                if (c !== "cloture" && c !== "poc" && !this.p("pivShow", true)) return;
                const v = brief.niveaux[c];
                const st = c === "pivot" ? style("piv", 2, "plein") : c === "cloture" ? style("pc", 1, "pointilles")
                    : c === "poc" ? style("poc", 1, "pointilles") : c[0] === "r" ? style("res", 1, "tirets") : style("sup", 1, "tirets");
                items.push(ligne("brief_" + c, kJour, v, coul[c], st.w, st.t, true));
                if (etiq) items.push(texte("brief_t_" + c, kJour, v, prixEt ? nomDe[c] + " (" + fmt(v) + ")" : nomDe[c], coul[c], "rightMiddle", tailleEtiq));
            });
            if (this.p("psyShow", true)) {
                brief.psy.forEach((v, n) => {
                    const st = style("psy", 1, "pointilles");
                    items.push(ligne("brief_psy_" + n, kJour, v, this.p("psyColor", "#787B86"), st.w, st.t, true));
                    if (etiq) items.push(texte("brief_psy_t_" + n, kJour, v, prixEt ? "Psy (" + fmt(v) + ")" : "Psy", this.p("psyColor", "#787B86"), "rightMiddle", tailleEtiq));
                });
            }
            etatBrief = "Brief" + (brief.date ? " du " + String(brief.date.j).padStart(2, "0") + "/" + String(brief.date.m).padStart(2, "0") : " sans date");
            const auj = new Date(tsDe(index) + decalageParis(tsDe(index)) * H);
            if (brief.date && (brief.date.j !== auj.getUTCDate() || brief.date.m !== auj.getUTCMonth() + 1)) etatBrief += " ⚠ PAS À JOUR";
            if (brief.erreurs.length) etatBrief += " · non lu : " + brief.erreurs.join(", ");
        }

        // ── 2. Sessions (haut / bas tracés dès l'ouverture, figés à la clôture) ──
        const sessions = [
            { id: "asie", nom: "Asie", show: this.p("sesAsiaShow", true), plage: lirePlage(this.p("sesAsia", "0100-0700"), [60, 420]), tz: "Paris", col: this.p("sesAsiaCol", "#FF9800") },
            { id: "eu", nom: "Europe", show: this.p("sesEuShow", true), plage: lirePlage(this.p("sesEu", "0900-1530"), [540, 930]), tz: "Paris", col: this.p("sesEuCol", "#00BCD4") },
            { id: "us", nom: "US", show: this.p("sesUsShow", true), plage: lirePlage(this.p("sesUs", "0930-1600"), [570, 960]), tz: "NY", col: this.p("sesUsCol", "#E040FB") }
        ];
        sessions.forEach(s => {
            if (!s.show) return;
            let fin = -1, debut = -1;
            for (let k = index; k >= 0; k--) {
                const dedans = dansPlage(minutesLocales(tsDe(k), s.tz), s.plage);
                if (dedans && fin < 0) fin = k;
                if (!dedans && fin >= 0) { debut = k + 1; break; }
            }
            if (fin < 0) return;
            if (debut < 0) return; // début de session absent de l'historique : on ne trace pas un haut / bas tronqué
            let hi = -Infinity, lo = Infinity, kHi = debut, kLo = debut;
            for (let k = debut; k <= fin; k++) {
                const b = series.get(k);
                if (b.high() > hi) { hi = b.high(); kHi = k; }
                if (b.low() < lo) { lo = b.low(); kLo = k; }
            }
            const st = style("ses", 1, "plein");
            items.push(ligne("ses_h_" + s.id, kHi, hi, s.col, st.w, st.t, true));
            items.push(ligne("ses_b_" + s.id, kLo, lo, s.col, st.w, st.t, true));
            if (this.p("sesLabels", true)) {
                items.push(texte("ses_th_" + s.id, fin, hi, s.nom + " haut", s.col, "leftAbove", 10));
                items.push(texte("ses_tb_" + s.id, fin, lo, s.nom + " bas", s.col, "leftBelow", 10));
            }
        });

        // ── 3. Semaine précédente ──
        let etatSemaine = "";
        if (this.p("wkPrevShow", true)) {
            const semActuelle = cleSemaine(tsDe(index));
            let kSem = index;
            while (kSem > 0 && cleSemaine(tsDe(kSem - 1)) === semActuelle) kSem--;
            if (kSem > 0) {
                let k0 = kSem - 1;
                const semPrec = cleSemaine(tsDe(k0));
                while (k0 > 0 && cleSemaine(tsDe(k0 - 1)) === semPrec) k0--;
                if (k0 === 0) {
                    etatSemaine = " · sem. préc. incomplète (historique trop court)";
                } else {
                    let wH = -Infinity, wL = Infinity;
                    for (let k = k0; k < kSem; k++) { wH = Math.max(wH, series.get(k).high()); wL = Math.min(wL, series.get(k).low()); }
                    const wc = this.p("wkColor", "#787B86");
                    const st = style("wk", 2, "tirets");
                    items.push(ligne("sem_h", kSem, wH, wc, st.w, st.t, true));
                    items.push(ligne("sem_b", kSem, wL, wc, st.w, st.t, true));
                    items.push(texte("sem_th", kSem, wH, "Haut sem. préc. (" + fmt(wH) + ")", wc, "leftAbove", 10));
                    items.push(texte("sem_tb", kSem, wL, "Bas sem. préc. (" + fmt(wL) + ")", wc, "leftBelow", 10));
                }
            } else {
                etatSemaine = " · sem. préc. absente de l'historique";
            }
        }

        // ── 4. Imbalances (les 200 dernières) ──
        if (this.p("fvgShow", true)) {
            const gaps = [];
            for (let k = index; k >= 2 && gaps.length < 200; k--) {
                const c = series.get(k), a = series.get(k - 2);
                if (c.low() > a.high()) gaps.push({ k: k - 1, haut: c.low(), bas: a.high(), hausse: true });
                else if (c.high() < a.low()) gaps.push({ k: k - 1, haut: a.low(), bas: c.high(), hausse: false });
            }
            gaps.forEach((g, n) => {
                const col = g.hausse ? this.p("fvgBull", "#FFEB3B") : this.p("fvgBear", "#FFEB3B");
                items.push({
                    tag: "Shapes", key: "fvg_" + n,
                    primitives: [{ tag: "Polygon", points: [
                        // largeur d'une bougie, comme la v2 (± 1/3 de bougie autour de la bougie du milieu),
                        // en unités de données : elle suit le zoom au lieu de rester à 6 pixels fixes
                        { x: X(g.k - 1 / 3), y: du(g.haut) }, { x: X(g.k + 1 / 3), y: du(g.haut) },
                        { x: X(g.k + 1 / 3), y: du(g.bas) }, { x: X(g.k - 1 / 3), y: du(g.bas) }
                    ] }],
                    // jaune plein comme la v2 : pas d'opacité passée (échelle 0-1 ou 0-100 non vérifiée dans Tradovate)
                    fillStyle: { color: col }
                });
            });
        }

        // ── 5. Niveaux 30 minutes : zones, lignes de cou, liquidités ──
        let diag = "";
        const ut = this.uniteMinutes(series, index);
        const can30 = ut > 0 && ut <= 30;
        if (can30 && (this.p("lvShow", true) || this.p("lvDebug", true))) {
            const res = this.niveaux30(index, series, tick);
            if (this.p("lvShow", true)) {
                const buy = this.p("lvBuyCol", "#4CAF50"), sell = this.p("lvSellCol", "#F23645"), pris = this.p("lvTakenCol", "#9E9E9E");
                res.pris.forEach((z, n) => {
                    items.push(rect("lv_pris_" + n, kDuTemps(z.t0), kDuTemps(z.tFin), z.haut, z.bas, pris, 0.15, false));
                    items.push(texte("lv_pris_t_" + n, kDuTemps(z.tFin), z.price, "Liquidité prise", "#9E9E9E", "rightMiddle", 9));
                });
                res.actifs.forEach((z, n) => {
                    items.push(rect("lv_" + n, kDuTemps(z.t0), index, z.haut, z.bas, z.role === 1 ? buy : sell, 0.25, true));
                    items.push({
                        tag: "Text", key: "lv_t_" + n,
                        point: { x: op(X(index), "+", px(4)), y: du(z.price) },
                        text: z.texte, style: { fontSize: 9, fill: "#9E9E9E" }, textAlignment: "leftMiddle"
                    });
                });
            }
            diag = "Suivis : " + res.suivis + " | Qualifiés : " + res.actifs.length + " | tol : " + fmt(res.tol);
        } else {
            diag = "Niveaux 30 min : unité de temps > 30 min";
        }

        // Avertissement VWAP : le début de la séance n'est pas dans l'historique chargé
        if (this.p("vwShow", true) && kJour === 0) {
            items.push({
                tag: "Text", key: "vwap_incomplete", global: true,
                origin: { cs: "grid", h: "right", v: "top" },
                point: { x: px(-10), y: px(28) },
                text: "VWAP incomplète : début de séance non chargé (augmenter l'historique du graphique)",
                style: { fontSize: 12, fill: "#FF9800" }, textAlignment: "rightBelow"
            });
        }

        if (this.p("lvDebug", true)) {
            items.push({
                tag: "Text", key: "diag", global: true,
                origin: { cs: "grid", h: "right", v: "top" },
                point: { x: px(-10), y: px(10) },
                text: etatBrief + " · " + diag + etatSemaine,
                style: { fontSize: 11, fill: "#787B86" }, textAlignment: "rightBelow"
            });
        }
        return items;
    }

    // Rejoue l'historique : sommets / creux confirmés du 30 min, touches, rôles, prises.
    niveaux30(index, series, tick) {
        const LR = Math.max(1, Math.round(this.p("lvLR", 3)));
        const tolAtr = this.p("lvTolAtr", 0.25);
        const touchesMin = Math.max(2, Math.round(this.p("lvTouches", 2)));
        const maxi = Math.max(4, Math.round(this.p("lvMax", 80)));
        const garder = this.p("lvKeep", true);
        const sweepMin = Math.max(1, this.p("lvSweepTk", 5)) * tick;
        const P30 = 30 * MIN;

        const b30 = [];        // bougies 30 min closes
        let enCours = null;
        let atr = null, nTr = 0, sommeTr = 0; // ATR 14 (RMA) des bougies 30 min closes
        let tol = tick;
        let lvls = [];
        const pris = [];

        const estPoolH = z => z.nHigh >= 2 && z.nLow === 0;
        const estPoolL = z => z.nLow >= 2 && z.nHigh === 0;
        const ajouter = (p, deSommet, tPivot) => {
            let trouve = false;
            for (const z of lvls) {
                if (!trouve && Math.abs(z.price - p) <= tol) {
                    if (deSommet) z.nHigh++; else z.nLow++;
                    z.price = (z.price + p) / 2;
                    trouve = true;
                }
            }
            if (!trouve) lvls.push({ price: p, nHigh: deSommet ? 1 : 0, nLow: deSommet ? 0 : 1, t0: tPivot, role: 0, dessine: false });
            while (lvls.length > maxi) lvls.shift();
        };
        const prendre = (z, t) => {
            if (garder && z.dessine) {
                pris.push({ t0: z.t0, tFin: t, price: z.price, haut: z.price + tol / 2, bas: z.price - tol / 2 });
                if (pris.length > 60) pris.shift();
            }
        };

        for (let k = 0; k <= index; k++) {
            const b = series.get(k);
            const t = b.timestamp().getTime();
            const seau = Math.floor(t / P30) * P30;
            if (!enCours || enCours.t !== seau) {
                if (enCours) {
                    // la bougie 30 min précédente est close
                    const prec = b30.length ? b30[b30.length - 1] : null;
                    const tr = prec ? Math.max(enCours.h - enCours.l, Math.abs(enCours.h - prec.c), Math.abs(enCours.l - prec.c)) : enCours.h - enCours.l;
                    if (nTr < 14) { nTr++; sommeTr += tr; if (nTr === 14) atr = sommeTr / 14; }
                    else atr = (atr * 13 + tr) / 14;
                    b30.push(enCours);
                    tol = Math.max(tick, (atr || tick) * tolAtr);
                    // sommet / creux confirmé : la bougie à LR places de la dernière close
                    const n = b30.length;
                    if (n >= 2 * LR + 1) {
                        const c = n - 1 - LR;
                        const pc = b30[c];
                        let estH = true, estL = true;
                        for (let j = c - LR; j <= c + LR; j++) {
                            if (j === c) continue;
                            if (j < c ? b30[j].h > pc.h : b30[j].h >= pc.h) estH = false;
                            if (j < c ? b30[j].l < pc.l : b30[j].l <= pc.l) estL = false;
                        }
                        if (estH) ajouter(pc.h, true, pc.t);
                        if (estL) ajouter(pc.l, false, pc.t);
                    }
                }
                enCours = { t: seau, h: b.high(), l: b.low(), c: b.close() };
            } else {
                enCours.h = Math.max(enCours.h, b.high());
                enCours.l = Math.min(enCours.l, b.low());
                enCours.c = b.close();
            }

            // passage de chaque bougie du graphique sur les niveaux
            for (let i = lvls.length - 1; i >= 0; i--) {
                const z = lvls[i];
                const dessine = z.nHigh + z.nLow >= touchesMin;
                const pH = estPoolH(z), pL = estPoolL(z);
                const priseH = pH && b.high() >= z.price + sweepMin && b.close() < z.price;
                const priseL = pL && b.low() <= z.price - sweepMin && b.close() > z.price;
                if (dessine && (priseH || priseL)) { prendre(z, t); lvls.splice(i, 1); continue; }
                if ((pH && b.close() > z.price + tol) || (pL && b.close() < z.price - tol)) { prendre(z, t); lvls.splice(i, 1); continue; }
                if (dessine) {
                    const haut = z.price + tol / 2, bas = z.price - tol / 2;
                    if (z.role === 0) z.role = b.close() >= z.price ? 1 : -1;
                    else if (z.role === 1 && b.close() < bas) z.role = -1;
                    else if (z.role === -1 && b.close() > haut) z.role = 1;
                    z.dessine = true;
                }
            }
        }

        const actifs = lvls.filter(z => z.dessine).map(z => ({
            t0: z.t0, price: z.price, haut: z.price + tol / 2, bas: z.price - tol / 2, role: z.role,
            texte: estPoolH(z) ? "Liquidité haute · " + z.nHigh + " sommets"
                 : estPoolL(z) ? "Liquidité basse · " + z.nLow + " creux"
                 : "Zone 30 min · " + (z.nHigh + z.nLow) + " touches"
        }));
        return { actifs, pris, suivis: lvls.length, tol };
    }

    map(d, index, series) {
        const out = this.courbes(d, index, series);
        const taille = (series && typeof series.size === "function") ? series.size() : 0;
        if (taille > 0 && index === taille - 1) {
            const xShift = (typeof d.index === "function") ? d.index() - index : 0;
            out.graphics = { items: this.dessins(index, series, xShift) };
        }
        return out;
    }
}

module.exports = {
    name: "T360IndicateursTrado",
    description: "T360 Indicateurs (Tradovate) · niveaux du brief",
    calculator: T360Indicateurs,
    inputType: meta.InputType.BARS,
    areaChoice: meta.AreaChoice.OVERLAY,
    tags: ["Trader 360"],
    params: {
        briefNiveaux: predef.paramSpecs.text(""),
        briefShow: predef.paramSpecs.bool(true),
        pivShow: predef.paramSpecs.bool(true),
        pcShow: predef.paramSpecs.bool(true),
        pocShow: predef.paramSpecs.bool(true),
        psyShow: predef.paramSpecs.bool(true),
        pivLabels: predef.paramSpecs.bool(true),
        pivPrices: predef.paramSpecs.bool(true),
        etiqTaille: predef.paramSpecs.number(11, 1, 8),
        pivColor: predef.paramSpecs.color("#9C27B0"),
        pivEpaisseur: predef.paramSpecs.number(2, 1, 1),
        pivTrait: predef.paramSpecs.enum({ plein: "Plein", tirets: "Tirets", pointilles: "Pointillés" }, "plein"),
        resColor: predef.paramSpecs.color("#F23645"),
        resEpaisseur: predef.paramSpecs.number(1, 1, 1),
        resTrait: predef.paramSpecs.enum({ plein: "Plein", tirets: "Tirets", pointilles: "Pointillés" }, "tirets"),
        supColor: predef.paramSpecs.color("#089981"),
        supEpaisseur: predef.paramSpecs.number(1, 1, 1),
        supTrait: predef.paramSpecs.enum({ plein: "Plein", tirets: "Tirets", pointilles: "Pointillés" }, "tirets"),
        pcColor: predef.paramSpecs.color("#2962FF"),
        pcEpaisseur: predef.paramSpecs.number(1, 1, 1),
        pcTrait: predef.paramSpecs.enum({ plein: "Plein", tirets: "Tirets", pointilles: "Pointillés" }, "pointilles"),
        pocColor: predef.paramSpecs.color("#1E3A8A"),
        pocEpaisseur: predef.paramSpecs.number(1, 1, 1),
        pocTrait: predef.paramSpecs.enum({ plein: "Plein", tirets: "Tirets", pointilles: "Pointillés" }, "pointilles"),
        psyColor: predef.paramSpecs.color("#787B86"),
        psyEpaisseur: predef.paramSpecs.number(1, 1, 1),
        psyTrait: predef.paramSpecs.enum({ plein: "Plein", tirets: "Tirets", pointilles: "Pointillés" }, "pointilles"),
        vwShow: predef.paramSpecs.bool(true),
        vwB1: predef.paramSpecs.bool(false),
        vwM1: predef.paramSpecs.number(1, 0.1, 0.1),
        vwB2: predef.paramSpecs.bool(false),
        vwM2: predef.paramSpecs.number(2, 0.1, 0.1),
        mmShow: predef.paramSpecs.bool(true),
        mm5Show: predef.paramSpecs.bool(true),
        mm5Mode: predef.paramSpecs.enum({ lissee: "Lissée", exacte: "Exacte (escalier)" }, "lissee"),
        bbShow: predef.paramSpecs.bool(true),
        bbMidShow: predef.paramSpecs.bool(true),
        bbLen: predef.paramSpecs.period(20),
        bbMult: predef.paramSpecs.number(2, 0.1, 0.1),
        fvgShow: predef.paramSpecs.bool(true),
        fvgBull: predef.paramSpecs.color("#FFEB3B"),
        fvgBear: predef.paramSpecs.color("#FFEB3B"),
        sesAsiaShow: predef.paramSpecs.bool(true),
        sesAsia: predef.paramSpecs.text("0100-0700"),
        sesAsiaCol: predef.paramSpecs.color("#FF9800"),
        sesEuShow: predef.paramSpecs.bool(true),
        sesEu: predef.paramSpecs.text("0900-1530"),
        sesEuCol: predef.paramSpecs.color("#00BCD4"),
        sesUsShow: predef.paramSpecs.bool(true),
        sesUs: predef.paramSpecs.text("0930-1600"),
        sesUsCol: predef.paramSpecs.color("#E040FB"),
        sesLabels: predef.paramSpecs.bool(true),
        sesEpaisseur: predef.paramSpecs.number(1, 1, 1),
        sesTrait: predef.paramSpecs.enum({ plein: "Plein", tirets: "Tirets", pointilles: "Pointillés" }, "plein"),
        wkPrevShow: predef.paramSpecs.bool(true),
        wkCurShow: predef.paramSpecs.bool(false),
        wkColor: predef.paramSpecs.color("#787B86"),
        wkEpaisseur: predef.paramSpecs.number(2, 1, 1),
        wkTrait: predef.paramSpecs.enum({ plein: "Plein", tirets: "Tirets", pointilles: "Pointillés" }, "tirets"),
        lvShow: predef.paramSpecs.bool(true),
        lvLR: predef.paramSpecs.number(3, 1, 1),
        lvTolAtr: predef.paramSpecs.number(0.25, 0.05, 0.01),
        lvTouches: predef.paramSpecs.number(2, 1, 2),
        lvMax: predef.paramSpecs.number(80, 1, 4),
        lvKeep: predef.paramSpecs.bool(true),
        lvSweepTk: predef.paramSpecs.number(5, 1, 1),
        lvDebug: predef.paramSpecs.bool(true),
        lvBuyCol: predef.paramSpecs.color("#4CAF50"),
        lvSellCol: predef.paramSpecs.color("#F23645"),
        lvTakenCol: predef.paramSpecs.color("#9E9E9E"),
        tick: predef.paramSpecs.number(0.25, 0.01, 0.01),
        recalculer: predef.paramSpecs.bool(false)
    },
    plots: {
        vwap: { title: "VWAP" },
        vwUp1: { title: "VWAP bande sup. 1" }, vwLo1: { title: "VWAP bande inf. 1" },
        vwUp2: { title: "VWAP bande sup. 2" }, vwLo2: { title: "VWAP bande inf. 2" },
        mm20: { title: "MM20 (unité du graphique)" },
        mm5: { title: "MM20 5 min" },
        bbUp: { title: "BB supérieure" }, bbMid: { title: "BB moyenne" }, bbLo: { title: "BB inférieure" },
        wkHi: { title: "Haut semaine en cours" }, wkLo: { title: "Bas semaine en cours" }
    },
    schemeStyles: {
        dark: {
            vwap: predef.styles.plot({ color: "#FF9800", lineWidth: 2 }),
            vwUp1: predef.styles.plot("#4CAF50"), vwLo1: predef.styles.plot("#4CAF50"),
            vwUp2: predef.styles.plot("#808000"), vwLo2: predef.styles.plot("#808000"),
            mm20: predef.styles.plot({ color: "#FFFFFF", lineWidth: 2 }),
            mm5: predef.styles.plot({ color: "#4CAF50", lineWidth: 2 }),
            bbUp: predef.styles.plot("#F23645"), bbMid: predef.styles.plot("#787B86"), bbLo: predef.styles.plot("#089981"),
            wkHi: predef.styles.plot("#787B86"), wkLo: predef.styles.plot("#787B86")
        },
        light: {
            vwap: predef.styles.plot({ color: "#FF9800", lineWidth: 2 }),
            vwUp1: predef.styles.plot("#4CAF50"), vwLo1: predef.styles.plot("#4CAF50"),
            vwUp2: predef.styles.plot("#808000"), vwLo2: predef.styles.plot("#808000"),
            mm20: predef.styles.plot({ color: "#000000", lineWidth: 2 }),
            mm5: predef.styles.plot({ color: "#4CAF50", lineWidth: 2 }),
            bbUp: predef.styles.plot("#F23645"), bbMid: predef.styles.plot("#787B86"), bbLo: predef.styles.plot("#089981"),
            wkHi: predef.styles.plot("#787B86"), wkLo: predef.styles.plot("#787B86")
        }
    }
};
