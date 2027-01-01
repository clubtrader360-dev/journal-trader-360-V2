// ========================================
// POSITIONS 360 : le laissez-passer membre (01/01/2027)
// ========================================
// L extension « Positions by Trader 360 » pose le nombre de contrats de l outil du même nom
// dans la case quantité de Tradovate. Cette aide est réservée aux comptes actifs du journal.
// C est une extension à part de « Journal Trader 360 », qui ne fait que l import des trades.
//
// 1. Le journal, membre connecté, demande un laissez-passer au serveur (action pos-passe).
// 2. Il le remet à l extension, qui le garde dans Chrome.
// 3. L extension le fait contrôler par le serveur (action pos-controle). Le serveur relit la signature,
//    la date de fin ET l état du compte au moment du contrôle : un membre qui part est coupé au contrôle suivant.
//
// Le laissez-passer ne donne accès à rien d autre : ni au journal, ni aux trades, ni au compte.
// Il porte l identifiant du compte et une date de fin, signés par le serveur. Personne ne peut en fabriquer un.
// La clé de signature est dérivée d une clé déjà présente sur le serveur : aucun nouveau secret à créer.
// ========================================

import crypto from 'node:crypto';

export const DUREE = 30 * 24 * 60 * 60 * 1000; // 30 jours, renouvelé à chaque ouverture du journal
const VERSION = 'v1';

// Clé de signature : dérivée, jamais la clé du serveur elle-même.
export function cle(secret) {
  if (!secret || String(secret).length < 20) throw new Error('clé serveur manquante pour le laissez-passer');
  return crypto.createHmac('sha256', String(secret)).update('t360-positions-passe-' + VERSION).digest();
}

const signature = (corps, cleBin) => crypto.createHmac('sha256', cleBin).update(VERSION + '.' + corps).digest();

export function signer(uuid, cleBin, maintenant = Date.now(), duree = DUREE) {
  if (!/^[0-9a-f-]{36}$/i.test(String(uuid || ''))) throw new Error('identifiant de compte invalide');
  const fin = maintenant + duree;
  const corps = Buffer.from(JSON.stringify({ u: String(uuid), f: fin })).toString('base64url');
  return { passe: VERSION + '.' + corps + '.' + signature(corps, cleBin).toString('base64url'), fin };
}

// Rend { uuid, fin } si le laissez-passer est bien le nôtre et encore valable, sinon null. Ne lève jamais d erreur.
export function lire(passe, cleBin, maintenant = Date.now()) {
  try {
    if (typeof passe !== 'string' || passe.length > 400) return null;
    const m = /^v1\.([A-Za-z0-9_-]{20,300})\.([A-Za-z0-9_-]{43})$/.exec(passe);
    if (!m) return null;
    const attendu = signature(m[1], cleBin);
    const recu = Buffer.from(m[2], 'base64url');
    if (recu.length !== attendu.length || !crypto.timingSafeEqual(recu, attendu)) return null;
    const c = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
    if (!c || typeof c.u !== 'string' || !/^[0-9a-f-]{36}$/i.test(c.u)) return null;
    const fin = Number(c.f);
    if (!Number.isFinite(fin) || fin <= maintenant) return null;
    return { uuid: c.u, fin };
  } catch (e) {
    return null;
  }
}
