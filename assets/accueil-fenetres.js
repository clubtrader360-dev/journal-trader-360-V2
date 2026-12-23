/* LES DEUX GRANDES FENÊTRES DE L ACCUEIL (23/12/2026, Manu) : « Le brief » et « Mes rapports ».
 *
 * Un élément [data-t360-fenetre="brief"|"rapports"] ouvre la fenêtre sur le PLUS RÉCENT. En haut, un bouton
 * fait apparaître tous les autres ; en choisir un l ouvre dans la même fenêtre. Fermer ramène là où on était.
 *   brief     POST /api/coach/membres          actions brief_du_jour (jour facultatif) et briefs_liste
 *   rapports  POST /api/preview/weekly-report   jeton du membre, qui ne reçoit que ses rapports
 * Les contenus s affichent dans un cadre isolé, sans script. */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const d = (j) => new Date(j + 'T12:00:00Z');
  const dit = (j, o) => d(j).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o });
  const plus = (j, n) => { const x = d(j); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const semaine = (l) => {
    const f = plus(l, 6);
    const debut = l.slice(0, 7) === f.slice(0, 7) ? dit(l, { day: 'numeric' }) : dit(l, { day: 'numeric', month: 'long' });
    return `${debut} au ${dit(f, { day: 'numeric', month: 'long' })}`;
  };
  const auj = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

  async function poster(url, corps, avecJeton) {
    const h = { 'Content-Type': 'application/json' };
    if (avecJeton) {
      const { data } = await window.supabaseClient.auth.getSession();
      const jeton = data && data.session && data.session.access_token;
      if (jeton) h.Authorization = `Bearer ${jeton}`;
    }
    const r = await fetch(url, { method: 'POST', headers: h, body: JSON.stringify(corps) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.motif || `réponse ${r.status}`);
    return j;
  }

  /* Chaque fenêtre dit : comment lire un document (cle vide = le plus récent) et comment nommer les autres. */
  const GENRES = {
    brief: {
      nom: 'Le brief', tous: 'Tous les briefs', vide: 'Le brief n’a pas pu être chargé.',
      titre: (c) => maj(dit(c, { weekday: 'long', day: 'numeric', month: 'long' })),
      puce: (c) => maj(dit(c, { weekday: 'long', day: 'numeric' })),
      note: (c, demande) => (!demande && c !== auj() ? 'Le brief d’aujourd’hui n’est pas encore paru, voici le plus récent.' : ''),
      pied: 'Le brief est informatif et ne constitue pas un conseil en investissement. Le trading comporte un risque de perte en capital.',
      async lire(cle) {
        const b = (await poster('/api/coach/membres', { action: 'brief_du_jour', ...(cle ? { jour: cle } : {}) })).resultat;
        if (!b || b.indisponible || !b.html) return null;
        return { cle: b.jour, doc: `<!doctype html><html><head><meta charset="utf-8"><base href="${esc(b.url || 'https://www.trader360.fr/brief/')}" target="_blank"><style>html,body{margin:0;padding:0;background:transparent}body{display:flex;justify-content:center;font-family:Arial,Helvetica,sans-serif;color:#1a1208}img{max-width:100%;height:auto}</style></head><body><div id="c">${b.html}</div></body></html>` };
      },
      async liste() { return (await poster('/api/coach/membres', { action: 'briefs_liste' })).resultat || []; },
    },
    rapports: {
      nom: 'Rapport de la semaine', tous: 'Tous mes rapports',
      vide: 'Tu n’as pas encore de rapport. Le premier paraît le dimanche à 18h, dès que tu as pris un trade dans la semaine.',
      titre: (c) => `Semaine du ${semaine(c)}`, puce: (c) => maj(semaine(c)), note: () => '', pied: '',
      async lire(cle) {
        const r = await poster('/api/preview/weekly-report', { ...(cle ? { lundi: cle } : {}), sombre: document.body.classList.contains('dark-mode') }, true);
        this.semaines = r.semaines || [];
        if (!r.html) { if (r.lundi) throw new Error('rapport illisible'); return null; }
        // Sur téléphone, le courriel (600 px fixes) prend la largeur de l écran, texte à sa taille, 4 chiffres en 2 lignes.
        const T = 'body>div>table>tbody>tr>td';
        const tete = `<base target="_blank"><style>@media (max-width:640px){body>div{padding:0!important}body>div>table{width:100%!important}${T}{padding:22px 14px!important}${T}>table:first-of-type tr{display:grid!important;grid-template-columns:1fr 1fr;gap:8px}${T}>table:first-of-type td{width:auto!important}h1{font-size:19px!important;letter-spacing:.06em!important}}</style>`;
        return { cle: r.lundi, doc: /<head[^>]*>/i.test(r.html) ? r.html.replace(/<head[^>]*>/i, (m) => m + tete) : tete + r.html };
      },
      async liste() { return this.semaines || []; },
    },
  };

  /* 23/12 16h21 (Manu) : en mode foncé, le brief est foncé. C est le courriel archivé, couleurs écrites en clair dans
   * chaque balise et différentes selon l époque : on recalcule donc chaque couleur affichée. Un fond clair devient foncé
   * (sa teinte reste), un fond déjà foncé ou doré ne bouge pas, puis chaque texte est éclairci jusqu à se lire. */
  function assombrir(doc) {
    const vue = doc.defaultView, FOND = [17, 17, 20, 1];
    const lire = (t) => { const m = String(t).match(/rgba?\(([^)]+)\)/); if (!m) return null; const n = m[1].split(/[ ,/]+/).map(Number); return [n[0], n[1], n[2], n[3] == null ? 1 : n[3]]; };
    const ecrire = (c) => `rgba(${c.slice(0, 3).map(Math.round).join(',')},${c[3]})`;
    const tsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, e = M - m; if (!e) return [0, 0, l]; const s = e / (1 - Math.abs(2 * l - 1)); const h = M === r ? ((g - b) / e + 6) % 6 : M === g ? (b - r) / e + 2 : (r - g) / e + 4; return [h * 60, s, l]; };
    const rvb = (h, s, l, a) => { const f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4), a]; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const ecart = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const sur = (c, f) => [0, 1, 2].map((i) => c[i] * c[3] + f[i] * (1 - c[3])).concat(1);
    const fondFonce = (c) => { const [h, s, l] = tsl(c); return c[3] < 0.35 || l < 0.62 ? c : rvb(h, Math.min(s, 0.22), Math.min(0.24, 0.115 + (1 - l) * 0.45), c[3]); };
    const texte = (c, f) => { const [h, s, l] = tsl(c); if (ecart(c, f) >= 4.5) return c; if (l < 0.22) return [240, 236, 226, c[3]]; for (let x = l; x <= 0.97; x += 0.02) { const n = rvb(h, Math.min(s, 0.75), x, c[3]); if (ecart(n, f) >= 5.5) return n; } const k = [240, 236, 226, c[3]]; return ecart(k, f) > ecart(c, f) ? k : c; };
    const COTES = ['Top', 'Right', 'Bottom', 'Left'];
    const lus = [...doc.body.querySelectorAll('*')].map((el) => { const c = vue.getComputedStyle(el); return { el, fond: lire(c.backgroundColor), image: c.backgroundImage, texte: lire(c.color), bords: COTES.map((k) => (parseFloat(c[`border${k}Width`]) ? lire(c[`border${k}Color`]) : null)) }; });
    const fonds = new Map([[doc.body, FOND]]);
    doc.documentElement.style.background = ecrire(FOND); // plus de bandes blanches autour du brief
    let page = true; // le premier fond clair rencontré est la page elle-même : même noir que la fenêtre
    for (const x of lus) {
      const st = x.el.style, dessous = fonds.get(x.el.parentElement) || FOND;
      let f = dessous;
      if (x.fond && x.fond[3]) { let n = fondFonce(x.fond); if (n !== x.fond && page) { n = FOND; page = false; } if (n !== x.fond) st.setProperty('background-color', ecrire(n), 'important'); f = sur(n, dessous); }
      if (/gradient/.test(x.image)) { let n = null; st.setProperty('background-image', x.image.replace(/rgba?\([^)]+\)/g, (t) => { const c = fondFonce(lire(t)); n = n || c; return ecrire(c); }), 'important'); if (n && n[3] > 0.35) f = sur(n, dessous); }
      fonds.set(x.el, f);
      if (x.texte) st.setProperty('color', ecrire(texte(x.texte, f)), 'important');
      x.bords.forEach((b, i) => { if (b && b[3] && tsl(b)[2] > 0.72) st.setProperty(`border-${COTES[i].toLowerCase()}-color`, 'rgba(232,184,75,.2)', 'important'); });
    }
  }

  let fen = null, tour = 0, rappel = null;
  const q = (s) => fen.querySelector(s);

  function construire() {
    if (fen) return;
    fen = document.createElement('dialog');
    fen.className = 't360-fen';
    fen.setAttribute('aria-labelledby', 't360-fen-titre');
    fen.innerHTML = `<div class="t360-fen__boite">
      <header class="t360-fen__tete">
        <div class="t360-fen__noms"><p data-f-nom></p><h2 id="t360-fen-titre" data-f-titre></h2></div>
        <button type="button" class="t360-fen__tous" data-f-tous aria-expanded="false"></button>
        <button type="button" class="t360-fen__x" data-f-fermer aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </header>
      <div class="t360-fen__corps" data-f-corps></div></div>`;
    document.body.appendChild(fen);
    fen.addEventListener('click', (e) => {
      if (e.target === fen || e.target.closest('[data-f-fermer]')) return fen.close();
      if (e.target.closest('[data-f-tous]')) return fen.dataset.mode === 'liste' ? lire(fen.dataset.cle) : lister();
      const p = e.target.closest('[data-f-cle]'); if (p) return lire(p.dataset.fCle);
      if (e.target.closest('[data-f-encore]')) return lire(fen.dataset.voulu);
    });
    fen.addEventListener('close', () => { tour++; document.documentElement.classList.remove('t360-fen-ouverte'); q('[data-f-corps]').innerHTML = ''; if (rappel && rappel.isConnected) rappel.focus({ preventScroll: true }); });
    window.addEventListener('resize', ajuster);
  }

  const genre = () => GENRES[fen.dataset.genre];
  function entete(mode, titre) {
    fen.dataset.mode = mode;
    q('[data-f-nom]').textContent = genre().nom;
    q('[data-f-titre]').textContent = titre;
    const b = q('[data-f-tous]');
    b.textContent = mode === 'liste' ? '← Retour' : genre().tous;
    b.setAttribute('aria-expanded', String(mode === 'liste'));
    b.hidden = mode === 'liste' && !fen.dataset.cle;
    q('[data-f-corps]').scrollTop = 0;
  }

  // La hauteur du cadre suit son contenu ; sur un écran étroit, le courriel (600 px) est réduit comme dans une boîte mail.
  function ajuster() {
    const c = fen && q('iframe'); if (!c) return;
    try {
      const doc = c.contentDocument; if (!doc || !doc.body) return;
      doc.body.style.zoom = 1; c.style.height = '10px';
      const larg = c.clientWidth, besoin = doc.documentElement.scrollWidth;
      const large = Math.max(besoin, fen.dataset.genre === 'brief' ? 610 : 0);
      if (large > larg + 1) doc.body.style.zoom = Math.max(0.5, larg / large);
      c.style.height = Math.ceil(doc.documentElement.scrollHeight) + 4 + 'px';
    } catch (e) { c.style.height = '2400px'; }
  }

  async function lire(cle) {
    const moi = ++tour, g = genre(), corps = q('[data-f-corps]');
    fen.dataset.voulu = cle || '';
    entete('lecture', cle ? g.titre(cle) : 'Le plus récent');
    corps.innerHTML = '<p class="t360-fen__mot" role="status">Chargement…</p>';
    let r;
    try { r = await g.lire(cle); } catch (e) {
      if (moi !== tour) return;
      corps.innerHTML = '<p class="t360-fen__mot" role="alert">Le chargement n’a pas abouti.<br><button type="button" class="t360-fen__tous" data-f-encore>Réessayer</button></p>';
      return;
    }
    if (moi !== tour) return;
    if (!r) { q('[data-f-titre]').textContent = ''; q('[data-f-tous]').hidden = fen.dataset.genre === 'rapports'; corps.innerHTML = `<p class="t360-fen__mot">${esc(g.vide)}</p>`; return; }
    fen.dataset.cle = r.cle;
    entete('lecture', g.titre(r.cle));
    const note = g.note(r.cle, cle);
    corps.innerHTML = `${note ? `<p class="t360-fen__note">${esc(note)}</p>` : ''}<iframe title="${esc(g.nom)}" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe>${g.pied ? `<p class="t360-fen__pied">${esc(g.pied)}</p>` : ''}`;
    const c = q('iframe');
    const fonce = fen.dataset.genre === 'brief' && document.body.classList.contains('dark-mode');
    if (fonce) c.style.visibility = 'hidden'; // pas d éclair blanc avant le passage en foncé
    c.addEventListener('load', () => { if (fonce) { try { assombrir(c.contentDocument); } catch (e) { console.error('[BRIEF FONCÉ]', e); } c.style.visibility = ''; } ajuster(); setTimeout(ajuster, 600); setTimeout(ajuster, 2000); });
    c.srcdoc = r.doc;
  }

  async function lister() {
    const moi = ++tour, g = genre(), corps = q('[data-f-corps]');
    entete('liste', g.tous);
    corps.innerHTML = '<p class="t360-fen__mot" role="status">Chargement…</p>';
    let l = [];
    try { l = await g.liste(); } catch (e) { /* message ci-dessous */ }
    if (moi !== tour) return;
    if (!l.length) { corps.innerHTML = '<p class="t360-fen__mot">La liste n’a pas pu être chargée.</p>'; return; }
    const mois = new Map();
    l.forEach((c) => { const m = c.slice(0, 7); if (!mois.has(m)) mois.set(m, []); mois.get(m).push(c); });
    corps.innerHTML = [...mois].map(([m, cles]) => `<section class="t360-fen__mois"><h3>${esc(maj(dit(m + '-15', { month: 'long', year: 'numeric' })))}</h3><div class="t360-fen__puces">${cles.map((c) => `<button type="button" data-f-cle="${c}"${c === fen.dataset.cle ? ' aria-current="true"' : ''}><span>${esc(g.puce(c))}</span>${c === l[0] ? '<em>Le dernier</em>' : ''}</button>`).join('')}</div></section>`).join('');
  }

  function ouvrir(nom) {
    if (!GENRES[nom]) return;
    construire();
    rappel = document.activeElement;
    fen.dataset.genre = nom; fen.dataset.cle = '';
    if (!fen.open) fen.showModal();
    document.documentElement.classList.add('t360-fen-ouverte');
    lire('');
  }
  window.T360Fenetres = { ouvrir, _assombrir: assombrir };

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-t360-fenetre]');
    if (!b || e.defaultPrevented || b.closest('.ac--remue')) return; // rangement des blocs en cours
    ouvrir(b.dataset.t360Fenetre);
  });
})();
