/**
 * BANC DU MODULE 4 AU CHOIX (31/12/2026). `node outils/formation-choix-banc.mjs [ref]`
 * Compare la structure de ce dépôt à celle d'une référence git (origin/main par défaut),
 * sur les combinaisons RELEVEES EN BASE le 31/12/2026, puis éprouve les deux parcours.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const ref = process.argv[2] || 'origin/main';
const F = ['formation-donnees.js', 'formation-quiz.js', 'formation-certification.js'].map((f) => `assets/${f}`);
const charge = (lire, hote) => { const b = {}; b.window = b; b.globalThis = b; if (hote) b.location = { hostname: hote }; for (const f of F) new Function('window', 'globalThis', 'location', lire(f))(b, b, b.location); return b; };
const ici = (hote) => charge((f) => readFileSync(f, 'utf8'), hote);
const A = charge((f) => execFileSync('git', ['show', `${ref}:${f}`], { encoding: 'utf8', maxBuffer: 1e8 }));
const N = ici();
const partsXp = (n) => { if (!n) return []; const b = Math.floor(100 / n); return Array.from({ length: n }, (_, i) => b + (i < 100 - b * n ? 1 : 0)); };
let ko = 0; let ok = 0;
const dire = (t, c, x = '') => { if (c) ok += 1; else { ko += 1; console.log(`  KO  ${t} ${x}`); } };
const mods = (B) => B.FormationDonnees.MODULES.map((m) => (B.FORMATION_QUIZ[m.cle] || m.certification ? { ...m, lecons: [...m.lecons, { id: `m${m.cle}-quiz`, quiz: true }] } : m));
function etat(B, vus, quiz) {
  const D = B.FormationDonnees;
  const v = (id) => (/-quiz$/.test(id) ? quiz.has(id.slice(1, -5)) : vus.has(id));
  let xp = 0; let faites = 0; let total = 0; const finis = []; const pct = {};
  for (const m of mods(B)) {
    if (m.introduction) continue;
    if (!m.bonus) {
      if (D.xpGagnes) xp += D.xpGagnes(m, v, partsXp);
      else { const p = D.partsAlignees(m, partsXp); m.lecons.forEach((l, i) => { if (v(l.id)) xp += p[i]; }); }
    }
    const p = D.places ? D.places(m, v) : { faites: m.lecons.filter((l) => !l.bonus && v(l.id)).length, total: m.lecons.filter((l) => !l.bonus).length };
    faites += p.faites; total += p.total; pct[m.cle] = p.total ? Math.round(p.faites / p.total * 100) : 0;
    if (D.moduleTermine(m, v, (c) => quiz.has(c))) { finis.push(m.cle); xp += m.certification ? 1000 : (m.bonus ? 0 : 250); }
  }
  const nx = D.prochaine ? D.prochaine(v) : D.SUITE.find((l) => !v(l.id));
  const bo = D.vuesComptees ? D.vuesComptees(vus) : vus.size;
  return JSON.stringify({ xp, faites, total, finis, pct, bo, tl: D.total(), nx: nx ? nx.id : null });
}
/* 1. Les 111 élèves en base : sept combinaisons au module 4, relevées le 31/12/2026. */
const L = (s) => s.split(',').map((x) => `m04-l${x}`);
const base = [[L('0,1,2,3,4'), 0, 36], [L('0,1,2,3,4'), 1, 29], [L('0,1,2,3'), 0, 22], [[], 0, 21], [L('0,1,2,3'), 1, 1], [L('0,1,2,4'), 0, 1], [L('0,3'), 0, 1]];
// 31/12, 17h05 : le chapitre de l'extension ajoute 1 au total affiché, contrôlé à part plus bas.
// 31/12, 19h10 (Emmanuel) : une vidéo bonus vue rapporte XP_BONUS en plus. Seul écart d'XP admis, retiré avant de comparer.
const BONUS = N.FormationDonnees.MODULES.filter((m) => !m.bonus && !m.introduction).flatMap((m) => m.lecons.filter((l) => l.bonus).map((l) => l.id));
const PB = N.FormationDonnees.XP_BONUS; const PA = A.FormationDonnees.XP_BONUS || 0;
const horsBonus = (e, vus) => { const o = JSON.parse(e); o.xp -= (PB - PA) * BONUS.filter((id) => vus.has(id)).length; return JSON.stringify(o); };
const sansTotal = (e) => e.replace(/"tl":\d+/, '"tl":0');
let perdus = 0; let n = 0;
for (const [vus, q, nb] of base) { n += nb; const a = etat(A, new Set(vus), new Set(q ? ['04'] : [])); const b = etat(N, new Set(vus), new Set(q ? ['04'] : [])); if (sansTotal(a) !== sansTotal(b)) { perdus += nb; console.log(a, b); } }
dire('les élèves en base gardent leurs chiffres', perdus === 0, `${perdus} changent`);
console.log(`  ${n} élèves relus, ${perdus} changement(s)`);
/* 2. Des parcours tirés au hasard, sans chapitre Tradovate : ancien et nouveau identiques. */
const tous = A.FormationDonnees.SUITE.map((l) => l.id); const cles = Object.keys(A.FORMATION_QUIZ).concat('10');
// Le chapitre de l'extension (m05-l13) peut être proposé comme prochaine leçon, comme les autres bonus. C'est le seul autre écart admis.
// La leçon proposée ensuite suit l'ordre des chapitres : m04-l1 passe avant m04-l0 (Emmanuel, 31/12, 16h25). Tout le reste doit être identique.
const sansOrdre = (e) => sansTotal(e).replace(/"nx":"m04-l[01]"/, '"nx":"début du module 04"');
let ecarts = 0; for (let k = 0; k < 3000; k += 1) { const p = Math.random(); const v = new Set(tous.filter(() => Math.random() < p)); const q = new Set(cles.filter(() => Math.random() < p)); const a = etat(A, v, q); let b = horsBonus(etat(N, v, q), v); if (['m05-l13', 'm05-l14', 'm05-l15'].includes(JSON.parse(b).nx)) b = JSON.stringify({ ...JSON.parse(b), nx: JSON.parse(a).nx }); if (sansOrdre(a) !== sansOrdre(b)) ecarts += 1; }
dire('3000 parcours au hasard identiques à la référence', ecarts === 0, `${ecarts} écarts`);
{ const cp = Object.keys(N.FORMATION_QUIZ).concat('10'); const sansB = new Set(N.FormationDonnees.SUITE.map((l) => l.id).filter((id) => !BONUS.includes(id)));
  const x = JSON.parse(etat(N, sansB, new Set(cp))); const y = JSON.parse(etat(N, new Set([...sansB, ...BONUS]), new Set(cp)));
  dire('certifié sans les bonus : tous les modules restent terminés, certification comprise', x.finis.join() === y.finis.join() && x.finis.includes('10'), x.finis.join());
  dire(`les ${BONUS.length} vidéos bonus vues ajoutent ${PB} XP chacune, rien d'autre`, y.xp - x.xp === PB * BONUS.length && x.faites === y.faites && x.total === y.total, y.xp - x.xp); }
/* 3. Chaque plateforme seule mène au bout, et la seconde ne change rien. */
const TV = L('2,4'); const TD = L('5,6,7'); const com = L('0,1');
const D = N.FormationDonnees; const m4 = mods(N).find((m) => m.cle === '04');
const val = (v, q = []) => JSON.parse(etat(N, new Set(v), new Set(q)));
for (const [nom, p] of [['TradingView', TV], ['Tradovate', TD]]) {
  const s = new Set([...com, ...p]); const v = (id) => s.has(id);
  dire(`${nom} seul : plus aucune vidéo à voir`, D.leconsAFaire(m4, v).filter((l) => !l.quiz && !v(l.id)).length === 0);
  dire(`${nom} seul : 80 % avant le quiz, 100 % après`, val([...com, ...p]).pct['04'] === 80 && val([...com, ...p], ['04']).pct['04'] === 100);
  dire(`${nom} seul : 350 XP avec le quiz`, val([...com, ...p], ['04']).xp === 350, val([...com, ...p], ['04']).xp);
  dire(`${nom} seul : module terminé`, val([...com, ...p], ['04']).finis.includes('04'));
  dire(`${nom} seul : 4 chapitres comptés`, val([...com, ...p]).bo === 4);
  dire(`${nom} seul : la suite est le module 05`, D.prochaine((id) => /^m0[0-3]/.test(id) || s.has(id)).id === 'm05-l0');
}
dire('les deux plateformes : rien de plus, rien de moins', etat(N, new Set([...com, ...TV, ...TD]), new Set(['04'])) === etat(N, new Set([...com, ...TV]), new Set(['04'])));
/* 4. Aucun chapitre vu en plus ne fait baisser un chiffre, dans aucun ordre. */
let baisses = 0; const six = [...com, ...TV, ...TD];
for (let k = 0; k < 2000; k += 1) { const o = [...six].sort(() => Math.random() - 0.5); let p = val([]); for (let i = 1; i <= o.length; i += 1) { const c = val(o.slice(0, i)); if (c.xp < p.xp || c.pct['04'] < p.pct['04'] || c.bo < p.bo) baisses += 1; p = c; } }
dire('aucune baisse en changeant d avis', baisses === 0, `${baisses}`);
dire('suivant : l1 vers l0, l0 vers l2, l4 vers le module 05, l7 vers le module 05', D.suivante('m04-l1').id === 'm04-l0' && D.suivante('m04-l0').id === 'm04-l2' && D.suivante('m04-l4').id === 'm05-l0' && D.suivante('m04-l7').id === 'm05-l0');
dire('m04-l3 n est jamais réutilisé', !D.lecon('m04-l3'));
/* 5. Le quiz : même nombre, posé seulement hors du site en ligne tant que l accord manque. */
const V = N.FORMATION_QUIZ['04'].variantes.tradovate;
const ids = (h, p) => ici(h).FormationDonnees.quizDe('04', p).questions.map((q) => q.id);
dire('quiz TradingView inchangé', ids('www.journaltrader360.fr', 'tradingview').length === 14 && ids('x.vercel.app', 'tradingview').every((i) => /^q04-/.test(i)));
dire('quiz Tradovate sur la préversion : 14 questions, 4 communes', ids('x.vercel.app', 'tradovate').length === 14 && ids('x.vercel.app', 'tradovate').filter((i) => /^q04-/.test(i)).join() === 'q04-1,q04-2,q04-3,q04-4');
dire('quiz Tradovate en ligne : seulement après accord', V.valide || ids('www.journaltrader360.fr', 'tradovate').every((i) => /^q04-/.test(i)));
dire('chaque question Tradovate renvoie à un chapitre Tradovate', V.questions.every((q) => TD.includes(q.renvoi.lecon)));
dire('aucun identifiant de question en double', new Set(D.questionsDe(N.FORMATION_QUIZ['04']).map((q) => q.id)).size === 24);
dire('compte démo : vidéo active, lien Tradovate dessous', !D.lecon('m04-l5').attente && /^https:\/\/info\.tradovate\.com\//.test(D.lecon('m04-l5').lien.url));
{ const l = D.lecon('m04-l6'); dire('Tradovate en main : vidéo active, exercice en 4 étapes dessous', !l.attente && l.minutes === 11 && l.exercice.etapes.length === 4 && /sans bracket/.test(l.exercice.fin[0]));
  dire('suite des 14 jours : sa place est gardée juste après', D.suivante('m04-l6').id === 'm04-l7' && D.lecon('m04-l7').attente === true);
  dire('quiz : chaque renvoi tombe dans la vidéo', V.questions.filter((q) => q.renvoi.lecon === 'm04-l6').every((q) => q.renvoi.de < q.renvoi.a && q.renvoi.a <= 11)); }
/* 6. Les mentions sous les vidéos : 21 sur Discord, plus celle de l'extension (m05-l13, 31/12 17h05). */
const avec = D.SUITE.filter((l) => l.mentions).map((l) => l.id).sort();
const voulues = 'm00-l0 m01-l3 m01-l6 m02-l4 m04-l2 m04-l4 m05-l2 m05-l5 m05-l8 m05-l12 m05-l13 m07-l0 m07-l2 m07-l13 m07-l4 m07-l5 m07-l10 m07-l11 m08-l0 m09-l0 m09-l1 m09-l2'.split(' ').sort();
dire('22 vidéos portent une mention, pas une de plus', avec.join() === voulues.join(), avec.join());
dire('7.2 et 7 bis.1 : la mention Discord seule, aucune note Apex', ['m07-l2', 'm07-l10'].every((id) => D.lecon(id).mentions.length === 1 && !/apex/i.test(D.lecon(id).mentions[0])));
dire('aucun tiret long dans les mentions', !D.SUITE.some((l) => (l.mentions || []).some((t) => /[—–]/.test(t))));
/* 7. Le chapitre de l'extension Chrome (31/12, 17h05) : sa place, son texte, et rien qui bouge ailleurs. */
const m5 = mods(N).find((m) => m.cle === '05'); const i5 = m5.lecons.findIndex((l) => l.id === 'm05-l13');
dire('extension : juste après le chapitre du journal', i5 > 0 && m5.lecons[i5 - 1].id === 'm05-l10' && m5.lecons[i5 + 1].id === 'm05-l14');
dire('extension : hors XP, elle ne rouvre pas un module 5 fini', m5.lecons[i5].bonus === true && D.places(m5, () => false).total === 13 && val(m5.lecons.filter((l) => !l.bonus && !l.quiz).map((l) => l.id), ['05']).finis.includes('05'));
dire('68 leçons au total, extension, rapport hebdo et indicateur compris', D.total() === 68, D.total());
dire('extension : trois paragraphes, le texte validé à 17h04', D.lecon('m05-l13').mentions.length === 3 && /^Avec l'extension, tes trades Tradovate et TopstepX/.test(D.lecon('m05-l13').mentions[0]) && /clés API de Tradovate/.test(D.lecon('m05-l13').mentions[1]));
/* 8. Le chapitre du rapport hebdo (31/12, 18h27) : juste après l'extension, hors XP. */
const i6 = m5.lecons.findIndex((l) => l.id === 'm05-l14');
dire('rapport hebdo : entre l extension et le processus, hors XP', i6 === i5 + 1 && m5.lecons[i6 + 1].id === 'm05-l11' && m5.lecons[i6].bonus === true && !m5.lecons[i6].mentions);
/* 9. La nouvelle disposition (01/01/2027, 17h25) : l'indicateur avant le journal, la nouvelle vidéo du journal. */
const i7 = m5.lecons.findIndex((l) => l.id === 'm05-l15');
dire('indicateur : entre les cas concrets et le journal, en bonus', i7 > 0 && m5.lecons[i7 - 1].id === 'm05-l8' && m5.lecons[i7 + 1].id === 'm05-l9' && m5.lecons[i7].bonus === true);
dire('journal : sa vidéo a sa propre ligne, la note « pas à jour » est partie', D.lecon('m05-l10').videoCle === 'm05-l10-2027' && !(D.lecon('m05-l10').notes || []).length);
dire('intro du module 4 : la nouvelle vidéo a sa propre ligne, plus de place vide', D.lecon('m04-l0').videoCle === 'm04-l0-2027' && !D.lecon('m04-l0').attente && D.lecon('m04-l0').minutes === 1);
/* 10. La vidéo ambassadeur (02/01/2027) : préversion seulement, tant que sa page n'est pas ouverte. */
{ const l = (h) => ici(h).FormationDonnees.lecon('m09-l1'); const q = (h) => ici(h).FormationDonnees.quizDe('09', 'ambassadeur').questions.map((x) => x.id); const [ap, li] = [l('x.vercel.app'), l('www.journaltrader360.fr')];
  dire('ambassadeur en préversion : nouvelle vidéo, 3 minutes, plus de mention Discord', ap.videoCle === 'm09-l1-2027' && ap.minutes === 3 && !ap.mentions);
  dire('ambassadeur en ligne et côté serveur : rien ne change', [li, D.lecon('m09-l1')].every((x) => !x.videoCle && x.minutes === 7 && x.mentions.length === 1));
  const V9 = N.FORMATION_QUIZ['09'].variantes.ambassadeur;
  dire('quiz 9 en préversion : 10 questions, les 3 anciennes remplacées', q('x.vercel.app').length === 10 && !['q09-5', 'q09-6', 'q09-7'].some((i) => q('x.vercel.app').includes(i)));
  dire('quiz 9 en ligne : inchangé tant que l accord manque', V9.valide || q('www.journaltrader360.fr').join() === N.FORMATION_QUIZ['09'].questions.map((x) => x.id).join());
  dire('quiz 9 : chaque renvoi tombe dans la vidéo, aucun identifiant en double', V9.questions.every((x) => x.renvoi.lecon === 'm09-l1' && x.renvoi.a <= 4) && new Set(D.questionsDe(N.FORMATION_QUIZ['09']).map((x) => x.id)).size === 13); }
dire('places gardées : absentes hors aperçu (en ligne et côté serveur)', !D.SUITE.some((l) => l.apercu));
console.log(`  ${ok} contrôles justes, ${ko} faux`); process.exit(ko ? 1 : 0);
