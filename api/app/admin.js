// ========================================
// APPLICATION TRADER 360 : RUBRIQUE ADMIN (03/12/2026, demande de Manu)
// ========================================
// Icône « travailleur » en haut de l'app, visible des seuls comptes coach (Manu, Nadir, club).
// Elle montre ce que les administrateurs ont dans Discord, lu directement dans les salons par le bot :
//   CEO      #ceo-reporting                1520029930543513690  (tout)
//   Rapport  salon du rapport quotidien     1504542533915508829  (tout)
//   Brief    salon du Cron Monitor          1521393659873071114  (seulement les soucis : pas les ✅ ni les rapports envoyés)
//   Replays  salon sync-replays             1508734112930988042  (replays ajoutés)
// Lecture seule. Clé du bot : variable DISCORD_BOT_TOKEN du projet Vercel (jamais dans le code).
//   GET (Bearer jeton du journal) → { sections:[{ cle, titre, messages:[{ id, ts, texte }] }] }
import { getServiceClient, requireUser } from '../tradovate/_lib/auth.js';

const SALONS = [
  { cle: 'ceo', titre: 'CEO', id: '1520029930543513690' },
  { cle: 'rapport', titre: 'Rapport', id: '1504542533915508829' },
  { cle: 'brief', titre: 'Brief', id: '1521393659873071114', filtre: (t) => !/^\s*(✅|📨)/.test(t) && !/Rapport hebdo envoyé|Archive des briefs à jour/.test(t) },
  { cle: 'replays', titre: 'Replays', id: '1508734112930988042' },
];
let CACHE = { t: 0, v: null };

function texteDe(m) {
  let t = String(m.content || '');
  for (const e of m.embeds || []) {
    const bouts = [e.title, e.description, ...(e.fields || []).map((f) => f.name + ' : ' + f.value)].filter(Boolean);
    if (bouts.length) t += (t ? '\n' : '') + bouts.join('\n');
  }
  return t.replace(/<@!?\d+>\s*/g, '').replace(/<@&\d+>\s*/g, '').replace(/<#\d+>/g, '#salon').trim();
}

async function lireSalon(s, token) {
  const r = await fetch('https://discord.com/api/v10/channels/' + s.id + '/messages?limit=25', { headers: { Authorization: 'Bot ' + token }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) return { cle: s.cle, titre: s.titre, erreur: 'Discord ' + r.status, messages: [] };
  const liste = await r.json();
  const messages = (Array.isArray(liste) ? liste : []).map((m) => ({ id: m.id, ts: Date.parse(m.timestamp) || 0, texte: texteDe(m) }))
    .filter((m) => m.texte && (!s.filtre || s.filtre(m.texte))).slice(0, 15);
  return { cle: s.cle, titre: s.titre, messages };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET' });
  let user;
  try { user = await requireUser(req); } catch (e) { return res.status(e.status || 401).json({ error: 'Connexion requise' }); }
  try {
    const { data } = await getServiceClient().from('users').select('role').eq('uuid', user.user_id).single();
    if (!data || !['coach', 'admin'].includes(data.role)) return res.status(403).json({ error: 'Réservé aux coachs' });
  } catch { return res.status(403).json({ error: 'Réservé aux coachs' }); }
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) return res.status(200).json({ sections: [], manque: 'DISCORD_BOT_TOKEN' });
  if (!CACHE.v || Date.now() - CACHE.t > 30e3) {
    const sections = await Promise.all(SALONS.map((s) => lireSalon(s, token).catch(() => ({ cle: s.cle, titre: s.titre, erreur: 'injoignable', messages: [] }))));
    CACHE = { t: Date.now(), v: sections };
  }
  return res.status(200).json({ sections: CACHE.v });
}
