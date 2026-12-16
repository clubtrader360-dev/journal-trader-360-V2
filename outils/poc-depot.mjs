// ========================================================================
// Relève les minutes ES CNBC de la dernière séance close et les écrit dans <dossier>,
// une par contrat (principal et suivant). Lancé par poc-depot.yml le soir de chaque
// séance et le week-end ; le brief les relit en secours (api/_lib/marche/poc-depot.js).
//
//   node outils/poc-depot.mjs <dossier> [séance AAAA-MM-JJ]
//
// Sortie 0 : minutes du contrat principal écrites (ou déjà valides). Sortie 1 : non.
// Rien n'est écrit si les contrôles internes de poc.js refusent les minutes.
// ========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { esMinutesCnbc, codeCnbc, contratFrontMonth } from '../api/_lib/marche/sources.js';
import { estSeance, seanceAvant, seanceApres, dateLocale } from '../api/_lib/marche/calendriers.js';
import { pocControle } from '../api/_lib/marche/poc.js';
import { nomFichierPoc } from '../api/_lib/marche/poc-depot.js';

const [dossier, seanceArg] = process.argv.slice(2);
if (!dossier) { console.error('usage : node outils/poc-depot.mjs <dossier> [séance]'); process.exit(2); }

// La séance close la plus récente, à l'heure de New York (16h00 + 15 min de marge).
function derniereSeanceClose(maintenant = Date.now()) {
  const jour = dateLocale('US', maintenant);
  const hm = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false })
    .format(new Date(maintenant)).replace(':', ''));
  return estSeance('US', jour) && hm >= 1615 ? jour : seanceAvant('US', jour);
}

const seance = seanceArg || derniereSeanceClose();
// Le brief qui lira ce dépôt est celui de la séance suivante : ses contrats font foi.
const front = contratFrontMonth(seanceApres('US', seance));
const contrats = [...new Set([front.contrat, front.suivant.contrat].map(codeCnbc))];
const principal = codeCnbc(front.contrat);
fs.mkdirSync(dossier, { recursive: true });

let okPrincipal = false;
for (const code of contrats) {
  const f = path.join(dossier, path.basename(nomFichierPoc(seance, code)));
  try {
    const mn = await esMinutesCnbc(code, seance);
    const p = pocControle(mn.barres);
    if (p.motif) { console.log(`❌ ${code} ${seance} : ${p.motif}`); continue; }
    const depot = { date: seance, contrat: code, releveA: new Date().toISOString(), source: mn.source,
                    pocReleve: p.valeur, minutesSeance: p.minutes, barres: mn.barres };
    fs.writeFileSync(f, JSON.stringify(depot));
    console.log(`✅ ${code} ${seance} : ${p.minutes} minutes, POC ${p.valeur} → ${path.basename(f)}`);
    if (code === principal) okPrincipal = true;
  } catch (e) {
    console.log(`❌ ${code} ${seance} : ${e.message}`);
  }
}
process.exit(okPrincipal ? 0 : 1);
