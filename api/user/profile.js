// ========================================
// POST /api/user/profile?action=<action>
// Header : Authorization: Bearer <supabase JWT>
//
//   ?action=check-and-release   body { new_email }
//     → Valide le nouvel email + vérifie l'unicité + LIBÈRE un éventuel détenteur mort
//       (compte non-actif ou auth-only). NE CHANGE PAS l'email du compte courant.
//       Le changement réel se fait CÔTÉ CLIENT via sbClient.auth.updateUser({ email }),
//       qui déclenche la confirmation par lien (sécurisé). Le service role appliquerait
//       le changement SANS confirmation → trou de sécurité : on ne l'utilise plus pour ça.
//       Après confirmation, un trigger DB synchronise public.users.email (cf migration).
//
// Le resend est géré nativement côté client (sbClient.auth.resend({ type: 'email_change' })).
// Auth commune : requireUser (jamais un autre compte que l'authentifié).
// ========================================

import crypto from 'node:crypto';
import { requireUser, getServiceClient, readJson, httpError } from '../tradovate/_lib/auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  // Le retour de Discord arrive en GET, sans jeton : l identité vient du « state » à usage unique.
  if (req.method === 'GET' && String(req.query?.action || '') === 'discord-retour') return discordRetour(req, res);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }
  try {
    const { user_id, email: currentEmail } = await requireUser(req);
    const action = String(req.query?.action || '').trim();
    // await OBLIGATOIRE : sans lui, le rejet du sous-handler échappe à ce try/catch
    // et un httpError(409/400) ressort en 500 générique.
    if (action === 'check-and-release') return await handleCheckAndRelease(req, res, user_id, currentEmail);
    if (action === 'discord-debut') return await discordDebut(req, res, user_id);
    return res.status(400).json({ error: 'action inconnue' });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[USER-PROFILE] error:', err);
    return res.status(status).json({ error: err.message || 'erreur' });
  }
}

// --- Valide + vérifie l'unicité + libère un détenteur mort. NE TOUCHE PAS le compte courant. ---
async function handleCheckAndRelease(req, res, user_id, currentEmail) {
  const body = await readJson(req);
  const rawEmail = body?.new_email;
  if (!rawEmail || typeof rawEmail !== 'string' || !rawEmail.trim()) {
    throw httpError(400, 'Adresse email requise.');
  }
  const normalizedEmail = rawEmail.trim().toLowerCase();
  if (!EMAIL_RE.test(normalizedEmail)) {
    throw httpError(400, 'Adresse email invalide.');
  }
  if (currentEmail && normalizedEmail === String(currentEmail).trim().toLowerCase()) {
    throw httpError(400, 'Cette adresse est déjà ton email actuel.');
  }

  const sb = getServiceClient();

  // --- Détection du détenteur dans les DEUX stores (case-insensitive) ---
  // public.users : ilike (ex. ANTRADE@… vs antrade@…)
  const { data: pubClash, error: clashErr } = await sb
    .from('users').select('uuid, status').ilike('email', normalizedEmail.replace(/[\\%_]/g, '\\$&')).neq('uuid', user_id).limit(1).maybeSingle();
  if (clashErr) throw httpError(500, 'Erreur de vérification (unicité).');

  // auth.users : via fonction SECURITY DEFINER (auth non exposé à PostgREST).
  let authClashId = null;
  const { data: rpcId, error: rpcErr } = await sb.rpc('find_auth_user_id_by_email', { p_email: normalizedEmail });
  if (rpcErr) { console.error('[USER-PROFILE] rpc find_auth_user_id_by_email:', rpcErr); throw httpError(500, 'Erreur de vérification (auth).'); }
  if (rpcId && rpcId !== user_id) authClashId = rpcId;

  const holderUuid = (pubClash && pubClash.uuid) || authClashId || null;
  if (!holderUuid) {
    // Email totalement libre → le client peut lancer updateUser().
    return res.status(200).json({ ok: true, cleared: false });
  }

  const hasPublicRow = !!pubClash;
  const hasAuthRow = authClashId === holderUuid;
  const activeStatuses = ['active', 'approved'];

  // Compte ACTIF → refus. Un compte auth-only (pas de row public) n'est jamais actif → libérable.
  if (hasPublicRow && activeStatuses.includes(pubClash.status)) {
    throw httpError(409, 'Cette adresse est déjà utilisée par un autre compte actif.');
  }

  // LIBÉRATION (non-actif OU auth-only) → placeholder unique dans chaque store présent.
  // NB : ici on utilise le service role pour muter un compte MORT (pas le compte courant),
  // email_confirm:true pour appliquer immédiatement. C'est intentionnel et sans risque.
  const placeholder = `revoked-${holderUuid}@deleted.trader360.local`;

  if (hasPublicRow) {
    const { error: freePublicErr } = await sb.from('users').update({ email: placeholder }).eq('uuid', holderUuid);
    if (freePublicErr) {
      console.error('[USER-PROFILE] libération public.users échouée:', freePublicErr);
      throw httpError(500, 'Impossible de libérer l\'ancien email (public.users). Contacte le support.');
    }
  }

  if (hasAuthRow) {
    const { error: freeAuthErr } = await sb.auth.admin.updateUserById(holderUuid, { email: placeholder, email_confirm: true });
    if (freeAuthErr) {
      if (hasPublicRow) await sb.from('users').update({ email: normalizedEmail }).eq('uuid', holderUuid); // rollback public
      console.error('[USER-PROFILE] libération auth.users échouée:', freeAuthErr);
      throw httpError(500, 'Impossible de libérer l\'ancien email (auth.users). Contacte le support.');
    }
  }

  const holderStatus = hasPublicRow ? pubClash.status : 'auth-only';
  if (!hasPublicRow) {
    console.log(`[USER-PROFILE] libéré email auth-only ${normalizedEmail} de ${holderUuid} (aucun profil public) pour réattribution à ${user_id}`);
  } else {
    console.log(`[USER-PROFILE] libéré email ${normalizedEmail} de compte non-actif ${holderUuid} (public${hasAuthRow ? ' + auth' : ' seul'}) pour réattribution à ${user_id}`);
  }

  return res.status(200).json({ ok: true, cleared: true, holder_status: holderStatus });
}

// ========================================
// « Relier mon Discord » (lot 5, 03/12/2026)
//   POST ?action=discord-debut  (Bearer)  → { url } : la page d autorisation Discord (scope identify seul)
//   GET  /api/discord/retour?code&state   → rattache l historique importé (jamais la photo : c est celle de la présentation), puis revient dans l app
// Le secret ne quitte jamais le serveur ; le « state » est aléatoire, lié au compte, valable 10 min et
// effacé dès son premier usage. On ne demande à Discord que l identité : ni e-mail, ni serveurs, ni messages.
// Variables : DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET (Preview ET Production).
// Adresse de retour à déclarer dans le portail Discord : https://<domaine>/api/discord/retour
// ========================================

function origine(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

async function discordDebut(req, res, user_id) {
  const id = process.env.DISCORD_CLIENT_ID;
  if (!id || !process.env.DISCORD_CLIENT_SECRET) throw httpError(503, 'La liaison Discord n’est pas encore configurée (DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET).');
  const body = await readJson(req).catch(() => ({}));
  const retour = typeof body?.retour === 'string' && body.retour.startsWith('/') && !body.retour.startsWith('//') ? body.retour.slice(0, 200) : '/';
  const etat = crypto.randomBytes(24).toString('base64url');
  const sb = getServiceClient();
  await sb.from('discord_liaisons').delete().lt('expire', new Date().toISOString());
  const { error } = await sb.from('discord_liaisons').insert({ etat, user_id, retour });
  if (error) throw httpError(500, 'Impossible de préparer la liaison.');
  const url = new URL('https://discord.com/oauth2/authorize');
  url.search = new URLSearchParams({ client_id: id, response_type: 'code', scope: 'identify', state: etat, prompt: 'none',
    redirect_uri: `${origine(req)}/api/discord/retour` }).toString();
  return res.status(200).json({ url: url.toString() });
}

async function discordRetour(req, res) {
  const revenir = (chemin, params) => {
    const u = new URL(chemin || '/', origine(req));
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, String(v)));
    res.setHeader('Cache-Control', 'no-store');
    res.writeHead(302, { Location: u.pathname + u.search }); return res.end();
  };
  const { code, state, error: refus } = req.query || {};
  if (!state) return revenir('/', { discord: 'erreur', motif: 'state' });
  const sb = getServiceClient();
  // usage unique : on lit ET on efface
  const { data: lien } = await sb.from('discord_liaisons').delete().eq('etat', String(state)).select('user_id, retour, expire').maybeSingle();
  if (!lien) return revenir('/', { discord: 'erreur', motif: 'expire' });
  if (refus || !code) return revenir(lien.retour, { discord: 'annule' });
  if (new Date(lien.expire) < new Date()) return revenir(lien.retour, { discord: 'erreur', motif: 'expire' });
  try {
    const jeton = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: process.env.DISCORD_CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code',
        code: String(code), redirect_uri: `${origine(req)}/api/discord/retour` }),
    });
    if (!jeton.ok) throw new Error('jeton ' + jeton.status);
    const { access_token } = await jeton.json();
    const moi = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${access_token}` } });
    if (!moi.ok) throw new Error('identite ' + moi.status);
    const d = await moi.json();
    const avatar = d.avatar ? `https://cdn.discordapp.com/avatars/${d.id}/${d.avatar}.${String(d.avatar).startsWith('a_') ? 'gif' : 'png'}?size=256` : null;
    const { data: r, error } = await sb.rpc('relier_discord', { p_user: lien.user_id, p_discord: String(d.id), p_pseudo: d.global_name || d.username || '', p_avatar: avatar });
    if (error) return revenir(lien.retour, { discord: 'erreur', motif: /déjà relié/.test(error.message) ? 'pris' : 'base' });
    // on rend le jeton Discord inutilisable : on n en a plus besoin
    fetch('https://discord.com/api/oauth2/token/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: access_token, client_id: process.env.DISCORD_CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET }) }).catch(() => null);
    return revenir(lien.retour, { discord: 'ok', messages: r?.messages ?? 0 });
  } catch (e) {
    console.error('[DISCORD] liaison :', e?.message);
    return revenir(lien.retour, { discord: 'erreur', motif: 'discord' });
  }
}
