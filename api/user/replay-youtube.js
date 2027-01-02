// ========================================
// POST /api/user/replay-youtube  { action, replay_id }
// Header : Authorization: Bearer <jeton de connexion du membre>
//   ouvrir : vérifie le membre actif (can_view_replays, la règle des replays), ouvre la vidéo, rend son numéro
//   fermer : la lecture a démarré, la vidéo repasse en Privée
//   relier : une seule fois, avec un code à usage unique, range la connexion YouTube dans le coffre
// ========================================
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { getServiceClient, httpError } from '../tradovate/_lib/auth.js';
import { visibilite, fermer, balai, jetonDepuis, maChaine, oublierAcces, CHAINE, OUVERTE_S } from '../_lib/youtube-replays.js';

export const config = { maxDuration: 60 };

const MAX_10_MIN = 12;                // par membre
const MAX_JOUR = 70;                  // au total, pour rester sous le quota gratuit de YouTube

function apresReponse(promesse) {
  const ctx = globalThis[Symbol.for('@vercel/request-context')]?.get?.();
  const p = promesse.catch((e) => console.error('[REPLAY-YT] après réponse', e.message));
  if (ctx?.waitUntil) ctx.waitUntil(p);
  return p;
}

async function membreActif(req) {
  const h = String(req.headers?.authorization || '');
  const jeton = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!jeton) throw httpError(401, 'connexion requise');
  const sb = getServiceClient();
  const { data, error } = await sb.auth.getUser(jeton);
  if (error || !data?.user?.id) throw httpError(401, 'connexion expirée');
  // Client au nom du membre : ses droits s'appliquent, comme dans la page.
  const moi = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${jeton}` } } });
  const { data: droit, error: e2 } = await moi.rpc('can_view_replays');
  if (e2 || droit !== true) throw httpError(403, 'accès réservé aux membres actifs');
  return { sb, moi, id: data.user.id };
}

async function ouvrir(req, res, corps) {
  const { sb, moi, id } = await membreActif(req);
  const replayId = Number(corps.replay_id);
  if (!Number.isSafeInteger(replayId)) throw httpError(400, 'replay inconnu');
  const { data: r } = await moi.from('replays').select('id, youtube_id').eq('id', replayId).maybeSingle();
  if (!r) throw httpError(404, 'replay introuvable');
  if (!r.youtube_id) throw httpError(409, 'ce replay n’est pas relié à YouTube');

  const il10 = new Date(Date.now() - 600000).toISOString(), il24 = new Date(Date.now() - 86400000).toISOString();
  const compte = async (q) => { const { count, error } = await q; if (error) throw new Error(error.message); return count || 0; };
  const base = () => sb.from('replay_ouvertures').select('id', { count: 'exact', head: true });
  if (await compte(base().eq('user_id', id).gte('ouvert_le', il10)) >= MAX_10_MIN) throw httpError(429, 'trop d’ouvertures, attends quelques minutes');
  if (await compte(base().gte('ouvert_le', il24)) >= MAX_JOUR) throw httpError(429, 'limite du jour atteinte');

  // La ligne d'abord : si le serveur s'arrête ici, le balai saura quoi refermer.
  const { data: o, error } = await sb.from('replay_ouvertures').insert({
    replay_id: r.id, youtube_id: r.youtube_id, user_id: id, fermer_avant: new Date(Date.now() + OUVERTE_S * 1000).toISOString()
  }).select('id').single();
  if (error) throw new Error(error.message);
  try { await visibilite(sb, r.youtube_id, 'unlisted'); }
  catch (e) {
    await sb.from('replay_ouvertures').update({ fermer_avant: new Date().toISOString(), confirme_le: new Date().toISOString() }).eq('id', o.id);
    apresReponse(fermer(sb, r.youtube_id));
    throw e;
  }
  // Le membre ferme sa page sans prévenir : le serveur referme quand même.
  apresReponse(new Promise((ok) => setTimeout(ok, OUVERTE_S * 1000 + 500)).then(() => balai(sb)));
  return res.status(200).json({ youtube_id: r.youtube_id, ouverture: o.id });
}

async function refermer(req, res, corps) {
  const { sb, id } = await membreActif(req);
  const { data: o } = await sb.from('replay_ouvertures').update({ confirme_le: new Date().toISOString() })
    .eq('id', Number(corps.ouverture) || 0).eq('user_id', id).select('youtube_id, ferme_le').maybeSingle();
  if (!o) throw httpError(404, 'ouverture inconnue');
  return res.status(200).json({ etat: o.ferme_le ? 'fermée' : await fermer(sb, o.youtube_id) });
}

async function relier(req, res, corps) {
  const sb = getServiceClient();
  const empreinte = createHash('sha256').update(String(corps.code || '')).digest('hex');
  const maintenant = new Date().toISOString();
  const { data: l } = await sb.from('youtube_liaison').update({ utilise_le: maintenant })
    .eq('empreinte', empreinte).is('utilise_le', null).gt('expire_le', maintenant).select('empreinte').maybeSingle();
  if (!l) throw httpError(403, 'code refusé');
  const c = corps.connexion || {};
  const garde = { client_id: String(c.client_id || ''), client_secret: String(c.client_secret || ''), refresh_token: String(c.refresh_token || '') };
  if (!garde.client_id || !garde.client_secret || !garde.refresh_token) throw httpError(400, 'connexion incomplète');
  const { jeton } = await jetonDepuis(garde);
  if (await maChaine(jeton) !== CHAINE) throw httpError(400, 'ce n’est pas la chaîne Trader 360');
  const { error } = await sb.rpc('youtube_connexion_ecrire', { p_valeur: JSON.stringify(garde) });
  if (error) throw new Error(error.message);
  oublierAcces();
  return res.status(200).json({ relie: true });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'POST seulement' }); }
  const corps = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
  try {
    if (corps.action === 'ouvrir') return await ouvrir(req, res, corps);
    if (corps.action === 'fermer') return await refermer(req, res, corps);
    if (corps.action === 'relier') return await relier(req, res, corps);
    throw httpError(400, 'action inconnue');
  } catch (e) {
    const code = e.status || e.statusCode || 502;
    if (code >= 500) console.error('[REPLAY-YT]', corps.action, e.message);
    return res.status(code).json({ error: code >= 500 ? 'YouTube ne répond pas pour le moment' : e.message });
  }
}
