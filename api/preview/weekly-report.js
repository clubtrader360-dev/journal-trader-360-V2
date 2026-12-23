// ========================================
// API ROUTE : PREVIEW du rapport hebdomadaire (#19)
// Route : /api/preview/weekly-report?userId=<uuid>&token=<CRON_SECRET>
// Génère le HTML EXACTEMENT comme le cron mais le RETOURNE (pas d'envoi mail).
// Sécurisé par CRON_SECRET (Bearer ou ?token=) — sinon n'importe qui verrait n'importe quel rapport.
// ========================================

import { createServiceClient, getWeekBounds, buildUserReport } from '../cron/weekly-report.js';

/* ══ LES RAPPORTS DU MEMBRE DANS SON ACCUEIL (23/12/2026, Manu) ══════════════════════════
 * POST, jeton de session obligatoire (préversion comprise). ⛔ L identité vient du jeton, jamais du corps :
 * un membre ne lit que ses rapports. Rien n est stocké : chaque rapport est recalculé avec la même fonction
 * que le courriel du dimanche. Une semaine sans trade n a pas de rapport chiffré, elle n est pas listée. */
const plusJours = (jour, n) => { const d = new Date(jour + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const lundiDe = (jour) => plusJours(jour, -((new Date(jour + 'T12:00:00Z').getUTCDay() + 6) % 7));

/** Une semaine est parue à partir du dimanche 18h, heure de Paris (heure du courriel). */
export function estParue(lundi, maintenant = new Date()) {
  const paris = maintenant.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' });
  return paris >= `${plusJours(lundi, 6)} 18:00:00`;
}

async function semainesDe(supabase, uid) {
  const lundis = new Set();
  for (let de = 0; ; de += 1000) { // PostgREST rend 1000 lignes au plus
    const { data, error } = await supabase.from('trades').select('id, trade_date').eq('user_id', uid).not('trade_date', 'is', null).order('id').range(de, de + 999);
    if (error) throw new Error(error.message);
    for (const t of data || []) lundis.add(lundiDe(String(t.trade_date).slice(0, 10)));
    if (!data || data.length < 1000) break;
  }
  return [...lundis].filter((l) => estParue(l)).sort().reverse();
}

async function mesRapports(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const auth = req.headers.authorization || '';
    const jeton = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!jeton) return res.status(401).json({ ok: false, motif: 'jeton manquant' });
    const supabase = createServiceClient();
    const { data: qui, error: e0 } = await supabase.auth.getUser(jeton);
    if (e0 || !qui?.user?.id) return res.status(401).json({ ok: false, motif: 'jeton invalide' });
    const { data: user, error: e1 } = await supabase.from('users').select('id, uuid, email, name, role, status').eq('uuid', qui.user.id).maybeSingle();
    if (e1) throw new Error(e1.message);
    if (!user) return res.status(404).json({ ok: false, motif: 'profil introuvable' });

    const corps = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const semaines = await semainesDe(supabase, user.uuid);
    const lundi = semaines.includes(corps.lundi) ? corps.lundi : semaines[0];
    if (!lundi) return res.status(200).json({ ok: true, semaines: [], lundi: null, html: null });
    const dimanche = plusJours(lundi, 6);
    // Mode courriel (radar et logo avec les polices embarquées), puis les images jointes passent en ligne.
    const rapport = await buildUserReport(supabase, user, { startDateStr: lundi, endDateStr: dimanche }, { genereLe: dimanche, sombre: corps.sombre === true });
    let html = rapport.html || null;
    for (const p of (html && rapport.attachments) || []) html = html.replaceAll(`cid:${p.content_id}`, `data:${p.content_type};base64,${p.content}`);
    return res.status(200).json({ ok: true, semaines, lundi, html });
  } catch (e) {
    console.error('[MES-RAPPORTS] ❌', e);
    return res.status(500).json({ ok: false, motif: 'rapport illisible' });
  }
}

export default async function handler(req, res) {
  if (req.method === 'POST') return mesRapports(req, res);
  // En preview, les déploiements Vercel sont déjà protégés par "Vercel Authentication"
  // (seul un compte Vercel autorisé y accède) → on relâche le check token UNIQUEMENT en preview.
  // En production, le token reste obligatoire.
  const isPreview = process.env.VERCEL_ENV !== 'production';
  const queryToken = req.query.token;
  const authHeader = req.headers.authorization;
  if (!isPreview) {
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}` && queryToken !== process.env.CRON_SECRET) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: 'Missing userId (uuid)' });

  try {
    const supabase = createServiceClient();
    const { data: user, error } = await supabase
      .from('users')
      .select('id, uuid, email, name, role, status')
      .eq('uuid', userId)
      .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    if (!user) return res.status(404).json({ error: 'User not found for this uuid' });

    const period = getWeekBounds();
    // preview navigateur → radar en data URI (le cid: ne s'affiche que dans un client mail)
    const report = await buildUserReport(supabase, user, period, { preview: true });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (report.skip) {
      return res.status(200).send(`<!DOCTYPE html><html lang="fr"><body style="background:#000B25;color:#f4e4c1;font-family:sans-serif;padding:60px;text-align:center;">
        <h1 style="color:#d4af37;">Aperçu rapport hebdo</h1>
        <p>Élève : <strong>${user.name || user.email}</strong></p>
        <p>Cet élève serait <strong>SKIPPÉ</strong> cette semaine — raison : <em>${report.skip}</em></p>
        <p style="color:#b9a37e;">(${period.startDateStr} → ${period.endDateStr})</p>
      </body></html>`);
    }
    return res.status(200).send(report.html);
  } catch (e) {
    console.error('[WEEKLY-PREVIEW] ❌', e);
    return res.status(500).json({ error: e.message });
  }
}
