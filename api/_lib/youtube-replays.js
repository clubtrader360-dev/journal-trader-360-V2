// ========================================
// VIEUX REPLAYS SUR YOUTUBE (Emmanuel, 02/01/2027)
// La vidéo reste en Privée. Un membre actif clique : on l'ouvre (Non répertoriée), la lecture démarre,
// on la remet en Privée. Une lecture déjà lancée continue (essai du 02/01 à 0h37).
// Outil officiel de YouTube seulement (videos.list, videos.update). Aucun robot, aucun e-mail.
// ========================================

export const CHAINE = 'UC0fgAP5-PeRUvY4polvj2XQ';
export const OUVERTE_S = 45;          // au plus tard, la vidéo repasse en Privée après ce délai
const API = 'https://www.googleapis.com/youtube/v3';
const GARDES = ['embeddable', 'license', 'publicStatsViewable', 'selfDeclaredMadeForKids', 'containsSyntheticMedia'];

let _acces = null;                    // { jeton, fin } gardé en mémoire du serveur

export async function jetonDepuis(c, appel = fetch) {
  const r = await appel('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, refresh_token: c.refresh_token, grant_type: 'refresh_token' })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error(`connexion YouTube refusée (${r.status} ${d.error || ''})`);
  return { jeton: d.access_token, fin: Date.now() + ((d.expires_in || 3600) - 120) * 1000 };
}

async function acces(sb) {
  if (_acces && _acces.fin > Date.now()) return _acces.jeton;
  const { data, error } = await sb.rpc('youtube_connexion_lire');
  if (error) throw new Error('coffre illisible : ' + error.message);
  if (!data) throw new Error('YouTube pas encore relié');
  _acces = await jetonDepuis(JSON.parse(data));
  return _acces.jeton;
}
export function oublierAcces() { _acces = null; }

async function yt(jeton, methode, chemin, corps) {
  const r = await fetch(API + chemin, {
    method: methode, headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
    body: corps ? JSON.stringify(corps) : undefined, signal: AbortSignal.timeout(12000)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`YouTube ${r.status} ${d?.error?.errors?.[0]?.reason || ''}`);
  return d;
}

export async function maChaine(jeton) {
  const d = await yt(jeton, 'GET', '/channels?part=id&mine=true');
  return d.items?.[0]?.id || null;
}

/** Change la visibilité et rien d'autre. `embeddable` est renvoyé à vrai, sinon YouTube bloque la lecture chez nous. */
export async function visibilite(sb, videoId, voulue) {
  const jeton = await acces(sb);
  const d = await yt(jeton, 'GET', `/videos?part=status&id=${encodeURIComponent(videoId)}`);
  const s = d.items?.[0]?.status;
  if (!s) throw new Error('vidéo absente de YouTube');
  if (s.privacyStatus === voulue && (voulue === 'private' || s.embeddable)) return s.privacyStatus;
  const status = { privacyStatus: voulue };
  for (const c of GARDES) if (c in s) status[c] = s[c];
  if (voulue === 'unlisted') status.embeddable = true;
  const r = await yt(jeton, 'PUT', '/videos?part=status', { id: videoId, status });
  if (r.status?.privacyStatus !== voulue) throw new Error('YouTube n’a pas pris le changement');
  return voulue;
}

/** Remet la vidéo en Privée, sauf si un autre membre est en train de l'ouvrir. */
export async function fermer(sb, videoId, changer = visibilite) {
  const enCours = async () => {
    const { data, error } = await sb.from('replay_ouvertures').select('id').eq('youtube_id', videoId)
      .is('ferme_le', null).is('confirme_le', null).gt('fermer_avant', new Date().toISOString()).limit(1);
    if (error) throw new Error(error.message);
    return (data || []).length > 0;
  };
  if (await enCours()) return 'un autre membre ouvre';
  const avant = new Date().toISOString();
  let derniere;
  for (let i = 0; i < 3; i++) {
    try { await changer(sb, videoId, 'private'); derniere = null; break; }
    catch (e) { derniere = e; await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
  }
  if (derniere) throw derniere;       // la ligne reste ouverte : le prochain balai recommence
  // Quelqu'un a cliqué pendant la fermeture : on rouvre pour lui, sa propre fermeture suivra.
  if (await enCours()) { await changer(sb, videoId, 'unlisted'); return 'rouverte pour un autre membre'; }
  await sb.from('replay_ouvertures').update({ ferme_le: new Date().toISOString() }).eq('youtube_id', videoId).is('ferme_le', null).lte('ouvert_le', avant);
  return 'fermée';
}

/** Filet : tout ce qui aurait dû être refermé et ne l'est pas. */
export async function balai(sb, changer = visibilite) {
  const { data, error } = await sb.from('replay_ouvertures').select('youtube_id').is('ferme_le', null).lt('fermer_avant', new Date().toISOString()).limit(50);
  if (error) throw new Error(error.message);
  const res = {};
  for (const id of new Set((data || []).map((x) => x.youtube_id))) {
    try { res[id] = await fermer(sb, id, changer); } catch (e) { res[id] = 'échec ' + e.message; console.error('[REPLAY-YT] fermeture ratée', id, e.message); }
  }
  return res;
}
