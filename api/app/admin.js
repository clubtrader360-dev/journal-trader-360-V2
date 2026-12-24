// ========================================
// APPLICATION TRADER 360 : RUBRIQUE ADMIN (03/12/2026, demande de Manu)
// ========================================
// Icône « travailleur » en haut de l'app, visible des seuls comptes coach (Manu, Nadir, club).
// ⚠️ Manu, 03/12 19h08 : on ne lit PAS Discord (il va être supprimé), on prend les SOURCES des envois.
// Principe : chaque source qui postait sur un webhook Discord poste désormais sur l'adresse de réception
// de ce fichier (même format JSON qu'un webhook Discord : content, embeds). Le message est rangé dans
// public.app_admin_fil, puis renvoyé tel quel vers l'ancien webhook Discord tant qu'il existe (paramètre
// relais). Le jour où Discord disparaît, il suffit de retirer &relais=... de l'adresse.
//   Canaux : ceo · rapport · brief (l'app n'affiche que les soucis) · replays
//   POST ?c=<canal>&k=<clé>[&relais=<webhook Discord>]  → réception d'une source (sans session)
//   POST ?c=<canal> + Authorization: Bearer CRON_SECRET  → réception depuis les crons du journal (GitHub)
//   GET  (Bearer coach)                                 → { sections:[{ cle, titre, messages:[{ id, ts, texte }] }] }
//   POST (Bearer coach) { action:'adresse', canal, discord? } → { url } adresse de réception à coller dans la source
// La clé est dérivée de la clé de service Supabase (HMAC par canal) : rien de nouveau à configurer.
import crypto from 'crypto';
import { getServiceClient, requireUser } from '../tradovate/_lib/auth.js';
import { versFil } from './_fil.js';
import { codeValide, lireWidget } from '../_lib/widget-coach.js';

const CANAUX = [
  { cle: 'ceo', titre: 'CEO' },
  { cle: 'rapport', titre: 'Rapport' },
  { cle: 'brief', titre: 'Brief', filtre: (t) => !/^\s*(✅|📨)/.test(t) && !/Rapport hebdo envoyé|Archive des briefs à jour/.test(t) },
  { cle: 'replays', titre: 'Replays' },
];
const SECRET = () => process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';
const cleCanal = (c) => crypto.createHmac('sha256', SECRET()).update('app-admin:' + c).digest('hex').slice(0, 32);
const egal = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const relaisValide = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /^(canary\.|ptb\.)?discord(app)?\.com$/.test(x.hostname) && x.pathname.startsWith('/api/webhooks/'); } catch { return false; } };

function lireBrut(req) {
  return new Promise((ok, ko) => { const b = []; req.on('data', (c) => b.push(c)); req.on('end', () => ok(Buffer.concat(b))); req.on('error', ko); });
}

async function recevoir(req, res) {
  const c = String(req.query.c || ''), k = String(req.query.k || '');
  // Deux façons d'être reconnu : la clé de l'adresse (sources extérieures) ou le secret des crons du
  // journal (GitHub Actions a déjà CRON_SECRET : rien de nouveau à configurer pour le Brief).
  const auth = String(req.headers.authorization || '');
  const parCron = (process.env.CRON_SECRET && auth === 'Bearer ' + process.env.CRON_SECRET)
    || (process.env.SUPABASE_WEBHOOK_SECRET && egal(String(req.headers['x-webhook-secret'] || ''), process.env.SUPABASE_WEBHOOK_SECRET));
  if (!CANAUX.some((x) => x.cle === c) || (!parCron && (!SECRET() || !egal(k, cleCanal(c))))) return res.status(401).json({ error: 'adresse inconnue' });
  const type = String(req.headers['content-type'] || '');
  let corps, json = null;
  if (/json/i.test(type) && req.body && typeof req.body === 'object') { json = req.body; corps = Buffer.from(JSON.stringify(json)); }
  else {
    corps = typeof req.body === 'string' ? Buffer.from(req.body) : Buffer.isBuffer(req.body) ? req.body : await lireBrut(req);
    try { json = JSON.parse(corps.toString('utf8')); } catch { const m = corps.toString('utf8').match(/name="payload_json"\r?\n\r?\n([\s\S]*?)\r?\n--/); if (m) try { json = JSON.parse(m[1]); } catch {} }
  }
  await versFil(c, json);
  // Relais vers l'ancien webhook Discord, tant qu'il existe : la source reçoit la même réponse qu'avant.
  const relais = String(req.query.relais || '');
  if (relais && relaisValide(relais)) {
    try {
      const r = await fetch(relais, { method: 'POST', headers: { 'Content-Type': type || 'application/json' }, body: corps, signal: AbortSignal.timeout(8000) });
      const t = await r.text(); res.status(r.status); if (r.headers.get('content-type')) res.setHeader('Content-Type', r.headers.get('content-type'));
      return res.send(t);
    } catch { return res.status(204).end(); }
  }
  return res.status(204).end();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'POST' && req.query && req.query.c) return recevoir(req, res);
  // 24/12 (Manu) : le widget iPhone des coachs, lecture seule, reconnu par son code (voir _lib/widget-coach.js).
  if (req.method === 'GET' && req.query && req.query.widget === 'coach') {
    if (!codeValide(req.headers['x-widget-coach'])) return res.status(401).json({ error: 'Code inconnu' });
    try { return res.status(200).json({ t360: await lireWidget(getServiceClient()) }); }
    catch (e) { console.error('[WIDGET COACH]', e?.message || e); return res.status(500).json({ error: 'Lecture impossible' }); }
  }
  let user;
  try { user = await requireUser(req); } catch (e) { return res.status(e.status || 401).json({ error: 'Connexion requise' }); }
  const sb = getServiceClient();
  const { data: moi } = await sb.from('users').select('role').eq('uuid', user.user_id).single();
  if (!moi || !['coach', 'admin'].includes(moi.role)) return res.status(403).json({ error: 'Réservé aux coachs' });

  if (req.method === 'POST') {
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    if (b.action !== 'adresse' || !CANAUX.some((x) => x.cle === b.canal)) return res.status(400).json({ error: 'Requête invalide' });
    if (b.discord && !relaisValide(b.discord)) return res.status(400).json({ error: 'Ce n’est pas une adresse de webhook Discord' });
    const hote = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'www.journaltrader360.fr');
    let url = hote + '/api/app/admin?c=' + b.canal + '&k=' + cleCanal(b.canal);
    if (b.discord) url += '&relais=' + encodeURIComponent(b.discord);
    return res.status(200).json({ url });
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET ou POST' });
  const sections = await Promise.all(CANAUX.map(async (s) => {
    const { data } = await sb.from('app_admin_fil').select('id,ts,texte').eq('canal', s.cle).order('ts', { ascending: false }).limit(40);
    const messages = (data || []).map((m) => ({ id: String(m.id), ts: Date.parse(m.ts) || 0, texte: m.texte })).filter((m) => !s.filtre || s.filtre(m.texte)).slice(0, 15);
    return { cle: s.cle, titre: s.titre, messages };
  }));
  return res.status(200).json({ sections });
}
