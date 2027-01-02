// Lecture des données de la note des membres. LECTURE SEULE : aucune ligne écrite en base ni au tableur.
// Le calcul est dans note-membre.js. Une lecture en échec s arrête (jamais une note partielle), sauf le tableur,
// dont l absence est dite (tableur_lu: false) : l écran du back-office la montre, tableur et podiums gardent la dernière note valable.
import { noteMembre, nombre, POIDS, PLAFONDS, DEPART } from './note-membre.js';
import { modulesFormation } from './formation-xp.js';
import { tableurParEmail } from './tableur-par-email.js';
import { normHeaderTitle } from './parcours-colonnes.js';

const ELEVE_DEMO = '885acd22-932f-4ae9-b915-58cb2f700ecc';
const JOUR = 86400000;
const mots = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// PostgREST rend 1 000 lignes au plus : on lit par pages, triées par une clé unique.
async function toutLire(sb, table, champs, tri, filtre) {
  const out = [];
  for (let de = 0; ; de += 1000) {
    let q = sb.from(table).select(champs);
    if (filtre) q = filtre(q);
    for (const c of tri) q = q.order(c);
    const { data, error } = await q.range(de, de + 999);
    if (error) throw new Error(`${table} : ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

/** Premier relevé d entraide qui ne lit que des messages de 2027. Ceux d avant portent sur 2026, ils ne comptent pas. */
export const ENTRAIDE_DEPUIS = '2027-01-09';
/** Le relevé d entraide du samedi (tâche « Entraide des membres ») : { le, notes: [{ nom, note }] }. */
export function lireEntraide(ligne) {
  const notes = [];
  for (const l of String(ligne.texte || '').split('\n')) {
    let m = l.match(/^\s*\d+\.\s*(.+?)\s+(\d+)\s*\/\s*10\b/);
    if (m) { notes.push({ nom: m[1], note: Number(m[2]) }); continue; }
    m = l.match(/^\s*Puis \d+ membres? à (\d+)\s*\/\s*10[^.]*\.\s*(.+)$/);
    if (m) m[2].split(',').map((s) => s.trim()).filter(Boolean).forEach((nom) => notes.push({ nom, note: Number(m[1]) }));
  }
  return { le: new Date(ligne.ts).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), notes };
}

/** « Prénom N. » retrouvé dans « NOM prénom » : tous les prénoms, plus un autre mot commençant par l initiale. */
export function correspond(court, complet) {
  const a = mots(court), b = mots(complet);
  if (!a.length) return false;
  const initiale = a.length > 1 && a[a.length - 1].length === 1 ? a.pop() : null;
  if (!a.every((x) => b.includes(x))) return false;
  return !initiale || b.some((x) => !a.includes(x) && x[0] === initiale);
}

/** En pause : la note est gardée, mais ni rang ni podium jusqu au retour (Manu, 27/12/2026, 19h24). */
export function classer(membres) {
  // À note égale, la note de travail départage (sinon l ordre de la base décidait du premier).
  const notes = membres.filter((x) => x.note > 0).sort((a, b) => b.note - a.note || (b.travail || 0) - (a.travail || 0) || String(a.nom).localeCompare(String(b.nom)));
  return { classement: notes.filter((x) => !x.pause).map((x, i) => ({ rang: i + 1, ...x })), en_pause: notes.filter((x) => x.pause), sans_note: membres.length - notes.length };
}

export async function nouvellesNotes(sb, maintenant = Date.now()) {
  const aujourdhui = new Date(maintenant).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const [users, prefs, trades, comptes, entrees, checklists, lives, payouts, couts, quiz, fil] = await Promise.all([
    toutLire(sb, 'users', 'uuid, name, email, status', ['id'], (q) => q.eq('role', 'student')),
    toutLire(sb, 'user_preferences', 'user_id', ['user_id'], (q) => q.eq('vacation_mode', true)),
    toutLire(sb, 'trades', 'id, user_id, account_id, trade_date, pnl, setup, stop_loss, is_methode, is_hors_methode', ['id']),
    toutLire(sb, 'accounts', 'id, user_id, type', ['id']),
    toutLire(sb, 'journal_entries', 'id, user_id, entry_date, content, emotion_before, emotion_after, positive_points, errors_committed, image_url', ['id']),
    toutLire(sb, 'checklist_validations', 'user_id, validation_date', ['user_id', 'validation_date']),
    toutLire(sb, 'salle_live_presences', 'user_id, jour', ['user_id', 'jour']),
    toutLire(sb, 'payouts', 'id, user_id, date', ['id']),
    toutLire(sb, 'account_costs', 'id, user_id, date', ['id']),
    toutLire(sb, 'formation_quiz_resultats', 'id, user_id, module_cle', ['id'], (q) => q.eq('reussi', true)),
    toutLire(sb, 'app_admin_fil', 'id, ts, texte', ['id'], (q) => q.eq('canal', 'rapport').like('texte', 'Entraide de la semaine%')),
  ]);
  const alertes = [];
  const eleves = users.filter((u) => u.uuid && u.uuid !== ELEVE_DEMO && u.status !== 'revoked');

  let fiches = null, colA = null, colT = null;
  try {
    const t = await tableurParEmail();
    colA = t.colonnes.find((c) => normHeaderTitle(c) === 'ambassadeur');
    colT = t.colonnes.find((c) => normHeaderTitle(c) === 'temoignage');
    if (!colA || !colT) throw new Error('colonne Ambassadeur ou Témoignage introuvable');
    fiches = t.parEmail;
  } catch (e) {
    console.warn('[NOTE] tableur illisible :', e.message);
    alertes.push('Le tableur n\'a pas pu être lu. Ambassadeur et témoignage comptent 0 dans cet affichage.');
  }

  const mods = modulesFormation();
  const cert = mods.find((m) => m.certification);
  const cles = new Set(mods.filter((m) => !m.certification && !m.introduction && !m.bonus && m.lecons.some((l) => l.quiz)).map((m) => String(m.cle)));

  const ranger = (liste) => { const m = new Map(); for (const x of liste) { if (!m.has(x.user_id)) m.set(x.user_id, []); m.get(x.user_id).push(x); } return (id) => m.get(id) || []; };
  const [gT, gA, gE, gC, gL, gP, gK, gQ] = [trades, comptes, entrees, checklists, lives, payouts, couts, quiz].map(ranger);
  const enPause = new Set(prefs.map((p) => p.user_id));

  const base = eleves.map((u) => {
    const q = new Set(gQ(u.uuid).map((x) => String(x.module_cle)));
    const f = fiches && fiches.get(String(u.email || '').trim().toLowerCase());
    if (fiches && !f && gT(u.uuid).some((t) => maintenant - Date.parse(t.trade_date) < 40 * JOUR)) alertes.push(`${u.name || 'Un membre'} trade mais son adresse n'est pas dans le tableur. Ambassadeur et témoignage à 0.`);
    return { id: u.uuid, email: String(u.email || '').replace(/\s+/g, '').toLowerCase(), complet: u.name, pause: enPause.has(u.uuid), trades: gT(u.uuid), comptes: gA(u.uuid), entrees: gE(u.uuid), checklists: gC(u.uuid),
      lives: gL(u.uuid).map((x) => x.jour), payouts: gP(u.uuid).map((x) => x.date), couts: gK(u.uuid).map((x) => x.date),
      modules: [...q].filter((c) => cles.has(c)).length, certifie: !!cert && q.has(String(cert.cle)),
      parrainages: f ? nombre(f.cellules[colA]) : 0, temoignage: f ? nombre(f.cellules[colT]) : 0 };
  });

  // L entraide : le dernier relevé. Un nom court partagé par deux membres revient à celui qui trade, sinon à personne.
  const releve = fil.map(lireEntraide).filter((r) => r.le >= ENTRAIDE_DEPUIS && r.le <= aujourdhui).sort((a, b) => a.le.localeCompare(b.le)).pop() || null;
  if (!releve) alertes.push(aujourdhui < ENTRAIDE_DEPUIS ? 'L\'entraide compte à partir du relevé du samedi 09/01.' : 'Aucun relevé d\'entraide trouvé.');
  for (const n of (releve && releve.notes) || []) {
    let qui = base.filter((m) => correspond(n.nom, m.complet));
    if (qui.length > 1) qui = qui.filter((m) => m.trades.some((t) => Date.parse(releve.le) - Date.parse(t.trade_date) < 28 * JOUR));
    if (qui.length === 1) qui[0].entraide = n.note; else alertes.push(`Entraide de ${n.nom} (${n.note}/10) non comptée, membre non identifié.`);
  }

  const ids = base.map((m) => m.id), noms = new Map();
  const { data: affiches } = await sb.rpc('noms_affiches', { ids });
  (affiches || []).forEach((r) => noms.set(r.id, r.nom));
  const toutes = base.map((m) => {
    const r = noteMembre(m, aujourdhui, cles.size);
    // Pause d avant le relevé : ses 28 jours ne touchent plus la période notée.
    if (m.entraide && releve && Date.parse(releve.le) - Date.parse(r.au) >= 28 * JOUR) return { m, r: noteMembre({ ...m, entraide: 0 }, aujourdhui, cles.size) };
    return { m, r };
  });
  return { ...classer(toutes.map((x) => ({ user_id: x.m.id, email: x.m.email, complet: x.m.complet || '', nom: noms.get(x.m.id) || x.m.complet || 'Membre', ...x.r }))), tableur_lu: !!fiches,
    poids: POIDS, plafonds: PLAFONDS, entraide_le: releve && releve.le, alertes, le: aujourdhui, depart: DEPART,
    // Les trades sont bien lus mais aucun ne date d après le départ : tout le monde à 0 est alors normal, pas une panne.
    remise_a_zero: trades.length > 0 && !trades.some((t) => String(t.trade_date || '').slice(0, 10) >= DEPART) };
}

/** Le samedi en cours (heure de Paris), null les autres jours : une photo du podium par samedi. */
export function samediParis(maintenant = Date.now()) {
  const jour = new Date(maintenant).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  return new Date(`${jour}T12:00:00Z`).getUTCDay() === 6 ? jour : null;
}

/** Le classement tel que le salon Podiums l affiche et l archive. */
export const pourPodium = (classement) => classement.slice(0, 10).map((x) => ({ rang: x.rang, score: x.note, user_id: x.user_id, nom: x.nom }));

/** La photo du samedi : la première gagne, celle du podium de 8h. */
export async function photographier(sb, classement, maintenant = Date.now()) {
  const semaine = samediParis(maintenant);
  // L aperçu partage la base : il n archive jamais un podium.
  if (!semaine || !classement.length || process.env.VERCEL_ENV === 'preview') return null;
  const { error } = await sb.from('podium_hebdo').upsert({ semaine, classement: pourPodium(classement).slice(0, 5), source: 'espace_membre' }, { onConflict: 'semaine', ignoreDuplicates: true });
  if (error) throw new Error(`podium_hebdo : ${error.message}`);
  return semaine;
}
