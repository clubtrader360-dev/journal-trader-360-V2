/* L ACCUEIL DE L APPLICATION TRADER 360 (01/12/2026).
 *
 * Reprise de la maquette `maquettes/app-accueil-ordinateur.html` (27/11), carte par carte,
 * branchée sur les VRAIES données. Une carte sans source réelle n est pas affichée avec des
 * chiffres inventés : elle est retirée (et listée dans le compte rendu à Nadir).
 *
 *   Maquette                         Source réelle
 *   ─────────────────────────────    ───────────────────────────────────────────────
 *   Bandeau « Live aujourd hui »     rpc live_courant (la même que la page Live)
 *   Bonjour + phrase du jour         réponses des coachs à mes questions, live du jour
 *   Checklist d avant séance         checklist_validations du jour (9 points)
 *   Code d affiliation               /api/coach/membres  action mon_affiliation
 *   Codes promo prop firms           /api/coach/membres  action codes_partenaires (liste du brief)
 *   4 chiffres                       trades (semaine), is_methode, formation_progression, journal_entries
 *   Résumé de la dernière séance     dernier fil du salon Résultats + dernier replay
 *   Tes questions                    communaute_messages (salon questions, les miennes)
 *   Tes derniers trades              trades + jours « no trade » du journal
 *   Prochain live + compte à rebours rpc live_courant ; rappel = fichier agenda (.ics)
 *   Mon compte prop firm             accounts actifs + somme des trades
 *   Salons                           communaute_messages (dernier message par salon) + non-lus
 *   À surveiller aujourd hui         /api/coach/membres  action calendrier_eco (Forex Factory, USD, fort et moyen)
 *   Planning de la semaine           lives programmés (back-office Lives) + salon Planning et événements
 *
 * ⚠️ PROFILS : l accompagnement (journal, communauté, live) et la formation sont deux
 * droits distincts (acces_membre). Un membre « formation seule » (accompagnement terminé)
 * voit un Accueil réduit à la formation et à son lien. Inspirations : Linear (densité
 * calme), Stripe Dashboard (chiffres en mono, un seul accent), Apple Fitness (anneaux de
 * progression lisibles d un coup d œil).
 */
(function () {
  'use strict';

  const PARIS = 'Europe/Paris';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const jourParis = (d) => (d || new Date()).toLocaleDateString('sv-SE', { timeZone: PARIS }); // AAAA-MM-JJ
  const heure = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS }).replace(':', 'h');
  const dateLongue = (d) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PARIS });
  const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const nombre = (n, dec = 0) => Number(n).toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace(/ /g, ' ');
  const signe = (n, dec = 1) => (n > 0 ? '+' : n < 0 ? '−' : '') + nombre(Math.abs(n), dec);
  const initiales = (n) => String(n || '?').split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
  // 04/12, 16h05 (Manu) : la mention « Résultats passés… perte en capital » est retirée de l Accueil.

  // Les petites icônes des blocs de chiffres (trait or, jamais pleines).
  const KI = {
    ck: '<svg class="ac-kpi2__ic ac-kpi2__ic--site" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8.5 12.5 2.5 2.5 5-6"/></svg><span class="ac-kpi2__ic ac-kpi2__ic--app" aria-hidden="true"><svg viewBox="0 0 24 24"><rect class="k-f" x="4" y="4" width="16" height="16" rx="4"/><path class="k-t" d="m8.5 12.5 2.5 2.5 5-6"/></svg></span>',
    trades: '<svg class="ac-kpi2__ic ac-kpi2__ic--site" viewBox="0 0 24 24"><path d="M4 20h16"/><path d="M7 16V10M12 16V6M17 16v-4"/></svg><span class="ac-kpi2__ic ac-kpi2__ic--app" aria-hidden="true"><svg viewBox="0 0 24 24"><rect class="k-f" x="4" y="13" width="4" height="7" rx="1.2"/><rect class="k-p" x="10" y="8" width="4" height="12" rx="1.2"/><rect class="k-f" x="16" y="4" width="4" height="16" rx="1.2"/></svg></span>',
    formation: '<svg class="ac-kpi2__ic ac-kpi2__ic--site" viewBox="0 0 24 24"><path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M7 10v5c2.5 2 7.5 2 10 0v-5"/></svg><span class="ac-kpi2__ic ac-kpi2__ic--app" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="k-p" d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path class="k-f" d="M6.5 11.8v4.4c3.2 2.3 7.8 2.3 11 0v-4.4L12 14.5z"/><path class="k-t" d="M20 10v5"/></svg></span>',
    journal: '<svg class="ac-kpi2__ic ac-kpi2__ic--site" viewBox="0 0 24 24"><path d="M6 3h9l3 3v15H6z"/><path d="M9 10h6M9 14h6M9 18h3"/></svg><span class="ac-kpi2__ic ac-kpi2__ic--app" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="k-f" d="M6 3.5h8.5l4 4V20a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z"/><path class="k-p" d="M14.5 3.5v4h4z"/><path class="k-t" d="M9 12.5h6M9 16h4"/></svg></span>',
    methode: '<svg class="ac-kpi2__ic ac-kpi2__ic--site" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/></svg><span class="ac-kpi2__ic ac-kpi2__ic--app" aria-hidden="true"><svg viewBox="0 0 24 24"><circle class="k-f" cx="12" cy="12" r="8.5"/><circle class="k-o" cx="12" cy="12" r="4.5"/><circle class="k-p" cx="12" cy="12" r="1.8"/></svg></span>',
  };
  /* Le graphe « Évolution P&L et Drawdown » du journal, en petit : mêmes chiffres (publiés par aube.js), P&L cumulé en
     vert, drawdown en rouge, le zéro en pointillés. Moins de deux jours de trading : un tiret. */
  function courbeEvolution() {
    let e = window.T360Evolution;
    if (!e) { try { e = JSON.parse(localStorage.getItem('t360.evolution.' + (window.currentUser && window.currentUser.uuid)) || 'null'); } catch (x) { e = null; } }
    const eq = e && Array.isArray(e.equity) ? e.equity.map(Number) : [], dd = e && Array.isArray(e.drawdown) ? e.drawdown.map(Number) : [];
    if (eq.length < 2 || dd.length !== eq.length || eq.concat(dd).some((v) => !isFinite(v))) return '<span class="ac-evo__vide">—</span>';
    const L = 300, H = 100, M = 5, haut = Math.max(0, ...eq), bas = Math.min(0, ...eq, ...dd), k = haut - bas || 1;
    const X = (i) => i * L / (eq.length - 1), Y = (v) => M + (haut - v) / k * (H - 2 * M);
    // Courbe monotone : elle passe par chaque jour et n invente ni creux ni sommet entre deux.
    const trace = (v) => {
      const n = v.length, h = L / (n - 1), y = v.map(Y), d = y.slice(1).map((q, i) => (q - y[i]) / h);
      const m = y.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
      return y.map((q, i) => i === 0 ? `M0 ${q.toFixed(2)}` : `C${(X(i - 1) + h / 3).toFixed(2)} ${(y[i - 1] + m[i - 1] * h / 3).toFixed(2)} ${(X(i) - h / 3).toFixed(2)} ${(q - m[i] * h / 3).toFixed(2)} ${X(i).toFixed(2)} ${q.toFixed(2)}`).join('');
    };
    const z = Y(0).toFixed(2), a = trace(eq), b = trace(dd), aire = (t) => `${t}L${L} ${z}L0 ${z}Z`;
    return `<svg viewBox="0 0 ${L} ${H}" preserveAspectRatio="none" role="img" aria-label="Évolution du P&amp;L cumulé et du drawdown"><path class="ac-evo__zero" d="M0 ${z}H${L}"/><path class="ac-evo__fp" d="${aire(a)}"/><path class="ac-evo__fd" d="${aire(b)}"/><path class="ac-evo__d" d="${b}"/><path class="ac-evo__p" d="${a}"/></svg>`;
  }
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('t360-evolution', () => document.querySelectorAll('#communauteApp [data-ac-evo]').forEach((el) => { el.innerHTML = courbeEvolution(); }));
  // Question du jour : EN ATTENTE (Manu, 23/12, 16h05), « on le fera peut-être plus tard ». Repasser à true pour la remettre.
  const QUESTION_JOUR = false;
  const I = {
    check: '<svg class="ac-i" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12.5 2.5 2.5 5-6"/></svg>',
    copie: '<svg class="ac-i" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
    play: '<svg class="ac-i" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
    cloche: '<svg class="ac-i" viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    partage: '<svg class="ac-i" viewBox="0 0 24 24"><path d="M4 12v7h16v-7"/><path d="M12 15V3M7 8l5-5 5 5"/></svg>',
    fleche: '<svg class="ac-i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  };

  /** Un appel qui ne casse jamais la page : une carte vide vaut mieux qu un Accueil blanc. */
  const sur = async (p) => { try { const r = await p; return r && r.error ? null : (r && 'data' in r ? r.data : r); } catch (e) { return null; } };

  async function api(action, extra) {
    const c = window.supabaseClient;
    const { data } = await c.auth.getSession();
    const jeton = data && data.session && data.session.access_token;
    const r = await fetch('/api/coach/membres', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify({ action, ...(extra || {}) }) });
    const corps = await r.json().catch(() => ({}));
    // ⛔ `r.ok` ET `corps.ok` : un refus du serveur arrive en 4xx sans lever.
    if (!r.ok || !corps.ok) throw new Error(corps.motif || `réponse ${r.status}`);
    return corps.resultat;
  }

  /* ── Les calculs ─────────────────────────────────────────────────────────── */
  function lundi(d) { const x = new Date(d + 'T12:00:00'); const j = (x.getDay() + 6) % 7; x.setDate(x.getDate() - j); return x.toISOString().slice(0, 10); }
  /** Jours ouvrés d affilée avec le journal rempli, en partant d aujourd hui (ou du dernier jour ouvré). */
  function serie(jours) {
    const set = new Set(jours);
    const ouvre = (d) => { const j = d.getDay(); return j !== 0 && j !== 6; };
    const iso = (d) => d.toISOString().slice(0, 10);
    const precedent = (j) => { const d = new Date(j + 'T12:00:00'); do { d.setDate(d.getDate() - 1); } while (!ouvre(d)); return iso(d); };
    // Départ : aujourd hui s il est rempli, sinon le dernier jour ouvré (la journée n est pas finie).
    const d = new Date(jourParis() + 'T12:00:00');
    while (!ouvre(d)) d.setDate(d.getDate() - 1);
    let j = iso(d);
    if (!set.has(j)) j = precedent(j);
    let n = 0;
    while (set.has(j)) { n++; j = precedent(j); }
    // Record : la plus longue suite de jours ouvrés consécutifs dans l historique chargé.
    let rec = 0, cour = 0, prec = null;
    [...set].filter((x) => ouvre(new Date(x + 'T12:00:00'))).sort().forEach((x) => {
      cour = prec && precedent(x) === prec ? cour + 1 : 1;
      prec = x; rec = Math.max(rec, cour);
    });
    return { n, record: Math.max(rec, n) };
  }

  /** La semaine du planning : lundi → vendredi ; le samedi et le dimanche, la semaine qui vient. */
  function semaineAffichee(decalage) {
    const auj = jourParis();
    const d0 = new Date(auj + 'T12:00:00Z'); const jd = d0.getUTCDay();
    const lun = new Date(d0); lun.setUTCDate(d0.getUTCDate() + (jd === 0 ? 1 : jd === 6 ? 2 : 1 - jd) + 7 * (decalage || 0));
    const jours = [0, 1, 2, 3, 4].map((i) => { const x = new Date(lun); x.setUTCDate(lun.getUTCDate() + i); return x.toISOString().slice(0, 10); });
    const sam = new Date(lun); sam.setUTCDate(lun.getUTCDate() + 6);
    return { jours, apres: sam.toISOString().slice(0, 10), auj };
  }

  /** Les blocs prêts à glisser (réunion du 02/12) : 2 h par défaut, la durée s étire ensuite. */
  const PRESETS = [
    { nom: 'Live Nadir', type: 'live', animateur: 'Nadir', duree: 120 },
    { nom: 'Live Manu', type: 'live', animateur: 'Manu', duree: 120 },
    { nom: 'Coaching', type: 'coaching', animateur: '', duree: 120 },
    { nom: 'Webinaire', type: 'webinaire', animateur: '', duree: 120 },
    { nom: 'Événement', type: 'evenement', animateur: '', duree: 120 },
    // 04/12, 16h32 (Manu) : la journée entière, pas de live (déposée de 8h à 20h, affichée sur tout le jour).
    // Rangés comme un « événement » dont le titre est Vacances ou Férié : aucune modification de la base.
    { nom: 'Vacances', type: 'evenement', titre: 'Vacances', animateur: '', duree: 720, journee: true },
    { nom: 'Férié', type: 'evenement', titre: 'Férié', animateur: '', duree: 720, journee: true },
  ];
  const TITRES_JOURNEE = ['Vacances', 'Férié'];
  const texteOff = (p) => {
    const f = (d) => new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/ 1 /, ' 1er ');
    const nom = p.titre === 'Férié' ? 'Jour férié' : 'Vacances 🎅'; // 18/12 17h24 (Manu) : exceptionnellement, un Père Noël
    return jourParis(new Date(p.debut)) === jourParis(new Date(p.fin)) ? `${nom} le ${f(p.debut)}` : `${nom} du ${f(p.debut)} au ${f(p.fin)}`;
  };
  const estJournee = (x) => x && x.type === 'evenement' && (TITRES_JOURNEE.includes(String(x.titre || '').trim()) || /^(vacances|f[ée]ri[ée])/i.test(String(x.titre || '').trim()));

  /* ── Le chargement ───────────────────────────────────────────────────────── */
  async function charger(ctx) {
    const c = window.supabaseClient;
    const moi = ctx.S.moi;
    const A = window.Acces || {};
    const droitsConnus = !!(A.droits && A.droits());
    const accompagne = ctx.S.coach || !droitsConnus || !!(A.aJournal && A.aJournal());
    const formation = ctx.S.coach || !droitsConnus || !!(A.aFormation && A.aFormation());
    const auj = jourParis();
    const il = (n) => { const d = new Date(auj + 'T12:00:00'); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

    const t = {};
    const taches = [];
    // 04/12, 17h48 (Manu) : l Accueil restait sur « Chargement » à l ouverture de l appli. Une seule
    // requête sans réponse (session encore en cours de rafraîchissement) bloquait toute la page.
    // Chaque requête a maintenant 6 s ; passé ce délai le bloc reste vide et la page s affiche,
    // puis elle se recharge d elle-même (voir afficher).
    const limite = (p) => Promise.race([p, new Promise((_, ko) => setTimeout(() => { t._expire = (t._expire || 0) + 1; ko(new Error('délai')); }, 6000))]);
    const prendre = (cle, p) => taches.push(limite(Promise.resolve(p)).then((v) => { t[cle] = v; }, () => { t[cle] = null; }));

    prendre('affiliation', api('mon_affiliation').catch((e) => { t.affiliationErreur = e.message; return null; }));
    prendre('codes', api('codes_partenaires'));
    prendre('eco', api('calendrier_eco', { periode: 'semaine' }));
    if (formation) {
      prendre('progression', sur(c.from('formation_progression').select('lecon_id, vue, last_watched_at').eq('user_id', moi).order('last_watched_at', { ascending: false, nullsFirst: false }).limit(2000)));
      // 20/12 10h16 (Manu) : certifié = examen final (module 10) réussi ; l Accueil montre alors le badge.
      prendre('certif', sur(c.from('formation_quiz_resultats').select('created_at').eq('user_id', moi).eq('module_cle', '10').eq('reussi', true).limit(1)));
    }
    if (accompagne) {
      prendre('live', sur(c.rpc('live_courant')));
      prendre('checklist', sur(c.from('checklist_validations').select('items_checked, total_items, validated_at').eq('user_id', moi).eq('validation_date', auj).maybeSingle()));
      prendre('trades', sur(c.from('trades').select('id, account_id, trade_date, entry_time, direction, trade_type, type, symbol, instrument, setup, notes, pnl, is_methode, is_hors_methode').eq('user_id', moi).gte('trade_date', il(45)).order('trade_date', { ascending: false }).order('entry_time', { ascending: false }).limit(300)));
      prendre('journal', sur(c.from('journal_entries').select('entry_date, no_trade, content').eq('user_id', moi).gte('entry_date', il(370)).order('entry_date', { ascending: false }).limit(400)));
      prendre('comptes', sur(c.from('accounts').select('id, name, type, initial_balance, max_total_loss, risk_per_trade, active').eq('user_id', moi).eq('active', true)));
      prendre('questions', sur(c.from('communaute_messages').select('id, contenu, created_at').eq('salon_id', 'questions').eq('user_id', moi).is('parent_id', null).eq('supprime', false).order('created_at', { ascending: false }).limit(3)));
      prendre('seance', sur(c.from('communaute_messages').select('id, auteur_nom, contenu, created_at, onglet').eq('salon_id', 'resultats').is('parent_id', null).eq('supprime', false).order('created_at', { ascending: false }).limit(1)));
      const sem = semaineAffichee();
      prendre('creneaux', sur(c.from('planning_creneaux').select('id, debut, fin, type, titre, animateur').gte('debut', new Date(Date.parse(sem.jours[0] + 'T00:00:00Z') - 86400000).toISOString()).lt('debut', new Date(Date.parse(sem.apres + 'T00:00:00Z') + 7 * 86400000).toISOString()).order('debut')));
      // 28/12 (Manu) : l annonce personnelle (son lien à lui). La base ne rend que les siennes, une fois envoyées.
      prendre('perso', sur(c.from('annonces_membre').select('id, titre, texte, bouton, lien').is('lue_le', null).order('envoyee_le', { ascending: false }).limit(1)));
      prendre('annonces', sur(c.from('communaute_messages').select('id, user_id, auteur_nom, contenu, created_at, epingle').eq('salon_id', 'annonces').is('parent_id', null).eq('supprime', false).order('created_at', { ascending: false }).limit(5)));
      // 07/12 (Manu et Nadir) : carré Coaching, récaps fabriqués par la salle live après chaque coaching (le membre ne lit que les siens).
      // 07/12, 15h59 (Manu) : pour l instant, le carré Coaching n est visible que des coachs.
      if (ctx.S.coach) prendre('coaching', sur(c.from('coaching_recaps').select('id, date_seance, resume, consignes').eq('user_uuid', moi).order('date_seance', { ascending: false }).limit(5)));
      // 16/12 19h12 (Manu) : réservation des coachings. Le membre ne lit que les siennes, le coach toutes (RLS).
      // 16/12 19h41 (Manu) : les coachings à réserver ne dépendent pas de la semaine affichée (le prochain peut être dans 3 semaines).
      // 18/12 17h22 (Manu) : pendant les vacances, le prochain live peut être après la fenêtre du planning (ex. le 4 janvier).
      prendre('aVenir', sur(c.from('planning_creneaux').select('id, debut, fin, type, titre, animateur').gt('fin', new Date().toISOString()).order('debut').limit(40)));
      prendre('coachingsAVenir', sur(c.from('planning_creneaux').select('id, debut, fin, type, titre, animateur').eq('type', 'coaching').gt('debut', new Date().toISOString()).order('debut').limit(3)));
      prendre('resas', sur(c.from('coaching_reservations').select('creneau_id, user_id, nom, created_at, annule_le').gte('created_at', new Date(Date.now() - 21 * 86400000).toISOString()).order('created_at').limit(500)));
      // 22/12 (Manu) : question du jour. Déposée chaque matin de bourse dans le Café par la base (source « question »),
      // sans notification. Les réponses sont des réponses à ce message : un seul fil par jour.
      if (QUESTION_JOUR) prendre('questionJour', sur(c.from('communaute_messages').select('id, contenu, created_at').eq('salon_id', 'cafe').eq('source', 'question').eq('supprime', false).gte('created_at', il(1)).order('created_at', { ascending: false }).limit(1)));
      prendre('replay', sur(c.from('replays').select('id, title, replay_date').order('replay_date', { ascending: false }).limit(8)));
      prendre('recents', sur(c.from('communaute_messages').select('salon_id, auteur_nom, contenu, created_at').is('parent_id', null).eq('supprime', false).order('created_at', { ascending: false }).limit(80)));
    }
    // La semaine regardée dans le planning (‹ › du planning), si ce n est pas la semaine courante.
    if (accompagne && ctx.semaine) {
      const sv = semaineAffichee(ctx.semaine);
      prendre('creneauxSemaine', sur(c.from('planning_creneaux').select('id, debut, fin, type, titre, animateur').gte('debut', new Date(Date.parse(sv.jours[0] + 'T00:00:00Z') - 86400000).toISOString()).lt('debut', sv.apres + 'T00:00:00Z').order('debut')));
    }
    // 12/12 (Manu) : case « Planning validé » des coachs. Elle décide de l envoi aux membres le dimanche à 20h.
    if (accompagne && ctx.S.coach) prendre('semValide', sur(c.from('planning_semaines').select('lundi, valide_le, envoye_le').eq('lundi', semaineAffichee(ctx.semaine || 0).jours[0]).maybeSingle()));
    await Promise.all(taches);

    // Deuxième vague : ce qui dépend de la première.
    const suite = [];
    const qs = t.questions || [];
    const seance = (t.seance || [])[0] || null;
    const qj = (t.questionJour || [])[0] || null;
    const parents = qs.map((q) => q.id).concat(seance ? [seance.id] : []).concat(qj ? [qj.id] : []);
    if (parents.length) suite.push(sur(c.from('communaute_messages').select('parent_id, user_id, auteur_nom, auteur_role, created_at, contenu').in('parent_id', parents).eq('supprime', false).order('created_at', { ascending: true })).then((v) => { t.reponses = v || []; }));
    const comptes = t.comptes || [];
    if (comptes.length) suite.push(sur(c.from('trades').select('account_id, pnl').eq('user_id', moi).in('account_id', comptes.map((x) => x.id)).limit(10000)).then((v) => { t.tradesComptes = v || []; }));
    await Promise.all(suite.map((x) => limite(x).catch(() => null)));
    return { t, accompagne, formation, auj };
  }

  /* ── Le rendu ────────────────────────────────────────────────────────────── */
  function rendre(ctx, d) {
    const { t, accompagne, formation, auj } = d;
    const S = ctx.S;
    const live = t.live && (t.live.live || null);
    const liveAuj = live && jourParis(new Date(live.debut)) === auj && live.etat !== 'termine';
    // Mode de secours (08/12) : l état de la salle live peut être ignoré si c est lui qui fait planter.
    const salleG = ctx.sansSalle ? null : window.T360Salle;
    const salle = salleG || {};
    const enDirect = (live && live.etat === 'direct') || !!salle.enDirect;
    let enCours = enDirect;
    // ⚠️ Le prochain live vient d abord de la programmation technique (table lives : flux,
    // Rejoindre), sinon du PLANNING de la semaine (créneaux saisis par les coachs, 02/12).
    const nomType0 = { live: 'Live', coaching: 'Coaching', webinaire: 'Webinaire', evenement: 'Événement' };
    // ⚠️ Quand l état de la salle est connu, c est LUI qui dit s il y a un live : un créneau du
    // planning en cours alors que la salle est fermée n affiche pas « Rejoindre », mais le suivant.
    const salleConnue = !!(salleG && salleG.url);
    // 16/12 19h06 (Manu) : un créneau commencé (salle ouverte) reste affiché jusqu à sa fin, jamais remplacé
    // par le suivant ; s il n a pas commencé (salle fermée), il reste affiché 15 min après son heure de début.
    const MARGE_DEBUT = 15 * 60 * 1000;
    // 18/12 17h17 (Manu) : les journées de vacances (ou fériées) ne prennent plus la place du prochain live
    // jour après jour : on les résume en une période « du … au … » et le bloc montre le prochain live
    // ou le prochain événement fixé, après la période.
    const tousCreneaux = [...(t.creneaux || []), ...(t.aVenir || []).filter((x) => !(t.creneaux || []).some((y) => y.id === x.id))];
    const journees = tousCreneaux.filter((x) => estJournee(x) && new Date(x.fin).getTime() > Date.now()).sort((a, b) => new Date(a.debut) - new Date(b.debut));
    const periodeOff = (() => {
      if (!journees.length) return null;
      const jour = (d) => jourParis(new Date(d));
      const titre = String(journees[0].titre).trim();
      let fin = journees[0];
      for (const x of journees.slice(1)) {
        const ecart = (new Date(jour(x.debut)) - new Date(jour(fin.debut))) / 86400000;
        if (ecart <= 3 && String(x.titre).trim() === titre) fin = x; else break; // un week-end n interrompt pas la période
      }
      return { titre: /^f/i.test(titre) ? 'Férié' : 'Vacances', debut: journees[0].debut, fin: fin.debut };
    })();
    const creneauSuivant = tousCreneaux.filter((x) => !estJournee(x) && new Date(x.fin).getTime() > Date.now() && (salleConnue && !salleG.enDirect ? new Date(x.debut).getTime() + MARGE_DEBUT > Date.now() : true)).sort((a, b) => new Date(a.debut) - new Date(b.debut))[0] || null;
    const depuisPlanning = creneauSuivant ? {
      titre: `${nomType0[creneauSuivant.type] || 'Live'}${creneauSuivant.animateur ? ' avec ' + creneauSuivant.animateur : ''}${creneauSuivant.titre ? ' · ' + creneauSuivant.titre : ''}`,
      debut: creneauSuivant.debut, fin: creneauSuivant.fin,
      etat: new Date(creneauSuivant.debut).getTime() <= Date.now() ? 'direct' : 'bientot', planning: true,
    } : null;
    // 16/12 (Manu) : un créneau du planning déjà commencé passe devant un live programmé plus tard
    // (sinon le live du lendemain remplaçait le coaching en cours).
    const prochainProgramme = ((t.live && t.live.prochains) || [])[0] || null;
    const plusTot = (a, b) => (!a ? b : !b ? a : new Date(b.debut) < new Date(a.debut) ? b : a);
    const prochain = (live && live.etat !== 'termine' ? live : null) || plusTot(prochainProgramme, depuisPlanning);

    // Réponses des coachs à mes questions
    const reps = t.reponses || [];
    const repsDe = (id) => reps.filter((r) => r.parent_id === id);
    const reponseCoach = (t.questions || []).map((q) => repsDe(q.id).filter((r) => r.auteur_role === 'coach').pop()).find(Boolean);

    // Phrase du jour
    const phrases = [];
    if (reponseCoach) phrases.push(`${esc(reponseCoach.auteur_nom.split(' ')[0])} a répondu à ta question.`);
    // 18/12 (Manu) : pour un élève accompagné, le bandeau du haut dit déjà « Live en cours » et
    // porte « Rejoindre ». La phrase en double s affichait par-dessus « Bonjour » dans l appli.
    if (!accompagne && enDirect) phrases.push('Le live est en cours.');
    else if (!accompagne && liveAuj) phrases.push(`Le live commence à ${heure(live.debut)}.`);
    // 04/12 (Manu) : plus de « 42 nouveaux messages » (la cloche s en charge) ni de « Bonne séance ».
    if (!accompagne) phrases.push('Ta formation t’attend, à ton rythme.');

    // Checklist
    const ck = t.checklist;
    const ckFaits = ck ? ck.items_checked || 0 : 0, ckTotal = ck ? ck.total_items || 9 : 9, ckOk = !!(ck && ck.validated_at);
    const pctCk = ckTotal ? Math.round((ckFaits / ckTotal) * 100) : 0;
    // 04/12, 16h54 (Manu) : « Rempli » en vert le jour où elle est remplie. Repart à zéro chaque jour :
    // la ligne lue est celle de la date du jour (validation_date = auj), il n y en a pas le lendemain.
    const ckRempli = ckOk || (ckTotal > 0 && ckFaits >= ckTotal);

    // Trades et KPI
    const trades = t.trades || [];
    const debutSemaine = lundi(auj);
    const semaine = trades.filter((x) => x.trade_date >= debutSemaine);
    const journal = t.journal || [];
    const noTradesSemaine = journal.filter((j) => j.no_trade && j.entry_date >= debutSemaine).length;
    const classes = semaine.filter((x) => x.is_methode || x.is_hors_methode);
    const pctMethode = classes.length ? Math.round(100 * classes.filter((x) => x.is_methode).length / classes.length) : null;
    const joursRemplis = new Set(journal.filter((j) => j.no_trade || (j.content && String(j.content).trim())).map((j) => j.entry_date));
    trades.forEach((x) => joursRemplis.add(x.trade_date));
    const st = serie([...joursRemplis]);

    // Formation
    const FD = window.FormationDonnees;
    const total = FD && FD.total ? FD.total() : 0;
    const prog = t.progression || [];
    const vues = new Set(prog.filter((p) => p.vue).map((p) => p.lecon_id));
    const pctFormation = total ? Math.min(100, Math.round(100 * vues.size / total)) : null;
    const derniere = prog.find((p) => p.last_watched_at) || null;
    const leconReprise = derniere && FD && FD.lecon ? (vues.has(derniere.lecon_id) && FD.suivante ? (FD.suivante(derniere.lecon_id) || FD.lecon(derniere.lecon_id)) : FD.lecon(derniere.lecon_id)) : null;

    // R d un trade
    const comptes = t.comptes || [];
    const risqueDe = (id) => { const a = comptes.find((x) => String(x.id) === String(id)); const r = a ? parseFloat(a.risk_per_trade) : NaN; return isFinite(r) && r > 0 ? r : null; };
    const resultat = (x) => {
      const p = parseFloat(x.pnl) || 0; const r = risqueDe(x.account_id);
      const v = r ? p / r : p;
      const cls = v > 0 ? 'ac-pos' : v < 0 ? 'ac-neg' : 'ac-sourd';
      return `<span class="ac-r ac-num ${cls}">${r ? signe(v, 1) + ' R' : signe(v, 0) + ' $'}</span>`;
    };
    const sens = (x) => { const s = String(x.direction || x.trade_type || x.type || '').toUpperCase(); return s.includes('LONG') ? 'Long' : s.includes('SHORT') ? 'Short' : ''; };
    const derniersTrades = trades.slice(0, 3).map((x) => ({ quand: x.trade_date + (x.entry_time ? String(x.entry_time).slice(11, 16) : ''), html: `
      <div class="ac-row"><div class="ac-x"><div class="ac-t">${esc([x.symbol || x.instrument, sens(x), x.entry_time ? String(x.entry_time).slice(11, 16).replace(':', 'h') : capital(new Date(x.trade_date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }))].filter(Boolean).join(' · '))}</div>
        <div class="ac-s">${esc(x.setup || (x.notes ? String(x.notes).slice(0, 70) : '') || 'Sans setup noté')}</div></div>
        ${x.is_methode ? '<span class="ac-tag ac-tag--meth">Méthode</span>' : x.is_hors_methode ? '<span class="ac-tag">Hors méthode</span>' : ''}${resultat(x)}<button type="button" class="ac-tr-part" data-cm-aller="positions" data-ac-trade="${esc(x.id)}" aria-label="Partager ce trade" title="Partager ce trade">${I.partage}</button></div>` }));
    journal.filter((j) => j.no_trade).slice(0, 3).forEach((j) => derniersTrades.push({ quand: j.entry_date + '99', html: `
      <div class="ac-row"><div class="ac-x"><div class="ac-t">${esc(capital(new Date(j.entry_date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })))}</div>
        <div class="ac-s">${esc(j.content ? String(j.content).replace(/<[^>]+>/g, ' ').trim().slice(0, 70) : 'Journée sans trade')}</div></div>
        <span class="ac-tag">No trade</span><span class="ac-r ac-num ac-sourd">0 R</span></div>` }));
    derniersTrades.sort((a, b) => (a.quand < b.quand ? 1 : -1));

    // Compte prop firm : le compte actif qui a le plus de trades
    const tc = t.tradesComptes || [];
    const compte = comptes.slice().sort((a, b) => tc.filter((x) => x.account_id === b.id).length - tc.filter((x) => x.account_id === a.id).length)[0] || null;

    // Salons : dernier message par salon, non-lus d abord
    const parSalon = {};
    (t.recents || []).forEach((m) => { if (!parSalon[m.salon_id]) parSalon[m.salon_id] = m; });
    const salons = (S.salons || []).filter((s) => !s.lien && (parSalon[s.id] || S.nonLus[s.id]))
      .sort((a, b) => (S.nonLus[b.id] || 0) - (S.nonLus[a.id] || 0) || String((parSalon[b.id] || {}).created_at || '').localeCompare(String((parSalon[a.id] || {}).created_at || ''))).slice(0, 4);

    // Affiliation et codes
    const af = t.affiliation;
    const codes = (t.codes && t.codes.partenaires) || [];
    const principaux = codes.filter((p) => p.principal);
    const autres = codes.filter((p) => !p.principal);

    // ⛔ 08/12, 16h (Manu) : live lancé dans la salle par Nadir sans programmation dans la table lives :
    // `live` était vide et `live.titre` faisait planter TOUTE la page. L Accueil restait sur le logo
    // pour tout le monde pendant le live. Le titre vient maintenant du live, sinon du planning.
    const bandeau = accompagne && (enDirect || liveAuj) ? `
      <div class="ac-live-jour"><span class="ac-pulse"></span><span><b>${enDirect ? 'Live en cours' : `Live aujourd’hui à ${heure(live.debut)}`}</b> · ${esc(((live || prochain) || {}).titre || 'Séance commentée')}</span>
        <button type="button" class="ac-live-jour__btn" data-ac-rejoindre>Rejoindre</button></div>` : '';

    /* CODES PROMO (04/12, Manu) : un petit bloc au même format que « Prochain live » et
       « À surveiller aujourd hui » : une ligne par prop firm (nom, remise, code, Copier). */
    const carteCodes = !codes.length ? '' : `
      <section class="ac-card ac-tuile ac-codes2" aria-label="Codes promo prop firms">
        <div class="ac-tuile__tete"><div class="ac-k">Codes promo prop firms</div></div>
        ${''/* 04/12, 16h56 (Manu) : en tableau, prop firm | remise | code | copier. */}
        <table class="ac-codes3">
          <thead><tr><th scope="col">Prop firm</th><th scope="col">Remise</th><th scope="col">Code</th><th scope="col"><span class="sr-only">Copier</span></th></tr></thead>
          <tbody>
          ${principaux.concat(autres).map((p) => {
            const remise = (p.offres || []).map((o) => o.remise).filter(Boolean).join(' · ');
            // 04/12, 17h04 (Manu) : « Apex » suffit, et un code trop long est raccourci à l affichage
            // (le bouton Copier copie toujours le code entier).
            const nom = String(p.nom || '').replace(/\s+Trader Funding$/i, '');
            const codeVu = String(p.code || '').length > 11 ? String(p.code).slice(0, 9) + '…' : p.code;
            // 09/12, 11h56 (Manu) : le nom de la prop firm ouvre son site officiel (FTMO : notre lien partenaire).
            const site = /^https:\/\//.test(String(p.lien || p.url || '')) ? String(p.lien || p.url) : '';
            const nomLien = site ? `<a class="ac-codes3__site" href="${esc(site)}" target="_blank" rel="noopener sponsored" aria-label="Ouvrir le site de ${esc(nom)}">${esc(nom)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a>` : esc(nom);
            if (p.code) return `<tr class="${p.principal ? 'est-principal' : ''}"><th scope="row">${nomLien}</th><td class="ac-codes3__rem">${esc(remise || '—')}</td><td class="ac-codes3__code" title="${esc(p.code)}">${esc(codeVu)}</td><td><button type="button" class="ac-copy" data-ac-copier="${esc(p.code)}" aria-label="Copier le code ${esc(p.nom)}">${I.copie}<span>Copier</span></button></td></tr>`;
            if (/^https:\/\//.test(String(p.lien || ''))) return `<tr><th scope="row">${nomLien}</th><td class="ac-codes3__rem">${esc(remise || '—')}</td><td class="ac-codes3__code ac-codes3__lien">lien partenaire</td><td><a class="ac-copy" href="${esc(p.lien)}" target="_blank" rel="noopener sponsored"><span>Ouvrir</span></a></td></tr>`;
            return '';
          }).join('')}
          </tbody>
        </table>
        ${''/* 04/12, 16h47 (Manu) : plus de « Réductions relevées le… Une évaluation n est pas un compte financé. » */}
      </section>`;

    // 20/12 09h38 (Manu) : les 4 blocs n affichent que le chiffre ; le détail passe dans un « i » comme au journal.
    const infoI = (txt) => `<span class="ac-i" tabindex="0" role="button" aria-label="Infos : ${esc(txt)}"><span aria-hidden="true">i</span><span class="ac-i__bulle" role="tooltip">${esc(txt)}</span></span>`;
    // Hexagone du Trader 360 Score : 5 niveaux (20 à 100), 6 axes, la zone or = les notes de l élève.
    const scoreHexa = () => {
      let sc = window.T360Score;
      if (!sc) { try { sc = JSON.parse(localStorage.getItem('t360.score.' + (window.currentUser && window.currentUser.uuid)) || 'null'); } catch (e) { sc = null; } }
      const axes = (sc && Array.isArray(sc.axes) ? sc.axes : [0, 0, 0, 0, 0, 0]).map((x) => Math.max(0, Math.min(100, Number(x) || 0)));
      const note = sc ? Math.max(0, Math.min(100, Number(sc.note) || 0)) : null;
      const pt = (i, r) => { const a = (-90 + i * 60) * Math.PI / 180; return (50 + Math.cos(a) * r).toFixed(2) + ',' + (50 + Math.sin(a) * r).toFixed(2); };
      const R = 44;
      const anneaux = [0.2, 0.4, 0.6, 0.8, 1].map((k) => `<polygon class="ac-hexa__niv" points="${[0, 1, 2, 3, 4, 5].map((i) => pt(i, R * k)).join(' ')}"/>`).join('');
      const rayons = [0, 1, 2, 3, 4, 5].map((i) => `<line class="ac-hexa__axe" x1="50" y1="50" x2="${pt(i, R).split(',')[0]}" y2="${pt(i, R).split(',')[1]}"/>`).join('');
      const zone = `<polygon class="ac-hexa__val" points="${axes.map((v, i) => pt(i, Math.max(1.5, R * v / 100))).join(' ')}"/>`;
      return `<div class="ac-hexa"><svg viewBox="0 0 100 100" role="img" aria-label="Trader 360 Score">${anneaux}${rayons}${zone}</svg></div><div class="ac-hexa__note ac-num">${note == null ? '—' : note.toFixed(1)}</div>`;
    };
    const certifie = Array.isArray(t.certif) && t.certif.length > 0;
    // Le badge de certification, dessiné comme celui de l espace formation (hexagone à double contour, or).
    const badgeCertifie = () => `<div class="ac-certif" role="img" aria-label="Trader 360 certifié"><svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="acCertOr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1d58a"/><stop offset=".5" stop-color="#d4af37"/><stop offset="1" stop-color="#9c7a2c"/></linearGradient></defs><path d="M32 2 58 17v30L32 62 6 47V17Z" fill="#0d0f13" stroke="url(#acCertOr)" stroke-width="2.6"/><path d="M32 8 52.8 20v24L32 56 11.2 44V20Z" fill="none" stroke="url(#acCertOr)" stroke-width="1.1" opacity=".55"/><path d="M32 13 48 22.2v19.6L32 51 16 41.8V22.2Z" fill="url(#acCertOr)" opacity=".13"/><path d="m22.5 32.5 6.5 6.5 12.5-14" fill="none" stroke="url(#acCertOr)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="ac-certif__t">Certifié</span></div>`;
    const anneauOr = (pct, quoi, cls) => pct == null
      ? '<div class="ac-v ac-num ac-sourd">—</div>'
      : `<div class="ac-anneau ${cls || ''}" role="img" aria-label="${pct} % ${quoi}"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="acAnneauOr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b15a"/><stop offset="1" stop-color="#b8913f"/></linearGradient></defs><circle class="ac-anneau__fond" cx="50" cy="50" r="42"/><circle class="ac-anneau__val" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="${Math.max(0, Math.min(100, pct))} 100"/></svg><div class="ac-anneau__v ac-num">${pct}<small>%</small></div></div>`;
    const winRate = () => {
      let sc = window.T360Score;
      if (!sc) { try { sc = JSON.parse(localStorage.getItem('t360.score.' + (window.currentUser && window.currentUser.uuid)) || 'null'); } catch (e) { sc = null; } }
      return sc && Array.isArray(sc.axes) ? Math.round(Math.max(0, Math.min(100, Number(sc.axes[0]) || 0))) : null;
    };
    // 20/12 11h10 (Manu) : Day win (part des journées gagnantes, calculée par le journal), sur le site seulement.
    const dayWin = () => {
      let v = window.T360DayWin;
      if (v == null) { try { const x = localStorage.getItem('t360.daywin.' + (window.currentUser && window.currentUser.uuid)); v = x == null ? null : Number(x); } catch (e) { v = null; } }
      // 20/12 11h23 (Manu) : rien de noté = anneau à 0 %, comme le Win rate.
      return v == null || !isFinite(v) ? 0 : Math.round(Math.max(0, Math.min(100, v)));
    };
    // 21/12 09h35 (Manu) : dans l appli seulement, les blocs chiffrés deviennent des ronds comme les stories
    // d Instagram (modèle : sa capture du 21/12). Checklist avec le « + », puis Score, Win rate, Day win, Journal,
    // Formation, chiffre au milieu, nom en dessous, défilement à l horizontale. Toucher un rond ouvre son écran.
    const enAppli = document.documentElement.classList.contains('t360-appli');
    const rond = (vers, val, nom, extra, cls) => `<button type="button" class="ac-st ${cls || ''}" data-ac-st="${esc(nom)}" data-cm-quitter-vers="${vers}" aria-label="${esc(nom)} : ${esc(String(val).replace(/<[^>]+>/g, ''))}"><span class="ac-st__rond"><span class="ac-st__in ac-num">${val}</span>${extra || ''}</span><span class="ac-st__l">${nom}</span></button>`;
    const sc0 = (() => { let x = window.T360Score; if (!x) { try { x = JSON.parse(localStorage.getItem('t360.score.' + (window.currentUser && window.currentUser.uuid)) || 'null'); } catch (e) { x = null; } } return x && x.note != null ? Math.max(0, Math.min(100, Number(x.note) || 0)) : null; })();
    const wr0 = winRate();
    const blocJournal = (id, nom) => rond('journal', `<span data-ac-jv="${id}">—</span>`, nom, '', 'ac-st--journal');
    // 23/12 00h53 (Manu) : ordre par défaut Checklist, Net P&L, Score, Day win, Formation, puis les autres. Un ordre
    // rangé au doigt par le membre reste prioritaire.
    const stories = accompagne && enAppli ? `
      <section class="ac-stories" aria-label="Tes chiffres">
        ${rond('checklist', `${pctCk}<small>%</small>`, 'Checklist', ckRempli ? '<i class="ac-st__ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></i>' : '<i class="ac-st__plus" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M15.2 5.2 18.8 8.8"/><path d="M4 20l1-4.2L15.9 4.9a2 2 0 0 1 2.9 0l.3.3a2 2 0 0 1 0 2.9L8.2 19z"/></svg></i>', ckRempli ? 'est-ok' : 'ac-st--a-faire')}
        ${blocJournal('netPnlValue', 'Net P&L')}
        ${rond('journal', sc0 == null ? '—' : sc0.toFixed(1), 'Score')}
        ${rond('journal', `${dayWin()}<small>%</small>`, 'Day win')}
        ${formation ? rond('formation', certifie ? '<svg class="ac-st__cert" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 56 18v28L32 60 8 46V18Z"/><path d="m22 33 7 7 14-15"/></svg>' : pctFormation == null ? '—' : `${pctFormation}<small>%</small>`, 'Formation') : ''}
        ${rond('journal', wr0 == null ? '—' : `${wr0}<small>%</small>`, 'Win rate')}
        ${rond('journal', `<span class="ac-evo" data-ac-evo>${courbeEvolution()}</span>`, 'P&L et DD', '', 'ac-st--evo')}
        ${[['profitFactorValue', 'Profit factor'], ['avgWinLossValue', 'Gain / perte'], ['rrAtteintsValue', 'RR atteints'], ['tradesMethodeValue', 'Méthode']].map(([id, nom]) => blocJournal(id, nom)).join('')}
      </section>` : '';
    const kpis = stories ? '' : accompagne ? `
      <section class="ac-kpis ac-kpis--5 ac-kpis2 ac-kpis--2-3">
        ${''/* 04/12, 16h45 (Manu) : un vrai bouton pour la checklist, une seule écriture partout,
             tout aligné en haut (Formation n est plus « un peu bas »), méthode tout à droite. */}
        ${''/* 20/12 10h13 (Manu) : en haut Checklist (gauche) et Score (droite), en bas trois blocs : Win rate, Journal, Formation. */}
        <div class="ac-card ac-kpi2 ac-kpi2--ck ${ckRempli ? 'est-ok' : ''}">
          <div class="ac-kpi2__tete"><span class="ac-l"><span class="ac-l__long">Checklist d’avant séance</span><span class="ac-l__court">Checklist</span><span class="ac-l__site">Checklist du jour</span></span>${infoI(ckRempli ? `Checklist du jour remplie à ${pctCk} %.` : `Ta checklist d’avant séance n’est pas encore remplie aujourd’hui (${pctCk} %).`)}${KI.ck}</div>
          <div class="ac-v ac-num"><span class="ac-n">${pctCk}<small class="ac-unite">%</small></span></div>
          <div class="ac-bar"><i style="width:${pctCk}%"></i></div>
          <button type="button" class="ac-kpi2__btn" data-cm-quitter-vers="checklist" aria-label="${ckRempli ? 'Checklist remplie, la revoir' : 'Remplir la checklist'}">${ckRempli ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span class="ac-kpi2__btn-t">Rempli</span>' : '<span class="ac-kpi2__btn-t">À remplir</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'}<svg class="ac-kpi2__btn-ic" viewBox="0 0 24 24" aria-hidden="true">${ckRempli ? '<path d="m5 12.5 4.5 4.5L19 7.5"/>' : '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>'}</svg></button>
        </div>
        ${''/* 20/12 09h45 (Manu) : le bloc Méthode laisse la place au Trader 360 Score du journal : l hexagone avec
             ses niveaux et la note, sans les noms des axes (ils sont dans le « i »). */}
        <div class="ac-card ac-kpi2 ac-kpi2--score" data-ac-score>
          <div class="ac-kpi2__tete"><span class="ac-l"><span class="ac-l__long">Trader 360 Score</span><span class="ac-l__court">Score</span></span>${infoI('Ta note de trader sur 100, calculée dans ton journal : taux de réussite, régularité, profit factor, drawdown max, gain / perte moyen et tenue du journal.')}</div>
          ${scoreHexa()}
        </div>
        ${''/* 20/12 10h13 (Manu) : bloc Win rate, présenté comme le bloc Formation (anneau or), avec le taux de
             réussite calculé par le journal (le même que dans le Trader 360 Score). */}
        ${document.documentElement.classList.contains('t360-appli') ? '' : `<div class="ac-card ac-kpi2 ac-kpi2--daywin" data-ac-daywin>
          <div class="ac-kpi2__tete"><span class="ac-l">Day win</span>${infoI('Part de tes journées de trading terminées en gain, calculée dans ton journal.')}</div>
          ${anneauOr(dayWin(), 'de journées gagnantes', 'ac-anneau--win')}
        </div>`}
        <div class="ac-card ac-kpi2 ac-kpi2--win" data-ac-win>
          <div class="ac-kpi2__tete"><span class="ac-l">Win rate</span>${infoI('Part de tes trades gagnants, calculée dans ton journal.')}</div>
          ${anneauOr(winRate(), 'de trades gagnants', 'ac-anneau--win')}
        </div>
        ${''/* 23/12 16h41 (Manu) : à la place du bloc Journal, le graphe « Évolution P&L et Drawdown » du journal, sans rien d autre. */}
        <div class="ac-card ac-kpi2 ac-kpi2--evo">
          <div class="ac-kpi2__tete"><span class="ac-l"><span class="ac-evo__long">P&amp;L et Drawdown</span><span class="ac-evo__court">P&amp;L et DD</span></span>${infoI('En vert, ton P&L cumulé. En rouge, ton drawdown, la baisse depuis ton dernier plus haut. Par jour, sur tes 30 derniers jours de trading.')}</div>
          <div class="ac-evo" data-ac-evo>${courbeEvolution()}</div>
        </div>
        ${formation ? `<button type="button" class="ac-card ac-kpi2 ac-kpi2--lien" data-cm-quitter-vers="formation">
          <div class="ac-kpi2__tete"><span class="ac-l">Formation</span>${infoI(certifie ? 'Examen final réussi : tu es Trader 360 certifié.' : pctFormation == null ? 'Ta progression dans la formation. Ouvre ta formation pour commencer.' : `Tu as fait ${pctFormation} % de ta formation.`)}${KI.formation}</div>
          ${certifie ? badgeCertifie() : pctFormation == null ? '<div class="ac-v ac-num ac-sourd">—</div><div class="ac-h">ouvre ta formation</div>' : `<div class="ac-anneau" role="img" aria-label="${pctFormation} % de la formation"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="acAnneauOr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b15a"/><stop offset="1" stop-color="#b8913f"/></linearGradient></defs><circle class="ac-anneau__fond" cx="50" cy="50" r="42"/><circle class="ac-anneau__val" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="${Math.max(0, Math.min(100, pctFormation))} 100"/></svg><div class="ac-anneau__v ac-num">${pctFormation}<small>%</small></div></div>`}
        </button>` : ''}
      </section>` : '';

    const carteSeance = (() => {
      const s = (t.seance || [])[0];
      const rp = t.replay;
      // 16/12 (Manu) : le dernier replay de SÉANCE, jamais un webinaire ou un module.
      const replay = (rp || []).find((r) => !/\b(module|formation|r[ée]union|priv[ée]e?|webinaire|webinar|bonus|tutoriel|tuto|onboarding|interview)\b/i.test(r.title || '') && /\b(?:\d{1,2}\s*h|matin|aprem|am)\b/i.test(r.title || ''));
      if (!s && !replay) return '';
      const nbCom = s ? repsDe(s.id).length : 0;
      const lignes = s ? String(s.contenu).split(/\n+/).map((x) => x.trim()).filter(Boolean) : [];
      return `<div class="ac-card ac-resume">
        <div class="ac-ch"><h2>Résumé de la dernière séance</h2>${s ? `<button type="button" class="ac-lien" data-cm-aller="resultats" data-cm-cible="${esc(s.id)}" aria-label="Lire le résumé en entier">Lire</button>` : ''}</div>
        <div class="ac-in">
          ${s ? `<div class="ac-rm-top"><span class="ac-pill ac-pill--or">${esc(capital(new Date(s.created_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PARIS })))}</span><span class="ac-quiet">publié par ${esc(s.auteur_nom)} à ${heure(s.created_at)}</span></div>
            <ul class="ac-pts">${lignes.slice(0, 3).map((l) => `<li>${esc(l.length > 180 ? l.slice(0, 180) + '…' : l)}</li>`).join('')}</ul>`
          : '<p class="ac-quiet ac-pts-vide">Les coachs publieront ici le résumé de chaque séance.</p>'}
          <div class="ac-rm-foot">${replay ? `<button type="button" class="ac-btn-l" data-ac-replays="${esc(replay.replay_date || '')}" data-ac-replay-id="${esc(replay.id)}">${I.play}Revoir le replay</button>` : '<span></span>'}
            ${s ? `<button type="button" class="ac-quiet ac-lien-sourd" data-cm-aller="resultats" data-cm-cible="${esc(s.id)}">${nbCom} commentaire${nbCom > 1 ? 's' : ''} dans Résultats des séances</button>` : ''}</div>
        </div></div>`;
    })();

    const carteQuestions = `
      <div class="ac-card">
        <div class="ac-ch"><h2>Tes questions</h2><button type="button" class="ac-lien" data-cm-aller="questions">Tout voir</button></div>
        ${(t.questions || []).length ? (t.questions || []).map((q) => {
          const r = repsDe(q.id); const c = r.filter((x) => x.auteur_role === 'coach').pop();
          // 21/12 01h41 (Manu, « Oui ») : une question qui a sa réponse s ouvre en fenêtre sur l Accueil,
          // avec un badge « Nouvelle réponse » pendant 48 h après la réponse du coach.
          if (c) _qFen[q.id] = { q: q.contenu, quand: q.created_at, reps: r.filter((x) => x.auteur_role === 'coach') };
          const neuf = c && (Date.now() - new Date(c.created_at).getTime()) < 48 * 3600 * 1000;
          return `<button type="button" class="ac-row${neuf ? ' ac-row--neuf' : ''}" ${c ? `data-ac-q-ouvrir="${esc(q.id)}"` : `data-cm-aller="questions" data-cm-cible="${esc(q.id)}"`}><div class="ac-mav">${esc(initiales(c ? c.auteur_nom : S.prenom))}</div>
            <div class="ac-x"><div class="ac-t">${esc(String(q.contenu).slice(0, 90))}</div><div class="ac-s"><span class="ac-hash">#</span>questions · ${c ? `${esc(c.auteur_nom.split(' ')[0])} a répondu ${esc(ctx.quand(c.created_at))}` : `posée ${esc(ctx.quand(q.created_at))}`}</div></div>
            ${c ? (neuf ? '<span class="ac-pill ac-pill--ok ac-pill--neuf">Nouvelle réponse</span>' : '<span class="ac-pill ac-pill--ok">Répondu</span>') : r.length ? `<span class="ac-pill ac-pill--or">${r.length} réponse${r.length > 1 ? 's' : ''}</span>` : '<span class="ac-pill">En attente</span>'}</button>`;
        }).join('') : `<div class="ac-row ac-row--vide"><div class="ac-x"><div class="ac-t">Tu n’as pas encore posé de question.</div><div class="ac-s">Touche « Pose ta question ici », la FAQ te répond peut-être déjà.</div></div></div>`}
        <div class="ac-q ac-q--ouvre"><button type="button" class="ac-q__ouvre" data-ac-q-pop><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/></svg><span>Pose ta question ici</span></button></div>
        <div class="ac-q" data-ac-q-zone hidden>
          <textarea class="ac-q__txt" data-ac-q rows="2" maxlength="2000" placeholder="Pose ta question ici"></textarea>
          <div class="ac-q__sugg" data-ac-q-sugg hidden></div>
          <div class="ac-q__bas"><span class="ac-quiet" data-ac-q-etat>Réponse dans la journée, avec une notification.</span><button type="button" class="ac-btn-l" data-ac-q-envoyer>Envoyer</button></div>
        </div>
      </div>`;

    /* QUESTION DU JOUR (Manu, 22/12) : seulement celle d aujourd hui, sinon pas de bloc. Avant le 4 janvier,
       la préversion montre un exemple qui n envoie rien. */
    const carteQuestionJour = (() => {
      if (!QUESTION_JOUR) return '';
      const reelle = (t.questionJour || []).find((q) => jourParis(new Date(q.created_at)) === auj);
      const essai = !reelle && typeof location !== 'undefined' && /-git-preview-/.test(location.hostname);
      if (!reelle && !essai) return '';
      const q = reelle || { id: '', contenu: 'Quelle est ta règle numéro un avant de prendre un trade ?' };
      const r = reelle ? repsDe(q.id) : [];
      const mienne = r.find((x) => x.user_id === S.moi);
      return `<section class="ac-card ac-qj" aria-label="Question du jour" data-ac-qj="${esc(q.id)}">
        <div class="ac-ch"><h2>Question du jour</h2>${reelle ? `<button type="button" class="ac-lien" data-cm-aller="cafe" data-cm-cible="${esc(q.id)}">${r.length ? `${r.length} réponse${r.length > 1 ? 's' : ''}` : 'Voir au Café'}</button>` : '<span class="ac-quiet">Exemple, préversion</span>'}</div>
        <div class="ac-in"><p class="ac-qj__q">${esc(q.contenu)}</p>
          ${mienne ? `<p class="ac-quiet">Ta réponse est au Café.</p>` : `<textarea class="ac-q__txt" data-ac-qj-txt rows="2" maxlength="1000" placeholder="Ta réponse" aria-label="Ta réponse à la question du jour"></textarea>
          <div class="ac-q__bas"><span class="ac-quiet" data-ac-qj-etat role="status">Visible par tous au Café.</span><button type="button" class="ac-btn-l" data-ac-qj-envoyer>Répondre</button></div>`}
        </div></section>`;
    })();

    const carteTrades = `
      <div class="ac-card">
        <div class="ac-ch"><h2>Tes derniers trades</h2><button type="button" class="ac-lien" data-cm-quitter-vers="journal">Ouvrir le journal</button></div>
        ${derniersTrades.length ? derniersTrades.slice(0, 3).map((x) => x.html).join('') : '<div class="ac-row ac-row--vide"><div class="ac-x"><div class="ac-t">Aucun trade ces dernières semaines.</div><div class="ac-s">Ajoute tes trades ou coche « No trade » dans ton journal.</div></div></div>'}
        <div class="ac-foot"><span class="ac-quiet">Fais corriger un trade par un coach, sans montant affiché</span><button type="button" class="ac-btn-l" data-cm-aller="positions">${I.partage}Partager dans un salon</button></div>
      </div>`;

    if (!enCours && prochain && prochain.planning && prochain.etat === 'direct') enCours = true;
    const carteLive = prochain ? `
      <div class="ac-card ac-tuile ac-live"><div class="ac-in">
        <div class="ac-k"><span class="ac-pulse"></span>${enCours ? 'En ce moment' : 'Prochain live'}</div>
        <h3>${esc(prochain.titre || 'Séance commentée')}</h3>
        ${periodeOff && !enCours && new Date(periodeOff.debut) < new Date(prochain.debut) ? `<p class="ac-live__off">${esc(texteOff(periodeOff))}</p>` : ''}
        <p>${esc(capital(new Date(prochain.debut).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PARIS })))} à ${heure(prochain.debut)}${prochain.fin ? ` jusqu’à ${heure(prochain.fin)}` : ''}, heure de Paris.</p>
        ${enCours ? '' : `<div class="ac-count" data-ac-compte="${esc(prochain.debut)}"><div><b class="ac-num">00</b><span>jours</span></div><div><b class="ac-num">00</b><span>heures</span></div><div><b class="ac-num">00</b><span>minutes</span></div><div><b class="ac-num">00</b><span>secondes</span></div></div>`}
        ${enCours ? `<button type="button" class="ac-btn-g" data-ac-rejoindre>${I.play}Rejoindre le live</button>` : ''}
      </div></div>` : (accompagne ? `
      <div class="ac-card ac-live"><div class="ac-in"><div class="ac-k">Prochain live</div><h3>${periodeOff ? esc(texteOff(periodeOff)) : 'Pas de live programmé'}</h3><p>${periodeOff ? 'La date du prochain live s’affichera ici dès qu’il sera fixé.' : 'Les prochains lives s’afficheront ici, avec leur date et leur heure.'}</p></div></div>` : '');

    /* L ANNONCE PERSONNELLE (Manu, 28/12) : au-dessus de tous les blocs, elle ne dépend pas de la disposition choisie. */
    const pers = (Array.isArray(t.perso) ? t.perso : [])[0];
    const cartePerso = pers ? `<section class="ac-card ac-annonce" aria-label="Une annonce pour toi">
        <div class="ac-annonce__tete"><span class="ac-k"><span class="ac-pulse"></span>Une annonce pour toi</span></div>
        <article class="ac-annonce__item"><div class="ac-annonce__auteur"><b>${esc(pers.titre)}</b></div>
          <div class="ac-annonce__texte" style="margin-left:0">${esc(pers.texte).replace(/\n/g, '<br>')}</div></article>
        <div class="ac-annonce__pied"><button type="button" class="ac-btn-l" data-ac-perso-lue="${esc(pers.id)}">J’ai lu</button>${pers.lien && /^https:\/\/www\.trader360\.fr\//.test(pers.lien) ? `<a class="ac-ck-go ac-annonce__lu" style="display:inline-flex;align-items:center;justify-content:center;font-size:16px;line-height:1.2;text-decoration:none" href="${esc(pers.lien)}" target="_blank" rel="noopener">${esc(pers.bouton || 'Voir')}</a>` : ''}</div>
      </section>` : '';

    /* ANNONCE IMPORTANTE : la ou les annonces des coachs que le membre n a pas encore lues.
       Lue = le salon Annonces ouvert, ou « J ai lu » ici (communaute_lectures). */
    const carteAnnonce = accompagne ? (() => {
      const lu = S.lectures && S.lectures.annonces ? new Date(S.lectures.annonces) : null;
      const nonLues = (t.annonces || []).filter((m) => m.user_id !== S.moi && (!lu || new Date(m.created_at) > lu)).slice(0, 2);
      if (!nonLues.length) return '';
      return `<section class="ac-card ac-annonce" aria-label="Annonce importante">
        <div class="ac-annonce__tete"><span class="ac-k"><span class="ac-pulse"></span>Annonce importante</span>
          ${nonLues.length > 1 ? `<span class="ac-quiet">${nonLues.length} annonces non lues</span>` : ''}</div>
        ${nonLues.map((m) => `<article class="ac-annonce__item">
          <div class="ac-annonce__auteur"><span class="ac-mav">${esc(initiales(m.auteur_nom))}</span><b>${esc(m.auteur_nom)}</b><span class="ac-quiet">${esc(ctx.quand(m.created_at))}</span></div>
          <div class="ac-annonce__texte">${esc(String(m.contenu).slice(0, 900)).replace(/\n/g, '<br>')}${String(m.contenu).length > 900 ? '…' : ''}</div>
        </article>`).join('')}
        <div class="ac-annonce__pied"><button type="button" class="ac-btn-l" data-cm-aller="annonces" data-cm-cible="${esc(nonLues[0].id)}">Voir dans Annonces</button><button type="button" class="ac-ck-go ac-annonce__lu" data-ac-annonce-lue>J’ai lu</button></div>
      </section>`;
    })() : '';

    /* LE PLANNING DE LA SEMAINE : la grille partagée chaque dimanche (image du 30/11), lundi →
       vendredi, créneaux des coachs + annonces économiques américaines, heure de Paris.
       Sur téléphone, la même semaine en liste par jour (une grille de 5 colonnes y serait illisible). */
    const cartePlanningSemaine = accompagne ? (() => {
      const decal = ctx.semaine || 0;
      const sem = semaineAffichee(decal);
      const cr = ((decal ? t.creneauxSemaine : t.creneaux) || []).filter((x) => sem.jours.includes(jourParis(new Date(x.debut))));
      // 07/12, 14h51 (Manu) : dans le planning, seulement les annonces importantes (impact fort),
      // en nom court, une seule étiquette par horaire (« 14:30 · Inflation + Chômage », « 20:00 · FOMC »).
      // 20/12 22h02 (Manu) : les jours fériés américains apparaissent aussi dans le planning (en haut de la journée).
      const eco = ((t.eco && t.eco.evenements) || []).filter((x) => sem.jours.includes(x.jour) && (x.impact === 'fort' || x.impact === 'ferie'));
      const nomCourt = (x) => {
        const o = String(x.titre_origine || '') + ' ' + String(x.titre || '');
        if (x.impact === 'ferie') return /Christmas|No[eë]l/i.test(o) ? 'Férié US · Noël' : /New Year|Nouvel an/i.test(o) ? 'Férié US · Nouvel an' : 'Férié US';
        if (/FOMC|Federal Funds|Fed Chair|Powell/i.test(o)) return 'FOMC';
        if (/Non-Farm|NFP|Average Hourly|Unemployment Rate|emploi non agricole/i.test(o)) return 'Emploi (NFP)';
        if (/Unemployment Claims|Jobless|inscriptions? au chômage|chômage/i.test(o)) return 'Chômage';
        if (/ADP/i.test(o)) return 'Emploi ADP';
        if (/JOLTS/i.test(o)) return 'Offres d’emploi';
        if (/PPI|prix à la production/i.test(o)) return 'Prix production';
        if (/CPI|PCE|inflation|IPC/i.test(o)) return 'Inflation';
        if (/GDP|PIB/i.test(o)) return 'PIB';
        if (/ISM/i.test(o)) return 'ISM';
        if (/Retail Sales|ventes au détail/i.test(o)) return 'Ventes au détail';
        if (/Confidence|Sentiment|confiance/i.test(o)) return 'Confiance conso';
        return String(x.titre || x.titre_origine || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
      };
      const resume = (items) => [...new Set(items.map(nomCourt))].join(' + ');
      const minutesBrut = (iso) => { const p = new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS }).split(':'); return (+p[0]) * 60 + (+p[1]); };
      const minutes = minutesBrut;
      // Un férié n a pas d heure : il se pose en haut de la journée.
      const minutesEco = (x) => x.impact === 'ferie' ? hMin * 60 + 20 : minutesBrut(x.date);
      // Les coachs ont toujours la grille 8h → 21h : il faut de la place pour y déposer un bloc.
      let hMin = 8, hMax = S.coach ? 21 : 18;
      cr.filter((x) => !estJournee(x)).forEach((x) => { hMin = Math.min(hMin, Math.floor(minutes(x.debut) / 60)); hMax = Math.max(hMax, Math.ceil(minutes(x.fin) / 60) || 24); });
      eco.filter((x) => x.impact !== 'ferie').forEach((x) => { const m = minutes(x.date); hMin = Math.min(hMin, Math.floor(m / 60)); hMax = Math.max(hMax, Math.floor(m / 60) + 1); });
      const span = (hMax - hMin) * 60;
      const pct = (m) => Math.max(0, Math.min(100, ((m - hMin * 60) / span) * 100));
      const hhmm = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS });
      const nomType = { live: 'LIVE', coaching: 'COACHING', webinaire: 'WEBINAIRE', evenement: 'ÉVÉNEMENT' };
      // Les annonces proches (moins de 30 min d écart) forment une seule étiquette, comme sur l image.
      const grappes = (jour) => {
        const out = [];
        eco.filter((x) => x.jour === jour).forEach((x) => {
          const m = minutesEco(x); const g = out[out.length - 1];
          if (g && m - g.m <= 30 && (g.items[0].impact === 'ferie') === (x.impact === 'ferie')) g.items.push(x); else out.push({ m, items: [x] });
        });
        return out;
      };
      const libelleJour = (j) => capital(new Date(j + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })).replace('.', '');
      const titreSemaine = (() => {
        const f = (j, o) => new Date(j + 'T12:00:00Z').toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' });
        const a = sem.jours[0], b = sem.jours[4];
        return `${f(a, { day: 'numeric', month: a.slice(5, 7) === b.slice(5, 7) ? undefined : 'long' })} au ${f(b, { day: 'numeric', month: 'long', year: 'numeric' })}`;
      })();
      const maintenant = minutes(new Date().toISOString());
      const teinte = (x) => (/manu|emmanuel/i.test(x.animateur || '') ? 'gris' : 'or');
      const bloc = (x) => estJournee(x) ? `<div class="ac-pl__cr ac-pl__journee" data-ac-cr="${esc(x.id)}" data-debut="${esc(x.debut)}" data-fin="${esc(x.fin)}" ${S.coach ? 'draggable="true" title="Glisser sur un autre jour pour déplacer"' : ''}>
          <b>${esc(String(x.titre).toUpperCase())}</b><span class="ac-pl__titre">Pas de live</span>
          ${S.coach ? `<button type="button" class="ac-pl__suppr" data-ac-creneau-suppr="${esc(x.id)}" aria-label="Supprimer">×</button>` : ''}</div>`
        : `<div class="ac-pl__cr ac-pl__cr--${teinte(x)}" data-ac-cr="${esc(x.id)}" data-debut="${esc(x.debut)}" data-fin="${esc(x.fin)}" ${S.coach ? 'draggable="true" title="Glisser pour déplacer, tirer le bas pour changer la durée, double-clic pour renommer"' : ''} style="top:${pct(minutes(x.debut))}%;height:${pct(minutes(x.fin) || 1440) - pct(minutes(x.debut))}%">
          <b>${esc(nomType[x.type] || 'LIVE')}${x.animateur ? ' · ' + esc(x.animateur) : ''}</b>${x.titre ? `<span class="ac-pl__titre">${esc(x.titre)}</span>` : ''}<span class="ac-num">${hhmm(x.debut)} — ${hhmm(x.fin)}</span>
          ${S.coach ? `<button type="button" class="ac-pl__suppr" data-ac-creneau-suppr="${esc(x.id)}" aria-label="Supprimer ce créneau">×</button><span class="ac-pl__poignee" data-ac-cr-taille aria-hidden="true"></span>` : ''}</div>`;
      const etiquette = (g) => `<div class="ac-pl__eco est-fort est-court" style="top:${pct(g.m)}%" title="${esc(g.items.map((i) => i.titre).join(' · '))}">
          <span>${g.items[0].impact === 'ferie' ? '' : `<b class="ac-num">${esc(g.items[0].heure.replace('h', ':'))}</b> · `}${esc(resume(g.items))}</span></div>`;
      const grille = `<div class="ac-pl ${S.coach ? 'est-editable' : ''}" data-hmin="${hMin}" data-hmax="${hMax}" style="--ac-pl-h:${(hMax - hMin) * (document.documentElement.classList.contains('t360-appli') ? 32 : 38)}px">
          <div class="ac-pl__heures">${Array.from({ length: hMax - hMin + 1 }, (_, i) => `<span style="top:${(i / (hMax - hMin)) * 100}%">${String(hMin + i).padStart(2, '0')}:00</span>`).join('')}</div>
          ${sem.jours.map((j) => `<div class="ac-pl__col ${j === sem.auj ? 'est-auj' : ''}">
            <div class="ac-pl__jour">${esc(libelleJour(j)).toUpperCase()}</div>
            <div class="ac-pl__corps" data-ac-jour="${j}">
              ${Array.from({ length: (hMax - hMin) * 2 }, (_, i) => `<i class="ac-pl__ligne ${i % 2 ? 'est-demi' : ''}" style="top:${(i / ((hMax - hMin) * 2)) * 100}%"></i>`).join('')}
              ${cr.filter((x) => jourParis(new Date(x.debut)) === j).map(bloc).join('')}
              ${grappes(j).map(etiquette).join('')}
              ${j === sem.auj && maintenant > hMin * 60 && maintenant < hMax * 60 ? `<i class="ac-pl__maintenant" style="top:${pct(maintenant)}%"></i>` : ''}
            </div></div>`).join('')}
        </div>`;
      const liste = `<div class="ac-pl-liste">${sem.jours.map((j) => {
          const items = cr.filter((x) => jourParis(new Date(x.debut)) === j).map((x) => estJournee(x) ? { m: -1, html: `<div class="ac-pl-liste__cr ac-pl__journee"><b>${esc(String(x.titre).toUpperCase())}</b><span>Pas de live</span></div>` } : ({ m: minutes(x.debut), html: `<div class="ac-pl-liste__cr ac-pl__cr--${teinte(x)}"><b>${esc(nomType[x.type] || 'LIVE')}${x.animateur ? ' · ' + esc(x.animateur) : ''}</b><span class="ac-num">${hhmm(x.debut)} — ${hhmm(x.fin)}</span></div>` }))
            .concat(grappes(j).map((g) => ({ m: g.m, html: `<div class="ac-pl-liste__eco">${g.items[0].impact === 'ferie' ? '' : `<b class="ac-num">${esc(g.items[0].heure.replace('h', ':'))}</b> · `}${esc(resume(g.items))}</div>` })))
            .sort((a, b) => a.m - b.m);
          // (une journée de vacances ou fériée se range en tête, m = -1)
          return `<div class="ac-pl-liste__jour ${j === sem.auj ? 'est-auj' : ''} ${items.length ? '' : 'est-vide'} ${j < sem.auj ? 'est-passe' : ''}"><h3>${esc(capital(new Date(j + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })))}</h3>${items.length ? items.map((i) => i.html).join('') : '<p class="ac-quiet">Rien de prévu.</p>'}</div>`;
        }).join('')}</div>`;
      // 12/12 (Manu) : case « Planning validé », coachs seulement. Rappel aux coachs le dimanche à 18h si elle n est
      // pas cochée ; à 20h le planning part aux membres si elle l est, sinon nouvelle alerte aux coachs.
      const sv = t.semValide || {};
      const quand = (iso) => new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: PARIS });
      const caseValide = `<span class="ac-pl-valide ${sv.valide_le ? 'est-ok' : ''}"><label><input type="checkbox" data-ac-sem-valide data-lundi="${sem.jours[0]}" ${sv.valide_le ? 'checked' : ''} ${sv.envoye_le ? 'disabled' : ''}> Planning validé</label>
          <small>${sv.envoye_le ? 'Envoyé aux membres · ' + esc(quand(sv.envoye_le)) : sv.valide_le ? 'Part aux membres dimanche à 20h' : 'À valider avant dimanche 18h'}</small></span>`;
      return `<section class="ac-card ac-planning-sem" aria-label="Planning de la semaine">
        <div class="ac-ch ac-pl-tete"><div><h2 class="ac-pl-titre">Planning ${decal === 0 ? 'de la semaine' : decal === 1 ? 'de la semaine prochaine' : decal === -1 ? 'de la semaine dernière' : ''}<span class="ac-i" tabindex="0" role="button" aria-label="Infos du planning"><span aria-hidden="true">i</span><span class="ac-i__bulle" role="tooltip">Toutes les heures sont à l’heure de Paris.<span class="ac-pl-leg-i"><span><i class="ac-pl-pastille ac-pl__cr--or"></i>Nadir</span><span><i class="ac-pl-pastille ac-pl__cr--gris"></i>Manu</span><span><i class="ac-pl-pastille ac-pl-pastille--eco"></i>Annonce éco US</span></span></span></span></h2>
            <div class="ac-pl-nav"><button type="button" data-ac-sem="-1" aria-label="Semaine précédente">‹</button><span class="ac-pl-nav__sem">${esc(titreSemaine)}</span><button type="button" data-ac-sem="1" aria-label="Semaine suivante">›</button>${decal ? '<button type="button" class="ac-pl-nav__auj" data-ac-sem="0">Cette semaine</button>' : ''}</div></div>
          <div class="ac-pl-legende">
          ${S.coach ? '<button type="button" class="ac-btn-l" data-ac-creneau-ouvrir>+ Créneau</button>' : ''}${S.coach ? caseValide : ''}</div></div>
        ${S.coach ? `<div class="ac-pl-palette" data-ac-palette hidden><span class="ac-quiet">Glisse un bloc sur la grille :</span>
          ${PRESETS.map((p, i) => `<span class="ac-pl-preset ${p.journee ? 'ac-pl__journee' : `ac-pl__cr--${/manu/i.test(p.animateur) ? 'gris' : 'or'}`}" draggable="true" data-ac-preset="${i}"><b>${esc(p.nom)}</b><small>${p.journee ? 'journée' : p.duree / 60 + ' h'}</small></span>`).join('')}
          <button type="button" class="ac-btn-l" data-ac-form-detail aria-expanded="false">Saisie détaillée</button>
          <button type="button" class="ac-pl-fermer" data-ac-palette-fermer aria-label="Fermer">× Fermer</button></div>` : ''}
        ${S.coach ? `<form class="ac-pl-form" data-ac-creneau-form hidden>
          <label>Jour <select name="jour">${sem.jours.map((j) => `<option value="${j}">${esc(libelleJour(j))}</option>`).join('')}</select></label>
          <label>Début <input name="debut" type="time" value="15:00" step="900" required></label>
          <label>Fin <input name="fin" type="time" value="17:00" step="900" required></label>
          <label>Type <select name="type"><option value="live">Live</option><option value="coaching">Coaching</option><option value="webinaire">Webinaire</option><option value="evenement">Événement</option><option value="vacances">Vacances (journée)</option><option value="ferie">Férié (journée)</option></select></label>
          <label>Animé par <input name="animateur" maxlength="40" placeholder="Manu, Nadir…"></label>
          <label>Titre (facultatif) <input name="titre" maxlength="80"></label>
          <button type="submit" class="ac-ck-go">Ajouter</button>
          <button type="button" class="ac-btn-l" data-ac-form-fermer>Annuler</button>
          ${!cr.length ? '<button type="button" class="ac-btn-l" data-ac-creneau-copier>Recopier la semaine précédente</button>' : ''}
          <p class="ac-pl-form__erreur" data-ac-creneau-erreur hidden></p>
        </form>` : ''}
        ${!cr.length && !eco.length && !S.coach ? `<div class="ac-row ac-row--vide"><div class="ac-x"><div class="ac-t">Le planning ${decal > 0 ? 'de cette semaine' : 'de la semaine'} n’est pas encore publié.</div><div class="ac-s">Il arrive le dimanche.</div></div></div>` : grille + liste}
      </section>`;
    })() : '';

    /* À SURVEILLER AUJOURD HUI (rendu plus visible, 02/12) : un bandeau en haut de l Accueil.
       Chaque annonce du jour en tuile ; la PROCHAINE est mise en avant avec un compte à rebours,
       celles déjà passées s estompent. Les annonces fortes portent un liseré or plein. */
    const carteEco = (() => {
      const e = t.eco;
      if (!e) return '';
      // 16/12 11h36 (Manu) : seulement les annonces fortes, plus les indices du Michigan (2 étoiles).
      // Les jours fériés restent (marché fermé ou réduit). Plus d ADP, PMI, pétrole ni inscriptions au chômage ici.
      const retenue = (x) => x.impact === 'fort' || x.impact === 'ferie' || /\bUoM\b|Michigan/i.test(String(x.titre_origine || x.titre || ''));
      const ev = (e.evenements || []).filter((x) => x.jour === auj && retenue(x));
      const maintenant = Date.now();
      const prochaine = ev.find((x) => new Date(x.date).getTime() > maintenant - 60000);
      const badge = (x) => x.impact === 'fort' ? '<span class="ac-imp">Fort</span>' : x.impact === 'moyen' ? '<span class="ac-pill">Moyen</span>' : x.impact === 'ferie' ? '<span class="ac-pill">Férié</span>' : '<span class="ac-pill ac-pill--doux">Suivi</span>';
      return `<section class="ac-card ac-tuile ac-eco2 ${ev.some((x) => x.impact === 'fort') ? 'a-du-fort' : ''}" aria-label="Annonces économiques du jour">
        <div class="ac-eco2__tete"><div class="ac-k">${ev.length ? '<span class="ac-pulse"></span>' : ''}À surveiller aujourd’hui</div>
          ${prochaine ? `<div class="ac-eco2__prochaine">Prochaine annonce <b class="ac-num" data-ac-eco-compte="${esc(prochaine.date)}">—</b></div>` : ''}</div>
        ${e.indisponible ? '<p class="ac-eco2__vide">Le calendrier économique est indisponible pour le moment.</p>'
          : ev.length ? `<div class="ac-eco2__liste">${ev.map((x) => {
              const passee = new Date(x.date).getTime() < maintenant - 60000;
              return `<div class="ac-eco2__item ${x.impact === 'fort' ? 'est-fort' : ''} ${passee ? 'est-passee' : ''} ${x === prochaine ? 'est-prochaine' : ''}" title="${esc(x.titre_origine)}">
                <div class="ac-eco2__h ac-num">${esc(x.heure)}</div>
                <div class="ac-eco2__t">${esc(x.titre)}</div>
                <div class="ac-eco2__bas">${badge(x)}</div>
              </div>`; }).join('')}</div>`
          // 14/12 13h08 (Manu) : sans annonce, même présentation qu une annonce (une tuile), sans niveau.
          : '<div class="ac-eco2__liste"><div class="ac-eco2__item est-vide"><div class="ac-eco2__h ac-num">—</div><div class="ac-eco2__t">Aucune annonce prévue aujourd’hui</div></div></div>'}
        <p class="ac-eco2__pied">Heure de Paris · annonces américaines · source ${esc(e.source || 'Forex Factory')}</p>
      </section>`;
    })();

    const cartePropFirm = compte ? (() => {
      const pnl = tc.filter((x) => x.account_id === compte.id).reduce((a, x) => a + (parseFloat(x.pnl) || 0), 0);
      const ini = parseFloat(compte.initial_balance) || 0;
      const perteMax = parseFloat(compte.max_total_loss);
      const marge = isFinite(perteMax) && perteMax > 0 ? Math.max(0, perteMax + Math.min(0, pnl)) : null;
      return `<div class="ac-card ac-pf">
        <div class="ac-ch"><h2>Mon compte prop firm</h2><button type="button" class="ac-lien" data-cm-quitter-vers="journal">Détail</button></div>
        <div class="ac-in"><div class="ac-s ac-quiet">${esc([compte.name, compte.type].filter(Boolean).join(' · '))}</div>
          <div class="ac-jauge"><div class="ac-hd"><span>Solde estimé</span><span class="ac-num">${nombre(ini + pnl, 0)} $</span></div>
            <div class="ac-hd ac-hd--sous"><span>Résultat depuis l’ouverture</span><span class="ac-num ${pnl > 0 ? 'ac-pos' : pnl < 0 ? 'ac-neg' : ''}">${signe(pnl, 0)} $</span></div></div>
          ${marge != null ? `<div class="ac-jauge"><div class="ac-hd"><span>Marge avant la perte max</span><span class="ac-num">${nombre(marge, 0)} / ${nombre(perteMax, 0)}</span></div><div class="ac-bar ac-bar--dd"><i style="width:${Math.round(100 * marge / perteMax)}%"></i></div></div>` : ''}
          <p class="ac-risque">Calcul à partir des trades saisis dans ton journal.</p>
        </div></div>`;
    })() : '';

    const carteSalons = accompagne ? `
      <div class="ac-card">
        <div class="ac-ch"><h2>Salons</h2><button type="button" class="ac-lien" data-cm-aller="annonces">Communauté</button></div>
        ${salons.length ? salons.map((s) => {
          const m = parSalon[s.id]; const n = S.nonLus[s.id] || 0;
          return `<button type="button" class="ac-row" data-cm-aller="${esc(s.id)}"><div class="ac-x"><div class="ac-t ${n ? 'ac-gras' : ''}"><span class="ac-hash">${esc(s.icone)}</span> ${esc(s.nom)}</div>
            <div class="ac-s">${m ? `${esc(m.auteur_nom)} : ${esc(String(m.contenu).slice(0, 60))}` : ''}</div></div>${n ? `<span class="ac-cnt ac-num">${n}</span>` : '<span class="ac-quiet">à jour</span>'}</button>`;
        }).join('') : `<div class="ac-row ac-row--vide"><div class="ac-x"><div class="ac-t">La communauté démarre.</div><div class="ac-s">Présente-toi pour lancer les échanges.</div></div><button type="button" class="ac-btn-l" data-cm-aller="presentations">Me présenter</button></div>`}
      </div>` : '';

    const carteFormation = formation ? `
      <div class="ac-card ac-reprise">
        <div class="ac-ch"><h2>Ta formation</h2><button type="button" class="ac-lien" data-cm-quitter-vers="formation">Ouvrir</button></div>
        <div class="ac-in">
          <div class="ac-reprise__haut"><div class="ac-v ac-num">${pctFormation == null ? '—' : pctFormation}<small>%</small></div><div class="ac-s ac-quiet">${vues.size} leçon${vues.size > 1 ? 's' : ''} vue${vues.size > 1 ? 's' : ''} sur ${total || '—'}</div></div>
          ${pctFormation != null ? `<div class="ac-bar"><i style="width:${pctFormation}%"></i></div>` : ''}
          ${leconReprise ? `<button type="button" class="ac-btn-g" data-ac-lecon="${esc(leconReprise.id)}">${I.play}Reprendre : ${esc(leconReprise.titre || 'la leçon suivante')}</button>`
            : `<button type="button" class="ac-btn-g" data-cm-quitter-vers="formation">${I.play}Commencer la formation</button>`}
        </div></div>` : '';

    /* Le lien d affiliation, en petite carte au-dessus de la date (Nadir, 02/12). Si le lien ne se
       charge pas, la carte DIT pourquoi au coach (motif du serveur) : un « n a pas pu être chargé »
       muet ne permet pas de savoir si c est la session, le site ou une clé absente. */
    // 04/12 (Manu) : retiré de l Accueil. 14/12 12h41 (Manu) : revient en bas de la carte « Le brief du jour »,
    // le bouton « Lire le brief » montant en haut à droite. Le lien est celui du membre connecté (mon_affiliation).
    // 14/12 (Manu) : titre « Ton lien d affiliation » comme celui du brief, une phrase sur les 20 %, lien non visible, juste Copier.
    // 14/12 13h38 (Manu) : à droite, une vignette comme celle de la salle live : « 20 % » et sa petite flèche.
    // Toucher la vignette copie le lien du membre (sans lien chargé : « Indisponible pour le moment »).
    const vignAff = (attr) => `<button type="button" class="ac-piece" ${attr} aria-label="Copier mon lien d’affiliation"><svg viewBox="0 0 56 56" aria-hidden="true"><defs><radialGradient id="acvPieceFond" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#2a2721"/><stop offset="1" stop-color="#0e0d0b"/></radialGradient><linearGradient id="acvPieceOr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#e8b84b"/><stop offset="1" stop-color="#9a6a14"/></linearGradient></defs><circle cx="28" cy="28" r="25.5" fill="url(#acvPieceFond)" stroke="url(#acvPieceOr)" stroke-width="2"/><circle cx="28" cy="28" r="20.5" fill="none" stroke="url(#acvPieceOr)" stroke-width=".8" opacity=".45"/><path d="M12 22a17 17 0 0 1 22-11" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".18"/><text x="28" y="33" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-weight="700" font-size="14.5" letter-spacing="-.2" fill="url(#acvPieceOr)">20%</text></svg><span class="ac-piece__lab" aria-hidden="true"></span><i class="ac-vign__fl">${I.copie}</i></button>`;
    const carteAffiliation = `<div class="ac-ligne3 ac-aff2"><div class="ac-ligne3__txt"><div class="ac-k">Ton lien d’affiliation</div><p class="ac-aff2__p">Nous rémunérons la recommandation,<br>à hauteur de 20 % de commission hors taxe.</p></div>${af && af.actif && af.lien
      ? vignAff(`data-ac-partager="${esc(af.lien)}"`)
      : vignAff(`data-ac-copier-vide="${esc(af && af.actif === false ? 'En pause' : 'Indisponible')}" title="${esc(S.coach && t.affiliationErreur ? 'Motif : ' + t.affiliationErreur : '')}"`)}</div>`;

    /* Le brief du jour : l archive publique du site (trader360.fr/brief/AAAA-MM-JJ), en semaine. */
    const jourSemaine = new Date(auj + 'T12:00:00Z').getUTCDay();
    // 14/12 13h42 (Manu) : plus de date ; à droite, la bannière « Brief marché » sur fond foncé, entourage or,
    // avec sa petite flèche (image assets/brief-vignette-sombre.png, tirée de brief-header-v3.jpg). Toucher la vignette ouvre le brief.
    const carteBrief = `<div class="ac-card ac-tuile ac-brief"><div class="ac-in">
        <div class="ac-ligne3"><div class="ac-ligne3__txt"><div class="ac-k">${jourSemaine === 0 || jourSemaine === 6 ? 'Le dernier brief de la semaine' : 'Le brief du jour'}</div><p class="ac-aff2__p">Les zones à surveiller sur le S&amp;P 500, l’agenda économique,<br>la volatilité et le contexte de marché, avant l’ouverture.</p></div>
          <button type="button" class="ac-vign ac-vign--brief" data-t360-fenetre="brief" aria-label="Lire le brief du jour"><img src="/assets/brief-vignette-sombre.png" alt="" width="420" height="155"><i class="ac-vign__fl">${I.fleche}</i></button></div>
        ${''/* 23/12 16h42 (Manu) : brief et rapport hebdo dans le même bloc, un trait or entre les deux. */}
        <i class="ac-trait-or" aria-hidden="true"></i>
        <div class="ac-ligne3"><div class="ac-ligne3__txt"><div class="ac-k">Ton rapport hebdo</div><p class="ac-aff2__p">Ton score, ton axe prioritaire et ton plan d’action,<br>chaque dimanche à 18h si tu as tradé dans la semaine.</p></div>
          <button type="button" class="ac-vign ac-vign--brief" data-t360-fenetre="rapports" aria-label="Lire mon dernier rapport de la semaine"><img src="/assets/rapport-vignette-sombre.png?v=2" alt="" width="420" height="155"><i class="ac-vign__fl">${I.fleche}</i></button></div>
      </div></div>`;
    // 23/12 16h19 (Manu) : le lien d affiliation a son petit bloc, juste sous « À surveiller aujourd hui ».
    const carteLienAff = `<div class="ac-card ac-tuile ac-affil"><div class="ac-in">${carteAffiliation}</div></div>`;

    /* CARRÉ COACHING (07/12, Manu et Nadir) : après chaque coaching où le membre a pris la parole, la salle live
       range ici, toute seule, ce qui s'est dit pour lui et ses consignes. Le dernier en entier, les précédents repliés. */
    /* 16/12 19h12 (Manu) : le coaching se fait sur réservation. Le membre réserve sa place ici ; le coach voit,
       pour chaque coaching à venir, le nombre de réservations et les noms. Les récaps restent réservés aux coachs. */
    const resas = t.resas || [];
    // 16/12 19h41 (Manu) : un coaching commencé n est plus à réserver ; on montre les suivants.
    const coachingsAVenir = (t.coachingsAVenir || t.creneaux || []).filter((x) => x.type === 'coaching' && new Date(x.debut).getTime() > Date.now())
      .sort((a, b) => new Date(a.debut) - new Date(b.debut)).slice(0, 3);
    // 16/12 19h49 (Manu) : la date en gros et centrée, l heure en dessous (pas de coupure au milieu de la ligne).
    const quandC = (x) => `<span class="ac-resa__jour">${esc(capital(new Date(x.debut).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PARIS })))}</span><span class="ac-resa__heure">à ${heure(x.debut)}</span>`;
    const blocResa = !coachingsAVenir.length
      ? '<p class="ac-quiet ac-pts-vide">Aucun coaching programmé pour l’instant. Les prochains apparaîtront ici, à réserver.</p>'
      : ctx.S.coach
        ? coachingsAVenir.map((x) => {
          const qui = resas.filter((r) => r.creneau_id === x.id && !r.annule_le);
          const annules = resas.filter((r) => r.creneau_id === x.id && r.annule_le);
          const quandA = (iso) => `${new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: PARIS })} à ${heure(iso)}`;
          // 20/12 10h55 (Manu) : présentation coach refaite (date et heure en ligne, compteur en pastille, noms en puces avec initiales).
          const initiales = (n) => String(n || 'M').trim().split(/\s+/).slice(0, 2).map((m) => m[0] || '').join('').toUpperCase();
          return `<div class="ac-resa ac-resa--coach"><div class="ac-resa__tete"><span class="ac-resa__jour2">${esc(capital(new Date(x.debut).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PARIS })))}</span><span class="ac-resa__h2">${heure(x.debut)}</span></div>
            <div class="ac-resa__nb"><b class="ac-num">${qui.length}</b> ${qui.length > 1 ? 'réservations' : 'réservation'}</div>
            ${qui.length ? `<ul class="ac-resa__noms">${qui.map((r) => `<li><span class="ac-resa__ini" aria-hidden="true">${esc(initiales(r.nom))}</span><span class="ac-resa__nom">${esc(r.nom || 'Membre')}</span></li>`).join('')}</ul>` : ''}
            ${annules.length ? `<div class="ac-resa__nb ac-resa__nb--annul"><b class="ac-num">${annules.length}</b> ${annules.length > 1 ? 'annulations' : 'annulation'}</div>
              <ul class="ac-resa__noms ac-resa__noms--annul">${annules.map((r) => `<li>${esc(r.nom || 'Membre')} <span class="ac-quiet">annulé le ${esc(quandA(r.annule_le))}</span></li>`).join('')}</ul>` : ''}</div>`;
        }).join('')
        : `<p class="ac-resa__regle"><strong class="ac-resa__fort">Le coaching se fait sur réservation. Réserve ta place pour qu’on sache qui sera là.</strong> Nous prenons le temps de t’aider. Nous comptons sur toi pour ta présence. Si tu ne peux plus venir, préviens-nous au plus vite en annulant ta réservation.</p>
          ${coachingsAVenir.map((x) => {
            const moiDedans = resas.some((r) => r.creneau_id === x.id && r.user_id === S.moi && !r.annule_le);
            return `<div class="ac-resa"><div class="ac-resa__t">${quandC(x)}</div>
              ${moiDedans
                ? `<div class="ac-resa__ok"><span class="ac-pill ac-pill--or">Place réservée</span><button type="button" class="ac-btn-l" data-ac-resa-annuler="${esc(x.id)}">Je ne peux plus venir</button></div>`
                : `<button type="button" class="ac-btn-g" data-ac-resa="${esc(x.id)}">Réserver ma place</button>`}</div>`;
          }).join('')}`;
    const carteCoaching = (() => {
      const rc = ctx.S.coach ? (t.coaching || []).filter((r) => r && r.resume) : [];
      const dateC = (d) => capital(new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PARIS }));
      const corps = (r) => `<p class="ac-co__resume">${esc(r.resume)}</p>${(r.consignes || []).length ? `<div class="ac-k ac-co__k">Tes consignes</div><ul class="ac-pts">${r.consignes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
      return `<div class="ac-card ac-resume ac-coaching">
        <div class="ac-ch"><h2>Coaching</h2>${ctx.S.coach ? '<span class="ac-lien">réservations</span>' : '<span class="ac-lien">sur réservation</span>'}</div>
        <div class="ac-in">
          ${blocResa}
          ${ctx.S.coach ? `<div class="ac-k ac-co__k ac-co__k--recap">Récap automatique</div>${rc.length ? `<div class="ac-rm-top"><span class="ac-pill ac-pill--or">${esc(dateC(rc[0].date_seance))}</span></div>${corps(rc[0])}
            ${rc.slice(1).map((r) => `<details class="ac-co__avant"><summary>${esc(dateC(r.date_seance))}</summary>${corps(r)}</details>`).join('')}`
          : '<p class="ac-quiet ac-pts-vide">Après chaque coaching où tu prends la parole, tu retrouves ici ce qui s’est dit pour toi et tes consignes.</p>'}` : ''}
        </div></div>`;
    })();

    /* ══ LES BLOCS, ET LEUR DISPOSITION PERSONNALISABLE (Nadir, 02/12) ══════════════
       Chaque bloc a une place : « large » (toute la largeur) ou une colonne (g / d).
       La disposition (ordre, colonne, masqués) est enregistrée dans profils.accueil. */
    const blocs = accompagne ? {
      annonce: { titre: 'Annonce importante', html: carteAnnonce },
      kpis: { titre: 'Mes chiffres', html: kpis },
      question: { titre: 'Question du jour', html: carteQuestionJour },
      live: { titre: 'Prochain live', html: carteLive },
      eco: { titre: 'À surveiller aujourd’hui', html: carteEco },
      codes: { titre: 'Codes promo prop firms', html: carteCodes },
      brief: { titre: 'Le brief du jour', html: carteBrief },
      affil: { titre: 'Ton lien d’affiliation', html: carteLienAff },
      seance: { titre: 'Résumé de la dernière séance', html: carteSeance },
      coaching: { titre: 'Coaching', html: carteCoaching },
      questions: { titre: 'Tes questions', html: carteQuestions },
      trades: { titre: 'Tes derniers trades', html: carteTrades },
      planning: { titre: 'Planning de la semaine', html: cartePlanningSemaine },
      salons: { titre: 'Salons', html: carteSalons },
    } : {
      eco: { titre: 'À surveiller aujourd’hui', html: carteEco },
      codes: { titre: 'Codes promo prop firms', html: carteCodes },
      formation: { titre: 'Ta formation', html: carteFormation },
      brief: { titre: 'Le brief du jour', html: carteBrief },
      affil: { titre: 'Ton lien d’affiliation', html: carteLienAff },
    };
    const dispo = disposition(ctx, Object.keys(blocs));
    const edition = !!ctx.edition;
    const enveloppe = (id) => {
      const b = blocs[id]; const masque = dispo.masques.includes(id);
      if ((!b.html || masque) && !edition) return '';
      return `<div class="ac-bloc ${masque ? 'est-masque' : ''}" data-ac-bloc="${id}" ${edition ? 'draggable="true"' : ''}>
        ${edition ? `<div class="ac-bloc__barre"><span class="ac-bloc__poignee" aria-hidden="true">⠿</span><b>${esc(b.titre)}</b>
          <span class="ac-bloc__outils">
            <button type="button" data-ac-dispo="haut" title="Monter">↑</button><button type="button" data-ac-dispo="bas" title="Descendre">↓</button>
            <button type="button" data-ac-dispo="col" title="Changer de place">${dispo.col[id] === 'large' ? '▭ Pleine largeur' : dispo.col[id] === 'g' ? '◧ Gauche' : '◨ Droite'}</button>
            <button type="button" data-ac-dispo="masquer">${masque ? 'Afficher' : 'Masquer'}</button>
          </span></div>` : `<button type="button" class="ac-poignee" data-ac-poignee aria-label="Déplacer le bloc ${esc(b.titre)}" title="Glisser pour déplacer"><svg viewBox="0 0 24 10" aria-hidden="true"><circle cx="6" cy="3" r="1.4"/><circle cx="12" cy="3" r="1.4"/><circle cx="18" cy="3" r="1.4"/><circle cx="6" cy="7.5" r="1.4"/><circle cx="12" cy="7.5" r="1.4"/><circle cx="18" cy="7.5" r="1.4"/></svg></button>`}
        ${b.html || `<div class="ac-card ac-bloc__vide">${esc(b.titre)} : rien à afficher pour l’instant.</div>`}</div>`;
    };
    // Les segments : un bloc « large » seul, ou une rangée à deux colonnes jusqu au prochain large.
    const segments = [];
    dispo.ordre.forEach((id) => {
      if (!blocs[id]) return;
      const c = dispo.col[id] || 'g';
      if (c === 'large') { segments.push({ large: id }); return; }
      let dernier = segments[segments.length - 1];
      if (!dernier || dernier.large) { dernier = { g: [], d: [] }; segments.push(dernier); }
      dernier[c === 'd' ? 'd' : 'g'].push(id);
    });
    const corps = segments.map((sg) => {
      if (sg.large) return enveloppe(sg.large);
      const g = sg.g.map(enveloppe).join(''), d = sg.d.map(enveloppe).join('');
      if (!g && !d) return '';
      return `<section class="ac-grid ${!g || !d ? 'ac-grid--une' : ''}">${g ? `<div class="ac-col" data-ac-col="g">${g}</div>` : ''}${d ? `<div class="ac-col" data-ac-col="d">${d}</div>` : ''}</section>`;
    }).join('');

    // La pastille « Annonce du jour », à côté de la checklist, seulement s il y a une annonce non lue.
    const luA = S.lectures && S.lectures.annonces ? new Date(S.lectures.annonces) : null;
    const annonceNonLue = accompagne && (t.annonces || []).some((m) => m.user_id !== S.moi && (!luA || new Date(m.created_at) > luA));

    return `
      <div class="ac ac--v2 ${edition ? 'ac--edition' : ''}">
        ${bandeau}
        <div class="ac-wrap">
          <section class="ac-hello">
            <div>${document.documentElement.classList.contains('t360-appli') ? `` : ''}<span class="ac-hello-logo" role="img" aria-label="Trader 360"><img src="/assets/marque/t360-logo-metal.png?v=3" alt="" width="2100" height="394"></span><img class="ac-hello-icone" src="/assets/marque/t360-icone-barre-or.png" alt="" width="164" height="130"><h1>Bonjour${S.prenom ? ` <span>${esc(S.prenom)}</span>` : ''}</h1>${phrases.length ? `<p class="ac-sub">${phrases.join(' ')}</p>` : ''}</div>
            <div class="ac-hello-r">
              ${''/* 04/12, 14h52 (Manu) : la date n est plus ici, elle est dans la barre du haut avec l heure de Paris. */}
              <button type="button" class="ac-moi ac-cloche" data-notif-ouvrir aria-haspopup="dialog" aria-label="Notifications de la communauté"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path class="ac-ico-f" d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8z"/><path class="ac-ico-t" d="M10.3 20a1.94 1.94 0 0 0 3.4 0"/></svg><b class="t360-nav__nb" data-notif-nb hidden>0</b></button>
              ${S.coach ? `${''/* 04/12, 17h33 (Manu) : les coachs ont leurs deux boutons sur l Accueil. Jamais pour un élève. */}
              ${(window.T360Appli && window.T360Appli.ouvrirAdmin) || window.T360AdminSite ? `<button type="button" class="ac-moi ac-coachbtn" data-ac-admin aria-label="Admin" title="Admin"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect class="ac-ico-f" x="5" y="4" width="14" height="17" rx="2.5"/><rect class="ac-ico-p" x="9" y="2.5" width="6" height="3.5" rx="1"/><path class="ac-ico-t" d="M8.5 11.5h7M8.5 15h4.5"/></svg><b class="t360-nav__nb" data-ac-admin-nb hidden>0</b></button>` : ''}
              <button type="button" class="ac-moi ac-coachbtn" data-cm-quitter-vers="coach" aria-label="Back-office" title="Back-office"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect class="ac-ico-f" x="3" y="3.4" width="18" height="17.2" rx="4"/><rect class="ac-ico-p" x="6.6" y="12.4" width="2.6" height="5" rx="1.1"/><rect class="ac-ico-p" x="10.7" y="9.6" width="2.6" height="7.8" rx="1.1"/><rect class="ac-ico-p" x="14.8" y="6.8" width="2.6" height="10.6" rx="1.1"/></svg></button>` : ''}
              ${document.documentElement.classList.contains('t360-appli') ? `<button type="button" class="ac-hello-cloche" data-ac-cloche-appli aria-label="Notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><i class="ac-hello-cloche__n" data-ac-cloche-n hidden></i></button>` : ''}
              <button type="button" class="ac-moi" data-profil-ouvrir data-profil-rond aria-haspopup="dialog" aria-label="Mon profil">${esc(initiales(S.prenom || '?'))}</button>
              <div class="ac-pastilles">
              ${annonceNonLue ? `<button type="button" class="ac-ck ac-ck--annonce" data-cm-aller="annonces"><svg class="ac-i" viewBox="0 0 24 24"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M16 8a5 5 0 0 1 0 8"/></svg><span>Annonce du jour</span><span class="ac-ck-go">Lire</span></button>` : ''}
              ${''/* 04/12, 16h32 (Manu) : la checklist est devenue le premier bloc de la rangée des chiffres. */}
              </div></div>
          </section>
          ${stories}
          ${edition ? `<div class="ac-edition-barre"><span><b>Personnaliser le dashboard</b> : glisse les blocs, change-les de colonne, masque ceux qui ne te servent pas.</span>
            <span><button type="button" class="ac-btn-l" data-ac-dispo-reset>Disposition d’origine</button> <button type="button" class="ac-ck-go ac-edition-fin" data-ac-dispo-fin>Terminé</button></span></div>` : ''}
          ${cartePerso}
          ${corps}
        </div>
      </div>`;
  }

  /* ── La disposition : enregistrée par membre (profils.accueil), sinon celle d origine ── */
  /* 04/12 (Manu) : en haut quatre petits blocs au même format (Prochain live, À surveiller,
     Le brief du jour, Codes promo), puis le planning, le résumé de la séance, tes questions.
     Retour 14h43 : les chiffres en haut, le résumé de séance sous le brief (pas de vide),
     questions et salons dans une colonne, derniers trades à côté.
     v: 3 → une disposition enregistrée avant cette version n est plus reprise. */
  const ORIGINE = {
    // 16/12 11h35 (Manu) : la disposition de Manu devient celle de tout le monde. Sur ordinateur : live puis
    // « À surveiller aujourd hui » à gauche, brief puis codes promo à droite, le planning en pleine largeur dessous.
    // v5 : les dispositions enregistrées avant (v4) sont ignorées, tout le monde repart de celle-ci.
    v: 5,
    ordre: ['annonce', 'kpis', 'question', 'live', 'eco', 'affil', 'brief', 'codes', 'formation', 'planning', 'seance', 'coaching', 'salons', 'questions', 'trades'],
    col: { annonce: 'large', kpis: 'large', question: 'large', live: 'g', eco: 'g', affil: 'g', brief: 'd', codes: 'd', formation: 'g', planning: 'large', seance: 'g', coaching: 'd', salons: 'g', questions: 'g', trades: 'd' },
    masques: [],
  };
  let _dispo = null;
  function disposition(ctx, ids) {
    const d = _dispo || ORIGINE;
    // Un bloc nouveau (absent de la disposition enregistrée) prend sa place d origine.
    const ordre = d.ordre.filter((x) => ids.includes(x));
    // 23/12 : le lien d affiliation suit « À surveiller », même colonne, où que le membre les ait mis.
    const col = { ...ORIGINE.col, ...(d.col || {}) }, SUIT = { affil: 'eco' };
    ids.forEach((x) => {
      if (ordre.includes(x)) return;
      const avant = ordre.indexOf(SUIT[x]);
      if (avant >= 0) { ordre.splice(avant + 1, 0, x); if (!d.col || !d.col[x]) col[x] = col[SUIT[x]]; } else ordre.splice(Math.max(0, ORIGINE.ordre.indexOf(x)), 0, x);
    });
    return { ordre, col, masques: (d.masques || []).filter((x) => ids.includes(x)) };
  }
  async function chargerDisposition(moi) {
    if (_dispo !== null) return;
    _dispo = false;
    try { const { data } = await Promise.race([window.supabaseClient.from('profils').select('accueil').eq('user_id', moi).maybeSingle(), new Promise((_, ko) => setTimeout(() => ko(new Error('délai')), 4000))]); if (data && data.accueil && Array.isArray(data.accueil.ordre) && (data.accueil.v || 0) >= ORIGINE.v) _dispo = data.accueil; } catch (e) { /* origine */ }
  }
  async function enregistrerDisposition(moi, d) {
    _dispo = d;
    try { await window.supabaseClient.from('profils').upsert({ user_id: moi, accueil: d }, { onConflict: 'user_id' }); } catch (e) { console.warn('[ACCUEIL] disposition non enregistrée', e && e.message); }
  }

  /* ── LE PLANNING ÉDITABLE (lot 2, 02/12) ─────────────────────────────────────
     Navigation de semaine pour tous ; pour les coachs : déposer un bloc prêt, déplacer un
     bloc (jour et heure), étirer son bas pour la durée, double-clic pour l animateur / le titre.
     Pas de 15 min, durée minimale 30 min, tout à l heure de Paris. */
  function brancherPlanning(centre, ctx) {
    centre.querySelectorAll('[data-ac-sem]').forEach((b) => b.addEventListener('click', () => {
      const v = +b.dataset.acSem; ctx.semaine = v === 0 ? 0 : (ctx.semaine || 0) + v; afficher(centre, ctx);
    }));
    centre.querySelectorAll('[data-ac-sem-valide]').forEach((cb) => cb.addEventListener('change', async () => {
      cb.disabled = true;
      const { error } = await window.supabaseClient.from('planning_semaines').upsert({ lundi: cb.dataset.lundi, valide_le: cb.checked ? new Date().toISOString() : null }, { onConflict: 'lundi' });
      if (error) { cb.checked = !cb.checked; cb.disabled = false; alert('Enregistrement impossible. Réessaie.'); return; }
      afficher(centre, ctx);
    }));
    const pl = centre.querySelector('.ac-pl.est-editable'); if (!pl) return;
    const hMin = +pl.dataset.hmin, hMax = +pl.dataset.hmax, span = (hMax - hMin) * 60;
    const c = window.supabaseClient;
    const versIso = (jour, minutes) => {
      const hm = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
      for (const dec of ['+01:00', '+02:00']) { const d = new Date(`${jour}T${hm}:00${dec}`); if (d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS }) === hm) return d.toISOString(); }
      return new Date(`${jour}T${hm}:00+01:00`).toISOString();
    };
    const minutesA = (corps, y) => { const r = corps.getBoundingClientRect(); const m = hMin * 60 + ((y - r.top) / r.height) * span; return Math.max(hMin * 60, Math.min(hMax * 60 - 30, Math.round(m / 15) * 15)); };
    const minutesDe = (iso) => { const p = new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS }).split(':'); return (+p[0]) * 60 + (+p[1]); };
    const erreur = (msg) => { alert(msg); };
    let glisse = null;
    centre.querySelectorAll('[data-ac-preset]').forEach((el) => el.addEventListener('dragstart', (e) => { glisse = { preset: PRESETS[+el.dataset.acPreset] }; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', 'preset'); }));
    centre.querySelectorAll('[data-ac-cr]').forEach((el) => el.addEventListener('dragstart', (e) => {
      if (e.target.closest('[data-ac-cr-taille]')) { e.preventDefault(); return; }
      const r = el.getBoundingClientRect();
      glisse = { id: el.dataset.acCr, duree: (new Date(el.dataset.fin) - new Date(el.dataset.debut)) / 60000, decalageY: e.clientY - r.top, journee: el.classList.contains('ac-pl__journee') };
      e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'bloc');
    }));
    centre.querySelectorAll('[data-ac-jour]').forEach((corps) => {
      corps.addEventListener('dragover', (e) => { if (glisse) { e.preventDefault(); corps.classList.add('est-depot'); } });
      corps.addEventListener('dragleave', () => corps.classList.remove('est-depot'));
      corps.addEventListener('drop', async (e) => {
        e.preventDefault(); corps.classList.remove('est-depot');
        if (!glisse) return;
        const g = glisse; glisse = null;
        const jour = corps.dataset.acJour;
        const journee = (g.preset && g.preset.journee) || g.journee;
        const debutM = journee ? 8 * 60 : minutesA(corps, e.clientY - (g.decalageY || 0));
        const duree = journee ? 720 : (g.preset ? g.preset.duree : g.duree);
        const finM = Math.min(24 * 60 - 15, debutM + duree);
        const res = g.preset
          ? await c.from('planning_creneaux').insert({ debut: versIso(jour, debutM), fin: versIso(jour, finM), type: g.preset.type, animateur: g.preset.animateur, titre: g.preset.titre || '' })
          : await c.from('planning_creneaux').update({ debut: versIso(jour, debutM), fin: versIso(jour, finM) }).eq('id', g.id);
        if (res.error) return erreur('Le planning n’a pas été modifié : ' + res.error.message);
        afficher(centre, ctx);
      });
    });
    // Étirer le bas d un bloc : la durée suit la souris, enregistrée au relâchement.
    centre.querySelectorAll('[data-ac-cr-taille]').forEach((h) => h.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const bloc = h.closest('[data-ac-cr]'); const corps = bloc.closest('[data-ac-jour]');
      const debutM = minutesDe(bloc.dataset.debut);
      let finM = minutesDe(bloc.dataset.fin);
      const bouger = (ev) => { finM = Math.max(debutM + 30, minutesA(corps, ev.clientY)); bloc.style.height = ((finM - debutM) / span) * 100 + '%'; };
      const lacher = async () => {
        window.removeEventListener('pointermove', bouger); window.removeEventListener('pointerup', lacher);
        const { error } = await c.from('planning_creneaux').update({ fin: versIso(corps.dataset.acJour, finM) }).eq('id', bloc.dataset.acCr);
        if (error) erreur('La durée n’a pas été enregistrée : ' + error.message);
        afficher(centre, ctx);
      };
      window.addEventListener('pointermove', bouger); window.addEventListener('pointerup', lacher);
    }));
    // Double-clic : l animateur et le titre.
    centre.querySelectorAll('[data-ac-cr]').forEach((el) => el.addEventListener('dblclick', async () => {
      const qui = prompt('Animé par (Nadir, Manu… ou vide) :', (el.querySelector('b').textContent.split('·')[1] || '').trim());
      if (qui === null) return;
      const titre = prompt('Titre (facultatif) :', (el.querySelector('.ac-pl__titre') || {}).textContent || '');
      if (titre === null) return;
      const { error } = await c.from('planning_creneaux').update({ animateur: qui.trim().slice(0, 40), titre: titre.trim().slice(0, 80) }).eq('id', el.dataset.acCr);
      if (error) return erreur('Non enregistré : ' + error.message);
      afficher(centre, ctx);
    }));
  }

  /* ── L édition de la disposition ──────────────────────────────────────────── */
  function brancherEdition(centre, ctx) {
    const racine = centre.querySelector('.ac--edition'); if (!racine) return;
    const ids = [...centre.querySelectorAll('[data-ac-bloc]')].map((x) => x.dataset.acBloc);
    const d = disposition(ctx, ids);
    const sauver = (nv) => { enregistrerDisposition(ctx.S.moi, { ...nv, v: ORIGINE.v }); afficher(centre, ctx); };
    centre.querySelectorAll('[data-ac-dispo]').forEach((b) => b.addEventListener('click', () => {
      const id = b.closest('[data-ac-bloc]').dataset.acBloc; const nv = { ordre: d.ordre.slice(), col: { ...d.col }, masques: d.masques.slice() };
      const i = nv.ordre.indexOf(id);
      if (b.dataset.acDispo === 'haut' && i > 0) { nv.ordre.splice(i, 1); nv.ordre.splice(i - 1, 0, id); }
      if (b.dataset.acDispo === 'bas' && i < nv.ordre.length - 1) { nv.ordre.splice(i, 1); nv.ordre.splice(i + 1, 0, id); }
      if (b.dataset.acDispo === 'col') nv.col[id] = { g: 'd', d: 'large', large: 'g' }[nv.col[id] || 'g'];
      if (b.dataset.acDispo === 'masquer') nv.masques = nv.masques.includes(id) ? nv.masques.filter((x) => x !== id) : nv.masques.concat(id);
      sauver(nv);
    }));
    // Glisser-déposer : le bloc lâché prend la place (et la colonne) du bloc visé.
    let glisse = null;
    centre.querySelectorAll('[data-ac-bloc]').forEach((el) => {
      el.addEventListener('dragstart', (e) => { glisse = el.dataset.acBloc; el.classList.add('est-glisse'); e.dataTransfer.effectAllowed = 'move'; });
      el.addEventListener('dragend', () => el.classList.remove('est-glisse'));
      el.addEventListener('dragover', (e) => { if (glisse && glisse !== el.dataset.acBloc) { e.preventDefault(); el.classList.add('est-cible-depot'); } });
      el.addEventListener('dragleave', () => el.classList.remove('est-cible-depot'));
      el.addEventListener('drop', (e) => {
        e.preventDefault(); el.classList.remove('est-cible-depot');
        const cible = el.dataset.acBloc; if (!glisse || glisse === cible) return;
        const nv = { ordre: d.ordre.filter((x) => x !== glisse), col: { ...d.col }, masques: d.masques.slice() };
        nv.ordre.splice(nv.ordre.indexOf(cible), 0, glisse);
        nv.col[glisse] = d.col[cible] || 'g';
        sauver(nv);
      });
    });
    const reset = centre.querySelector('[data-ac-dispo-reset]'); if (reset) reset.addEventListener('click', () => sauver(JSON.parse(JSON.stringify(ORIGINE))));
    const fin = centre.querySelector('[data-ac-dispo-fin]'); if (fin) fin.addEventListener('click', () => { ctx.edition = false; afficher(centre, ctx); });
  }

  /* ── DÉPLACER UN BLOC À TOUT MOMENT (Manu, 04/12, 16h10 : « comme avec la salle live ») ──
     Une poignée en haut de chaque bloc : on l attrape (souris ou doigt) et on lâche le bloc
     au-dessus ou en dessous d un autre, il en prend la colonne. Sans passer par « Personnaliser ».
     Événements pointer (et pas le glisser-déposer HTML) : c est ce qui marche au doigt sur téléphone. */
  function brancherGlisser(centre, ctx) {
    const defilant = (el) => { for (let x = el; x && x !== document.body; x = x.parentElement) { const o = getComputedStyle(x).overflowY; if ((o === 'auto' || o === 'scroll') && x.scrollHeight > x.clientHeight) return x; } return document.scrollingElement || document.documentElement; };
    const demarrer = (p, e) => {
      const src = p.closest('[data-ac-bloc]'); if (!src) return;
      const r = src.getBoundingClientRect();
      const dx = e.clientX - r.left; const dy = e.clientY - r.top;
      const fantome = src.cloneNode(true);
      fantome.classList.add('ac-fantome'); fantome.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
      Object.assign(fantome.style, { width: r.width + 'px', left: '0px', top: '0px', transform: `translate(${r.left}px, ${r.top}px)` });
      (centre.querySelector('.ac--v2') || centre).appendChild(fantome);
      src.classList.add('est-glisse');
      try { p.setPointerCapture(e.pointerId); } catch (er) { /* rien */ }
      const sc = defilant(centre);
      let cible = null; let avant = true; let y = e.clientY; let x = e.clientX;
      const nettoyer = () => centre.querySelectorAll('.est-cible-avant, .est-cible-apres').forEach((z) => z.classList.remove('est-cible-avant', 'est-cible-apres'));
      const viser = () => {
        fantome.style.transform = `translate(${x - dx}px, ${y - dy}px)`;
        const sous = document.elementFromPoint(x, y);
        const el = sous && sous.closest('[data-ac-bloc]');
        nettoyer(); cible = null;
        if (el && el !== src && centre.contains(el)) {
          const rr = el.getBoundingClientRect();
          avant = y < rr.top + rr.height / 2; cible = el;
          el.classList.add(avant ? 'est-cible-avant' : 'est-cible-apres');
        }
      };
      // Défilement automatique près des bords, pour descendre un bloc tout en bas.
      const boucle = setInterval(() => {
        const h = window.innerHeight; const bord = 80;
        if (y > h - bord) { sc.scrollTop += Math.ceil((y - (h - bord)) / 4); viser(); }
        else if (y < bord + 60) { sc.scrollTop -= Math.ceil(((bord + 60) - y) / 4); viser(); }
      }, 16);
      const bouge = (ev) => { x = ev.clientX; y = ev.clientY; viser(); };
      const fin = () => {
        clearInterval(boucle);
        p.removeEventListener('pointermove', bouge); p.removeEventListener('pointerup', fin); p.removeEventListener('pointercancel', fin);
        fantome.remove(); src.classList.remove('est-glisse'); nettoyer();
        if (!cible) return;
        const ids = [...centre.querySelectorAll('[data-ac-bloc]')].map((z) => z.dataset.acBloc);
        const d = disposition(ctx, ids);
        const id = src.dataset.acBloc; const vers = cible.dataset.acBloc;
        const nv = { ordre: d.ordre.filter((z) => z !== id), col: { ...d.col }, masques: d.masques.slice() };
        nv.ordre.splice(nv.ordre.indexOf(vers) + (avant ? 0 : 1), 0, id);
        nv.col[id] = d.col[vers] || 'g';
        enregistrerDisposition(ctx.S.moi, { ...nv, v: ORIGINE.v });
        afficher(centre, ctx);
      };
      p.addEventListener('pointermove', bouge); p.addEventListener('pointerup', fin); p.addEventListener('pointercancel', fin);
      viser();
    };
    centre.querySelectorAll('[data-ac-poignee]').forEach((p) => p.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault(); demarrer(p, e);
    }));
    brancherRemue(centre, ctx, demarrer);
  }

  /* 21/12 10h51 (Manu), appli seulement : comme sur l écran d accueil de l iPhone. On reste appuyé
     2 secondes sur un bloc, tous les blocs se mettent à trembler et on peut les déplacer au doigt.
     « OK » en haut, ou une touche hors des blocs, arrête le mode. La petite poignée disparaît dans l appli. */
  function brancherRemue(centre, ctx, demarrer) {
    if (!document.documentElement.classList.contains('t360-appli')) return;
    const racine = centre.querySelector('.ac--v2'); if (!racine || ctx.edition) return;
    const sortir = () => { ctx.remue = false; racine.classList.remove('ac--remue'); const ok = racine.querySelector('.ac-remue-ok'); if (ok) ok.remove(); };
    const entrer = () => {
      ctx.remue = true; racine.classList.add('ac--remue');
      if (!racine.querySelector('.ac-remue-ok')) {
        const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'ac-remue-ok'; ok.textContent = 'OK';
        ok.addEventListener('click', (ev) => { ev.stopPropagation(); sortir(); });
        racine.appendChild(ok);
      }
      try { navigator.vibrate && navigator.vibrate(15); } catch (er) { /* rien */ }
    };
    // 21/12 10h56 (Manu) : les petits blocs du haut aussi se rangent au doigt. Ordre gardé sur le téléphone.
    const rang = racine.querySelector('.ac-stories');
    const cleOrdre = 't360-stories-ordre-' + ((ctx.S && ctx.S.moi && ctx.S.moi.id) || '');
    if (rang) {
      let ordre = []; try { ordre = JSON.parse(localStorage.getItem(cleOrdre) || '[]'); } catch (er) { ordre = []; }
      ordre = ordre.map((x) => (x === 'Journal' || x === 'Évolution' ? 'P&L et DD' : x)); // 23/12 : le graphe prend la place du bloc Journal
      if (ordre.length) {
        const pos = (el) => { const i = ordre.indexOf(el.dataset.acSt); return i < 0 ? 999 : i; };
        [...rang.querySelectorAll('[data-ac-st]')].map((el, i) => [el, pos(el), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).forEach(([el]) => rang.appendChild(el));
      }
      // On déplace seulement sur la ligne des petits blocs. Le bloc suit le doigt, les autres s écartent.
      const commencer = (st, pid, x) => {
        try { st.setPointerCapture(pid); } catch (er) { /* rien */ }
        st.classList.add('est-glisse-st');
        let base = x; const l0 = st.getBoundingClientRect().left; let decal = 0;
        const bouge = (ev) => {
          st.style.transform = '';
          const r = st.getBoundingClientRect();
          const autre = [...rang.querySelectorAll('[data-ac-st]')].find((z) => { if (z === st) return false; const q = z.getBoundingClientRect(); return ev.clientX > q.left + q.width * .25 && ev.clientX < q.right - q.width * .25; });
          if (autre) { const q = autre.getBoundingClientRect(); rang.insertBefore(st, q.left > r.left ? autre.nextSibling : autre); }
          decal = st.getBoundingClientRect().left - l0;
          st.style.transform = `translateX(${ev.clientX - base - decal}px) scale(1.08)`;
          const bord = rang.getBoundingClientRect();
          if (ev.clientX > bord.right - 30) rang.scrollLeft += 8; else if (ev.clientX < bord.left + 30) rang.scrollLeft -= 8;
        };
        const fin = () => {
          st.removeEventListener('pointermove', bouge); st.removeEventListener('pointerup', fin); st.removeEventListener('pointercancel', fin);
          st.classList.remove('est-glisse-st'); st.style.transform = '';
          try { localStorage.setItem(cleOrdre, JSON.stringify([...rang.querySelectorAll('[data-ac-st]')].map((z) => z.dataset.acSt))); } catch (er) { /* rien */ }
        };
        st.addEventListener('pointermove', bouge); st.addEventListener('pointerup', fin); st.addEventListener('pointercancel', fin);
      };
      // Pendant le tremblement, le doigt ne fait plus défiler la ligne : il déplace.
      rang.addEventListener('touchmove', (e) => { if (ctx.remue) e.preventDefault(); }, { passive: false });
      rang.querySelectorAll('[data-ac-st]').forEach((st) => {
        let minuteur = null; let x0 = 0; let y0 = 0;
        const annuler = () => { clearTimeout(minuteur); minuteur = null; };
        st.addEventListener('pointerdown', (e) => {
          if (e.button > 0) return;
          if (ctx.remue) { e.preventDefault(); commencer(st, e.pointerId, e.clientX); return; }
          x0 = e.clientX; y0 = e.clientY; annuler();
          const pid = e.pointerId;
          // Appui de 2 s : le tremblement démarre et, sans lever le doigt, on peut déjà déplacer.
          minuteur = setTimeout(() => { minuteur = null; entrer(); commencer(st, pid, x0); }, 2000);
        });
        st.addEventListener('pointermove', (e) => { if (minuteur && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) annuler(); });
        ['pointerup', 'pointercancel'].forEach((t) => st.addEventListener(t, annuler));
        st.addEventListener('contextmenu', (e) => e.preventDefault());
        st.addEventListener('click', (e) => { if (ctx.remue) { e.preventDefault(); e.stopPropagation(); } }, true);
      });
    }
    if (ctx.remue) entrer();
    racine.querySelectorAll('[data-ac-bloc]').forEach((bloc) => {
      let minuteur = null; let x0 = 0; let y0 = 0;
      const annuler = () => { clearTimeout(minuteur); minuteur = null; };
      bloc.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        if (ctx.remue) { e.preventDefault(); demarrer(bloc, e); return; }
        x0 = e.clientX; y0 = e.clientY; annuler();
        const ev0 = { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId };
        minuteur = setTimeout(() => { minuteur = null; entrer(); demarrer(bloc, ev0); }, 2000);
      });
      bloc.addEventListener('pointermove', (e) => { if (minuteur && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) annuler(); });
      ['pointerup', 'pointercancel'].forEach((t) => bloc.addEventListener(t, annuler));
      bloc.addEventListener('touchmove', (e) => { if (ctx.remue) e.preventDefault(); }, { passive: false });
      bloc.addEventListener('contextmenu', (e) => e.preventDefault());
      // En mode tremblement, une touche sur un bloc ne l ouvre pas.
      bloc.addEventListener('click', (e) => { if (ctx.remue) { e.preventDefault(); e.stopPropagation(); } }, true);
    });
    racine.addEventListener('click', (e) => { if (ctx.remue && !e.target.closest('[data-ac-bloc]') && !e.target.closest('[data-ac-st]') && !e.target.closest('.ac-remue-ok')) sortir(); });
  }

  /* ── Les gestes propres à l Accueil ──────────────────────────────────────── */

  // 21/12/2026 (Manu) : poser sa question directement depuis le bloc « Tes questions » de l Accueil,
  // avec les réponses de la FAQ qui y ressemblent pendant la frappe, sans passer par la communauté.
  let _faqCache = null;
  const _qFen = {};
  const _norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function fenetreQuestion(centre, id) {
    const d = _qFen[id]; if (!d) return;
    const hote = centre.closest('#communauteApp') || document.body;
    const f = document.createElement('div'); f.className = 'ac-qf';
    f.innerHTML = `<div class="ac-qf__voile" data-ac-qf-fermer></div><div class="ac-qf__carte" role="dialog" aria-label="Ta question et sa réponse">
      <button type="button" class="ac-qf__x" data-ac-qf-fermer aria-label="Fermer">×</button>
      <div class="ac-qf__k">Ta question</div><p class="ac-qf__q">${esc(d.q)}</p>
      ${d.reps.map((r) => `<div class="ac-qf__k">Réponse de ${esc(r.auteur_nom)}</div><p class="ac-qf__r">${esc(r.contenu || '')}</p>`).join('')}
      <button type="button" class="ac-btn-l ac-qf__fil" data-ac-qf-fil>Voir le fil dans la communauté</button></div>`;
    hote.appendChild(f);
    f.addEventListener('click', (e) => {
      if (e.target.closest('[data-ac-qf-fermer]')) { f.remove(); return; }
      if (e.target.closest('[data-ac-qf-fil]')) { f.remove(); const C = window.Communaute; if (C && C.aller) C.aller('questions', id); }
    });
  }
  function brancherQuestion(centre, ctx) {
    centre.querySelectorAll('[data-ac-q-ouvrir]').forEach((b) => b.addEventListener('click', () => fenetreQuestion(centre, b.dataset.acQOuvrir)));
    const zone = centre.querySelector('[data-ac-q-zone]'); if (!zone) return;
    // 21/12 02h00 (Manu) : comme « Nouveau message », poser une question s ouvre dans une fenêtre (site et appli).
    const place = zone.parentNode, apres = zone.nextSibling; let fen = null;
    const fermerPop = () => { if (!fen) return; zone.hidden = true; place.insertBefore(zone, apres); fen.remove(); fen = null; document.removeEventListener('keydown', echap); };
    const echap = (e) => { if (e.key === 'Escape') fermerPop(); };
    const ouvrirPop = () => {
      if (fen) return;
      const hote = centre.closest('#communauteApp') || document.body;
      fen = document.createElement('div'); fen.className = 'ac-qf ac-qf--poser';
      fen.innerHTML = `<div class="ac-qf__voile" data-ac-qf-fermer></div><div class="ac-qf__carte" role="dialog" aria-modal="true" aria-label="Poser une question">
        <button type="button" class="ac-qf__x" data-ac-qf-fermer aria-label="Fermer">×</button><div class="ac-qf__k">Ta question</div><div data-ac-qf-zone></div></div>`;
      fen.querySelector('[data-ac-qf-zone]').appendChild(zone); zone.hidden = false; hote.appendChild(fen);
      fen.querySelectorAll('[data-ac-qf-fermer]').forEach((b) => b.addEventListener('click', fermerPop));
      document.addEventListener('keydown', echap);
      setTimeout(() => { const t = zone.querySelector('[data-ac-q]'); if (t) t.focus(); }, 60);
    };
    const pop = centre.querySelector('[data-ac-q-pop]'); if (pop) pop.addEventListener('click', ouvrirPop);
    const q = zone.querySelector('[data-ac-q]'), box = zone.querySelector('[data-ac-q-sugg]'), go = zone.querySelector('[data-ac-q-envoyer]'), etat = zone.querySelector('[data-ac-q-etat]');
    const c = window.supabaseClient; let att = null, montrePour = null;
    // 21/12 01h16 (Manu) : sa question est partie sans voir la réponse de la FAQ. Les suggestions sont donc
    // aussi cherchées au clic sur « Envoyer » : s il y en a, elles s affichent AVANT l envoi.
    async function chercher() {
      const mots = _norm(q.value).split(/[\s,.?!'’]+/).filter((w) => w.length > 3);
      if (mots.length < 2) return [];
      if (!_faqCache && c) { const { data } = await c.from('communaute_messages').select('id, contenu').eq('salon_id', 'faq').is('parent_id', null).eq('supprime', false).limit(300); _faqCache = (data || []).map((m) => ({ m, n: _norm(m.contenu) })); }
      return (_faqCache || []).map((x) => ({ m: x.m, k: mots.filter((w) => x.n.includes(w)).length })).filter((x) => x.k >= 2).sort((a, b) => b.k - a.k).slice(0, 3);
    }
    function montrer(notes) {
      box.hidden = !notes.length; montrePour = notes.length ? q.value.trim() : null;
      box.innerHTML = notes.length ? `<div class="ac-q__st">La FAQ a peut-être déjà ta réponse</div>${notes.map((x, i) => { const l = String(x.m.contenu).split('\n'); return `<details class="ac-q__r" ${i === 0 ? 'open' : ''}><summary>${esc(l[0])}</summary><p>${esc(l.slice(1).join(' ').trim())}</p></details>`; }).join('')}<p class="ac-quiet ac-q__p">Ça ne répond pas à ta question ? Envoie-la quand même.</p>` : '';
      go.textContent = notes.length ? 'Envoyer quand même' : 'Envoyer';
    }
    q.addEventListener('input', () => {
      q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 200) + 'px';
      clearTimeout(att);
      att = setTimeout(async () => { montrer(await chercher()); }, 300);
    });
    go.addEventListener('click', async () => {
      const contenu = q.value.trim(); if (contenu.length < 5) { q.focus(); return; }
      if (!c) return;
      clearTimeout(att);
      if (montrePour !== contenu) { const notes = await chercher(); if (notes.length) { montrer(notes); return; } }
      go.disabled = true; go.textContent = 'Envoi…';
      const { error } = await c.from('communaute_messages').insert({ salon_id: 'questions', contenu });
      go.disabled = false; go.textContent = 'Envoyer';
      if (error) { etat.textContent = 'Question non envoyée, réessaie.'; return; }
      q.value = ''; box.hidden = true; montrePour = null; etat.textContent = 'Question envoyée. Tu reçois la réponse dans la journée, avec une notification.';
      setTimeout(() => { fermerPop(); if (document.contains(centre)) afficher(centre, ctx); }, 1800);
    });
  }
  /* 21/12 10h47 (Manu) : les chiffres des petits blocs ne dépassent jamais du bloc. La taille de police
     part de 19 px et descend jusqu à ce que le chiffre tienne dans le carré (10 px au plus petit). */
  function ajusterStories(racine) {
    racine.querySelectorAll('.ac-stories .ac-st__in').forEach((el) => {
      const rond = el.closest('.ac-st__rond'); if (!rond || !rond.clientWidth) return;
      const max = rond.clientWidth - 12; let fs = 19;
      el.style.fontSize = fs + 'px'; el.style.width = 'max-content';
      while (el.offsetWidth > max && fs > 10) { fs -= 0.5; el.style.fontSize = fs + 'px'; }
      el.style.width = '';
    });
  }
  function brancher(centre, ctx) {
    brancherEdition(centre, ctx);
    // 21/12 10h38 (Manu) : après les blocs de l Accueil, les petits blocs du journal, à la suite. Leurs chiffres
    // sont lus dans le tableau de bord du journal (mêmes calculs) et suivent ses mises à jour.
    const jv = [...centre.querySelectorAll('[data-ac-jv]')];
    if (jv.length) {
      const remplir = () => jv.forEach((el) => {
        const src = document.getElementById(el.dataset.acJv); let t = src && window.T360TradesCharges ? src.textContent.replace(/\s+/g, ' ').trim() : '';
        if (el.dataset.acJv === 'rrAtteintsValue') t = t.replace(/\s*trades?$/i, '');
        // 21/12 10h47 (Manu) : pas de centimes sur le P&L de l Accueil.
        if (el.dataset.acJv === 'netPnlValue') t = t.replace(/[.,]\d{1,2}(?!\d)/, '');
        el.textContent = t || '—';
      });
      remplir();
      const obs = new MutationObserver(() => { remplir(); ajusterStories(centre); });
      jv.forEach((el) => { const src = document.getElementById(el.dataset.acJv); if (src) obs.observe(src, { childList: true, characterData: true, subtree: true }); });
    }
    ajusterStories(centre); requestAnimationFrame(() => ajusterStories(centre)); setTimeout(() => ajusterStories(centre), 600);
    if (!window.__acStoriesResize) { window.__acStoriesResize = true; window.addEventListener('resize', () => { const c = document.querySelector('#communauteApp'); if (c) ajusterStories(c); }); }
    const perso = centre.querySelector('[data-ac-perso]'); if (perso) perso.addEventListener('click', () => { ctx.edition = !ctx.edition; afficher(centre, ctx); });
    const clocheA = centre.querySelector('[data-ac-cloche-appli]'); if (clocheA) { clocheA.addEventListener('click', () => { if (window.T360Appli && window.T360Appli.aller) window.T360Appli.aller('notifs'); }); try { if (window.T360Appli && window.T360Appli.majCompteurs) window.T360Appli.majCompteurs(); } catch (e) { /* rien */ } }
    const adm = centre.querySelector('[data-ac-admin]');
    // 12/12 (Manu) : sur le site aussi, la rubrique Admin s ouvre pour les coachs (assets/admin-fil.js).
    if (adm) { adm.addEventListener('click', () => { if (window.T360Appli && window.T360Appli.ouvrirAdmin) window.T360Appli.ouvrirAdmin(); else if (window.T360AdminSite) window.T360AdminSite.ouvrir(); }); if (window.T360Appli && window.T360Appli.majAdmin) window.T360Appli.majAdmin(); }
    brancherGlisser(centre, ctx);
    brancherQuestion(centre, ctx);
    // 15/12 (Manu) : la cloche de l'en-tête est recréée à chaque rendu, cachée à 0 : on y remet le vrai compte.
    try { if (window.T360Notifs && window.T360Notifs.maj) window.T360Notifs.maj(); } catch {}
    centre.querySelectorAll('[data-ac-codes-bascule]').forEach((b) => b.addEventListener('click', () => {
      const sec = b.closest('.ac-codes'); const ouvert = sec.classList.toggle('est-replie') === false;
      b.setAttribute('aria-expanded', String(ouvert));
      try { localStorage.setItem('t360.accueil.codes', ouvert ? '1' : '0'); } catch (e) { /* rien */ }
    }));
    // 14/12 13h22 (Manu) : sans lien chargé, même carte ; Copier affiche « Indisponible pour le moment » 3 s.
    centre.querySelectorAll('[data-ac-copier-vide]').forEach((b) => b.addEventListener('click', () => {
      const sp = b.querySelector('span'); const avant = sp.textContent; sp.textContent = b.dataset.acCopierVide; b.classList.add('est-copie');
      setTimeout(() => { sp.textContent = avant; b.classList.remove('est-copie'); }, 3000);
    }));
    /* 14/12 13h53 (Manu) : toucher la pièce 20 % copie le lien ET propose de le partager (SMS, e-mail,
       Instagram ; « Autres » ouvre le partage du téléphone quand il existe). Le message est [À VALIDER] par Manu. */
    // 22/12 : le trade touché est déjà choisi à l arrivée dans « Positions à corriger ».
    centre.querySelectorAll('[data-ac-trade]').forEach((b) => b.addEventListener('click', () => { ctx.S.tradeAPartager = b.dataset.acTrade; }));
    const qjGo = centre.querySelector('[data-ac-qj-envoyer]');
    if (qjGo) qjGo.addEventListener('click', async () => {
      const bloc = qjGo.closest('[data-ac-qj]'), txt = bloc.querySelector('[data-ac-qj-txt]'), etat = bloc.querySelector('[data-ac-qj-etat]');
      const contenu = txt.value.trim(); if (!contenu) { txt.focus(); return; }
      if (!bloc.dataset.acQj) { etat.textContent = 'Exemple : rien n’est envoyé dans la préversion.'; return; }
      qjGo.disabled = true;
      const { error } = await window.supabaseClient.from('communaute_messages').insert({ salon_id: 'cafe', parent_id: bloc.dataset.acQj, contenu });
      if (error) { qjGo.disabled = false; etat.textContent = 'Réponse non envoyée. Vérifie ta connexion et réessaie.'; return; }
      afficher(centre, ctx);
    });
    centre.querySelectorAll('[data-ac-partager]').forEach((b) => b.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const lien = b.dataset.acPartager;
      const msg = 'Je me forme au trading avec Trader 360. Si ça t’intéresse, voici mon lien : ' + lien;
      // 14/12 14h07 (Manu) : là où le téléphone sait partager (iPhone, Android, appli), on ouvre directement son
      // menu de partage (Copier, Messages, WhatsApp, Instagram…). Appelé tout de suite, sans attendre : Safari
      // refuse le partage s il n est pas lancé dans le geste. Ailleurs (ordinateur), le panneau maison.
      if (navigator.share && (!navigator.canShare || navigator.canShare({ text: msg }))) {
        try { await navigator.share({ title: 'Trader 360', text: msg }); return; }
        catch (e) { if (e && e.name === 'AbortError') return; /* sinon : le panneau maison prend le relais */ }
      }
      try { await navigator.clipboard.writeText(lien); } catch (e) { const ta = document.createElement('textarea'); ta.value = lien; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (x) { /* rien */ } ta.remove(); }
      document.querySelectorAll('.ac-partage').forEach((x) => x.remove());
      const enc = encodeURIComponent(msg);
      const pop = document.createElement('div'); pop.className = 'ac-partage'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Partager mon lien');
      pop.innerHTML = `<div class="ac-partage__ok">${I.check}<span>Lien copié</span></div><div class="ac-partage__k">Partager</div>
        <a class="ac-partage__b" href="sms:?&body=${enc}">SMS</a>
        <a class="ac-partage__b" href="mailto:?subject=${encodeURIComponent('Trader 360')}&body=${enc}">E-mail</a>
        <a class="ac-partage__b" href="https://www.instagram.com/direct/inbox/" target="_blank" rel="noopener" title="Le lien est copié : colle-le dans ton message">Instagram</a>
        <button type="button" class="ac-partage__b" data-ac-partage-qr>QR code</button>
        ${navigator.share ? '<button type="button" class="ac-partage__b" data-ac-partage-autre>Autres…</button>' : ''}`;
      // Posé au niveau de l application (fixe, sous la pièce) : la carte coupe ce qui dépasse.
      (document.getElementById('communauteApp') || document.body).appendChild(pop);
      const place = () => { const r = b.getBoundingClientRect(); const w = pop.offsetWidth; pop.style.top = Math.min(r.bottom + 8, innerHeight - pop.offsetHeight - 8) + 'px'; pop.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px'; };
      place();
      const autre = pop.querySelector('[data-ac-partage-autre]');
      if (autre) autre.addEventListener('click', () => { navigator.share({ title: 'Trader 360', text: msg }).catch(() => {}); });
      // 14/12 13h57 (Manu) : le QR code du lien, à montrer en vrai (qrcode-generator, MIT, chargé à la demande).
      pop.querySelector('[data-ac-partage-qr]').addEventListener('click', async () => {
        if (!window.qrcode) await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = '/assets/qrcode-generator.js?v=1.4.4'; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); }).catch(() => {});
        if (!window.qrcode) return;
        const q = window.qrcode(0, 'M'); q.addData(lien); q.make();
        let z = pop.querySelector('.ac-partage__qr');
        if (!z) { z = document.createElement('div'); z.className = 'ac-partage__qr'; pop.appendChild(z); }
        z.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: 'QR code de mon lien d’affiliation' }) + '<p>Fais-le scanner avec l’appareil photo d’un téléphone.</p>';
        place();
      });
      const fermer = (e) => { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('click', fermer, true); removeEventListener('scroll', fermerDefil, true); } };
      const fermerDefil = (e) => { if (!pop.contains(e.target)) fermer(e); };
      addEventListener('scroll', fermerDefil, true);
      setTimeout(() => document.addEventListener('click', fermer, true), 0);
    }));
    centre.querySelectorAll('[data-ac-copier]').forEach((b) => b.addEventListener('click', async () => {
      const v = b.dataset.acCopier;
      try { await navigator.clipboard.writeText(v); } catch (e) { const ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (x) { /* rien */ } ta.remove(); }
      const s = b.querySelector('span'); const avant = s.textContent; s.textContent = 'Copié'; b.classList.add('est-copie');
      setTimeout(() => { s.textContent = avant; b.classList.remove('est-copie'); }, 2000);
    }));
    centre.querySelectorAll('[data-ac-agenda]').forEach((b) => b.addEventListener('click', () => {
      // Un fichier agenda (.ics) avec une alerte 10 min avant : fiable sur téléphone et ordinateur,
      // même navigateur fermé (une notification du navigateur, elle, meurt avec l onglet).
      const debut = new Date(b.dataset.acAgenda);
      const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      const fin = new Date(debut.getTime() + 90 * 60000);
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Trader 360//Live//FR', 'BEGIN:VEVENT',
        `UID:live-${fmt(debut)}@journaltrader360.fr`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(debut)}`, `DTEND:${fmt(fin)}`,
        `SUMMARY:${String(b.dataset.titre).replace(/[,;]/g, ' ')}`, `URL:${location.origin}/#accueil`,
        'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:Le live Trader 360 commence dans 10 minutes', 'END:VALARM',
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
      a.download = 'live-trader-360.ics';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }));
    centre.querySelectorAll('[data-ac-lecon]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.acLecon;
      if (window.Communaute) window.Communaute.quitterVers('formation');
      setTimeout(() => { if (window.Formation && window.Formation.ouvrirLecon) window.Formation.ouvrirLecon(id); }, 60);
    }));
    // 16/12 (Manu) : plus de rubrique Replays dans le journal ; le replay s ouvre ici, dans sa fenêtre.
    centre.querySelectorAll('[data-ac-replays]').forEach((b) => b.addEventListener('click', () => {
      if (window.openReplayDayModal && b.dataset.acReplays) window.openReplayDayModal(b.dataset.acReplays, [Number(b.dataset.acReplayId)]);
    }));
    // 16/12 (Manu) : réserver / annuler sa place à un coaching.
    centre.querySelectorAll('[data-ac-resa], [data-ac-resa-annuler]').forEach((b) => b.addEventListener('click', async () => {
      const c = window.supabaseClient; if (!c) return;
      b.disabled = true;
      const id = b.dataset.acResa || b.dataset.acResaAnnuler;
      // 16/12 19h45 (Manu) : une annulation n efface rien, elle est datée (les coachs voient l heure d annulation).
      let error = null;
      if (b.dataset.acResa) {
        const r1 = await c.from('coaching_reservations').update({ annule_le: null }).eq('creneau_id', id).eq('user_id', ctx.S.moi).select('id');
        error = r1.error;
        if (!error && !(r1.data || []).length) error = (await c.from('coaching_reservations').insert({ creneau_id: id })).error;
      } else {
        error = (await c.from('coaching_reservations').update({ annule_le: new Date().toISOString() }).eq('creneau_id', id).eq('user_id', ctx.S.moi)).error;
      }
      if (error) { b.disabled = false; b.textContent = 'Réessaie dans un instant'; return; }
      afficher(centre, ctx);
    }));
    const persoLue = centre.querySelector('[data-ac-perso-lue]');
    if (persoLue) persoLue.addEventListener('click', async () => {
      persoLue.disabled = true;
      const { error } = await window.supabaseClient.rpc('annonce_membre_lue', { p_id: persoLue.dataset.acPersoLue });
      if (error) { persoLue.disabled = false; return; }
      const carte = persoLue.closest('.ac-annonce'); if (carte) carte.remove();
    });
    const lue = centre.querySelector('[data-ac-annonce-lue]');
    if (lue) lue.addEventListener('click', async () => {
      const carte = lue.closest('.ac-annonce');
      if (carte) { carte.style.transition = 'opacity .4s cubic-bezier(0.16, 1, 0.3, 1)'; carte.style.opacity = '0'; }
      if (ctx.marquerLu) await ctx.marquerLu('annonces');
      setTimeout(() => { if (carte) carte.remove(); }, 400);
    });
    // Les créneaux (coachs)
    const form = centre.querySelector('[data-ac-creneau-form]');
    const ouvrirF = centre.querySelector('[data-ac-creneau-ouvrir]');
    const palette = centre.querySelector('[data-ac-palette]');
    // « + Créneau » ouvre la palette de blocs ; la saisie détaillée reste à un clic.
    if (ouvrirF && palette) ouvrirF.addEventListener('click', () => { palette.hidden = !palette.hidden; if (palette.hidden && form) form.hidden = true; majDetail(); });
    /* 04/12, 16h32 (Manu) : « je suis dans la saisie détaillée, je ne peux pas m enlever ».
       Le bouton dit maintenant ce qu il fait (Saisie détaillée / Fermer la saisie), le formulaire
       a son bouton Annuler, la palette son bouton Fermer, et Échap ferme tout. */
    const detail = centre.querySelector('[data-ac-form-detail]');
    const majDetail = () => { if (detail && form) { detail.textContent = form.hidden ? 'Saisie détaillée' : 'Fermer la saisie'; detail.setAttribute('aria-expanded', String(!form.hidden)); } };
    const fermerTout = () => { if (form) form.hidden = true; if (palette) palette.hidden = true; majDetail(); };
    if (detail && form) detail.addEventListener('click', () => { form.hidden = !form.hidden; majDetail(); });
    const annuler = centre.querySelector('[data-ac-form-fermer]'); if (annuler && form) annuler.addEventListener('click', () => { form.hidden = true; majDetail(); });
    const fermerP = centre.querySelector('[data-ac-palette-fermer]'); if (fermerP) fermerP.addEventListener('click', fermerTout);
    if (palette) {
      document.removeEventListener('keydown', brancher.echap || (() => {}));
      brancher.echap = (e) => { if (e.key === 'Escape' && centre.isConnected && ((palette && !palette.hidden) || (form && !form.hidden))) fermerTout(); };
      document.addEventListener('keydown', brancher.echap);
    }
    brancherPlanning(centre, ctx);
    const erreur = (msg) => { const p = centre.querySelector('[data-ac-creneau-erreur]'); if (p) { p.textContent = msg; p.hidden = false; } };
    const parisVersIso = (jour, hm) => {
      // L heure saisie est l heure de Paris : on cherche le décalage du jour (hiver +1, été +2).
      for (const dec of ['+01:00', '+02:00']) {
        const d = new Date(`${jour}T${hm}:00${dec}`);
        if (d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS }) === hm) return d.toISOString();
      }
      return new Date(`${jour}T${hm}:00+01:00`).toISOString();
    };
    if (form) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(form));
      if (v.type === 'vacances' || v.type === 'ferie') { v.titre = v.type === 'vacances' ? 'Vacances' : 'Férié'; v.type = 'evenement'; v.animateur = ''; v.debut = '08:00'; v.fin = '20:00'; }
      if (v.fin <= v.debut) return erreur('La fin doit être après le début.');
      const { error } = await window.supabaseClient.from('planning_creneaux').insert({
        debut: parisVersIso(v.jour, v.debut), fin: parisVersIso(v.jour, v.fin), type: v.type, animateur: String(v.animateur || '').trim(), titre: String(v.titre || '').trim(),
      });
      if (error) return erreur('Créneau non enregistré : ' + error.message);
      afficher(centre, ctx);
    });
    const copier = centre.querySelector('[data-ac-creneau-copier]');
    if (copier) copier.addEventListener('click', async () => {
      const sem = semaineAffichee(ctx.semaine || 0);
      const debPrec = new Date(sem.jours[0] + 'T00:00:00Z'); debPrec.setUTCDate(debPrec.getUTCDate() - 7);
      const c = window.supabaseClient;
      const { data, error } = await c.from('planning_creneaux').select('debut, fin, type, titre, animateur').gte('debut', debPrec.toISOString()).lt('debut', sem.jours[0] + 'T00:00:00Z');
      if (error) return erreur('Lecture impossible : ' + error.message);
      if (!data || !data.length) return erreur('La semaine précédente est vide.');
      // + 7 jours à l heure de Paris (le changement d heure garde 15:00 à 15:00).
      const plus7 = (iso) => { const j = new Date(iso); const jour = jourParis(j); const hm = j.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS }); const d = new Date(jour + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 7); return parisVersIso(d.toISOString().slice(0, 10), hm); };
      const { error: e2 } = await c.from('planning_creneaux').insert(data.map((x) => ({ ...x, debut: plus7(x.debut), fin: plus7(x.fin) })));
      if (e2) return erreur('Copie refusée : ' + e2.message);
      afficher(centre, ctx);
    });
    centre.querySelectorAll('[data-ac-creneau-suppr]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Supprimer ce créneau du planning ?')) return;
      const { error } = await window.supabaseClient.from('planning_creneaux').delete().eq('id', b.dataset.acCreneauSuppr);
      if (error) return alert('Suppression refusée : ' + error.message);
      afficher(centre, ctx);
    }));
    const ecoC = centre.querySelector('[data-ac-eco-compte]');
    if (ecoC) {
      const cible = new Date(ecoC.dataset.acEcoCompte).getTime();
      const tic2 = () => {
        if (!document.contains(ecoC)) return clearInterval(id2);
        const s = Math.round((cible - Date.now()) / 1000);
        if (s <= 60) { ecoC.textContent = s > -60 ? 'maintenant' : 'passée'; return; }
        const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
        ecoC.textContent = 'dans ' + (h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`);
      };
      const id2 = setInterval(tic2, 15000); tic2();
    }
    // « Rejoindre » : la salle de Manu directement (nouvel onglet) ; sinon la page Live de l app.
    centre.querySelectorAll('[data-ac-rejoindre]').forEach((b) => b.addEventListener('click', () => {
      if (!(window.T360Salle && window.T360Salle.ouvrir()) && window.Communaute) window.Communaute.ouvrir('live');
    }));
    // Le compte à rebours
    const box = centre.querySelector('[data-ac-compte]');
    if (box) {
      const cible = new Date(box.dataset.acCompte).getTime();
      const b = box.querySelectorAll('b');
      const tic = () => {
        if (!document.contains(box)) return clearInterval(id);
        let s = Math.max(0, Math.floor((cible - Date.now()) / 1000));
        const j = Math.floor(s / 86400); s -= j * 86400; const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60); s -= m * 60;
        [j, h, m, s].forEach((v, i) => { b[i].textContent = String(v).padStart(2, '0'); });
        box.classList.toggle('sans-jours', j === 0);
      };
      const id = setInterval(tic, 1000); tic();
    }
  }

  let _gen = 0;
  /* 08/12, 15h56 (Manu, capture) : pendant le live, l Accueil restait sur le logo indéfiniment.
     Cause : chaque nouveau message ou changement d état relançait un chargement complet, et un
     chargement relancé jetait le précédent avant qu il ait pu s afficher. Avec des messages qui
     arrivent plus vite qu un chargement, rien ne s affichait jamais. Désormais un chargement en cours
     n est jamais jeté : les demandes qui arrivent pendant ce temps sont regroupées en UNE seule
     relance, faite juste après l affichage. */
  /* 08/12, 16h20 (Manu) : « fais en sorte que ce problème n arrive plus ».
     Une donnée inattendue (un live sans titre, un bloc vide…) ne doit plus jamais empêcher
     l Accueil de s ouvrir. Si le rendu plante, on retire UNE donnée à la fois jusqu à trouver
     celle qui gêne : l Accueil s affiche avec tout le reste. Puis sans l état de la salle live,
     puis avec le strict minimum. Le message d erreur n est que le tout dernier recours.
     Le banc outils/accueil-banc.mjs vérifie ces cas avant chaque publication. */
  function rendreSur(ctx, d) {
    try { return rendre(ctx, d); } catch (e) { console.error('[ACCUEIL] rendu', e); }
    const t = (d && d.t) || {};
    for (const cle of Object.keys(t)) {
      try { const h = rendre(ctx, { ...d, t: { ...t, [cle]: null } }); console.warn('[ACCUEIL] bloc écarté pour afficher la page :', cle); return h; } catch (e) { /* bloc suivant */ }
    }
    try { return rendre({ ...ctx, sansSalle: true }, d); } catch (e) { /* suivant */ }
    try { return rendre({ ...ctx, sansSalle: true }, { ...d, t: {} }); } catch (e) { console.error('[ACCUEIL] rendu minimal', e); }
    return '<div class="ac ac--v2"><div class="ac-wrap"><p class="cm-vide">L’accueil n’a pas pu s’afficher. Ouvre la Formation ou le Live, puis reviens ici.</p></div></div>';
  }
  let _enCours = null, _aRefaire = null;
  function afficher(centre, ctx) {
    if (_enCours) { _aRefaire = { centre, ctx }; return _enCours; }
    _enCours = afficherUneFois(centre, ctx).catch((e) => { console.error('[ACCUEIL] affichage', e); }).finally(() => {
      _enCours = null;
      if (_aRefaire) { const r = _aRefaire; _aRefaire = null; afficher(r.centre, r.ctx); }
    });
    return _enCours;
  }
  async function afficherUneFois(centre, ctx) {
    const gen = ++_gen;
    _dernier = { centre, ctx };
    await chargerDisposition(ctx.S.moi);
    if (!centre.querySelector('.ac')) centre.innerHTML = document.documentElement.classList.contains('t360-appli') ? '<div class="ac-logo-attente" role="status" aria-label="Chargement de ton accueil"><span class="ac-logo-attente__marque"></span></div>' : '<div class="ac"><div class="ac-wrap"><p class="ac-attente">Chargement de ton accueil…</p></div></div>'; // 07/12, 13h39 (Manu) : le logo seul dans l appli uniquement, le site garde son message.
    const d = await charger(ctx);
    if (!document.contains(centre)) return;
    // Filet de sécurité : une erreur de rendu ne doit plus jamais laisser l écran sur le logo.
    centre.innerHTML = rendreSur(ctx, d);
    if (window.T360Profil) window.T360Profil.majRonds();
    brancher(centre, ctx);
    // 23/12 01h24 (Manu) : les chiffres d un coach restaient à 0 tant qu il n avait pas ouvert son journal.
    if (ctx.S.coach && window.Acces && window.Acces.chargerJournalCoach) window.Acces.chargerJournalCoach();
    // Des blocs n ont pas répondu à temps : on recharge en silence, 3 fois au plus.
    if (d && d.t && d.t._expire) { ctx._reprises = (ctx._reprises || 0) + 1; if (ctx._reprises <= 3) setTimeout(() => { if (document.contains(centre)) afficher(centre, ctx); }, 3000); }
    else ctx._reprises = 0;
  }

  let _dernier = null;
  /** Le mode « Personnaliser le dashboard » (engrenage du menu). */
  function personnaliser(oui) {
    if (!_dernier) return false;
    _dernier.ctx.edition = oui !== false;
    afficher(_dernier.centre, _dernier.ctx);
    return true;
  }
  window.CommunauteAccueil = { afficher, personnaliser, _serie: serie, _rendre: rendre, _rendreSur: rendreSur, _brancher: brancher };
})();

/* 20/12 09h38 (Manu) : le « i » des blocs de l Accueil s ouvre au toucher (iPhone) sans ouvrir le bloc
   (le bloc Formation est un bouton vers la formation). Un toucher ailleurs le referme. */
(function () {
  document.addEventListener('click', function (e) {
    var i = e.target && e.target.closest ? e.target.closest('#communauteApp .ac-i') : null;
    document.querySelectorAll('#communauteApp .ac-i.ouvert').forEach(function (x) { if (x !== i) x.classList.remove('ouvert'); });
    if (!i) return;
    e.preventDefault(); e.stopPropagation();
    i.classList.toggle('ouvert');
  }, true);
})();

/* 20/12 11h10 (Manu) : le bloc Day win de l Accueil suit le journal. */
(function () {
  window.addEventListener('t360-daywin', function () {
    var w = document.querySelector('#communauteApp [data-ac-daywin]');
    if (!w || window.T360DayWin == null) return;
    var v = Math.round(Math.max(0, Math.min(100, Number(window.T360DayWin) || 0)));
    var c = w.querySelector('.ac-anneau__val'), tv = w.querySelector('.ac-anneau__v');
    if (c && tv) { c.setAttribute('stroke-dasharray', v + ' 100'); tv.innerHTML = v + '<small>%</small>'; return; }
    var vide = w.querySelector('.ac-v'); if (!vide) return;
    vide.outerHTML = '<div class="ac-anneau ac-anneau--win" role="img" aria-label="' + v + ' % de journées gagnantes"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ac-anneau__fond" cx="50" cy="50" r="42"/><circle class="ac-anneau__val" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="' + v + ' 100"/></svg><div class="ac-anneau__v ac-num">' + v + '<small>%</small></div></div>';
  });
})();

/* 23/12 (Manu) : dans l appli, les petits blocs Score, Win rate et Day win suivent aussi le journal. */
(function () {
  function poser(nom, html) {
    var el = document.querySelector('#communauteApp .ac-stories [data-ac-st="' + nom + '"] .ac-st__in');
    if (el) { el.innerHTML = html; el.closest('.ac-st').setAttribute('aria-label', nom + ' : ' + el.textContent); }
  }
  var borne = function (v) { return Math.max(0, Math.min(100, Number(v) || 0)); };
  window.addEventListener('t360-score', function () {
    if (!window.T360Score) return;
    poser('Score', borne(window.T360Score.note).toFixed(1));
    poser('Win rate', Math.round(borne((window.T360Score.axes || [])[0])) + '<small>%</small>');
  });
  window.addEventListener('t360-daywin', function () { poser('Day win', Math.round(borne(window.T360DayWin)) + '<small>%</small>'); });
})();

/* 20/12 (Manu) : le bloc Trader 360 Score de l Accueil se met à jour dès que le journal recalcule le score. */
(function () {
  window.addEventListener('t360-score', function () {
    var b = document.querySelector('#communauteApp [data-ac-score]');
    if (!b || !window.T360Score) return;
    var w = document.querySelector('#communauteApp [data-ac-win]');
    if (w) {
      var wr = Math.round(Math.max(0, Math.min(100, Number((window.T360Score.axes || [])[0]) || 0)));
      var c = w.querySelector('.ac-anneau__val'); if (c) c.setAttribute('stroke-dasharray', wr + ' 100');
      var tv = w.querySelector('.ac-anneau__v'); if (tv) tv.innerHTML = wr + '<small>%</small>';
    }
    var n = b.querySelector('.ac-hexa__note');
    if (n) n.textContent = (Number(window.T360Score.note) || 0).toFixed(1);
    var v = b.querySelector('.ac-hexa__val');
    if (v) {
      var R = 44, axes = (window.T360Score.axes || []).map(function (x) { return Math.max(0, Math.min(100, Number(x) || 0)); });
      v.setAttribute('points', axes.map(function (val, i) { var a = (-90 + i * 60) * Math.PI / 180, r = Math.max(1.5, R * val / 100); return (50 + Math.cos(a) * r).toFixed(2) + ',' + (50 + Math.sin(a) * r).toFixed(2); }).join(' '));
    }
  });
})();

/* 20/12 11h11 (Manu) : sur le site, le bloc « Dernier brief » (avec le lien d affiliation) prend exactement la
   hauteur du bloc « Prochain live », qui sert de référence. Seulement quand les deux sont côte à côte. */
(function () {
  if (typeof MutationObserver === 'undefined' || typeof window === 'undefined' || !window.addEventListener) return;
  var ro = null, suivi = null;
  // 23/12 16h19 (Manu) : à droite de « Prochain live », le bloc brief + rapport hebdo fait sa hauteur (16h42 : un seul bloc). « À surveiller » + le lien d affiliation font ensemble la hauteur des codes promo.
  function caler() {
    var q = function (c) { return document.querySelector('#communauteApp .ac-card.' + c); };
    var live = q('ac-live'), brief = q('ac-brief'), eco = q('ac-eco2'), affil = q('ac-affil'), codes = q('ac-codes2');
    // Hauteurs ramenées à l échelle 1 : avec le zoom de la page, elles étaient comptées deux fois (brief plus haut que le live, 23/12 17h32).
    var ref = live || brief || eco || codes, zoom = ref && ref.offsetHeight ? ref.getBoundingClientRect().height / ref.offsetHeight : 1;
    var R = function (e) { var q = e.getBoundingClientRect(); return { left: q.left / zoom, top: q.top / zoom, bottom: q.bottom / zoom, height: q.height / zoom }; };
    var cote = function (x, y) { return x && y && x.closest('.ac-col') && y.closest('.ac-col') && x.closest('.ac-col') !== y.closest('.ac-col') && Math.abs(R(x).left - R(y).left) >= 40; };
    // « y juste sous x » dans la même colonne, sans autre bloc entre les deux.
    var suite = function (x, y) { var bx = x && x.closest('.ac-bloc'), by = y && y.closest('.ac-bloc'); return !!(bx && by && bx.nextElementSibling === by); };
    [live, eco, codes].forEach(function (e) { if (e) e.style.minHeight = ''; });
    if (brief) { brief.style.height = ''; brief.classList.remove('ac-brief--cale'); }
    if (document.documentElement.classList.contains('t360-appli')) return;
    if (cote(eco, codes)) {
      var bas = suite(eco, affil) ? affil : eco, pile = R(bas).bottom - R(eco).top, h = Math.ceil(Math.max(pile, R(codes).height));
      eco.style.minHeight = Math.ceil(R(eco).height + h - pile) + 'px'; codes.style.minHeight = h + 'px';
    }
    if (!cote(live, brief)) return;
    // Deux moitiés égales : la hauteur se règle sur le texte le plus long des deux, sinon il frôle le trait or.
    var tx = [].map.call(brief.querySelectorAll('.ac-ligne3__txt'), function (e) { return R(e).height; }), plus = tx.length === 2 ? Math.abs(tx[0] - tx[1]) : 0;
    var haut = Math.ceil(Math.max(R(live).height, R(brief).height + plus));
    if (haut > R(live).height + 1) live.style.minHeight = haut + 'px';
    brief.style.setProperty('height', R(live).height + 'px', 'important'); brief.classList.add('ac-brief--cale');
  }
  function brancher() {
    var live = document.querySelector('#communauteApp .ac-card.ac-live');
    if (live && live !== suivi && window.ResizeObserver) { if (ro) ro.disconnect(); ro = new ResizeObserver(caler); ro.observe(live); suivi = live; }
    caler();
  }
  window.addEventListener('resize', caler);
  var app = null;
  var mo = new MutationObserver(function () { brancher(); });
  function demarrer() { app = document.getElementById('communauteApp'); if (!app) return setTimeout(demarrer, 500); mo.observe(app, { childList: true, subtree: true }); brancher(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
