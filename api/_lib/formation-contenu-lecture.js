// Les réglages PUBLIÉS de la formation, posés depuis le back-office (01/01/2027).
// ⛔ Jamais la préversion ici : tableur, rapport du dimanche et mails suivent ce que voient les élèves.
// Une table absente ou muette rend `null` : l'appelant garde ce qu'il a déjà, rien ne casse.
let _memo = { le: 0, reglages: null };

/** @param {number} [dureeMs] réutilise la dernière lecture si elle est plus récente */
export async function reglagesPublies(sb, dureeMs = 0) {
  if (dureeMs && _memo.reglages && Date.now() - _memo.le < dureeMs) return _memo.reglages;
  try {
    const { data, error } = await sb.from('formation_contenu').select('reglages').eq('etat', 'publie').maybeSingle();
    if (error) throw new Error(error.message);
    _memo = { le: Date.now(), reglages: (data && data.reglages) || {} };
    return _memo.reglages;
  } catch (e) {
    console.warn('[FORMATION] ⚠️ réglages publiés illisibles :', e.message);
    return null;
  }
}
