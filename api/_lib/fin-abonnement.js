/**
 * ABONNEMENT TERMINÉ (Manu, 23/12/2026, 02h30) : le membre garde la formation, et elle seule.
 * `acces_membre.fin_abonnement_le` est posée par la fermeture du matin (api/coach/membres.js).
 * Le journal et la communauté se ferment par leurs droits. Cette date ferme ce qui ne regardait que
 * `users.status` : lives, replays, brief, rapport, notifications, Bourse 360.
 * Migration absente : personne n est terminé, tout marche comme avant.
 */
const ABSENTE = ['42703', 'PGRST204'];
export async function abonnementTermine(sb, uid) {
  const { data, error } = await sb.from('acces_membre').select('fin_abonnement_le').eq('user_id', uid).maybeSingle();
  if (error) { if (!ABSENTE.includes(error.code)) console.error(`[FIN-ABONNEMENT] ⚠️ illisible pour ${uid} : ${error.message}`); return false; }
  return !!data?.fin_abonnement_le;
}
/** Les adresses des membres terminés (minuscules), pour les listes d envoi. Une panne ne bloque pas l envoi. */
export async function emailsTermines(sb) {
  const { data, error } = await sb.from('acces_membre').select('user_id').not('fin_abonnement_le', 'is', null);
  if (error) { if (!ABSENTE.includes(error.code)) console.error(`[FIN-ABONNEMENT] ⚠️ liste illisible : ${error.message}`); return new Set(); }
  if (!data?.length) return new Set();
  const { data: u, error: e2 } = await sb.from('users').select('email').in('uuid', data.map((x) => x.user_id));
  if (e2) { console.error(`[FIN-ABONNEMENT] ⚠️ adresses illisibles : ${e2.message}`); return new Set(); }
  return new Set((u || []).map((x) => String(x.email || '').trim().toLowerCase()).filter(Boolean));
}
/** Retire ses appareils des notifications. Non bloquant : l inscription est de toute façon refusée ensuite. */
export async function retirerNotifications(sb, uid) {
  try {
    const b = sb.storage.from('live-files'); const { data } = await b.list('push', { limit: 1000 }); const siens = [];
    for (const f of data || []) {
      if (!/\.json$/.test(f.name)) continue;
      const { data: d } = await b.download(`push/${f.name}`);
      try { if (d && JSON.parse(await d.text()).uid === uid) siens.push(`push/${f.name}`); } catch { /* fichier illisible : pas le sien */ }
    }
    if (siens.length) await b.remove(siens);
    return siens.length;
  } catch (e) { console.error(`[FIN-ABONNEMENT] ⚠️ notifications non retirées pour ${uid} : ${e.message}`); return 0; }
}
