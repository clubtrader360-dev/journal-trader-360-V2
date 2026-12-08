// Banc de l'Accueil (08/12/2026, après le blocage sur le logo pendant le live).
// Rend l'Accueil dans des centaines de situations (coach ou membre, live programmé ou non,
// salle en direct ou fermée, blocs vides ou absents) et échoue si UNE seule plante.
// À lancer avant chaque publication :  node outils/accueil-banc.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../assets/communaute-accueil.js', import.meta.url), 'utf8');
const noop = () => {};
const el = () => ({ addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], classList: { add: noop, remove: noop, contains: () => false, toggle: noop }, style: {}, dataset: {}, appendChild: noop, setAttribute: noop });
const fenetre = { addEventListener: noop, removeEventListener: noop, setTimeout, clearTimeout, setInterval, clearInterval, localStorage: { getItem: () => null, setItem: noop, removeItem: noop } };
const document = { documentElement: el(), body: el(), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: el, addEventListener: noop, contains: () => true };
const ctxVm = { window: fenetre, document, console, Date, Intl, Math, JSON, Promise, URL, setTimeout, clearTimeout, setInterval, clearInterval, navigator: { userAgent: 'banc' }, localStorage: fenetre.localStorage };
fenetre.window = fenetre; fenetre.document = document;
vm.createContext(ctxVm);
vm.runInContext(code, ctxVm);
const A = fenetre.CommunauteAccueil;
if (!A || !A._rendre) { console.error('ÉCHEC : CommunauteAccueil._rendre introuvable'); process.exit(1); }

const h = (dh) => new Date(Date.now() + dh * 3600e3).toISOString();
const auj = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const lives = {
  aucun: { live: null, prochains: [] }, absent: null, vide: {},
  direct: { live: { titre: 'Séance', debut: h(-1), fin: h(1), etat: 'direct' }, prochains: [] },
  directSansTitre: { live: { debut: h(-1), etat: 'direct' }, prochains: [] },
  bientot: { live: { titre: 'Séance', debut: h(2), fin: h(4), etat: 'bientot' }, prochains: [] },
  termine: { live: { titre: 'Séance', debut: h(-3), fin: h(-1), etat: 'termine' }, prochains: [] },
  prochain: { live: null, prochains: [{ titre: 'Live', debut: h(20), fin: h(22) }] },
};
const salles = { absente: undefined, fermee: { url: 'https://x', enDirect: false }, direct: { url: 'https://x', enDirect: true }, directSansUrl: { enDirect: true } };
const creneaux = {
  aucun: [], absent: null,
  enCours: [{ id: 'a', debut: h(-1), fin: h(1), type: 'live', animateur: 'Manu' }],
  futur: [{ id: 'b', debut: h(5), fin: h(7), type: 'coaching', animateur: 'Nadir', titre: 'Coaching' }],
  sansType: [{ id: 'c', debut: h(-1), fin: h(1) }],
};
const plein = {
  affiliation: { actif: true, lien: 'https://x' }, codes: { partenaires: [{ nom: 'Apex', code: 'T360', principal: true, offres: [{ remise: '-80 %' }] }] },
  eco: { evenements: [{ jour: auj, date: h(1), heure: '14h30', titre: 'Inflation', impact: 'fort' }, { jour: auj, date: h(2), heure: '16h00', titre: null, impact: 'moyen' }] },
  checklist: { items_checked: 3, total_items: 9 }, trades: [{ id: 1, trade_date: auj, pnl: 120, direction: 'long' }], journal: [{ entry_date: auj, content: 'x' }],
  comptes: [{ id: 1, name: 'Apex 50K', initial_balance: 50000 }], questions: [{ id: 'q', contenu: 'Question ?', created_at: h(-2) }], reponses: [],
  seance: [{ id: 's', auteur_nom: 'Nadir', contenu: 'Bilan', created_at: h(-3) }], replay: [{ id: 1, title: 'Replay', replay_date: auj }],
  annonces: [{ id: 'n', auteur_nom: 'Manu', contenu: 'Annonce', created_at: h(-4), epingle: true }], recents: [{ salon_id: 'annonces', auteur_nom: 'Manu', contenu: 'x', created_at: h(-1) }],
  coaching: [{ id: 'k', date_seance: auj, resume: 'Résumé', consignes: ['a'] }], progression: [{ lecon_id: 'l1', vue: true, last_watched_at: h(-5) }],
};
const variantesBloc = (k) => [plein[k], null, undefined, Array.isArray(plein[k]) ? [] : {}];

let n = 0, echecs = 0, secours = 0;
const essai = (nom, coach, d, salle) => {
  n++;
  fenetre.T360Salle = salle;
  const ctx = { S: { moi: 'u1', prenom: 'Test', coach, nonLus: {}, salons: [{ id: 'annonces', nom: 'Annonces' }], lectures: {} }, quand: () => 'il y a 1 h', marquerLu: noop };
  try { const html = A._rendre(ctx, d); if (!html.includes('ac--v2')) throw new Error('page sans .ac--v2'); }
  catch (e) {
    echecs++;
    let s = ''; try { s = A._rendreSur(ctx, d); } catch (x) { s = 'PLANTE AUSSI : ' + x.message; }
    if (s.includes('ac--v2') && !s.includes('n’a pas pu')) secours++;
    if (echecs <= 15) console.error(`✗ ${nom} : ${e.message}`);
  }
};
for (const coach of [true, false]) for (const [nl, live] of Object.entries(lives)) for (const [ns, salle] of Object.entries(salles)) for (const [nc, cr] of Object.entries(creneaux)) {
  essai(`${coach ? 'coach' : 'membre'} live=${nl} salle=${ns} planning=${nc}`, coach, { accompagne: true, formation: true, auj, t: { ...plein, live, creneaux: cr } }, salle);
}
for (const coach of [true, false]) for (const k of Object.keys(plein)) for (const v of variantesBloc(k)) for (const ns of ['absente', 'direct']) {
  essai(`${coach ? 'coach' : 'membre'} ${k}=${JSON.stringify(v) === undefined ? 'undefined' : String(JSON.stringify(v)).slice(0, 20)} salle=${ns}`, coach, { accompagne: true, formation: true, auj, t: { ...plein, live: lives.aucun, creneaux: creneaux.enCours, [k]: v } }, salles[ns]);
}
for (const coach of [true, false]) for (const acc of [true, false]) for (const form of [true, false]) essai(`droits acc=${acc} form=${form}`, coach, { accompagne: acc, formation: form, auj, t: {} }, undefined);

console.log(`${n} situations rendues, ${echecs} plantage(s)${echecs ? `, dont ${secours} rattrapé(s) par le mode de secours` : ''}.`);
process.exit(echecs ? 1 : 0);
