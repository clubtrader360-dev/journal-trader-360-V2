/**
 * LE BACK-OFFICE DES MEMBRES, COTE COACH (tache #54).
 *
 * ── ⚠️ UNE SEULE ROUTE, CINQ ACTIONS ────────────────────────────────────────
 *
 *   lister         la liste complete : compte, droits, niveau, avancement, quiz
 *   droits         ouvrir ou fermer la formation et/ou le journal d une personne
 *   niveau         poser le niveau (debutant / intermediaire / confirme) ou le
 *                  retirer (retour au niveau LearnyBox)
 *   creer          creer un compte, lui donner ses droits et son niveau, et lui
 *                  envoyer le mail de premiere connexion (lien pour choisir son
 *                  mot de passe)
 *   renvoyer_mail  renvoyer ce mail a un compte existant
 *   mot_de_passe   poser un mot de passe provisoire (coach), jamais journalise
 *   creer_manquants  un compte pour chaque membre LearnyBox actif qui n en a
 *                  pas encore, sans mail
 *   fiche          tout ce qu on sait d une personne, pour l ecran « Fiche membre »
 *   accueil, ventes, evaluations, progression, transactions : le back-office (voir plus bas)
 *   formation      les titres, vidéos, documents et l ordre des leçons (préversion, publié,
 *                  historique), voir api/_lib/formation-contenu.js
 *   comptabilite   le classeur BUDGET TRADER 360 (Google Sheets, relie a Qonto), lecture seule
 *
 * ── ⛔ POURQUOI TOUT PASSE PAR ICI, AVEC LA CLE DE SERVICE ───────────────────
 *
 * `acces_membre` n a qu une colonne ecrivable par le role `authenticated`
 * (`journal_demande_le`), et c est voulu : voir acces-journal.js. Un `grant`
 * de colonne porte sur le ROLE, l ouvrir pour le coach l ouvrirait pour chaque
 * eleve. Les quatorze comptes sans ligne dans `public.users` ne sont visibles
 * que par `auth.admin.listUsers`, qui demande aussi la cle de service. Et la
 * creation d un compte avec mot de passe a choisir passe par `admin.generateLink`.
 * Tout cela derriere `requireCoach`, comme les autres routes coach.
 *
 * ⚠️ Le mail part par Resend, comme le brief et le rapport hebdo (meme expediteur).
 * ⛔ Le lien de premiere connexion est un lien de RECUPERATION Supabase vers
 * `/reset-password.html`, page qui existe deja et sait le lire. L origine du
 * lien est celle de la requete : sur l apercu, il mene a l apercu ; en prod, a
 * la prod. ⚠️ Cette origine doit etre dans la liste des redirections autorisees
 * du projet Supabase, sinon Supabase renvoie vers l URL du site par defaut.
 */
import EXEMPLES_AMBASSADEUR from '../_lib/ambassadeur-exemples.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { requireCoach, httpError } from '../vimeo/_lib/coach-auth.js';
import { getServiceClient } from '../tradovate/_lib/auth.js';
import { getSheetsClient } from './_lib/sheets-client.js';
import { brevo } from '../_lib/brevo-client.js';
import { crm } from '../_lib/crm.js';
import { fusionnerLeads, sourceDe } from '../_lib/leads-fusion.js';
import { statutsResend, questionnaireTableur } from '../_lib/fiche-complements.js';
import { tableurParEmail } from '../_lib/tableur-par-email.js';
import { nouvellesNotes, photographier, pourPodium, samediParis } from '../_lib/note-membre-lecture.js';
import { retirerMembresDesProspects } from '../_lib/prospects-membres.js';
import crypto from 'node:crypto';
import { PARTENAIRES, REMISES_RELEVEES_LE } from '../_lib/partenaires.js';
import { xpTotal, xpDetail, xpMaximum, vuesComptees, parcoursParUtilisateur, contenuAJour } from '../_lib/formation-xp.js';
import { formationContenu } from '../_lib/formation-contenu.js';
import { retirerNotifications } from '../_lib/fin-abonnement.js';
import { finDelai, refusNiveau, jourLong, TEXTE_LEVEE, EFFETS_LEVEE, VERSION_LEVEE } from '../_lib/delai-retractation.js';
import { mailResultatQuiz, donneesQuiz, contenuDuMail } from '../_lib/mail-quiz.js';
import { MODELES as MODELES_CAMPAGNE, CHAMPS as CHAMPS_CAMPAGNE, manquants as manquantsCampagne, rendreCampagne, EXPEDITEUR_ID, PREFIXE_NOM } from '../_lib/campagnes.js';

const NIVEAUX = ['debutant', 'intermediaire', 'confirme'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EXPEDITEUR = 'Trader 360 <noreply@mail.journaltrader360.fr>';

const texte = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** L origine de la requete, pour le lien du mail : apercu ou prod, jamais en dur. */
function origineDe(req) {
  const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const hote = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return hote ? `${proto}://${hote}` : 'https://app.journaltrader360.fr';
}

/* ══ LISTER ════════════════════════════════════════════════════════════════ */
/**
 * Dernier jour noté par membre (Manu, 22/12 : filtre « À relancer »). Mêmes règles que la série de
 * l Accueil : une note, « pas de trade », ou un trade. 120 jours, lus page par page (l API rend 1 000
 * lignes au plus). ⛔ En cas d erreur : null, jamais une carte partielle qui ferait relancer à tort.
 */
async function derniersJournaux(sb) {
  const depuis = new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
  const demain = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const carte = new Map();
  const lire = async (table, champs, jour, garde) => {
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from(table).select(champs).gte(jour, depuis).lte(jour, demain).order('id').range(de, de + 999);
      if (error) throw new Error(`${table} : ${error.message}`);
      for (const x of data || []) if (garde(x) && x[jour] > (carte.get(x.user_id) || '')) carte.set(x.user_id, x[jour]);
      if (!data || data.length < 1000) return;
    }
  };
  try {
    await Promise.all([
      lire('journal_entries', 'user_id, entry_date, no_trade, content', 'entry_date', (x) => x.no_trade || (x.content && String(x.content).trim())),
      lire('trades', 'user_id, trade_date', 'trade_date', () => true),
    ]);
    return carte;
  } catch (e) { console.warn('[MEMBRES] dernier journal illisible :', e.message); return null; }
}

async function lister(sb) {
  // ⚠️ Tous les comptes, y compris les quatorze sans ligne dans public.users.
  const comptes = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw httpError(500, `liste des comptes illisible : ${error.message}`);
    comptes.push(...(data?.users || []));
    if (!data?.users || data.users.length < 200) break;
  }

  /**
   * ── ⛔ LA PROGRESSION S AGREGE EN BASE, ELLE NE SE LIT PAS LIGNE A LIGNE ──
   *
   * ⚠️ DEFAUT VU PAR NADIR LE 15/10 : « beaucoup d eleves a 0 sur 64 alors
   * qu ils ont progresse ». La route lisait `formation_progression` en entier
   * et comptait ici ; PostgREST rend 1000 lignes au plus, la table en a 4169.
   * Les eleves au-dela de la millieme ligne tombaient a zero, sans erreur, et
   * leur pourcentage LearnyBox a cote rendait l ecart visible.
   * ⛔ C est le meme motif que le tableau de bord coach (281 requetes puis une
   * vue) : ce qui depend du nombre de lignes finit par mentir. La fonction
   * `coach_progression_resume()` compte en base, quel que soit le volume.
   * ⚠️ Elle est reservee a la cle de service : un eleve ne peut pas l appeler.
   */
  const [pub, acces, lb, prog, vus, sig] = await Promise.all([
    sb.from('users').select('uuid, name, email, role, status, created_at'),
    sb.from('acces_membre').select('user_id, formation_actif, journal_actif, communaute_actif, journal_demande_le, journal_retire_le, niveau'),
    sb.from('formation_niveau_learnybox').select('learnybox_id, email, prenom, nom, niveau, progression_pct, actif, inscrit_le, derniere_activite'),
    sb.rpc('coach_progression_resume'),
    sb.from('formation_parcours_vu').select('user_id, vue_le'),
    // ⚠️ Les signalements coach (audit du 16/10) : rembourse, gele, revoque, offert, doublon, note.
    sb.from('membres_signalements').select('email, type, note, montant, depuis, reference_email, created_at').order('created_at', { ascending: false }),
  ]);
  for (const r of [pub, acces, lb, prog, vus, sig]) {
    if (r.error) throw httpError(500, `lecture impossible : ${r.error.message}`);
  }
  // ⚠️ Temoin : si une de ces tables depasse un jour 1000 lignes, on le dit
  // plutot que de rendre une liste tronquee en silence.
  for (const [nom, r] of [['users', pub], ['acces_membre', acces], ['formation_niveau_learnybox', lb], ['formation_parcours_vu', vus]]) {
    if ((r.data || []).length >= 1000) console.warn(`[MEMBRES] ⚠️ ${nom} rend 1000 lignes : plafond PostgREST probablement atteint, liste incomplete`);
  }

  const parUuid = new Map((pub.data || []).map((u) => [u.uuid, u]));
  const parAcces = new Map((acces.data || []).map((a) => [a.user_id, a]));
  const parEmailLB = new Map((lb.data || []).map((l) => [String(l.email || '').toLowerCase(), l]));
  const progression = new Map();
  const quizReussis = new Map();
  for (const p of prog.data || []) {
    progression.set(p.user_id, { vues: Number(p.lecons_vues) || 0, derniere: p.derniere_lecture || null });
    quizReussis.set(p.user_id, new Set(p.quiz_reussis || []));
  }
  const ouvertures = new Map((vus.data || []).map((v) => [v.user_id, v.vue_le]));
  const signalements = new Map();
  for (const x of sig.data || []) { const k = String(x.email || '').toLowerCase(); if (!signalements.has(k)) signalements.set(k, []); signalements.get(k).push(x); }

  const dernierJournal = await derniersJournaux(sb);
  // Les membres encore dans leurs 14 jours. Avant la migration, personne : la liste reste lisible.
  const { data: enDelai, error: eDelai } = await sb.from('acces_membre').select('user_id, retractation_fin, levee_le').gt('retractation_fin', new Date().toISOString());
  if (eDelai && !COLONNE_ABSENTE.includes(eDelai.code)) throw httpError(500, `lecture impossible : ${eDelai.message}`);
  const delais = new Map((enDelai || []).map((x) => [x.user_id, x]));

  const membres = comptes.map((c) => {
    const p = parUuid.get(c.id);
    const a = parAcces.get(c.id);
    const l = parEmailLB.get(String(c.email || '').toLowerCase());
    const pr = progression.get(c.id) || { vues: 0, derniere: null };
    const derniere = [pr.derniere, ouvertures.get(c.id), c.last_sign_in_at].filter(Boolean).sort().pop() || null;
    return {
      user_id: c.id,
      email: c.email,
      nom: (p && p.name) || (c.user_metadata && c.user_metadata.name) || '',
      role: (p && p.role) || 'student',
      statut: (p && p.status) || (p ? 'active' : 'sans_profil'),
      cree_le: c.created_at,
      derniere_connexion: c.last_sign_in_at || null,
      derniere_activite: derniere,
      // null = rien sur 120 jours ; absent = lecture impossible (l écran ne conclut alors rien).
      ...(dernierJournal ? { dernier_journal: dernierJournal.get(c.id) || null } : {}),
      formation: !!(a && a.formation_actif),
      journal: !!(a && a.journal_actif),
      communaute: !a || a.communaute_actif !== false,
      journal_demande_le: (a && a.journal_demande_le) || null,
      journal_retire_le: (a && a.journal_retire_le) || null,
      niveau_coach: (a && a.niveau) || null,
      ...(delais.has(c.id) ? { retractation_fin: delais.get(c.id).retractation_fin, levee_le: delais.get(c.id).levee_le || null } : {}),
      niveau_learnybox: (l && l.niveau) || null,
      learnybox_pct: l && l.progression_pct != null ? l.progression_pct : null,
      learnybox_actif: l ? !!l.actif : null,
      lecons_vues: pr.vues,
      quiz_reussis: Array.from(quizReussis.get(c.id) || []).sort(),
      signalements: signalements.get(String(c.email || '').toLowerCase()) || [],
      sans_compte: false,
    };
  });

  /**
   * ── ⚠️ LES MEMBRES LEARNYBOX SANS COMPTE FONT PARTIE DE LA LISTE ──────────
   *
   * Retour de Nadir du 15/10 : « ils ont accès à LearnyBox et à leur formation,
   * ils doivent apparaître dans ce tableau, sinon nous n avons pas la main
   * dessus et on va devoir ajouter manuellement à chaque fois ». Ils arrivent
   * donc ici, marques `sans_compte`, avec ce que LearnyBox sait d eux ; et le
   * bouton « Créer le compte » de leur ligne part de ces donnees-la.
   * ⛔ Pas de `user_id` : il n existe pas encore. La correspondance se fait
   * par email, insensible a la casse, comme partout ailleurs.
   */
  const emailsAvecCompte = new Set(comptes.map((c) => String(c.email || '').toLowerCase()));
  for (const l of lb.data || []) {
    const email = String(l.email || '').toLowerCase();
    if (!email || emailsAvecCompte.has(email)) continue;
    membres.push({
      user_id: null,
      learnybox_id: l.learnybox_id,
      email: l.email,
      prenom: l.prenom || '',
      nom: [l.prenom, l.nom].filter(Boolean).join(' '),
      nom_famille: l.nom || '',
      role: 'student',
      statut: 'sans_compte',
      cree_le: l.inscrit_le || null,
      derniere_connexion: null,
      derniere_activite: l.derniere_activite || null,
      formation: false, journal: false,
      journal_demande_le: null, journal_retire_le: null,
      niveau_coach: null,
      niveau_learnybox: l.niveau || null,
      learnybox_pct: l.progression_pct != null ? l.progression_pct : null,
      learnybox_actif: !!l.actif,
      lecons_vues: 0, quiz_reussis: [],
      signalements: signalements.get(email) || [],
      sans_compte: true,
    });
  }
  /**
   * ⚠️ Un signalement sans compte ni ligne LearnyBox (un paiement offert puis
   * revoque, par exemple) reste visible du coach : une ligne a part.
   */
  const presents = new Set(membres.map((m) => String(m.email || '').toLowerCase()));
  for (const [email, liste] of signalements) {
    if (presents.has(email)) continue;
    membres.push({
      user_id: null, email, nom: '', role: 'student', statut: 'signale', cree_le: liste[liste.length - 1].created_at,
      derniere_connexion: null, derniere_activite: null, formation: false, journal: false, journal_demande_le: null, journal_retire_le: null,
      niveau_coach: null, niveau_learnybox: null, learnybox_pct: null, learnybox_actif: null, lecons_vues: 0, quiz_reussis: [],
      signalements: liste, sans_compte: true, signale_seulement: true,
    });
  }
  /**
   * ── LE TABLEUR ET L XP (demande de Nadir du 21/10) ──────────────────────
   *
   * ⚠️ `tableur` : la ligne du membre dans le tableur de Manu (couleur de la
   * legende), ou `null` s il n y figure pas. `tableur_lu` dit si le tableur a
   * ete lu : ⛔ un tableur illisible ne doit PAS faire disparaitre tout le
   * monde de l ecran, qui masque les absents du tableur. Le client ne masque
   * que si `tableur_lu` est vrai.
   * ⚠️ `xp` : le meme calcul que l espace de l eleve et que le tableur
   * (api/_lib/formation-xp.js), jamais une copie.
   */
  let tab = null;
  let tabErreur = null;
  try { tab = await tableurParEmail(); } catch (e) { tabErreur = e.message; console.error('[MEMBRES] ⚠️ tableur illisible :', e.message); }
  let parcours = null;
  try { parcours = await parcoursParUtilisateur(sb); } catch (e) { console.error('[MEMBRES] ⚠️ XP non calculable :', e.message); }
  const xpMax = (() => { try { return xpMaximum(); } catch { return null; } })();
  for (const m of membres) {
    const t = tab ? tab.parEmail.get(String(m.email || '').toLowerCase()) : null;
    m.tableur = t ? { row: t.row, couleur: t.couleur, couleur_source: t.couleur_source } : null;
    m.tableur_lu = !!tab;
    m.tableur_erreur = tabErreur;
    m.xp = m.user_id && parcours ? (() => { const p = parcours.get(m.user_id); return p ? xpTotal(p.vues, p.quiz) : 0; })() : null;
    // Module 4 au choix (31/12) : suivre les deux parcours ne gonfle pas le compte.
    if (m.user_id && parcours && parcours.get(m.user_id)) m.lecons_vues = vuesComptees(parcours.get(m.user_id).vues);
    m.xp_max = xpMax;
  }

  // ⚠️ Les coachs sont listes aussi, en queue : ils ont des droits a gerer
  // comme les autres (leur ligne existe), mais ce ne sont pas des eleves.
  membres.sort((x, y) => (x.role === 'student') === (y.role === 'student')
    ? String(x.nom || x.email).localeCompare(String(y.nom || y.email), 'fr')
    : (x.role === 'student' ? -1 : 1));
  return membres;
}

/* ══ DROITS ════════════════════════════════════════════════════════════════ */
async function droits(sb, corps, coach) {
  const cible = String(corps.user_id || '').trim();
  if (!UUID.test(cible)) throw httpError(400, 'user_id absent ou mal forme');
  const champs = { updated_at: new Date().toISOString() };
  if (typeof corps.formation === 'boolean') champs.formation_actif = corps.formation;
  if (typeof corps.communaute === 'boolean') champs.communaute_actif = corps.communaute;
  // 17/12/2026 (Manu) : la communauté suit la formation. Ouvrir la formation ouvre la communauté,
  // sauf si le coach dit explicitement le contraire. Un compte sans formation (Brief seul) n a pas la communauté.
  else if (corps.formation === true) champs.communaute_actif = true;
  if (typeof corps.journal === 'boolean') {
    champs.journal_actif = corps.journal;
    // ⚠️ Fermer le journal pose la date de retrait, et efface une demande en
    // cours ; l ouvrir efface les deux. C est ce que lit l ecran de choix.
    champs.journal_retire_le = corps.journal ? null : new Date().toISOString();
    champs.journal_demande_le = null;
  }
  if (Object.keys(champs).length === 1) throw httpError(400, 'rien a changer');
  // Un coach qui rouvre un membre suspendu pour impayé lève TOUTE la suspension : sinon la
  // formation serait cochée « ouverte » et la connexion resterait refusée.
  if (champs.formation_actif === true || champs.journal_actif === true) await leverSuspension(sb, cible);
  // ⛔ `upsert` et pas `update` : un compte sans ligne (ancien, d avant le
  // declencheur) en recoit une ici plutot que de rester sans droits en silence.
  const { error } = await sb.from('acces_membre')
    .upsert({ user_id: cible, ...champs }, { onConflict: 'user_id' });
  if (error) throw httpError(500, `ecriture refusee : ${error.message}`);
  if (corps.journal === true || corps.communaute === true) await reprendreAbonnement(sb, cible);
  console.log(`[MEMBRES] ✅ droits ${JSON.stringify(champs)} pour ${cible} par ${coach.email}`);
  return { user_id: cible, ...champs };
}

/* ══ NIVEAU ════════════════════════════════════════════════════════════════ */
async function niveau(sb, corps, coach) {
  const cible = String(corps.user_id || '').trim();
  if (!UUID.test(cible)) throw httpError(400, 'user_id absent ou mal forme');
  const n = corps.niveau == null || corps.niveau === '' ? null : String(corps.niveau);
  if (n !== null && !NIVEAUX.includes(n)) throw httpError(400, 'niveau doit valoir debutant, intermediaire, confirme ou rien');
  // ⛔ Pendant les 14 jours, aucun coach n ouvre la suite sans la levee signee par le membre.
  const refus = refusNiveau(n, await lireDelai(sb, cible));
  if (refus) throw httpError(409, refus);
  const { error } = await sb.from('acces_membre')
    .upsert({ user_id: cible, niveau: n, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw httpError(500, `ecriture refusee : ${error.message}`);
  console.log(`[MEMBRES] ✅ niveau ${n} pour ${cible} par ${coach.email}`);
  return { user_id: cible, niveau: n };
}

/* ══ LES 14 JOURS DE RETRACTATION (Manu, 22/12/2026) ═══════════════════════ */
/** Le délai d un membre. null : aucun, ou migration pas encore appliquée. ⛔ Toute autre erreur LÈVE. */
async function lireDelai(sb, uid) {
  const { data, error } = await sb.from('acces_membre').select('niveau, retractation_fin, retractation_commande, levee_le').eq('user_id', uid).maybeSingle();
  if (error) { if (COLONNE_ABSENTE.includes(error.code)) return null; throw httpError(500, `délai de rétractation illisible : ${error.message}`); }
  return data;
}
/**
 * Posé à l ouverture des accès d une commande payante. Rejouable : la même commande ne remet
 * jamais une levée signée à zéro. Un ancien élève qui a déjà ces niveaux les garde.
 */
async function poserDelai(sb, uid, k) {
  if (k.total != null && Number(k.total) === 0) return null;
  if (!k.created_at) throw httpError(500, 'date de la commande absente : délai de rétractation non posé');
  const a = await lireDelai(sb, uid);
  if (!a || a.retractation_commande === k.reference || ['intermediaire', 'confirme'].includes(a.niveau)) return null;
  const { data: lb } = await sb.from('formation_niveau_learnybox').select('niveau').ilike('email', String(k.email).trim()).limit(1);
  if (['intermediaire', 'confirme'].includes(lb?.[0]?.niveau)) return null;
  const fin = finDelai(k.created_at);
  await ecrire(sb.from('acces_membre').update({ retractation_fin: fin, retractation_commande: k.reference, levee_le: null }).eq('user_id', uid), 'délai de rétractation non posé');
  return fin;
}
function mailLevee({ prenom, nom, email, commande, le }) {
  const quand = new Date(le).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'medium' });
  const logo = logoMail('cid');
  const p = (t) => `<p style="margin:0 0 14px">${t}</p>`;
  return { sujet: 'Ta demande d’accès anticipé est confirmée', attachments: logo.attachments, html: `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"></head><body style="margin:0;padding:0;background:#0a0a0d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f7f6f3">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0d"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#111318;border:1px solid #1e2128;border-radius:22px">
<tr><td style="padding:36px 36px 8px;text-align:center">${logo.html}</td></tr>
<tr><td style="padding:16px 36px 34px;font-size:16px;line-height:1.65;color:#f7f6f3">
${p(prenom ? `Salut ${texte(prenom)},` : 'Salut,')}
${p('Tu as signé ta demande pour commencer le niveau intermédiaire avant la fin de tes 14 jours. Comme tes quiz du niveau Débutant sont réussis, ton niveau intermédiaire s’ouvre tout de suite.')}
<div style="margin:0 0 18px;padding:18px 20px;border:1px solid #3a3222;border-radius:14px;color:#d9d7d0">
${p(`« ${texte(TEXTE_LEVEE.demande)} »`)}${p(`« ${texte(TEXTE_LEVEE.perte)} »`)}
<p style="margin:0;font-size:14px;color:#bdbcb6">Signé par ${texte(nom)}<br>Compte ${texte(email)}<br>${commande ? `Commande ${texte(commande)}<br>` : ''}Le ${texte(quand)} (heure de Paris)</p></div>
${p(texte(EFFETS_LEVEE))}
${p('Garde ce message, il vaut confirmation. Tu n’es pas à l’origine de cette demande ? Écris-nous tout de suite à contact@trader360.fr.')}
<p style="margin:0">Nadir et Manu</p></td></tr></table>
<p style="max-width:560px;margin:18px auto 0;font-size:12px;color:#6f6e68;line-height:1.5">Trader 360 · Le trading comporte un risque de perte en capital.</p>
</td></tr></table></body></html>` };
}
/** L action de l ÉLÈVE, sur son propre compte. ⛔ Rien n est levé tant que la confirmation n est pas partie. */
async function leverRetractation(sb, req, corps) {
  const auth = req.headers?.authorization || '';
  const jeton = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!jeton) throw httpError(401, 'jeton manquant');
  const { data: qui, error } = await sb.auth.getUser(jeton);
  if (error || !qui?.user?.id) throw httpError(401, 'jeton invalide');
  const u = qui.user;
  const nom = String(corps.nom || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (nom.length < 4 || !nom.includes(' ')) throw httpError(400, 'Écris ton prénom et ton nom.');
  if (corps.demande !== true || corps.perte !== true) throw httpError(400, 'Coche les deux cases pour signer.');
  if (corps.version !== VERSION_LEVEE) throw httpError(409, 'Le document a changé. Recharge la page, puis relis-le.');
  const a = await lireDelai(sb, u.id);
  if (!a?.retractation_fin || new Date(a.retractation_fin) <= new Date()) throw httpError(409, 'Tes 14 jours sont passés, tu n’as rien à signer.');
  if (a.levee_le) return { levee_le: a.levee_le, deja: true };
  const le = new Date().toISOString();
  const { data: preuve, error: e1 } = await sb.from('levees_retractation').insert({ user_id: u.id, email: u.email, nom_signe: nom, commande: a.retractation_commande, texte: { ...TEXTE_LEVEE, effets: EFFETS_LEVEE }, version: VERSION_LEVEE, signe_le: le }).select('id').single();
  if (e1) throw httpError(500, `signature non enregistrée : ${e1.message}`);
  const m = mailLevee({ prenom: await prenomDe(sb, u.id, u.email), nom, email: u.email, commande: a.retractation_commande, le });
  const id = await envoyerMail({ to: u.email, sujet: m.sujet, html: m.html, attachments: m.attachments });
  await journaliserMail(sb, { user_id: u.id, email: u.email, type: 'levee_retractation', sujet: m.sujet, fournisseur_id: id, envoye_par: 'automatique' });
  await ecrire(sb.from('levees_retractation').update({ confirme_le: new Date().toISOString(), mail_id: id }).eq('id', preuve.id), 'confirmation non datée');
  await ecrire(sb.from('acces_membre').update({ levee_le: le }).eq('user_id', u.id), 'levée non enregistrée');
  // L équipe : prévenue (le niveau s ouvre tout seul depuis le 23/12), et copie exacte pour preuve. Un échec se dit, sans annuler la signature.
  const bandeau = `<div style="max-width:560px;margin:0 auto;padding:16px 20px;background:#fff;color:#111;font-size:15px;line-height:1.6"><b>${texte(nom)} (${texte(u.email)}) a signé la levée de rétractation.</b><br>Le niveau Intermédiaire s'ouvre tout seul dès que ses 4 quiz du niveau Débutant sont réussis. Rien à faire.<br>Ci-dessous, la copie de sa confirmation.</div>`;
  await envoyerMail({ to: BOITE_EQUIPE, sujet: `Contrat, levée de rétractation signée : ${nom}`, html: m.html.replace(/(<body[^>]*>)/, `$1${bandeau}`), attachments: m.attachments })
    .catch((e) => console.error(`[LEVEE] ⚠️ équipe non prévenue pour ${u.email} : ${e.message}`));
  console.log(`[LEVEE] ✅ rétractation levée pour ${u.id}, commande ${a.retractation_commande}`);
  return { levee_le: le };
}

/* ══ LE MAIL DE PREMIERE CONNEXION ═════════════════════════════════════════ */
/**
 * ⚠️ TEXTE PROPOSE, PAS ARRETE : un mail qui part au nom de Trader 360 est une
 * decision de contenu qui revient a Nadir. Il est ecrit pour etre relu, et
 * change en un seul endroit.
 */
/*
 * ⛔ LE LOGO PART EN PIECE JOINTE `cid:`, PAS EN URL. L ancienne version
 * pointait sur `${origine}/assets/...` : depuis l apercu, cette adresse est
 * derriere la protection Vercel et rend l ecran de connexion, donc une image
 * cassee, sans la moindre erreur. Une piece jointe ne depend ni du domaine, ni
 * du deploiement, ni du blocage des images distantes (meme choix que le
 * rapport du lundi). Le fichier accompagne la fonction par `includeFiles`
 * (vercel.json) ; s il manque, repli sur le PNG public du site vitrine, et un
 * message dans les journaux : un repli silencieux ne se verrait jamais.
 */
const LOGO_CID = 'logo-t360';
const LOGO_PUBLIC = 'https://www.trader360.fr/courriel/t360-logo-or.png';
let _logoB64;
function logoBase64() {
  if (_logoB64 !== undefined) return _logoB64;
  try { _logoB64 = readFileSync(join(process.cwd(), 'assets/marque/t360-logo-or.png')).toString('base64'); }
  catch (e) { console.error('[MEMBRES] ❌ logo absent de la fonction, repli sur l URL publique :', e.message); _logoB64 = null; }
  return _logoB64;
}
/** mode 'cid' pour le courriel, 'datauri' pour un apercu dans un navigateur. */
function logoMail(mode = 'cid') {
  const b64 = logoBase64();
  const img = (src) => `<img src="${src}" alt="Trader 360" width="180" style="width:180px;height:auto;display:inline-block;border:0">`;
  if (!b64) return { html: img(LOGO_PUBLIC), attachments: [] };
  if (mode === 'datauri') return { html: img(`data:image/png;base64,${b64}`), attachments: [] };
  return { html: img(`cid:${LOGO_CID}`), attachments: [{ filename: 't360-logo.png', content: b64, content_id: LOGO_CID, content_type: 'image/png' }] };
}

/**
 * ⚠️ DEUX PUBLICS, DEUX TEXTES (accord de Nadir du 20/10). Un membre qui vient
 * de LearnyBox suit la formation depuis des mois : « ton compte est cree » le
 * deroutait. Il lit que la formation demenage et que sa progression est reprise.
 * Un nouveau membre, sans passe LearnyBox, garde le texte d'accueil.
 */
export function mailPremiereConnexion({ prenom, lien, origine, mode = 'cid', learnybox = false }) {
  const logo = logoMail(mode);
  const corps = learnybox
    ? `  <p style="margin:0 0 14px">La formation déménage dans ton nouvel espace Trader 360, avec le journal de trading au même endroit. Ta progression LearnyBox y est déjà reprise.</p>`
    : `  <p style="margin:0 0 14px">Ton compte Trader 360 est créé. Il te donne accès à la formation et au journal de trading, avec la même adresse email.</p>`;
  const bonjour = prenom ? `Bonjour ${texte(prenom)},` : 'Bonjour,';
  const sujet = 'Ton accès à Trader 360 : choisis ton mot de passe';
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"></head><body style="margin:0;padding:0;background:#0a0a0d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f7f6f3">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0d"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#111318;border:1px solid #1e2128;border-radius:22px">
<tr><td style="padding:36px 36px 8px;text-align:center">
  ${logo.html}
</td></tr>
<tr><td style="padding:16px 36px 0;font-size:12.5px;letter-spacing:.22em;text-transform:uppercase;color:#e8b84b;font-weight:700;text-align:center">Ton espace est ouvert</td></tr>
<tr><td style="padding:14px 36px 0;font-size:17px;line-height:1.65;color:#f7f6f3">
  <p style="margin:0 0 14px">${bonjour}</p>
${corps}
  <p style="margin:0 0 14px">Il te reste une seule chose à faire : choisir ton mot de passe.</p>
</td></tr>
<tr><td align="center" style="padding:14px 36px 10px">
  <a href="${texte(lien)}" style="display:inline-block;background:#e8b84b;color:#120e07;font-weight:700;font-size:16px;text-decoration:none;padding:15px 30px;border-radius:40px">Choisir mon mot de passe</a>
</td></tr>
<tr><td style="padding:6px 36px 0;font-size:14px;line-height:1.6;color:#9c9b94;text-align:center">Ce lien est personnel et ne sert qu'une fois. S'il a expiré, demande « Mot de passe oublié » sur la page de connexion.</td></tr>
<tr><td style="padding:26px 36px 34px;font-size:15px;line-height:1.65;color:#bdbcb6">
  <p style="margin:0 0 8px">Ensuite, connecte-toi sur <a href="${texte(origine)}" style="color:#e8b84b;text-decoration:none">${texte(origine.replace(/^https?:\/\//, ''))}</a> et choisis ton espace : la formation ou le journal.</p>
  <p style="margin:0">À tout de suite,<br>Nadir et Manu</p>
</td></tr>
</table>
<p style="max-width:560px;margin:18px auto 0;font-size:12px;color:#6f6e68;line-height:1.5">Trader 360 · Le trading comporte un risque de perte en capital. ${learnybox ? 'Tu reçois ce message parce que tu es membre de la formation Trader 360.' : "Tu reçois ce message parce qu'un compte a été créé pour toi sur le journal Trader 360."}</p>
</td></tr></table></body></html>`;
  return { sujet, html, attachments: logo.attachments };
}

/* ══ LE MAIL D ANNONCE DE LA BASCULE ═══════════════════════════════════════ */
/**
 * Pour ceux qui ont deja un compte et s y sont deja connectes : rien a faire,
 * memes identifiants. ⚠️ Si leur compte a ete fusionne (outils/fusionner-comptes.mjs),
 * leur identifiant a CHANGE pour l adresse LearnyBox : le mail le dit en tete,
 * sinon ils tapent l ancienne adresse et lisent « Email ou mot de passe incorrect ».
 */
export function mailAnnonce({ prenom, origine, adresse, ancienne = null, mode = 'cid' }) {
  const logo = logoMail(mode);
  const bonjour = prenom ? `Bonjour ${texte(prenom)},` : 'Bonjour,';
  const domaine = texte(origine.replace(/^https?:\/\//, ''));
  const sujet = 'Ton nouvel espace Trader 360 est ouvert';
  const encart = ancienne ? `<tr><td style="padding:4px 36px 0"><div style="border:1px solid #e8b84b;border-radius:14px;padding:14px 18px;font-size:15.5px;line-height:1.6;color:#f7f6f3">
  <b style="color:#e8b84b">Ton identifiant change.</b> Connecte-toi désormais avec <b>${texte(adresse)}</b>, ton adresse LearnyBox, et non plus ${texte(ancienne)}. Ton mot de passe ne change pas, ton journal et tes trades sont intacts.
</div></td></tr>` : '';
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"></head><body style="margin:0;padding:0;background:#0a0a0d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f7f6f3">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0d"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#111318;border:1px solid #1e2128;border-radius:22px">
<tr><td style="padding:36px 36px 8px;text-align:center">
  ${logo.html}
</td></tr>
<tr><td style="padding:16px 36px 0;font-size:12.5px;letter-spacing:.22em;text-transform:uppercase;color:#e8b84b;font-weight:700;text-align:center">Ton nouvel espace</td></tr>
<tr><td style="padding:14px 36px 0;font-size:17px;line-height:1.65;color:#f7f6f3">
  <p style="margin:0 0 14px">${bonjour}</p>
  <p style="margin:0 0 14px">La formation et le journal de trading sont maintenant réunis au même endroit. Tu y retrouves tes vidéos, tes quiz, ta progression, et ton journal avec tous tes trades.</p>
  <p style="margin:0 0 14px">${ancienne ? 'Une seule chose change pour toi, juste en dessous.' : 'Rien à faire de ton côté : tu te connectes avec la même adresse et le même mot de passe.'}</p>
</td></tr>
${encart}
<tr><td align="center" style="padding:18px 36px 10px">
  <a href="${texte(origine)}" style="display:inline-block;background:#e8b84b;color:#120e07;font-weight:700;font-size:16px;text-decoration:none;padding:15px 30px;border-radius:40px">Entrer dans mon espace</a>
</td></tr>
<tr><td style="padding:6px 36px 0;font-size:14px;line-height:1.6;color:#9c9b94;text-align:center">L'adresse : <a href="${texte(origine)}" style="color:#e8b84b;text-decoration:none">${domaine}</a>. Mot de passe oublié ? Demande-le sur la page de connexion.</td></tr>
<tr><td style="padding:26px 36px 34px;font-size:15px;line-height:1.65;color:#bdbcb6">
  <p style="margin:0">À tout de suite,<br>Nadir et Manu</p>
</td></tr>
</table>
<p style="max-width:560px;margin:18px auto 0;font-size:12px;color:#6f6e68;line-height:1.5">Trader 360 · Le trading comporte un risque de perte en capital. Tu reçois ce message parce que tu es membre de la formation Trader 360.</p>
</td></tr></table></body></html>`;
  return { sujet, html, attachments: logo.attachments };
}

/**
 * ⛔ UN MAIL PAR APPEL, ET JAMAIS DEUX FOIS : un second envoi a la meme personne
 * est refuse (409) sauf `forcer: true`. La boucle sur la liste se fait le jour de
 * la bascule, avec l accord de Nadir ; cette action ne part jamais seule.
 */
async function annonce(sb, corps, coach, origine) {
  const cible = String(corps.user_id || '').trim();
  if (!UUID.test(cible)) throw httpError(400, 'user_id absent ou mal forme');
  const { data, error } = await sb.auth.admin.getUserById(cible);
  if (error || !data?.user?.email) throw httpError(404, 'compte introuvable');
  const email = String(data.user.email).toLowerCase();
  if (corps.forcer !== true) {
    const { data: deja, error: dErr } = await sb.from('mails_envoyes').select('id').eq('user_id', cible).eq('type', 'annonce_bascule').is('erreur', null).limit(1);
    if (dErr) throw httpError(500, `journal des mails illisible : ${dErr.message}`);
    if (deja && deja.length) throw httpError(409, 'annonce deja envoyee a ce membre');
  }
  const { data: p } = await sb.from('users').select('name').eq('uuid', cible).maybeSingle();
  const prenom = String((p && p.name) || (data.user.user_metadata && data.user.user_metadata.name) || '').split(' ')[0];
  const { data: fus } = await sb.from('membres_signalements').select('email').eq('type', 'doublon').eq('cree_par', 'fusionner-comptes').ilike('reference_email', email).limit(1);
  const ancienne = fus && fus.length ? fus[0].email : null;
  const { sujet, html, attachments } = mailAnnonce({ prenom, origine, adresse: email, ancienne });
  let id;
  try {
    id = await envoyerMail({ to: email, sujet, html, attachments });
    await journaliserMail(sb, { user_id: cible, email, type: 'annonce_bascule', sujet, fournisseur_id: id, envoye_par: coach.email });
  } catch (e) {
    await journaliserMail(sb, { user_id: cible, email, type: 'annonce_bascule', sujet, envoye_par: coach.email, erreur: e.message });
    throw e;
  }
  console.log(`[MEMBRES] ✅ annonce envoyee a ${email}${ancienne ? ' (identifiant fusionne)' : ''} par ${coach.email}`);
  return { user_id: cible, email, mail_id: id, identifiant_change: !!ancienne };
}

/* ══ LES TUNNELS DE VENTE : le pont vers le site ═══════════════════════════
 * Arbitrage de Nadir du 20/10/2026 : les tunnels et leurs inscrits vivent dans la
 * base du SITE (trader360.fr). Le Journal n'y touche jamais : il appelle la route
 * /api/tunnels du site, cote serveur, avec la cle partagee BACKOFFICE_CLE, apres
 * avoir verifie ici que l'appelant est un coach. ⛔ La cle ne part jamais vers un
 * navigateur, et aucune donnee d'eleve ne passe par ce pont.
 * Variables (noms seulement) : BACKOFFICE_CLE (meme valeur que sur le projet du
 * site), SITE_URL (facultative, https://www.trader360.fr par defaut).
 */
const SOUS_ACTIONS_TUNNELS = ['modeles', 'lister', 'lire', 'enregistrer', 'statut', 'inscrits', 'image', 'listes_brevo', 'creer_liste_brevo', 'supprimer', 'envoyer_replay'];
async function tunnels(corps, coach) {
  const cle = process.env.BACKOFFICE_CLE;
  if (!cle) throw httpError(500, 'BACKOFFICE_CLE absente : le pont vers le site n est pas configure');
  const sous = String(corps.sous_action || '');
  if (!SOUS_ACTIONS_TUNNELS.includes(sous)) throw httpError(400, 'sous_action inconnue');
  const site = (process.env.SITE_URL || 'https://www.trader360.fr').replace(/\/$/, '');
  const { action: _a, sous_action: _s, ...reste } = corps;
  const r = await fetch(`${site}/api/tunnels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-backoffice-cle': cle },
    body: JSON.stringify({ ...reste, action: sous, par: coach.email }),
  });
  const d = await r.json().catch(() => ({}));
  // ⛔ `r.ok` : un refus du site arrive en 4xx sans lever.
  if (!r.ok || !d.ok) throw httpError(r.status >= 400 && r.status < 500 ? r.status : 502, d.motif || `site ${r.status}`);
  return d.resultat;
}

/* ══ LES OFFRES ET LA PAGE DE COMMANDE : même pont vers le site (21/10/2026) ══
 * Offres, codes de réduction, envois du lien de commande et commandes vivent dans
 * la base du SITE. Même clé BACKOFFICE_CLE, même garde (requireCoach plus haut).
 * Aucune donnée d'élève du journal ne passe par ce pont.
 */
const SOUS_ACTIONS_OFFRES = ['reference', 'lister', 'enregistrer', 'statut', 'supprimer', 'code_enregistrer', 'code_supprimer', 'envoyer_lien', 'envois', 'commandes', 'virement_recu', 'annuler', 'ouvrir_acces', 'reprise_activer'];
async function appelSite(sous, corps, coach, route = '/api/offres') {
  const cle = process.env.BACKOFFICE_CLE;
  if (!cle) throw httpError(500, 'BACKOFFICE_CLE absente : le pont vers le site n est pas configure');
  const site = (process.env.SITE_URL || 'https://www.trader360.fr').replace(/\/$/, '');
  const r = await fetch(`${site}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-backoffice-cle': cle },
    body: JSON.stringify({ ...corps, action: sous, par: coach.email }),
  });
  const d = await r.json().catch(() => ({}));
  // ⛔ `r.ok` ET `d.ok` : un refus du site arrive en 4xx sans lever.
  if (!r.ok || !d.ok) throw httpError(r.status >= 400 && r.status < 500 ? r.status : 502, d.motif || `site ${r.status}`);
  return d.resultat;
}
async function offresSite(sb, corps, coach, origine) {
  const sous = String(corps.sous_action || '');
  if (!SOUS_ACTIONS_OFFRES.includes(sous)) throw httpError(400, 'sous_action inconnue');
  const { action: _a, sous_action: _s, ...reste } = corps;
  /**
   * ⚠️ VIREMENT REÇU = COMMANDE PAYÉE + ACCÈS OUVERTS (demande de Nadir du 21/10,
   * carte P0-3). Le site marque la commande payée, puis le journal ouvre les accès.
   * `ouvrir_acces` rejoue la seconde moitié seule, si elle a échoué.
   * ⛔ Le résultat est TOUJOURS rapporté au site (date ou motif) : un échec ne doit
   * jamais ressembler à un succès dans Ventes · Offres.
   */
  if (sous === 'virement_recu' || sous === 'ouvrir_acces') {
    const k = sous === 'virement_recu' ? await appelSite('virement_recu', reste, coach) : await appelSite('commande', { id: reste.id }, coach);
    return ouvrirEtRapporter(sb, k, coach, origine);
  }
  return appelSite(sous, reste, coach);
}

/**
 * Ouvre les accès d'une commande payée et rapporte le résultat au site.
 * Partagé par « Virement reçu », « Réessayer » (back-office) et le paiement Stripe (webhook).
 */
async function ouvrirEtRapporter(sb, k, coach, origine) {
  if (!k || !['payee', 'en_cours'].includes(k.statut)) throw httpError(409, 'commande non payée : accès non ouverts');
  let acces;
  try {
    acces = await ouvrirAccesAcheteur(sb, k, coach, origine);
    if (!acces.sans_objet) await appelSite('acces_resultat', { id: k.id, ok: true }, coach);
  } catch (e) {
    await appelSite('acces_resultat', { id: k.id, ok: false, erreur: e.message }, coach).catch(() => null);
    return { commande: k, acces: { ok: false, erreur: e.message } };
  }
  return { commande: k, acces: { ok: true, ...acces } };
}

/**
 * LE PAIEMENT STRIPE CONFIRMÉ (22/10/2026). Appelé par le webhook du SITE, serveur à
 * serveur, avec la clé partagée BACKOFFICE_CLE (la même que le pont, dans l'autre sens).
 * ⛔ Le site n'envoie qu'un identifiant : la commande est RELUE chez lui, et son statut
 * (payée ou en cours) revérifié ici. Aucune donnée d'élève du journal ne part vers le site.
 * ⛔ Déjà ouverts : on ne recommence pas (pas de second mail d'accès).
 */
const COACH_STRIPE = { email: 'paiement Stripe' };
async function commandePayee(sb, corps, origine) {
  const id = Number(corps.id);
  if (!Number.isInteger(id)) throw httpError(400, 'id attendu');
  const k = await appelSite('commande', { id }, COACH_STRIPE);
  if (k?.acces_ouverts_le) return { commande: k, acces: { ok: true, deja: true } };
  return ouvrirEtRapporter(sb, k, COACH_STRIPE, origine);
}
function cleBackofficeOk(req) {
  const fourni = Buffer.from(String(req.headers['x-backoffice-cle'] || ''));
  const attendu = Buffer.from(String(process.env.BACKOFFICE_CLE || ''));
  return attendu.length > 0 && fourni.length === attendu.length && crypto.timingSafeEqual(fourni, attendu);
}

/** Le compte d'une adresse, ou null. ⛔ Une liste illisible LÈVE : « introuvable » serait faux. */
async function compteParEmail(sb, email) {
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw httpError(500, `liste des comptes illisible : ${error.message}`);
    const u = (data?.users || []).find((x) => String(x.email || '').toLowerCase() === email);
    if (u) return u;
    if (!data?.users || data.users.length < 200) return null;
  }
  return null;
}

/**
 * ── L'IMPAYÉ : TOUS LES ACCÈS COUPÉS, PUIS RENDUS (Manu, 22/12/2026) ────────
 * Appelé par le SITE, serveur à serveur, avec BACKOFFICE_CLE : lui seul connaît Stripe et le
 * délai de 8 jours. Trois verrous, parce qu'aucun ne couvre tout à lui seul :
 *   - les droits (formation, journal, communauté) : refus immédiat par les règles de la base ;
 *   - `users.status = revoked` : replays, salle live, brief et rapport ;
 *   - le compte bloqué dans Auth : plus aucune connexion, y compris à Bourse 360.
 * L'état d'avant est gardé dans `acces_membre.suspension` et rendu tel quel. Rien n'est effacé.
 * ⛔ RETENU, jamais coupé tout seul : un coach, et un compte plus ancien que la commande. Cette
 * personne a pu payer une formation à vie avant ; c'est à Manu et Nadir de décider.
 * Rejouable : l'état d'avant n'est écrit qu'une fois, une coupure interrompue reprend sans le perdre.
 */
const COLONNE_ABSENTE = ['42703', 'PGRST204'];
async function lireSuspension(sb, uid) {
  const { data, error } = await sb.from('acces_membre').select('formation_actif, journal_actif, communaute_actif, journal_retire_le, suspension').eq('user_id', uid).maybeSingle();
  if (error) throw Object.assign(httpError(500, `droits illisibles : ${error.message}`), { code: error.code });
  return data;
}
async function bloquerConnexion(sb, uid, duree) {
  const { error } = await sb.auth.admin.updateUserById(uid, { ban_duration: duree });
  if (error) throw httpError(500, `connexion non modifiée : ${error.message}`);
}
async function ecrire(requete, quoi) {
  const { error } = await requete;
  if (error) throw httpError(500, `${quoi} : ${error.message}`);
}
async function leverSuspension(sb, uid) {
  let a;
  // Avant la migration, personne n'est suspendu : les droits se règlent comme avant.
  try { a = await lireSuspension(sb, uid); } catch (e) { if (COLONNE_ABSENTE.includes(e.code)) return false; throw e; }
  const av = a?.suspension;
  if (!av) return false;
  await bloquerConnexion(sb, uid, 'none');
  await ecrire(sb.from('users').update({ status: av.statut || 'active' }).eq('uuid', uid), 'statut non rendu');
  // `suspension: null` part EN DERNIER, avec les droits : interrompu avant, tout se rejoue.
  await ecrire(sb.from('acces_membre').update({ formation_actif: !!av.formation, journal_actif: !!av.journal, communaute_actif: !!av.communaute, journal_retire_le: av.journal_retire_le || null, suspension: null, updated_at: new Date().toISOString() }).eq('user_id', uid), 'droits non rendus');
  console.log(`[IMPAYES] ✅ accès rendus à ${uid}`);
  return true;
}
async function accesImpaye(sb, corps) {
  const id = Number(corps.id);
  if (!Number.isInteger(id)) throw httpError(400, 'id attendu');
  if (!['couper', 'retablir'].includes(corps.etat)) throw httpError(400, 'etat : couper ou retablir');
  // ⛔ La commande est RELUE chez le site, comme pour un paiement.
  const k = await appelSite('commande', { id }, COACH_STRIPE);
  const u = await compteParEmail(sb, String(k?.email || '').trim().toLowerCase());
  if (corps.etat === 'retablir') return { rendu: u ? await leverSuspension(sb, u.id) : false };
  if (!k?.acces_coupes_le) throw httpError(409, 'commande non marquée en coupure');
  if (!u) return { retenu: 'aucun compte trouvé avec cette adresse' };
  const { data: p, error } = await sb.from('users').select('role, status').eq('uuid', u.id).maybeSingle();
  if (error) throw httpError(500, `profil illisible : ${error.message}`);
  if (p && p.role !== 'student') return { retenu: 'ce compte est celui d\'un coach' };
  if (Date.parse(k.created_at) - Date.parse(u.created_at) > 86400000) return { retenu: 'ce compte existait avant la commande : cette personne a peut-être déjà payé une formation' };
  const a = await lireSuspension(sb, u.id);
  if (!a) return { retenu: 'aucun droit enregistré pour ce compte' };
  const maintenant = new Date().toISOString();
  const suspension = a.suspension || { commande: k.reference, le: maintenant, statut: p?.status || 'active', formation: a.formation_actif, journal: a.journal_actif, communaute: a.communaute_actif, journal_retire_le: a.journal_retire_le };
  await ecrire(sb.from('acces_membre').update({ suspension, formation_actif: false, journal_actif: false, communaute_actif: false, journal_retire_le: maintenant, journal_demande_le: null, updated_at: maintenant }).eq('user_id', u.id), 'droits non coupés');
  await ecrire(sb.from('users').update({ status: 'revoked' }).eq('uuid', u.id), 'statut non coupé');
  await bloquerConnexion(sb, u.id, '876000h');
  console.log(`[IMPAYES] ⛔ tous les accès coupés pour ${u.id} (commande ${k.reference})`);
  return { coupe: true };
}

/**
 * ── L'ABONNEMENT EST TERMINÉ : TOUT SE FERME, SAUF LA FORMATION (Manu, 23/12/2026) ──
 * Appelé par la tâche du matin du SITE, qui a vérifié chez Stripe. Mêmes gardes que l impayé : jamais un
 * coach, jamais un compte plus ancien que la commande. Rien n est effacé. Rouvrir le journal ou racheter
 * efface la date de fin, et tout revient.
 */
async function abonnementFin(sb, corps) {
  const id = Number(corps.id);
  if (!Number.isInteger(id)) throw httpError(400, 'id attendu');
  const k = await appelSite('commande', { id }, COACH_STRIPE);
  if (!k?.acces_fermes_le || !k.renouvellement_arrete_le) throw httpError(409, 'commande non marquée terminée');
  const u = await compteParEmail(sb, String(k.email || '').trim().toLowerCase());
  if (!u) return { retenu: 'aucun compte trouvé avec cette adresse' };
  const { data: p, error } = await sb.from('users').select('role').eq('uuid', u.id).maybeSingle();
  if (error) throw httpError(500, `profil illisible : ${error.message}`);
  if (p && p.role !== 'student') return { retenu: 'ce compte est celui d\'un coach' };
  if (Date.parse(k.created_at) - Date.parse(u.created_at) > 86400000) return { retenu: 'ce compte existait avant la commande : cette personne a peut-être déjà payé une formation' };
  const maintenant = new Date().toISOString();
  await ecrire(sb.from('acces_membre').update({ journal_actif: false, communaute_actif: false, journal_retire_le: maintenant, journal_demande_le: null, fin_abonnement_le: maintenant, updated_at: maintenant }).eq('user_id', u.id), 'droits non fermés');
  const appareils = await retirerNotifications(sb, u.id);
  console.log(`[FIN-ABONNEMENT] ✅ accès fermés sauf la formation pour ${u.id} (commande ${k.reference}, ${appareils} appareil(s) retiré(s))`);
  return { ferme: true };
}
/** Le membre revient : la date de fin s efface. Migration absente : rien à effacer. */
async function reprendreAbonnement(sb, uid) {
  const { error } = await sb.from('acces_membre').update({ fin_abonnement_le: null }).eq('user_id', uid);
  if (error && !COLONNE_ABSENTE.includes(error.code)) throw httpError(500, `fin d abonnement non effacée : ${error.message}`);
}

/**
 * OUVRIR LES ACCÈS D'UN ACHETEUR (virement reçu aujourd'hui, paiement Stripe confirmé demain).
 *   - offre de type « formation » seulement : un présentiel ne crée pas de compte ;
 *   - nouveau : `creer()`, la même fonction que « Ajouter un membre » (formation ET
 *     journal ouverts, arbitrage du 16/10 ; progression LearnyBox reprise si elle existe ;
 *     mail de première connexion journalisé) ;
 *   - compte existant (ancien élève qui rachète) : formation et journal rouverts, et le
 *     même mail d'accès, avec son lien pour choisir un mot de passe ;
 *   - dans les deux cas, ajouté à la liste Brevo MEMBRES T360 (7). Le ménage du soir
 *     le sortira de PROSPECTS.
 * ⛔ Une erreur LÈVE : l'appelant la rapporte au site, rien ne passe en silence.
 */
async function ouvrirAccesAcheteur(sb, k, coach, origine) {
  if (!k.offre || k.offre.type !== 'formation') return { sans_objet: true, motif: 'offre sans compte (présentiel ou autre)' };
  const email = String(k.email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) throw httpError(400, 'adresse de la commande invalide');
  let compte = null;
  let cree = false;
  try {
    compte = await creer(sb, { email, prenom: k.prenom, nom: k.nom, formation: true, journal: true, envoyer_mail: true }, coach, origine);
    cree = true;
  } catch (e) {
    if (e?.statusCode !== 409 && e?.status !== 409) throw e;
    // Le compte existe : on le retrouve, on rouvre ses droits, on renvoie le mail d'accès.
    const uid = (await compteParEmail(sb, email))?.id;
    if (!uid) throw httpError(500, 'compte annoncé existant mais introuvable');
    await leverSuspension(sb, uid); await reprendreAbonnement(sb, uid);
    const { error: accErr } = await sb.from('acces_membre').upsert({ user_id: uid, formation_actif: true, journal_actif: true, communaute_actif: true, journal_retire_le: null, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (accErr) throw httpError(500, `droits non écrits : ${accErr.message}`);
    const lien = await lienDeConnexion(sb, email, origine);
    const { sujet, html, attachments } = mailPremiereConnexion({ prenom: k.prenom, lien, origine });
    try {
      const id = await envoyerMail({ to: email, sujet, html, attachments });
      await journaliserMail(sb, { user_id: uid, email, type: 'premiere_connexion', sujet, fournisseur_id: id, envoye_par: coach.email });
      await copierMailAcces({ to: email, sujet, html, attachments, lien, id });
    } catch (er) {
      await journaliserMail(sb, { user_id: uid, email, type: 'premiere_connexion', sujet, envoye_par: coach.email, erreur: er.message });
      throw er;
    }
    compte = { user_id: uid, email, mail_envoye: true };
  }
  await poserDelai(sb, compte.user_id, k);
  // La liste Brevo des membres. ⚠️ Non bloquant pour l'élève, mais rapporté.
  let brevoMembres = true;
  const rb = await brevo('/contacts', { method: 'POST', body: { email, listIds: [7], updateEnabled: true, attributes: { PRENOM: k.prenom || '' } } }).catch((e) => ({ status: 0, body: String(e) }));
  if (!(rb.status >= 200 && rb.status < 300)) { brevoMembres = false; console.error(`[OFFRES] ⚠️ ${email} non ajouté à MEMBRES T360 : ${rb.status} ${JSON.stringify(rb.body).slice(0, 200)}`); }
  console.log(`[OFFRES] ✅ accès ouverts pour ${email} (commande ${k.reference}, ${cree ? 'compte créé' : 'compte existant rouvert'}) par ${coach.email}`);
  return { cree, user_id: compte.user_id, email, mail_envoye: !!compte.mail_envoye, brevo_membres: brevoMembres };
}

/* ══ EMAILS MARKETING (campagnes Brevo) ══════════════════════════════════════
 * Modèles et gabarit : api/_lib/campagnes.js. Une campagne vit dans Brevo, pas dans
 * notre base : brouillon créé au premier test, mis à jour à chaque test, envoyé ensuite.
 * ⛔ GARDE-FOUS DE L'ENVOI À UNE LISTE (action irréversible) :
 *   - le mot ENVOYER tapé par le coach, revérifié ici, pas seulement dans le navigateur ;
 *   - aucun champ obligatoire vide, aucun repère [À VALIDER] (manquants()) ;
 *   - un test envoyé AVANT pour cette campagne (id existant) ;
 *   - le nombre de contacts de la liste relu chez Brevo et renvoyé, pour l'écran de confirmation.
 */
const SOUS_ACTIONS_CAMPAGNES = ['modeles', 'apercu', 'listes', 'test', 'envoyer', 'historique', 'reglage', 'activer', 'menage_prospects'];
/**
 * ⛔ L'INTERRUPTEUR « ENVOI AUX LISTES » (demande de Nadir, 21/10). Coupé par défaut :
 * tant qu'il l'est, seul le test part. Il vit dans system_settings et la route le relit
 * à CHAQUE envoi : le masquer à l'écran ne suffirait pas, un onglet ouvert avant la
 * coupure garderait son bouton. Aucune ligne en base = coupé.
 */
const CLE_ENVOI = 'campagnes_envoi_listes';
async function envoiActif(sb) {
  const { data, error } = await sb.from('system_settings').select('value').eq('key', CLE_ENVOI).maybeSingle();
  if (error) throw httpError(502, `réglage illisible : ${error.message}`);
  return data?.value?.actif === true;
}
const personnaliserObjet = (s) => String(s || '').replace(/\{\{\s*prenom\s*\}\}/gi, '{{ contact.PRENOM | default : "toi" }}');
async function brevoOk(chemin, init, quoi) {
  const r = await brevo(chemin, init);
  // ⛔ Le client ne lève pas sur un non-2xx : on tranche ici, avec le détail de Brevo.
  if (r.status < 200 || r.status >= 300) {
    const b = r.body || {};
    const detail = [b.message || b.code || b.raw, b.withoutListEmails?.length ? `adresse hors de toute liste Brevo : ${b.withoutListEmails.join(', ')}` : '', b.unexistingEmails?.length ? `adresse inconnue de Brevo : ${b.unexistingEmails.join(', ')}` : '', b.blackListedEmails?.length ? `adresse désinscrite : ${b.blackListedEmails.join(', ')}` : ''].filter(Boolean).join(' ; ');
    throw httpError(r.status >= 400 && r.status < 500 ? 400 : 502, `Brevo, ${quoi} : ${detail || 'HTTP ' + r.status}`);
  }
  return r.body;
}
function contenuCampagne(corps) {
  const c = corps.contenu && typeof corps.contenu === 'object' ? corps.contenu : {};
  const out = {};
  for (const ch of CHAMPS_CAMPAGNE) out[ch.cle] = ch.genre === 'liste' ? (Array.isArray(c[ch.cle]) ? c[ch.cle] : String(c[ch.cle] || '').split('\n')).map((x) => String(x).trim()).filter(Boolean).slice(0, 30) : String(c[ch.cle] ?? '').slice(0, 2000);
  return out;
}
async function campagnes(sb, corps, coach) {
  const sous = String(corps.sous_action || '');
  if (!SOUS_ACTIONS_CAMPAGNES.includes(sous)) throw httpError(400, 'sous_action inconnue');
  if (sous === 'modeles') return { champs: CHAMPS_CAMPAGNE, modeles: MODELES_CAMPAGNE };
  if (sous === 'reglage') return { envoi_actif: await envoiActif(sb) };
  // Un membre n est plus un prospect (Manu, 21/10) : compte, ou retire si `appliquer`.
  if (sous === 'menage_prospects') return retirerMembresDesProspects({ appliquer: corps.appliquer === true });
  if (sous === 'activer') {
    const actif = corps.actif === true;
    const { error } = await sb.from('system_settings').upsert({ key: CLE_ENVOI, value: { actif, par: coach.email, le: new Date().toISOString() }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) throw httpError(502, `réglage non enregistré : ${error.message}`);
    // ⛔ On relit ce qui est en base, on ne renvoie pas ce qu'on croit avoir écrit.
    const relu = await envoiActif(sb);
    if (relu !== actif) throw httpError(502, 'le réglage relu ne correspond pas à celui demandé');
    console.log(`[CAMPAGNES] envoi aux listes ${actif ? 'ACTIVÉ' : 'coupé'} par ${coach.email}`);
    return { envoi_actif: relu };
  }
  if (sous === 'apercu') {
    const c = contenuCampagne(corps);
    return { html: rendreCampagne(c, { apercu: true }), manquants: manquantsCampagne(c) };
  }
  if (sous === 'listes') {
    const toutes = [];
    for (let offset = 0; offset < 500; offset += 50) {
      const b = await brevoOk(`/contacts/lists?limit=50&offset=${offset}&sort=desc`, {}, 'lecture des listes');
      toutes.push(...(b.lists || []));
      if (!b.lists || b.lists.length < 50) break;
    }
    return toutes.map((l) => ({ id: l.id, nom: l.name, contacts: l.uniqueSubscribers ?? l.totalSubscribers ?? null }));
  }
  if (sous === 'historique') {
    const b = await brevoOk('/emailCampaigns?type=classic&limit=50&offset=0&sort=desc&statistics=globalStats', {}, 'lecture des campagnes');
    return (b.campaigns || []).filter((x) => String(x.name || '').startsWith(PREFIXE_NOM)).map((x) => {
      const g = x.statistics?.globalStats || {};
      return { id: x.id, nom: x.name, objet: x.subject, statut: x.status, envoyee_le: x.sentDate || null, creee_le: x.createdAt, destinataires: g.sent ?? null, delivres: g.delivered ?? null, ouvertures: g.uniqueViews ?? null, clics: g.uniqueClicks ?? null, desinscriptions: g.unsubscriptions ?? null };
    });
  }
  const c = contenuCampagne(corps);
  const liste = corps.liste == null || corps.liste === '' ? null : Number(corps.liste);
  if (liste !== null && (!Number.isInteger(liste) || liste <= 0)) throw httpError(400, 'liste Brevo : un numéro attendu');
  const charge = {
    name: `${PREFIXE_NOM}${String(c.objet || 'sans objet').slice(0, 90)} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
    subject: personnaliserObjet(c.objet),
    previewText: personnaliserObjet(c.pre_entete).slice(0, 180) || undefined,
    sender: { id: EXPEDITEUR_ID },
    htmlContent: rendreCampagne(c),
    ...(liste ? { recipients: { listIds: [liste] } } : {}),
  };
  if (!c.objet || !c.titre) throw httpError(400, 'objet et titre requis, même pour un test');
  let id = corps.id ? Number(corps.id) : null;
  if (id) await brevoOk(`/emailCampaigns/${id}`, { method: 'PUT', body: { ...charge, name: undefined } }, 'mise à jour du brouillon');
  else id = (await brevoOk('/emailCampaigns', { method: 'POST', body: charge }, 'création du brouillon')).id;
  if (!id) throw httpError(502, 'Brevo n a pas rendu d identifiant de campagne');

  if (sous === 'test') {
    const dest = String(corps.email_test || coach.email || '').trim().toLowerCase();
    await brevoOk(`/emailCampaigns/${id}/sendTest`, { method: 'POST', body: { emailTo: [dest] } }, 'envoi du test');
    console.log(`[CAMPAGNES] test de la campagne ${id} envoyé à ${dest} par ${coach.email}`);
    return { id, envoye_a: dest, manquants: manquantsCampagne(c) };
  }
  // ── envoyer : irréversible ──
  if (!(await envoiActif(sb))) throw httpError(403, 'l envoi aux listes est coupé : active-le en haut de l écran Emails marketing');
  if (String(corps.confirmation || '') !== 'ENVOYER') throw httpError(400, 'confirmation manquante : taper ENVOYER');
  if (!corps.id) throw httpError(400, 'envoie-toi d abord un test de cette campagne');
  if (!liste) throw httpError(400, 'choisis la liste Brevo des destinataires');
  const manq = manquantsCampagne(c);
  if (manq.length) throw httpError(400, `à compléter avant l envoi : ${manq.join(', ')}`);
  const l = await brevoOk(`/contacts/lists/${liste}`, {}, `lecture de la liste ${liste}`);
  const n = l.uniqueSubscribers ?? l.totalSubscribers ?? null;
  if (Number(corps.contacts_attendus) !== Number(n)) throw httpError(409, `la liste compte maintenant ${n} contacts (l écran en annonçait ${corps.contacts_attendus}) : recharge et confirme à nouveau`);
  await brevoOk(`/emailCampaigns/${id}/sendNow`, { method: 'POST' }, 'envoi');
  console.log(`[CAMPAGNES] ✅ campagne ${id} envoyée à la liste ${liste} (${n} contacts) par ${coach.email}`);
  return { id, liste, contacts: n };
}

/* ══ AFFILIATION (27/10) ════════════════════════════════════════════════════
 * Le registre des affiliés vit dans la base du SITE (/api/affiliation) : le journal
 * n'y écrit rien lui-même, il fait le pont. Deux portes :
 *  - le COACH (back-office) : lister, créer un affilié extérieur, activer ou
 *    désactiver, et créer d'un coup les liens des membres qui n'en ont pas ;
 *  - le MEMBRE, pour SON lien et SON espace ambassadeur (`mon_affiliation`, `mon_espace_ambassadeur`, hors requireCoach) :
 *    son identité vient de sa session vérifiée, jamais du corps de la requête.
 */
const SOUS_ACTIONS_AFFILIATION = ['lister', 'creer', 'modifier', 'generer_membres', 'suivi', 'suivi_facture', 'suivi_verser', 'suivi_deduire', 'suivi_annuler', 'suivi_reglages'];
const decouperNom = (name, email) => {
  const mots = String(name || '').trim().split(/\s+/).filter(Boolean);
  return { prenom: mots[0] || String(email || '').split('@')[0], nom: mots.slice(1).join(' ') };
};
async function affiliation(sb, corps, coach) {
  const sous = String(corps.sous_action || '');
  if (!SOUS_ACTIONS_AFFILIATION.includes(sous)) throw httpError(400, 'sous_action inconnue');
  if (sous === 'generer_membres') {
    const { data, error } = await sb.from('users').select('uuid, name, email, role').eq('role', 'student');
    if (error) throw httpError(500, `membres illisibles : ${error.message}`);
    const membres = (data || []).filter((u) => u.uuid && u.email).map((u) => ({ user_id: u.uuid, email: u.email, ...decouperNom(u.name, u.email) }));
    if (!membres.length) return { crees: 0, total: 0 };
    return appelSite('membres', { membres }, coach, '/api/affiliation');
  }
  // Préversion : le suivi montre des données inventées, et rien n'est écrit chez les vrais ambassadeurs.
  if (sous.startsWith('suivi') && enPreversion()) return sous === 'suivi_facture' ? { exemple: true } : { ...EXEMPLES_AMBASSADEUR.suivi, exemple: true };
  const { action: _a, sous_action: _s, ...reste } = corps;
  return appelSite(sous, reste, coach, '/api/affiliation');
}
const enPreversion = () => process.env.VERCEL_ENV === 'preview';
/**
 * MON ESPACE AMBASSADEUR (Emmanuel, 31/12/2026). ⛔ Le compte vient du JETON : un identifiant glissé
 * dans la demande est ignoré, et le site ne rend que les filleuls de ce compte.
 */
const ESPACE_AMBASSADEUR = { mon_espace_ambassadeur: 'espace', deposer_facture_ambassadeur: 'espace_deposer', deduire_commission_ambassadeur: 'espace_deduire', facture_ambassadeur: 'espace_facture', espace_ambassadeur_existe: 'espace_existe' };
async function espaceAmbassadeur(sb, req, corps) {
  const auth = req.headers?.authorization || '';
  const jeton = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!jeton) throw httpError(401, 'jeton manquant');
  const { data, error } = await sb.auth.getUser(jeton);
  if (error || !data?.user?.id) throw httpError(401, 'jeton invalide');
  const sous = ESPACE_AMBASSADEUR[corps.action];
  if (enPreversion()) {
    if (sous === 'espace_facture') return { exemple: true };
    if (sous === 'espace_existe') return { espace: true };
    const e = EXEMPLES_AMBASSADEUR.membre; const cle = sous === 'espace_deposer' ? 'deposee' : sous === 'espace_deduire' ? 'deduction' : Object.hasOwn(e, corps.exemple) ? corps.exemple : 'plusieurs';
    return { ...e[cle], exemple: cle };
  }
  // Le lien est créé au premier besoin, comme dans le menu du profil.
  if (sous === 'espace') await monAffiliation(sb, req);
  const reste = sous === 'espace_deposer' ? { nom: corps.nom, contenu: corps.contenu } : sous === 'espace_facture' ? { id: corps.id } : {};
  // `email` : celle de sa session, pour retrouver ses mensualités même si elle a changé depuis la création de son lien.
  return appelSite(sous, { ...reste, user_id: data.user.id, email: data.user.email }, { email: 'membre' }, '/api/affiliation');
}
/**
 * QUI EST ENCORE MEMBRE (Emmanuel, 01/01/2027, 20h31) : la deuxième année d'un filleul n'est due qu'à un
 * ambassadeur encore membre. Demandé chaque matin par le SITE, avec la clé partagée. Lecture seule.
 * Membre : son accès au journal est ouvert, offert ou payé. Un accès coupé pour un retard de paiement
 * (`suspension`, contrat 2.2) n'est pas un départ. `*` : ces colonnes arrivent avec le contrat 2.2.
 */
async function presenceAmbassadeurs(sb, corps) {
  const ids = Array.isArray(corps.ids) ? [...new Set(corps.ids.map(String))] : [];
  if (!ids.length || ids.length > 1000 || ids.some((i) => !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(i))) throw httpError(400, 'liste de comptes attendue');
  const droits = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb.from('acces_membre').select('*').in('user_id', ids.slice(i, i + 100));
    if (error) throw httpError(500, `accès illisibles : ${error.message}`);
    for (const a of data || []) droits.set(a.user_id, a);
  }
  return Object.fromEntries(ids.map((i) => {
    const a = droits.get(i); const membre = !!a && !!(a.journal_actif || a.suspension);
    return [i, { membre, parti_le: membre || !a ? null : a.fin_abonnement_le || a.journal_retire_le || null }];
  }));
}
/** Le lien du membre connecté. ⛔ `user_id` et `email` viennent du jeton, pas du corps. */
async function monAffiliation(sb, req) {
  const auth = req.headers?.authorization || '';
  const jeton = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!jeton) throw httpError(401, 'jeton manquant');
  const { data, error } = await sb.auth.getUser(jeton);
  if (error || !data?.user?.id) throw httpError(401, 'jeton invalide');
  const u = data.user;
  const { data: pub } = await sb.from('users').select('name').eq('uuid', u.id).maybeSingle();
  return appelSite('membre', { user_id: u.id, email: u.email, ...decouperNom(pub && pub.name, u.email) }, { email: 'membre' }, '/api/affiliation');
}



/* ══ MON ABONNEMENT (Manu, 23/12/2026) ══════════════════════════════════════
 * Après les 12 mois, l abonnement continue à 95 € par mois. Le membre refuse la suite depuis
 * « Mon Profil ». La commande vit chez le SITE, qui note le refus, arrête Stripe et confirme par mail.
 * ⛔ L adresse vient TOUJOURS du jeton, jamais du navigateur : personne n arrête l abonnement d un autre.
 */
async function monAbonnement(sb, req, corps) {
  const auth = req.headers?.authorization || '';
  const jeton = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!jeton) throw httpError(401, 'jeton manquant');
  const { data, error } = await sb.auth.getUser(jeton);
  if (error || !data?.user?.email) throw httpError(401, 'jeton invalide');
  const refuser = corps.refuser === true;
  const r = await appelSite(refuser ? 'abonnement_refuser' : 'abonnement_lire', { email: data.user.email }, { email: 'membre' });
  if (refuser) console.log(`[ABONNEMENT] ✅ suite refusée par ${data.user.id}, commande ${r?.reference}`);
  return r;
}

/* ══ LE PODIUM (03/12/2026, note du 04/01/2027) ═════════════════════════════
 * La note se calcule à un seul endroit, _lib/note-membre.js. Le salon Podiums la lit ici, le tableur et le podium
 * du samedi la lisent par ?action=notes-membres. Un membre en Mode Pause garde sa note et sort du classement.
 * Le samedi, le classement est photographié dans podium_hebdo par le podium de 8h : c est l historique
 * « Semaines passées ». Ce salon ne photographie qu en secours, à partir de 10h.
 * ⛔ Jamais un zéro par défaut : calcul impossible → colonne « Score Semaine » du tableur, qui garde la dernière
 * note valable, puis la dernière photo.
 */
let _podium = null, _podiumAt = 0;
async function podiumTableur(sb, req) {
  const auth = req.headers?.authorization || '';
  const jeton = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!jeton) throw httpError(401, 'jeton manquant');
  const { data: qui, error: e0 } = await sb.auth.getUser(jeton);
  if (e0 || !qui?.user?.id) throw httpError(401, 'jeton invalide');
  const [{ data: u }, { data: am }] = await Promise.all([
    sb.from('users').select('role, status').eq('uuid', qui.user.id).maybeSingle(),
    sb.from('acces_membre').select('journal_actif, communaute_actif').eq('user_id', qui.user.id).maybeSingle(),
  ]);
  const coach = u && ['coach', 'admin'].includes(u.role);
  if (!coach && !(u && ['active', 'approved'].includes(u.status || 'active') && am && am.journal_actif && am.communaute_actif !== false)) throw httpError(403, 'réservé aux membres de la communauté');

  if (_podium && Date.now() - _podiumAt < 10 * 60_000) return _podium;
  try {
    const r = await nouvellesNotes(sb);
    if (!r.tableur_lu) throw new Error('tableur illisible');
    if (samediParis() && Number(new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit' }).slice(0, 2)) >= 10) await photographier(sb, r.classement);
    _podium = { classement: pourPodium(r.classement), maj: new Date().toISOString() };
    _podiumAt = Date.now();
    return _podium;
  } catch (e) {
    console.error('[PODIUM] note des membres :', e.message);
    if (_podium) return _podium;
    try { return await podiumSecours(sb); } catch (e2) {
      console.error('[PODIUM] tableur :', e2.message);
      const { data: h } = await sb.from('podium_hebdo').select('semaine, classement').order('semaine', { ascending: false }).limit(1);
      if (h && h[0]) return { classement: h[0].classement, semaine: h[0].semaine, maj: null };
      throw e2;
    }
  }
}
/** La dernière note valable, écrite dans la colonne « Score Semaine » du tableur. */
async function podiumSecours(sb) {
  const t = await tableurParEmail();
  const colScore = t.colonnes.find((c) => /^score/.test(normHeaderTitleLocal(c)));
  if (!colScore) throw new Error('tableur : colonne « Score/20 » introuvable');
  const colPrenom = t.colonnes.find((c) => normHeaderTitleLocal(c) === 'prenom');
  const colNom = t.colonnes.find((c) => normHeaderTitleLocal(c) === 'nom');
  // Une fiche par ligne (la Map est indexée par chaque adresse)
  const fiches = new Map();
  for (const [email, f] of t.parEmail) { const x = fiches.get(f.row) || { ...f, emails: [] }; x.emails.push(email); fiches.set(f.row, x); }
  const lignes = [...fiches.values()].map((f) => ({ f, score: parseFloat(String(f.cellules[colScore] || '').replace(',', '.').replace(/[^\d.\-]/g, '')) }))
    .filter((x) => Number.isFinite(x.score) && x.score > 0).sort((a, b) => b.score - a.score).slice(0, 10);
  // Le compte de l application, par l adresse (pour la photo et « toi »)
  const emails = lignes.flatMap((x) => x.f.emails);
  const { data: comptes } = emails.length ? await sb.from('users').select('uuid, email').in('email', emails) : { data: [] };
  const parMail = new Map((comptes || []).map((c) => [String(c.email).toLowerCase(), c.uuid]));
  const ids = lignes.map((x) => x.f.emails.map((e) => parMail.get(e)).find(Boolean) || null);
  const noms = new Map();
  if (ids.some(Boolean)) { const { data: n } = await sb.rpc('noms_affiches', { ids: ids.filter(Boolean) }); (n || []).forEach((r) => noms.set(r.id, r.nom)); }
  const classement = lignes.map((x, i) => {
    const prenom = String(x.f.cellules[colPrenom] || '').trim(); const nom = String(x.f.cellules[colNom] || '').trim();
    return { rang: i + 1, score: Math.round(x.score * 10) / 10, user_id: ids[i], nom: (ids[i] && noms.get(ids[i])) || [prenom, nom ? nom[0].toUpperCase() + '.' : ''].filter(Boolean).join(' ') || 'Membre' };
  });
  return { classement, maj: null };
}
function normHeaderTitleLocal(raw) {
  return String(raw ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/* ══ LE BRIEF DU JOUR DANS L APPLICATION (02/12/2026) ══════════════════════
 * La source est l archive publique du site : chaque brief y est rendu tel qu il est parti,
 * dans <div id="courriel">. On extrait ce bloc (en équilibrant les <div>, jamais par une
 * expression régulière gourmande qui couperait au premier </div>), et l application
 * l affiche dans une iframe isolée : le CSS de l application ne peut pas le déformer.
 * Sans date valable, ou si le brief du jour n est pas (encore) archivé : le plus récent.
 */
const BRIEF_SITE = 'https://www.trader360.fr';
let _briefCache = { le: 0, cle: '', val: null };
function extraireCourriel(html) {
  // ⛔ 02/12 : la balise réelle est <div id="courriel" data-astro-cid-…> (attribut ajouté par Astro).
  // Chercher la chaîne exacte '<div id="courriel">' échouait SANS ERREUR : on lit la balise par motif.
  const ouv = /<div\b[^>]*\bid="courriel"[^>]*>/i.exec(html);
  if (!ouv) return null;
  const debut = ouv.index;
  let prof = 0;
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = debut;
  let m;
  while ((m = re.exec(html))) {
    prof += m[0][1] === '/' ? -1 : 1;
    if (prof === 0) return html.slice(debut + ouv[0].length, m.index);
  }
  return null;
}
async function briefDuJour(jour) {
  const valide = /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : '';
  const cle = valide || 'dernier';
  if (_briefCache.cle === cle && Date.now() - _briefCache.le < 10 * 60 * 1000) return _briefCache.val;
  const lire = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); return r.ok ? r.text() : null; };
  let date = valide, page = valide ? await lire(`${BRIEF_SITE}/brief/${valide}/`) : null;
  if (!page) {
    // Le plus récent : premier lien /brief/AAAA-MM-JJ/ de l index de l archive.
    const index = await lire(`${BRIEF_SITE}/brief/`);
    const m = index && index.match(/\/brief\/(\d{4}-\d{2}-\d{2})\//);
    if (!m) throw new Error('index des briefs illisible');
    date = m[1]; page = await lire(`${BRIEF_SITE}/brief/${date}/`);
  }
  const courriel = page && extraireCourriel(page);
  if (!courriel) throw new Error('bloc #courriel introuvable');
  const val = { jour: date, demande: valide || null, html: courriel, url: `${BRIEF_SITE}/brief/${date}/` };
  _briefCache = { le: Date.now(), cle, val };
  return val;
}

/** Toutes les dates de l archive publique, la plus récente en premier (fenêtre du brief, 23/12, Manu). */
let _briefsListe = { le: 0, val: null };
async function briefsListe() {
  if (_briefsListe.val && Date.now() - _briefsListe.le < 10 * 60 * 1000) return _briefsListe.val;
  const r = await fetch(`${BRIEF_SITE}/brief/`, { signal: AbortSignal.timeout(8000) });
  const jours = r.ok ? [...new Set([...(await r.text()).matchAll(/\/brief\/(\d{4}-\d{2}-\d{2})\//g)].map((x) => x[1]))].sort().reverse() : [];
  if (!jours.length) throw new Error('index des briefs illisible');
  _briefsListe = { le: Date.now(), val: jours };
  return jours;
}

/* ══ CALENDRIER ÉCONOMIQUE DU JOUR (Accueil de l application, 01/12/2026) ══ */
const FF_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
let _ffCache = { le: 0, donnees: null };
// Les intitulés les plus fréquents en français ; un intitulé inconnu reste en anglais plutôt
// que d être mal traduit.
const FF_FR = [
  [/^Non-Farm Employment Change$/i, 'Emplois non agricoles (NFP)'], [/^ADP Non-Farm Employment Change$/i, 'Emplois privés ADP'],
  [/^Unemployment Rate$/i, 'Taux de chômage'], [/^Unemployment Claims$/i, 'Inscriptions hebdomadaires au chômage'],
  [/^Average Hourly Earnings m\/m$/i, 'Salaire horaire moyen (mensuel)'], [/^Core CPI m\/m$/i, 'Inflation sous-jacente (CPI, mensuel)'],
  [/^CPI m\/m$/i, 'Inflation (CPI, mensuel)'], [/^CPI y\/y$/i, 'Inflation (CPI, annuel)'], [/^Core PCE Price Index m\/m$/i, 'Inflation PCE sous-jacente (mensuel)'],
  [/^Core PPI m\/m$/i, 'Prix à la production sous-jacents (mensuel)'], [/^PPI m\/m$/i, 'Prix à la production (mensuel)'],
  [/^Retail Sales m\/m$/i, 'Ventes au détail (mensuel)'], [/^Core Retail Sales m\/m$/i, 'Ventes au détail hors auto (mensuel)'],
  [/^ISM Manufacturing PMI$/i, 'ISM manufacturier'], [/^ISM Services PMI$/i, 'ISM des services'], [/^ISM Manufacturing Prices$/i, 'ISM manufacturier, prix'],
  [/^JOLTS Job Openings$/i, 'Offres d’emploi JOLTS'], [/^Crude Oil Inventories$/i, 'Stocks de pétrole brut'], [/^Natural Gas Storage$/i, 'Stocks de gaz naturel'],
  [/^Federal Funds Rate$/i, 'Taux directeur de la Fed'], [/^FOMC Statement$/i, 'Communiqué de la Fed (FOMC)'], [/^FOMC Press Conference$/i, 'Conférence de presse de la Fed'],
  [/^FOMC Meeting Minutes$/i, 'Compte rendu de la Fed (FOMC)'], [/^Fed Chair (\w+) Speaks$/i, 'Discours du président de la Fed ($1)'],
  [/^FOMC Member (\w+) Speaks$/i, 'Discours de $1 (Fed)'], [/^Advance GDP q\/q$/i, 'PIB, première estimation (trimestriel)'],
  [/^Prelim GDP q\/q$/i, 'PIB, deuxième estimation (trimestriel)'], [/^Final GDP q\/q$/i, 'PIB, estimation finale (trimestriel)'],
  [/^Prelim UoM Consumer Sentiment$/i, 'Confiance des consommateurs (Michigan)'], [/^Prelim UoM Inflation Expectations$/i, 'Anticipations d’inflation (Michigan)'],
  [/^CB Consumer Confidence$/i, 'Confiance des consommateurs (Conference Board)'], [/^Durable Goods Orders m\/m$/i, 'Commandes de biens durables (mensuel)'],
  [/^Core Durable Goods Orders m\/m$/i, 'Biens durables hors transport (mensuel)'], [/^Empire State Manufacturing Index$/i, 'Indice manufacturier Empire State'],
  [/^Philly Fed Manufacturing Index$/i, 'Indice manufacturier de Philadelphie'], [/^Building Permits$/i, 'Permis de construire'], [/^Housing Starts$/i, 'Mises en chantier'],
  [/^New Home Sales$/i, 'Ventes de logements neufs'], [/^Existing Home Sales$/i, 'Ventes de logements anciens'], [/^Pending Home Sales m\/m$/i, 'Promesses de ventes de logements'],
  [/^Factory Orders m\/m$/i, 'Commandes à l’industrie (mensuel)'], [/^Trade Balance$/i, 'Balance commerciale'], [/^Final Services PMI$/i, 'PMI des services, final'],
  [/^Final Manufacturing PMI$/i, 'PMI manufacturier, final'], [/^Flash Manufacturing PMI$/i, 'PMI manufacturier, flash'], [/^Flash Services PMI$/i, 'PMI des services, flash'],
  [/^Industrial Production m\/m$/i, 'Production industrielle (mensuel)'], [/^Challenger Job Cuts y\/y$/i, 'Suppressions d’emplois Challenger'],
  [/^Chicago PMI$/i, 'PMI de Chicago'], [/^Bank Holiday$/i, 'Jour férié (marché fermé ou réduit)'],
];
const ffFr = (t) => { for (const [re, fr] of FF_FR) if (re.test(t)) return t.replace(re, fr); return t; };
// Annonces à impact « faible » chez Forex Factory que l équipe met quand même au planning du
// dimanche (image du 30/11 : ADP, PMI, inscriptions au chômage, stocks de pétrole).
const FF_SUIVIS = /^(ADP Non-Farm Employment Change|Unemployment Claims|Crude Oil Inventories|(Final |Flash )?(Services|Manufacturing) PMI|ISM (Manufacturing|Services) PMI)$/i;
const FF_FORTS = /^Flash (Manufacturing|Services) PMI$/i;
async function calendrierEco(periode = 'jour') {
  if (!_ffCache.donnees || Date.now() - _ffCache.le > 30 * 60 * 1000) {
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), 8000);
    try {
      const r = await fetch(FF_URL, { signal: ctrl.signal, headers: { 'User-Agent': 'Trader360-Journal/1.0' } });
      if (!r.ok) throw new Error(`flux ${r.status}`);
      const d = await r.json();
      if (!Array.isArray(d)) throw new Error('flux illisible');
      _ffCache = { le: Date.now(), donnees: d };
    } catch (e) {
      if (!_ffCache.donnees) throw e; // on garde l ancienne copie si le flux tombe
    } finally { clearTimeout(minuteur); }
  }
  const jourParis = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const auj = jourParis(Date.now());
  // La semaine : du lundi au dimanche de la semaine en cours (heure de Paris).
  // ⚠️ Le samedi et le dimanche, c est la semaine QUI VIENT (le planning se partage le dimanche).
  const d0 = new Date(auj + 'T12:00:00Z'); const lundi = new Date(d0); const jd = d0.getUTCDay();
  lundi.setUTCDate(d0.getUTCDate() + (jd === 0 ? 1 : jd === 6 ? 2 : 1 - jd));
  const dimanche = new Date(lundi); dimanche.setUTCDate(lundi.getUTCDate() + 6);
  const [deb, fin] = [lundi.toISOString().slice(0, 10), dimanche.toISOString().slice(0, 10)];
  const dansPeriode = (e) => { const j = jourParis(e.date); return periode === 'semaine' ? j >= deb && j <= fin : j === auj; };
  const retenu = (e) => e.impact === 'High' || e.impact === 'Medium' || /Holiday/i.test(e.impact || '') || FF_SUIVIS.test(String(e.title || ''));
  const evenements = _ffCache.donnees
    .filter((e) => e && e.country === 'USD' && retenu(e) && dansPeriode(e))
    .map((e) => ({
      heure: new Date(e.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', 'h'),
      date: e.date, jour: jourParis(e.date), titre: ffFr(String(e.title || '')), titre_origine: e.title,
      // 16/12 11h38 (Manu) : les PMI préliminaires (flash) comptent parmi les annonces les plus importantes : forts.
      impact: e.impact === 'High' || FF_FORTS.test(String(e.title || '')) ? 'fort' : e.impact === 'Medium' ? 'moyen' : /Holiday/i.test(e.impact || '') ? 'ferie' : 'faible',
      prevision: e.forecast || '', precedent: e.previous || '',
    }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  // 16/12 11h42 (Manu) : les étoiles d'INVESTING font foi, comme pour le Calendrier ECO.
  // Le bot du Mac (t360_annonces_us.py, chaque soir 22h30) lit Investing et dépose les annonces US 3 étoiles
  // à venir dans la salle live (GET public /api/annonces). Elles deviennent les annonces fortes ; de Forex
  // Factory on ne garde que les jours fériés, les indices du Michigan (2 étoiles, voulus par Manu) et ce qui
  // est déjà passé depuis plus d'une heure (la salle ne garde que l'à-venir). Investing muet ou périmé (plus
  // de 36 h) : on reste sur Forex Factory seul, comme avant.
  const inv = await annoncesInvesting();
  if (!inv) return { jour: auj, periode, du: deb, au: fin, source: 'Forex Factory', evenements };
  const limite = Date.now() - 60 * 60 * 1000;
  const deFF = evenements.filter((x) => x.impact === 'ferie' || /\bUoM\b|Michigan/i.test(x.titre_origine || '') || (new Date(x.date).getTime() <= limite && x.impact === 'fort')
    || (x.impact === 'fort' && inv.finFenetre && x.jour > inv.finFenetre)); // au-delà de ce que le bot a couvert
  const deInv = inv.filter((a) => dansPeriode({ date: a.t }) && !ECO_EXCLUES.test(String(a.nom || ''))).map((a) => ({
    heure: new Date(a.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', 'h'),
    date: a.t, jour: jourParis(a.t), titre: String(a.nom || '').replace(/\s*\((Jan|Fév|Mar|Avr|Mai|Juin|Juil|Aoû|Sep|Oct|Nov|Déc)[^)]*\)\s*$/i, ''), titre_origine: a.nom,
    impact: 'fort', prevision: a.fore || '', precedent: a.prev || '',
  }));
  return { jour: auj, periode, du: deb, au: fin, source: deFF.length ? 'Investing et Forex Factory' : 'Investing',
    evenements: [...deFF, ...deInv].sort((a, b) => new Date(a.date) - new Date(b.date)) };
}
// 16/12 11h46 (Manu) : les stocks de pétrole brut n'ont pas d'impact fort sur le S&P 500 : jamais affichés.
const ECO_EXCLUES = /p[ée]trole|crude oil/i;
// Les annonces Investing 3 étoiles déposées par le bot du Mac dans la salle live. null = indisponible.
const INVESTING_URL = process.env.ANNONCES_INVESTING_URL || 'https://t360-live-test.vercel.app/api/annonces';
let _invCache = { le: 0, annonces: null };
async function annoncesInvesting() {
  if (_invCache.annonces && Date.now() - _invCache.le < 15 * 60 * 1000) return _invCache.annonces;
  const ctrl = new AbortController(); const minuteur = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(INVESTING_URL, { signal: ctrl.signal, headers: { 'User-Agent': 'Trader360-Journal/1.0' } });
    if (!r.ok) throw new Error('annonces ' + r.status);
    const d = await r.json();
    // 20/12 22h02 (Manu) : le bot du Mac ne tourne pas toujours (Mac en veille à 22h30). Sa dernière liste reste
    // valable pour les jours qu elle couvre (fenêtre de 7 jours) : on la garde jusqu à 8 jours, et l appelant
    // complète avec Forex Factory au-delà de sa fenêtre.
    const age = d && d.maj ? Date.now() - Date.parse(d.maj) : Infinity;
    if (!(age < 8 * 24 * 3600 * 1000) || !Array.isArray(d.annonces) || !/investing/i.test(String(d.source || ''))) throw new Error('annonces périmées ou pas d Investing');
    const finFenetre = new Date(Date.parse(d.maj) + 7 * 24 * 3600 * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    _invCache = { le: Date.now(), annonces: Object.assign(d.annonces.filter((a) => a && a.t && a.nom), { finFenetre }) };
  } catch (e) {
    console.warn('[ECO] Investing indisponible, Forex Factory seul :', e.message);
    _invCache = { le: Date.now(), annonces: null };
  } finally { clearTimeout(minuteur); }
  return _invCache.annonces;
}

/* ══ CRM DES LEADS (27/10) ══════════════════════════════════════════════════
 * Les leads (candidatures) et leur historique vivent dans la base du SITE (/api/crm).
 * Le journal fait le pont et ajoute à la fiche l'activité e-mail lue dans Brevo.
 * ⛔ L'auteur d'une note est le coach de la session (`coach.email`), jamais le corps.
 */
const SOUS_ACTIONS_LEADS = ['leads', 'lead', 'noter', 'statut'];
async function leads(sb, corps, coach) {
  const sous = String(corps.sous_action || '');
  if (!SOUS_ACTIONS_LEADS.includes(sous)) throw httpError(400, 'sous_action inconnue');
  const { action: _a, sous_action: _s, par: _p, ...reste } = corps;
  if (sous === 'leads') {
    // Un lead = une adresse : le site (candidatures, prospects, étapes) + Brevo (listes).
    const [r, listes, contacts, coachs] = await Promise.all([
      appelSite('leads', {}, coach, '/api/crm'),
      crm(sb, { sous_action: 'listes' }, { brevoOk, httpError }),
      crm(sb, { sous_action: 'contacts' }, { brevoOk, httpError }),
      sb.from('users').select('email').eq('role', 'coach').then(({ data }) => (data || []).map((u) => u.email)),
    ]);
    const leads = fusionnerLeads({ site: r.leads, prospects: r.prospects, brevo: contacts.contacts, listes, coachs }).map((x) => ({ ...x, source: sourceDe(x) }));
    return { statuts: r.statuts, types: r.types, calendly: r.calendly, listes: listes.map((l) => l.nom), leads, brevo_tronque: !!contacts.tronque };
  }
  const r = await appelSite(sous, reste, coach, '/api/crm');
  if (sous === 'lead' && r && r.email) {
    // Brevo : un lead peut ne pas y être (404) ; ce n'est pas une erreur de la fiche.
    try { r.brevo = await crm(sb, { sous_action: 'contact', email: r.email }, { brevoOk, httpError }); }
    catch (e) { r.brevo = null; r.brevo_motif = /404|does not exist|introuvable/i.test(e.message) ? 'absent de Brevo' : e.message; }
  }
  return r;
}

/* ══ MAILS AUX MEMBRES : LE RÉSULTAT DE QUIZ (21/10) ═════════════════════════
 * Spécifié le 14/10 (specification-gamification.md §4), construit le 21/10.
 * ⛔ DÉCLENCHÉ PAR L'ÉLÈVE, JUSTE APRÈS L'ÉCRITURE DE SON QUIZ (supabase-formation.js) :
 * c'est l'instantané demandé par Nadir, sans toucher à la route du tableur de Manu.
 * L'élève n'envoie RIEN de son contenu : la route relit en base ses propres résultats
 * des 15 dernières minutes, et n'écrit qu'à SA propre adresse.
 * ⛔ JAMAIS DEUX MAILS POUR UN MÊME RÉSULTAT : la ligne de `mails_envoyes` est RÉSERVÉE
 * avant l'envoi, avec la référence du résultat ; l'index unique (type, reference)
 * refuse la seconde réservation, même si deux appels arrivent en même temps.
 * ⛔ INTERRUPTEUR « mails_membres_quiz » dans system_settings, coupé par défaut, relu à
 * chaque envoi. Plafond : 8 mails de quiz par élève et par 24 heures (Resend gratuit,
 * 100 par jour pour tout le journal).
 */
const CLE_MAILS_QUIZ = 'mails_membres_quiz';
const TYPE_MAIL_QUIZ = 'quiz_resultat';
async function reglageActif(sb, cle) {
  const { data, error } = await sb.from('system_settings').select('value').eq('key', cle).maybeSingle();
  if (error) throw httpError(502, `réglage illisible : ${error.message}`);
  return data?.value?.actif === true;
}
async function prenomDe(sb, userId, email) {
  const { data } = await sb.from('users').select('name').eq('uuid', userId).maybeSingle();
  return String((data && data.name) || '').trim().split(' ')[0] || '';
}
/**
 * Le mail de certification envoyé À LA MAIN depuis la fiche (Nadir, 27/10) : pour les
 * certifiés d'avant le mail automatique (21/10) et pour ceux que le plafond a privés.
 * ⛔ Jamais deux fois : même réservation que l'envoi automatique (type, référence).
 */
async function mailCertification(sb, corps, coach, origine) {
  const uid = String(corps.user_id || '').trim();
  if (!UUID.test(uid)) throw httpError(400, 'user_id attendu');
  const { data: rows, error } = await sb.from('formation_quiz_resultats').select('id, user_id, module_cle, score, total, reussi, reponses, created_at')
    .eq('user_id', uid).eq('module_cle', '10').eq('reussi', true).order('created_at', { ascending: true }).limit(1);
  if (error) throw httpError(500, `résultats illisibles : ${error.message}`);
  if (!rows || !rows.length) throw httpError(409, 'pas de certification réussie pour ce membre');
  const { data: u } = await sb.auth.admin.getUserById(uid);
  const email = u && u.user && u.user.email;
  if (!email) throw httpError(404, 'compte introuvable');
  const prenom = await prenomDe(sb, uid, email);
  const r = await envoyerMailResultat(sb, rows[0], { email, prenom, origine, par: coach.email });
  if (!r.envoye) throw httpError(409, r.motif || 'mail non envoyé');
  console.log(`[MAILS MEMBRES] ✅ mail de certification envoyé à la main à ${email} par ${coach.email}`);
  return { envoye: true, email };
}
/** Envoie le mail d'UN résultat, si personne ne l'a déjà fait. Rend { envoye, motif }. */
async function envoyerMailResultat(sb, row, { email, prenom, origine, par }) {
  await contenuDuMail(sb);
  if (!donneesQuiz(row.module_cle)) return { envoye: false, motif: `quiz ${row.module_cle} inconnu` };
  const { count: avant } = await sb.from('formation_quiz_resultats').select('id', { count: 'exact', head: true })
    .eq('user_id', row.user_id).eq('module_cle', row.module_cle).eq('reussi', true).lt('created_at', row.created_at);
  const m = mailResultatQuiz({ ...row, premiere_reussite: row.reussi ? !avant : null }, { prenom, origine, logo: logoMail('cid') });
  // Réservation : refusée par l'index unique si ce résultat a déjà son mail.
  const { data: res, error: eRes } = await sb.from('mails_envoyes')
    .insert({ user_id: row.user_id, email, type: TYPE_MAIL_QUIZ, sujet: m.sujet, reference: row.id, envoye_par: par })
    .select('id').single();
  if (eRes) {
    if (eRes.code === '23505') return { envoye: false, motif: 'déjà envoyé' };
    throw httpError(500, `réservation du mail impossible : ${eRes.message}`);
  }
  try {
    const id = await envoyerMail({ to: email, sujet: m.sujet, html: m.html, attachments: m.attachments });
    await sb.from('mails_envoyes').update({ fournisseur_id: id }).eq('id', res.id);
    console.log(`[MAILS MEMBRES] ✅ résultat du quiz ${row.module_cle} envoyé à ${email} (${row.score}/${row.total})`);
    return { envoye: true };
  } catch (e) {
    await sb.from('mails_envoyes').update({ erreur: String(e.message || e).slice(0, 500) }).eq('id', res.id);
    console.error(`[MAILS MEMBRES] ⚠️ résultat du quiz ${row.module_cle} NON envoyé à ${email} : ${e.message}`);
    return { envoye: false, motif: e.message };
  }
}
/** L'action de l'ÉLÈVE : son propre jeton, ses propres résultats récents. */
async function mailQuizEleve(sb, req, origine) {
  const auth = req.headers?.authorization || '';
  const jeton = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!jeton) throw httpError(401, 'jeton manquant');
  const { data, error } = await sb.auth.getUser(jeton);
  if (error || !data?.user?.id) throw httpError(401, 'jeton invalide');
  const u = data.user;
  if (!(await reglageActif(sb, CLE_MAILS_QUIZ))) return { envoyes: 0, motif: 'mails de quiz coupés' };
  const depuis = new Date(Date.now() - 24 * 3600e3).toISOString();
  const { count: jour } = await sb.from('mails_envoyes').select('id', { count: 'exact', head: true }).eq('user_id', u.id).eq('type', TYPE_MAIL_QUIZ).gte('envoye_le', depuis);
  const { data: rows0, error: eR } = await sb.from('formation_quiz_resultats').select('id, user_id, module_cle, score, total, reussi, reponses, created_at')
    .eq('user_id', u.id).gte('created_at', new Date(Date.now() - 15 * 60e3).toISOString()).order('created_at', { ascending: false }).limit(3);
  if (eR) throw httpError(500, `résultats illisibles : ${eR.message}`);
  /**
   * ⛔ LE PLAFOND NE BLOQUE JAMAIS LA CERTIFICATION. Mesuré le 27/10 : un élève qui avait
   * enchaîné ses quiz le 23/10 a réussi la certification après son 8e mail du jour, et
   * n'a jamais reçu « Tu es certifié Trader 360 ». Le plafond protège des rafales de
   * quiz ; le mail de certification, lui, n'arrive qu'une fois dans une vie.
   */
  const plafond = (jour || 0) >= 8;
  const rows = plafond ? (rows0 || []).filter((r) => String(r.module_cle) === '10' && r.reussi) : rows0;
  if (plafond && !rows.length) return { envoyes: 0, motif: 'plafond de 8 mails de quiz par 24 h atteint' };
  const prenom = await prenomDe(sb, u.id, u.email);
  let envoyes = 0;
  for (const row of rows || []) {
    const r = await envoyerMailResultat(sb, row, { email: u.email, prenom, origine, par: 'automatique' });
    if (r.envoye) envoyes += 1;
  }
  return { envoyes };
}
/** Un résultat fabriqué pour l'aperçu et le test : tout juste, ou trois fautes. */
function resultatExemple(cle, cas) {
  const Q = donneesQuiz(cle);
  if (!Q) throw httpError(400, `quiz ${cle} inconnu`);
  const qs = Q.questions || [];
  const fautes = cas === 'rate' ? Math.min(qs.length, Math.max(4, qs.length - (Q.seuil || 0) + 1)) : 0;
  const questions = qs.map((q, i) => ({ id: q.id, bonne: q.bonne, choisie: i < fautes ? (q.bonne + 1) % (q.options || [0, 1]).length : q.bonne }));
  const ex = (Q.exercices || []).map((e) => ({ id: e.id, type: e.type, ok: cas !== 'rate' }));
  const pts = (Q.exercices || []).length ? (Q.points_par_exercice || 2) : 0;
  const total = qs.length + ex.length * pts;
  const score = questions.filter((x) => x.choisie === x.bonne).length + ex.filter((x) => x.ok).length * pts;
  return { id: `exemple-${cle}-${cas}`, module_cle: cle, score, total, reussi: cas !== 'rate', reponses: ex.length ? { questions, exercices: ex } : questions, premiere_reussite: true };
}
const SOUS_ACTIONS_MAILS_MEMBRES = ['reglage', 'activer', 'apercu', 'test', 'journal', 'rattraper'];
async function mailsMembres(sb, corps, coach, origine) {
  const sous = String(corps.sous_action || '');
  if (!SOUS_ACTIONS_MAILS_MEMBRES.includes(sous)) throw httpError(400, 'sous_action inconnue');
  if (sous === 'reglage') return { quiz_actif: await reglageActif(sb, CLE_MAILS_QUIZ) };
  if (sous === 'activer') {
    const actif = corps.actif === true;
    const { error } = await sb.from('system_settings').upsert({ key: CLE_MAILS_QUIZ, value: { actif, par: coach.email, le: new Date().toISOString() }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) throw httpError(502, `réglage non enregistré : ${error.message}`);
    const relu = await reglageActif(sb, CLE_MAILS_QUIZ);
    if (relu !== actif) throw httpError(502, 'le réglage relu ne correspond pas à celui demandé');
    console.log(`[MAILS MEMBRES] mails de quiz ${actif ? 'ACTIVÉS' : 'coupés'} par ${coach.email}`);
    return { quiz_actif: relu };
  }
  if (sous === 'apercu' || sous === 'test') {
    const cle = String(corps.module || '01');
    const cas = ['reussi', 'rate'].includes(corps.cas) ? corps.cas : 'reussi';
    const r = resultatExemple(cle, cas);
    if (sous === 'apercu') return mailResultatQuiz(r, { prenom: 'Nadir', origine, logo: logoMail('datauri') });
    const m = mailResultatQuiz(r, { prenom: 'Nadir', origine, logo: logoMail('cid') });
    const id = await envoyerMail({ to: coach.email, sujet: `[TEST] ${m.sujet}`, html: m.html, attachments: m.attachments });
    await journaliserMail(sb, { email: coach.email, type: 'quiz_resultat_test', sujet: `[TEST] ${m.sujet}`, fournisseur_id: id, envoye_par: coach.email });
    return { envoye_a: coach.email };
  }
  if (sous === 'journal') {
    const { data, error } = await sb.from('mails_envoyes').select('email, sujet, envoye_le, erreur, reference, fournisseur_id').eq('type', TYPE_MAIL_QUIZ).order('envoye_le', { ascending: false }).limit(200);
    if (error) throw httpError(500, `journal illisible : ${error.message}`);
    const depuis = new Date(Date.now() - 7 * 86400e3).toISOString();
    const { data: recents } = await sb.from('formation_quiz_resultats').select('id').gte('created_at', depuis).limit(1000);
    const avecMail = new Set((data || []).map((x) => x.reference));
    return { envois: data || [], sans_mail_7j: (recents || []).filter((x) => !avecMail.has(x.id)).length };
  }
  // rattraper : les résultats des 7 derniers jours sans mail (interrupteur exigé).
  if (!(await reglageActif(sb, CLE_MAILS_QUIZ))) throw httpError(403, 'les mails de quiz sont coupés : active-les d abord');
  const depuis = new Date(Date.now() - 7 * 86400e3).toISOString();
  const { data: rows, error } = await sb.from('formation_quiz_resultats').select('id, user_id, module_cle, score, total, reussi, reponses, created_at').gte('created_at', depuis).order('created_at').limit(300);
  if (error) throw httpError(500, `résultats illisibles : ${error.message}`);
  const ids = await identites(sb);
  let envoyes = 0; const echecs = [];
  for (const row of rows || []) {
    const id = ids.get(row.user_id);
    if (!id || !id.email || id.role !== 'student') continue;
    const r = await envoyerMailResultat(sb, row, { email: id.email, prenom: String(id.nom || '').split(' ')[0], origine, par: coach.email });
    if (r.envoye) envoyes += 1; else if (r.motif !== 'déjà envoyé') echecs.push(`${id.email} : ${r.motif}`);
    if (envoyes >= 60) break; // Resend gratuit : 100 par jour pour tout le journal.
  }
  return { envoyes, echecs };
}

async function envoyerMail({ to, sujet, html, attachments = [] }) {
  if (!RESEND_API_KEY) throw httpError(500, 'RESEND_API_KEY absente : le mail ne peut pas partir');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: EXPEDITEUR, to: [to], subject: sujet, html, ...(attachments.length ? { attachments } : {}) }),
  });
  const d = await r.json().catch(() => ({}));
  // ⛔ `r.ok`, jamais l absence d exception : un refus de Resend arrive en 4xx sans lever.
  if (!r.ok) throw httpError(502, `Resend a refuse le mail : ${d.message || r.status}`);
  return d.id;
}

/**
 * ⚠️ CHAQUE MAIL QUE NOUS ENVOYONS EST JOURNALISE dans `mails_envoyes` : c est
 * l onglet « Emails » de la fiche membre. Un echec est journalise aussi, avec
 * son motif : un mail parti sans trace et un mail jamais parti se ressemblent.
 */
async function journaliserMail(sb, { user_id, email, type, sujet, fournisseur_id, envoye_par, erreur }) {
  const { error } = await sb.from('mails_envoyes').insert({
    user_id: user_id || null, email, type, sujet, fournisseur_id: fournisseur_id || null, envoye_par: envoye_par || null, erreur: erreur || null,
  });
  if (error) console.error('[MEMBRES] ⚠️ mail non journalise :', error.message);
}

/**
 * ── LA COPIE POUR PREUVE DES MAILS D ACCÈS (Manu, 22/12/2026) ─────────────
 * Chaque mail d accès parti est recopié dans la boîte Trader 360, libellé « Copie cachée ».
 * ⛔ PAS UN VRAI `bcc` : ce mail porte un lien à usage unique qui choisit le mot de passe de
 * l élève. Une copie cachée exacte rangerait des liens de connexion valables dans la boîte de
 * l équipe, et un clic dessus prendrait la place de l élève. La copie est donc le même mail,
 * lien retiré, avec en tête le destinataire, la date et la référence d envoi Resend.
 * ⚠️ Jamais bloquante : une copie qui échoue est dite dans les journaux, l élève a son mail.
 * L adresse en « +copiecachee » arrive dans la même boîte et sert de repère au tri.
 */
const COPIE_ACCES = process.env.MAIL_COPIE_ACCES || 'clubtrader360+copiecachee@gmail.com';
// L adresse de l équipe vient du réglage MAIL_EQUIPE. Absent : l alerte suit la copie pour preuve.
const BOITE_EQUIPE = process.env.MAIL_EQUIPE || COPIE_ACCES;
async function copierMailAcces({ to, sujet, html, attachments, lien, id }) {
  try {
    const quand = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'medium' });
    const sansLien = html.split(texte(lien)).join('#').split(lien).join('#');
    if (sansLien === html) throw new Error('lien personnel introuvable dans le mail : copie non envoyée');
    const bandeau = `<div style="max-width:560px;margin:0 auto;padding:16px 20px;background:#fff;color:#111;font-size:14px;line-height:1.6"><b>Copie pour preuve</b><br>Destinataire : ${texte(to)}<br>Envoyé le : ${texte(quand)} (heure de Paris)<br>Référence d'envoi Resend : ${texte(id)}<br>Le lien personnel de l'élève est retiré de cette copie.</div>`;
    const corps = sansLien.replace(/(<body[^>]*>)/, `$1${bandeau}`);
    await envoyerMail({ to: COPIE_ACCES, sujet: `Copie cachée · ${to} · ${sujet}`, html: corps, attachments });
  } catch (e) { console.error(`[MEMBRES] ⚠️ copie du mail d accès non envoyée (${to}) :`, e.message); }
}

async function lienDeConnexion(sb, email, origine) {
  const { data, error } = await sb.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo: `${origine}/reset-password.html` },
  });
  if (error) throw httpError(500, `lien de connexion impossible : ${error.message}`);
  const lien = data?.properties?.action_link;
  if (!lien) throw httpError(500, 'lien de connexion vide');
  return lien;
}

/* ══ CREER ═════════════════════════════════════════════════════════════════ */
async function creer(sb, corps, coach, origine) {
  const email = String(corps.email || '').trim().toLowerCase();
  const prenom = String(corps.prenom || '').trim();
  const nom = String(corps.nom || '').trim();
  const n = corps.niveau ? String(corps.niveau) : null;
  const formation = corps.formation !== false;
  const journal = corps.journal !== false;
  const envoyer = corps.envoyer_mail !== false;
  if (!EMAIL.test(email)) throw httpError(400, 'email absent ou mal forme');
  if (!prenom) throw httpError(400, 'prenom absent');
  if (n !== null && !NIVEAUX.includes(n)) throw httpError(400, 'niveau inconnu');

  const nomComplet = [prenom, nom].filter(Boolean).join(' ');
  // ⚠️ `email_confirm: true` : le compte est cree confirme, c est le coach qui
  // l a cree. Le mot de passe est aleatoire et jamais communique : la personne
  // en choisit un par le lien. ⛔ Un compte deja existant est une erreur claire.
  const motDePasse = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  const { data: cree, error: creeErr } = await sb.auth.admin.createUser({
    email, password: motDePasse, email_confirm: true, user_metadata: { name: nomComplet },
  });
  if (creeErr) {
    const deja = /already|exists|registered/i.test(creeErr.message || '');
    throw httpError(deja ? 409 : 500, deja ? 'un compte existe deja avec cet email' : `creation refusee : ${creeErr.message}`);
  }
  const uid = cree.user.id;

  // Le profil du journal : actif tout de suite, c est le coach qui l a cree.
  const { error: pubErr } = await sb.from('users')
    .upsert({ uuid: uid, email, name: nomComplet, role: 'student', status: 'active' }, { onConflict: 'uuid' });
  if (pubErr) console.error('[MEMBRES] ⚠️ profil public non ecrit :', pubErr.message);

  // Les droits et le niveau. Le declencheur a deja pose (true, true) : on
  // ecrit ce que le coach a coche, par-dessus.
  const { error: accErr } = await sb.from('acces_membre')
    .upsert({ user_id: uid, formation_actif: formation, journal_actif: journal, communaute_actif: !!(formation || journal), niveau: n, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (accErr) throw httpError(500, `droits non ecrits : ${accErr.message}`);

  /**
   * ⚠️ LA PROGRESSION LEARNYBOX SUIT LE COMPTE. Si cet email a une ligne dans
   * `formation_niveau_learnybox`, ses chapitres pointes la-bas sont reportes
   * ici tout de suite : `appliquer_progression_learnybox()` est rejouable,
   * joint par email, ne coche que « terminee » et n ecrase jamais une vue.
   * ⛔ Sans cet appel, un ancien eleve repartirait de zero sans erreur.
   */
  let progression = null;
  const { data: ligneLb } = await sb.from('formation_niveau_learnybox').select('learnybox_id').ilike('email', email).limit(1);
  if (ligneLb && ligneLb.length) {
    const { data: r, error: rErr } = await sb.rpc('appliquer_progression_learnybox');
    if (rErr) console.error('[MEMBRES] ⚠️ progression LearnyBox non appliquee :', rErr.message);
    else progression = Array.isArray(r) ? r[0] : r;
  }

  let mail = null;
  if (envoyer) {
    const lien = await lienDeConnexion(sb, email, origine);
    const { sujet, html, attachments } = mailPremiereConnexion({ prenom, lien, origine, learnybox: !!(ligneLb && ligneLb.length) });
    try {
      mail = await envoyerMail({ to: email, sujet, html, attachments });
      await journaliserMail(sb, { user_id: uid, email, type: 'premiere_connexion', sujet, fournisseur_id: mail, envoye_par: coach.email });
      await copierMailAcces({ to: email, sujet, html, attachments, lien, id: mail });
    } catch (e) {
      await journaliserMail(sb, { user_id: uid, email, type: 'premiere_connexion', sujet, envoye_par: coach.email, erreur: e.message });
      throw e;
    }
  }
  console.log(`[MEMBRES] ✅ compte cree ${email} (${uid}) par ${coach.email}, mail ${mail ? 'envoye' : 'non envoye'}, progression LearnyBox ${progression ? 'appliquee' : 'sans objet'}`);
  return { user_id: uid, email, mail_envoye: !!mail, learnybox: !!(ligneLb && ligneLb.length), progression };
}

/* ══ CREER TOUS LES COMPTES MANQUANTS ══════════════════════════════════════ */
/**
 * Arbitrage de Nadir du 15/10 : « tu me les mets tous avec un compte, ceux qui
 * ont accès à la formation sur LearnyBox, et tu me mets déjà les lignes ». Un
 * compte par membre LearnyBox actif sans compte, formation ET journal ouverts
 * (le coach ferme ce qu il veut d un interrupteur), SANS mail : ils seront
 * prevenus au moment choisi, par « Mail » sur leur ligne ou par la bascule.
 * ⚠️ La progression LearnyBox est reportee une fois a la fin, pour tous.
 * ⛔ Les inactifs LearnyBox ne sont pas crees sauf demande explicite.
 */
async function creerManquants(sb, corps, coach) {
  const inclureInactifs = corps.inclure_inactifs === true;
  const comptes = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw httpError(500, `liste des comptes illisible : ${error.message}`);
    comptes.push(...(data?.users || []));
    if (!data?.users || data.users.length < 200) break;
  }
  const emailsAvecCompte = new Set(comptes.map((c) => String(c.email || '').toLowerCase()));
  const { data: lb, error: lbErr } = await sb.from('formation_niveau_learnybox').select('learnybox_id, email, prenom, nom, actif');
  if (lbErr) throw httpError(500, `LearnyBox illisible : ${lbErr.message}`);
  const aCreer = (lb || []).filter((l) => l.email && !emailsAvecCompte.has(String(l.email).toLowerCase()) && (inclureInactifs || l.actif));

  const crees = [], echecs = [];
  for (const l of aCreer) {
    const email = String(l.email).trim().toLowerCase();
    if (!EMAIL.test(email)) { echecs.push({ email: l.email, motif: 'email mal forme' }); continue; }
    const nomComplet = [l.prenom, l.nom].filter(Boolean).join(' ').trim();
    const motDePasse = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
    const { data: cree, error: creeErr } = await sb.auth.admin.createUser({
      email, password: motDePasse, email_confirm: true, user_metadata: { name: nomComplet },
    });
    if (creeErr) { echecs.push({ email, motif: creeErr.message }); continue; }
    const uid = cree.user.id;
    const { error: pubErr } = await sb.from('users')
      .upsert({ uuid: uid, email, name: nomComplet, role: 'student', status: 'active' }, { onConflict: 'uuid' });
    if (pubErr) console.error('[MEMBRES] ⚠️ profil public non ecrit pour', email, ':', pubErr.message);
    /**
     * ⚠️ FORMATION ET JOURNAL OUVERTS A LA CREATION. Arbitrage de Nadir du
     * 16/10 : « on ouvre le journal a tous ». Il remplace celui du 15/10
     * (journal ferme jusqu au chapitre 5.10), qui avait laisse 21 des 22
     * comptes crees sans journal. Le coach ferme d un interrupteur.
     */
    const { error: accErr } = await sb.from('acces_membre')
      .upsert({ user_id: uid, formation_actif: true, journal_actif: true, communaute_actif: true, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (accErr) { echecs.push({ email, motif: `droits non ecrits : ${accErr.message}` }); continue; }
    crees.push({ email, user_id: uid });
  }
  let progression = null;
  if (crees.length) {
    const { data: r, error: rErr } = await sb.rpc('appliquer_progression_learnybox');
    if (rErr) console.error('[MEMBRES] ⚠️ progression LearnyBox non appliquee :', rErr.message);
    else progression = Array.isArray(r) ? r[0] : r;
  }
  console.log(`[MEMBRES] ✅ ${crees.length} compte(s) cree(s) sans mail par ${coach.email}, ${echecs.length} echec(s)`);
  return { a_creer: aCreer.length, crees, echecs, progression };
}

/* ══ RENVOYER LE MAIL ══════════════════════════════════════════════════════ */
async function renvoyerMail(sb, corps, coach, origine) {
  const cible = String(corps.user_id || '').trim();
  if (!UUID.test(cible)) throw httpError(400, 'user_id absent ou mal forme');
  const { data, error } = await sb.auth.admin.getUserById(cible);
  if (error || !data?.user?.email) throw httpError(404, 'compte introuvable');
  const email = data.user.email;
  // ⛔ ENVOI GROUPE DE LA BASCULE : `une_seule_fois` refuse un second mail de
  // premiere connexion deja parti sans erreur. Le bouton « Mail » d une ligne,
  // lui, ne le passe pas : renvoyer a la main reste toujours possible.
  if (corps.une_seule_fois === true) {
    const { data: deja, error: dErr } = await sb.from('mails_envoyes').select('id').eq('user_id', cible).eq('type', 'premiere_connexion').is('erreur', null).limit(1);
    if (dErr) throw httpError(500, `journal des mails illisible : ${dErr.message}`);
    if (deja && deja.length) throw httpError(409, 'mail de premiere connexion deja envoye a ce membre');
  }
  const { data: p } = await sb.from('users').select('name').eq('uuid', cible).maybeSingle();
  const prenom = String((p && p.name) || (data.user.user_metadata && data.user.user_metadata.name) || '').split(' ')[0];
  const { data: lb } = await sb.from('formation_niveau_learnybox').select('learnybox_id').ilike('email', email).limit(1);
  const lien = await lienDeConnexion(sb, email, origine);
  const { sujet, html, attachments } = mailPremiereConnexion({ prenom, lien, origine, learnybox: !!(lb && lb.length) });
  let id;
  try {
    id = await envoyerMail({ to: email, sujet, html, attachments });
    await journaliserMail(sb, { user_id: cible, email, type: 'premiere_connexion', sujet, fournisseur_id: id, envoye_par: coach.email });
    await copierMailAcces({ to: email, sujet, html, attachments, lien, id });
  } catch (e) {
    await journaliserMail(sb, { user_id: cible, email, type: 'premiere_connexion', sujet, envoye_par: coach.email, erreur: e.message });
    throw e;
  }
  console.log(`[MEMBRES] ✅ mail de connexion renvoye a ${email} par ${coach.email}`);
  return { user_id: cible, email, mail_id: id };
}

/* ══ UN MOT DE PASSE PROVISOIRE, POSE PAR LE COACH ═════════════════════════
 * Demande de Nadir du 15/10 (cas Philippe, dont le lien de reinitialisation
 * revenait sur la page de connexion) : « lui donner l acces directement avec
 * un mot de passe que moi je definis, et lui changera son mot de passe ».
 * ⚠️ Le mot de passe transite une fois, du coach au serveur, et n est ecrit
 * nulle part : ni journal, ni reponse, ni console. Le coach le transmet par
 * son canal, l eleve le change ensuite dans son espace. Douze caracteres
 * minimum : c est provisoire, pas faible. */
async function motDePasse(sb, corps, coach) {
  const cible = String(corps.user_id || '').trim();
  const mdp = String(corps.mot_de_passe || '');
  if (!UUID.test(cible)) throw httpError(400, 'user_id absent ou mal forme');
  if (mdp.length < 12) throw httpError(400, 'mot de passe provisoire trop court : douze caracteres minimum');
  const { data, error } = await sb.auth.admin.getUserById(cible);
  if (error || !data?.user?.email) throw httpError(404, 'compte introuvable');
  const { error: e2 } = await sb.auth.admin.updateUserById(cible, { password: mdp });
  if (e2) throw httpError(502, `mot de passe non pose : ${e2.message}`);
  await journaliserMail(sb, { user_id: cible, email: data.user.email, type: 'mot_de_passe_provisoire', sujet: 'Mot de passe provisoire pose par le coach (non envoye par mail)', envoye_par: coach.email });
  console.log(`[MEMBRES] ✅ mot de passe provisoire pose pour ${data.user.email} par ${coach.email}`);
  return { user_id: cible, email: data.user.email };
}

/* ══ LA FICHE D UN MEMBRE ══════════════════════════════════════════════════ */
/**
 * Tout ce qu on sait d une personne, en une lecture, pour l ecran « Fiche
 * membre » (demande de Nadir du 15/10, sur le modele de la fiche CRM
 * LearnyBox). Par `user_id` (compte du journal) ou par `email` (membre
 * LearnyBox sans compte). ⚠️ Chaque onglet dit d ou vient sa donnee ; ce qui
 * n est pas encore importe (transactions LearnyBox, sondage de candidature)
 * revient vide avec `source`, jamais invente.
 */
async function fiche(sb, corps) {
  const uid = String(corps.user_id || '').trim();
  let email = String(corps.email || '').trim().toLowerCase();
  if (uid && !UUID.test(uid)) throw httpError(400, 'user_id mal forme');
  if (!uid && !EMAIL.test(email)) throw httpError(400, 'user_id ou email attendu');

  let compte = null;
  if (uid) {
    const { data, error } = await sb.auth.admin.getUserById(uid);
    if (error || !data?.user) throw httpError(404, 'compte introuvable');
    compte = data.user;
    email = String(compte.email || '').toLowerCase();
  }
  const [pub, acces, lbNiveau, lbProfil, mails, sigF] = await Promise.all([
    uid ? sb.from('users').select('uuid, name, email, role, status, created_at, legal_accepted_at').eq('uuid', uid).maybeSingle() : Promise.resolve({ data: null }),
    uid ? sb.from('acces_membre').select('*').eq('user_id', uid).maybeSingle() : Promise.resolve({ data: null }),
    sb.from('formation_niveau_learnybox').select('*').ilike('email', email).limit(1),
    sb.from('membres_profil_learnybox').select('*').ilike('email', email).limit(1),
    sb.from('mails_envoyes').select('type, sujet, envoye_le, erreur, envoye_par, fournisseur, fournisseur_id, reference').ilike('email', email).order('envoye_le', { ascending: false }).limit(100),
    sb.from('membres_signalements').select('type, note, montant, depuis, reference_email, cree_par, created_at').ilike('email', email).order('created_at', { ascending: false }),
  ]);
  for (const r of [pub, acces, lbNiveau, lbProfil, mails, sigF]) if (r.error) throw httpError(500, `lecture impossible : ${r.error.message}`);
  /**
   * ⚠️ LES TRANSACTIONS SE CHERCHENT PAR EMAIL ET PAR IDENTIFIANT LEARNYBOX.
   * Mesure a l import du 15/10 : une transaction porte « flyinh.gwen », la
   * membre s appelle « flying.gwen » ; l identifiant LearnyBox est le meme.
   * Par l email seul, sa fiche n aurait montre aucun paiement, sans erreur.
   */
  const idLb = lbNiveau.data && lbNiveau.data[0] ? lbNiveau.data[0].learnybox_id : null;
  const filtreTx = idLb ? `email.ilike.${email},learnybox_id.eq.${idLb}` : `email.ilike.${email}`;
  const transactions = await sb.from('membres_transactions').select('*').or(filtreTx).order('date_transaction', { ascending: false }).limit(100);
  if (transactions.error) throw httpError(500, `lecture impossible : ${transactions.error.message}`);

  let formation = { progression: [], quiz: [], notes: 0, parcours_vu_le: null };
  let journal = { trades: 0, dernier_trade: null, entrees: 0, derniere_entree: null, comptes: 0 };
  let activites = [];
  if (uid) {
    const [prog, quiz, notes, vu, trades, entrees, comptes] = await Promise.all([
      sb.from('formation_progression').select('lecon_id, vue, progress_seconds, secondes_vues, last_watched_at').eq('user_id', uid),
      sb.from('formation_quiz_resultats').select('module_cle, score, total, reussi, reponses, created_at').eq('user_id', uid).order('created_at', { ascending: false }),
      sb.from('formation_notes').select('lecon_id, updated_at').eq('user_id', uid),
      sb.from('formation_parcours_vu').select('vue_le').eq('user_id', uid).maybeSingle(),
      sb.from('trades').select('id, trade_date, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(2000),
      sb.from('journal_entries').select('id, entry_date, created_at').eq('user_id', uid).order('entry_date', { ascending: false }).limit(2000),
      sb.from('accounts').select('id, name, active').eq('user_id', uid),
    ]);
    for (const r of [prog, quiz, notes, vu, trades, entrees, comptes]) if (r.error) throw httpError(500, `lecture impossible : ${r.error.message}`);
    formation = {
      progression: prog.data || [],
      quiz: quiz.data || [],
      notes: (notes.data || []).length,
      parcours_vu_le: vu.data ? vu.data.vue_le : null,
    };
    journal = {
      trades: (trades.data || []).length,
      dernier_trade: trades.data && trades.data[0] ? (trades.data[0].trade_date || trades.data[0].created_at) : null,
      entrees: (entrees.data || []).length,
      derniere_entree: entrees.data && entrees.data[0] ? entrees.data[0].entry_date : null,
      comptes: (comptes.data || []).filter((c) => c.active !== false).length,
    };
    /**
     * ⚠️ LES ACTIVITES : une ligne par evenement date, toutes sources
     * confondues, les plus recentes d abord. Chapitres vus, quiz, notes,
     * trades (par jour), entrees de journal, mails, connexions.
     */
    for (const p of formation.progression) if (p.vue && p.last_watched_at) activites.push({ quand: p.last_watched_at, type: 'chapitre', detail: p.lecon_id });
    for (const q of formation.quiz) activites.push({ quand: q.created_at, type: 'quiz', detail: `Module ${q.module_cle} : ${q.score} / ${q.total}${q.reussi ? ', réussi' : ''}` });
    for (const n of notes.data || []) activites.push({ quand: n.updated_at, type: 'note', detail: n.lecon_id });
    const joursTrades = new Map();
    for (const t of trades.data || []) { const j = String(t.trade_date || t.created_at || '').slice(0, 10); if (j) joursTrades.set(j, (joursTrades.get(j) || 0) + 1); }
    for (const [j, n] of joursTrades) activites.push({ quand: `${j}T12:00:00Z`, type: 'trades', detail: `${n} trade${n > 1 ? 's' : ''}` });
    for (const e of entrees.data || []) activites.push({ quand: `${e.entry_date}T12:00:00Z`, type: 'journal', detail: 'Entrée de journal' });
    if (compte && compte.last_sign_in_at) activites.push({ quand: compte.last_sign_in_at, type: 'connexion', detail: 'Dernière connexion' });
    if (compte && compte.created_at) activites.push({ quand: compte.created_at, type: 'compte', detail: 'Compte créé' });
  }
  for (const m of mails.data || []) activites.push({ quand: m.envoye_le, type: 'mail', detail: m.sujet + (m.erreur ? ' (échec)' : '') });
  for (const t of transactions.data || []) if (t.date_transaction) activites.push({ quand: t.date_transaction, type: 'transaction', detail: `${t.produit || ''} ${t.montant != null ? `${t.montant} ${t.devise || 'EUR'}` : ''}`.trim() });
  const lbN = lbNiveau.data && lbNiveau.data[0];
  if (lbN && lbN.inscrit_le) activites.push({ quand: lbN.inscrit_le, type: 'learnybox', detail: 'Inscription LearnyBox' });
  activites.sort((a, b) => String(b.quand).localeCompare(String(a.quand)));

  /**
   * ⚠️ LA FICHE DU TABLEUR, TOUTES SES COLONNES, et l XP par module (21/10).
   * Le tableur est cherche par l adresse du compte puis par celle de LearnyBox :
   * un membre peut figurer dans le tableur sous l une ou l autre.
   */
  let tableur = null;
  try {
    const tab = await tableurParEmail();
    const t = tab.parEmail.get(email) || (lbN && lbN.email ? tab.parEmail.get(String(lbN.email).toLowerCase()) : null);
    tableur = { lu: true, colonnes: tab.colonnes, ligne: t || null };
  } catch (e) {
    console.error('[MEMBRES] ⚠️ tableur illisible pour la fiche :', e.message);
    tableur = { lu: false, erreur: e.message, colonnes: [], ligne: null };
  }
  let xp = null;
  if (uid) {
    try {
      const vuesF = new Set(formation.progression.filter((p) => p.vue).map((p) => p.lecon_id));
      const quizF = new Set(formation.quiz.filter((q) => q.reussi).map((q) => String(q.module_cle)));
      await contenuAJour(sb);
      xp = { ...xpDetail(vuesF, quizF), max: xpMaximum() };
    } catch (e) { console.error('[MEMBRES] ⚠️ XP de la fiche non calculable :', e.message); }
  }

  /**
   * ⚠️ LA FICHE COMPLÈTE (Nadir, 27/10) : trois sources de plus, lues en parallèle, chacune
   * protégée : une source qui échoue le dit dans la fiche, elle ne la casse pas.
   *  - le dossier du SITE (questionnaires de positionnement, CGV acceptées, affiliation) ;
   *  - le statut Resend des mails (délivré, ouvert…) ;
   *  - l'onglet « Questionnaire » du tableur de Manu (réponses d'avant le site).
   */
  const [dossier, resend, questionnaire] = await Promise.all([
    appelSite('dossier', { email, user_id: uid || null }, { email: 'fiche' }, '/api/crm').catch((e) => ({ erreur: e.message })),
    statutsResend(mails.data || [], RESEND_API_KEY).catch(() => new Map()),
    questionnaireTableur(email).catch((e) => ({ lu: false, erreur: e.message })),
  ]);
  const mailsAvecStatut = (mails.data || []).map((m) => { const st = m.fournisseur_id ? resend.get(m.fournisseur_id) : null; return { ...m, resend: st || null }; });
  // La certification : le premier passage réussi du module 10 (quiz réussi = module terminé).
  const certQuiz = formation.quiz.filter((q) => String(q.module_cle) === '10' && q.reussi).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0] || null;
  const certification = certQuiz ? { le: certQuiz.created_at, score: certQuiz.score, total: certQuiz.total, mail_envoye: mailsAvecStatut.some((m) => m.type === 'quiz_resultat' && /^Tu es certifié/.test(m.sujet || '')) } : null;

  return {
    tableur,
    xp,
    dossier,
    questionnaire,
    certification,
    compte: compte ? { user_id: compte.id, email: compte.email, cree_le: compte.created_at, derniere_connexion: compte.last_sign_in_at, confirme: !!compte.email_confirmed_at } : null,
    profil: pub.data || null,
    acces: acces.data || null,
    learnybox: lbN || null,
    learnybox_profil: (lbProfil.data && lbProfil.data[0]) || null,
    formation,
    journal,
    mails: mailsAvecStatut,
    transactions: { lignes: transactions.data || [], source: 'learnybox', importe: (transactions.data || []).length > 0 },
    activites: activites.slice(0, 300),
    signalements: sigF.data || [],
  };
}

/* ══ LE BACK-OFFICE : LES LECTURES AGREGEES (15/10) ════════════════════════
 * ⚠️ Dans CE fichier et pas dans un api/coach/back-office.js : le plan Hobby de
 * Vercel plafonne a 12 fonctions par deploiement, et la treizieme a fait
 * echouer le build du 15/10 (« No more than 12 Serverless Functions »). Une
 * route, plusieurs actions : c est la regle du depot desormais, pour chaque
 * lot coach a venir (offres, CRM, mails).
 *   accueil      les chiffres et series du tableau de bord
 *   ventes       le tableau de bord des ventes, les series mensuelles, les offres
 *   evaluations  toutes les tentatives de quiz, avec le nom de l eleve
 *   progression  la progression chapitre par chapitre de chaque eleve
 *   transactions toutes les transactions valides (page d offre, commandes, factures)
 * Fonctions SQL `security definer` reservees a la cle de service :
 * back_office_accueil, back_office_ventes, back_office_progression_par_eleve. */
async function identites(sb) {
  const comptes = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw httpError(500, `liste des comptes illisible : ${error.message}`);
    comptes.push(...(data?.users || []));
    if (!data?.users || data.users.length < 200) break;
  }
  const { data: pub, error } = await sb.from('users').select('uuid, name, email, role, status');
  if (error) throw httpError(500, `profils illisibles : ${error.message}`);
  const parUuid = new Map((pub || []).map((u) => [u.uuid, u]));
  return new Map(comptes.map((c) => {
    const p = parUuid.get(c.id);
    return [c.id, { user_id: c.id, email: c.email, nom: (p && p.name) || (c.user_metadata && c.user_metadata.name) || '', role: (p && p.role) || 'student', statut: (p && p.status) || 'sans_profil' }];
  }));
}

async function boAccueil(sb) {
  const { data, error } = await sb.rpc('back_office_accueil');
  if (error) throw httpError(500, `accueil illisible : ${error.message}`);
  return data;
}

async function boVentes(sb) {
  const { data, error } = await sb.rpc('back_office_ventes');
  if (error) throw httpError(500, `ventes illisibles : ${error.message}`);
  return data;
}

async function boTransactions(sb) {
  const { data, error } = await sb.from('membres_transactions').select('*').order('date_transaction', { ascending: false }).limit(5000);
  if (error) throw httpError(500, `transactions illisibles : ${error.message}`);
  if ((data || []).length >= 1000) console.warn('[BACK-OFFICE] ⚠️ membres_transactions depasse 1000 lignes : paginer');
  return data || [];
}

async function boEvaluations(sb) {
  const [{ data, error }, ids] = await Promise.all([
    sb.from('formation_quiz_resultats').select('id, user_id, module_cle, score, total, reussi, reponses, created_at').order('created_at', { ascending: false }).limit(1000),
    identites(sb),
  ]);
  if (error) throw httpError(500, `quiz illisibles : ${error.message}`);
  return (data || []).map((q) => ({ ...q, eleve: ids.get(q.user_id) || { user_id: q.user_id, email: '', nom: '' } }));
}

async function boProgression(sb) {
  const [{ data, error }, ids, acces, certs] = await Promise.all([
    sb.rpc('back_office_progression_par_eleve'),
    identites(sb),
    sb.from('acces_membre').select('user_id, formation_actif, niveau'),
    // ⚠️ La certification (lot du 15/10) : une tentative reussie a l examen
    // final, module_cle '10' dans formation_quiz_resultats. Ce n est pas une
    // lecon vue, la progression par chapitre ne la connait pas.
    sb.from('formation_quiz_resultats').select('user_id, created_at, score, total').eq('module_cle', '10').eq('reussi', true),
  ]);
  if (error) throw httpError(500, `progression illisible : ${error.message}`);
  if (acces.error) throw httpError(500, `droits illisibles : ${acces.error.message}`);
  if (certs.error) throw httpError(500, `certifications illisibles : ${certs.error.message}`);
  const certifieLe = new Map();
  for (const c of certs.data || []) if (!certifieLe.has(c.user_id) || c.created_at < certifieLe.get(c.user_id)) certifieLe.set(c.user_id, c.created_at);
  // Le certificat porte le MEILLEUR score réussi : le même que celui de l'espace élève.
  const certScore = new Map();
  for (const c of certs.data || []) { const m = certScore.get(c.user_id); if (!m || c.score / Math.max(1, c.total) > m.score / Math.max(1, m.total)) certScore.set(c.user_id, { score: c.score, total: c.total }); }
  const parAcces = new Map((acces.data || []).map((a) => [a.user_id, a]));
  const parProg = new Map((data || []).map((p) => [p.user_id, p]));
  // ⛔ Les quiz réussis : depuis le 21/10, un module avec quiz est terminé quand son
  // quiz est réussi (règle unique, formation-donnees.js). Lus par pages : PostgREST
  // rend 1000 lignes au plus, et la table grandira (incident du 15/10).
  const quizParEleve = new Map();
  for (let de = 0; ; de += 1000) {
    const { data: q, error: eq } = await sb.from('formation_quiz_resultats').select('user_id, module_cle').eq('reussi', true).order('id').range(de, de + 999);
    if (eq) throw httpError(500, `quiz illisibles : ${eq.message}`);
    for (const r of q || []) { if (!quizParEleve.has(r.user_id)) quizParEleve.set(r.user_id, new Set()); quizParEleve.get(r.user_id).add(r.module_cle); }
    if (!q || q.length < 1000) break;
  }
  // ⚠️ Tous les eleves, meme sans aucune progression : un diplome se lit aussi
  // par son absence.
  const eleves = [];
  for (const [uid, id] of ids) {
    if (id.role !== 'student' || id.statut === 'revoked') continue;
    const p = parProg.get(uid);
    const a = parAcces.get(uid);
    eleves.push({ ...id, user_id: uid, lecons: (p && p.lecons) || [], derniere: (p && p.derniere) || null, formation: !!(a && a.formation_actif), niveau_coach: (a && a.niveau) || null, certifie_le: certifieLe.get(uid) || null, certifie_score: certScore.get(uid) || null, quiz_reussis: [...(quizParEleve.get(uid) || [])] });
  }
  eleves.sort((x, y) => String(x.nom || x.email).localeCompare(String(y.nom || y.email), 'fr'));
  return eleves;
}



/* ══ LA COMPTABILITE : LE CLASSEUR « BUDGET TRADER 360 · V2 », EN LECTURE SEULE ══
 * Demande de Nadir du 15/10 : le tableur de comptabilite, relie a Qonto par le
 * connecteur de Manu, lu dans le back-office « beaucoup plus ameliore », par
 * onglets. ⛔ LECTURE SEULE, et par le meme compte de service que le tableur
 * membres (GOOGLE_SHEETS_SA_KEY) : il doit etre ajoute en « Lecteur » sur le
 * classeur, sinon Google rend 403 et la route le dit.
 * ⚠️ L identifiant du classeur n est pas un secret (c est l adresse du document)
 * ; une variable d environnement SHEETS_BUDGET_ID peut le remplacer.
 * Le serveur rend les lignes BRUTES de chaque onglet, plus une lecture du
 * grand livre (onglet BUDGET) deja decoupee ; le navigateur fait le reste.
 */
const BUDGET_ID_DEFAUT = '1NgmzippM7Y6Mv8XxG-XdTm-B8r7wMRf_CNRWgNgvevk';
const montant = (v) => {
  if (v == null) return null;
  const t = String(v).replace(/[\u20ac\s\u00a0\u202f]/g, '').replace(/\./g, '').replace(',', '.').replace(/[\u2212\u2013]/g, '-');
  if (t === '' || t === '-') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
const dateIso = (v) => {
  const m = String(v || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};

// Cle stable d un bloc du classeur, a partir de son titre : « PAR PERSONNE / SOCIÉTÉ (lignes
// cochées...) » -> par_personne. Le front s y accroche ; un titre reformule par Manu ne
// casse rien tant que ses premiers mots restent.
function cleBloc(titre) {
  const t = String(titre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (/^SYNTHESE/.test(t)) return 'synthese';
  if (/^FRAIS FIXES/.test(t)) return 'frais_fixes';
  if (/^REMBOURSEMENT GLN/.test(t)) return 'remboursement_gln';
  if (/^COUT PAR PROJET/.test(t)) return 'cout_par_projet';
  if (/^PAR PERSONNE/.test(t)) return 'par_personne';
  if (/^LEGENDE/.test(t)) return 'legende';
  return t.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'bloc';
}

// Les blocs empiles sous une colonne (voir comptabilite()). Pure, testable.
function lireBlocs(L, iEntete, iCol) {
  const cell = (r, i) => (r && i >= 0 && r[i] != null ? String(r[i]).trim() : '');
  const estNote = (r) => r[0].length > 60 && !r.slice(1).some(Boolean);
  // Une ligne « pleine » porte au moins une valeur dans les 40 colonnes a
  // droite de la colonne lue : la ligne des prenoms de PAR PERSONNE commence
  // par une cellule vide (U59 vide, V59 = Manu), elle fait pourtant partie du bloc.
  const plein = (r) => Array.from({ length: 40 }, (_, d) => cell(r, iCol + d)).some(Boolean);
  const blocs = [];
  const fin = Math.min(L.length, iEntete + 300);
  let i = iEntete;
  while (i < fin) {
    if (!cell(L[i], iCol)) { i++; continue; }
    const debut = i;
    while (i < fin && plein(L[i])) i++;
    const lignesBloc = L.slice(debut, i);
    // Largeur : jusqu a deux colonnes vides d affilee (une seule colonne vide
    // peut etre un mois sans charge ; trois colonnes vides separent les blocs
    // IS et VEHICULE de la SYNTHESE).
    let larg = 1, vides = 0;
    for (let d = 1; d < 40 && vides < 2; d++) { if (lignesBloc.some((r) => cell(r, iCol + d))) { larg = d + 1; vides = 0; } else vides++; }
    const grille = lignesBloc.map((r) => Array.from({ length: larg }, (_, d) => cell(r, iCol + d))).filter((r) => r.some(Boolean));
    const titre = grille[0][0];
    const corps = grille.slice(1);
    blocs.push({ titre, cle: cleBloc(titre), lignes: corps.filter((r) => !estNote(r)), notes: corps.filter(estNote).map((r) => r[0]) });
  }
  return blocs;
}

async function comptabilite() {
  const sheets = getSheetsClient();
  const spreadsheetId = process.env.SHEETS_BUDGET_ID || BUDGET_ID_DEFAUT;
  let meta;
  try {
    meta = await sheets.spreadsheets.get({ spreadsheetId, fields: 'properties.title,sheets.properties(title,sheetId,index,hidden)' });
  } catch (e) {
    const code = e?.code || e?.response?.status;
    if (code === 403 || code === 404) throw httpError(502, `Google refuse la lecture du classeur (${code}) : le compte de service doit être ajouté en Lecteur sur le classeur BUDGET.`);
    throw httpError(502, `classeur illisible : ${e.message}`);
  }
  const onglets = (meta.data.sheets || []).filter((o) => !o.properties.hidden).map((o) => o.properties);
  const batch = await sheets.spreadsheets.values.batchGet({
    spreadsheetId, ranges: onglets.map((o) => `'${o.title.replace(/'/g, "''")}'!A1:AZ2000`), valueRenderOption: 'FORMATTED_VALUE',
  });
  const feuilles = (batch.data.valueRanges || []).map((vr, i) => ({ titre: onglets[i].title, gid: onglets[i].sheetId, lignes: vr.values || [] }));

  // Le grand livre : onglet BUDGET, de la ligne d en-tete « DATE » jusqu a la
  // derniere ligne datee. Les blocs de droite (SYNTHESE, IS, VEHICULE) sont lus
  // a part, par leur en-tete, sans supposer leur colonne.
  const budget = feuilles.find((f) => /^budget$/i.test(f.titre)) || feuilles[0];
  let livre = [], synthese = [], is = [], vehicule = { entete: [], lignes: [] }, maj = '', blocs = [];
  if (budget) {
    const L = budget.lignes;
    maj = String((L[1] && L[1][0]) || '');
    const iEntete = L.findIndex((r) => String(r[0] || '').trim().toUpperCase() === 'DATE');
    if (iEntete >= 0) {
      const entete = L[iEntete].map((c) => String(c || '').trim());
      const col = (nom) => entete.findIndex((e) => e.toUpperCase() === nom);
      const C = { date: col('DATE'), designation: col('DÉSIGNATION'), categorie: col('CATÉGORIE'), projet: col('PROJET'), via: col('PAYÉ VIA'), entree: col('ENTRÉE TTC'), depense: col('DÉPENSE TTC'), tvaCollectee: col('TVA COLLECTÉE'), tvaFacture: col('TVA SUR FACTURE'), tvaRecup: col('TVA RÉCUPÉRABLE ?'), tvaRecuperee: col('TVA RÉCUPÉRÉE'), man: col('MAN'), nad: col('NAD'), gui: col('GUI'), sie: col('SIE'), rembGln: col('REMB GLN'), justificatif: col('JUSTIFICATIF'), remarque: col('REMARQUE'), mois: col('MOIS'), idQonto: col('ID QONTO') };
      const cell = (r, i) => (i >= 0 && r[i] != null ? String(r[i]).trim() : '');
      for (const r of L.slice(iEntete + 1)) {
        const d = cell(r, C.date);
        if (!dateIso(d)) continue;
        livre.push({
          date: dateIso(d), designation: cell(r, C.designation), categorie: cell(r, C.categorie), projet: cell(r, C.projet), via: cell(r, C.via),
          entree: montant(cell(r, C.entree)), depense: montant(cell(r, C.depense)),
          tva_collectee: montant(cell(r, C.tvaCollectee)), tva_facture: montant(cell(r, C.tvaFacture)), tva_recuperable: cell(r, C.tvaRecup), tva_recuperee: montant(cell(r, C.tvaRecuperee)),
          man: !!cell(r, C.man), nad: !!cell(r, C.nad), gui: !!cell(r, C.gui), sie: !!cell(r, C.sie), remb_gln: cell(r, C.rembGln),
          justificatif: cell(r, C.justificatif), remarque: cell(r, C.remarque), mois: cell(r, C.mois), id_qonto: cell(r, C.idQonto),
        });
      }
      // Les blocs de droite. Sous la colonne SYNTHESE, Manu empile plusieurs
      // tableaux separes par une ligne vide : SYNTHESE, FRAIS FIXES PAR MOIS,
      // REMBOURSEMENT GLN, COUT PAR PROJET, PAR PERSONNE / SOCIETE, LEGENDE...
      // (releve du 15/10). Ils sont la source de verite : on les lit tous,
      // tels quels, sans en recalculer un seul. Un bloc = les lignes
      // contigues non vides de cette colonne ; sa largeur = les colonnes
      // contigues qui portent au moins une valeur dans le bloc (les blocs
      // IS et VEHICULE, plus a droite et separes par une colonne vide,
      // restent a part). La premiere ligne est le titre.
      const iSyn = entete.findIndex((e) => e.toUpperCase() === 'SYNTHÈSE');
      if (iSyn >= 0) {
        blocs = lireBlocs(L, iEntete, iSyn);
        const syn = blocs.find((b) => b.cle === 'synthese');
        if (syn) synthese = syn.lignes.map((r) => ({ libelle: r[0], valeur: r[1] || '', nombre: montant(r[1] || '') }));
      }
      const iIs = entete.findIndex((e) => /^IS ESTIMÉ/i.test(e));
      if (iIs >= 0) for (const r of L.slice(iEntete + 1, iEntete + 30)) { const k = cell(r, iIs); const v = [1, 2, 3, 4].map((d) => cell(r, iIs + d)).filter((x) => x && x !== k).pop() || ''; if (k && v && !/^Taux PME/i.test(k)) is.push({ libelle: k, valeur: v, nombre: montant(v) }); else if (/^Taux PME/i.test(k) && !is.some((x) => x.note)) is.push({ note: k }); }
      const iVe = entete.findIndex((e) => /^AMORTISSEMENT/i.test(e));
      if (iVe >= 0) {
        vehicule.titre = entete[iVe];
        const bloc = L.slice(iEntete + 1, iEntete + 30).map((r) => r.slice(iVe, iVe + 8).map((c) => String(c || '').trim()));
        vehicule.lignes = bloc.filter((r) => r.some(Boolean));
      }
    }
  }
  return { titre: meta.data.properties.title, maj, onglets: feuilles.map((f) => ({ titre: f.titre, gid: f.gid, lignes: f.lignes, nb: f.lignes.length })), livre, synthese, blocs, is, vehicule, lu_le: new Date().toISOString() };
}

/* ══ HANDLER ═══════════════════════════════════════════════════════════════ */
export default async function handler(req, res) {
  /**
   * ⚠️ LE CRON DU MENAGE (21/10) : chaque soir, les membres sortent de la liste
   * PROSPECTS. GET + `Authorization: Bearer CRON_SECRET`, ce qu envoie Vercel.
   * ⛔ Une route, plusieurs actions : plan Hobby, 12 fonctions, toutes prises.
   */
  if (req.method === 'GET' && String(req.query?.action || '') === 'menage_prospects') {
    const fourni = Buffer.from(String(req.headers.authorization || '').replace(/^Bearer /, ''));
    const attendu = Buffer.from(String(process.env.CRON_SECRET || ''));
    if (!attendu.length || fourni.length !== attendu.length || !crypto.timingSafeEqual(fourni, attendu)) {
      return res.status(401).json({ ok: false, motif: 'secret de cron absent ou faux' });
    }
    try {
      const r = await retirerMembresDesProspects({ appliquer: true });
      return res.status(200).json({ ok: true, retires: r.retires.length, prospects: r.prospects, membres: r.membres });
    } catch (e) {
      console.error('[PROSPECTS] ⛔ ménage non fait :', e.message);
      return res.status(500).json({ ok: false, motif: e.message });
    }
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, motif: 'POST attendu' });
  }
  // ⛔ LES SEULES ACTIONS OUVERTES À UN ÉLÈVE : le mail de son propre résultat de quiz,
  // son propre lien d'affiliation (mon_affiliation), et la suite de son abonnement (mon_abonnement).
  // Tout le reste de la route exige un coach (requireCoach, ci-dessous).
  {
    let c0 = {};
    try { c0 = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); } catch { c0 = {}; }
    // Le webhook Stripe du site : ni élève ni coach, la clé partagée seule.
    if (c0.action === 'commande_payee') {
      if (!cleBackofficeOk(req)) return res.status(401).json({ ok: false, motif: 'clé absente ou fausse' });
      try {
        const r = await commandePayee(getServiceClient(), c0, origineDe(req));
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'commande_payee', resultat: r });
      } catch (e) {
        console.error('[OFFRES] commande_payee :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    if (c0.action === 'acces_impaye') {
      if (!cleBackofficeOk(req)) return res.status(401).json({ ok: false, motif: 'clé absente ou fausse' });
      try {
        const r = await accesImpaye(getServiceClient(), c0);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'acces_impaye', resultat: r });
      } catch (e) {
        console.error('[IMPAYES] acces_impaye :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    if (c0.action === 'abonnement_fin') {
      if (!cleBackofficeOk(req)) return res.status(401).json({ ok: false, motif: 'clé absente ou fausse' });
      try {
        const r = await abonnementFin(getServiceClient(), c0);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'abonnement_fin', resultat: r });
      } catch (e) {
        console.error('[FIN-ABONNEMENT] abonnement_fin :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    if (c0.action === 'lever_retractation') {
      try {
        const r = await leverRetractation(getServiceClient(), req, c0);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'lever_retractation', resultat: r });
      } catch (e) {
        console.error('[LEVEE] lever_retractation :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    // Le texte à signer, tel que la base le gardera : aucune seconde copie dans l écran.
    if (c0.action === 'texte_levee') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ok: true, action: 'texte_levee', resultat: { ...TEXTE_LEVEE, effets: EFFETS_LEVEE, version: VERSION_LEVEE } });
    }
    if (c0.action === 'mon_abonnement') {
      try {
        const r = await monAbonnement(getServiceClient(), req, c0);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'mon_abonnement', resultat: r });
      } catch (e) {
        console.error('[ABONNEMENT] mon_abonnement :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    if (c0.action === 'ambassadeurs_presence') {
      if (!cleBackofficeOk(req)) return res.status(401).json({ ok: false, motif: 'clé absente ou fausse' });
      try {
        const r = await presenceAmbassadeurs(getServiceClient(), c0);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'ambassadeurs_presence', resultat: r });
      } catch (e) {
        console.error('[AMBASSADEUR] ambassadeurs_presence :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    if (Object.hasOwn(ESPACE_AMBASSADEUR, c0.action || '')) {
      try {
        const r = await espaceAmbassadeur(getServiceClient(), req, c0);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: c0.action, resultat: r });
      } catch (e) {
        console.error(`[AMBASSADEUR] ${c0.action} :`, e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    if (c0.action === 'mon_affiliation') {
      try {
        const r = await monAffiliation(getServiceClient(), req);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'mon_affiliation', resultat: r });
      } catch (e) {
        console.error('[AFFILIATION] mon_affiliation :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    // Les codes partenaires des prop firms, pour l Accueil de l application (01/12/2026).
    // ⚠️ Lus dans api/_lib/partenaires.js, la liste du brief : aucune troisième copie côté client.
    // Information publique (elle part dans le brief des prospects), d où l absence de contrôle.
    // Le calendrier économique du jour (01/12/2026, demande de Nadir), pour l Accueil.
    // Source : le flux public de Forex Factory (nfs.faireconomy.media), la semaine en cours.
    // ⚠️ Gardé 30 min en mémoire : le flux limite les appels répétés, et cent membres qui ouvrent
    // l Accueil à 15 h ne doivent pas faire cent requêtes. USD seul (les élèves tradent le NQ),
    // impact fort et moyen. Une panne du flux rend une liste vide marquée `indisponible`.
    if (c0.action === 'calendrier_eco') {
      try {
        const r = await calendrierEco(c0.periode === 'semaine' ? 'semaine' : 'jour');
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'calendrier_eco', resultat: r });
      } catch (e) {
        console.error('[CALENDRIER ÉCO] :', e.message);
        return res.status(200).json({ ok: true, action: 'calendrier_eco', resultat: { indisponible: true, evenements: [] } });
      }
    }
    // Le brief du jour LU DANS L APPLICATION (Nadir, 02/12) : on reprend le courriel archivé sur le
    // site (trader360.fr/brief/AAAA-MM-JJ, bloc #courriel), sans l habillage du site. Public, comme l archive.
    if (c0.action === 'briefs_liste') {
      res.setHeader('Cache-Control', 'no-store');
      try { return res.status(200).json({ ok: true, action: 'briefs_liste', resultat: await briefsListe() }); }
      catch (e) { console.error('[BRIEFS LISTE] :', e.message); return res.status(200).json({ ok: true, action: 'briefs_liste', resultat: [] }); }
    }
    if (c0.action === 'brief_du_jour') {
      try {
        const r = await briefDuJour(String(c0.jour || ''));
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'brief_du_jour', resultat: r });
      } catch (e) {
        console.error('[BRIEF APP] :', e.message);
        return res.status(200).json({ ok: true, action: 'brief_du_jour', resultat: { indisponible: true } });
      }
    }
    // Le classement du salon Podiums : la note des membres, celle du podium du samedi. Réservé aux membres de la communauté.
    if (c0.action === 'podium_tableur') {
      try {
        const r = await podiumTableur(getServiceClient(), req);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'podium_tableur', resultat: r });
      } catch (e) {
        console.error('[PODIUM] tableur :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
    if (c0.action === 'codes_partenaires') {
      res.setHeader('Cache-Control', 'public, max-age=600');
      return res.status(200).json({ ok: true, action: 'codes_partenaires', resultat: {
        releves_le: REMISES_RELEVEES_LE,
        partenaires: PARTENAIRES.filter((p) => p.code || p.lien).map((p) => ({ nom: p.nom, code: p.code, lien: p.lien || null, url: p.url, principal: !!p.principal, offres: p.offres })),
      } });
    }
    if (c0.action === 'mail_quiz') {
      try {
        const r = await mailQuizEleve(getServiceClient(), req, origineDe(req));
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ ok: true, action: 'mail_quiz', resultat: r });
      } catch (e) {
        console.error('[MAILS MEMBRES] mail_quiz :', e.message);
        return res.status(e?.statusCode || e?.status || 500).json({ ok: false, motif: e.message });
      }
    }
  }
  let coach;
  try {
    coach = await requireCoach(req);
  } catch (e) {
    return res.status(e?.statusCode || e?.status || 401).json({ ok: false, motif: e?.message || 'non autorise' });
  }
  const corps = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const action = String(corps.action || '').trim();
  const sb = getServiceClient();
  const origine = origineDe(req);
  try {
    let resultat;
    if (action === 'lister') resultat = await lister(sb);
    else if (action === 'droits') resultat = await droits(sb, corps, coach);
    else if (action === 'niveau') resultat = await niveau(sb, corps, coach);
    else if (action === 'creer') resultat = await creer(sb, corps, coach, origine);
    else if (action === 'renvoyer_mail') resultat = await renvoyerMail(sb, corps, coach, origine);
    else if (action === 'annonce') resultat = await annonce(sb, corps, coach, origine);
    else if (action === 'tunnels') resultat = await tunnels(corps, coach);
    else if (action === 'offres') resultat = await offresSite(sb, corps, coach, origine);
    else if (action === 'campagnes') resultat = await campagnes(sb, corps, coach);
    else if (action === 'crm') resultat = await crm(sb, corps, { brevoOk, httpError });
    else if (action === 'affiliation') resultat = await affiliation(sb, corps, coach);
    else if (action === 'leads') resultat = await leads(sb, corps, coach);
    else if (action === 'mail_certification') resultat = await mailCertification(sb, corps, coach, origine);
    else if (action === 'mails_membres') resultat = await mailsMembres(sb, corps, coach, origine);
    else if (action === 'mot_de_passe') resultat = await motDePasse(sb, corps, coach);
    else if (action === 'creer_manquants') resultat = await creerManquants(sb, corps, coach);
    else if (action === 'fiche') resultat = await fiche(sb, corps);
    else if (action === 'accueil') resultat = await boAccueil(sb);
    else if (action === 'ventes') resultat = await boVentes(sb);
    else if (action === 'evaluations') resultat = await boEvaluations(sb);
    else if (action === 'nouvelle_note') resultat = await nouvellesNotes(sb);
    else if (action === 'formation') resultat = await formationContenu(sb, corps, coach, { hote: String(req.headers?.host || ''), httpError });
    else if (action === 'progression') resultat = await boProgression(sb);
    else if (action === 'transactions') resultat = await boTransactions(sb);
    else if (action === 'comptabilite') resultat = await comptabilite();
    // Essai du nouveau barème (GO de Manu du 27/12/2026, préversion seulement). Lecture seule.
    else return res.status(400).json({ ok: false, motif: 'action inconnue' });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ ok: true, action, resultat });
  } catch (e) {
    const code = e?.statusCode || e?.status || 500;
    if (code >= 500) console.error('[MEMBRES] ⚠️', action, e?.message || e);
    return res.status(code).json({ ok: false, motif: e?.message || 'erreur' });
  }
}
