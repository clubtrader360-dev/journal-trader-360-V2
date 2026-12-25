// ========================================
// API ROUTE : CONTRÔLE DE 6H45 DU BRIEF MARCHÉ (v22)
// Route : /api/cron/brief-controle?saison=hiver|ete
// Cron Vercel : 6h45 Paris du lundi au vendredi (5h45 UTC en hiver, 4h45 UTC en été).
// ========================================
// 6h45 = échéance d'envoi du brief. Si l'étiquette brief-envoye-<date> manque et
// qu'aucun run n'est en cours, le brief n'est pas parti : on relance le workflow UNE
// fois (mode=production) et on dépose UNE ligne dans la rubrique Admin de l'appli,
// onglet Brief. Plus rien sur Discord (Manu, 25/12/2026). Brief parti ou en cours : rien.
//
// Test : ?mode=apercu relance en mode apercu (aucun envoi aux listes) quel que soit
// l'état, et ne dépose la ligne dans l'appli que si &alerte=oui (ligne marquée 🧪 TEST).
// La réponse dit ce que la production aurait fait (champ `production`).
// ========================================

import { garde, decisionProduction, lancerBrief, infosParis } from './brief-declencheur.js';
import { versFil } from '../app/_fil.js';

async function deposer(ligne) {
  await versFil('brief', { content: ligne }); // rubrique Admin de l'appli et du site
}

function ligneAlerte(run, test) {
  const [, mm, jj] = infosParis().date.split('-');
  const lien = run ? ` [run](<${run}>)` : '';
  return `${test ? '🧪 TEST ' : ''}❌ Brief du ${jj}/${mm} pas parti à 6h45, relance automatique lancée.${lien}`;
}

export default async function handler(req, res) {
  const nom = 'BRIEF-CONTROLE';
  if (garde(req, res, { nom })) return;
  const apercu = req.query?.mode === 'apercu';
  try {
    const d = await decisionProduction({ saisonCron: req.query?.saison });
    console.log(`[${nom}] production : ${d.agir ? 'relance' : 'rien'} (${d.raison})`);
    if (!apercu && !d.agir) return res.status(200).json({ relance: false, raison: d.raison, etat: d.etat });

    const run = await lancerBrief(apercu ? 'apercu' : 'production');
    console.log(`[${nom}] ${apercu ? '🧪 aperçu' : '🔁 relance'} lancée : ${run}`);
    let appli = 'non déposé';
    if (!apercu || req.query?.alerte === 'oui') { await deposer(ligneAlerte(run, apercu)); appli = 'déposé'; }
    return res.status(200).json(apercu
      ? { mode: 'apercu', run, appli, production: d }
      : { relance: true, run, appli, raison: d.raison, etat: d.etat });
  } catch (e) {
    console.error(`[${nom}] ❌ ${e.message}`);
    // Contrôle ou relance impossible (GitHub, jeton) : on le dit quand même dans l'appli.
    if (!apercu) {
      const [, mm, jj] = infosParis().date.split('-');
      await deposer(`❌ Brief du ${jj}/${mm} : contrôle de 6h45 impossible (${e.message}), vérifier à la main.`);
    }
    return res.status(500).json({ error: e.message });
  }
}
