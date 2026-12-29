// Bandeau du haut de l'appli : reste-t-il net sur iPhone ? (29/12/2026)
// iOS 26 pose son propre flou en haut d'une appli installée. Il ne le retire que si le point situé
// au milieu, à 4 px du haut, tombe sur un élément fixe, large d'au moins 90 % de l'écran, haut de plus
// de 10 px et peint d'une couleur unie (WebKit, LocalFrameView::fixedContainerEdges).
// Usage : node outils/bandeau-net-banc.mjs [autre fichier appli-trader360.js]
import fs from 'node:fs';
const src = fs.readFileSync(process.argv[2] || new URL('../assets/appli-trader360.js', import.meta.url), 'utf8');
const regle = (src.match(/t360-avec-bandeau #t360Bandeau\{(display:grid[^}]*)\}/) || [])[1];
if (!regle) { console.log('⛔ règle du bandeau introuvable : le banc ne mesure rien'); process.exit(1); }
const p = Object.fromEntries(regle.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
let ko = 0; const dire = (ok, m, v) => { console.log((ok ? 'ok  ' : '⛔  ') + m + '  ' + (v ?? '(absent)')); if (!ok) ko++; };
dire(p.position === 'fixed', 'bandeau fixe', p.position);
dire(p.top === '0' && p.left === '0' && p.right === '0', 'collé en haut, sur toute la largeur', [p.top, p.left, p.right].join(' '));
dire(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(p['background-color'] || p.background || ''), 'couleur unie et opaque', p['background-color'] || p.background);
dire(!/backdrop-filter/.test(regle), 'aucun flou dans la règle', 'aucun');
dire(p.opacity === undefined || p.opacity === '1', 'opacité entière', p.opacity || '1');
dire(/createElement\('header'\); bd\.id = 't360Bandeau'/.test(src), 'balise header', 'header');
console.log(ko ? '⛔ ' + ko + ' défaut(s)' : 'banc vert'); process.exit(ko ? 1 : 0);
