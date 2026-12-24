// Données du widget iPhone « Trader 360 Coach » (GO de Manu, 24/12/2026, 18h36). LECTURE SEULE, SANS CODE.
// Un widget Claude n a pas le droit de contenir un code d accès : cette adresse est donc lisible par quiconque la connaît.
// ⛔ Rien d autre que des mots pris dans les listes ci-dessous, des heures et des nombres.
// Jamais un titre, un texte d alerte, un nom d élève ou de coach. Tout ajout ici devient public.
const ELEVE_DEMO = '885acd22-932f-4ae9-b915-58cb2f700ecc';
const CANAUX = { ceo: 'CEO', rapport: 'Rapport', brief: 'Brief', replays: 'Replays' };
const TYPES = ['live', 'coaching', 'webinaire'];
const JOUR = 86400000;
const MARQUE = /⚠|❌|🔴/;
const SOUCI = /impossible|déconnecté|\bmuet|non publié|non envoyé|échec|en panne|absent/i;
const SUJETS = [['Tradovate', /tradovate/i], ['Brief', /\bbrief\b/i], ['Niveaux', /niveaux/i], ['Replays', /replay/i]];
const sujet = (t) => (SUJETS.find(([, r]) => r.test(t)) || [])[0] || null;
const nu = (t) => String(t || '').replace(/[^\p{L}\p{N} ]/gu, '').trim();

// Du plus récent au plus ancien : un sujet déjà vu dans un message plus récent est réglé ou remplacé.
export function trier(fil) {
  const vus = new Set(), alertes = [], rapports = [];
  for (const m of fil) {
    const origine = CANAUX[m.canal]; if (!origine) continue;
    const le = Date.parse(m.ts) || 0, lignes = String(m.texte || '').split('\n').filter((l) => nu(l));
    if (!lignes.length) continue;
    const marquees = lignes.filter((l) => MARQUE.test(l)), titre = lignes[0], ici = [];
    const seul = marquees.length < 2 && (!marquees.length || marquees[0] === titre);
    const souci = (l) => { const s = sujet(l); if (s && vus.has(s)) return; if (s) ici.push(s); alertes.push({ sujet: s || origine, le }); };
    if (seul && (MARQUE.test(titre) || SOUCI.test(titre))) souci(titre);
    else {
      rapports.push({ canal: origine, le });
      if (seul) { const s = sujet(titre); if (s) ici.push(s); } else marquees.forEach(souci);
    }
    ici.forEach((s) => vus.add(s));
  }
  return { alertes: alertes.slice(0, 10), rapports: rapports.slice(0, 6) };
}

export async function lireWidget(sb, maintenant = Date.now()) {
  const iso = (ms) => new Date(ms).toISOString();
  const auj = new Date(maintenant).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  // Une lecture en échec lève une erreur : jamais un faux zéro sur l écran d accueil.
  const lire = async (q) => { const { data, error } = await q; if (error) throw error; return data || []; };
  const [fil, lives, questions, seances] = await Promise.all([
    lire(sb.from('app_admin_fil').select('canal, ts, texte').in('canal', Object.keys(CANAUX)).gt('ts', iso(maintenant - JOUR)).order('ts', { ascending: false }).limit(14)),
    lire(sb.from('planning_creneaux').select('debut, fin, type').in('type', TYPES).gt('fin', iso(maintenant)).order('debut').limit(1)),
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
  return { ...trier(fil),
    lives: lives.map((x) => ({ debut: Date.parse(x.debut), fin: Date.parse(x.fin), type: x.type })),
    questions: posees.filter((id) => !repondues.has(id)).length, journaux: eleves.length };
}
