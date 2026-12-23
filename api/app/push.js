// ========================================
// APPLICATION TRADER 360 : ABONNEMENTS AUX NOTIFICATIONS (03/12/2026, demande de Manu)
// ========================================
// L'app installée depuis le journal s'abonne ici. L'abonnement est rangé là où la salle live range déjà les siens
// (bucket privé live-files/push/ du même projet Supabase), avec : app:'journal', uid, nom (comme dans la salle), prefs.
// C'est la salle qui envoie (« Le live commence », @mentions) : elle lit ce dossier et respecte les prefs.
//   GET                          → { key } clé publique VAPID (lue sur la salle, rien de secret)
//   POST { action:'subscribe', sub, prefs? }
//   POST { action:'prefs', endpoint, prefs }
//   POST { action:'unsubscribe', endpoint }
//   POST { action:'test', type }  → notification d'essai sur MES appareils seulement (envoyée par la salle)
// Toujours avec le jeton de session du membre (Authorization: Bearer …). Seule écriture : son propre fichier d'abonnement.
import crypto from 'crypto';
import { getServiceClient, requireUser, readJson } from '../tradovate/_lib/auth.js';
import { abonnementTermine } from '../_lib/fin-abonnement.js';

const BUCKET = 'live-files', DIR = 'push';
const TYPES = ['live_matin', 'live_am', 'mention', 'brief', 'planning', 'replay', 'coaching', 'communaute', 'journal'];
const SALLE = () => String(process.env.T360_SALLE_URL || 'https://t360-live-test.vercel.app').replace(/\/+$/, '');
const fichier = (endpoint) => DIR + '/' + crypto.createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 40) + '.json';
let CLE = { v: null, t: 0 };

function subValide(s) {
  if (!s || typeof s !== 'object' || !s.keys) return false;
  try { if (new URL(s.endpoint).protocol !== 'https:') return false; } catch { return false; }
  return typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string' && s.keys.p256dh.length < 200 && s.keys.auth.length < 100 && String(s.endpoint).length < 1000;
}
function prefsPropres(p, base) {
  const out = { live_matin: true, live_am: true, mention: true, brief: true, planning: true, replay: true, coaching: true, communaute: true, journal: true, ...(base || {}) };
  if (p && typeof p === 'object') for (const t of TYPES) if (typeof p[t] === 'boolean') out[t] = p[t];
  return out;
}
// Même nom que dans la salle (api/_journal.js) : coach = prénom ; membre = prénom + initiale du nom.
function nomSalle(name, role) {
  const mots = String(name || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  const maj = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  let nom = mots.length ? maj(mots[0]) : (role === 'coach' ? 'Coach' : 'Membre');
  if (role !== 'coach' && mots.length > 1) nom += ' ' + mots[mots.length - 1].charAt(0).toUpperCase() + '.';
  return nom.slice(0, 40);
}
async function lire(sb, path) {
  const { data } = await sb.storage.from(BUCKET).download(path);
  if (!data) return null;
  try { return JSON.parse(Buffer.from(await data.arrayBuffer()).toString('utf8')); } catch { return null; }
}
const ecrire = (sb, path, obj) => sb.storage.from(BUCKET).upload(path, Buffer.from(JSON.stringify(obj)), { contentType: 'application/json', upsert: true });

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    if (!CLE.v || Date.now() - CLE.t > 3600e3) {
      try { const r = await fetch(SALLE() + '/api/push', { signal: AbortSignal.timeout(4000) }); const d = await r.json(); if (d && typeof d.key === 'string') CLE = { v: d.key, t: Date.now() }; } catch {}
    }
    return res.status(200).json({ key: CLE.v || null });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'GET ou POST' });
  let user;
  try { user = await requireUser(req); } catch (e) { return res.status(e.status || 401).json({ error: 'Connexion requise' }); }
  let body; try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : await readJson(req); } catch { return res.status(400).json({ error: 'Requête invalide' }); }
  const sb = getServiceClient();
  const uid = user.user_id;
  try {
    if (body.action === 'test') {
      const type = TYPES.includes(body.type) ? body.type : 'live_am';
      const r = await fetch(SALLE() + '/api/push', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: req.headers.authorization },
        body: JSON.stringify({ action: 'test', type }), signal: AbortSignal.timeout(9000),
      });
      const d = await r.json().catch(() => ({}));
      return res.status(r.ok ? 200 : 502).json(r.ok ? d : { error: d.error || 'La salle n’a pas pu envoyer l’essai' });
    }
    if (body.action === 'subscribe') {
      if (!subValide(body.sub)) return res.status(400).json({ error: 'Abonnement invalide' });
      if (await abonnementTermine(sb, uid)) return res.status(403).json({ error: 'Ton abonnement Trader 360 est terminé.' });
      const { data: profil } = await sb.from('users').select('name, role').eq('uuid', uid).single();
      const role = profil && profil.role === 'coach' ? 'coach' : 'membre';
      const path = fichier(body.sub.endpoint);
      const ancien = await lire(sb, path);
      const garde = ancien && ancien.uid === uid ? ancien : null;
      const { error } = await ecrire(sb, path, {
        endpoint: body.sub.endpoint, keys: { p256dh: body.sub.keys.p256dh, auth: body.sub.keys.auth },
        app: 'journal', uid, nom: nomSalle(profil && profil.name, role),
        prefs: prefsPropres(body.prefs, garde && garde.prefs),
        at: (garde && garde.at) || new Date().toISOString(), vu: new Date().toISOString(),
      });
      if (error) return res.status(500).json({ error: 'Enregistrement impossible' });
      return res.status(200).json({ ok: true, prefs: prefsPropres(body.prefs, garde && garde.prefs) });
    }
    if (body.action === 'prefs' || body.action === 'unsubscribe') {
      if (typeof body.endpoint !== 'string') return res.status(400).json({ error: 'Appareil inconnu' });
      const path = fichier(body.endpoint);
      const ancien = await lire(sb, path);
      if (!ancien || ancien.uid !== uid) return res.status(404).json({ error: 'Appareil inconnu' });
      if (body.action === 'unsubscribe') { await sb.storage.from(BUCKET).remove([path]); return res.status(200).json({ ok: true }); }
      const prefs = prefsPropres(body.prefs, ancien.prefs);
      const { error } = await ecrire(sb, path, { ...ancien, prefs });
      return error ? res.status(500).json({ error: 'Enregistrement impossible' }) : res.status(200).json({ ok: true, prefs });
    }
    return res.status(400).json({ error: 'Action inconnue' });
  } catch (e) {
    console.error('[app/push]', e && e.message);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
}
