// ========================================================================
// Les minutes ES DÉPOSÉES, pour le POC du lundi (14/12/2026).
//
// ⚠️ LE PROBLÈME. Le graphique « 1D » de CNBC ne rend que la séance Globex en cours et
// la précédente. Le lundi à 3h13 Paris (dimanche soir à New York), la séance en cours
// a ouvert dimanche à 18h00 : les minutes du vendredi ne sont plus dans la réponse.
// Relevé sur chaque lundi depuis le 16/11/2026 : « 248 barres reçues, aucune datée du
// 2026-11-20 (première : 20261122180000) ». Résultat : POC en n/d, collecte relancée
// toutes les 10 min jusqu'à l'heure limite, brief parti en retard (6h12 au lieu de 5h43).
// Les barres de 5 minutes ne sont pas une solution (autre POC, voir zones.js).
//
// LA SOLUTION. Les mêmes minutes CNBC (même contrat, même méthode) sont relevées le
// soir de chaque séance et le week-end, quand elles sont encore dans la fenêtre, et
// déposées sur la branche de données `donnees-marche` (poc/<séance>_<contrat>.json,
// workflow poc-depot.yml). Le brief les relit en SECOURS quand CNBC ne les rend plus,
// et refait le calcul et TOUS les contrôles de poc.js avec le règlement du jour.
// Ce n'est pas une deuxième source : ce sont les minutes CNBC, gardées.
// ========================================================================
import { obtenir } from './sources.js';

export const BRANCHE_DONNEES = 'https://raw.githubusercontent.com/clubtrader360-dev/journal-trader-360-v2/donnees-marche';

export const nomFichierPoc = (seanceIso, contratCnbc) => `poc/${seanceIso}_${contratCnbc}.json`;

/** Les minutes déposées d'une séance et d'un contrat, contrôlées. Même forme que esMinutesCnbc. */
export async function esMinutesDeposees(contratCnbc, seanceIso, { lire = (url) => obtenir(url) } = {}) {
  const txt = await lire(`${BRANCHE_DONNEES}/${nomFichierPoc(seanceIso, contratCnbc)}`);
  let j;
  try { j = JSON.parse(txt); } catch { throw new Error('dépôt illisible'); }
  // La date et le contrat sont LUS DANS LE FICHIER, pas déduits de son nom.
  if (j?.date !== seanceIso) throw new Error(`dépôt daté du ${j?.date || 'inconnu'}, séance ${seanceIso} attendue`);
  if (j?.contrat !== contratCnbc) throw new Error(`dépôt du contrat ${j?.contrat || 'inconnu'}, ${contratCnbc} attendu`);
  const jour = seanceIso.replace(/-/g, '');
  const barres = (Array.isArray(j.barres) ? j.barres : []).filter((b) => b && b.date === jour
    && [b.haut, b.bas, b.cloture].every((x) => typeof x === 'number' && Number.isFinite(x)) && Number.isFinite(b.hhmm));
  if (!barres.length) throw new Error('dépôt sans minute de la séance');
  return { symbole: contratCnbc, barres, source: `CNBC (barres 1 min ${contratCnbc}, relevées le ${j.releveA || '?'} et déposées)` };
}
