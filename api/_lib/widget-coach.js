// Données du widget iPhone « Trader 360 Coach » (GO de Manu, 24/12/2026, 18h30). LECTURE SEULE.
// Le widget n a pas de session : il envoie un code long dans l en-tête X-Widget-Coach. Ici on ne garde que l empreinte
// du code. Pour couper l accès : remplacer l empreinte, puis mettre le nouveau code dans le widget.
// ⛔ Rien que les titres du fil Admin, les lignes d alerte, le prochain live et deux compteurs. Aucun nom d élève ajouté.
import crypto from 'crypto';

const EMPREINTE = '474f1537ebbaed90f097fdc5974100d343f1dc4c55bced67cde40f24eb216a15';
// Code d essai pour la vérification de la mise en ligne, périmé tout seul.
const ESSAI = { empreinte: '36f41c1a6fcee65e8d8d52458f08d5abc3d98a1e6992ed86214eef6cb07465f8', jusqua: Date.parse('2026-12-24T18:45:00Z') };
const ELEVE_DEMO = '885acd22-932f-4ae9-b915-58cb2f700ecc';
const CANAUX = ['ceo', 'rapport', 'brief', 'replays'];
const JOUR = 86400000;
const egal = (a, b) => crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));

export function codeValide(code, maintenant = Date.now()) {
  if (typeof code !== 'string' || code.length < 20 || code.length > 200) return false;
  const h = crypto.createHash('sha256').update(code).digest('hex');
  return egal(h, EMPREINTE) || (maintenant < ESSAI.jusqua && egal(h, ESSAI.empreinte));
}

export function ligneFil(m) {
  const lignes = String(m.texte || '').split('\n');
  return { id: m.id, canal: m.canal, le: Date.parse(m.ts) || 0, titre: lignes[0].replace(/^[# ]+/, '').slice(0, 160),
    alertes: lignes.filter((l) => /⚠|❌|🔴/.test(l)).slice(0, 10).map((l) => l.trim().slice(0, 180)) };
}

export async function lireWidget(sb, maintenant = Date.now()) {
  const iso = (ms) => new Date(ms).toISOString();
  const auj = new Date(maintenant).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  // Une lecture en échec lève une erreur : jamais un faux zéro sur l écran d accueil.
  const lire = async (q) => { const { data, error } = await q; if (error) throw error; return data || []; };
  const [fil, lives, questions, seances] = await Promise.all([
    lire(sb.from('app_admin_fil').select('id, canal, ts, texte').in('canal', CANAUX).gt('ts', iso(maintenant - JOUR)).order('ts', { ascending: false }).limit(14)),
    lire(sb.from('planning_creneaux').select('debut, fin, type, titre, animateur').in('type', ['live', 'coaching', 'webinaire']).gt('fin', iso(maintenant)).order('debut').limit(4)),
    lire(sb.from('communaute_messages').select('id, auteur_role').eq('salon_id', 'questions').is('parent_id', null).eq('supprime', false).gt('created_at', iso(maintenant - 30 * JOUR)).limit(500)),
    lire(sb.from('journal_entries').select('user_id').eq('entry_date', auj).limit(1000)),
  ]);
  const posees = questions.filter((q) => q.auteur_role !== 'coach').map((q) => q.id);
  const qui = [...new Set(seances.map((s) => s.user_id))].filter((id) => id && id !== ELEVE_DEMO);
  const [reponses, eleves] = await Promise.all([
    posees.length ? lire(sb.from('communaute_messages').select('parent_id').in('parent_id', posees).eq('auteur_role', 'coach').eq('supprime', false)) : [],
    qui.length ? lire(sb.from('users').select('uuid').in('uuid', qui).eq('role', 'student')) : [],
  ]);
  const repondues = new Set(reponses.map((r) => r.parent_id));
  return { fil: fil.map(ligneFil),
    lives: lives.map((x) => ({ debut: Date.parse(x.debut), fin: Date.parse(x.fin), type: x.type, titre: String(x.titre || '').slice(0, 60), animateur: String(x.animateur || '').slice(0, 40) })),
    questions: posees.filter((id) => !repondues.has(id)).length, journaux: eleves.length };
}
