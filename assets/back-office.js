/**
 * LE BACK-OFFICE COACH (15/10) : la coquille, le routeur, et chaque ecran.
 *
 * Page a part (back-office.html), meme session Supabase que le journal (dans
 * l onglet), reservee aux coachs. Les lectures passent par
 * /api/coach/back-office (agregations en base) et /api/coach/membres (l ecran
 * Membres, rendu par supabase-coach-membres.js, inchange).
 *
 * ⚠️ Chaque ecran dit sa source ; un ecran dont le lot n est pas fait le dit
 * en clair plutot que de montrer du vide ou du faux.
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const txt = (s) => { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };
  const eur = (n) => Number(n || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  const nb = (n) => Number(n || 0).toLocaleString('fr-FR');
  const dateFr = (iso, heure) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) + (heure ? ` à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '');
  };
  const moisFr = (ym) => { const [a, m] = String(ym).split('-'); const d = new Date(Number(a), Number(m) - 1, 1); return d.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }); };
  // ⚠️ Les couleurs des graphiques se LISENT dans le theme au moment du trace :
  // en dur, un graphique dessine en sombre resterait sombre sur le theme clair.
  const sombre = () => document.body.classList.contains('dark-mode');
  const C = () => sombre()
    ? { OR: '#e8b84b', OR2: '#f3d585', ORD: '#b98a2e', GRIS: '#9c9b94', LIGNE: '#1e2128', FOND: '#0a0a0d', VIDE: '#2a2e37' }
    : { OR: '#b98a2e', OR2: '#d3a73c', ORD: '#8f6a1f', GRIS: '#6e685b', LIGNE: '#e2dbcc', FOND: '#f6f2ea', VIDE: '#d2c9b5' };
  let OR = '#e8b84b', OR2 = '#f3d585', ORD = '#b98a2e', GRIS = '#9c9b94', LIGNE = '#1e2128';
  function couleurs() { ({ OR, OR2, ORD, GRIS, LIGNE } = C()); }
  couleurs();

  /* ══ Le toast (supabase-coach-membres.js appelle window.showNotification) ══ */
  let _toastMinuteur = null;
  function dire(message, type) {
    const t = $('boToast');
    if (!t) return;
    t.textContent = message;
    t.classList.toggle('erreur', type === 'error');
    t.classList.add('on');
    clearTimeout(_toastMinuteur);
    _toastMinuteur = setTimeout(() => t.classList.remove('on'), 4200);
  }
  window.showNotification = dire;

  /* ══ L appel serveur ═══════════════════════════════════════════════════════ */
  const cli = () => window.supabaseClient;
  async function appeler(route, action, corps) {
    const { data: s } = await cli().auth.getSession();
    const jeton = s?.session?.access_token;
    if (!jeton) throw new Error('Session expirée, reconnecte-toi.');
    const r = await fetch(route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` },
      body: JSON.stringify({ action, ...(corps || {}) }),
    });
    const c = await r.json().catch(() => ({}));
    if (!r.ok || !c.ok) throw new Error(c.motif || `réponse ${r.status}`);
    return c.resultat;
  }
  // ⚠️ Une seule route coach pour tout le back-office : le plan Hobby de Vercel
  // plafonne a 12 fonctions, voir api/coach/membres.js.
  const BO = (action, corps) => appeler('/api/coach/membres', action, corps);

  /* ══ Le cache par ecran : « Recharger » le vide ═══════════════════════════ */
  const _cache = new Map();
  async function lire(cle, f) {
    if (_cache.has(cle)) return _cache.get(cle);
    const v = await f();
    _cache.set(cle, v);
    return v;
  }

  /* ══ Les graphiques ═══════════════════════════════════════════════════════ */
  const _graphs = new Map();
  function graph(id, config) {
    const cv = $(id);
    if (!cv || !window.Chart) return;
    couleurs();
    if (_graphs.has(id)) { _graphs.get(id).destroy(); _graphs.delete(id); }
    Chart.defaults.color = GRIS;
    Chart.defaults.font.family = '"Inter", system-ui, sans-serif';
    Chart.defaults.borderColor = LIGNE;
    _graphs.set(id, new Chart(cv.getContext('2d'), config));
  }
  const axes = (extra) => ({
    x: { grid: { display: false }, ticks: { color: GRIS } },
    y: { grid: { color: LIGNE }, ticks: { color: GRIS }, beginAtZero: true, ...(extra || {}) },
  });

  /* ══ Le routeur ════════════════════════════════════════════════════════════ */
  const FILS = {
    'accueil': 'Accueil', 'academie/formations': 'Académie · Formations', 'academie/membres': 'Académie · Membres',
    'academie/evaluations': 'Académie · Évaluations', 'academie/diplomes': 'Académie · Diplômes', 'academie/note': 'Académie · Note des membres', 'academie/mails': 'Académie · Mails aux membres', 'academie/lives': 'Académie · Lives membres',
    'marketing/tunnels': 'Marketing · Tunnels de vente', 'marketing/emails': 'Marketing · Emails marketing', 'marketing/webinaires': 'Marketing · Webinaires live',
    'crm': 'CRM', 'ventes/offres': 'Ventes · Offres', 'ventes/commandes': 'Ventes · Commandes & factures', 'ventes/comptabilite': 'Ventes · Comptabilité', 'ventes/affiliation': 'Ventes · Affiliation',
  };
  const CHARGEURS = {};
  // Les lives membres (29/10) : la liste, ou la régie d'un live (#/academie/lives?id=N).
  CHARGEURS['academie/lives'] = async (params) => {
    if (!window.LivesRegie) throw new Error('module des lives non chargé');
    await window.LivesRegie.charger(params, $('boLives'));
  };
  let _ecranCourant = null;

  function lireHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [chemin, requete] = h.split('?');
    const ecran = FILS[chemin] ? chemin : 'accueil';
    return { ecran, params: new URLSearchParams(requete || '') };
  }
  async function router() {
    const { ecran, params } = lireHash();
    _ecranCourant = ecran;
    document.querySelectorAll('.bo-ecran').forEach((e) => { e.hidden = e.dataset.ecran !== ecran; });
    document.querySelectorAll('.bo-nav a').forEach((a) => { if (a.dataset.nav === ecran) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const fil = $('boFil'); if (fil) fil.textContent = FILS[ecran];
    document.title = `${FILS[ecran].replace(' · ', ' > ')} · Back-office Trader 360`;
    $('bo').classList.remove('barre-ouverte');
    window.scrollTo({ top: 0 });
    const f = CHARGEURS[ecran];
    if (f) { try { await f(params); } catch (e) { console.error('[BO]', ecran, e); dire(`Écran « ${FILS[ecran]} » : ${e.message}`, 'error'); } }
  }
  // Compatibilite : supabase-coach-membres.js appelle showCoachSection('coachMembres') pour ouvrir une fiche.
  window.showCoachSection = async (id) => { if (id === 'coachMembres' && _ecranCourant !== 'academie/membres') { location.hash = '#/academie/membres'; await new Promise((r) => setTimeout(r, 50)); } };

  /* ══ ACCUEIL ═══════════════════════════════════════════════════════════════ */
  const kpi = (ic, k, v, s, sous) => `<div class="bo-kpi"><div class="bo-kpi__ic"><i class="fas ${ic}"></i></div><div class="bo-kpi__k">${k}${sous ? `<b>${sous}</b>` : ''}</div><div class="bo-kpi__v">${v}</div>${s ? `<div class="bo-kpi__s">${s}</div>` : ''}</div>`;
  const total = () => (window.FormationDonnees && window.FormationDonnees.total()) || 0;

  CHARGEURS.accueil = async () => {
    const z = $('boAccueil');
    const a = await lire('accueil', () => BO('accueil'));
    const tl = total();
    const av = a.avancement || [];
    const seaux = [0, 0, 0, 0];
    av.forEach((x) => { const p = tl ? Math.min(1, x.vues / tl) : 0; seaux[p >= 1 ? 3 : p >= .5 ? 2 : p > 0 ? 1 : 0] += 1; });
    const moy = av.length && tl ? Math.round(av.reduce((s, x) => s + x.vues, 0) / av.length / tl * 100) : 0;
    z.innerHTML = `
      <div class="bo-kpis">
        ${kpi('fa-users', 'Élèves', nb(a.eleves), `${nb(a.comptes)} comptes · ${nb(a.learnybox_sans_compte)} LearnyBox sans compte`)}
        ${kpi('fa-graduation-cap', 'Accès formation', nb(a.formation_actifs), `${nb(a.journal_actifs)} accès journal · ${nb(a.demandes_journal)} demande${a.demandes_journal > 1 ? 's' : ''}`)}
        ${kpi('fa-bolt', 'Actifs dans la formation', nb(a.actifs_30j), `${nb(a.actifs_7j)} sur 7 jours · ${nb(a.connectes_30j)} connectés au journal`, '30 jours')}
        ${kpi('fa-play', 'Chapitres terminés', nb(a.chapitres_30j), `${nb(a.chapitres_7j)} sur 7 jours`, '30 jours')}
        ${kpi('fa-check-double', 'Quiz réussis', nb(a.quiz_reussis), `${nb(a.quiz_tentatives)} tentative${a.quiz_tentatives > 1 ? 's' : ''} · ${nb(a.notes)} note${a.notes > 1 ? 's' : ''}`)}
        ${kpi('fa-chart-line', 'Journal', nb(a.trades_30j), `trades · ${nb(a.entrees_journal_30j)} entrées de journal`, '30 jours')}
        ${kpi('fa-euro-sign', 'Chiffre d affaires', eur(a.ca_total), `${eur(a.ca_annee)} cette année · ${nb(a.nouveaux_clients_30j)} nouveau${a.nouveaux_clients_30j > 1 ? 'x' : ''} client${a.nouveaux_clients_30j > 1 ? 's' : ''} sur 30 jours`, 'total')}
        ${kpi('fa-percent', 'Avancement moyen', `${moy} %`, `${nb(av.length)} élèves avec une progression · ${seaux[3]} au bout`)}
      </div>
      <div class="bo-grille-3">
        <div class="bo-carte"><h2>Activité dans la formation <small>12 derniers mois</small></h2><div class="bo-graph"><canvas id="gActivite"></canvas></div>
          <div class="bo-legende"><span style="--c:${OR}">Chapitres terminés</span><span style="--c:${GRIS}">Élèves actifs</span></div></div>
        <div class="bo-carte"><h2>Répartition</h2><div class="bo-graph bo-graph--petit"><canvas id="gNiveaux"></canvas></div>
          <div class="bo-legende"><span style="--c:${ORD}">Débutant</span><span style="--c:${OR}">Intermédiaire</span><span style="--c:${OR2}">Confirmé</span></div>
          <h2 style="margin-top:18px">Avancement</h2><div class="bo-graph bo-graph--petit"><canvas id="gAvancement"></canvas></div></div>
      </div>
      <p class="bo-source">Sources : progression et quiz du journal, niveaux LearnyBox, transactions LearnyBox importées le 15/10.</p>`;
    const mois = [...new Set([...(a.chapitres_par_mois || []).map((x) => x.mois), ...(a.eleves_actifs_par_mois || []).map((x) => x.mois)])].sort();
    const serie = (liste) => mois.map((m) => { const x = (liste || []).find((y) => y.mois === m); return x ? Number(x.n) : 0; });
    graph('gActivite', { type: 'bar', data: { labels: mois.map(moisFr), datasets: [
      { label: 'Chapitres terminés', data: serie(a.chapitres_par_mois), backgroundColor: 'rgba(232,184,75,.75)', borderRadius: 6, yAxisID: 'y' },
      { label: 'Élèves actifs', data: serie(a.eleves_actifs_par_mois), type: 'line', borderColor: GRIS, backgroundColor: GRIS, tension: .35, pointRadius: 3, yAxisID: 'y2' },
    ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { ...axes(), y2: { position: 'right', grid: { display: false }, ticks: { color: GRIS }, beginAtZero: true } } } });
    const pn = a.par_niveau || {};
    graph('gNiveaux', { type: 'doughnut', data: { labels: ['Débutant', 'Intermédiaire', 'Confirmé'], datasets: [{ data: [pn.debutant || 0, pn.intermediaire || 0, pn.confirme || 0], backgroundColor: [ORD, OR, OR2], borderColor: C().FOND, borderWidth: 2 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { display: false } } } });
    graph('gAvancement', { type: 'bar', data: { labels: ['Rien', 'Moins de la moitié', 'Plus de la moitié', 'Terminé'], datasets: [{ data: seaux, backgroundColor: [C().VIDE, ORD, OR, OR2], borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: axes() } });
  };

  /* ══ ACADEMIE · FORMATIONS ═════════════════════════════════════════════════ */
  // 01/01/2027 : la formation se modifie ici, voir assets/back-office-formations.js.
  CHARGEURS['academie/formations'] = async () => {
    if (!window.BoFormations) throw new Error('module des formations non chargé');
    await window.BoFormations.charger($('boFormations'), { BO, dire });
  };

  /* ══ ACADEMIE · MEMBRES (supabase-coach-membres.js) ═══════════════════════ */
  CHARGEURS['academie/membres'] = async (params) => {
    if (!window.CoachMembres) return;
    await window.CoachMembres.charger();
    const fiche = params.get('fiche');
    if (fiche) { await window.CoachMembres.ouvrirFicheParEmail(fiche); history.replaceState(null, '', '#/academie/membres'); }
  };

  /* ══ ACADEMIE · EVALUATIONS ════════════════════════════════════════════════ */
  let _evalOuvert = null;
  let _evalFiltre = 'tous';
  CHARGEURS['academie/evaluations'] = async () => {
    const z = $('boEvaluations');
    const liste = await lire('evaluations', () => BO('evaluations'));
    const Q = window.FORMATION_QUIZ || {};
    const visibles = liste.filter((q) => _evalFiltre === 'tous' || (_evalFiltre === 'reussis' ? q.reussi : !q.reussi));
    const reussis = liste.filter((q) => q.reussi).length;
    const moyenne = liste.length ? Math.round(liste.reduce((s, q) => s + (q.total ? q.score / q.total : 0), 0) / liste.length * 100) : 0;
    z.innerHTML = `
      <div class="bo-kpis">
        ${kpi('fa-check-double', 'Tentatives', nb(liste.length), `${nb(reussis)} réussie${reussis > 1 ? 's' : ''} · ${nb(new Set(liste.map((q) => q.user_id)).size)} élève${liste.length > 1 ? 's' : ''}`)}
        ${kpi('fa-percent', 'Score moyen', `${moyenne} %`, 'toutes tentatives confondues')}
        ${kpi('fa-book', 'Quiz en service', nb(Object.keys(Q).length), 'un par module, 80 % pour réussir')}
        ${kpi('fa-award', 'Certifiés', nb(new Set(liste.filter((q) => q.module_cle === '10' && q.reussi).map((q) => q.user_id)).size), `${nb(liste.filter((q) => q.module_cle === '10').length)} tentative${liste.filter((q) => q.module_cle === '10').length > 1 ? 's' : ''} à l examen final`)}
      </div>
      <div class="bo-carte">
        <div class="bo-carte__tete"><h2><b>${nb(visibles.length)}</b> Évaluation${visibles.length > 1 ? 's' : ''}</h2>
          <div class="am-filtres"><button type="button" data-eval-filtre="tous" aria-pressed="${_evalFiltre === 'tous'}">Toutes</button><button type="button" data-eval-filtre="reussis" aria-pressed="${_evalFiltre === 'reussis'}">Réussies</button><button type="button" data-eval-filtre="ratees" aria-pressed="${_evalFiltre === 'ratees'}">Non réussies</button></div></div>
        ${visibles.length ? `<div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Élève</th><th>Évaluation</th><th>Date</th><th>État</th><th>Score</th><th></th></tr></thead><tbody>
          ${visibles.map((q, i) => {
            // ⚠️ La certification (module_cle '10', lot du 15/10) : ses reponses sont { questions, exercices }, pas une liste.
            const cert = q.module_cle === '10';
            const def = cert ? window.FORMATION_CERTIFICATION : Q[q.module_cle];
            // ⚠️ Depuis le 15/10, un quiz de module peut aussi porter des exercices : ses reponses sont alors structurees comme celles de l examen.
            const structure = !!(q.reponses && !Array.isArray(q.reponses));
            const repQ = structure ? ((q.reponses && q.reponses.questions) || []) : (q.reponses || []);
            const repE = structure ? ((q.reponses && q.reponses.exercices) || []) : [];
            const ligneQ = (r) => { const qq = (def ? window.FormationDonnees.questionsDe(def) : []).find((x) => x.id === r.id); if (!qq) return `<li>${txt(r.id)}</li>`; const ok = r.choisie === r.bonne; return `<li class="${ok ? 'ok' : 'ko'}"><b>${txt(qq.enonce)}</b><br>Réponse : ${txt(qq.options[r.choisie] != null ? qq.options[r.choisie] : '(aucune)')}${ok ? '' : `<br><em>Attendu : ${txt(qq.options[r.bonne])}</em>`}</li>`; };
            const ligneE = (r) => { const ex = ((def && def.exercices) || []).find((x) => x.id === r.id); const titre = ex ? ex.titre : r.id; const detailE = r.type === 'reperer' ? `choisi ${txt(r.choix || 'rien')} · attendu ${txt(r.cible || '')}` : r.type === 'zone' ? `bande posée à ${txt(r.bande != null ? r.bande.toLocaleString('fr-FR', { minimumFractionDigits: 2 }) : '·')}, attendu ${txt(Number(r.attendu).toLocaleString('fr-FR', { minimumFractionDigits: 2 }))}` : `coché ${(r.coches || []).map((i) => (ex && ex.candidats.find((c) => c.i === i) || {}).lettre || i).join(', ') || 'rien'} · attendu ${(r.bons || []).map((i) => (ex && ex.candidats.find((c) => c.i === i) || {}).lettre || i).join(', ')}`; return `<li class="${r.ok ? 'ok' : 'ko'}"><b>${txt(titre)}</b> (${r.ok ? `${def ? def.points_par_exercice : 5} points` : '0 point'})<br>${detailE}</li>`; };
            const detail = _evalOuvert === q.id && def ? `<tr class="am-quiz-detail"><td colspan="6">${repE.length ? `<p class="bo-source" style="margin:0 0 6px"><b>Exercices sur graphique</b></p><ol class="am-reponses">${repE.map(ligneE).join('')}</ol><p class="bo-source" style="margin:10px 0 6px"><b>Questions</b></p>` : ''}<ol class="am-reponses">${repQ.map(ligneQ).join('')}</ol></td></tr>` : '';
            return `<tr><td><b>${txt(q.eleve.nom || 'Nom non renseigné')}</b><br><small style="color:var(--text-soft)">${txt(q.eleve.email)}</small></td><td>${cert ? 'Certification Trader 360 : examen final' : `Quiz Trader 360 : Module ${txt(q.module_cle)}`}${def && !cert ? `<br><small style="color:var(--text-soft)">${txt(def.titre || '')}</small>` : cert ? '<br><small style="color:var(--text-soft)">questions et exercices sur graphique</small>' : ''}</td><td>${txt(dateFr(q.created_at, true))}</td><td><span class="bo-pill ${q.reussi ? 'bo-pill--ok' : 'bo-pill--non'}">${q.reussi ? 'Réussie' : 'Non réussie'}</span></td><td><b>${q.score} / ${q.total}</b> (${q.total ? Math.round(q.score / q.total * 100) : 0} %)</td><td><button type="button" class="bo-oeil" data-eval="${txt(q.id)}" title="Voir ses réponses">&#128065;</button></td></tr>${detail}`;
          }).join('')}</tbody></table></div>` : '<p class="bo-vide">Aucune évaluation dans ce filtre.</p>'}
        <p class="bo-source">Les quiz du journal remplacent les évaluations LearnyBox, qui ne sont pas reprises. L'œil déplie les réponses question par question.</p>
      </div>`;
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-eval], [data-eval-filtre]');
    if (!b) return;
    if (b.dataset.eval) _evalOuvert = _evalOuvert === b.dataset.eval ? null : b.dataset.eval;
    if (b.dataset.evalFiltre) _evalFiltre = b.dataset.evalFiltre;
    CHARGEURS['academie/evaluations']();
  });

  /* ══ ACADEMIE · NOTE DES MEMBRES (en service le 02/01/2027) : lecture seule, coachs seulement ═══ */
  const NOTE_COLS = [['tenue', 'Tenue du journal'], ['scoring', 'Scoring trader'], ['formation', 'Formation'], ['lives', 'Lives'], ['entraide', 'Entraide'], ['ambassadeur', 'Ambassadeur'], ['temoignage', 'Témoignage'], ['compta', 'Compta']];
  const NOTE_PROFILS = { demo: 'Démo', challenge: 'Challenge', finance: 'Financé', finance_payout: 'Financé, payout récent' };
  const jourMois = (d) => String(d || '').split('-').reverse().slice(0, 2).join('/');
  const un = (n) => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  CHARGEURS['academie/note'] = async () => {
    const z = $('boNote');
    const r = await lire('nouvelle_note', () => BO('nouvelle_note'));
    const ligne = (x) => `<tr><td class="num">${x.rang || ''}</td><td><b>${txt(x.nom)}</b><small>${NOTE_PROFILS[x.profil]}, maximum ${x.plafond}${x.pause ? `. Note du ${jourMois(x.au)}` : ''}</small></td><td class="num"><b class="bo-note__v">${un(x.note)}</b></td><td class="num">${un(x.travail)}</td>${NOTE_COLS.map(([k]) => `<td class="num${x.points[k] ? '' : ' nul'}">${un(x.points[k])}</td>`).join('')}</tr>`;
    z.innerHTML = `
      ${r.alertes.length ? `<div class="bo-carte"><h2>À savoir</h2><ul class="bo-note-alertes">${r.alertes.map((a) => `<li>${txt(a)}</li>`).join('')}</ul></div>` : ''}
      <div class="bo-carte">
        <div class="bo-carte__tete"><h2><b>${nb(r.classement.length)}</b> membre${r.classement.length > 1 ? 's' : ''} classé${r.classement.length > 1 ? 's' : ''}</h2></div>
        <div class="bo-enveloppe"><table class="bo-table bo-table--compact bo-note"><thead><tr><th class="num">Rang</th><th>Membre</th><th class="num">Note</th><th class="num">Travail</th>${NOTE_COLS.map(([k, t]) => `<th class="num">${t}<small>sur ${r.poids[k]}</small></th>`).join('')}</tr></thead><tbody>
          ${r.classement.map(ligne).join('')}${r.en_pause.length ? `<tr class="bo-note__pause"><td colspan="${4 + NOTE_COLS.length}">En pause, note gardée, hors classement (${nb(r.en_pause.length)})</td></tr>${r.en_pause.map(ligne).join('')}` : ''}
        </tbody></table></div>
        <p class="bo-source">Note = travail sur 100 multiplié par le maximum du profil. Période de 20 jours de bourse jusqu'au ${jourMois(r.le)}, sans rien compter avant le ${String(r.depart).split('-').reverse().join('/')}. ${nb(r.sans_note)} membres à 0, sans trade sur la période.${r.entraide_le ? ` Entraide relevée le ${jourMois(r.entraide_le)}.` : ''}</p>
      </div>`;
  };

  /* ══ ACADEMIE · DIPLOMES ═══════════════════════════════════════════════════ */
  let _diplFiltre = 'tous';
  function badgesDe(lecons, quizReussis) {
    const FD = window.FormationDonnees;
    const M = (FD && FD.MODULES) || [];
    const vus = new Set(lecons || []);
    const quiz = new Set(quizReussis || []);
    // ⛔ La règle « module terminé » unique (formation-donnees.js) : un quiz réussi suffit.
    const modules = M.filter((m) => !m.introduction && m.lecons.length).map((m) => ({ m, n: FD.leconsAFaire(m, (id) => vus.has(id)).filter((l) => vus.has(l.id)).length, t: FD.leconsAFaire(m, (id) => vus.has(id)).length, fini: FD.moduleTermine(m, (id) => vus.has(id), (cle) => quiz.has(cle)) }));
    const finis = modules.filter((x) => x.fini);
    const cert = finis.some((x) => x.m.cle === '10');
    return { modules, finis, cert, vus: FD ? FD.vuesComptees(vus) : vus.size };
  }
  CHARGEURS['academie/diplomes'] = async () => {
    const z = $('boDiplomes');
    const eleves = await lire('progression', () => BO('progression'));
    const tl = total();
    // ⚠️ La certification se lit dans `certifie_le` (examen final reussi), pas dans les chapitres vus.
    const lignes = eleves.map((e) => ({ e, b: { ...badgesDe(e.lecons, e.quiz_reussis), cert: !!e.certifie_le } }));
    const certifies = lignes.filter((x) => x.b.cert).length;
    const avecBadges = lignes.filter((x) => x.b.finis.length).length;
    const visibles = lignes.filter((x) => _diplFiltre === 'tous' || (_diplFiltre === 'certifies' ? x.b.cert : _diplFiltre === 'non' ? !x.b.cert : x.b.finis.length > 0));
    z.innerHTML = `
      <div class="bo-kpis">
        ${kpi('fa-award', 'Certifiés Trader 360', nb(certifies), `${nb(lignes.length - certifies)} non certifiés`)}
        ${kpi('fa-medal', 'Élèves avec au moins un badge', nb(avecBadges), 'un badge par module terminé en entier')}
        ${kpi('fa-users', 'Élèves', nb(lignes.length), 'comptes actifs du journal')}
      </div>
      <div class="bo-carte">
        <div class="bo-carte__tete"><h2><b>${nb(visibles.length)}</b> Élève${visibles.length > 1 ? 's' : ''}</h2>
          <div class="am-filtres"><button type="button" data-dipl-filtre="tous" aria-pressed="${_diplFiltre === 'tous'}">Tous</button><button type="button" data-dipl-filtre="certifies" aria-pressed="${_diplFiltre === 'certifies'}">Certifiés</button><button type="button" data-dipl-filtre="non" aria-pressed="${_diplFiltre === 'non'}">Non certifiés</button><button type="button" data-dipl-filtre="badges" aria-pressed="${_diplFiltre === 'badges'}">Avec badges</button></div></div>
        <div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Élève</th><th>Avancement</th><th>Badges</th><th>Certification</th><th></th></tr></thead><tbody>
          ${visibles.map(({ e, b }) => `<tr><td><b>${txt(e.nom || 'Nom non renseigné')}</b><br><small style="color:var(--text-soft)">${txt(e.email)}</small></td>
            <td><div class="bo-barre-prog"><i style="width:${tl ? Math.round(b.vus / tl * 100) : 0}%"></i></div><small style="color:var(--text-soft)">${b.vus} / ${tl} chapitres</small></td>
            <td>${b.finis.length ? b.finis.map((x) => `<span class="am-badge">${x.m.cle === '10' ? 'Certification' : `Module ${txt(x.m.numero)}`}</span>`).join(' ') : '<span style="color:var(--text-disabled)">aucun</span>'}</td>
            <td><span class="bo-pill ${b.cert ? 'bo-pill--ok' : ''}">${b.cert ? 'Certifié Trader 360' : 'Non certifié'}</span>${b.cert ? `<br><small style="color:var(--text-soft)">le ${txt(dateFr(e.certifie_le))}</small>` : ''}</td>
            <td>${b.cert && window.FormationDiplome ? `<button type="button" class="bo-btn bo-btn--fantome" data-dipl-pdf="${txt(e.user_id)}" title="Le même certificat que celui de l'élève">Certificat PDF</button> ` : ''}<a class="bo-oeil" href="#/academie/membres?fiche=${encodeURIComponent(e.email)}" title="Ouvrir la fiche">&#128065;</a></td></tr>`).join('')}
        </tbody></table></div>
        <p class="bo-source">Un badge = un module terminé en entier (tous ses chapitres, quiz compris). La certification Trader 360 = l'examen final réussi (20 questions et 4 exercices sur graphique, 80 % et 3 exercices sur 4) ; la date est celle de la première réussite. Le certificat PDF est celui que l'élève télécharge dans son espace : même nom, même date, même score, même numéro.</p>
      </div>`;
  };
  /**
   * ⛔ LE MÊME CERTIFICAT QUE CELUI DE L'ÉLÈVE : mêmes champs, même règle de numéro
   * (supabase-formation.js, donneesCertificat). Un écart ferait circuler deux
   * certificats différents pour la même personne.
   */
  document.addEventListener('click', async (e) => {
    const p = e.target.closest('[data-dipl-pdf]');
    if (!p) return;
    const el = (await lire('progression', () => BO('progression'))).find((x) => x.user_id === p.dataset.diplPdf);
    if (!el || !el.certifie_le) return;
    p.disabled = true;
    try {
      await window.FormationDiplome.telecharger({
        prenom: el.nom || el.email, nom: '', date: el.certifie_le,
        score: el.certifie_score ? el.certifie_score.score : null, total: el.certifie_score ? el.certifie_score.total : null,
        numero: `T360-C-${new Date(el.certifie_le).getFullYear()}-${String(el.user_id).replace(/-/g, '').slice(0, 6).toUpperCase()}`,
        logo: '/assets/marque/t360-logo-or.png',
      });
    } finally { p.disabled = false; }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dipl-filtre]');
    if (!b) return;
    _diplFiltre = b.dataset.diplFiltre;
    CHARGEURS['academie/diplomes']();
  });

  /* ══ MARKETING, CRM, AFFILIATION : ce qui vient, dit en clair ═══════════════ */
  const avenir = (cartes) => `<div class="bo-avenir">${cartes.map(([t, p]) => `<div class="bo-avenir__carte"><h3>${t}</h3><p>${p}</p></div>`).join('')}</div>`;
  /* ══ MARKETING · TUNNELS DE VENTE ══════════════════════════════════════════
   * Arbitrage de Nadir du 20/10/2026 : quatre modeles (webinaire, presentiel, page
   * de vente, ressource offerte), des exemples propres, publies sur trader360.fr/t/.
   * ⛔ Les modeles, les champs et la regle de publication vivent dans le depot du SITE
   * (src/donnees/tunnels.ts) et arrivent ici par le pont : rien n'est recopie.
   * Le pont : action `tunnels` de /api/coach/membres, qui appelle le site cote serveur. */
  const SITE_PUBLIC = 'https://www.trader360.fr';
  const TUN = (sous_action, corps) => BO('tunnels', { sous_action, ...(corps || {}) });
  const LIB_TYPE = { webinaire: 'Webinaire', presentiel: 'Présentiel', vente: 'Page de vente', lead: 'Ressource offerte' };
  const LIB_STATUT = { brouillon: ['Brouillon', 'attend'], publie: ['Publié', 'ok'], archive: ['Archivé', ''] };
  let _tun = { vue: 'liste', id: null, type: null, brouillon: null, inscrits: null };
  // Le lien à partager, en version courte (16/11/2026) : trader360.fr redirige vers www en gardant le chemin et le ?ref.
  const lienPublic = (t) => `https://trader360.fr/t/${t.slug}`;
  // Le lien « candidater » du live (/t/<slug>/candidater/) : le site redirige vers le questionnaire marqué utm_campaign=<slug>.
  const lienCandidatureLive = (t) => `${SITE_PUBLIC}/t/${t.slug}/candidater/`;
  // LA RÉGIE DU LIVE (25/10) : CTA à l'écran, question à l'écran, sondage, chat modéré,
  // compteurs, adresse de l'incrustation OBS. ⛔ Clé = jeton d'aperçu, ne pas la partager.
  const lienSalleCoach = (t) => `${SITE_PUBLIC}/t/${t.slug}/regie/?coach=${t.jeton_apercu}`;
  const lienApercu = (t) => `${SITE_PUBLIC}/t/${t.slug}/?apercu=${t.jeton_apercu}`;
  const slugDe = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

  function champHtml(c, v) {
    const val = Array.isArray(v) ? v.join('\n') : (v == null ? '' : String(v));
    const id = `tun_${c.cle}`;
    const aide = c.aide ? `<small>${txt(c.aide)}</small>` : '';
    const ob = c.obligatoire ? ' <b class="bo-oblig">*</b>' : '';
    let entree;
    if (c.genre === 'image') {
      // La valeur (l'adresse de la photo dans le compartiment du site) vit dans un champ caché, lu comme les autres.
      return `<div class="bo-tun-champ bo-tun-photo"><span>${txt(c.libelle)}</span>
        <input type="hidden" data-tun-champ="${txt(c.cle)}" data-genre="image" value="${txt(val)}">
        <div class="bo-tun-photo__cadre" data-tun-photo-vue>${val ? `<img src="${txt(val)}" alt="">` : '<i class="fas fa-image"></i>'}</div>
        <div class="bo-tun-actions"><label class="bo-btn bo-btn--fantome"><input type="file" accept="image/jpeg,image/png,image/webp,image/heic" data-tun-photo hidden>${val ? 'Remplacer la photo' : 'Ajouter une photo'}</label>
        ${val ? '<button type="button" class="bo-btn bo-btn--fantome" data-tun-photo-retirer>Retirer</button>' : ''}</div>${aide}</div>`;
    }
    /**
     * ⛔ UN GENRE INCONNU N'EST PAS RENDU COMME DU TEXTE. Les champs viennent du site ;
     * un back-office resté ouvert pendant une mise en ligne reçoit un genre qu'il ne
     * connaît pas. Le 21/10, l'ancien code a rendu « Photo » en case de texte, et le
     * site a refusé l'enregistrement sans que rien n'explique pourquoi.
     */
    const GENRES = ['texte', 'long', 'liste', 'date', 'url', 'nombre', 'image', 'case'];
    if (!GENRES.includes(c.genre)) return `<div class="bo-tun-champ"><span>${txt(c.libelle)}</span><p class="bo-tun-manque">Ce champ demande une version plus récente du back-office : recharge la page (Cmd + Maj + R).</p></div>`;
    // LA CASE À COCHER (16/11/2026, question « Tu trades déjà ? ») : enregistrée en booléen, jamais en texte.
    if (c.genre === 'case') {
      return `<label class="bo-tun-champ" for="${id}"><span>${txt(c.libelle)}${ob}</span>
        <span class="bo-tun-case"><input id="${id}" data-tun-champ="${txt(c.cle)}" data-genre="case" type="checkbox" ${v === true ? 'checked' : ''}> Activée</span>${aide}</label>`;
    }
    if (c.genre === 'long' || c.genre === 'liste') entree = `<textarea id="${id}" data-tun-champ="${txt(c.cle)}" data-genre="${c.genre}" rows="${c.genre === 'liste' ? 5 : 3}">${txt(val)}</textarea>`;
    else if (c.genre === 'date') entree = `<input id="${id}" data-tun-champ="${txt(c.cle)}" data-genre="date" type="text" placeholder="AAAA-MM-JJTHH:MM" value="${txt(val)}">`;
    else entree = `<input id="${id}" data-tun-champ="${txt(c.cle)}" data-genre="${c.genre}" type="${c.genre === 'nombre' ? 'number' : 'text'}" value="${txt(val)}">`;
    return `<label class="bo-tun-champ" for="${id}"><span>${txt(c.libelle)}${ob}</span>${entree}${aide}</label>`;
  }

  async function vueTunnels() {
    const z = $('boTunnels');
    const modeles = await lire('tunnels:modeles', () => TUN('modeles'));
    if (_tun.vue === 'choix') {
      z.innerHTML = `<div class="bo-carte"><div class="bo-carte__tete"><h2>Choisir un modèle</h2><button type="button" class="bo-btn bo-btn--fantome" data-tun-retour>Retour</button></div>
        <div class="bo-modeles">${modeles.map((m) => `<div class="bo-modele"><div class="bo-modele__apercu"><i class="or"></i><i class="titre"></i><i></i><i style="width:85%"></i>${m.formulaire ? '<i style="width:60%"></i><i style="width:60%"></i>' : ''}<i class="btn"></i></div>
          <div class="bo-modele__corps"><h3>${txt(m.nom)}</h3><p>${txt(m.resume)}</p><p class="bo-tun-ex">Exemple : « ${txt(m.exemple.titre)} »</p><button type="button" class="bo-btn bo-btn--or" data-tun-creer="${m.type}">Partir de cet exemple</button></div></div>`).join('')}</div>
        <p class="bo-source">Chaque exemple est prêt à adapter. Les dates, lieux et prix y sont marqués [À VALIDER] : la page ne peut pas être publiée tant qu'il en reste.</p></div>`;
      return;
    }
    if (_tun.vue === 'edition') {
      const t = _tun.brouillon;
      if (!_tun.listes) {
        try { _tun.listes = await lire('tunnels:listes', () => TUN('listes_brevo')); } catch (e) { _tun.listes = []; dire(`Listes Brevo illisibles : ${e.message}`, 'error'); }
      }
      const m = modeles.find((x) => x.type === t.type);
      // Les affiliés, pour la carte « Liens traqués » (16/11/2026). ⛔ Une lecture en échec n'empêche pas l'éditeur.
      // ⚠️ Chargés aussi en BROUILLON : la carte s'affiche avant publication, pour préparer les liens à l'avance.
      if (t.id && m.formulaire && !_tun.affilies) {
        try { _tun.affilies = ((await lire('affiliation', () => BO('affiliation', { sous_action: 'lister' }))) || {}).affilies || []; } catch (e) { _tun.affilies = []; dire(`Affiliés illisibles : ${e.message}`, 'error'); }
      }
      const st = LIB_STATUT[t.statut || 'brouillon'];
      const manq = t.manquants || [];
      z.innerHTML = `<div class="bo-carte"><div class="bo-carte__tete"><h2>${txt(LIB_TYPE[t.type])} <span class="bo-pill bo-pill--${st[1]}">${st[0]}</span></h2>
          <div class="bo-tun-actions"><button type="button" class="bo-btn bo-btn--fantome" data-tun-retour>Retour à la liste</button>
          ${t.id ? `<a class="bo-btn bo-btn--fantome" href="${txt(lienApercu(t))}" target="_blank" rel="noopener">Aperçu</a>` : ''}
          <button type="button" class="bo-btn bo-btn--or" data-tun-enregistrer>Enregistrer</button>
          ${t.id && t.statut !== 'publie' ? `<button type="button" class="bo-btn bo-btn--or" data-tun-statut="publie" ${manq.length ? `disabled title="À compléter : ${txt(manq.join(', '))}"` : ''}>Publier</button>` : ''}
          ${t.id && t.statut === 'publie' ? `<button type="button" class="bo-btn bo-btn--fantome" data-tun-statut="brouillon">Dépublier</button>` : ''}
          ${t.id && t.statut === 'brouillon' ? `<button type="button" class="bo-btn bo-btn--fantome" data-tun-statut="archive" title="Retire la page de la liste active, garde ses inscrits">Archiver</button>` : ''}
          ${t.id && t.statut !== 'publie' ? `<button type="button" class="bo-btn bo-btn--fantome bo-btn--danger" data-tun-supprimer title="Supprime la page et sa photo. Impossible si elle a des inscrits.">Supprimer</button>` : ''}</div></div>
        ${manq.length ? `<p class="bo-tun-manque">Avant publication : ${txt(manq.join(' · '))}</p>` : ''}
        ${t.statut === 'publie' ? `<p class="bo-tun-lien">En ligne : <a href="${txt(lienPublic(t))}" target="_blank" rel="noopener">${txt(lienPublic(t))}</a> <button type="button" class="bo-btn bo-btn--fantome" data-tun-copier="${txt(lienPublic(t))}">Copier le lien</button></p>` : ''}
        ${t.id && m.formulaire ? liensTraques(t, _tun.inscrits) : ''}
        <div class="bo-tun-grille">
          <label class="bo-tun-champ"><span>Titre <b class="bo-oblig">*</b></span><input data-tun-titre type="text" value="${txt(t.titre)}"></label>
          <label class="bo-tun-champ"><span>Adresse de la page <b class="bo-oblig">*</b></span><input data-tun-slug type="text" value="${txt(t.slug)}"><small>trader360.fr/t/<b data-tun-slug-vu>${txt(t.slug)}</b>/</small></label>
          ${m.formulaire ? `<label class="bo-tun-champ"><span>Liste Brevo des inscrits</span>
            <select data-tun-liste><option value="">Aucune : inscrits visibles ici seulement</option>
              ${(_tun.listes || []).map((l) => `<option value="${l.id}" ${String(l.id) === String(t.brevo_liste ?? '') ? 'selected' : ''}>${txt(l.nom)} (n° ${l.id}${l.contacts != null ? `, ${l.contacts} contact${l.contacts > 1 ? 's' : ''}` : ''})</option>`).join('')}
              ${t.brevo_liste && !(_tun.listes || []).some((l) => String(l.id) === String(t.brevo_liste)) ? `<option value="${txt(t.brevo_liste)}" selected>Liste n° ${txt(t.brevo_liste)} : introuvable dans Brevo, à remplacer</option>` : ''}
            </select>
            <small>Les inscrits y entrent automatiquement. Les listes du brief (17 et 18) ne sont pas proposées. <button type="button" class="bo-lien" data-tun-creer-liste>Créer une liste pour ce tunnel</button></small></label>` : ''}
          ${m.champs.map((c) => champHtml(c, (t.contenu || {})[c.cle])).join('')}
        </div></div>
        ${t.id && m.formulaire ? `<div class="bo-carte"><div class="bo-carte__tete"><h2>Inscrits <small>${_tun.inscrits ? _tun.inscrits.length : '…'}</small></h2>${t.type === 'webinaire' ? boutonReplay(t, _tun.inscrits) : ''}</div>${t.type === 'webinaire' ? suiviWebinaire(t) : ''}${tableInscrits(_tun.inscrits, t.type, t)}</div>` : ''}`;
      if (t.id && m.formulaire && !_tun.inscrits) {
        try { _tun.inscrits = await TUN('inscrits', { id: t.id }); } catch (e) { _tun.inscrits = []; dire(`Inscrits illisibles : ${e.message}`, 'error'); }
        if (_tun.vue === 'edition' && _tun.brouillon && _tun.brouillon.id === t.id) vueTunnels();
      }
      return;
    }
    const liste = await lire('tunnels:liste', () => TUN('lister'));
    z.innerHTML = `<div class="bo-carte"><div class="bo-carte__tete"><h2><b>${liste.length}</b> Tunnel${liste.length > 1 ? 's' : ''}</h2><button type="button" class="bo-btn bo-btn--or" data-tun-nouveau><i class="fas fa-plus"></i> Créer un tunnel</button></div>
      ${liste.length ? `<div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Page</th><th>Type</th><th>État</th><th class="num">Inscrits</th><th>Modifiée</th><th></th></tr></thead><tbody>
        ${liste.map((t) => { const st = LIB_STATUT[t.statut]; return `<tr><td><b>${txt(t.titre)}</b><br><small style="color:var(--text-soft)">/t/${txt(t.slug)}/</small></td><td>${txt(LIB_TYPE[t.type])}</td><td><span class="bo-pill bo-pill--${st[1]}">${st[0]}</span></td><td class="num">${t.inscrits}</td><td>${txt(dateFr(t.updated_at))}</td><td class="bo-tun-ligne-actions"><button type="button" class="bo-oeil" data-tun-ouvrir="${t.id}" title="Ouvrir">&#128065;</button>${t.statut !== 'publie' && !t.inscrits ? `<button type="button" class="bo-oeil bo-tun-corbeille" data-tun-supprimer="${t.id}" data-titre="${txt(t.titre)}" title="Supprimer ce brouillon"><i class="fas fa-trash-alt"></i></button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>` : `<p class="bo-vide">Aucun tunnel pour l'instant. « Créer un tunnel » propose quatre modèles avec un exemple prêt à adapter.</p>`}
      <p class="bo-source">Pages publiées sur trader360.fr/t/, inscrits enregistrés dans la base du site et versés dans la liste Brevo choisie. Après chaque page ou inscription, la suite est toujours le questionnaire : l'offre est envoyée en personne après l'appel, depuis Ventes · Offres.</p></div>`;
  }
  /**
   * LES LIENS TRAQUÉS (Nadir, 16/11/2026) : un lien d'inscription par partenaire ou par
   * canal (Quentin, une story, un mail), pour savoir d'où vient chaque inscrit.
   * ⛔ Rien de nouveau en base : la page d'inscription enregistre DÉJÀ les paramètres
   *    utm_* de son adresse sur l'inscrit (tunnel_inscrits.utm, depuis le 20/10). Le lien
   *    porte utm_source=<nom>, et l'inscrit garde ce nom. Le décompte se lit sur les
   *    inscrits eux-mêmes : une seule vérité, rien à tenir à jour à côté.
   * ⚠️ Le nom est normalisé (minuscules, sans accents ni espaces) : « Quentin » et
   *    « quentin » sont la même source, sinon le décompte se couperait en deux.
   */
  const sourceDe = (nom) => String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  // ⚠️ Forme COURTE (16/11/2026) : trader360.fr/t/<page>?s=instagram. La page lit `s` comme
  // utm_source (src/pages/t/[slug].astro du site). L'ancienne forme utm_… reste comprise.
  const lienTraque = (t, source) => `${lienPublic(t)}?s=${encodeURIComponent(source)}`;
  /**
   * LE LIEN D'UN AFFILIÉ (16/11/2026, webinaire du 29/11 avec Quentin) : `ref=CODE` en plus
   * des utm. Le site relit le code (affilié ACTIF), le range dans l'inscrit (utm.ref), et
   * l'attribution suit jusqu'à la candidature : lien « Candidater » personnel de la salle
   * et du replay, puis filet par e-mail dans le questionnaire (90 jours). C'est la
   * candidature attribuée qui ouvre la commission, dans Ventes · Affiliation.
   */
  /**
   * ⚠️ LIEN COURT (Nadir, 16/11/2026 : « trop long, pas beau ») : trader360.fr/t/<page>?ref=<code>.
   * Les utm ne servent à rien ici : le site pose lui-même utm_source = code quand ref est
   * valide (tunnel-inscription.ts). Mesuré le même jour : sans « www » ni barre finale, le
   * site redirige vers www.trader360.fr/t/<page>?ref=… en GARDANT le code.
   */
  const lienAffilieTunnel = (t, code) => `https://trader360.fr/t/${t.slug}?ref=${encodeURIComponent(code)}`;
  const affilieParCode = (code) => (_tun.affilies || []).find((a) => a.code === String(code || '').toLowerCase()) || null;
  /**
   * RECHERCHE PAR PRÉNOM (Nadir, 16/11/2026 : « si un jour on a 500 membres »). Le champ
   * propose les affiliés au fil de la frappe (datalist native). La saisie se résout ainsi :
   * libellé exact choisi dans la liste, sinon code exact, sinon UN SEUL affilié dont le nom
   * contient le texte (« quentin » ne suffit pas s'il y a deux Quentin : on le dit).
   */
  const libAffilie = (a) => `${a.nom} · ${a.type === 'membre' ? 'membre' : 'extérieur'} · ${a.code}`;
  function affilieDepuisSaisie(v) {
    const s = sansAccent(v).trim();
    if (!s) return { a: null };
    const actifs = (_tun.affilies || []).filter((a) => a.actif);
    const exact = actifs.find((a) => sansAccent(libAffilie(a)) === s || a.code === s);
    if (exact) return { a: exact };
    const proches = actifs.filter((a) => sansAccent(a.nom).includes(s));
    if (proches.length === 1) return { a: proches[0] };
    return { a: null, erreur: proches.length ? `${proches.length} affiliés correspondent à « ${v} » : choisis-le dans la liste proposée.` : `Aucun affilié actif ne correspond à « ${v} ».` };
  }
  function liensTraques(t, inscrits) {
    const parSource = new Map();
    // ⚠️ Les liens CRÉÉS sont gardés dans le tunnel (contenu.liens_suivis, 16/11/2026) : ils
    // restent listés, à 0 inscrit, avant la première inscription. Avant, un lien créé
    // disparaissait au rechargement : seules les sources ayant déjà un inscrit s'affichaient.
    ((t.contenu || {}).liens_suivis || []).forEach((s) => { if (s) parSource.set(s, 0); });
    (inscrits || []).forEach((i) => { const s = (i.utm && i.utm.utm_source) || 'direct'; parSource.set(s, (parSource.get(s) || 0) + 1); });
    const lignes = [...parSource.entries()].sort((a, b2) => b2[1] - a[1]);
    const actifs = (_tun.affilies || []).filter((a) => a.actif);
    const nomSource = (s) => { const a = affilieParCode(s); return a ? `${txt(a.nom)} <span class="bo-pill bo-pill--ok" title="Affilié ${txt(a.code)} : commission sur les adhésions venues de ce lien">Affilié</span>${a.actif ? '' : ' <span class="bo-pill">désactivé</span>'}` : txt(s === 'direct' ? 'Lien direct, sans source' : s); };
    return `<div class="bo-carte"><div class="bo-carte__tete"><h2>Liens traqués</h2></div>
      <p class="bo-source">Un lien par partenaire ou par canal : chaque inscrit garde le nom de la source par laquelle il est arrivé. Pour un partenaire payé à la commission, choisis-le dans « Affilié » : l'inscrit lui reste attribué jusqu'à sa candidature.</p>
      ${t.statut === 'publie' ? '' : '<p class="bo-tun-manque">Page pas encore publiée : tu peux préparer les liens, ils fonctionneront dès la publication.</p>'}
      <div class="bo-tun-lien"><label>Affilié (commission) <input data-tun-affilie type="search" list="boTunAffilies" class="bo-select" placeholder="Tape un prénom, par exemple Quentin" autocomplete="off" style="min-width:300px">
          <datalist id="boTunAffilies">${actifs.map((a) => `<option value="${txt(libAffilie(a))}"></option>`).join('')}</datalist></label>
        <input data-tun-source type="text" maxlength="40" placeholder="Ou nom de la source, par exemple story" style="min-width:260px">
        <button type="button" class="bo-btn bo-btn--or" data-tun-traquer>Créer le lien</button></div>
      ${_tun.affilies && !actifs.length ? '<p class="bo-source">Aucun affilié actif : crée-le d\'abord dans Ventes · Affiliation (« Affilié extérieur »).</p>' : ''}
      <p class="bo-tun-lien" data-tun-lien-traque hidden></p>
      ${inscrits ? (lignes.length ? `<div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Source</th><th class="num">Inscrits</th><th></th></tr></thead><tbody>
        ${lignes.map(([s, n]) => `<tr><td><b>${nomSource(s)}</b></td><td class="num">${n}</td><td>${s === 'direct' ? '' : `<button type="button" class="bo-lien" data-tun-copier="${txt(affilieParCode(s) ? lienAffilieTunnel(t, affilieParCode(s).code) : lienTraque(t, s))}">Copier son lien</button>`}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="bo-vide">Aucun inscrit pour l instant.</p>') : '<p class="bo-vide">Chargement…</p>'}</div>`;
  }
  function tableInscrits(l, type, t) {
    if (!l) return '<p class="bo-vide">Chargement…</p>';
    if (!l.length) return '<p class="bo-vide">Aucun inscrit pour l instant.</p>';
    // 16/11/2026 : l'affilié de l'inscrit (utm.ref) et la question « Tu trades déjà ? ».
    // La colonne reste visible si des réponses existent, même après avoir décoché la question.
    const avecTrade = !!(t && t.contenu && t.contenu.question_trade === true) || l.some((i) => i.champs && i.champs.trade_deja);
    const affilie = (i) => { const c = i.utm && i.utm.ref; if (!c) return '<span class="bo-tun-non">non</span>'; const a = affilieParCode(c); return a ? `<span title="${txt(c)}">${txt(a.nom)}</span>` : txt(c); };
    // Le suivi du webinaire (25/10) : rappels, présence au direct, replay, candidature qui en vient.
    const w = type === 'webinaire';
    const oui = (v, titre) => (v ? `<span class="bo-pill bo-pill--ok" title="${txt(titre || dateFr(v))}">oui</span>` : '<span class="bo-tun-non">non</span>');
    const rappel = (i) => (i.rappel_erreur ? `<span class="bo-pill bo-pill--attend" title="${txt(i.rappel_erreur)}">non parti</span>`
      : [i.rappel_veille_le && 'veille', i.rappel_heure_le && 'heure'].filter(Boolean).join(' + ') || '<span class="bo-tun-non">pas encore</span>');
    const replay = (i) => (i.replay_vu_le ? oui(i.replay_vu_le, `vu le ${dateFr(i.replay_vu_le)}`).replace('>oui<', '>vu<') : i.replay_envoye_le ? 'envoyé' : '<span class="bo-tun-non">non</span>');
    /**
     * « ADRESSE À VÉRIFIER » (Emmanuel, 31/12/2026) : un mail du webinaire est revenu en erreur.
     * Le site donne la raison (`adresse_a_verifier`), false si rien, null s'il n'a pas pu lire Brevo.
     * ⛔ Une réponse d'un site pas encore à jour n'a pas ce champ : l'écran reste comme avant.
     * Ces inscrits passent en haut : ce sont les seuls à rappeler.
     */
    const aVerifier = (i) => (w && typeof i.adresse_a_verifier === 'string' ? i.adresse_a_verifier : '');
    const tel = (i) => { const n = String(i.telephone || '').replace(/[^\d+]/g, ''); return n ? `<a href="tel:${txt(n)}">${txt(i.telephone)}</a>` : 'téléphone absent'; };
    const adresse = (i) => txt(i.email) + (aVerifier(i) ? `<div class="bo-verif"><span class="bo-pill bo-pill--non">adresse à vérifier</span> ${tel(i)}<small>${txt(aVerifier(i))}</small></div>` : '');
    const rangs = [...l.filter(aVerifier), ...l.filter((i) => !aVerifier(i))];
    return `<div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Prénom</th><th>Email</th><th>Source</th><th>Affilié</th>${avecTrade ? '<th>Trade déjà ?</th>' : ''}<th>Téléphone</th><th>Offres</th><th>Brevo</th><th>Mail de confirmation</th>${w ? '<th>Rappels</th><th>Présent</th><th>Replay</th><th>Candidature</th>' : ''}<th>Inscrit le</th></tr></thead><tbody>
      ${rangs.map((i) => `<tr><td>${txt(i.prenom)}</td><td>${adresse(i)}</td><td>${txt((i.utm && i.utm.utm_source) || 'direct')}</td><td>${affilie(i)}</td>${avecTrade ? `<td>${txt((i.champs && i.champs.trade_deja) || '')}</td>` : ''}<td>${txt(i.telephone || '')}</td><td>${i.consentement_offres ? 'oui' : 'non'}</td><td>${i.brevo_synchronise ? 'oui' : 'non'}</td><td>${i.mail_confirmation_envoye ? 'envoyé' : (i.mail_confirmation_erreur ? `<span class="bo-pill bo-pill--attend" title="${txt(i.mail_confirmation_erreur)}">non parti</span>` : 'non')}</td>${w ? `<td>${rappel(i)}</td><td>${oui(i.present_le)}</td><td>${replay(i)}</td><td>${i.a_candidate ? '<span class="bo-pill bo-pill--ok">oui</span>' : '<span class="bo-tun-non">non</span>'}</td>` : ''}<td>${txt(dateFr(i.created_at))}</td></tr>`).join('')}
    </tbody></table></div>`;
  }
  /** Un brouillon tiré de l'exemple d'un modèle, à la première adresse libre. Partagé par Tunnels et Webinaires. */
  async function brouillonDepuisModele(type) {
    const m = (await lire('tunnels:modeles', () => TUN('modeles'))).find((x) => x.type === type);
    if (!m) throw new Error(`modèle « ${type} » introuvable : recharge la page`);
    // Repartir d'un exemple déjà utilisé proposait la même adresse, refusée à l'enregistrement : on prend la première libre.
    const prises = new Set((await lire('tunnels:liste', () => TUN('lister'))).map((x) => x.slug));
    let slug = m.exemple.slug;
    for (let n = 2; prises.has(slug); n += 1) slug = `${m.exemple.slug}-${n}`;
    return { type: m.type, statut: 'brouillon', titre: m.exemple.titre, slug, contenu: JSON.parse(JSON.stringify(m.exemple.contenu)), brevo_liste: null, manquants: [] };
  }
  function lireFormulaire() {
    const t = _tun.brouillon;
    const contenu = { ...(t.contenu || {}) };
    document.querySelectorAll('[data-tun-champ]').forEach((el) => {
      const v = el.value;
      contenu[el.dataset.tunChamp] = el.dataset.genre === 'case' ? el.checked
        : el.dataset.genre === 'liste' ? v.split('\n').map((x) => x.trim()).filter(Boolean)
        : el.dataset.genre === 'nombre' ? (v === '' ? null : Number(v)) : v.trim();
    });
    const liste = document.querySelector('[data-tun-liste]');
    return { ...t, titre: document.querySelector('[data-tun-titre]').value.trim(), slug: slugDe(document.querySelector('[data-tun-slug]').value), brevo_liste: liste ? liste.value : null, contenu };
  }
  CHARGEURS['marketing/tunnels'] = vueTunnels;

  /**
   * LA PHOTO D'UN TUNNEL. Réduite dans le navigateur avant l'envoi : 1920 px de large
   * au plus, en WebP (JPEG si le navigateur ne sait pas encoder le WebP, cas de vieux
   * Safari). Une photo de téléphone de 5 Mo devient 200 à 600 Ko : la page reste légère
   * et l'envoi tient sous la limite de 4,5 Mo des fonctions Vercel.
   * ⛔ Le type du fichier produit se LIT sur le résultat (`blob.type`), il ne se suppose
   * pas : un navigateur qui ne sait pas faire du WebP rend du PNG sans rien dire.
   */
  async function reduirePhoto(fichier) {
    let image;
    try { image = await createImageBitmap(fichier); } catch { throw new Error('Format de photo non lu par ce navigateur : utilise un JPEG ou un PNG.'); }
    const echelle = Math.min(1, 1920 / image.width);
    const toile = document.createElement('canvas');
    toile.width = Math.round(image.width * echelle);
    toile.height = Math.round(image.height * echelle);
    toile.getContext('2d').drawImage(image, 0, 0, toile.width, toile.height);
    const vers = (type, q) => new Promise((ok) => toile.toBlob(ok, type, q));
    let blob = await vers('image/webp', 0.82);
    if (!blob || blob.type !== 'image/webp') blob = await vers('image/jpeg', 0.85);
    if (!blob) throw new Error('Photo illisible.');
    if (blob.size > 3 * 1024 * 1024) throw new Error('Photo trop lourde même réduite (3 Mo au plus).');
    const donnees = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ko; r.readAsDataURL(blob); });
    return { mime: blob.type, donnees, largeur: toile.width, hauteur: toile.height };
  }
  document.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-tun-photo]')) return;
    const fichier = e.target.files && e.target.files[0];
    if (!fichier || !_tun.brouillon) return;
    const etiquette = e.target.closest('label');
    try {
      if (etiquette) etiquette.classList.add('bo-btn--occupe');
      dire('Envoi de la photo…');
      const p = await reduirePhoto(fichier);
      const r = await TUN('image', { mime: p.mime, donnees: p.donnees });
      // On garde la saisie en cours : le formulaire est relu AVANT de redessiner.
      _tun.brouillon = lireFormulaire();
      _tun.brouillon.contenu.image = r.url;
      dire(`Photo ajoutée (${p.largeur} × ${p.hauteur}). Pense à décrire la photo puis à enregistrer.`);
      vueTunnels();
    } catch (err) {
      dire(err.message, 'error');
    } finally {
      if (etiquette) etiquette.classList.remove('bo-btn--occupe');
      e.target.value = '';
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.matches('[data-tun-slug]')) { const vu = document.querySelector('[data-tun-slug-vu]'); if (vu) vu.textContent = slugDe(e.target.value); }
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-tun-nouveau],[data-tun-retour],[data-tun-creer],[data-tun-ouvrir],[data-tun-enregistrer],[data-tun-statut],[data-tun-copier],[data-tun-traquer],[data-tun-photo-retirer],[data-tun-creer-liste],[data-tun-supprimer]');
    if (!b) return;
    try {
      if (b.matches('[data-tun-supprimer]')) {
        // Depuis la liste (id porté par le bouton) ou depuis l'éditeur (brouillon ouvert).
        const t = b.dataset.tunSupprimer ? { id: Number(b.dataset.tunSupprimer), titre: b.dataset.titre } : _tun.brouillon;
        if (!window.confirm(`Supprimer définitivement « ${t.titre} » ? La page et sa photo seront effacées. Cette action ne s'annule pas.`)) return;
        b.disabled = true;
        await TUN('supprimer', { id: t.id });
        _cache.delete('tunnels:liste');
        _tun = { vue: 'liste' };
        dire('Brouillon supprimé.');
        return vueTunnels();
      }
      if (b.matches('[data-tun-creer-liste]')) {
        e.preventDefault();
        const f = lireFormulaire();
        const nom = window.prompt('Nom de la nouvelle liste Brevo :', `TUNNEL · ${f.titre}`.slice(0, 120));
        if (!nom) return;
        b.disabled = true;
        const l = await TUN('creer_liste_brevo', { nom });
        _cache.delete('tunnels:listes');
        _tun.listes = [{ id: l.id, nom: l.nom, contacts: 0 }, ...(_tun.listes || [])];
        _tun.brouillon = { ...f, brevo_liste: l.id };
        dire(`Liste « ${l.nom} » créée (n° ${l.id}). Enregistre pour l associer.`);
        return vueTunnels();
      }
      if (b.matches('[data-tun-photo-retirer]')) {
        _tun.brouillon = lireFormulaire();
        _tun.brouillon.contenu.image = '';
        _tun.brouillon.contenu.image_alt = '';
        dire('Photo retirée. Enregistre pour l appliquer à la page.');
        return vueTunnels();
      }
      if (b.matches('[data-tun-nouveau]')) { _tun = { vue: 'choix' }; return vueTunnels(); }
      if (b.matches('[data-tun-retour]')) { _tun = { vue: 'liste' }; _cache.delete('tunnels:liste'); return vueTunnels(); }
      if (b.matches('[data-tun-copier]')) { await navigator.clipboard.writeText(b.dataset.tunCopier); return dire('Lien copié.'); }
      if (b.matches('[data-tun-traquer]')) {
        // Un affilié choisi l'emporte sur la source libre : son lien porte ref=CODE (commission).
        const saisie = affilieDepuisSaisie(document.querySelector('[data-tun-affilie]')?.value);
        if (saisie.erreur) return dire(saisie.erreur, 'error');
        const aff = saisie.a;
        const source = aff ? aff.code : sourceDe(document.querySelector('[data-tun-source]')?.value);
        if (!source) return dire('Choisis un affilié, ou donne un nom à la source, par exemple story.', 'error');
        const lien = aff ? lienAffilieTunnel(_tun.brouillon, aff.code) : lienTraque(_tun.brouillon, source);
        const z2 = document.querySelector('[data-tun-lien-traque]');
        z2.hidden = false;
        z2.innerHTML = `Lien pour <b>${txt(aff ? `${aff.nom}, affilié` : source)}</b> : <a href="${txt(lien)}" target="_blank" rel="noopener">${txt(lien.replace('https://', ''))}</a> <button type="button" class="bo-btn bo-btn--fantome" data-tun-copier="${txt(lien)}">Copier</button>`;
        try { await navigator.clipboard.writeText(lien); dire('Lien traqué créé et copié.'); } catch (e2) { dire('Lien traqué créé : copie-le avec le bouton.'); }
        /**
         * ⚠️ ON GARDE LE LIEN dans le tunnel, pour qu'il reste listé (Nadir, 16/11 : « le lien
         * disparaît »). On enregistre la version DÉJÀ ENREGISTRÉE du tunnel plus ce lien, jamais
         * le formulaire en cours : une saisie pas encore validée ne part pas en douce.
         */
        const t0 = _tun.brouillon;
        const deja = (t0.contenu && t0.contenu.liens_suivis) || [];
        if (t0.id && !deja.includes(source)) {
          try {
            const contenu = { ...(t0.contenu || {}), liens_suivis: [...deja, source] };
            const r = await TUN('enregistrer', { id: t0.id, type: t0.type, titre: t0.titre, slug: t0.slug, contenu, brevo_liste: t0.brevo_liste });
            _tun.brouillon = { ..._tun.brouillon, contenu: { ...(_tun.brouillon.contenu || {}), liens_suivis: (r.contenu && r.contenu.liens_suivis) || contenu.liens_suivis } };
          } catch (e3) { dire(`Lien créé, mais pas gardé dans la liste : ${e3.message}. Copie-le maintenant.`, 'error'); }
        }
        return;
      }
      if (b.matches('[data-tun-creer]')) {
        _tun = { vue: 'edition', brouillon: await brouillonDepuisModele(b.dataset.tunCreer), inscrits: null };
        return vueTunnels();
      }
      if (b.matches('[data-tun-ouvrir]')) {
        _tun = { vue: 'edition', brouillon: await TUN('lire', { id: Number(b.dataset.tunOuvrir) }), inscrits: null };
        return vueTunnels();
      }
      if (b.matches('[data-tun-enregistrer]')) {
        b.disabled = true;
        const f = lireFormulaire();
        const r = await TUN('enregistrer', { id: f.id, type: f.type, titre: f.titre, slug: f.slug, contenu: f.contenu, brevo_liste: f.brevo_liste });
        _tun.brouillon = r; _cache.delete('tunnels:liste');
        dire(r.manquants && r.manquants.length ? `Enregistré. Encore à compléter avant publication : ${r.manquants.length} champ(s).` : 'Enregistré, prêt à publier.');
        return vueTunnels();
      }
      if (b.matches('[data-tun-statut]')) {
        const statut = b.dataset.tunStatut;
        if (statut === 'publie' && !window.confirm('Publier cette page sur trader360.fr ? Elle sera accessible à toute personne qui a le lien.')) return;
        b.disabled = true;
        const f = lireFormulaire();
        await TUN('enregistrer', { id: f.id, type: f.type, titre: f.titre, slug: f.slug, contenu: f.contenu, brevo_liste: f.brevo_liste });
        await TUN('statut', { id: f.id, statut });
        _tun.brouillon = await TUN('lire', { id: f.id }); _cache.delete('tunnels:liste');
        dire(statut === 'publie' ? 'Page publiée.' : statut === 'archive' ? 'Page archivée.' : 'Page repassée en brouillon.');
        return vueTunnels();
      }
    } catch (err) {
      b.disabled = false;
      dire(err.message, 'error');
    }
  });
  /* ══ ACADEMIE · MAILS AUX MEMBRES (21/10) ═════════════════════════════════
   * Le resultat de chaque quiz, envoye a l eleve des l enregistrement (route
   * /api/coach/membres, action eleve `mail_quiz`). Gabarit : api/_lib/mail-quiz.js.
   * ⛔ Interrupteur coupe par defaut, relu par le serveur a chaque envoi. */
  const MM = (sous_action, corps) => BO('mails_membres', { sous_action, ...(corps || {}) });
  let _mm = { module: '01', cas: 'reussi' };
  async function vueMailsMembres() {
    const z = $('boMailsMembres');
    let actif = false, journal = { envois: [], sans_mail_7j: 0 };
    try { actif = (await MM('reglage')).quiz_actif === true; } catch (e) { dire(`Réglage illisible : ${e.message}`, 'error'); }
    try { journal = await MM('journal'); } catch (e) { dire(`Journal illisible : ${e.message}`, 'error'); }
    const M = ((window.FormationDonnees && window.FormationDonnees.MODULES) || []).filter((m) => window.FormationDonnees.aUnQuiz(m));
    z.innerHTML = `<div class="bo-cam-interrupteur" data-actif="${actif ? '1' : ''}"><div><b>Mail de résultat de quiz : ${actif ? 'activé' : 'coupé'}</b>
        <span>${actif ? 'Chaque quiz terminé, réussi ou non, envoie son résultat à l élève dans la minute.' : 'Aucun mail ne part. Regarde l aperçu et envoie-toi un test, puis active.'}</span></div>
        <button type="button" class="bo-btn ${actif ? 'bo-btn--fantome' : 'bo-btn--or'}" data-mm-interrupteur="${actif ? '0' : '1'}">${actif ? 'Couper' : 'Activer'}</button></div>
      <div class="bo-cam">
        <div class="bo-carte"><div class="bo-carte__tete"><h2>Le mail de résultat de quiz</h2></div>
          <p class="bo-source" style="margin-top:0">Il part à la fin de chaque quiz : le score, le badge du module si le quiz est réussi (un quiz réussi termine le module), et pour chaque question ratée le conseil et le passage de la vidéo à revoir. Un quiz raté donne aussi son mail : c'est là qu'il sert le plus.</p>
          <div class="bo-cam__champs">
            <label class="bo-tun-champ"><span>Module</span><select data-mm-module>${M.map((m) => `<option value="${m.cle}" ${m.cle === _mm.module ? 'selected' : ''}>${m.cle === '10' ? 'Certification' : `Module ${txt(m.numero)}`}${m.titre ? ` · ${txt(m.titre)}` : ''}</option>`).join('')}</select></label>
            <label class="bo-tun-champ"><span>Cas</span><select data-mm-cas><option value="reussi" ${_mm.cas === 'reussi' ? 'selected' : ''}>Quiz réussi</option><option value="rate" ${_mm.cas === 'rate' ? 'selected' : ''}>Quiz raté</option></select></label>
          </div>
          <div class="bo-tun-actions bo-cam__envoi"><button type="button" class="bo-btn bo-btn--or" data-mm-test><i class="fas fa-paper-plane"></i> M'envoyer ce mail en test</button></div>
          <p class="bo-source">Les textes sont des propositions : dis-moi ce que tu veux changer.</p>
        </div>
        <div class="bo-carte bo-cam__apercu"><div class="bo-carte__tete"><h2>Aperçu</h2><span class="bo-pill">Exemple fabriqué, prénom « Nadir »</span></div><iframe data-mm-cadre title="Aperçu du mail de résultat" sandbox=""></iframe></div>
      </div>
      <div class="bo-carte"><div class="bo-carte__tete"><h2>Envois <small>${journal.envois.length}</small></h2>
        ${journal.sans_mail_7j ? `<button type="button" class="bo-btn bo-btn--fantome" data-mm-rattraper>Envoyer les ${journal.sans_mail_7j} résultat${journal.sans_mail_7j > 1 ? 's' : ''} des 7 derniers jours sans mail</button>` : ''}</div>
        ${journal.envois.length ? `<div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Élève</th><th>Sujet</th><th>État</th><th>Envoyé le</th></tr></thead><tbody>
          ${journal.envois.map((e) => `<tr><td>${txt(e.email)}</td><td>${txt(e.sujet)}</td><td>${e.erreur ? `<span class="bo-pill bo-pill--attend" title="${txt(e.erreur)}">échec</span>` : e.fournisseur_id ? '<span class="bo-pill bo-pill--ok">envoyé</span>' : '<span class="bo-pill">en cours</span>'}</td><td>${txt(dateFr(e.envoye_le, true))}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="bo-vide">Aucun mail de résultat envoyé pour l instant.</p>'}</div>`;
    mmApercu();
  }
  async function mmApercu() {
    try {
      const r = await MM('apercu', { module: _mm.module, cas: _mm.cas });
      const c = document.querySelector('[data-mm-cadre]'); if (c) c.srcdoc = r.html;
    } catch (e) { dire(`Aperçu impossible : ${e.message}`, 'error'); }
  }
  CHARGEURS['academie/mails'] = vueMailsMembres;
  document.addEventListener('change', (e) => {
    if (e.target.matches('[data-mm-module]')) { _mm.module = e.target.value; mmApercu(); }
    if (e.target.matches('[data-mm-cas]')) { _mm.cas = e.target.value; mmApercu(); }
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-mm-interrupteur],[data-mm-test],[data-mm-rattraper]');
    if (!b) return;
    try {
      if (b.matches('[data-mm-interrupteur]')) {
        const actif = b.dataset.mmInterrupteur === '1';
        if (actif && !window.confirm('Activer le mail de résultat de quiz ? Dès maintenant, chaque élève qui termine un quiz recevra son résultat par mail.')) return;
        b.disabled = true;
        const r = await MM('activer', { actif });
        dire(r.quiz_actif ? 'Mails de résultat activés.' : 'Mails de résultat coupés.');
        return vueMailsMembres();
      }
      if (b.matches('[data-mm-test]')) {
        b.disabled = true;
        const r = await MM('test', { module: _mm.module, cas: _mm.cas });
        dire(`Test envoyé à ${r.envoye_a}.`); b.disabled = false; return;
      }
      if (b.matches('[data-mm-rattraper]')) {
        if (!window.confirm('Envoyer maintenant leur mail de résultat aux élèves qui ont passé un quiz ces 7 derniers jours sans le recevoir ?')) return;
        b.disabled = true;
        const r = await MM('rattraper');
        dire(`${r.envoyes} mail${r.envoyes > 1 ? 's' : ''} envoyé${r.envoyes > 1 ? 's' : ''}${r.echecs.length ? `, ${r.echecs.length} échec(s) : ${r.echecs.join(' ; ')}` : ''}.`, r.echecs.length ? 'error' : undefined);
        return vueMailsMembres();
      }
    } catch (err) { b.disabled = false; dire(err.message, 'error'); }
  });

  /* ══ MARKETING · EMAILS (campagnes Brevo) ═══════════════════════════════════
   * Modeles, gabarit et controles : api/_lib/campagnes.js, servis par la route coach
   * (action `campagnes`) : rien n est recopie ici. Une campagne vit dans Brevo :
   * brouillon cree au premier test, mis a jour aux suivants, puis envoye.
   * ⛔ L envoi a une liste est irreversible : test prealable obligatoire, nombre de
   * contacts relu chez Brevo, mot ENVOYER tape, et la route reverifie tout. */
  const CAM = (sous_action, corps) => BO('campagnes', { sous_action, ...(corps || {}) });
  let _cam = { vue: 'accueil' };
  let _camMinuteur = null;
  function camChamp(c, v) {
    const val = Array.isArray(v) ? v.join('\n') : (v == null ? '' : String(v));
    const id = `cam_${c.cle}`;
    const ob = c.obligatoire ? ' <b class="bo-oblig">*</b>' : '';
    const entree = c.genre === 'liste'
      ? `<textarea id="${id}" data-cam-champ="${txt(c.cle)}" data-genre="liste" rows="7">${txt(val)}</textarea>`
      : `<input id="${id}" data-cam-champ="${txt(c.cle)}" data-genre="${c.genre}" type="text" value="${txt(val)}">`;
    return `<label class="bo-tun-champ" for="${id}"><span>${txt(c.libelle)}${ob}</span>${entree}${c.aide ? `<small>${txt(c.aide)}</small>` : ''}</label>`;
  }
  function camLire() {
    const contenu = { ...(_cam.contenu || {}) };
    document.querySelectorAll('[data-cam-champ]').forEach((el) => {
      contenu[el.dataset.camChamp] = el.dataset.genre === 'liste' ? el.value.split('\n').map((x) => x.trim()).filter(Boolean) : el.value.trim();
    });
    const sel = document.querySelector('[data-cam-liste]');
    return { contenu, liste: sel ? sel.value : (_cam.liste || '') };
  }
  async function camApercu() {
    const f = camLire(); _cam.contenu = f.contenu; _cam.liste = f.liste;
    try {
      const r = await CAM('apercu', { contenu: f.contenu });
      const cadre = document.querySelector('[data-cam-cadre]'); if (cadre) cadre.srcdoc = r.html;
      const m = document.querySelector('[data-cam-manque]');
      if (m) { m.textContent = r.manquants.length ? `Avant l'envoi à une liste : ${r.manquants.join(' · ')}` : 'Prêt à envoyer, après ton test.'; m.dataset.ok = r.manquants.length ? '' : '1'; }
      _cam.manquants = r.manquants;
    } catch (e) { dire(`Aperçu impossible : ${e.message}`, 'error'); }
  }
  const nbCam = (x) => (x == null ? '·' : Number(x).toLocaleString('fr-FR'));
  const pct = (a, b) => (a == null || !b ? '' : ` <small>${Math.round((a / b) * 100)} %</small>`);
  /** La barre de l interrupteur, relue a chaque affichage (jamais mise en cache). */
  function barreEnvoi(actif) {
    return `<div class="bo-cam-interrupteur" data-actif="${actif ? '1' : ''}"><div><b>Envoi aux listes : ${actif ? 'activé' : 'coupé'}</b>
      <span>${actif ? 'Un envoi part seulement après ton test, ton choix de liste et le mot ENVOYER tapé.' : 'Seul le test à ton adresse peut partir. Rien n est jamais envoyé automatiquement.'}</span></div>
      <button type="button" class="bo-btn ${actif ? 'bo-btn--fantome' : 'bo-btn--or'}" data-cam-interrupteur="${actif ? '0' : '1'}">${actif ? 'Couper l envoi' : 'Activer l envoi'}</button></div>`;
  }
  async function vueEmails() {
    const z = $('boEmails');
    const M = await lire('campagnes:modeles', () => CAM('modeles'));
    let actif = false;
    try { actif = (await CAM('reglage')).envoi_actif === true; } catch (e) { dire(`Réglage d envoi illisible : ${e.message}`, 'error'); }
    _cam.envoiActif = actif;
    if (_cam.vue === 'edition') {
      if (!_cam.listes) { try { _cam.listes = await lire('campagnes:listes', () => CAM('listes')); } catch (e) { _cam.listes = []; dire(`Listes Brevo illisibles : ${e.message}`, 'error'); } }
      const m = M.modeles.find((x) => x.cle === _cam.modele);
      z.innerHTML = `${barreEnvoi(actif)}<div class="bo-cam">
        <div class="bo-carte"><div class="bo-carte__tete"><h2>${txt(m.nom)} ${_cam.id ? `<span class="bo-pill">Brouillon Brevo n° ${_cam.id}</span>` : ''}</h2>
          <div class="bo-tun-actions"><button type="button" class="bo-btn bo-btn--fantome" data-cam-retour>Retour</button></div></div>
          <div class="bo-cam__champs">${M.champs.map((c) => camChamp(c, _cam.contenu[c.cle])).join('')}
            <label class="bo-tun-champ"><span>Liste Brevo des destinataires</span><select data-cam-liste><option value="">Choisir une liste…</option>
              ${(_cam.listes || []).map((l) => `<option value="${l.id}" data-contacts="${l.contacts ?? ''}" ${String(l.id) === String(_cam.liste) ? 'selected' : ''}>${txt(l.nom)} (n° ${l.id}, ${nbCam(l.contacts)} contact${l.contacts > 1 ? 's' : ''})</option>`).join('')}</select>
              <small>Le test part à ton adresse seulement. La liste ne sert qu'à l'envoi final.</small></label>
          </div>
          <p class="bo-tun-manque" data-cam-manque></p>
          <div class="bo-tun-actions bo-cam__envoi">
            <label class="bo-cam__test">Test à <input data-cam-test type="email" value="${txt(_cam.emailTest || '')}" placeholder="ton adresse"></label>
            <button type="button" class="bo-btn bo-btn--or" data-cam-envoyer-test><i class="fas fa-paper-plane"></i> M'envoyer un test</button>
            <button type="button" class="bo-btn bo-btn--fantome" data-cam-envoyer-liste ${!actif ? 'disabled title="L envoi aux listes est coupé"' : _cam.id ? '' : 'disabled title="Envoie-toi d abord un test"'}>Envoyer à la liste…</button>
          </div>
        </div>
        <div class="bo-carte bo-cam__apercu"><div class="bo-carte__tete"><h2>Aperçu</h2><span class="bo-pill">{{prenom}} affiché « Nadir »</span></div>
          <iframe data-cam-cadre title="Aperçu du mail" sandbox=""></iframe>
          <p class="bo-source">Rendu de référence. Le mail de test montre le rendu réel dans ta boîte, avec le pied de désinscription que Brevo ajoute.</p></div>
      </div>`;
      camApercu();
      return;
    }
    let hist = [];
    try { hist = await lire('campagnes:historique', () => CAM('historique')); } catch (e) { dire(`Historique Brevo illisible : ${e.message}`, 'error'); }
    // ⚠️ Le menage PROSPECTS / MEMBRES (Manu, 21/10) : compte relu a chaque affichage.
    let menage = null;
    try { menage = await CAM('menage_prospects'); } catch (e) { menage = { erreur: e.message }; }
    const ligneMenage = `<div class="bo-cam-interrupteur"><div><b>Membres retirés des prospects : chaque soir, automatiquement</b>
      <span>${menage.erreur ? `Comparaison impossible : ${txt(menage.erreur)}` : menage.retires.length ? `${menage.retires.length} membre${menage.retires.length > 1 ? 's sont' : ' est'} encore dans la liste PROSPECTS : ${menage.retires.length > 1 ? 'ils sortiront' : 'il sortira'} ce soir (rien n est supprimé, ils restent dans MEMBRES T360).` : 'Aucun membre dans la liste PROSPECTS : les campagnes de vente ne touchent que des prospects.'}</span></div>
      ${menage.retires && menage.retires.length ? `<button type="button" class="bo-btn bo-btn--fantome" data-cam-menage>Retirer maintenant</button>` : ''}</div>`;
    z.innerHTML = `${barreEnvoi(actif)}${ligneMenage}<div class="bo-carte"><div class="bo-carte__tete"><h2>Modèles Trader 360</h2><span class="bo-pill">Envoi par Brevo</span></div>
      <div class="bo-modeles">${M.modeles.map((m) => `<div class="bo-modele ${m.cle === 'libre' ? 'bo-modele--libre' : ''}"><div class="bo-modele__apercu">${m.cle === 'libre' ? '<i class="fas fa-pen-nib"></i>' : '<i class="or"></i><i class="titre"></i><i></i><i style="width:85%"></i><i style="width:60%"></i><i class="btn"></i>'}</div>
        <div class="bo-modele__corps"><h3>${txt(m.nom)}</h3><p>${txt(m.resume)}</p><button type="button" class="bo-btn bo-btn--fantome" data-cam-modele="${m.cle}">${m.cle === 'libre' ? 'Composer' : 'Utiliser'}</button></div></div>`).join('')}</div>
      <p class="bo-source">Chaque modèle est un brouillon à adapter. Les repères [À VALIDER] bloquent l'envoi à une liste, pas le test.</p></div>
      <div class="bo-carte"><div class="bo-carte__tete"><h2>Campagnes <small>${hist.length}</small></h2></div>
      ${hist.length ? `<div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Campagne</th><th>État</th><th class="num">Délivrés</th><th class="num">Ouvertures</th><th class="num">Clics</th><th class="num">Désinscriptions</th><th>Envoyée le</th></tr></thead><tbody>
        ${hist.map((h) => `<tr><td><b>${txt(h.objet || h.nom)}</b><br><small style="color:var(--text-soft)">n° ${h.id}</small></td><td><span class="bo-pill bo-pill--${h.statut === 'sent' ? 'ok' : 'attend'}">${h.statut === 'sent' ? 'Envoyée' : h.statut === 'draft' ? 'Brouillon' : txt(h.statut)}</span></td><td class="num">${nbCam(h.delivres)}</td><td class="num">${nbCam(h.ouvertures)}${pct(h.ouvertures, h.delivres)}</td><td class="num">${nbCam(h.clics)}${pct(h.clics, h.delivres)}</td><td class="num">${nbCam(h.desinscriptions)}</td><td>${h.envoyee_le ? txt(dateFr(h.envoyee_le)) : '·'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="bo-vide">Aucune campagne pour l instant. Les statistiques (délivrés, ouvertures, clics, désinscriptions) viennent de Brevo.</p>'}</div>`;
  }
  CHARGEURS['marketing/emails'] = vueEmails;
  document.addEventListener('input', (e) => {
    if (!e.target.closest('[data-cam-champ]')) return;
    clearTimeout(_camMinuteur); _camMinuteur = setTimeout(camApercu, 500);
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cam-modele],[data-cam-retour],[data-cam-envoyer-test],[data-cam-envoyer-liste],[data-cam-interrupteur],[data-cam-menage]');
    if (!b) return;
    try {
      if (b.matches('[data-cam-menage]')) {
        if (!window.confirm('Retirer de la liste PROSPECTS les personnes déjà dans MEMBRES T360 ? Aucun contact n est supprimé, ils restent membres.')) return;
        b.disabled = true;
        const r = await CAM('menage_prospects', { appliquer: true });
        dire(`${r.retires.length} membre${r.retires.length > 1 ? 's retirés' : ' retiré'} de la liste PROSPECTS.`);
        return vueEmails();
      }
      if (b.matches('[data-cam-interrupteur]')) {
        const actif = b.dataset.camInterrupteur === '1';
        if (actif && !window.confirm('Activer l envoi aux listes ? Un envoi restera manuel : test, choix de la liste, puis le mot ENVOYER. Tu pourras couper à tout moment.')) return;
        b.disabled = true;
        // On garde la saisie en cours si l editeur est ouvert.
        if (_cam.vue === 'edition') { const f = camLire(); _cam.contenu = f.contenu; _cam.liste = f.liste; }
        const r = await CAM('activer', { actif });
        dire(r.envoi_actif ? 'Envoi aux listes activé.' : 'Envoi aux listes coupé : seul le test peut partir.');
        return vueEmails();
      }
      if (b.matches('[data-cam-modele]')) {
        const M = await lire('campagnes:modeles', () => CAM('modeles'));
        const m = M.modeles.find((x) => x.cle === b.dataset.camModele);
        _cam = { vue: 'edition', modele: m.cle, contenu: JSON.parse(JSON.stringify(m.exemple)), id: null, liste: '', listes: null, emailTest: '' };
        return vueEmails();
      }
      if (b.matches('[data-cam-retour]')) {
        if (_cam.id && !window.confirm('Quitter l éditeur ? Le brouillon reste dans Brevo, mais ses modifications non testées sont perdues.')) return;
        _cam = { vue: 'accueil' }; _cache.delete('campagnes:historique'); return vueEmails();
      }
      const f = camLire(); _cam.contenu = f.contenu; _cam.liste = f.liste;
      const emailTest = (document.querySelector('[data-cam-test]')?.value || '').trim();
      _cam.emailTest = emailTest;
      if (b.matches('[data-cam-envoyer-test]')) {
        b.disabled = true;
        const r = await CAM('test', { id: _cam.id, contenu: f.contenu, liste: f.liste || null, email_test: emailTest || undefined });
        _cam.id = r.id; _cache.delete('campagnes:historique');
        dire(`Test envoyé à ${r.envoye_a}. Regarde-le dans ta boîte avant tout envoi.`);
        return vueEmails();
      }
      if (b.matches('[data-cam-envoyer-liste]')) {
        const sel = document.querySelector('[data-cam-liste]');
        const opt = sel && sel.selectedOptions[0];
        if (!sel || !sel.value) return dire('Choisis d abord la liste Brevo des destinataires.', 'error');
        if (_cam.manquants && _cam.manquants.length) return dire(`À compléter avant l envoi : ${_cam.manquants.join(', ')}`, 'error');
        const contacts = opt.dataset.contacts;
        // ⛔ L email marketing s adresse aux prospects (Nadir, 21/10) : une liste de membres se signale.
        const alerteMembres = /membre/i.test(opt.textContent) ? 'ATTENTION : cette liste est celle des MEMBRES. L email marketing est fait pour les prospects ; les membres, c est Manu qui leur écrit.\n\n' : '';
        const mot = window.prompt(`${alerteMembres}Envoyer « ${f.contenu.objet} » à la liste « ${opt.textContent.trim()} », soit ${contacts} contacts ?\n\nCet envoi ne s'annule pas. Le contenu envoyé est celui affiché, y compris ce que tu as modifié depuis ton dernier test.\n\nTape ENVOYER pour confirmer.`);
        if (mot !== 'ENVOYER') return dire('Envoi annulé : rien n est parti.');
        b.disabled = true;
        const r = await CAM('envoyer', { id: _cam.id, contenu: f.contenu, liste: sel.value, confirmation: mot, contacts_attendus: contacts });
        dire(`Campagne envoyée à ${r.contacts} contacts. Les statistiques arrivent dans la liste des campagnes.`);
        _cam = { vue: 'accueil' }; _cache.delete('campagnes:historique'); _cache.delete('campagnes:listes');
        return vueEmails();
      }
    } catch (err) { b.disabled = false; dire(err.message, 'error'); }
  });
  /* ══ MARKETING · WEBINAIRES LIVE (25/10/2026) ═════════════════════════════
   * Un webinaire EST un tunnel de type « webinaire » : il se crée et se modifie dans
   * Marketing · Tunnels. Cet écran en donne le suivi : rappels, présents, replay,
   * candidatures. Tout est lu et envoyé par le site (src/serveur/webinaires.ts) :
   *   - rappels la veille et une heure avant, tous les quarts d'heure par GitHub
   *     Actions (.github/workflows/webinaires-rappels.yml → daily-brief) ;
   *   - un lien PERSONNEL par inscrit, qui compte la présence puis redirige ;
   *   - le replay, envoyé d'ici, une fois, avec un texte pour présents et absents. */
  const heureWeb = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(d || '')); if (!m) return 'date à poser';
    return `${new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(+m[1], m[2] - 1, +m[3])))}, ${m[4]} h ${m[5]}`; };
  const taux = (n, sur) => (sur ? ` <small>${Math.round((n / sur) * 100)} %</small>` : '');
  function suiviWebinaire(t) {
    const l = _tun.inscrits || [];
    const n = (f) => l.filter(f).length;
    const c = t.contenu || {};
    return `<div class="bo-web-suivi"><span><b class="num">${l.length}</b> inscrits</span><span><b class="num">${n((i) => i.rappel_heure_le)}</b> rappelés</span><span><b class="num">${n((i) => i.present_le)}</b> présents</span><span><b class="num">${n((i) => i.replay_vu_le)}</b> replays vus</span><span><b class="num">${n((i) => i.a_candidate)}</b> candidatures</span></div>
      ${t.jeton_apercu ? `<p class="bo-tun-lien"><a class="bo-btn bo-btn--or" href="${txt(lienSalleCoach(t))}" target="_blank" rel="noopener">Ouvrir la régie du live</a> <small>À ouvrir à côté d’OBS : afficher le CTA à l’écran, mettre une question à l’écran, lancer un sondage, répondre au chat. Ce lien est une clé : ne le partage pas.</small></p>` : ''}
      ${t.statut === 'publie' ? `<p class="bo-tun-lien">Lien « candidater » à coller pendant le live : <b>${txt(lienCandidatureLive(t).replace('https://', ''))}</b> <button type="button" class="bo-btn bo-btn--fantome" data-tun-copier="${txt(lienCandidatureLive(t))}">Copier</button></p>` : ''}
      <p class="bo-source">Lien du direct : ${String(c.lien_direct || '').trim() ? 'posé' : '<b>à poser au plus tard une heure avant</b> (sans lui, le rappel « dans une heure » ne part pas et vous êtes prévenus par mail)'}. Lien du replay : ${String(c.lien_replay || '').trim() ? 'posé' : 'à poser après le direct'}. « Présent » : a ouvert son lien personnel pendant le direct ; quelqu'un qui rejoint par un lien partagé n'est pas compté.</p>`;
  }
  function boutonReplay(t, l) {
    const pose = !!String((t.contenu || {}).lien_replay || '').trim();
    const reste = (l || []).filter((i) => !i.replay_envoye_le).length;
    if (l && l.length && !reste) return '<span class="bo-pill bo-pill--ok">Replay envoyé à tous</span>';
    return `<button type="button" class="bo-btn bo-btn--or" data-web-replay="${t.id}" data-reste="${reste}" ${pose && l && reste ? '' : `disabled title="${pose ? 'Aucun inscrit à qui l envoyer' : 'Pose d abord le lien du replay, puis enregistre'}"`}>Envoyer le replay${l && reste ? ` (${reste})` : ''}</button>`;
  }
  async function vueWebinaires() {
    const z = $('boWebinaires');
    const tous = await lire('tunnels:liste', () => TUN('lister'));
    const maintenant = Date.now();
    const w = tous.filter((t) => t.type === 'webinaire');
    const aVenir = w.filter((t) => !t.debut || Date.parse(t.debut) >= maintenant - 3 * 3600e3).sort((a, b) => String(a.debut).localeCompare(String(b.debut)));
    const passes = w.filter((t) => !aVenir.includes(t)).sort((a, b) => String(b.debut).localeCompare(String(a.debut)));
    const r = (t) => t.retombees || {};
    const somme = (k) => w.reduce((s, t) => s + (Number(r(t)[k]) || 0), 0);
    const ligne = (t) => { const st = LIB_STATUT[t.statut] || ['?', '']; const p = Date.parse(t.debut) < maintenant;
      const reste = (Number(t.inscrits) || 0) - (Number(r(t).replays_envoyes) || 0);
      // Le lien d'inscription à partager : en ligne seulement quand la page est publiée.
      const inscription = t.statut === 'publie'
        ? `Inscription : <a href="${txt(lienPublic(t))}" target="_blank" rel="noopener">${txt(lienPublic(t).replace('https://', ''))}</a> <button type="button" class="bo-lien" data-tun-copier="${txt(lienPublic(t))}">Copier</button>`
          + `<br>Candidater, à coller pendant le live : <b>${txt(lienCandidatureLive(t).replace('https://', ''))}</b> <button type="button" class="bo-lien" data-tun-copier="${txt(lienCandidatureLive(t))}">Copier</button>`
          + (t.jeton_apercu ? `<br><a href="${txt(lienSalleCoach(t))}" target="_blank" rel="noopener"><b>Ouvrir la régie du live</b></a> (CTA, questions, sondage, chat)` : '')
        : `<span class="bo-tun-non">Pas encore publié${t.jeton_apercu ? ` · <a href="${txt(lienApercu(t))}" target="_blank" rel="noopener">aperçu</a>` : ''}</span>`;
      return `<tr><td><b>${txt(t.titre)}</b><br><small class="bo-web-lien">${inscription}</small></td><td>${txt(heureWeb(t.date))}</td><td><span class="bo-pill bo-pill--${st[1]}">${st[0]}</span></td>
        <td>${t.lien_direct_pose ? 'posé' : (p ? '<span class="bo-tun-non">non</span>' : '<span class="bo-pill bo-pill--attend">à poser</span>')}</td>
        <td class="num">${t.inscrits}</td><td class="num">${r(t).presents ?? '…'}${taux(r(t).presents || 0, t.inscrits)}</td><td class="num">${r(t).replays_vus ?? '…'}</td><td class="num">${r(t).candidatures ?? '…'}${r(t).candidatures_live ? ` <small title="par le lien du live">dont ${r(t).candidatures_live} live</small>` : ''}</td>
        <td class="bo-tun-ligne-actions"><button type="button" class="bo-oeil" data-web-ouvrir="${t.id}" title="Ouvrir dans Tunnels">&#128065;</button>${p && t.lien_replay_pose && reste > 0 ? `<button type="button" class="bo-btn bo-btn--fantome" data-web-replay="${t.id}" data-reste="${reste}">Envoyer le replay (${reste})</button>` : ''}</td></tr>`; };
    const table = (l, vide) => (l.length ? `<div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Webinaire</th><th>Date (Paris)</th><th>Page</th><th>Lien du direct</th><th class="num">Inscrits</th><th class="num">Présents</th><th class="num">Replays vus</th><th class="num">Candidatures</th><th></th></tr></thead><tbody>${l.map(ligne).join('')}</tbody></table></div>` : `<p class="bo-vide">${vide}</p>`);
    z.innerHTML = `<div class="bo-kpis">${kpi('fa-user-plus', 'Inscrits', somme('inscrits'), `${w.length} webinaire${w.length > 1 ? 's' : ''}`)}${kpi('fa-video', 'Présents', somme('presents'), somme('inscrits') ? `${Math.round((somme('presents') / somme('inscrits')) * 100)} % des inscrits` : '')}${kpi('fa-play', 'Replays vus', somme('replays_vus'), '')}${kpi('fa-file-signature', 'Candidatures', somme('candidatures'), 'déposées après l’inscription')}</div>
      <div class="bo-carte"><div class="bo-carte__tete"><h2>À venir <small>${aVenir.length}</small></h2><button type="button" class="bo-btn bo-btn--or" data-web-creer><i class="fas fa-plus"></i> Créer un webinaire</button></div>
        ${table(aVenir, 'Aucun webinaire à venir. « Créer un webinaire » part de l’exemple, à adapter dans Tunnels.')}</div>
      <div class="bo-carte"><div class="bo-carte__tete"><h2>Passés <small>${passes.length}</small></h2></div>${table(passes, 'Aucun webinaire passé.')}
        <p class="bo-source">Les inscrits reçoivent un rappel la veille et une heure avant, avec leur lien personnel. Après le direct, pose le lien du replay dans le tunnel, puis « Envoyer le replay » : les présents reçoivent un merci, les absents le replay à regarder, et chacun la proposition de remplir le questionnaire. Une candidature compte pour un webinaire quand la même adresse remplit le questionnaire après son inscription, ou quand quelqu'un passe par le lien « candidater » de ce live (inscrit ou non).</p></div>`;
  }
  CHARGEURS['marketing/webinaires'] = vueWebinaires;
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-web-creer],[data-web-ouvrir],[data-web-replay]');
    if (!b) return;
    try {
      if (b.matches('[data-web-creer]')) {
        b.disabled = true;
        _tun = { vue: 'edition', brouillon: await brouillonDepuisModele('webinaire'), inscrits: null };
        location.hash = '#/marketing/tunnels';
        return;
      }
      if (b.matches('[data-web-ouvrir]')) {
        _tun = { vue: 'edition', brouillon: await TUN('lire', { id: Number(b.dataset.webOuvrir) }), inscrits: null };
        location.hash = '#/marketing/tunnels';
        return;
      }
      if (b.matches('[data-web-replay]')) {
        const id = Number(b.dataset.webReplay);
        const depuisEditeur = _ecranCourant === 'marketing/tunnels' && _tun.brouillon && _tun.brouillon.id === id;
        if (!window.confirm(`Envoyer le replay à ${b.dataset.reste} inscrit(s) ? Les présents reçoivent un merci, les absents le replay à regarder. Chacun ne le reçoit qu'une fois.`)) return;
        b.disabled = true;
        // Depuis l'éditeur, on enregistre d'abord : un lien tapé mais pas enregistré serait lu absent par le site.
        if (depuisEditeur) { const f = lireFormulaire(); await TUN('enregistrer', { id: f.id, type: f.type, titre: f.titre, slug: f.slug, contenu: f.contenu, brevo_liste: f.brevo_liste }); }
        const r = await TUN('envoyer_replay', { id });
        _cache.delete('tunnels:liste');
        dire(r.erreurs && r.erreurs.length ? `Replay envoyé à ${r.envoyes}, ${r.erreurs.length} échec(s) : ${r.erreurs[0]}` : `Replay envoyé à ${r.envoyes} inscrit(s) : ${r.presents} présent(s), ${r.absents} absent(s).`, r.erreurs && r.erreurs.length ? 'error' : undefined);
        if (depuisEditeur) { _tun.brouillon = await TUN('lire', { id }); _tun.inscrits = null; return vueTunnels(); }
        return vueWebinaires();
      }
    } catch (err) { b.disabled = false; dire(err.message, 'error'); }
  });
  /* ══ CRM : la recopie de Brevo, en lecture seule (Nadir, 27/10) ═════════════
   * ⛔ Rien ne s'écrit d'ici : Brevo reste la source, la fiche y renvoie.
   * Tous les contacts sont chargés une fois (quelques centaines), puis filtrés ici. */
  const _crm = { liste: 'toutes', q: '', statut: '', page: 0, fiche: null, ficheDonnees: null };
  const CRM_PAGE = 50;
  const telFr = (t) => { const d = String(t || '').replace(/\D/g, ''); if (!d) return ''; if (d.startsWith('33') && d.length === 11) return `+33 ${d[2]} ${d.slice(3).replace(/(\d{2})(?=\d)/g, '$1 ')}`; return `+${d}`; };
  const sansAccent = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function crmFiltrer(contacts) {
    const q = sansAccent(_crm.q).trim();
    return contacts.filter((c) => {
      if (_crm.liste !== 'toutes' && !c.listes.includes(Number(_crm.liste))) return false;
      if (_crm.statut === 'membre' && c.compte !== 'membre') return false;
      if (_crm.statut === 'hors' && c.compte) return false;
      if (_crm.statut === 'desinscrit' && !c.bloque) return false;
      if (q && !sansAccent(`${c.prenom} ${c.nom} ${c.email} ${c.telephone}`).includes(q)) return false;
      return true;
    });
  }
  function crmFiche(nomsListes) {
    const f = _crm.ficheDonnees;
    if (!_crm.fiche) return '';
    if (!f) return `<div class="bo-carte crm-fiche"><p class="bo-vide">Lecture de la fiche dans Brevo…</p></div>`;
    const a = f.activite || {};
    const nomComplet = `${f.prenom} ${f.nom}`.trim() || f.email;
    const attrs = Object.entries(f.attributs || {}).filter(([k]) => !['PRENOM', 'NOM', 'SMS'].includes(k));
    return `<div class="bo-carte crm-fiche">
      <div class="bo-carte__tete"><h2>${txt(nomComplet)}</h2>
        <div class="crm-fiche__actions">
          ${f.compte ? `<a class="bo-btn bo-btn--fantome" href="#/academie/membres?fiche=${encodeURIComponent(f.email)}"><i class="fas fa-id-card"></i> Fiche membre</a>` : ''}
          <a class="bo-btn bo-btn--fantome" href="https://app.brevo.com/contact/index/${encodeURIComponent(f.id)}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i> Ouvrir dans Brevo</a>
          <button type="button" class="bo-btn bo-btn--fantome" data-crm-fermer aria-label="Fermer la fiche"><i class="fas fa-xmark"></i></button>
        </div></div>
      <div class="crm-fiche__grille">
        <dl class="crm-dl">
          <dt>Adresse</dt><dd>${txt(f.email)}${f.bloque ? ' <span class="bo-pill bo-pill--non">Désinscrit</span>' : ''}</dd>
          ${f.telephone ? `<dt>Téléphone</dt><dd class="chiffre">${txt(telFr(f.telephone))}</dd>` : ''}
          <dt>Compte</dt><dd>${f.compte === 'coach' ? 'Coach' : f.compte === 'membre' ? '<span class="bo-pill bo-pill--ok">Membre</span>' : 'Pas de compte dans le journal'}</dd>
          <dt>Listes</dt><dd>${f.listes.length ? f.listes.map((id) => `<span class="bo-pill">${txt(nomsListes.get(id) || `Liste ${id}`)}</span>`).join(' ') : 'Aucune'}</dd>
          ${f.desinscrit_listes.length ? `<dt>Désinscrit de</dt><dd>${f.desinscrit_listes.map((id) => `<span class="bo-pill bo-pill--non">${txt(nomsListes.get(id) || `Liste ${id}`)}</span>`).join(' ')}</dd>` : ''}
          <dt>Ajouté le</dt><dd>${txt(dateFr(f.cree_le, true))}</dd>
          <dt>Modifié le</dt><dd>${txt(dateFr(f.modifie_le, true))}</dd>
          ${attrs.map(([k, v]) => `<dt>${txt(k)}</dt><dd>${txt(Array.isArray(v) ? v.join(', ') : v)}</dd>`).join('')}
        </dl>
        <div>
          <div class="crm-activite">
            <div><b class="chiffre">${nb(a.envoyes)}</b><span>Envoyés</span></div>
            <div><b class="chiffre">${nb(a.delivres)}</b><span>Délivrés</span></div>
            <div><b class="chiffre">${nb(a.ouverts)}</b><span>Campagnes ouvertes</span></div>
            <div><b class="chiffre">${nb(a.cliques)}</b><span>Campagnes cliquées</span></div>
          </div>
          <p class="bo-source">Activité des 90 derniers jours, telle que Brevo la conserve.${a.derniere_ouverture ? ` Dernière ouverture : ${txt(dateFr(a.derniere_ouverture, true))}.` : ''}${a.rebonds ? ` ${a.rebonds} rebond(s).` : ''}${a.desinscriptions ? ` ${a.desinscriptions} désinscription(s).` : ''}</p>
        </div>
      </div></div>`;
  }
  async function crmContacts() {
    const z = $('boCrmCorps');
    const [listes, d] = await Promise.all([lire('crm:listes', () => BO('crm', { sous_action: 'listes' })), lire('crm:contacts', () => BO('crm', { sous_action: 'contacts' }))]);
    const nomsListes = new Map(listes.map((l) => [l.id, l.nom]));
    const tous = d.contacts || [];
    const filtres = crmFiltrer(tous);
    const pages = Math.max(1, Math.ceil(filtres.length / CRM_PAGE));
    if (_crm.page >= pages) _crm.page = pages - 1;
    const page = filtres.slice(_crm.page * CRM_PAGE, (_crm.page + 1) * CRM_PAGE);
    const membres = tous.filter((c) => c.compte === 'membre').length;
    const desinscrits = tous.filter((c) => c.bloque).length;
    const puce = (id, nom, n) => `<button type="button" class="crm-liste" data-crm-liste="${id}" aria-pressed="${String(_crm.liste) === String(id)}"><span>${txt(nom)}</span><b class="chiffre">${n == null ? '' : nb(n)}</b></button>`;
    z.innerHTML = `
      <div class="bo-kpis">
        ${kpi('fa-address-book', 'Contacts Brevo', nb(d.total), `${nb(listes.length)} listes`)}
        ${kpi('fa-user-check', 'Membres', nb(membres), 'avec un compte dans le journal')}
        ${kpi('fa-user-plus', 'Hors membres', nb(tous.length - membres - tous.filter((c) => c.compte === 'coach').length), 'prospects, inscrits, candidats')}
        ${kpi('fa-user-slash', 'Désinscrits', nb(desinscrits), 'ne reçoivent plus de campagne')}
      </div>
      ${d.tronque ? `<p class="bo-erreur">Brevo compte ${nb(d.total)} contacts : seuls les ${nb(tous.length)} premiers sont affichés.</p>` : ''}
      ${crmFiche(nomsListes)}
      <div class="bo-carte">
        <div class="crm-listes" role="group" aria-label="Listes Brevo">${puce('toutes', 'Tous les contacts', tous.length)}${listes.map((l) => puce(l.id, l.nom, l.contacts)).join('')}</div>
        <div class="crm-filtres">
          <input type="search" class="am-recherche" placeholder="Rechercher un nom, une adresse, un téléphone…" data-crm-q value="${txt(_crm.q)}" aria-label="Rechercher un contact">
          <select class="bo-select" data-crm-statut aria-label="Filtrer par statut">
            <option value="" ${_crm.statut === '' ? 'selected' : ''}>Tous les statuts</option>
            <option value="membre" ${_crm.statut === 'membre' ? 'selected' : ''}>Membres</option>
            <option value="hors" ${_crm.statut === 'hors' ? 'selected' : ''}>Hors membres</option>
            <option value="desinscrit" ${_crm.statut === 'desinscrit' ? 'selected' : ''}>Désinscrits</option>
          </select>
          <span class="crm-compte chiffre">${nb(filtres.length)} contact${filtres.length > 1 ? 's' : ''}</span>
        </div>
        ${page.length ? `<div class="bo-enveloppe"><table class="bo-table crm-table"><thead><tr><th>Contact</th><th>Téléphone</th><th>Listes</th><th>Ajouté le</th><th>Compte</th><th></th></tr></thead><tbody>
          ${page.map((c) => `<tr data-crm-fiche="${c.id}" class="${_crm.fiche === c.id ? 'crm-actif' : ''}" tabindex="0">
            <td><b>${txt(`${c.prenom} ${c.nom}`.trim() || '(sans nom)')}</b><small>${txt(c.email)}</small></td>
            <td class="chiffre">${txt(telFr(c.telephone))}</td>
            <td>${c.listes.slice(0, 2).map((id) => `<span class="bo-pill">${txt(nomsListes.get(id) || `Liste ${id}`)}</span>`).join(' ')}${c.listes.length > 2 ? ` <span class="bo-pill" title="${txt(c.listes.slice(2).map((id) => nomsListes.get(id) || id).join(', '))}">+${c.listes.length - 2}</span>` : ''}</td>
            <td>${txt(dateFr(c.cree_le))}</td>
            <td>${c.bloque ? '<span class="bo-pill bo-pill--non">Désinscrit</span>' : c.compte === 'membre' ? '<span class="bo-pill bo-pill--ok">Membre</span>' : c.compte === 'coach' ? '<span class="bo-pill">Coach</span>' : ''}</td>
            <td>${c.compte ? `<a class="bo-oeil" href="#/academie/membres?fiche=${encodeURIComponent(c.email)}" title="Fiche membre" data-crm-stop>&#128065;</a>` : ''}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="bo-vide">Aucun contact ne correspond.</p>'}
        ${pages > 1 ? `<div class="crm-pages"><button type="button" class="bo-btn bo-btn--fantome" data-crm-page="-1" ${_crm.page === 0 ? 'disabled' : ''}>Précédent</button><span class="chiffre">${_crm.page + 1} / ${pages}</span><button type="button" class="bo-btn bo-btn--fantome" data-crm-page="1" ${_crm.page >= pages - 1 ? 'disabled' : ''}>Suivant</button></div>` : ''}
        <p class="bo-source">Lu dans Brevo, en lecture seule. Pour ajouter, retirer ou désinscrire un contact, c'est dans Brevo (bouton « Ouvrir dans Brevo » de la fiche). Recharger la page relit Brevo.</p>
      </div>`;
  }
  /* ══ CRM · LEADS (27/10) : la fiche « façon HubSpot » ═══════════════════════
   * Un lead = une candidature. Étape, historique des contacts (qui, quand, quoi,
   * conclusion), rendez-vous de la prise de RDV maison, activité e-mail Brevo, commandes. Écrit dans la base
   * du site par /api/crm ; l'auteur est le coach connecté. */
  const _crmOnglet = { v: 'leads' };
  const _lead = { statut: '', q: '', liste: '', internes: false, ouvert: null, fiche: null, page: 0 };
  const LEADS = (sous, corps) => BO('leads', { sous_action: sous, ...(corps || {}) });
  CHARGEURS.crm = async () => {
    const z = $('boCrm');
    if (!$('boCrmCorps')) z.innerHTML = `<nav class="am-onglets" data-crm-onglets></nav><div id="boCrmCorps"></div>`;
    document.querySelector('[data-crm-onglets]').innerHTML = [['leads', 'Leads'], ['contacts', 'Contacts Brevo']].map(([k, t]) => `<button type="button" data-crm-onglet="${k}" aria-selected="${_crmOnglet.v === k}">${t}</button>`).join('');
    return _crmOnglet.v === 'leads' ? crmLeads() : crmContacts();
  };
  const nomStatut = (d, k) => ((d.statuts || []).find((x) => x.cle === k) || {}).nom || k;
  const nomType = (d, k) => ((d.types || []).find((x) => x.cle === k) || {}).nom || (k === 'statut' ? 'Étape' : k);
  const auteurCourt = (a) => String(a || '').split('@')[0];
  const nomLead = (l) => `${l.prenom || ''} ${l.nom || ''}`.trim();
  const LEADS_PAGE = 50;
  async function crmLeads() {
    const z = $('boCrmCorps');
    const d = await lire('leads', () => LEADS('leads'));
    const tous = (d.leads || []).filter((l) => _lead.internes || !l.interne);
    const q = sansAccent(_lead.q).trim();
    const vus = tous.filter((l) => (!_lead.statut ? l.statut !== 'archivee' : _lead.statut === 'client' ? l.client : l.statut === _lead.statut)
        && (!_lead.liste || (l.listes || []).includes(_lead.liste))
        && (!q || sansAccent(`${nomLead(l)} ${l.email} ${l.telephone} ${l.source}`).includes(q)))
      .sort((a, b) => String(b.dernier_contact || b.entre_le || '').localeCompare(String(a.dernier_contact || a.entre_le || '')));
    const pages = Math.max(1, Math.ceil(vus.length / LEADS_PAGE));
    if (_lead.page >= pages) _lead.page = pages - 1;
    const page = vus.slice(_lead.page * LEADS_PAGE, (_lead.page + 1) * LEADS_PAGE);
    const compte = (k) => tous.filter((l) => l.statut === k).length;
    const internes = (d.leads || []).filter((l) => l.interne).length;
    z.innerHTML = `
      ${_lead.ouvert ? ficheLead(d) : ''}
      <div class="bo-carte">
        <div class="crm-listes" role="group" aria-label="Étapes">
          <button type="button" class="crm-liste" data-lead-statut="" aria-pressed="${!_lead.statut}"><span>En cours</span><b class="chiffre">${nb(tous.filter((l) => l.statut !== 'archivee').length)}</b></button>
          ${(d.statuts || []).map((s) => `<button type="button" class="crm-liste" data-lead-statut="${s.cle}" aria-pressed="${_lead.statut === s.cle}"><span>${txt(s.nom)}</span><b class="chiffre">${nb(compte(s.cle))}</b></button>`).join('')}
          <button type="button" class="crm-liste" data-lead-statut="client" aria-pressed="${_lead.statut === 'client'}"><span>Clients</span><b class="chiffre">${nb(tous.filter((l) => l.client).length)}</b></button>
        </div>
        <div class="crm-filtres">
          <input type="search" class="am-recherche" placeholder="Rechercher un nom, une adresse, une source…" data-lead-q value="${txt(_lead.q)}" aria-label="Rechercher un lead">
          <select class="bo-select" data-lead-liste aria-label="Liste Brevo"><option value="">Toutes les listes</option>${(d.listes || []).map((n) => `<option value="${txt(n)}" ${_lead.liste === n ? 'selected' : ''}>${txt(n)}</option>`).join('')}</select>
          <label class="lead-interne"><input type="checkbox" data-lead-internes ${_lead.internes ? 'checked' : ''}> Équipe et tests (${nb(internes)})</label>
          <span class="crm-compte chiffre">${nb(vus.length)} lead${vus.length > 1 ? 's' : ''}</span>
        </div>
        ${page.length ? `<div class="bo-enveloppe"><table class="bo-table crm-table"><thead><tr><th>Lead</th><th>Entré le</th><th>Source</th><th>Étape</th><th>Dernier contact</th><th class="num">Contacts</th></tr></thead><tbody>
          ${page.map((l) => `<tr data-lead="${txt(l.email)}" class="${_lead.ouvert === l.email ? 'crm-actif' : ''}" tabindex="0">
            <td><b>${txt(nomLead(l) || l.email)}</b>${l.client ? ' <span class="bo-pill bo-pill--ok">Client</span>' : ''}${l.candidatures ? ` <span class="bo-pill" title="Questionnaire rempli">${l.candidatures > 1 ? `${l.candidatures} candidatures` : 'Candidature'}</span>` : ''}${l.bloque ? ' <span class="bo-pill bo-pill--non">Désinscrit</span>' : ''}<small>${txt(l.email)}</small></td>
            <td>${l.entre_le ? txt(dateFr(l.entre_le)) : ''}</td>
            <td>${txt(l.source || '')}</td>
            <td><span class="bo-pill lead-etape lead-etape--${txt(l.statut)}">${txt(nomStatut(d, l.statut))}</span></td>
            <td>${l.dernier_contact ? txt(dateFr(l.dernier_contact, true)) : '<span class="lead-rien">Jamais</span>'}</td>
            <td class="num chiffre">${nb(l.interactions)}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="bo-vide">Aucun lead ne correspond.</p>'}
        ${pages > 1 ? `<div class="crm-pages"><button type="button" class="bo-btn bo-btn--fantome" data-lead-page="-1" ${_lead.page === 0 ? 'disabled' : ''}>Précédent</button><span class="chiffre">${_lead.page + 1} / ${pages}</span><button type="button" class="bo-btn bo-btn--fantome" data-lead-page="1" ${_lead.page >= pages - 1 ? 'disabled' : ''}>Suivant</button></div>` : ''}
        <p class="bo-source">Un lead est une personne : questionnaire du site, inscription au brief ou à la présentation, ou contact d'une liste Brevo. Les membres du club n'y sont pas, sauf s'ils ont un suivi en cours. « En cours » masque les archivés ; l'équipe et les adresses de test sont masquées par défaut.${d.brevo_tronque ? ' ⚠️ Brevo compte plus de contacts que ceux lus.' : ''}</p>
      </div>`;
  }
  function ficheLead(d) {
    const f = _lead.fiche;
    if (!f) return `<div class="bo-carte crm-fiche"><p class="bo-vide">Lecture de la fiche…</p></div>`;
    const b = f.brevo, a = (b && b.activite) || null;
    const cand = (f.candidatures || [])[0] || null;
    const ligne = (d.leads || []).find((x) => x.email === f.email) || {};
    const nom = (cand && `${cand.prenom || ''} ${cand.nom || ''}`.trim()) || (b && `${b.prenom || ''} ${b.nom || ''}`.trim()) || nomLead(ligne) || f.email;
    const tel = (cand && cand.telephone) || (b && b.telephone) || ligne.telephone || '';
    const rdv = f.rdv || {};
    // 26/12 : les rendez-vous viennent de la prise de RDV maison (trader360.fr/rdv). Calendly ne sert plus qu'à l'ancien historique.
    const ancienNonLu = rdv.calendly_erreur ? '<p class="lead-rien">Ancien historique Calendly non lu.</p>' : '';
    const rdvHtml = !rdv.relie ? `<p class="lead-rien">Les rendez-vous ne sont pas encore reliés. Note-les dans l'historique en attendant.</p>`
      : rdv.erreur ? `<p class="bo-erreur">Lecture des rendez-vous impossible (${txt(rdv.erreur)}).</p>`
      : rdv.liste.length ? `<ul class="lead-rdv">${rdv.liste.map((r) => `<li><b>${txt(dateFr(r.debut, true))}</b> · ${txt(r.nom)} ${r.statut === 'annule' ? `<span class="bo-pill bo-pill--non">Annulé</span>${r.annule_motif ? ` <small>${txt(r.annule_motif)}</small>` : ''}` : new Date(r.debut) > new Date() ? '<span class="bo-pill bo-pill--ok">À venir</span>' : r.absent ? '<span class="bo-pill bo-pill--non">Absent</span>' : '<span class="bo-pill">Passé</span>'}</li>`).join('')}</ul>${ancienNonLu}`
      : `<p class="lead-rien">Aucun rendez-vous pris avec cette adresse.</p>${ancienNonLu}`;
    return `<div class="bo-carte crm-fiche">
      <div class="bo-carte__tete"><h2>${txt(nom)} ${cand && cand.affilies ? `<small>· venu du lien de ${txt(cand.affilies.nom)}</small>` : ''}</h2>
        <div class="crm-fiche__actions">
          <label class="lead-etape-choix"><span>Étape</span><select class="bo-select" data-lead-changer="${txt(f.email)}">${f.statuts.map((s) => `<option value="${s.cle}" ${s.cle === f.statut ? 'selected' : ''}>${txt(s.nom)}</option>`).join('')}</select></label>
          ${b && b.compte === 'membre' ? `<a class="bo-btn bo-btn--fantome" href="#/academie/membres?fiche=${encodeURIComponent(f.email)}"><i class="fas fa-id-card"></i> Fiche membre</a>` : ''}
          ${b && b.id ? `<a class="bo-btn bo-btn--fantome" href="https://app.brevo.com/contact/index/${encodeURIComponent(b.id)}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i> Brevo</a>` : ''}
          <button type="button" class="bo-btn bo-btn--fantome" data-lead-fermer aria-label="Fermer la fiche"><i class="fas fa-xmark"></i></button>
        </div></div>
      <div class="crm-fiche__grille">
        <div>
          <dl class="crm-dl">
            <dt>Adresse</dt><dd>${txt(f.email)}${b && b.bloque ? ' <span class="bo-pill bo-pill--non">Désinscrit</span>' : ''}</dd>
            ${tel ? `<dt>Téléphone</dt><dd class="chiffre">${txt(telFr(tel) || tel)}</dd>` : ''}
            <dt>Entré le</dt><dd>${ligne.entre_le ? txt(dateFr(ligne.entre_le, true)) : ''}</dd>
            <dt>Source</dt><dd>${txt(ligne.source || '')}</dd>
            ${ligne.listes && ligne.listes.length ? `<dt>Listes Brevo</dt><dd>${ligne.listes.map((n) => `<span class="bo-pill">${txt(n)}</span>`).join(' ')}</dd>` : ''}
            ${f.candidatures.length ? `<dt>Candidatures</dt><dd>${f.candidatures.map((c) => txt(dateFr(c.created_at))).join(' · ')}</dd>` : ''}
            ${f.commandes.length ? `<dt>Commandes</dt><dd>${f.commandes.map((k) => `<span class="bo-pill ${['payee', 'en_cours'].includes(k.statut) ? 'bo-pill--ok' : ''}">${txt(k.reference)} · ${eur(k.total)}</span>`).join(' ')}</dd>` : ''}
          </dl>
          <h3 class="lead-titre">Rendez-vous</h3>${rdvHtml}
          <h3 class="lead-titre">E-mails <small>90 derniers jours, Brevo</small></h3>
          ${a ? `<div class="crm-activite"><div><b class="chiffre">${nb(a.envoyes)}</b><span>Reçus</span></div><div><b class="chiffre">${nb(a.ouverts)}</b><span>Campagnes ouvertes</span></div><div><b class="chiffre">${nb(a.cliques)}</b><span>Campagnes cliquées</span></div><div><b class="chiffre">${a.derniere_ouverture ? txt(dateFr(a.derniere_ouverture)) : '·'}</b><span>Dernière ouverture</span></div></div>` : `<p class="lead-rien">${txt(f.brevo_motif || 'Pas d activité e-mail connue.')}</p>`}
          ${f.reponses.length ? `<details class="lead-questionnaire"><summary>Ses réponses au questionnaire</summary><dl class="crm-dl">${f.reponses.map((r) => `<dt>${txt(r.question)}</dt><dd>${r.reponse ? txt(r.reponse) : '<span class="lead-rien">Pas répondu</span>'}</dd>`).join('')}</dl></details>` : '<p class="lead-rien" style="margin-top:16px">Pas de questionnaire rempli.</p>'}
        </div>
        <div>
          <form class="lead-noter" data-lead-noter="${txt(f.email)}">
            <div class="lead-noter__types" role="radiogroup" aria-label="Type">${f.types.map((t, i) => `<label><input type="radio" name="type" value="${t.cle}" ${i === 1 ? 'checked' : ''}><span>${txt(t.nom)}</span></label>`).join('')}</div>
            <textarea name="contenu" rows="4" maxlength="4000" required placeholder="Ce qui s'est dit, la conclusion, la suite prévue…"></textarea>
            <div class="lead-noter__pied"><span>Signé ${txt(auteurCourt(_moi))}, daté automatiquement</span><button type="submit" class="bo-btn bo-btn--or">Ajouter à l'historique</button></div>
          </form>
          <h3 class="lead-titre">Historique</h3>
          ${f.interactions.length ? `<ol class="lead-histo">${f.interactions.map((i) => `<li class="lead-histo__${txt(i.type)}">
              <div class="lead-histo__tete"><b>${i.type === 'statut' ? `${txt(nomStatut(f, i.statut_avant))} → ${txt(nomStatut(f, i.statut_apres))}` : txt(nomType(f, i.type))}</b><span>${txt(dateFr(i.created_at, true))} · ${txt(auteurCourt(i.auteur))}</span></div>
              ${i.contenu ? `<p>${txt(i.contenu)}</p>` : ''}</li>`).join('')}</ol>` : '<p class="lead-rien">Aucun contact noté pour l instant.</p>'}
        </div>
      </div></div>`;
  }
  let _moi = '';
  (async () => { try { const { data } = await cli().auth.getSession(); _moi = data?.session?.user?.email || ''; } catch { /* rien */ } })();
  async function leadOuvrir(email) {
    _lead.ouvert = email; _lead.fiche = null;
    await crmLeads();
    try { _lead.fiche = await LEADS('lead', { email }); }
    catch (e) { _lead.ouvert = null; dire(e.message, 'error'); }
    if (_ecranCourant === 'crm' && _crmOnglet.v === 'leads') { await crmLeads(); const f = document.querySelector('.crm-fiche'); if (f && f.scrollIntoView) f.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }
  document.addEventListener('click', (e) => {
    if (_ecranCourant !== 'crm') return;
    const t = e.target;
    const o = t.closest('[data-crm-onglet]'); if (o) { _crmOnglet.v = o.dataset.crmOnglet; CHARGEURS.crm(); return; }
    if (_crmOnglet.v !== 'leads') return;
    const s = t.closest('[data-lead-statut]'); if (s) { _lead.statut = s.dataset.leadStatut; _lead.page = 0; CHARGEURS.crm(); return; }
    const pg = t.closest('[data-lead-page]'); if (pg) { _lead.page += Number(pg.dataset.leadPage); CHARGEURS.crm(); return; }
    if (t.closest('[data-lead-fermer]')) { _lead.ouvert = null; _lead.fiche = null; CHARGEURS.crm(); return; }
    const r = t.closest('[data-lead]'); if (r) leadOuvrir(r.dataset.lead);
  });
  document.addEventListener('keydown', (e) => {
    if (_ecranCourant !== 'crm' || _crmOnglet.v !== 'leads' || (e.key !== 'Enter' && e.key !== ' ')) return;
    const r = e.target.closest && e.target.closest('tr[data-lead]'); if (!r) return;
    e.preventDefault(); leadOuvrir(r.dataset.lead);
  });
  document.addEventListener('change', async (e) => {
    if (_ecranCourant === 'crm' && e.target.matches && e.target.matches('[data-lead-liste]')) { _lead.liste = e.target.value; _lead.page = 0; return crmLeads(); }
    if (_ecranCourant === 'crm' && e.target.matches && e.target.matches('[data-lead-internes]')) { _lead.internes = e.target.checked; _lead.page = 0; return crmLeads(); }
    const sel = e.target.closest && e.target.closest('[data-lead-changer]'); if (!sel) return;
    const email = sel.dataset.leadChanger, statut = sel.value;
    const mot = window.prompt(`Passer ce lead en « ${sel.options[sel.selectedIndex].text} ». Un mot pour l'historique ? (facultatif)`, '');
    if (mot === null) { sel.value = _lead.fiche.statut; return; }
    sel.disabled = true;
    try { await LEADS('statut', { email, statut, contenu: mot }); _cache.delete('leads'); dire('Étape changée.'); await leadOuvrir(email); }
    catch (err) { sel.disabled = false; sel.value = _lead.fiche.statut; dire(err.message, 'error'); }
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest && e.target.closest('[data-lead-noter]'); if (!f) return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f).entries());
    const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
    try { await LEADS('noter', { email: f.dataset.leadNoter, type: v.type, contenu: v.contenu }); _cache.delete('leads'); dire('Ajouté à l historique.'); await leadOuvrir(f.dataset.leadNoter); }
    catch (err) { btn.disabled = false; dire(err.message, 'error'); }
  });
  document.addEventListener('input', (e) => {
    if (_ecranCourant !== 'crm' || !e.target.matches('[data-lead-q]')) return;
    const t = e.target; _lead.q = t.value; _lead.page = 0; clearTimeout(t._m);
    t._m = setTimeout(() => { const pos = t.selectionStart; crmLeads().then(() => { const n = document.querySelector('[data-lead-q]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); }, 200);
  });
  async function crmOuvrir(id) {
    _crm.fiche = id; _crm.ficheDonnees = null;
    await CHARGEURS.crm();
    try { _crm.ficheDonnees = await lire(`crm:contact:${id}`, () => BO('crm', { sous_action: 'contact', id: String(id) })); }
    catch (e) { _crm.fiche = null; dire(e.message, 'error'); }
    if (_ecranCourant === 'crm') { await CHARGEURS.crm(); const f = document.querySelector('.crm-fiche'); if (f && f.scrollIntoView) f.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }
  document.addEventListener('click', (e) => {
    if (_ecranCourant !== 'crm') return;
    const t = e.target;
    if (t.closest('[data-crm-stop]')) return;
    const l = t.closest('[data-crm-liste]'); if (l) { _crm.liste = l.dataset.crmListe; _crm.page = 0; CHARGEURS.crm(); return; }
    const pg = t.closest('[data-crm-page]'); if (pg) { _crm.page += Number(pg.dataset.crmPage); CHARGEURS.crm(); return; }
    if (t.closest('[data-crm-fermer]')) { _crm.fiche = null; _crm.ficheDonnees = null; CHARGEURS.crm(); return; }
    const r = t.closest('[data-crm-fiche]'); if (r) crmOuvrir(Number(r.dataset.crmFiche));
  });
  document.addEventListener('keydown', (e) => {
    if (_ecranCourant !== 'crm' || (e.key !== 'Enter' && e.key !== ' ')) return;
    const r = e.target.closest && e.target.closest('tr[data-crm-fiche]'); if (!r) return;
    e.preventDefault(); crmOuvrir(Number(r.dataset.crmFiche));
  });
  document.addEventListener('input', (e) => {
    if (_ecranCourant !== 'crm') return;
    const t = e.target;
    if (t.matches('[data-crm-q]')) { _crm.q = t.value; _crm.page = 0; clearTimeout(t._m); t._m = setTimeout(() => { const pos = t.selectionStart; CHARGEURS.crm().then(() => { const n = document.querySelector('[data-crm-q]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); }, 200); }
  });
  document.addEventListener('change', (e) => {
    if (_ecranCourant !== 'crm') return;
    if (e.target.matches('[data-crm-statut]')) { _crm.statut = e.target.value; _crm.page = 0; CHARGEURS.crm(); }
  });
  /* ══ VENTES · AFFILIATION (27/10) ════════════════════════════════════════════
   * Le registre vit dans la base du site ; le journal fait le pont (action `affiliation`).
   * Un membre voit son propre lien dans son espace formation (encart « Parle de nous »). */
  const _aff = { filtre: 'tous', q: '', creation: false };
  const AFF = (sous, corps) => BO('affiliation', { sous_action: sous, ...(corps || {}) });
  /* ── LES AMBASSADEURS (Emmanuel, 31/12/2026) ── Filleuls, paiements, commissions dues, factures reçues.
   * ⛔ « Marquer comme versé » écrit une date et rien d'autre : le virement se fait à la banque, à la main.
   * Le calcul est celui du site (src/serveur/ambassadeur.ts), le même que voit l'ambassadeur. */
  const _amb = { ouverts: new Set(), reglages: false };
  const jourFr = (j) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const aujourdhui = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const ambEtat = (e) => `<span class="bo-pill ${['actif', 'à payer'].includes(e) ? 'bo-pill--ok' : ''}">${txt(e[0].toUpperCase() + e.slice(1))}</span>`;
  function blocAmbassadeurs(s) {
    if (s.erreur) return `<div class="bo-carte"><h2>Ambassadeurs</h2><p class="bo-vide">Le suivi des commissions ne répond pas. ${txt(s.erreur)}</p></div>`;
    const l = s.ambassadeurs; const factures = l.filter((a) => a.facture); const an = Number(s.annee); const r = s.reglages;
    const somme = (k) => l.reduce((t, a) => t + Number(a[k] || 0), 0);
    const pct = (t) => String(Math.round(t * 1000) / 10);
    const fiche = (a) => `<tr class="amb-fiche"><td colspan="7">
      ${a.filleuls.map((f) => `<details class="amb-fil"><summary><b>${txt(f.nom)}</b><span>${txt(f.email)}</span><span>${txt(f.formule)}, inscrit le ${jourFr(f.inscrit_le)}</span><span class="chiffre">${eur(f.paye)} payés</span><span class="chiffre">${eur(f.commission)} de commission</span>${ambEtat(f.etat)}</summary>
        <div class="bo-enveloppe"><table class="bo-table bo-table--compact"><thead><tr><th>Paiement</th><th class="num">Montant TTC</th><th class="num">Commission</th><th>Payable le</th><th>État</th></tr></thead><tbody>${f.paiements.map((p) => `<tr><td>${jourFr(p.le)}</td><td class="num chiffre">${eur(p.paye)}</td><td class="num chiffre">${eur(p.commission)}</td><td>${p.payable_le ? jourFr(p.payable_le) : p.etat === 'en attente' ? 'après le dernier paiement' : ''}</td><td>${ambEtat(p.etat)}</td></tr>`).join('')}</tbody></table></div></details>`).join('')}
      ${a.versements.length ? `<h3>Versements</h3>${a.versements.map((v) => `<p class="amb-vers"><span>${jourFr(v.verse_le)}</span><b class="chiffre">${eur(v.montant)}</b><button type="button" class="bo-lien" data-amb-facture="${v.id}" ${v.mode === 'deduction' ? 'hidden' : ''}>Ouvrir la facture</button>${v.mode === 'deduction' ? '<span>Déduit de ses mensualités</span>' : ''}<button type="button" class="bo-lien" data-amb-annuler="${v.id}" data-nom="${txt(a.nom)}" data-montant="${txt(eur(v.montant))}">Annuler</button></p>`).join('')}` : ''}</td></tr>`;
    return `<div class="bo-carte amb-bo">
      <div class="bo-carte__tete"><h2>Ambassadeurs <small>${l.length}</small>${factures.length ? ` <span class="bo-pill bo-pill--ok">${factures.length} demande${factures.length > 1 ? 's' : ''} à régler</span>` : ''}</h2>
        <button type="button" class="bo-btn bo-btn--fantome" data-amb-reglages aria-expanded="${_amb.reglages}"><i class="fas fa-sliders-h"></i> Réglages</button></div>
      ${s.exemple ? '<p class="amb-apercu"><b>Aperçu, données inventées.</b> Les boutons n’enregistrent rien ici.</p>' : ''}
      ${_amb.reglages ? `<form class="aff-form" data-amb-form>
        <label><span>1re année, en %</span><input name="taux_1" type="number" min="0" max="100" step="0.1" required value="${pct(r.taux_1)}"></label>
        <label><span>2e année, en %</span><input name="taux_2" type="number" min="0" max="100" step="0.1" required value="${pct(r.taux_2)}"></label>
        <label><span>Ensuite, en %</span><input name="taux_3" type="number" min="0" max="100" step="0.1" required value="${pct(r.taux_3)}"></label>
        <label><span>Payable après, en jours</span><input name="delai_jours" type="number" min="0" max="365" step="1" required value="${r.delai_jours}"></label>
        <label><span>Versement à partir de, en €</span><input name="seuil" type="number" min="0" step="1" required value="${r.seuil}"></label>
        <label><span>Alerte annuelle, en €</span><input name="alerte_annee" type="number" min="0" step="1" required value="${r.alerte_annee}"></label>
        <p class="bo-source aff-form__note">Un changement vaut pour les prochains paiements. Les commissions déjà comptées gardent leur taux et leur date.</p>
        <div class="aff-form__btns"><button type="submit" class="bo-btn bo-btn--or">Enregistrer</button></div></form>` : ''}
      ${l.length ? `<div class="amb-totaux"><span>En attente <b class="chiffre">${eur(somme('en_attente'))}</b></span><span>À payer <b class="chiffre">${eur(somme('a_payer'))}</b></span><span>Versé en ${an} <b class="chiffre">${eur(somme('annee'))}</b></span></div>
      <div class="bo-enveloppe"><table class="bo-table amb-table"><thead><tr><th>Ambassadeur</th><th class="num">Filleuls</th><th class="num">Ils ont payé</th><th class="num">En attente</th><th class="num">À payer</th><th>Demande</th><th class="num">Versé en ${an}</th></tr></thead><tbody>
        ${l.map((a) => { const o = _amb.ouverts.has(a.id); const f = a.facture; const ecart = f && Math.round((f.montant - f.juste) * 100) !== 0; return `<tr>
          <td><button type="button" class="amb-nom" data-amb-ouvrir="${a.id}" aria-expanded="${o}"><i class="fas fa-chevron-${o ? 'down' : 'right'}"></i><b>${txt(a.nom)}</b></button><small class="aff-sous">${txt(a.email || '')}${a.parti_le ? `<br>Plus membre depuis le ${jourFr(a.parti_le)}` : ''}</small></td>
          <td class="num chiffre" data-l="Filleuls">${a.filleuls.length}</td><td class="num chiffre" data-l="Ils ont payé">${eur(a.paye)}</td><td class="num chiffre" data-l="En attente">${eur(a.en_attente)}</td><td class="num chiffre" data-l="À payer"><b>${eur(a.a_payer)}</b>${a.a_payer < 0 ? '<small class="aff-sous">à déduire du prochain</small>' : ''}</td>
          <td data-l="Demande">${f && f.mode === 'deduction' ? `<div class="amb-reglement"><b>${txt(eur(f.montant))} à déduire, demandé le ${jourFr(f.deposee_le)}</b>
            ${ecart ? `<small class="amb-ecart">Il lui est dû ${eur(f.juste)} aujourd’hui, un paiement a changé depuis. Le montant sera corrigé au clic.</small>` : ''}
            <span><button type="button" class="bo-btn bo-btn--or" data-amb-deduire="${f.id}" data-nom="${txt(a.nom)}" data-montant="${txt(eur(f.montant))}">Déduire de ses mensualités</button></span></div>` : f ? `<div class="amb-reglement"><button type="button" class="bo-lien" data-amb-facture="${f.id}">${txt(eur(f.montant))}, reçue le ${jourFr(f.deposee_le)}</button>
            ${ecart ? `<small class="amb-ecart">Il lui est dû ${eur(f.juste)} aujourd’hui, un paiement a été remboursé depuis. Si tu verses la facture entière, la différence sera déduite la prochaine fois.</small>` : ''}
            <span><input type="date" data-amb-date="${f.id}" max="${aujourdhui()}" value="${aujourdhui()}" aria-label="Date du virement"><button type="button" class="bo-btn bo-btn--or" data-amb-verser="${f.id}" data-nom="${txt(a.nom)}" data-montant="${txt(eur(f.montant))}">Marquer comme versé</button></span></div>` : `<small class="aff-sous">${a.ouverte ? 'Pas encore demandé' : `Sous ${eur(r.seuil)}`}</small>`}</td>
          <td class="num chiffre" data-l="Versé en ${an}"><b>${eur(a.annee)}</b>${a.alerte ? `<span class="bo-pill bo-pill--non">${eur(r.alerte_annee)} atteints, à déclarer</span>` : ''}${a.annee_avant ? `<small class="aff-sous">${eur(a.annee_avant)} en ${an - 1}${a.alerte_avant ? ', à déclarer' : ''}</small>` : ''}</td></tr>${o ? fiche(a) : ''}`; }).join('')}
      </tbody></table></div>` : '<p class="bo-vide">Aucun filleul payant pour l’instant. Un ambassadeur apparaît ici au premier paiement d’une personne venue par son lien ou son code.</p>'}
      <p class="bo-source">Commission de ${pct(r.taux_1).replace('.', ',')} % du hors taxes encaissé la première année du filleul, ${pct(r.taux_2).replace('.', ',')} % la deuxième${r.taux_3 ? `, ${pct(r.taux_3).replace('.', ',')} % ensuite` : ', rien ensuite'}. Les ventes d’avant la nouvelle offre gardent 20 %, payables une fois tout encaissé. La deuxième année n’est due qu’à un ambassadeur encore membre. Une déduction retire la somme de ses prochains prélèvements Stripe. Le partenariat de Quentin n’est pas compté ici. Le total de l’année ne compte que les versements marqués sur cette page.</p>
    </div>`;
  }
  CHARGEURS['ventes/affiliation'] = async () => {
    const z = $('boAffiliation');
    const d = await lire('affiliation', () => AFF('lister'));
    // Une panne du suivi ne cache pas la liste des liens.
    const suivi = await lire('ambassadeurs', () => AFF('suivi')).catch((e) => ({ erreur: e.message, ambassadeurs: [] }));
    const tous = d.affilies || [];
    const q = sansAccent(_aff.q).trim();
    const vus = tous.filter((a) => (_aff.filtre === 'tous' || a.type === _aff.filtre) && (!q || sansAccent(`${a.nom} ${a.email || ''} ${a.code}`).includes(q)))
      .sort((a, b) => (b.ventes - a.ventes) || (b.candidatures - a.candidatures) || (b.clics - a.clics) || String(a.nom).localeCompare(String(b.nom)));
    const somme = (k) => tous.reduce((s, a) => s + Number(a[k] || 0), 0);
    const membres = tous.filter((a) => a.type === 'membre').length;
    z.innerHTML = `
      <div class="bo-kpis">
        ${kpi('fa-share-nodes', 'Affiliés', nb(tous.length), `${nb(membres)} membre${membres > 1 ? 's' : ''} · ${nb(tous.length - membres)} extérieur${tous.length - membres > 1 ? 's' : ''}`)}
        ${kpi('fa-arrow-pointer', 'Clics', nb(somme('clics')), 'ouvertures du questionnaire par un lien')}
        ${kpi('fa-file-signature', 'Candidatures', nb(somme('candidatures')), 'venues d un lien')}
        ${kpi('fa-handshake', 'Ventes', nb(somme('ventes')), eur(somme('montant')))}
        ${kpi('fa-coins', 'Commissions à payer', eur(suivi.ambassadeurs.reduce((t, a) => t + a.a_payer, 0)), `${eur(suivi.ambassadeurs.reduce((t, a) => t + a.en_attente, 0))} en attente`)}
      </div>
      ${blocAmbassadeurs(suivi)}
      <div class="bo-carte">
        <div class="bo-carte__tete"><h2>Affiliés <small>${vus.length}</small></h2>
          <div class="aff-actions">
            <button type="button" class="bo-btn bo-btn--fantome" data-aff-generer title="Crée le lien de chaque membre qui n'en a pas encore. Un membre en reçoit aussi un dès qu'il ouvre son espace."><i class="fas fa-users"></i> Liens des membres</button>
            <button type="button" class="bo-btn bo-btn--or" data-aff-nouveau><i class="fas fa-plus"></i> Affilié extérieur</button>
          </div></div>
        ${_aff.creation ? `<form class="aff-form" data-aff-form>
          <label><span>Nom <b class="bo-oblig">*</b></span><input name="nom" required maxlength="120" placeholder="Prénom Nom ou nom du partenaire"></label>
          <label><span>E-mail</span><input name="email" type="email" maxlength="200" placeholder="facultatif"></label>
          <label><span>Code du lien</span><input name="code" maxlength="40" pattern="[a-z0-9][a-z0-9-]{1,38}[a-z0-9]" placeholder="automatique : prénom + 4 caractères"></label>
          <label class="aff-form__note"><span>Note</span><input name="note" maxlength="500" placeholder="d'où vient ce partenaire, ce qui a été convenu…"></label>
          <div class="aff-form__btns"><button type="button" class="bo-btn bo-btn--fantome" data-aff-annuler>Annuler</button><button type="submit" class="bo-btn bo-btn--or">Créer le lien</button></div>
        </form>` : ''}
        <div class="crm-filtres">
          <input type="search" class="am-recherche" placeholder="Rechercher un affilié, un code…" data-aff-q value="${txt(_aff.q)}" aria-label="Rechercher un affilié">
          <select class="bo-select" data-aff-filtre aria-label="Type d'affilié">
            <option value="tous" ${_aff.filtre === 'tous' ? 'selected' : ''}>Tous</option>
            <option value="membre" ${_aff.filtre === 'membre' ? 'selected' : ''}>Membres</option>
            <option value="externe" ${_aff.filtre === 'externe' ? 'selected' : ''}>Extérieurs</option>
          </select>
        </div>
        ${vus.length ? `<div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Affilié</th><th>Lien</th><th class="num">Clics</th><th class="num">Candidatures</th><th class="num">Ventes</th><th class="num">Montant</th><th class="num">Commission due</th><th>État</th></tr></thead><tbody>
          ${vus.map((a) => `<tr class="${a.actif ? '' : 'aff-inactif'}">
            <td><b>${txt(a.nom)}</b> <span class="bo-pill ${a.type === 'membre' ? 'bo-pill--ok' : ''}">${a.type === 'membre' ? 'Membre' : 'Extérieur'}</span><small class="aff-sous">${txt(a.email || '')}${a.note ? ` · ${txt(a.note)}` : ''}</small></td>
            <td><button type="button" class="aff-lien" data-aff-copier="${txt(a.lien)}" title="Copier le lien"><span class="chiffre">${txt(a.code)}</span> <i class="fas fa-copy"></i></button> <button type="button" class="bo-lien" data-aff-code="${a.id}" data-code="${txt(a.code)}" data-nom="${txt(a.nom)}" title="Choisir un code plus lisible, par exemple quentin">Modifier</button></td>
            <td class="num chiffre">${nb(a.clics)}</td><td class="num chiffre">${nb(a.candidatures)}</td><td class="num chiffre">${nb(a.ventes)}</td><td class="num chiffre">${a.montant ? eur(a.montant) : ''}</td><td class="num chiffre">${a.commission_due ? `<b>${eur(a.commission_due)}</b>` : ''}${a.commission_attente ? `<small class="aff-sous">${eur(a.commission_attente)} en attente</small>` : ''}</td>
            <td><button type="button" class="bo-btn bo-btn--fantome" data-aff-actif="${a.id}" data-valeur="${a.actif ? '0' : '1'}">${a.actif ? 'Désactiver' : 'Réactiver'}</button></td></tr>`).join('')}
        </tbody></table></div>` : `<p class="bo-vide">${tous.length ? 'Aucun affilié ne correspond.' : 'Aucun lien pour l instant. « Liens des membres » en crée un pour chaque membre ; « Affilié extérieur » pour une personne hors club.'}</p>`}
        <p class="bo-source">Le lien mène au questionnaire. Une candidature venue d'un lien est attribuée à son affilié et l'alerte « Candidature de … » le précise ; une vente est attribuée quand l'e-mail de la commande est celui de la candidature. La commission suit chaque paiement encaissé, le détail est dans « Ambassadeurs ». Aucun traceur chez le visiteur : quelqu'un qui revient plus tard par l'accueil n'est plus attribué. Un lien désactivé mène toujours au questionnaire, sans rien compter.</p>
      </div>`;
  };
  document.addEventListener('click', async (e) => {
    if (_ecranCourant !== 'ventes/affiliation') return;
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.ambOuvrir) { const i = Number(b.dataset.ambOuvrir); if (_amb.ouverts.has(i)) _amb.ouverts.delete(i); else _amb.ouverts.add(i); return CHARGEURS['ventes/affiliation'](); }
      if (b.matches('[data-amb-reglages]')) { _amb.reglages = !_amb.reglages; return CHARGEURS['ventes/affiliation'](); }
      if (b.dataset.ambFacture) {
        const w = window.open('', '_blank'); // dans le geste, sinon le navigateur bloque l onglet
        try { const r = await AFF('suivi_facture', { id: Number(b.dataset.ambFacture) }); if (r.exemple) { if (w) w.close(); return dire('Aperçu, il n’y a pas de vraie facture à ouvrir.'); } if (w) { w.opener = null; w.location.href = r.lien; } }
        catch (err) { if (w) w.close(); throw err; }
        return;
      }
      if (b.dataset.ambDeduire) {
        if (!window.confirm(`Déduire ${b.dataset.montant} des prochaines mensualités de ${b.dataset.nom} ? Stripe retire la somme de ses prochains prélèvements.`)) return;
        b.disabled = true;
        try { const r = await AFF('suivi_deduire', { id: Number(b.dataset.ambDeduire) }); _cache.set('ambassadeurs', r); dire(r.exemple ? 'Aperçu, rien n’est enregistré.' : 'Déduction enregistrée chez Stripe.'); }
        catch (err) { _cache.delete('ambassadeurs'); dire(err.message, 'error'); } // le montant a pu être corrigé : on relit
        _cache.delete('affiliation');
        return CHARGEURS['ventes/affiliation']();
      }
      if (b.dataset.ambVerser || b.dataset.ambAnnuler) {
        const verser = !!b.dataset.ambVerser; const id = Number(b.dataset.ambVerser || b.dataset.ambAnnuler);
        const date = verser ? document.querySelector(`[data-amb-date="${id}"]`).value : '';
        if (verser && !date) return dire('Donne la date du virement.', 'error');
        if (!window.confirm(verser ? `Marquer ${b.dataset.montant} comme versés à ${b.dataset.nom} le ${jourFr(date)} ? Aucun virement ne part d ici.` : `Annuler le versement de ${b.dataset.montant} à ${b.dataset.nom} ? La facture redeviendra à payer.`)) return;
        b.disabled = true;
        const r = await AFF(verser ? 'suivi_verser' : 'suivi_annuler', { id, date });
        _cache.set('ambassadeurs', r); _cache.delete('affiliation');
        dire(r.exemple ? 'Aperçu, rien n’est enregistré.' : verser ? 'Versement noté.' : 'Versement annulé.');
        return CHARGEURS['ventes/affiliation']();
      }
      if (b.matches('[data-aff-copier]')) { await navigator.clipboard.writeText(b.dataset.affCopier); return dire('Lien copié.'); }
      if (b.matches('[data-aff-nouveau]')) { _aff.creation = true; await CHARGEURS['ventes/affiliation'](); const n = document.querySelector('[data-aff-form] [name="nom"]'); if (n) n.focus(); return; }
      if (b.matches('[data-aff-annuler]')) { _aff.creation = false; return CHARGEURS['ventes/affiliation'](); }
      if (b.matches('[data-aff-generer]')) {
        if (!window.confirm('Créer le lien de chaque membre qui n en a pas encore ? Les liens existants ne changent pas.')) return;
        b.disabled = true;
        const r = await AFF('generer_membres');
        _cache.delete('affiliation'); dire(`${r.crees} lien(s) créé(s) sur ${r.total} membre(s).`);
        return CHARGEURS['ventes/affiliation']();
      }
      /**
       * CHANGER LE CODE DU LIEN (Nadir, 16/11/2026). Le site valide le format et l'unicité,
       * et réécrit au nouveau code les inscrits de webinaire déjà venus par ce lien.
       * ⛔ L'ancien lien cesse de compter : on le dit avant, en clair.
       */
      if (b.matches('[data-aff-code]')) {
        const ancien = b.dataset.code;
        const saisi = window.prompt(`Nouveau code du lien de ${b.dataset.nom} (actuellement « ${ancien} »).\n\nMinuscules, chiffres et tirets, 3 à 40 caractères. Par exemple : quentin, quentin-trading.\n\n⚠️ L'ANCIEN LIEN (…?ref=${ancien}) NE COMPTERA PLUS : renvoie-lui le nouveau. Ses inscrits et candidatures déjà enregistrés lui restent attribués.`, ancien);
        if (saisi == null) return;
        const code = sansAccent(saisi).trim().replace(/\s+/g, '-');
        if (code === ancien) return dire('Code inchangé.');
        if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(code)) return dire('Code refusé : 3 à 40 caractères, minuscules, chiffres et tirets, sans tiret au début ni à la fin.', 'error');
        b.disabled = true;
        const r = await AFF('modifier', { id: Number(b.dataset.affCode), code });
        _cache.delete('affiliation');
        if (typeof _tun !== 'undefined') _tun.affilies = null;
        dire(`Nouveau lien de ${b.dataset.nom} : ${r.lien}${r.inscrits_reecrits ? ` (${r.inscrits_reecrits} inscrit(s) de webinaire suivent le nouveau code)` : ''}. Pense à le lui renvoyer.`);
        return CHARGEURS['ventes/affiliation']();
      }
      if (b.matches('[data-aff-actif]')) {
        const actif = b.dataset.valeur === '1';
        if (!actif && !window.confirm('Désactiver ce lien ? Il mènera toujours au questionnaire, mais plus rien ne sera compté.')) return;
        b.disabled = true;
        await AFF('modifier', { id: Number(b.dataset.affActif), actif });
        _cache.delete('affiliation'); return CHARGEURS['ventes/affiliation']();
      }
    } catch (err) { b.disabled = false; dire(err.message, 'error'); }
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest && e.target.closest('[data-amb-form]'); if (!f) return;
    e.preventDefault();
    const v = Object.fromEntries([...new FormData(f).entries()].map(([k, x]) => [k, k.startsWith('taux') ? Math.round(Number(x) * 10) / 1000 : Number(x)]));
    const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
    try { const r = await AFF('suivi_reglages', { reglages: v }); _cache.set('ambassadeurs', r); _amb.reglages = false; dire(r.exemple ? 'Aperçu, rien n’est enregistré.' : 'Réglages enregistrés.'); return CHARGEURS['ventes/affiliation'](); }
    catch (err) { btn.disabled = false; dire(err.message, 'error'); }
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest && e.target.closest('[data-aff-form]'); if (!f) return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f).entries());
    const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
    try {
      const a = await AFF('creer', { nom: v.nom, email: v.email || '', code: String(v.code || '').trim().toLowerCase(), note: v.note || '' });
      _aff.creation = false; _cache.delete('affiliation');
      try { await navigator.clipboard.writeText(a.lien); dire(`Lien de ${a.nom} créé et copié : ${a.lien}`); } catch { dire(`Lien de ${a.nom} créé : ${a.lien}`); }
      return CHARGEURS['ventes/affiliation']();
    } catch (err) { btn.disabled = false; dire(err.message, 'error'); }
  });
  document.addEventListener('input', (e) => {
    if (_ecranCourant !== 'ventes/affiliation' || !e.target.matches('[data-aff-q]')) return;
    const t = e.target; _aff.q = t.value; clearTimeout(t._m);
    t._m = setTimeout(() => { const pos = t.selectionStart; CHARGEURS['ventes/affiliation']().then(() => { const n = document.querySelector('[data-aff-q]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); }, 200);
  });
  document.addEventListener('change', (e) => {
    if (_ecranCourant === 'ventes/affiliation' && e.target.matches('[data-aff-filtre]')) { _aff.filtre = e.target.value; CHARGEURS['ventes/affiliation'](); }
  });

  /* ══ VENTES · OFFRES ═══════════════════════════════════════════════════════ */
  let _offreOuverte = null;
  let _offreOnglet = 'resume';
  const cleOffre = (t) => t.formulaire || t.produit || 'Sans offre';
  function offresDepuis(tx) {
    const parOffre = new Map();
    for (const t of tx) {
      if (t.etat !== 'Valide') continue;
      const k = cleOffre(t);
      if (!parOffre.has(k)) parOffre.set(k, { nom: k, tx: [], produits: new Set(), clients: new Set(), types: new Set() });
      const o = parOffre.get(k);
      o.tx.push(t); o.produits.add(t.produit || ''); o.clients.add(t.learnybox_id || String(t.email).toLowerCase()); o.types.add(t.type_paiement || '');
    }
    return [...parOffre.values()].map((o) => ({ ...o, montant: o.tx.reduce((s, t) => s + Number(t.montant || 0), 0), premiere: o.tx[o.tx.length - 1].date_transaction, derniere: o.tx[0].date_transaction })).sort((a, b) => b.montant - a.montant);
  }
  CHARGEURS['ventes/offres'] = async () => {
    const z = $('boOffres');
    const tx = await lire('transactions', () => BO('transactions'));
    const offres = offresDepuis(tx);
    if (_offreOuverte) {
      const o = offres.find((x) => x.nom === _offreOuverte);
      if (o) { z.innerHTML = pageOffre(o); return; }
      _offreOuverte = null;
    }
    // ⚠️ 21/10 : les offres de la PAGE DE COMMANDE en tête (assets/back-office-offres.js),
    // l'historique LearnyBox dessous, inchangé.
    z.innerHTML = `<div id="boOffresCommande"><p class="bo-vide">Chargement des offres…</p></div><div id="boOffresHistorique"><div class="bo-carte">
      <div class="bo-carte__tete"><h2><b>${offres.length}</b> Offres importées de LearnyBox</h2></div>
      <div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Nom</th><th>État</th><th class="num">Produits</th><th class="num">Clients</th><th class="num">Transactions</th><th class="num">Montant total</th><th>Première vente</th><th>Dernière vente</th><th></th></tr></thead><tbody>
        ${offres.map((o) => `<tr><td><b>${txt(o.nom)}</b><br><small style="color:var(--text-soft)">${[...o.types].filter(Boolean).map(txt).join(' · ')}</small></td><td><span class="bo-pill bo-pill--ok">Importée</span></td><td class="num">${o.produits.size}</td><td class="num">${o.clients.size}</td><td class="num">${o.tx.length}</td><td class="num"><b>${eur(o.montant)}</b></td><td>${txt(dateFr(o.premiere))}</td><td>${txt(dateFr(o.derniere))}</td><td><button type="button" class="bo-oeil" data-offre="${txt(o.nom)}" title="Ouvrir l offre">&#128065;</button></td></tr>`).join('')}
      </tbody></table></div>
      <p class="bo-source">Offres reconstituées depuis les 111 transactions LearnyBox (une offre = un formulaire de paiement), en lecture seule.</p></div></div>`;
    if (window.OffresCommande) await window.OffresCommande.rafraichir();
    else $('boOffresCommande').innerHTML = '<p class="bo-vide bo-erreur">Module des offres non chargé (assets/back-office-offres.js) : recharge la page.</p>';
  };
  function pageOffre(o) {
    const ONGLETS = [['resume', 'Résumé'], ['statistiques', 'Statistiques'], ['produits', 'Produits'], ['paiement', 'Moyens de paiement'], ['clients', 'Clients'], ['ventes', 'Ventes'], ['paniers', 'Abandons de panier'], ['bons', 'Bons de réduction'], ['parametres', 'Paramètres']];
    const ht = o.tx.reduce((s, t) => s + Number(t.montant_ht || 0), 0);
    const nouveaux = o.tx.filter((t) => t.nouveau_client).length;
    const panier = o.clients.size ? o.montant / o.clients.size : 0;
    const parMois = new Map(); o.tx.forEach((t) => { const m = String(t.date_transaction || '').slice(0, 7); parMois.set(m, (parMois.get(m) || 0) + Number(t.montant || 0)); });
    const mois = [...parMois.keys()].sort();
    const clients = new Map(); o.tx.forEach((t) => { const k = t.learnybox_id || String(t.email).toLowerCase(); if (!clients.has(k)) clients.set(k, { email: t.email, id: t.learnybox_id, n: 0, montant: 0, premiere: t.date_transaction, derniere: t.date_transaction }); const c = clients.get(k); c.n += 1; c.montant += Number(t.montant || 0); if (t.date_transaction < c.premiere) c.premiere = t.date_transaction; if (t.date_transaction > c.derniere) c.derniere = t.date_transaction; });
    const produits = new Map(); o.tx.forEach((t) => { const k = t.produit || ''; if (!produits.has(k)) produits.set(k, { n: 0, montant: 0, prix: new Set() }); const p = produits.get(k); p.n += 1; p.montant += Number(t.montant || 0); p.prix.add(Number(t.montant || 0)); });
    const types = new Map(); o.tx.forEach((t) => { const k = t.type_paiement || ''; if (!types.has(k)) types.set(k, { n: 0, montant: 0, echeances: new Set() }); const p = types.get(k); p.n += 1; p.montant += Number(t.montant || 0); if (t.total_paiements) p.echeances.add(t.total_paiements); });
    let corps = '';
    if (_offreOnglet === 'resume') corps = `<div class="bo-grille-3"><div>
        <div class="bo-carte"><h2>Produits <small>${produits.size}</small></h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Produit</th><th>État</th><th class="num">Prix vus</th><th class="num">Ventes</th></tr></thead><tbody>${[...produits.entries()].map(([k, p]) => `<tr><td><b>${txt(k)}</b></td><td><span class="bo-pill bo-pill--ok">Activé</span></td><td class="num">${[...p.prix].sort((a, b) => a - b).map(eur).join(', ')}</td><td class="num">${p.n}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="bo-carte"><h2>Moyens de paiement <small>${types.size}</small></h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Moyen</th><th>Échéances</th><th class="num">Transactions</th><th class="num">Montant</th></tr></thead><tbody>${[...types.entries()].map(([k, p]) => `<tr><td><b>${txt(k || 'inconnu')}</b></td><td>${[...p.echeances].length ? [...p.echeances].map((n) => `${n} fois`).join(', ') : 'comptant'}</td><td class="num">${p.n}</td><td class="num">${eur(p.montant)}</td></tr>`).join('')}</tbody></table></div></div>
      </div><div>
        <div class="bo-kpi" style="margin-bottom:14px"><div class="bo-kpi__k">État</div><div><span class="bo-pill bo-pill--ok">Importée de LearnyBox</span></div></div>
        <div class="bo-kpi" style="margin-bottom:14px"><div class="bo-kpi__ic"><i class="fas fa-chart-line"></i></div><div class="bo-kpi__k">CA total réalisé par l offre</div><div class="bo-kpi__v">${eur(o.montant)}</div><div class="bo-kpi__s">${eur(ht)} HT</div></div>
        <div class="bo-kpi"><div class="bo-kpi__k">Clients</div><div class="bo-kpi__v">${o.clients.size}</div><div class="bo-kpi__s">${o.tx.length} transactions · panier moyen ${eur(panier)}</div></div>
      </div></div>`;
    else if (_offreOnglet === 'statistiques') corps = `<div class="bo-kpis">${kpi('fa-users', 'Clients', nb(o.clients.size), `${nb(nouveaux)} nouveaux clients`)}${kpi('fa-receipt', 'Transactions', nb(o.tx.length), 'valides')}${kpi('fa-shopping-basket', 'Panier moyen', eur(panier), 'par client')}${kpi('fa-percent', 'Taux de conversion', '·', 'les prospects (visites de la page) ne sont pas suivis : viendra avec les tunnels')}${kpi('fa-exclamation-triangle', 'Erreurs de paiement', '·', 'non suivies par LearnyBox dans l export')}</div>
      <div class="bo-carte"><h2>Montant par mois</h2><div class="bo-graph"><canvas id="gOffre"></canvas></div></div>`;
    else if (_offreOnglet === 'produits') corps = `<div class="bo-carte"><div class="bo-carte__tete"><h2>Produits <small>${produits.size}</small></h2><button type="button" class="bo-btn bo-btn--fantome" disabled>Ajouter un produit</button></div><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Produit</th><th>État</th><th class="num">Prix vus</th><th>Accès donné</th><th>Obligatoire</th></tr></thead><tbody>${[...produits.entries()].map(([k, p]) => `<tr><td><b>${txt(k)}</b></td><td><span class="bo-pill bo-pill--ok">Activé</span></td><td class="num">${[...p.prix].sort((a, b) => a - b).map(eur).join(', ')}</td><td>Formation Trader 360</td><td>Oui</td></tr>`).join('')}</tbody></table></div><p class="bo-source">Modifier un produit ou en ajouter : lot Ventes.</p></div>`;
    else if (_offreOnglet === 'paiement') corps = `<div class="bo-carte"><div class="bo-carte__tete"><h2>Moyens de paiement</h2><button type="button" class="bo-btn bo-btn--fantome" disabled title="Avec les clés Stripe">Ajouter un moyen de paiement</button></div><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Moyen</th><th>Échéances</th><th class="num">Transactions</th><th class="num">Montant</th><th>État</th></tr></thead><tbody>${[...types.entries()].map(([k, p]) => `<tr><td><b>${txt(k || 'inconnu')}</b></td><td>${[...p.echeances].length ? [...p.echeances].map((n) => `${n} fois`).join(', ') : 'comptant'}</td><td class="num">${p.n}</td><td class="num">${eur(p.montant)}</td><td><span class="bo-pill bo-pill--ok">Vu dans l export</span></td></tr>`).join('')}</tbody></table></div><p class="bo-source">À venir : Stripe (comptant et en plusieurs fois) avec vos clés, virement avec alerte et activation à la main.</p></div>`;
    else if (_offreOnglet === 'clients') corps = `<div class="bo-carte"><h2>Clients <small>${clients.size}</small></h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Client</th><th class="num">Transactions</th><th class="num">Montant</th><th>Première</th><th>Dernière</th><th></th></tr></thead><tbody>${[...clients.values()].sort((a, b) => b.montant - a.montant).map((c) => `<tr><td>${txt(c.email)}</td><td class="num">${c.n}</td><td class="num">${eur(c.montant)}</td><td>${txt(dateFr(c.premiere))}</td><td>${txt(dateFr(c.derniere))}</td><td><a class="bo-oeil" href="#/academie/membres?fiche=${encodeURIComponent(c.email)}" title="Fiche membre">&#128065;</a></td></tr>`).join('')}</tbody></table></div></div>`;
    else if (_offreOnglet === 'ventes') corps = tableTransactions(o.tx);
    else if (_offreOnglet === 'paniers') corps = `<div class="bo-carte"><h2>Abandons de panier</h2><p class="bo-vide">Non suivis pour l instant : l export LearnyBox ne porte que les transactions validées. Les paniers abandonnés se suivront avec les tunnels et Stripe.</p></div>`;
    else if (_offreOnglet === 'bons') corps = `<div class="bo-carte"><div class="bo-carte__tete"><h2>Bons de réduction</h2><button type="button" class="bo-btn bo-btn--fantome" disabled>Créer un bon</button></div><p class="bo-vide">Aucun bon. La création (code, montant ou pourcentage, dates, nombre d utilisations) vient avec le lot Ventes.</p></div>`;
    else corps = `<div class="bo-carte"><h2>Paramètres</h2><div class="am-creer__grille"><label>Nom de l offre <input value="${txt(o.nom)}" disabled></label><label>Lien d accès direct <input value="à venir avec le tunnel" disabled></label></div><p class="bo-source">Modifiables au lot Ventes.</p></div>`;
    return `<div class="am-fiche__tete"><button type="button" class="bo-btn bo-btn--fantome" data-offre-retour>&larr; Retour aux offres</button><span class="am-fiche__fil">Ventes · Offre</span></div>
      <div class="bo-tete"><h1>${txt(o.nom)}</h1><p>${o.tx.length} transactions · ${o.clients.size} clients · ${eur(o.montant)}</p></div>
      <nav class="am-onglets">${ONGLETS.map(([k, t]) => `<button type="button" data-offre-onglet="${k}" aria-selected="${_offreOnglet === k}">${t}</button>`).join('')}</nav>${corps}`;
  }
  function tableTransactions(tx, titre) {
    return `<div class="bo-carte"><h2>${titre || 'Ventes'} <small>${tx.length}</small></h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Date</th><th>Client</th><th>Produit</th><th>Moyen</th><th>Échéance</th><th class="num">Montant</th><th>État</th><th>Facture</th></tr></thead><tbody>
      ${tx.map((t) => `<tr><td>${txt(dateFr(t.date_transaction, true))}</td><td>${txt(t.email)}</td><td>${txt(t.produit)}</td><td>${txt(t.type_paiement)}</td><td>${t.total_paiements ? `${t.numero_paiement} / ${t.total_paiements}` : 'comptant'}</td><td class="num"><b>${eur(t.montant)}</b><br><small style="color:var(--text-soft)">${eur(t.montant_ht)} HT</small></td><td><span class="bo-pill ${t.etat === 'Valide' ? 'bo-pill--ok' : 'bo-pill--non'}">${txt(t.etat)}</span></td><td>${t.facture ? `n° ${txt(t.facture)}` : '<span style="color:var(--text-disabled)">·</span>'}</td></tr>`).join('')}
    </tbody></table></div></div>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-offre], [data-offre-retour], [data-offre-onglet]');
    if (!b) return;
    if (b.dataset.offre) { _offreOuverte = b.dataset.offre; _offreOnglet = 'resume'; }
    if (b.hasAttribute('data-offre-retour')) _offreOuverte = null;
    if (b.dataset.offreOnglet) _offreOnglet = b.dataset.offreOnglet;
    CHARGEURS['ventes/offres']().then(() => {
      if (_offreOuverte && _offreOnglet === 'statistiques') {
        const tx = _cache.get('transactions') || [];
        const o = offresDepuis(tx).find((x) => x.nom === _offreOuverte);
        if (!o) return;
        const parMois = new Map(); o.tx.forEach((t) => { const m = String(t.date_transaction || '').slice(0, 7); parMois.set(m, (parMois.get(m) || 0) + Number(t.montant || 0)); });
        const mois = [...parMois.keys()].sort();
        graph('gOffre', { type: 'bar', data: { labels: mois.map(moisFr), datasets: [{ data: mois.map((m) => parMois.get(m)), backgroundColor: 'rgba(232,184,75,.75)', borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: axes() } });
      }
      window.scrollTo({ top: 0 });
    });
  });

  /* ══ VENTES · COMMANDES & FACTURES ═════════════════════════════════════════ */
  let _cmdOnglet = 'tableau';
  CHARGEURS['ventes/commandes'] = async () => {
    const z = $('boCommandes');
    const [v, tx] = await Promise.all([lire('ventes', () => BO('ventes')), lire('transactions', () => BO('transactions'))]);
    const ONGLETS = [['tableau', 'Tableau de bord'], ['statistiques', 'Statistiques'], ['transactions', 'Transactions'], ['abonnements', 'Abonnements'], ['factures', 'Factures']];
    let corps = '';
    if (_cmdOnglet === 'tableau') corps = `<div class="bo-kpis">
        ${kpi('fa-coins', 'Montant total', eur(v.total), `${nb(v.nb)} transactions · ${eur(v.total_ht)} HT`)}
        ${kpi('fa-calendar', 'Année en cours', eur(v.annee.montant), `${nb(v.annee.nb)} transactions`, String(v.annee.annee))}
        ${kpi('fa-calendar-minus', 'Année précédente', eur(v.annee_precedente.montant), `${nb(v.annee_precedente.nb)} transactions`, String(v.annee_precedente.annee))}
        ${kpi('fa-calendar-day', 'Mois en cours', eur(v.mois.montant), `${nb(v.mois.nb)} transactions`, moisFr(v.mois.mois))}
        ${kpi('fa-calendar-check', 'Mois précédent', eur(v.mois_precedent.montant), `${nb(v.mois_precedent.nb)} transactions`, moisFr(v.mois_precedent.mois))}
        ${kpi('fa-hourglass-half', 'Restant à percevoir', eur(v.restant_a_percevoir), `${nb(v.abonnements_en_cours)} échéancier${v.abonnements_en_cours > 1 ? 's' : ''} en cours`, 'paiements en plusieurs fois')}
      </div>
      <div class="bo-carte"><h2>Statistiques <small>par mois</small></h2><div class="bo-graph" style="height:340px"><canvas id="gVentes"></canvas></div>
        <div class="bo-legende"><span style="--c:${OR}">Montant total</span><span style="--c:${OR2}">Transactions valides</span><span style="--c:${GRIS}">Nouveaux clients</span></div></div>`;
    else if (_cmdOnglet === 'statistiques') corps = `<div class="bo-grille-2">
        <div class="bo-carte"><h2>Par moyen de paiement</h2><div class="bo-graph bo-graph--petit"><canvas id="gTypes"></canvas></div></div>
        <div class="bo-carte"><h2>Par offre</h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Offre</th><th class="num">Clients</th><th class="num">Transactions</th><th class="num">Montant</th></tr></thead><tbody>${(v.par_offre || []).map((o) => `<tr><td>${txt(o.offre)}</td><td class="num">${o.clients}</td><td class="num">${o.nb}</td><td class="num"><b>${eur(o.montant)}</b></td></tr>`).join('')}</tbody></table></div></div>
      </div>`;
    else if (_cmdOnglet === 'transactions') corps = tableTransactions(tx, 'Transactions');
    else if (_cmdOnglet === 'abonnements') {
      const ab = new Map(); tx.filter((t) => t.abonnement).forEach((t) => { if (!ab.has(t.abonnement)) ab.set(t.abonnement, []); ab.get(t.abonnement).push(t); });
      const lignes = [...ab.entries()].map(([k, l]) => { l.sort((a, b) => String(a.date_transaction).localeCompare(String(b.date_transaction))); const d = l[l.length - 1]; return { k, email: d.email, produit: d.produit, paye: l.length, total: d.total_paiements, restants: d.paiements_restants, montant: l.reduce((s, t) => s + Number(t.montant || 0), 0), echeance: Number(d.montant || 0), derniere: d.date_transaction }; });
      corps = `<div class="bo-carte"><h2>Paiements en plusieurs fois <small>${lignes.length}</small></h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Client</th><th>Produit</th><th>Échéances</th><th class="num">Payé</th><th class="num">Reste</th><th>Dernière échéance</th><th>État</th></tr></thead><tbody>${lignes.sort((a, b) => b.restants - a.restants).map((l) => `<tr><td>${txt(l.email)}</td><td>${txt(l.produit)}</td><td>${l.paye} / ${l.total}</td><td class="num">${eur(l.montant)}</td><td class="num">${eur(l.echeance * l.restants)}</td><td>${txt(dateFr(l.derniere))}</td><td><span class="bo-pill ${l.restants > 0 ? '' : 'bo-pill--ok'}">${l.restants > 0 ? `${l.restants} restante${l.restants > 1 ? 's' : ''}` : 'Soldé'}</span></td></tr>`).join('')}</tbody></table></div><p class="bo-source">Reconstitué depuis les transactions : une ligne par abonnement LearnyBox.</p></div>`;
    } else corps = `<div class="bo-carte"><h2>Factures <small>${tx.filter((t) => t.facture).length}</small></h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>N°</th><th>Date</th><th>Client</th><th>Produit</th><th class="num">HT</th><th class="num">TVA</th><th class="num">TTC</th><th></th></tr></thead><tbody>${tx.filter((t) => t.facture).sort((a, b) => Number(b.facture) - Number(a.facture)).map((t) => `<tr><td><b>${txt(t.facture)}</b></td><td>${txt(dateFr(t.date_transaction))}</td><td>${txt(t.email)}</td><td>${txt(t.produit)}</td><td class="num">${eur(t.montant_ht)}</td><td class="num">${eur(t.montant_tva)}</td><td class="num"><b>${eur(t.montant)}</b></td><td><button type="button" class="bo-btn bo-btn--fantome" disabled title="Le PDF vient avec le lot facturation (Qonto / Pennylane à voir avec Manu)">PDF</button></td></tr>`).join('')}</tbody></table></div><p class="bo-source">Numéros de facture LearnyBox tels qu'exportés ; ${tx.filter((t) => !t.facture).length} transactions n'en portent pas dans l'export. Revoir une facture et la télécharger en PDF : lot facturation.</p></div>`;
    z.innerHTML = `<nav class="am-onglets">${ONGLETS.map(([k, t]) => `<button type="button" data-cmd-onglet="${k}" aria-selected="${_cmdOnglet === k}">${t}</button>`).join('')}</nav>${corps}`;
    if (_cmdOnglet === 'tableau') {
      const pm = v.par_mois || [];
      graph('gVentes', { type: 'bar', data: { labels: pm.map((x) => moisFr(x.mois)), datasets: [
        { label: 'Montant total', data: pm.map((x) => Number(x.montant)), backgroundColor: 'rgba(232,184,75,.7)', borderRadius: 8, yAxisID: 'y' },
        { label: 'Transactions valides', data: pm.map((x) => Number(x.nb)), type: 'line', borderColor: OR2, backgroundColor: OR2, tension: .4, pointRadius: 3, yAxisID: 'y2' },
        { label: 'Nouveaux clients', data: pm.map((x) => Number(x.nouveaux)), type: 'line', borderColor: GRIS, backgroundColor: GRIS, tension: .4, pointRadius: 3, yAxisID: 'y2' },
      ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.dataset.yAxisID === 'y' ? ` ${eur(c.parsed.y)}` : ` ${c.dataset.label} : ${c.parsed.y}` } } }, scales: { ...axes({ ticks: { color: GRIS, callback: (val) => `${Math.round(val / 1000)}k` } }), y2: { position: 'right', grid: { display: false }, ticks: { color: GRIS, precision: 0 }, beginAtZero: true } } } });
    }
    if (_cmdOnglet === 'statistiques') {
      const pt = v.par_type || [];
      graph('gTypes', { type: 'doughnut', data: { labels: pt.map((x) => x.type), datasets: [{ data: pt.map((x) => Number(x.montant)), backgroundColor: [OR, OR2, ORD, GRIS, C().VIDE], borderColor: C().FOND, borderWidth: 2 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '66%', plugins: { legend: { position: 'right', labels: { color: GRIS } }, tooltip: { callbacks: { label: (c) => ` ${c.label} : ${eur(c.parsed)}` } } } } });
    }
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cmd-onglet]');
    if (!b) return;
    _cmdOnglet = b.dataset.cmdOnglet;
    CHARGEURS['ventes/commandes']();
  });

  /* ══ VENTES · COMPTABILITE (le classeur BUDGET, lecture seule) ══════════════ */
  let _cptOnglet = 'livre';
  const _cptFiltre = { q: '', categorie: '', via: '', mois: '', qui: '', type: '', special: '' };
  // Les cartes du haut menent au grand livre deja filtre (Nadir, 15/10 : « quand
  // on clique sur le cadre, ca nous amene sur la liste »).
  const FILTRES_CARTES = {
    entrees: { type: 'entrees', libelle: 'Toutes les entrées' },
    depenses: { type: 'depenses', libelle: 'Toutes les dépenses' },
    gln: { special: 'gln', libelle: 'Avancé par GLN' },
    compte_courant: { special: 'compte_courant', libelle: 'Compte courant de Manu' },
    justificatifs: { special: 'justificatifs', libelle: 'Justificatifs manquants' },
    tva_collectee: { type: 'entrees', libelle: 'Entrées avec TVA collectée' },
    is: { type: 'depenses', libelle: 'Dépenses avec gain d IS' },
    ambassadeurs: { special: 'ambassadeurs', libelle: 'Commissions ambassadeurs' },
    voiture: { special: 'voiture', libelle: 'Voiture' },
  };
  function poserFiltreCarte(cle) {
    const f = FILTRES_CARTES[cle];
    if (!f) return;
    Object.assign(_cptFiltre, { q: '', categorie: '', via: '', mois: '', qui: '', type: f.type || '', special: f.special || '' });
    _cptOnglet = 'livre';
  }
  const passeSpecial = (l) => {
    switch (_cptFiltre.special) {
      case 'gln': return avanceGln(l);
      case 'compte_courant': return compteCourant(l);
      case 'justificatifs': return /manquant/i.test(l.justificatif || '');
      case 'ambassadeurs': return /ambassad|commission/i.test(`${l.categorie} ${l.designation}`);
      case 'voiture': return voiture(l);
      default: return true;
    }
  };
  // Les colonnes MAN / NAD / GUI / SIE du classeur : qui est a l origine de la ligne.
  // SIE = la societe elle-meme : le bloc « PAR PERSONNE / SOCIETE » du classeur
  // a quatre colonnes, Manu, Nadir, Guillaume, Societe (releve du 15/10).
  const QUI = [['man', 'MAN', 'Manu'], ['nad', 'NAD', 'Nadir'], ['gui', 'GUI', 'Guillaume'], ['sie', 'SIE', 'Société']];
  const quiDe = (l) => QUI.filter(([k]) => l[k]).map(([, code]) => code);
  /**
   * ── ⚠️ CE QUI COMPTE, ET CE QUI NE COMPTE PAS (Nadir, 15/10) ─────────────
   * - « Capital / compte courant » n est ni une entree ni une depense : c est
   *   de l argent de Manu qui entre et qui ressort (les 40 k remis). Le classeur
   *   fait pareil (« hors compte courant »). Exclu de tous les totaux.
   * - GLN est la societe de Manu : une ligne « payee via GLN » est une depense
   *   de Trader 360 AVANCEE par GLN ; « REMB GLN = Oui » dit qu elle lui est due.
   * - La voiture est du cote de Manu : son amortissement vit dans son bloc.
   * - Le gain d IS d une depense = sa part HT x le taux d IS du classeur (25 %).
   *   Estimation maison, comme le classeur le dit lui-meme.
   */
  const compteCourant = (l) => /capital|compte courant/i.test(l.categorie || '');
  // La voiture (BYD ATTO 3) : achetee par la societe et amortie dans ses comptes,
  // mais a la charge de Manu (Nadir, 15/10). C est un investissement, pas une
  // charge du mois : hors des depenses, des coachs et du previsionnel ; elle vit
  // dans l onglet Vehicule avec son amortissement et la part de Manu.
  const voiture = (l) => /byd|atto/i.test(`${l.designation} ${l.remarque}`) || /v[ée]hicule|voiture|immobilisation|investissement/i.test(l.categorie || '');
  const horsTotaux = (l) => compteCourant(l) || voiture(l);
  const avanceGln = (l) => /^gln$/i.test(l.via || '');
  const duAGln = (l) => avanceGln(l) && /^oui$/i.test(l.remb_gln || '');
  const TAUX_IS = 0.25;
  const htDe = (l) => { if (!l.depense) return 0; const tva = l.tva_recuperee != null ? l.tva_recuperee : (/^oui$/i.test(l.tva_recuperable || '') && l.tva_facture != null ? l.tva_facture : 0); return Math.max(0, l.depense - tva); };
  const gainIs = (l) => (horsTotaux(l) ? 0 : htDe(l) * TAUX_IS);
  const depenseDe = (l) => (horsTotaux(l) ? 0 : (l.depense || 0));
  const entreeDe = (l) => (horsTotaux(l) ? 0 : (l.entree || 0));
  CHARGEURS['ventes/comptabilite'] = async () => {
    const z = $('boCompta');
    let c;
    try { c = await lire('comptabilite', () => BO('comptabilite')); }
    catch (e) {
      z.innerHTML = `<div class="bo-carte"><h2>Le classeur n a pas pu être lu</h2><p class="bo-erreur">${txt(e.message)}</p><p class="bo-source">Le back-office lit le classeur « BUDGET TRADER 360 · V2 » avec le compte de service déjà utilisé pour le suivi membres du tableur. Il doit être ajouté en « Lecteur » sur ce classeur (Partager, puis l adresse du compte de service, celle qui finit par iam.gserviceaccount.com, visible dans le partage du tableur membres).</p></div>`;
      return;
    }
    const livre = c.livre || [];
    const autres = (c.onglets || []).filter((o) => !/^budget$/i.test(o.titre));
    /**
     * ── ⚠️ LES BLOCS DU CLASSEUR SONT LA SOURCE DE VERITE ──────────────────
     * Sous la SYNTHESE, Manu empile ses tableaux : FRAIS FIXES PAR MOIS,
     * REMBOURSEMENT GLN, COUT PAR PROJET, PAR PERSONNE / SOCIETE, LEGENDE.
     * Le 15/10, ma repartition par coach donnait 12 k pour Manu la ou le
     * classeur dit 8 037,18 € : je comptais chaque ligne partagee en plein chez
     * chacun, les frais avances par GLN comme ses depenses au lieu de les lui
     * deduire, et j ignorais ses apports. Depuis, les chiffres affiches sont
     * ceux du classeur, tels quels ; mes calculs ne servent qu au detail
     * (par categorie, par mois) et suivent les memes regles que lui.
     */
    const blocs = c.blocs || [];
    const bloc = (cle) => blocs.find((b) => b.cle === cle);
    const estNombre = (v) => /\d/.test(String(v || '')) && /€|^-?[\d\s\u00a0\u202f.,]+$/.test(String(v || '').trim());
    const tableBloc = (b, entete) => `<div class="bo-enveloppe"><table class="bo-table bo-table--compact">${entete ? `<thead><tr>${entete.map((h) => `<th class="${/€|\d/.test(h) ? 'num' : ''}">${txt(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${b.lignes.filter((r) => r !== entete).map((r) => `<tr class="${/^(total|montant pris|co[ûu]t net|cash max|reste d[ûu])/i.test(r[0]) ? 'bo-ligne--total' : ''}">${r.map((cell, i) => `<td class="${i > 0 && estNombre(cell) ? 'num' : ''}">${txt(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const ONGLETS = [['livre', 'Grand livre'], ['coachs', 'Par coach'], ['mois', 'Par mois'], ['categories', 'Par catégorie'], ['previsionnel', 'Prévisionnel'], ...(bloc('cout_par_projet') ? [['projets', 'Par projet']] : []), ['is', 'IS estimé'], ['vehicule', 'Véhicule'], ...autres.map((o) => [`feuille:${o.gid}`, o.titre])];
    const gln = bloc('remboursement_gln');
    const glnVal = (re) => { const r = gln && gln.lignes.find((x) => re.test(x[0])); return r ? (/\d/.test(r[1] || '') ? eur(montantFr(r[1])) : r[1]) : ''; };
    const entrees = livre.reduce((s, l) => s + entreeDe(l), 0);
    const depenses = livre.reduce((s, l) => s + depenseDe(l), 0);
    const gainIsTotal = livre.reduce((s, l) => s + gainIs(l), 0);
    const avanceGlnTotal = livre.filter(avanceGln).reduce((s, l) => s + depenseDe(l), 0);
    const duGlnTotal = livre.filter(duAGln).reduce((s, l) => s + depenseDe(l), 0);
    const compteCourantEntrees = livre.filter(compteCourant).reduce((s, l) => s + (l.entree || 0), 0);
    const compteCourantSorties = livre.filter(compteCourant).reduce((s, l) => s + (l.depense || 0), 0);
    const synth = (c.synthese || []);
    const trouve = (re) => synth.find((x) => re.test(x.libelle));
    const kpis = [
      ['fa-arrow-down', 'Entrées totales', trouve(/^Entrées totales/i), 'hors compte courant', 'entrees'],
      ['fa-arrow-up', 'Dépenses totales', trouve(/^Dépenses totales/i), 'hors compte courant', 'depenses'],
      ['fa-university', 'Solde réel Qonto', trouve(/^Solde réel Qonto/i), (trouve(/^Écart/i) || {}).valeur ? `écart ${trouve(/^Écart/i).valeur}` : '', 'mois'],
      ['fa-wallet', 'Cash réellement disponible', trouve(/^Cash réellement/i), 'après IS, TVA, dette GLN, frais fixes', 'previsionnel'],
      ['fa-percent', 'TVA collectée', trouve(/^TVA collectée/i), (trouve(/^TVA déjà reversée/i) || {}).valeur ? `reversée ${trouve(/^TVA déjà reversée/i).valeur}` : '', 'tva_collectee'],
      ['fa-undo', 'Reste à reverser', trouve(/^Reste à reverser/i), (trouve(/^TVA récupérable/i) || {}).valeur ? `TVA récupérable ${trouve(/^TVA récupérable/i).valeur}` : '', 'is_onglet'],
      ['fa-handshake', 'Commissions ambassadeurs', trouve(/^Commissions ambassadeurs/i), 'à devoir, HT', 'ambassadeurs'],
      ['fa-file-alt', 'Justificatifs manquants', trouve(/^Justificatifs manquants/i), 'lignes sans pièce', 'justificatifs'],
      ['fa-building', 'Avancé par GLN', { valeur: glnVal(/^Total frais avanc/i) || eur(avanceGlnTotal) }, gln ? `société de Manu · remboursé ${txt(glnVal(/^D[ée]j[àa] rembours/i) || '0 €')} · reste dû ${txt(glnVal(/^Reste d/i) || '·')}` : `société de Manu · ${eur(duGlnTotal)} à lui rembourser`, 'gln'],
      ['fa-exchange-alt', 'Compte courant de Manu', { valeur: eur(compteCourantEntrees - compteCourantSorties) }, `${eur(compteCourantEntrees)} apportés · ${eur(compteCourantSorties)} remis · hors des totaux`, 'compte_courant'],
      ['fa-piggy-bank', 'Gain d IS estimé', { valeur: eur(gainIsTotal) }, `${Math.round(TAUX_IS * 100)} % des dépenses HT déductibles`, 'is'],
    ].filter((k) => k[2]);
    let corps = '';
    if (_cptOnglet === 'livre') {
      const categories = [...new Set(livre.map((l) => l.categorie).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
      const vias = [...new Set(livre.map((l) => l.via).filter(Boolean))].sort();
      const moisListe = [...new Set(livre.map((l) => l.date.slice(0, 7)))].sort().reverse();
      const q = _cptFiltre.q.trim().toLowerCase();
      const visibles = livre.filter((l) => (!q || `${l.designation} ${l.categorie} ${l.remarque} ${l.projet}`.toLowerCase().includes(q)) && (!_cptFiltre.categorie || l.categorie === _cptFiltre.categorie) && (!_cptFiltre.via || l.via === _cptFiltre.via) && (!_cptFiltre.mois || l.date.startsWith(_cptFiltre.mois)) && (!_cptFiltre.qui || (_cptFiltre.qui === 'aucun' ? !quiDe(l).length : l[_cptFiltre.qui])) && (!_cptFiltre.type || (_cptFiltre.type === 'entrees' ? l.entree != null : l.depense != null)) && passeSpecial(l)).sort((a, b) => b.date.localeCompare(a.date));
      const tE = visibles.reduce((s, l) => s + entreeDe(l), 0), tD = visibles.reduce((s, l) => s + depenseDe(l), 0), tIs = visibles.reduce((s, l) => s + gainIs(l), 0);
      const qui = (l) => quiDe(l).join(' ');
      corps = `<div class="bo-carte">
        <div class="bo-carte__tete"><h2><b>${nb(visibles.length)}</b> Ligne${visibles.length > 1 ? 's' : ''} <small>${eur(tE)} d entrées · ${eur(tD)} de dépenses · ${eur(tIs)} de gain d IS (hors compte courant)</small></h2>
          <div class="am-outils" style="margin:0">
            <input type="search" class="am-recherche" style="flex:1 1 200px" placeholder="Rechercher une désignation…" data-cpt-q value="${txt(_cptFiltre.q)}">
            <select class="bo-select" data-cpt-categorie><option value="">Toutes les catégories</option>${categories.map((x) => `<option ${_cptFiltre.categorie === x ? 'selected' : ''}>${txt(x)}</option>`).join('')}</select>
            <select class="bo-select" data-cpt-via><option value="">Payé via</option>${vias.map((x) => `<option ${_cptFiltre.via === x ? 'selected' : ''}>${txt(x)}</option>`).join('')}</select>
            <select class="bo-select" data-cpt-mois><option value="">Tous les mois</option>${moisListe.map((x) => `<option value="${x}" ${_cptFiltre.mois === x ? 'selected' : ''}>${txt(moisFr(x))}</option>`).join('')}</select>
            <select class="bo-select" data-cpt-type><option value="">Entrées et dépenses</option><option value="entrees" ${_cptFiltre.type === 'entrees' ? 'selected' : ''}>Entrées seulement</option><option value="depenses" ${_cptFiltre.type === 'depenses' ? 'selected' : ''}>Dépenses seulement</option></select>
            ${_cptFiltre.special ? `<button type="button" class="bo-btn bo-btn--fantome" data-cpt-special-off title="Retirer ce filtre">${txt((Object.values(FILTRES_CARTES).find((x) => x.special === _cptFiltre.special) || {}).libelle || _cptFiltre.special)} &times;</button>` : ''}
            <select class="bo-select" data-cpt-qui><option value="">Qui</option>${QUI.map(([k, code, nom]) => `<option value="${k}" ${_cptFiltre.qui === k ? 'selected' : ''}>${nom}${nom !== code ? ` (${code})` : ''}</option>`).join('')}<option value="aucun" ${_cptFiltre.qui === 'aucun' ? 'selected' : ''}>Personne de coché</option></select>
          </div></div>
        <div class="bo-enveloppe"><table class="bo-table bo-table--compact"><thead><tr><th>Date</th><th>Désignation</th><th>Catégorie</th><th>Via</th><th class="num">Entrée</th><th class="num">Dépense</th><th class="num">TVA</th><th class="num">Gain IS</th><th>Qui</th><th>Justificatif</th><th>Remarque</th></tr></thead><tbody>
          ${visibles.map((l) => `<tr class="${horsTotaux(l) ? 'bo-ligne--neutre' : ''}"><td class="mono" style="white-space:nowrap">${txt(l.date.split('-').reverse().join('/'))}</td><td><b>${txt(l.designation)}</b>${l.projet ? `<br><small style="color:var(--text-soft)">${txt(l.projet)}</small>` : ''}${compteCourant(l) ? '<br><small style="color:var(--text-soft)">compte courant, hors totaux</small>' : voiture(l) ? '<br><small style="color:var(--text-soft)">voiture, côté Manu, hors totaux (voir Véhicule)</small>' : ''}</td><td>${txt(l.categorie)}</td><td>${avanceGln(l) ? `<span class="bo-pill" title="Avancé par GLN, la société de Manu">GLN${duAGln(l) ? ' · à rembourser' : ''}</span>` : txt(l.via)}</td><td class="num" style="color:var(--gold)">${l.entree != null ? eur(l.entree) : ''}</td><td class="num">${l.depense != null ? eur(l.depense) : ''}</td><td class="num"><small>${l.tva_collectee != null ? `coll. ${eur(l.tva_collectee)}` : l.tva_facture != null ? `fact. ${eur(l.tva_facture)}` : txt(l.tva_recuperable)}</small></td><td class="num"><small>${gainIs(l) ? eur(gainIs(l)) : ''}</small></td><td><small>${txt(qui(l))}</small></td><td><span class="bo-pill ${/manquant/i.test(l.justificatif) ? 'bo-pill--non' : 'bo-pill--ok'}">${txt(l.justificatif || '·')}</span></td><td><small style="color:var(--text-soft)">${txt(l.remarque)}</small></td></tr>`).join('')}
        </tbody></table></div>${bloc('legende') ? `<p class="bo-source"><b>${txt(bloc('legende').titre)}</b> ${bloc('legende').lignes.map((r) => `<b>${txt(r[0])}</b> : ${txt(r.slice(1).filter(Boolean).join(' '))}`).join(' · ')}</p>` : ''}</div>`;
    } else if (_cptOnglet === 'coachs') {
      const pp = bloc('par_personne');
      // Le detail par categorie suit les regles du bloc : une ligne cochee pour
      // deux personnes compte moitie chacune ; les entrees cochees (apports)
      // se deduisent ; le compte courant est neutre.
      const partDe = (l, k) => { const n = quiDe(l).length; return l[k] && n ? 1 / n : 0; };
      const parQui = QUI.map(([k, code, nom]) => {
        const lignes = livre.filter((l) => l[k] && !horsTotaux(l));
        const dep = lignes.reduce((s, l) => s + depenseDe(l) * partDe(l, k), 0), ent = lignes.reduce((s, l) => s + entreeDe(l) * partDe(l, k), 0);
        const is = lignes.reduce((s, l) => s + gainIs(l) * partDe(l, k), 0);
        const glnAv = lignes.filter(avanceGln).reduce((s, l) => s + depenseDe(l), 0);
        const cats = new Map(); lignes.forEach((l) => { const c = l.categorie || 'Sans catégorie'; const x = cats.get(c) || { dep: 0, is: 0, n: 0 }; x.dep += depenseDe(l) * partDe(l, k); x.is += gainIs(l) * partDe(l, k); x.n += 1; cats.set(c, x); });
        const justifManquants = lignes.filter((l) => /manquant/i.test(l.justificatif)).length;
        return { k, code, nom, lignes, dep, ent, is, glnAv, cats: [...cats.entries()].sort((a, b) => b[1].dep - a[1].dep), justifManquants };
      });
      const sansQui = livre.filter((l) => !quiDe(l).length && !horsTotaux(l));
      // ⚠️ La voiture (BYD ATTO 3) : exception demandee par Nadir le 15/10. Elle
      // est hors du « montant pris » du classeur (amortie, part de l annee
      // seulement) mais c est Manu qui l a prise : on la montre sous lui, en
      // grise, sans toucher au classeur. « Au final, c est comme s il avait
      // pris 30 000 euros de plus que moi. »
      const voitureLignes = livre.filter(voiture);
      const voitureTtc = voitureLignes.reduce((s, l) => s + (l.depense || 0), 0);
      const vTotal = ((c.vehicule && c.vehicule.lignes) || []).find((r) => /^total$/i.test(r[0] || '')) || [];
      const vNet = ((c.vehicule && c.vehicule.lignes) || []).find((r) => /co[ûu]t net/i.test(r[0] || '')) || [];
      const voitureIs = montantFr(vTotal[4]), voiturePartManu = montantFr(vNet.filter(Boolean).pop());
      const estManu = (nom) => /manu/i.test(nom || '');
      const voitureSous = voitureTtc ? `voiture ${eur(voitureTtc)} prise par lui, en plus` : '';
      let enTete = '';
      if (pp) {
        const noms = pp.lignes[0] || [];
        const ligne = (re) => pp.lignes.find((r) => re.test(r[0])) || [];
        const pris = ligne(/^Montant pris/i), net = ligne(/^Co[ûu]t net r[ée]el/i), nbl = ligne(/^Nb de lignes/i), cash = ligne(/^Cash max/i), ecart = ligne(/^[ÉE]cart co[ûu]t net/i);
        enTete = `<div class="bo-kpis">${noms.slice(1).map((nom, j) => { const i = j + 1; return nom ? kpi('fa-user', nom, txt(net[i] || pris[i] || '·'), `coût net réel · montant pris ${txt(pris[i] || '·')}${nbl[i] ? ` · ${txt(nbl[i])} lignes` : ''}${cash[i] ? ` · cash max ${txt(cash[i])}` : ''}${ecart[i] && !/^0+ ?€$/.test(ecart[i].replace(/\s/g, '')) ? ` · écart ${txt(ecart[i])}` : ''}${estManu(nom) && voitureSous ? `<br><span class="bo-grise">+ ${voitureSous}</span>` : ''}`) : ''; }).join('')}</div>
          <div class="bo-grille-3">
            <div class="bo-carte"><h2>Montant pris et coût net réel <small>par personne, d après le classeur</small></h2><div class="bo-graph" style="height:300px"><canvas id="gCptQui"></canvas></div><div class="bo-legende"><span style="--c:${GRIS}">Montant pris (TTC, après GLN)</span><span style="--c:${OR}">Coût net réel (après TVA, IS et GLN)</span></div></div>
            <div class="bo-carte"><h2>${txt(pp.titre)}</h2>${tableBloc(pp, noms)}${pp.notes.map((n) => `<p class="bo-source">${txt(n)}</p>`).join('')}</div>
          </div>`;
      }
      corps = `${enTete || `<div class="bo-kpis">${parQui.map((p) => kpi('fa-user', p.nom, eur(p.dep - p.ent), `${nb(p.lignes.length)} lignes · part des lignes cochées, apports déduits · gain d IS ${eur(p.is)}`)).join('')}</div><div class="bo-carte"><h2>Part de chacun</h2><div class="bo-graph bo-graph--petit"><canvas id="gCptQui"></canvas></div></div>`}
        <div class="bo-carte"><h2>Dépenses par mois et par personne <small>part des lignes cochées, compte courant et voiture exclus</small></h2><div class="bo-graph" style="height:320px"><canvas id="gCptQuiMois"></canvas></div><div class="bo-legende">${QUI.map(([, code, nom], i) => `<span style="--c:${[OR, OR2, ORD, GRIS][i]}">${nom}</span>`).join('')}</div></div>
        <div class="bo-grille-2">${parQui.map((p) => `<div class="bo-carte"><div class="bo-carte__tete"><h2>${p.nom} <small>${eur(p.dep)} de dépenses${p.ent ? ` · ${eur(p.ent)} d apports` : ''}${p.glnAv ? ` · ${eur(p.glnAv)} avancés par GLN` : ''}</small></h2><button type="button" class="bo-btn bo-btn--fantome" data-cpt-voir-qui="${p.k}">Voir ses lignes</button></div>
          <div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Catégorie</th><th class="num">Lignes</th><th class="num">Sa part</th><th class="num">Gain IS</th></tr></thead><tbody>${p.cats.filter(([, v]) => v.dep).slice(0, 8).map(([c, v]) => `<tr><td>${txt(c)}</td><td class="num">${v.n}</td><td class="num">${eur(v.dep)}</td><td class="num">${eur(v.is)}</td></tr>`).join('') || '<tr><td colspan="4" class="bo-vide">Aucune dépense</td></tr>'}${p.k === 'man' && voitureTtc ? `<tr class="bo-ligne--neutre"><td>Voiture BYD ATTO 3, prise par Manu<br><small style="color:var(--text-soft)">hors du montant pris du classeur : amortie sur 5 ans${voiturePartManu ? `, part Manu ${eur(voiturePartManu)} nette d IS` : ''}</small></td><td class="num">${voitureLignes.length}</td><td class="num">${eur(voitureTtc)}</td><td class="num">${voitureIs ? eur(voitureIs) : ''}</td></tr>` : ''}</tbody></table></div>
          ${p.justifManquants ? `<p class="bo-source">${p.justifManquants} justificatif${p.justifManquants > 1 ? 's' : ''} manquant${p.justifManquants > 1 ? 's' : ''} sur ses lignes.</p>` : ''}</div>`).join('')}${sansQui.length ? `<div class="bo-carte"><h2>Personne de coché <small>${nb(sansQui.length)} lignes · ${eur(sansQui.reduce((s, l) => s + depenseDe(l), 0))} de dépenses</small></h2><p class="bo-source">Des lignes sans MAN, NAD, GUI ni SIE : à cocher dans le classeur pour qu elles entrent dans la répartition.</p><button type="button" class="bo-btn bo-btn--fantome" data-cpt-voir-qui="aucun">Voir ces lignes</button></div>` : ''}</div>
        <p class="bo-source">${pp ? 'Les chiffres par personne sont ceux du bloc « PAR PERSONNE / SOCIÉTÉ » du classeur, repris tels quels (lignes cochées, partagées si plusieurs coches, GLN déduit à Manu, apports déduits, voiture et IS selon le classeur). ' : ''}Le détail par catégorie suit les mêmes règles : une ligne cochée pour deux compte moitié chacun, le compte courant et la voiture restent dehors. Le gain d IS d une dépense = sa part HT × ${Math.round(TAUX_IS * 100)} %, estimation maison.</p>`;
    } else if (_cptOnglet === 'mois') {
      corps = `<div class="bo-carte"><h2>Entrées et dépenses par mois</h2><div class="bo-graph" style="height:340px"><canvas id="gCptMois"></canvas></div><div class="bo-legende"><span style="--c:${OR}">Entrées</span><span style="--c:${GRIS}">Dépenses</span><span style="--c:${OR2}">Solde cumulé</span></div></div>`;
    } else if (_cptOnglet === 'categories') {
      const parCat = new Map(); livre.forEach((l) => { const k = l.categorie || 'Sans catégorie'; if (!parCat.has(k)) parCat.set(k, { entrees: 0, depenses: 0, is: 0, n: 0, cc: horsTotaux(l) }); const x = parCat.get(k); x.entrees += l.entree || 0; x.depenses += l.depense || 0; x.is += gainIs(l); x.n += 1; });
      const lignes = [...parCat.entries()].sort((a, b) => (b[1].entrees + b[1].depenses) - (a[1].entrees + a[1].depenses));
      corps = `<div class="bo-grille-2"><div class="bo-carte"><h2>Dépenses par catégorie</h2><div class="bo-graph"><canvas id="gCptCat"></canvas></div></div>
        <div class="bo-carte"><h2>Catégories</h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Catégorie</th><th class="num">Lignes</th><th class="num">Entrées</th><th class="num">Dépenses</th><th class="num">Gain IS</th></tr></thead><tbody>${lignes.map(([k, x]) => `<tr class="${x.cc ? 'bo-ligne--neutre' : ''}"><td>${txt(k)}${x.cc ? '<br><small style="color:var(--text-soft)">hors totaux</small>' : ''}</td><td class="num">${x.n}</td><td class="num" style="color:var(--gold)">${x.entrees ? eur(x.entrees) : ''}</td><td class="num">${x.depenses ? eur(x.depenses) : ''}</td><td class="num">${x.is ? eur(x.is) : ''}</td></tr>`).join('')}</tbody></table></div></div></div>`;
    } else if (_cptOnglet === 'previsionnel') {
      /**
       * ⚠️ LE PREVISIONNEL, C EST LE BLOC « FRAIS FIXES PAR MOIS » DU CLASSEUR
       * (Nadir, 15/10 : « on a a peu pres 800 euros de charges par mois »,
       * le classeur dit 761,30 € de moyenne et 694,65 € prevus). Manu y tient
       * la liste des postes (Qonto, ADALTA, loyer, LearnyBox, Vimeo, Supabase,
       * Claude, ChatGPT...), mois par mois, avec une colonne « Prevu / mois »
       * qu il ajuste a la main. On l affiche tel quel. Ma premiere version
       * projetait toutes les depenses, TVA reversee et commissions comprises.
       */
      const ff = bloc('frais_fixes');
      const moisTous = [...new Set(livre.map((l) => l.date.slice(0, 7)))].sort();
      const moisCourant = new Date().toISOString().slice(0, 7);
      const pleins = moisTous.filter((m) => m < moisCourant).slice(-6);
      const nbMois = pleins.length || 1;
      const entreesMois = livre.filter((l) => !horsTotaux(l) && pleins.includes(l.date.slice(0, 7))).reduce((s, l) => s + entreeDe(l), 0) / nbMois;
      const isLigne = (c.is || []).find((x) => /^IS estimé en cours/i.test(x.libelle || ''));
      const autresCat = new Map();
      const fixe = (l) => !horsTotaux(l) && depenseDe(l) > 0 && /frais fixes/i.test(l.categorie || '');
      livre.filter((l) => !horsTotaux(l) && depenseDe(l) > 0 && !fixe(l)).forEach((l) => { const k = l.categorie || 'Sans catégorie'; const x = autresCat.get(k) || { total: 0, n: 0, six: 0 }; x.total += depenseDe(l); x.n += 1; if (pleins.includes(l.date.slice(0, 7))) x.six += depenseDe(l); autresCat.set(k, x); });
      const autresL = [...autresCat.entries()].sort((a, b) => b[1].total - a[1].total);
      const autresHtml = `<div class="bo-carte"><h2>Les autres charges <small>non récurrentes, pas projetées</small></h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Catégorie</th><th class="num">Lignes</th><th class="num">Depuis le début</th><th class="num">Sur les ${nbMois} derniers mois</th><th class="num">Soit par mois</th></tr></thead><tbody>${autresL.map(([k, x]) => `<tr><td>${txt(k)}</td><td class="num">${x.n}</td><td class="num">${eur(x.total)}</td><td class="num">${eur(x.six)}</td><td class="num">${eur(x.six / nbMois)}</td></tr>`).join('')}</tbody></table></div><p class="bo-source">TVA reversée, commissions, présentiels, achats : elles existent mais ne tombent pas tous les mois. Le prévisionnel ne retient que les frais fixes ; ces montants servent de repère.</p></div>`;
      if (ff) {
        const ent = ff.lignes[0] || [];
        const iMoy = ent.findIndex((h) => /^moy/i.test(h)), iPrevM = ent.findIndex((h) => /pr[ée]vu ?\/ ?mois/i.test(h)), iPrevA = ent.findIndex((h) => /pr[ée]vu ?\/ ?an/i.test(h));
        const iMois = ent.map((h, i) => (i > 0 && (iMoy < 0 || i < iMoy) && /^[a-zéû]+\.? ?\d{2}$/i.test(h) ? i : -1)).filter((i) => i >= 0);
        const total = ff.lignes.find((r) => /^total$/i.test(r[0])) || [];
        const postes = ff.lignes.slice(1).filter((r) => !/^total$/i.test(r[0]));
        const prevM = montantFr(total[iPrevM]), prevA = montantFr(total[iPrevA]), moy = montantFr(total[iMoy]);
        corps = `<div class="bo-kpis">
            ${kpi('fa-calendar-alt', 'Frais fixes prévus par mois', eur(prevM), `colonne « Prévu / mois » du classeur · moyenne réelle ${eur(moy)} sur 12 mois`)}
            ${kpi('fa-calendar', 'Frais fixes prévus sur 12 mois', eur(prevA), `${postes.filter((r) => montantFr(r[iPrevM])).length} poste${postes.filter((r) => montantFr(r[iPrevM])).length > 1 ? 's' : ''} récurrent${postes.filter((r) => montantFr(r[iPrevM])).length > 1 ? 's' : ''}`)}
            ${kpi('fa-arrow-down', 'Entrées moyennes par mois', eur(entreesMois), `${eur(entreesMois * 12)} sur 12 mois au même rythme (${nbMois} derniers mois pleins)`)}
            ${kpi('fa-balance-scale', 'Marge mensuelle sur les frais fixes', eur(entreesMois - prevM), 'entrées moins frais fixes prévus, avant les autres charges et l IS')}
            ${isLigne ? kpi('fa-landmark', 'IS estimé en cours', txt(isLigne.valeur), 'bloc IS du classeur, exercice en cours') : ''}
          </div>
          <div class="bo-grille-3">
            <div class="bo-carte"><h2>Frais fixes par poste <small>${txt(ff.titre)}</small></h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Poste</th><th class="num">${txt(ent[iMoy] || 'Moyenne')}</th><th class="num">${txt(ent[iPrevM] || 'Prévu / mois')}</th><th class="num">${txt(ent[iPrevA] || 'Prévu / an')}</th><th class="num">Gain IS / an</th></tr></thead><tbody>${postes.map((r) => `<tr class="${!montantFr(r[iPrevM]) ? 'bo-ligne--neutre' : ''}"><td><b>${txt(r[0])}</b></td><td class="num">${txt(r[iMoy] || '')}</td><td class="num"><b>${txt(r[iPrevM] || '')}</b></td><td class="num">${txt(r[iPrevA] || '')}</td><td class="num">${montantFr(r[iPrevA]) ? eur(montantFr(r[iPrevA]) / 1.2 * TAUX_IS) : ''}</td></tr>`).join('')}<tr class="bo-ligne--total"><td><b>Total</b></td><td class="num"><b>${txt(total[iMoy] || '')}</b></td><td class="num"><b>${txt(total[iPrevM] || '')}</b></td><td class="num"><b>${txt(total[iPrevA] || '')}</b></td><td class="num"><b>${eur(prevA / 1.2 * TAUX_IS)}</b></td></tr></tbody></table></div>${ff.notes.map((n) => `<p class="bo-source">${txt(n)}</p>`).join('')}</div>
            <div class="bo-carte"><h2>Frais fixes mois par mois <small>réel, d après le classeur</small></h2><div class="bo-graph"><canvas id="gCptPrev"></canvas></div><div class="bo-legende"><span style="--c:${OR}">Frais fixes du mois</span><span style="--c:${OR2}">Prévu / mois</span></div></div>
          </div>
          ${autresHtml}
          <p class="bo-source">Bloc « FRAIS FIXES PAR MOIS » du classeur, repris tel quel : la colonne « Prévu / mois » est celle que Manu ajuste à la main. Le gain d IS suppose une TVA à 20 % récupérable et le taux d IS du classeur (${Math.round(TAUX_IS * 100)} %). Le cabinet reste la référence.</p>`;
        _cptPrevGraph = { labels: iMois.map((i) => ent[i]), valeurs: iMois.map((i) => montantFr(total[i])), prevu: prevM };
      } else {
        // Sans le bloc (classeur remanie) : les lignes « Frais fixes » du grand livre, par fournisseur.
        const fournisseur = (l) => String(l.designation || '').replace(/\(pay[ée] par gln\)/i, '').replace(/\(\s*\d+\s*\/\s*\d+\s*\)/g, '').replace(/\s+/g, ' ').trim().toUpperCase() || 'Sans désignation';
        const parF = new Map();
        livre.filter((l) => fixe(l) && pleins.includes(l.date.slice(0, 7))).forEach((l) => { const k = fournisseur(l); const x = parF.get(k) || { total: 0, n: 0 }; x.total += depenseDe(l); x.n += 1; parF.set(k, x); });
        const fixes = [...parF.entries()].map(([k, x]) => ({ k, mois: x.total / nbMois, an: x.total / nbMois * 12, n: x.n })).sort((a, b) => b.an - a.an);
        const totalMois = fixes.reduce((s, x) => s + x.mois, 0);
        corps = `<div class="bo-kpis">${kpi('fa-calendar-alt', 'Frais fixes par mois', eur(totalMois), `moyenne des ${nbMois} derniers mois pleins, lignes « Frais fixes » du grand livre`)}${kpi('fa-calendar', 'Sur 12 mois', eur(totalMois * 12), `${fixes.length} fournisseurs`)}${kpi('fa-arrow-down', 'Entrées moyennes par mois', eur(entreesMois), '')}</div>
          <div class="bo-carte"><h2>Frais fixes par fournisseur</h2><div class="bo-enveloppe"><table class="bo-table"><thead><tr><th>Fournisseur</th><th class="num">Lignes</th><th class="num">Par mois</th><th class="num">Sur 12 mois</th></tr></thead><tbody>${fixes.map((x) => `<tr><td><b>${txt(x.k)}</b></td><td class="num">${x.n}</td><td class="num">${eur(x.mois)}</td><td class="num"><b>${eur(x.an)}</b></td></tr>`).join('')}</tbody></table></div><p class="bo-source">Le bloc « FRAIS FIXES PAR MOIS » du classeur n a pas été trouvé : estimation depuis le grand livre.</p></div>${autresHtml}`;
        const charges = moisTous.map((m) => livre.filter((l) => fixe(l) && l.date.startsWith(m)).reduce((s, l) => s + depenseDe(l), 0));
        _cptPrevGraph = { labels: moisTous.map(moisFr), valeurs: charges, prevu: totalMois };
      }
    } else if (_cptOnglet === 'projets') {
      const cp = bloc('cout_par_projet');
      const ent = cp.lignes[0] || [];
      const iNet = ent.findIndex((h) => /^net/i.test(h)), iDep = ent.findIndex((h) => /^d[ée]penses/i.test(h)), iEnt = ent.findIndex((h) => /^entr/i.test(h));
      const projets = cp.lignes.slice(1).filter((r) => r[0] && !/^total$/i.test(r[0]));
      _cptProjetsGraph = { labels: projets.map((r) => r[0]), net: projets.map((r) => montantFr(r[iNet])), dep: projets.map((r) => montantFr(r[iDep])), ent: projets.map((r) => montantFr(r[iEnt])) };
      corps = `<div class="bo-kpis">${kpi('fa-map-marker-alt', 'Projets', String(projets.length), 'événements et séminaires suivis dans le classeur')}${kpi('fa-arrow-up', 'Dépenses des projets', eur(projets.reduce((s, r) => s + montantFr(r[iDep]), 0)), 'TTC')}${kpi('fa-balance-scale', 'Net des projets', eur(projets.reduce((s, r) => s + montantFr(r[iNet]), 0)), 'entrées moins dépenses, TVA récupérée comprise')}</div>
        <div class="bo-grille-3"><div class="bo-carte"><h2>Net par projet</h2><div class="bo-graph"><canvas id="gCptProjets"></canvas></div></div><div class="bo-carte"><h2>${txt(cp.titre)}</h2>${tableBloc(cp, ent)}${cp.notes.map((n) => `<p class="bo-source">${txt(n)}</p>`).join('')}</div></div>
        <p class="bo-source">Bloc « COÛT PAR PROJET » du classeur, repris tel quel. Les lignes d un projet se retrouvent dans le grand livre par la colonne Projet (recherche).</p>`;
    } else if (_cptOnglet === 'is') {
      const is = c.is || [];
      corps = `<div class="bo-carte"><h2>IS estimé · exercice en cours</h2><div class="bo-enveloppe"><table class="bo-table"><tbody>${is.filter((x) => !x.note).map((x) => `<tr><td>${txt(x.libelle)}</td><td class="num"><b>${txt(x.valeur)}</b></td></tr>`).join('')}</tbody></table></div>${is.find((x) => x.note) ? `<p class="bo-source">${txt(is.find((x) => x.note).note)}</p>` : ''}<p class="bo-source">Estimation maison du classeur, à valider par le cabinet (ADALTA).</p></div>`;
    } else if (_cptOnglet === 'vehicule') {
      const v = c.vehicule || { lignes: [] };
      const achats = livre.filter(voiture);
      const total = (v.lignes || []).find((r) => /^total$/i.test(r[0] || ''));
      const coutNet = (v.lignes || []).find((r) => /co[ûu]t net/i.test(r[0] || ''));
      corps = `<div class="bo-kpis">
          ${achats.length ? kpi('fa-car', 'Achat', eur(achats.reduce((s, l) => s + (l.depense || 0), 0)), `${achats.map((l) => `${l.date.split('-').reverse().join('/')} ${l.designation}`).join(' · ')}`) : ''}
          ${total ? kpi('fa-chart-line', 'Amortissement total', txt(total[1]), `dont déductible ${txt(total[2])} · IS économisé ${txt(total[4])}`) : ''}
          ${coutNet ? kpi('fa-user', 'Part de Manu', txt(coutNet.filter(Boolean).pop()), 'prix TTC moins l IS économisé par la société') : ''}
        </div>
        <div class="bo-carte"><h2>${txt(v.titre || 'Amortissement véhicule')}</h2><div class="bo-enveloppe"><table class="bo-table"><tbody>${(v.lignes || []).map((r) => `<tr>${r.map((cell, i) => `<td class="${i > 0 && /€|^\d/.test(cell) ? 'num' : ''}">${txt(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="bo-source">La voiture est achetée par la société et amortie dans ses comptes (d où l IS économisé), mais elle reste à la charge de Manu : sa part = le prix TTC moins l IS économisé. Pour cette raison, l achat n entre ni dans les dépenses, ni dans les coachs, ni dans le prévisionnel. Bloc repris tel quel du classeur.</p></div>`;
    } else if (_cptOnglet.startsWith('feuille:')) {
      const gid = _cptOnglet.slice(8);
      const f = autres.find((o) => String(o.gid) === gid);
      const lignes = (f && f.lignes) || [];
      const iEntete = lignes.findIndex((r) => r.filter((x) => String(x || '').trim()).length >= 2);
      const entete = iEntete >= 0 ? lignes[iEntete] : [];
      const corpsL = iEntete >= 0 ? lignes.slice(iEntete + 1).filter((r) => r.some((x) => String(x || '').trim())) : [];
      const large = Math.max(entete.length, ...corpsL.map((r) => r.length));
      corps = `<div class="bo-carte"><h2>${txt(f ? f.titre : '')} <small>${corpsL.length} lignes</small></h2><div class="bo-enveloppe"><table class="bo-table bo-table--compact"><thead><tr>${Array.from({ length: large }, (_, i) => `<th>${txt(entete[i] || '')}</th>`).join('')}</tr></thead><tbody>${corpsL.map((r) => `<tr>${Array.from({ length: large }, (_, i) => `<td class="${/^-?[\d\s ]+,\d{2}\s?€$/.test(String(r[i] || '')) ? 'num' : ''}">${txt(r[i] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="bo-source">Onglet lu tel quel, en lecture seule.</p></div>`;
    }
    z.innerHTML = `
      <div class="bo-carte__tete" style="margin-bottom:14px"><span class="bo-pill bo-pill--ok"><i class="fas fa-lock"></i> Lecture seule</span><span class="bo-pill">${txt(c.maj || 'Synchronisé Qonto')}</span><a class="bo-btn bo-btn--fantome" href="https://docs.google.com/spreadsheets/d/${txt(BUDGET_ID)}/edit" target="_blank" rel="noopener"><i class="fas fa-external-link-alt"></i> Ouvrir le classeur</a></div>
      <div class="bo-kpis">${kpis.map(([ic, k, x, s, cible]) => `<button type="button" class="bo-kpi bo-kpi--btn" data-cpt-carte="${cible}" title="Voir le détail"><div class="bo-kpi__ic"><i class="fas ${ic}"></i></div><div class="bo-kpi__k">${k}</div><div class="bo-kpi__v">${txt(x.valeur)}</div>${s ? `<div class="bo-kpi__s">${s}</div>` : ''}<div class="bo-kpi__fleche"><i class="fas fa-arrow-right"></i></div></button>`).join('')}</div>
      <nav class="am-onglets">${ONGLETS.map(([k, t]) => `<button type="button" data-cpt-onglet="${txt(k)}" aria-selected="${_cptOnglet === k}">${txt(t)}</button>`).join('')}</nav>${corps}
      <p class="bo-source">Source : classeur « ${txt(c.titre)} », ${nb(livre.length)} lignes datées, ${eur(entrees)} d entrées et ${eur(depenses)} de dépenses sur le grand livre. Lu le ${txt(dateFr(c.lu_le, true))}.</p>`;
    if (_cptOnglet === 'mois') {
      const parMois = new Map(); livre.forEach((l) => { const m = l.date.slice(0, 7); if (!parMois.has(m)) parMois.set(m, { e: 0, d: 0 }); const x = parMois.get(m); x.e += entreeDe(l); x.d += depenseDe(l); });
      const mois = [...parMois.keys()].sort(); let cumul = 0; const solde = mois.map((m) => { cumul += parMois.get(m).e - parMois.get(m).d; return Math.round(cumul); });
      graph('gCptMois', { type: 'bar', data: { labels: mois.map(moisFr), datasets: [
        { label: 'Entrées', data: mois.map((m) => Math.round(parMois.get(m).e)), backgroundColor: 'rgba(232,184,75,.75)', borderRadius: 6 },
        { label: 'Dépenses', data: mois.map((m) => Math.round(parMois.get(m).d)), backgroundColor: GRIS, borderRadius: 6 },
        { label: 'Solde cumulé', data: solde, type: 'line', borderColor: OR2, backgroundColor: OR2, tension: .35, pointRadius: 3 },
      ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => ` ${x.dataset.label} : ${eur(x.parsed.y)}` } } }, scales: axes({ ticks: { color: GRIS, callback: (v) => `${Math.round(v / 1000)}k` } }) } });
    }
    if (_cptOnglet === 'previsionnel' && _cptPrevGraph) {
      const g = _cptPrevGraph;
      graph('gCptPrev', { type: 'bar', data: { labels: g.labels, datasets: [{ label: 'Frais fixes du mois', data: g.valeurs.map(Math.round), backgroundColor: 'rgba(232,184,75,.75)', borderRadius: 6 }, { label: 'Prévu / mois', data: g.labels.map(() => Math.round(g.prevu)), type: 'line', borderColor: OR2, borderDash: [6, 4], pointRadius: 0 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => ` ${x.dataset.label} : ${eur(x.parsed.y)}` } } }, scales: axes() } });
    }
    if (_cptOnglet === 'projets' && _cptProjetsGraph) {
      const g = _cptProjetsGraph;
      graph('gCptProjets', { type: 'bar', data: { labels: g.labels, datasets: [{ label: 'Net', data: g.net.map(Math.round), backgroundColor: g.net.map((v) => v >= 0 ? 'rgba(232,184,75,.75)' : GRIS), borderRadius: 6 }] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => ` Net : ${eur(x.parsed.x)}` } } }, scales: { x: { grid: { color: LIGNE }, ticks: { color: GRIS, callback: (v) => `${Math.round(v / 1000)}k` } }, y: { grid: { display: false }, ticks: { color: GRIS } } } } });
    }
    if (_cptOnglet === 'coachs') {
      const mois = [...new Set(livre.map((l) => l.date.slice(0, 7)))].sort();
      const couleursQui = [OR, OR2, ORD, GRIS];
      const partDe = (l, k) => { const n = quiDe(l).length; return l[k] && n ? 1 / n : 0; };
      graph('gCptQuiMois', { type: 'bar', data: { labels: mois.map(moisFr), datasets: QUI.map(([k, code, nom], i) => ({ label: nom, data: mois.map((m) => Math.round(livre.filter((l) => l[k] && l.date.startsWith(m)).reduce((s, l) => s + depenseDe(l) * partDe(l, k), 0))), backgroundColor: couleursQui[i], borderRadius: 4, stack: 'dep' })) }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => ` ${x.dataset.label} : ${eur(x.parsed.y)}` } } }, scales: { x: { stacked: true, grid: { display: false }, ticks: { color: GRIS } }, y: { stacked: true, grid: { color: LIGNE }, ticks: { color: GRIS, callback: (v) => `${Math.round(v / 1000)}k` }, beginAtZero: true } } } });
      const pp = bloc('par_personne');
      if (pp) {
        const noms = (pp.lignes[0] || []).slice(1);
        const ligne = (re) => (pp.lignes.find((r) => re.test(r[0])) || []).slice(1);
        const pris = ligne(/^Montant pris/i).map(montantFr), net = ligne(/^Co[ûu]t net r[ée]el/i).map(montantFr);
        graph('gCptQui', { type: 'bar', data: { labels: noms, datasets: [{ label: 'Montant pris', data: pris.map(Math.round), backgroundColor: GRIS, borderRadius: 6 }, { label: 'Coût net réel', data: net.map(Math.round), backgroundColor: 'rgba(232,184,75,.85)', borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => ` ${x.dataset.label} : ${eur(x.parsed.y)}` } } }, scales: axes({ ticks: { color: GRIS, callback: (v) => `${Math.round(v / 1000)}k` } }) } });
      } else {
        graph('gCptQui', { type: 'doughnut', data: { labels: QUI.map(([, , nom]) => nom), datasets: [{ data: QUI.map(([k]) => Math.round(livre.filter((l) => l[k]).reduce((s, l) => s + (depenseDe(l) - entreeDe(l)) * partDe(l, k), 0))), backgroundColor: couleursQui, borderColor: C().FOND, borderWidth: 2 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '66%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => ` ${x.label} : ${eur(x.parsed)}` } } } } });
      }
    }
    if (_cptOnglet === 'categories') {
      const parCat = new Map(); livre.forEach((l) => { if (!depenseDe(l)) return; const k = l.categorie || 'Sans catégorie'; parCat.set(k, (parCat.get(k) || 0) + depenseDe(l)); });
      const lignes = [...parCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
      graph('gCptCat', { type: 'bar', data: { labels: lignes.map((x) => x[0]), datasets: [{ data: lignes.map((x) => Math.round(x[1])), backgroundColor: 'rgba(232,184,75,.75)', borderRadius: 6 }] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => ` ${eur(x.parsed.x)}` } } }, scales: { x: { grid: { color: LIGNE }, ticks: { color: GRIS, callback: (v) => `${Math.round(v / 1000)}k` } }, y: { grid: { display: false }, ticks: { color: GRIS } } } } });
    }
  };
  const BUDGET_ID = '1NgmzippM7Y6Mv8XxG-XdTm-B8r7wMRf_CNRWgNgvevk';
  let _cptPrevGraph = null, _cptProjetsGraph = null;
  function montantFr(v) { const t = String(v || '').replace(/[\u20ac\s\u00a0\u202f]/g, '').replace(/\./g, '').replace(',', '.').replace(/[\u2212\u2013]/g, '-'); const n = Number(t); return Number.isFinite(n) && t !== '' ? n : 0; }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cpt-onglet], [data-cpt-voir-qui], [data-cpt-carte], [data-cpt-special-off]');
    if (!b) return;
    if (b.dataset.cptVoirQui) { Object.assign(_cptFiltre, { q: '', categorie: '', via: '', mois: '', type: '', special: '' }); _cptFiltre.qui = b.dataset.cptVoirQui; _cptOnglet = 'livre'; }
    else if (b.hasAttribute('data-cpt-special-off')) _cptFiltre.special = '';
    else if (b.dataset.cptCarte) {
      const c = b.dataset.cptCarte;
      if (c === 'mois' || c === 'previsionnel' || c === 'projets') _cptOnglet = c;
      else if (c === 'is_onglet') _cptOnglet = 'is';
      else poserFiltreCarte(c);
    }
    else _cptOnglet = b.dataset.cptOnglet;
    CHARGEURS['ventes/comptabilite']();
    window.scrollTo({ top: 0 });
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('[data-cpt-q]')) { _cptFiltre.q = t.value; clearTimeout(t._m); t._m = setTimeout(() => { const pos = t.selectionStart; CHARGEURS['ventes/comptabilite']().then(() => { const n = document.querySelector('[data-cpt-q]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); }, 250); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-cpt-categorie]')) _cptFiltre.categorie = t.value;
    else if (t.matches('[data-cpt-via]')) _cptFiltre.via = t.value;
    else if (t.matches('[data-cpt-mois]')) _cptFiltre.mois = t.value;
    else if (t.matches('[data-cpt-qui]')) _cptFiltre.qui = t.value;
    else if (t.matches('[data-cpt-type]')) _cptFiltre.type = t.value;
    else return;
    CHARGEURS['ventes/comptabilite']();
  });

  /* ══ LE DEMARRAGE ══════════════════════════════════════════════════════════ */
  async function demarrer() {
    const debut = Date.now();
    while (!window.supabaseClient && Date.now() - debut < 5000) await new Promise((r) => setTimeout(r, 50));
    if (!window.supabaseClient) { location.replace('/index.html'); return; }
    const { data: s } = await cli().auth.getSession();
    if (!s?.session) { location.replace('/index.html'); return; }
    // ⚠️ Le role se lit en base, comme is_coach() : pas d ecran coach sans lui.
    const { data: u } = await cli().from('users').select('role, status, name, email').eq('uuid', s.session.user.id).maybeSingle();
    if (!u || !['coach', 'admin'].includes(u.role) || !['active', 'approved'].includes(u.status)) { location.replace('/index.html'); return; }
    const c = $('boCoach'); if (c) c.textContent = u.name || u.email || '';
    // Les leçons publiées depuis l'écran Formations : sans elles, les totaux d'ici ignoreraient une leçon ajoutée.
    if (window.FormationContenu) { window.FormationContenu.quitter(); await Promise.race([window.FormationContenu.charger(), new Promise((r) => setTimeout(r, 4000))]); }
    $('bo').hidden = false;
    $('boVoile').hidden = true;
    window.addEventListener('hashchange', router);
    $('boBurger').addEventListener('click', () => $('bo').classList.toggle('barre-ouverte'));
    $('boRecharger').addEventListener('click', () => { _cache.clear(); router(); dire('Données relues.'); });
    // Le theme : memorise, et les graphiques se redessinent dans les bonnes couleurs.
    const majTheme = () => { const b = $('boTheme'); if (!b) return; const clair = !sombre(); b.querySelector('i').className = `fas ${clair ? 'fa-moon' : 'fa-sun'}`; b.querySelector('span').textContent = clair ? 'Thème sombre' : 'Thème clair'; };
    majTheme();
    $('boTheme').addEventListener('click', () => {
      document.body.classList.toggle('dark-mode');
      try { localStorage.setItem('t360.backOfficeTheme', sombre() ? 'sombre' : 'clair'); } catch { /* rien */ }
      majTheme();
      router();
    });
    $('boDeconnexion').addEventListener('click', async () => { try { await cli().auth.signOut({ scope: 'local' }); } catch { /* rien */ } location.href = '/index.html'; });
    if (!location.hash) location.hash = '#/accueil';
    await router();
  }
  demarrer().catch((e) => { console.error('[BO] demarrage', e); location.replace('/index.html'); });
})();
