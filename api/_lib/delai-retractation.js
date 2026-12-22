/**
 * LES 14 JOURS DE RÉTRACTATION ET LEUR LEVÉE (Manu, 22/12/2026, 17h35).
 * Pendant le délai, Intermédiaire et Confirmé restent fermés. Seule exception (CGV 7.5) : le membre
 * signe lui-même une demande distincte, qui ouvre la porte de l'Intermédiaire et de lui seul.
 * ⛔ Le texte signé est ICI, une seule fois : l'écran le montre, la base le garde, le mail le renvoie.
 * L.221-28 13° : accord exprès, perte du droit reconnue, confirmation sur support durable.
 */
const JOUR = 86400000;
const civil = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
function feries(an) {
  // Pâques (Meeus) : lundi de Pâques, Ascension, lundi de Pentecôte en dépendent.
  const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const paques = Date.UTC(an, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
  return new Set([...['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map((x) => `${an}-${x}`), ...[1, 39, 50].map((n) => new Date(paques + n * JOUR).toISOString().slice(0, 10))]);
}
/** Le dernier jour du délai (AAAA-MM-JJ). L.221-19 : le jour de la commande ne compte pas, et un délai qui finit un samedi, un dimanche ou un jour férié va jusqu'au jour ouvrable suivant. */
export function dernierJour(commandeLe) {
  let j = new Date(`${civil(new Date(commandeLe))}T00:00:00Z`).getTime() + 14 * JOUR;
  for (;;) {
    const x = new Date(j); const s = x.toISOString().slice(0, 10);
    if (![0, 6].includes(x.getUTCDay()) && !feries(x.getUTCFullYear()).has(s)) return s;
    j += JOUR;
  }
}
/** L'instant où le délai est fini : minuit, à Paris, au soir du dernier jour. */
export function finDelai(commandeLe) {
  const lendemain = new Date(Date.parse(`${dernierJour(commandeLe)}T00:00:00Z`) + JOUR).toISOString().slice(0, 10);
  for (const h of [22, 23]) { const t = new Date(Date.parse(`${lendemain}T00:00:00Z`) - (24 - h) * 3600000); if (civil(t) === lendemain && civil(new Date(t.getTime() - 1)) !== lendemain) return t.toISOString(); }
  throw new Error('fin du délai introuvable');
}
export const jourLong = (d) => new Date(d).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' });

export const VERSION_LEVEE = '2026-12-22';
export const TEXTE_LEVEE = {
  demande: 'Je demande expressément l’accès immédiat aux contenus du niveau intermédiaire, avant la fin du délai de rétractation de quatorze jours.',
  perte: 'Je reconnais que je perds mon droit de rétractation pour ces contenus dès leur mise à disposition.',
};
export const EFFETS_LEVEE = 'La garantie « 100 % satisfait ou remboursé » prend fin à l’ouverture du niveau. Pour la communauté et les séances en direct, ton droit de rétractation reste valable jusqu’à la fin des quatorze jours, et tu règles alors la part déjà fournie.';

const LEVABLE = ['intermediaire'];
const AVANCES = ['intermediaire', 'confirme'];
/** Pourquoi ce niveau ne peut pas être ouvert, ou null. */
export function refusNiveau(niveau, a, maintenant = new Date()) {
  if (!AVANCES.includes(niveau) || !a?.retractation_fin || new Date(a.retractation_fin) <= maintenant) return null;
  if (a.levee_le && LEVABLE.includes(niveau)) return null;
  const jour = jourLong(a.retractation_fin);
  return a.levee_le
    ? `Encore dans les 14 jours de rétractation. Le document signé ouvre l’Intermédiaire seulement. Le Confirmé s’ouvre à partir du ${jour}.`
    : `Encore dans les 14 jours de rétractation. Ce niveau s’ouvre à partir du ${jour}, ou avant si le membre signe la levée dans son espace Formation (Intermédiaire seulement).`;
}
