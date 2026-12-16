// Rubrique Admin de l'app TRADER 360 : range un message (même format qu'un webhook Discord) dans
// public.app_admin_fil. Utilisé par les sources du journal elles-mêmes (Brief, replays, Réel actu) et par la
// réception /api/app/admin. Ne lève jamais d'erreur : un souci ici ne doit rien casser chez la source.
import { getServiceClient } from '../tradovate/_lib/auth.js';

export const CANAUX_FIL = ['ceo', 'rapport', 'brief', 'replays', 'reel_actu'];

export function texteDe(m) {
  if (!m || typeof m !== 'object') return typeof m === 'string' ? m.trim() : '';
  let t = String(m.content || '');
  for (const e of m.embeds || []) {
    const bouts = [e.title, e.description, ...(e.fields || []).map((f) => f.name + ' : ' + f.value)].filter(Boolean);
    if (bouts.length) t += (t ? '\n' : '') + bouts.join('\n');
  }
  return t.replace(/<@!?\d+>\s*/g, '').replace(/<@&\d+>\s*/g, '').replace(/<#\d+>/g, '#salon').trim().slice(0, 8000);
}

export async function versFil(canal, message) {
  try {
    if (!CANAUX_FIL.includes(canal)) return;
    const texte = texteDe(message);
    if (!texte) return;
    await getServiceClient().from('app_admin_fil').insert({ canal, texte, brut: typeof message === 'object' ? message : { content: message } });
  } catch (e) { console.warn('[FIL ADMIN]', e?.message || e); }
}
