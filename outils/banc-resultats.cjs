// BANC DE LA LECTURE DES RÉSULTATS (communaute-salons.js, lireResultats). Usage : node outils/banc-resultats.cjs assets/communaute-salons.js
// Cas réels des récaps de coachs (08/12 : bilan final ; 14/12 : conclusion ✅ ; titres « 1er trade — … | +2 R ») + témoins.
const fs=require('fs');const src=fs.readFileSync(process.argv[2],'utf8');
const window={};const document={addEventListener(){},querySelector(){return null},querySelectorAll(){return []},createElement(){return {}}};
new Function('window','document','localStorage','sessionStorage',src)(window,document,{getItem(){return null},setItem(){}},{getItem(){return null},setItem(){}});
const {_lire:L,_session:Se}=window.CommunauteSalons;
const r08="📊 Récap de session Trader360 — 8 décembre après-midi\n@trader360 \nContexte\nAucune news.\n\n1er trade — Achat sur le pullback du pivot | BE\nbla\n\n2e trade — Vente sur les bas européens | −1 R\nbla\n\n3e trade — Deuxième tentative de vente | −0,3 R\nJe passe à −1,3 R sur la session.\n\n4e trade — Sortie à BE− | −0,1 R\nramène mon bilan à −1,4 R avant le dernier trade.\n\n5e trade — Vente | +4 R\nje sors à +4 R\n\n✅ Bilan de la session — 5 trades, +2,6 R.";
const r14="📊 Récap de session Trader360 — Lundi 14 décembre au matin\n\nContexte\nbla\n\n9h09 — Première opportunité, non prise\nUne première vente permettait de viser directement 2 R.\n\n1er trade — Vente sur modèle ICT | +2 R\nÀ 9h17… Je sors à 9h24 à +2 R. il y avait près de 4 R à chercher.\n\n✅ Belle session, +2 R en un seul trade de 7 minutes.";
const cas=[
 ['récap 08/12 (bilan final)',L(r08).r,2.6],
 ['session 08/12',Se(r08),'openus'],
 ['récap 14/12 (conclusion ✅)',L(r14).r,2],
 ['session 14/12',Se(r14),'matin'],
 ['titres de trades sans conclusion',L("Récap\n1er trade — Achat | BE\n2e trade — Vente | −1 R\n3e trade — Vente | +4 R\nFin.").r,3],
 ['« viser 2 R » non signé ignoré',L("Récap du matin\nContexte\nOn pouvait viser 2 R.\nPas de trade pris.").r,null],
 ['03/12',L("03/12/26 – Session live du matin | ES\nRésultat de la séance : +1R ✅ (1 SL à −1R, 1 TP à +2R)").r,1],
 ['04/12',L("04/12/26 – Session live du matin | ES\nRésultat de la séance : +1,5R (1 trade)").r,1.5],
 ['témoin Résultats -2R',L("Résultats : -2R").r,-2],
 ['R+1 (13/10)',L("13/10 Session 9h ✅ R+1").r,1],
 ['prix 7422,50 TP',L("Entrée 7422,50 TP atteint").r,1],
 ['bilan sans signe ignoré',L("Bilan : 5 trades\nTrade 1 : +1R\nTrade 2 : -1R").r,0],
];
let ko=0;for(const [n,r,a] of cas){const ok=r===a;if(!ok)ko++;console.log((ok?'OK ':'KO ')+n+' : attendu '+a+', obtenu '+r)}console.log(cas.length+' cas, '+ko+' écart(s)');process.exit(ko?1:0);
