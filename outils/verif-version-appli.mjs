// 13/12/2026 : la version de l'appli existe à trois endroits. S'ils diffèrent, l'appli se recharge en boucle.
// À lancer avant chaque mise en ligne : node outils/verif-version-appli.mjs
import { readFileSync } from 'node:fs';
const js = readFileSync('assets/appli-trader360.js', 'utf8').match(/const VERSION = '(\d+)'/)?.[1];
const txt = readFileSync('assets/appli-version.txt', 'utf8').trim();
const html = readFileSync('index.html', 'utf8').match(/appli-trader360\.js\?v=(\d+)/)?.[1];
if (js && js === txt && txt === html) { console.log('Version appli cohérente : ' + js); }
else { console.error('VERSION APPLI INCOHÉRENTE : script ' + js + ', appli-version.txt ' + txt + ', index.html ' + html); process.exit(1); }
