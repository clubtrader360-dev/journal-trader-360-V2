/* ============================================================================
   #33 Dashboard coach AGRÉGÉ — commit 2a (cœur) + 2b-i (5e KPI radar, engrenage
   filtres calendrier $/R/%/Actions-Erreurs + persistance JSONB, 5 KPI mois).
   Lecture seule. Vue SQL coach_daily_aggregate (security_invoker) pour le $ ;
   R/% et T360 via window.getAllStudentsData() (déjà chargé) ; Actions/Erreurs via
   journal_entries (RLS coach). Réutilise computeTotalRR/computeTotalPercent (#78).
   ============================================================================ */
(function () {
  'use strict';

  var calDate = new Date();
  var MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  // qui : 'tous' | 'eleves' | 'coachs' ; comptes : 'tous' | 'demo' | 'challenge' | 'finances' (blocs en haut de page, Manu, 23/12/2026, 18h30)
  var prefs = { showDollar: true, showR: false, showPercent: false, showActionsErrors: true, showStudents: true, qui: 'tous', comptes: 'tous' };
  // Caches construits à chaque loadCoachDashboard (pour re-render rapide au toggle filtre)
  var cache = { dailyDollar: {}, dailyR: {}, dailyPct: {}, dailyActions: {}, dailyErrors: {}, eleves: {} };

  function pnlOf(t) { return parseFloat(t.pnl) || 0; }
  function monthKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function tradeMonthKey(t) { return String(t.trade_date || t.date || '').slice(0, 7); }
  function dateOf(t) { return String(t.trade_date || t.date || '').slice(0, 10); }

  function winRate(trades) {
    if (!trades.length) return 0;
    var denom = trades.length, num = 0;
    trades.forEach(function (t) { var p = pnlOf(t), be = t.is_break_even === true || p === 0; if (be) denom--; else if (p > 0) num++; });
    return denom > 0 ? Math.round((num / denom) * 100) : 0;
  }

  // `suivi` = { entrees, checklists } du membre : la Tenue du journal remplace la Récupération (Manu, 23/12/2026).
  function studentScore(trades, accounts, suivi) {
    var active = (accounts || []).filter(function (a) { return a.active !== false; }), ouverts = {};
    active.forEach(function (a) { ouverts[a.id] = 1; });
    var tenue = window.T360Tenue.calculer(trades.filter(function (t) { return ouverts[t.account_id]; }), suivi), journal = tenue ? tenue.note : null;
    var rows = [];
    active.forEach(function (acc) {
      var at = trades.filter(function (t) { return t.account_id === acc.id; });
      if (!at.length) return;
      var winners = at.filter(function (t) { return pnlOf(t) > 0; });
      var losers = at.filter(function (t) { return pnlOf(t) < 0; });
      var wr = at.length ? (winners.length / at.length) * 100 : 0;
      var gp = winners.reduce(function (s, t) { return s + pnlOf(t); }, 0);
      var gl = Math.abs(losers.reduce(function (s, t) { return s + pnlOf(t); }, 0));
      var pf = gl > 0 ? gp / gl : (gp > 0 ? 3 : 0);
      var pfScore = Math.min(100, (pf / 3) * 100);
      var avgWin = winners.length ? gp / winners.length : 0;
      var avgLoss = losers.length ? gl / losers.length : 0;
      var avgRatio = avgLoss > 0 ? avgWin / avgLoss : (avgWin > 0 ? 2 : 0);
      var avgRatioScore = Math.min(100, (avgRatio / 2) * 100);
      var daily = {};
      at.forEach(function (t) { var d = dateOf(t); if (d) daily[d] = (daily[d] || 0) + pnlOf(t); });
      var profits = Object.keys(daily).map(function (k) { return daily[k]; }).filter(function (p) { return p > 0; });
      var best = profits.length ? Math.max.apply(null, profits) : 0;
      var totDaily = profits.reduce(function (s, p) { return s + p; }, 0);
      var consScore = Math.max(0, 100 - (totDaily > 0 ? (best / totDaily) * 100 : 100));
      var cum = 0, maxP = 0, maxDD = 0;
      at.forEach(function (t) { cum += pnlOf(t); maxP = Math.max(maxP, cum); maxDD = Math.max(maxDD, maxP - cum); });
      var totProfit = Math.abs(cum);
      var ddScore = Math.max(0, 100 - (totProfit > 0 ? (maxDD / totProfit) * 100 : 0));
      var b = { winRate: wr, profitFactor: pfScore, avgRatio: avgRatioScore, consistency: consScore, drawdown: ddScore, journal: journal };
      b.global = window.T360Tenue.score(b);
      rows.push(b);
    });
    if (!rows.length) return null;
    var avg = function (k) { return rows.reduce(function (s, r) { return s + r[k]; }, 0) / rows.length; };
    return { global: avg('global'), components: { winRate: avg('winRate'), profitFactor: avg('profitFactor'), avgRatio: avg('avgRatio'), consistency: avg('consistency'), drawdown: avg('drawdown'), journal: avg('journal') } };
  }
  // #33 commit 4 — réutilisé par la table élèves premium (T360 Score par élève).
  window.coachStudentScore = studentScore;
  /** Journaux et checklists de tout le monde, rangés par membre. null si la lecture échoue. Gardé 5 minutes : changer de
      mois ou ouvrir « Mes Élèves » ne relit pas tous les journaux. */
  var suiviLu = null, suiviLe = 0;
  async function lireSuivi(sb) {
    if (suiviLu && Date.now() - suiviLe < 300000) return suiviLu;
    try {
      var r = await Promise.all([
        toutLire(function (o) { return sb.from('journal_entries').select('id, user_id, entry_date, content, emotion_before, emotion_after, positive_points, errors_committed, image_url', o).order('id', { ascending: true }); }),
        toutLire(function (o) { return sb.from('checklist_validations').select('user_id, validation_date', o).order('validation_date', { ascending: true }).order('user_id', { ascending: true }); })
      ]), m = {};
      r.forEach(function (l, i) { l.forEach(function (x) { (m[x.user_id] = m[x.user_id] || { entrees: [], checklists: [] })[i ? 'checklists' : 'entrees'].push(x); }); });
      suiviLu = m; suiviLe = Date.now();
      return m;
    } catch (e) { console.warn('[COACH-DASH] tenue du journal non lue', e); return null; }
  }
  window.coachLireSuivi = lireSuivi;
  /** Le suivi d un membre : vide s il n a rien rempli, null si on n a pas pu lire. */
  function suiviDe(tous, u) { return tous ? tous[u] || { entrees: [], checklists: [] } : null; }
  window.coachSuiviDe = suiviDe;

  // Radar SVG. opts.mini = true → compact, sans labels.
  function radarSVG(c, opts) {
    opts = opts || {};
    var mini = !!opts.mini;
    var axes = [c.winRate, c.consistency, c.profitFactor, c.drawdown, c.avgRatio, c.journal].map(function (v) { return Math.round(v || 0); });
    var labels = ['Win %', 'Consistency', 'Profit factor', 'Max drawdown', 'Avg win/loss', 'Tenue du journal'];
    var size = mini ? 90 : 300;
    var box = mini ? 220 : 360;
    var cx = box / 2, cy = box / 2, R = mini ? 88 : 100;
    var ang = function (i) { return (-90 + i * 60) * Math.PI / 180; };
    var pt = function (i, val) { return { x: cx + R * (val / 100) * Math.cos(ang(i)), y: cy + R * (val / 100) * Math.sin(ang(i)) }; };
    var color = function (v) { return v >= 80 ? '#10b981' : (v >= 50 ? '#f59e0b' : '#ef4444'); };
    var grid = [25, 50, 75, 100].map(function (lvl) {
      var pts = [0,1,2,3,4,5].map(function (i) { var p = pt(i, lvl); return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
      return '<polygon points="' + pts + '" fill="none" stroke="rgba(212,175,55,' + (0.12 + lvl / 100 * 0.18).toFixed(2) + ')" stroke-width="1"/>';
    }).join('');
    var spokes = [0,1,2,3,4,5].map(function (i) { var p = pt(i, 100); return '<line x1="' + cx + '" y1="' + cy + '" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '" stroke="rgba(212,175,55,0.18)" stroke-width="1"/>'; }).join('');
    var vpts = axes.map(function (v, i) { var p = pt(i, v); return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
    var poly = '<polygon points="' + vpts + '" fill="rgba(212,175,55,0.22)" stroke="#d4af37" stroke-width="2"/>';
    var dots = axes.map(function (v, i) { var p = pt(i, v); return '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (mini ? 2.6 : 3.5) + '" fill="#d4af37"/>'; }).join('');
    var labelTxt = '';
    if (!mini) {
      labelTxt = axes.map(function (v, i) {
        var lp = { x: cx + (R + 34) * Math.cos(ang(i)), y: cy + (R + 34) * Math.sin(ang(i)) };
        var vp = { x: lp.x, y: lp.y - 15 };
        return '<text x="' + lp.x.toFixed(1) + '" y="' + lp.y.toFixed(1) + '" text-anchor="middle" font-size="12" font-weight="700" fill="var(--aube-text-primary,#f4e4c1)" dominant-baseline="middle">' + labels[i] + '</text>'
          + '<text x="' + vp.x.toFixed(1) + '" y="' + vp.y.toFixed(1) + '" text-anchor="middle" font-size="13" font-weight="700" fill="' + color(v) + '" dominant-baseline="middle">' + v + '</text>';
      }).join('');
    }
    return '<svg viewBox="0 0 ' + box + ' ' + box + '" width="' + size + '" height="' + size + '" style="max-width:100%;height:auto;" role="img" aria-label="Radar T360">' + grid + spokes + poly + dots + labelTxt + '</svg>';
  }

  /* ── UNE SEULE SOURCE POUR TOUTE LA PAGE (Manu, 23/12/2026, 18h30) ─────────────
     Les blocs « Membres » et « Comptes » en haut du dashboard pilotent TOUS les chiffres.
     ⛔ Avant : le P&L et le nombre de trades venaient d une vue SQL (élèves + coachs + compte
     de démonstration), le win rate, le score et les graphes des seuls élèves. Deux périmètres
     sur le même écran. Tout part maintenant de `base`, filtré une fois par `selection()`.
     Le compte « Élève Démo » de l équipe n est jamais compté. */
  var ELEVE_DEMO = '885acd22-932f-4ae9-b915-58cb2f700ecc';
  var TYPES = { demo: 'demo', challenge: 'challenge', finances: 'funded' };
  var base = null; // { trades, comptes, membres, journaux, checklists } ; null = pas pu être lu

  async function toutLire(requete) {
    var PAGE = 1000, r = await requete({ count: 'exact' }).range(0, PAGE - 1);
    if (r.error) throw r.error;
    var out = r.data || [], total = r.count, suite = [], de;
    if (total == null) { // sans le total : page après page
      for (de = PAGE; out.length === de; de += PAGE) { r = await requete({}).range(de, de + PAGE - 1); if (r.error) throw r.error; out = out.concat(r.data || []); }
      return out;
    }
    for (de = PAGE; de < total; de += PAGE) suite.push(requete({}).range(de, de + PAGE - 1));
    (await Promise.all(suite)).forEach(function (x) { if (x.error) throw x.error; out = out.concat(x.data || []); });
    return out;
  }
  async function chargerBase(sb, debut, fin) {
    var r = await Promise.all([
      toutLire(function (o) { return sb.from('trades').select('id, user_id, account_id, trade_date, pnl, is_break_even, entry_time, exit_time, stop_loss, take_profit, protections, setup, is_methode, is_hors_methode', o).order('id', { ascending: true }); }),
      toutLire(function (o) { return sb.from('accounts').select('id, user_id, type, active, risk_per_trade, initial_balance', o).order('id', { ascending: true }); }),
      toutLire(function (o) { return sb.from('users').select('uuid, role, status, name, email', o).order('uuid', { ascending: true }); }),
      toutLire(function (o) { return sb.from('journal_entries').select('id, user_id, entry_date, positive_points, errors_committed', o).gte('entry_date', debut).lt('entry_date', fin).order('id', { ascending: true }); }),
      toutLire(function (o) { return sb.from('checklist_validations').select('user_id, validation_date, items_checked, total_items', o).gte('validation_date', debut).lt('validation_date', fin).order('validation_date', { ascending: true }).order('user_id', { ascending: true }); }),
      lireSuivi(sb)
    ]);
    var comptes = {}, membres = {};
    r[1].forEach(function (a) { comptes[a.id] = a; });
    r[2].forEach(function (u) { membres[u.uuid] = u; });
    return { trades: r[0].filter(function (t) { return dateOf(t); }), comptes: comptes, membres: membres, journaux: r[3], checklists: r[4], suivi: r[5] };
  }
  function estEleve(u) { return (base.membres[u] || {}).role === 'student'; }
  function membreGarde(u) {
    var m = base.membres[u];
    if (!m || u === ELEVE_DEMO) return false;
    return prefs.qui === 'eleves' ? m.role === 'student' : prefs.qui === 'coachs' ? m.role !== 'student' : true;
  }
  function compteGarde(a) { return prefs.comptes === 'tous' || !!a && a.type === TYPES[prefs.comptes]; }
  function dollars(v) { return (v >= 0 ? '+$' : '-$') + Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function qui() { return { eleves: 'élèves', coachs: 'coachs' }[prefs.qui] || 'élèves et coachs'; }
  function portee() { return qui() + ({ demo: ', comptes démo', challenge: ', comptes challenge', finances: ', comptes financés' }[prefs.comptes] || ''); }

  function fmtCell(iso) {
    var lines = '';
    if (prefs.showDollar && cache.dailyDollar[iso] != null) {
      var p = cache.dailyDollar[iso].total_pnl;
      lines += '<div class="cell-pnl" style="font-size:0.9rem;">' + (p >= 0 ? '+' : '') + Math.round(p).toLocaleString('fr-FR') + '$</div>';
    }
    if (prefs.showR && cache.dailyR[iso] != null) {
      var r = cache.dailyR[iso]; var rc = r >= 0 ? 'text-green-700' : 'text-red-700';
      lines += '<div class="' + rc + '" style="font-size:0.8rem;font-weight:600;">' + (r > 0 ? '+' : '') + r.toFixed(1) + 'R</div>';
    }
    if (prefs.showPercent && cache.dailyPct[iso] != null) {
      var pc = cache.dailyPct[iso]; var cc = pc >= 0 ? 'text-green-700' : 'text-red-700';
      lines += '<div class="' + cc + '" style="font-size:0.8rem;font-weight:600;">' + (pc > 0 ? '+' : '') + pc.toFixed(2) + '%</div>';
    }
    if (prefs.showActionsErrors) {
      var a = cache.dailyActions[iso] || 0, e = cache.dailyErrors[iso] || 0;
      if (a > 0 || e > 0) {
        lines += '<div style="font-size:10px;margin-top:2px;">';
        if (a > 0) lines += '<span style="color:#10b981;font-weight:600;">✅' + a + '</span> ';
        if (e > 0) lines += '<span style="color:#ef4444;font-weight:600;">❌' + e + '</span>';
        lines += '</div>';
      }
    }
    return lines;
  }

  function renderCalendar() {
    var grid = document.getElementById('globalCalendarGrid');
    var label = document.getElementById('globalCalendarMonthYear');
    if (!grid) return;
    var rappel = document.getElementById('coachCalFiltre');
    if (rappel) { rappel.textContent = portee().charAt(0).toUpperCase() + portee().slice(1); rappel.hidden = prefs.qui === 'tous' && prefs.comptes === 'tous'; }
    if (label) label.textContent = MONTHS_FR[calDate.getMonth()] + ' ' + calDate.getFullYear();
    var y = calDate.getFullYear(), m = calDate.getMonth();
    var firstDow = new Date(y, m, 1).getDay();
    var nbDays = new Date(y, m + 1, 0).getDate();
    var html = '';
    for (var i = 0; i < firstDow; i++) html += '<div></div>';
    for (var d = 1; d <= nbDays; d++) {
      var iso = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      var rec = cache.dailyDollar[iso];
      var cls = 'text-center py-3 rounded';
      var hasTrades = rec && rec.total_trades > 0;
      if (hasTrades) { var p = rec.total_pnl; cls += p > 0 ? ' bg-green-100 text-green-800' : (p < 0 ? ' bg-red-200 text-red-900' : ' bg-gray-100'); }
      else cls += ' text-gray-400';
      var inner = '<div class="font-semibold">' + d + '</div>' + (hasTrades || (cache.dailyActions[iso] || cache.dailyErrors[iso]) ? fmtCell(iso) : '');
      var nbEleves = hasTrades && prefs.showStudents ? cache.eleves[iso] || 0 : 0;
      if (nbEleves) inner += '<div class="coach-cal-students" style="font-size:11px;font-weight:700;">' + nbEleves + ' élève' + (nbEleves > 1 ? 's' : '') + '</div>';
      html += '<div class="' + cls + '">' + inner + '</div>';
    }
    grid.innerHTML = html;
  }

  async function loadPrefs() {
    try {
      var sb = window.supabaseClient, u = window.currentUser && window.currentUser.uuid;
      if (!sb || !u) return;
      var r = await sb.from('user_preferences').select('coach_calendar_display').eq('user_id', u).maybeSingle();
      if (!r.error && r.data && r.data.coach_calendar_display) prefs = Object.assign(prefs, r.data.coach_calendar_display);
    } catch (e) { /* defaults */ }
    ['showDollar', 'showR', 'showPercent', 'showActionsErrors', 'showStudents'].forEach(function (k) {
      var el = document.getElementById('coach' + k.charAt(0).toUpperCase() + k.slice(1));
      if (el) el.checked = !!prefs[k];
    });
    if (['tous', 'eleves', 'coachs'].indexOf(prefs.qui) < 0) prefs.qui = 'tous';
    if (['tous', 'demo', 'challenge', 'finances'].indexOf(prefs.comptes) < 0) prefs.comptes = 'tous';
    majBlocs();
  }

  window.toggleCoachCalendarSettings = function (ev) {
    if (ev) ev.stopPropagation();
    var m = document.getElementById('coachCalendarSettings');
    if (!m) return;
    var open = m.style.display !== 'none';
    m.style.display = open ? 'none' : 'block';
    if (!open) {
      var close = function (e) { if (!e.target.closest('#coachCalendarSettings') && !e.target.closest('[onclick*="toggleCoachCalendarSettings"]')) { m.style.display = 'none'; document.removeEventListener('click', close); } };
      setTimeout(function () { document.addEventListener('click', close); }, 0);
    }
  };

  window.updateCoachCalendarDisplay = async function () {
    prefs.showDollar = !!(document.getElementById('coachShowDollar') || {}).checked;
    prefs.showR = !!(document.getElementById('coachShowR') || {}).checked;
    prefs.showPercent = !!(document.getElementById('coachShowPercent') || {}).checked;
    prefs.showActionsErrors = !!(document.getElementById('coachShowActionsErrors') || {}).checked;
    prefs.showStudents = !!(document.getElementById('coachShowStudents') || {}).checked;
    renderCalendar();
    await garderPrefs();
  };
  async function garderPrefs() {
    try {
      var sb = window.supabaseClient, u = window.currentUser && window.currentUser.uuid;
      if (sb && u) await sb.from('user_preferences').upsert({ user_id: u, coach_calendar_display: prefs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    } catch (e) { console.warn('[COACH-DASH] save prefs', e); }
  }
  /* Les blocs de choix : en haut de la page et dans l engrenage du calendrier, toujours identiques */
  function majBlocs() {
    document.querySelectorAll('.coach-perim [data-qui], .coach-perim [data-comptes]').forEach(function (b) {
      var actif = b.dataset.qui ? prefs.qui === b.dataset.qui : prefs.comptes === b.dataset.comptes;
      b.setAttribute('aria-pressed', actif ? 'true' : 'false');
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.coach-perim button');
    if (!b) return;
    if (b.dataset.qui) prefs.qui = b.dataset.qui; else prefs.comptes = b.dataset.comptes;
    majBlocs();
    if (base) afficher();
    garderPrefs();
  });

  window.loadCoachDashboard = async function () {
    var sb = window.supabaseClient;
    if (!sb) return;
    var alerte = document.getElementById('coachPerimetreErreur');
    try {
      await loadPrefs();
      var suivant = new Date(calDate.getFullYear(), calDate.getMonth() + 1, 1);
      base = null;
      base = await chargerBase(sb, monthKey(calDate) + '-01', monthKey(suivant) + '-01');
      if (alerte) alerte.hidden = true;
      afficher();
    } catch (e) {
      console.error('[COACH-DASH] ❌', e);
      if (alerte) alerte.hidden = false;
    }
    // Réévalue l'état des flèches après CHAQUE rendu : au premier chargement,
    // calDate vaut le mois courant, le bouton › doit donc être désactivé d'emblée.
    if (window.updateCoachCalNavState) window.updateCoachCalNavState();
  };

  /** Recalcule toute la page à partir de `base` et des deux choix. Aucune requête. */
  function afficher() {
    var mKey = monthKey(calDate), auj = new Date(), iso = monthKey(auj) + '-' + String(auj.getDate()).padStart(2, '0');
    cache = { dailyDollar: {}, dailyR: {}, dailyPct: {}, dailyActions: {}, dailyErrors: {}, eleves: {}, scalp: {} };
    var parMembre = {}, vus = {}, duMois = {}, total = 0;
    var m = { net: 0, n: 0, gagnants: 0, perdants: 0, gains: 0, pertes: 0 };

    base.trades.forEach(function (t) {
      var a = base.comptes[t.account_id];
      if (!membreGarde(t.user_id) || !compteGarde(a)) return;
      var d = dateOf(t), p = pnlOf(t), k = d + '|' + t.user_id;
      var j = cache.dailyDollar[d] = cache.dailyDollar[d] || { total_pnl: 0, total_trades: 0 };
      j.total_pnl += p; j.total_trades++; total += p;
      var risque = a ? parseFloat(a.risk_per_trade) || 0 : 0, depart = a ? parseFloat(a.initial_balance) || 0 : 0;
      if (risque > 0) cache.dailyR[d] = (cache.dailyR[d] || 0) + p / risque;
      if (depart > 0) cache.dailyPct[d] = (cache.dailyPct[d] || 0) + (p / depart) * 100;
      if (!vus[k] && estEleve(t.user_id)) { vus[k] = 1; cache.eleves[d] = (cache.eleves[d] || 0) + 1; }
      (parMembre[t.user_id] = parMembre[t.user_id] || []).push(t);
      if (d.slice(0, 7) !== mKey) return;
      (duMois[t.user_id] = duMois[t.user_id] || []).push(t);
      m.net += p; m.n++;
      if (p > 0) { m.gagnants++; m.gains += p; } else if (p < 0) { m.perdants++; m.pertes -= p; }
    });

    // Membres du périmètre, avec leurs trades et leurs comptes filtrés
    var comptesDe = {};
    Object.keys(base.comptes).forEach(function (id) { var a = base.comptes[id]; if (compteGarde(a)) (comptesDe[a.user_id] = comptesDe[a.user_id] || []).push(a); });
    var membres = Object.keys(parMembre).map(function (u) { return { user: base.membres[u], data: { trades: parMembre[u], accounts: comptesDe[u] || [] } }; });

    // Checklists et journaux : pas liés à un compte. Avec un choix de comptes, on garde les membres
    // qui ont tradé ce mois-ci sur ce type de compte.
    var garde = function (u) { return membreGarde(u) && (prefs.comptes === 'tous' || !!duMois[u]); };
    var parJourJournal = {}, parJourChecklist = {}, vuJ = {}, checklists = 0, checklistsAuj = 0;
    base.journaux.forEach(function (e) {
      if (!garde(e.user_id)) return;
      var d = String(e.entry_date).slice(0, 10), k = d + '|' + e.user_id;
      if (Array.isArray(e.positive_points) && e.positive_points.length) cache.dailyActions[d] = (cache.dailyActions[d] || 0) + 1;
      if (Array.isArray(e.positive_points) && e.positive_points.indexOf('Scalper plus') >= 0) cache.scalp[k] = 1; // 23/12 : jamais du surtrading
      if (Array.isArray(e.errors_committed) && e.errors_committed.length) cache.dailyErrors[d] = (cache.dailyErrors[d] || 0) + 1;
      if (!vuJ[k]) { vuJ[k] = 1; parJourJournal[d] = (parJourJournal[d] || 0) + 1; }
    });
    base.checklists.forEach(function (c) {
      if (!garde(c.user_id) || c.items_checked < c.total_items) return;
      var d = String(c.validation_date).slice(0, 10);
      parJourChecklist[d] = (parJourChecklist[d] || 0) + 1; checklists++;
      if (d === iso) checklistsAuj++;
    });

    // Moyennes par membre
    var ids = Object.keys(duMois);
    var wr = ids.length ? Math.round(ids.reduce(function (x, u) { return x + winRate(duMois[u]); }, 0) / ids.length) : 0;
    var comps = null, somme = 0, nbScores = 0, acc = { winRate: 0, profitFactor: 0, avgRatio: 0, consistency: 0, drawdown: 0, journal: 0 };
    membres.forEach(function (x) {
      if (x.user.status !== 'active') return;
      var sc = studentScore(x.data.trades, x.data.accounts, suiviDe(base.suivi, x.user.uuid));
      if (sc) { somme += sc.global; nbScores++; Object.keys(acc).forEach(function (k) { acc[k] += sc.components[k]; }); }
    });
    if (nbScores) { comps = {}; Object.keys(acc).forEach(function (k) { comps[k] = acc[k] / nbScores; }); }

    var set = function (id, val) { var el = document.getElementById(id); if (el) el.textContent = val; };
    var couleur = function (id, v) { var el = document.getElementById(id); if (el) el.style.color = v >= 0 ? '#10b981' : '#ef4444'; };
    document.querySelectorAll('#coachDashboard [data-coach-portee]').forEach(function (el) { el.textContent = portee(); });
    document.querySelectorAll('#coachDashboard [data-coach-qui]').forEach(function (el) { el.textContent = qui(); });

    // Combien ont tradé ce mois sur chaque type de compte (Manu, 23/12 18h44). Suit le choix « Membres », pas le choix
    // « Comptes » : les quatre nombres restent visibles. ⚠️ Un membre peut avoir plusieurs types, la somme dépasse le total.
    var parType = { tous: {}, demo: {}, challenge: {}, finances: {} };
    base.trades.forEach(function (t) {
      if (dateOf(t).slice(0, 7) !== mKey || !membreGarde(t.user_id) || !(prefs.qui === 'coachs' || estEleve(t.user_id))) return;
      parType.tous[t.user_id] = 1;
      var ty = (base.comptes[t.account_id] || {}).type;
      Object.keys(TYPES).forEach(function (k) { if (TYPES[k] === ty) parType[k][t.user_id] = 1; });
    });
    document.querySelectorAll('.coach-perim [data-comptes]').forEach(function (b) {
      var nb = Object.keys(parType[b.dataset.comptes]).length, mot = prefs.qui === 'coachs' ? 'coach' : 'élève';
      b.querySelector('[data-nb]').textContent = nb + ' ' + mot + (nb > 1 ? 's' : '');
    });
    document.querySelectorAll('.coach-perim [data-coach-mois]').forEach(function (el) { el.textContent = 'tradés en ' + MONTHS_FR[calDate.getMonth()].toLowerCase(); });

    // Les 6 chiffres du haut
    var compte = function (u) { return prefs.qui === 'coachs' || estEleve(u); };
    var actifs = ids.filter(compte).length;
    var possibles = Object.keys(base.membres).filter(function (u) {
      if (!membreGarde(u) || !compte(u) || base.membres[u].status !== 'active') return false;
      return prefs.qui === 'coachs' || prefs.comptes !== 'tous' ? !!comptesDe[u] : true;
    }).length;
    var pf = m.pertes > 0 ? (m.gains / m.pertes).toFixed(2) : m.gains > 0 ? '∞' : '0.00';
    set('coachGlobalPnl', dollars(total)); couleur('coachGlobalPnl', total);
    set('coachActifsTitre', prefs.qui === 'coachs' ? 'Coachs actifs' : 'Élèves actifs');
    set('coachActiveStudents', actifs + ' / ' + possibles);
    set('coachChecklists', checklists.toLocaleString('fr-FR'));
    set('coachChecklistsAuj', mKey === monthKey(auj) ? 'dont ' + checklistsAuj + ' aujourd’hui' : '');
    set('coachGlobalWinRate', wr + '%');
    var bar = document.getElementById('coachWinRateBar'); if (bar) bar.style.width = Math.min(100, wr) + '%';
    set('coachProfitFactor', pf);
    set('coachTotalTrades', m.n.toLocaleString('fr-FR'));
    set('coachTotalWins', m.gagnants); set('coachTotalLosses', m.perdants);
    set('coachT360Score', (nbScores ? somme / nbScores : 0).toFixed(1));

    // Les 5 chiffres du mois sous le calendrier
    set('coachMonthNetPnl', m.n ? dollars(m.net) : '—');
    set('coachMonthWinRate', m.n ? wr + '%' : '—');
    set('coachMonthPF', m.n ? pf : '—');
    set('coachMonthTrades', m.n ? m.n.toLocaleString('fr-FR') : '—');
    set('coachMonthAvg', m.n ? dollars(m.net / m.n) : '—');
    renderCalendar();

    var big = document.getElementById('coachT360Radar');
    if (big) big.innerHTML = comps ? radarSVG(comps, { mini: false }) : '<div style="color:var(--aube-text-secondary,rgba(255,255,255,0.6));padding:30px;">Aucune donnée pour ce choix</div>';
    renderSecondary(membres, mKey, comps ? comps.consistency : 0);
    window.renderCoachEngagement(parJourJournal, parJourChecklist);
  }

  // ===== Charts secondaires (Chart.js) + régularité + protections + Points à surveiller =====
  var charts = {};
  function destroyChart(k) { if (charts[k]) { try { charts[k].destroy(); } catch (e) {} charts[k] = null; } }

  // entry_time/exit_time sont des TIMESTAMP ("YYYY-MM-DDTHH:MM:SS") en DB → extraire "HH:MM:SS".
  function timeStr(v) { v = String(v || ''); if (v.indexOf('T') >= 0) v = v.split('T')[1]; return v; }
  function hourOf(t) { var s = timeStr(t.entry_time); return s ? parseInt(s.split(':')[0], 10) : NaN; }
  function durationMin(t) {
    var e = timeStr(t.entry_time), x = timeStr(t.exit_time); if (!e || !x) return null;
    var ep = e.split(':'), xp = x.split(':');
    var d = ((parseInt(xp[0]) || 0) * 60 + (parseInt(xp[1]) || 0)) - ((parseInt(ep[0]) || 0) * 60 + (parseInt(ep[1]) || 0));
    if (d < 0) d += 1440; return d;
  }
  function dirOf(t) { return String(t.direction || t.trade_type || '').toUpperCase(); }

  function renderSecondary(students, mKey, avgConsistencyScore) {
    var allTrades = [];
    students.forEach(function (s) { ((s.data && s.data.trades) || []).forEach(function (t) { allTrades.push(t); }); });

    // 1) Régularité (concentration moyenne = 100 - score moyen ; plus bas = mieux)
    var ratio = Math.max(0, Math.round(100 - (avgConsistencyScore || 0)));
    var rEl = document.getElementById('globalConsistencyRatio'); if (rEl) rEl.textContent = ratio + '%';
    var bar = document.getElementById('globalConsistencyBar'); if (bar) bar.style.width = Math.min(100, ratio) + '%';
    var lbl = document.getElementById('globalConsistencyLabel'), desc = document.getElementById('globalConsistencyDesc');
    if (lbl && desc) {
      if (ratio <= 40) { lbl.textContent = 'Excellent'; desc.textContent = 'Profits bien répartis'; }
      else if (ratio <= 60) { lbl.textContent = 'Correct'; desc.textContent = 'Régularité moyenne'; }
      else { lbl.textContent = 'À surveiller'; desc.textContent = 'Profits trop concentrés sur peu de jours'; }
    }

    if (!window.Chart) return;
    var axisColor = 'rgba(244,228,193,0.7)', gridColor = 'rgba(255,255,255,0.06)';

    // 2) Performance par Heure (BAR, P&L TOTAL par heure) — FIX A
    var hLabels = [], hTotals = [], hCounts = [];
    for (var hh = 0; hh <= 23; hh++) {
      var arr = allTrades.filter(function (t) { return hourOf(t) === hh; });
      hLabels.push(hh + 'h'); hCounts.push(arr.length);
      hTotals.push(Math.round(arr.reduce(function (a, t) { return a + (parseFloat(t.pnl) || 0); }, 0)));
    }
    var hc = document.getElementById('globalHourlyChart');
    if (hc) {
      destroyChart('hourly');
      charts.hourly = new Chart(hc.getContext('2d'), {
        type: 'bar',
        data: { labels: hLabels, datasets: [{ data: hTotals, backgroundColor: hTotals.map(function (v) { return v >= 0 ? '#10b98188' : '#ef444488'; }), borderColor: hTotals.map(function (v) { return v >= 0 ? '#10b981' : '#ef4444'; }), borderWidth: 1 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false },
            tooltip: { callbacks: { label: function (ctx) { var v = ctx.parsed.y; return 'P&L total : ' + (v >= 0 ? '+' : '') + v.toLocaleString('fr-FR') + ' $ · ' + (hCounts[ctx.dataIndex] || 0) + ' trades'; } } } },
          scales: { x: { title: { display: true, text: 'Heure', color: axisColor }, ticks: { color: axisColor }, grid: { color: gridColor } },
                    y: { title: { display: true, text: 'P&L total ($)', color: axisColor }, ticks: { color: axisColor }, grid: { color: gridColor } } } }
      });
    }

    // 3) Performance par Durée (bar par bucket)
    var buckets = [{ l: '<15min', min: 0, max: 15 }, { l: '15-60', min: 15, max: 60 }, { l: '1-4h', min: 60, max: 240 }, { l: '>4h', min: 240, max: 1e9 }];
    var bvals = buckets.map(function (b) {
      var arr = allTrades.filter(function (t) { var d = durationMin(t); return d != null && d >= b.min && d < b.max; }).map(function (t) { return parseFloat(t.pnl) || 0; });
      return Math.round(arr.reduce(function (a, c) { return a + c; }, 0)); // FIX C : P&L TOTAL par bucket
    });
    var dc = document.getElementById('globalDurationChart');
    if (dc) {
      destroyChart('duration');
      charts.duration = new Chart(dc.getContext('2d'), {
        type: 'bar',
        data: { labels: buckets.map(function (b) { return b.l; }), datasets: [{ data: bvals, backgroundColor: bvals.map(function (v) { return v >= 0 ? '#10b98188' : '#ef444488'; }), borderColor: bvals.map(function (v) { return v >= 0 ? '#10b981' : '#ef4444'; }), borderWidth: 1 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
          scales: { x: { ticks: { color: axisColor }, grid: { color: gridColor } }, y: { title: { display: true, text: 'P&L total ($)', color: axisColor }, ticks: { color: axisColor }, grid: { color: gridColor } } } }
      });
    }

    // 4) P&L cumulé (line) — depuis l'agrégat journalier trié
    var days = Object.keys(cache.dailyDollar).sort();
    var cum = 0; var cumData = days.map(function (d) { cum += parseFloat(cache.dailyDollar[d].total_pnl) || 0; return cum; });
    var ddc = document.getElementById('globalDrawdownChart');
    if (ddc) {
      destroyChart('drawdown');
      charts.drawdown = new Chart(ddc.getContext('2d'), {
        type: 'line',
        data: { labels: days, datasets: [{ data: cumData, borderColor: '#d4af37', backgroundColor: 'rgba(212,175,55,0.12)', fill: true, tension: 0.25, pointRadius: 0, borderWidth: 2 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
          scales: { x: { ticks: { display: false }, grid: { display: false } }, y: { title: { display: true, text: 'P&L cumulé ($)', color: axisColor }, ticks: { color: axisColor }, grid: { color: gridColor } } } }
      });
    }

    function pctRow(label, v) { return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;"><span>' + label + '</span><span style="font-weight:700;color:var(--color-gold,#d4af37);">' + v + '%</span></div><div style="height:6px;background:rgba(255,255,255,0.08);border-radius:3px;overflow:hidden;margin-bottom:4px;"><div style="height:100%;width:' + v + '%;background:#d4af37;"></div></div>'; }
    function parseProt(t) { var p = t.protections; if (!p) return []; if (Array.isArray(p)) return p; try { var a = JSON.parse(p); return Array.isArray(a) ? a : []; } catch (e) { return String(p).split(',').map(function (s) { return s.trim(); }).filter(Boolean); } }

    // 5a) Discipline de sortie (% SL / TP / protections cochées) — all-time. Hit-rate SL vs TP = Phase 2 (pas d'exit_reason).
    var disc = document.getElementById('globalDisciplineContainer');
    if (disc) {
      var n = allTrades.length || 1;
      var slPct = Math.round(allTrades.filter(function (t) { return t.stop_loss != null && t.stop_loss !== ''; }).length / n * 100);
      var tpPct = Math.round(allTrades.filter(function (t) { return t.take_profit != null && t.take_profit !== ''; }).length / n * 100);
      var protPct = Math.round(allTrades.filter(function (t) { return parseProt(t).length > 0; }).length / n * 100);
      disc.innerHTML = pctRow('Trades avec Stop Loss placé', slPct) + pctRow('Trades avec Take Profit placé', tpPct) + pctRow('Trades avec protections renseignées', protPct)
        + '<div style="font-size:11px;color:var(--aube-text-secondary,rgba(255,255,255,0.55));font-style:italic;margin-top:6px;">Hit-rate SL vs TP : Phase 2 (nécessite exit_reason).</div>';
    }

    // 5b) Analyse des Protections — répartition des types réels (parse trades.protections JSON, mois affiché)
    var pt = document.getElementById('globalProtTypesContainer');
    if (pt) {
      var monthTrades = allTrades.filter(function (t) { return String(t.trade_date || t.date || '').slice(0, 7) === mKey; });
      var typeCount = {}, withProt = 0;
      monthTrades.forEach(function (t) { var arr = parseProt(t); if (arr.length) withProt++; arr.forEach(function (x) { typeCount[x] = (typeCount[x] || 0) + 1; }); });
      var entries = Object.keys(typeCount).map(function (k) { return [k, typeCount[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
      if (entries.length && withProt > 0) {
        pt.innerHTML = entries.map(function (e) { return pctRow(e[0], Math.round(e[1] / withProt * 100)); }).join('')
          + '<div style="font-size:11px;color:var(--aube-text-secondary,rgba(255,255,255,0.55));margin-top:4px;">% des trades protégés (' + withProt + ') utilisant ce type.</div>';
      } else {
        pt.innerHTML = '<div class="text-center text-gray-500 py-6 text-sm">Aucune protection renseignée ce mois</div>';
      }
    }

    // 6) Points à surveiller agrégés (communauté, mois affiché) + cache élèves concernés (drill-down FIX F)
    alertCache = { surtrading: [], revenge: [], streak: [], late: [] };
    students.forEach(function (s) {
      var name = (s.user && (s.user.name || s.user.email)) || 'Élève';
      var trades = ((s.data && s.data.trades) || []).filter(function (t) { return String(t.trade_date || t.date || '').slice(0, 7) === mKey; });
      if (!trades.length) return;
      var monthPnl = trades.reduce(function (a, t) { return a + (parseFloat(t.pnl) || 0); }, 0);
      var byDay = {}; trades.forEach(function (t) { var d = String(t.trade_date || t.date).slice(0, 10); (byDay[d] = byDay[d] || []).push(t); });
      var overDays = Object.keys(byDay).filter(function (d) { return byDay[d].length > 4 && !(cache.scalp && cache.scalp[d + '|' + (s.user && s.user.uuid)]); });
      if (overDays.length >= 1) alertCache.surtrading.push({ name: name, pnl: monthPnl, n: overDays.length, unit: 'journée(s) >4 trades' });
      var sorted = trades.slice().sort(function (a, b) { return (String(a.trade_date) + (a.entry_time || '')).localeCompare(String(b.trade_date) + (b.entry_time || '')); });
      var lossesArr = sorted.filter(function (t) { return (parseFloat(t.pnl) || 0) < 0; });
      var avgLoss = lossesArr.length ? lossesArr.reduce(function (a, t) { return a + Math.abs(parseFloat(t.pnl) || 0); }, 0) / lossesArr.length : 0;
      var revN = 0, cur = 0, maxStreak = 0;
      for (var i = 0; i < sorted.length; i++) {
        var p = parseFloat(sorted[i].pnl) || 0;
        if (p < 0) { cur++; maxStreak = Math.max(maxStreak, cur); } else cur = 0;
        if (i < sorted.length - 1 && avgLoss > 0 && p < 0 && Math.abs(p) > avgLoss * 1.5) {
          var nx = sorted[i + 1];
          if (String(sorted[i].trade_date).slice(0,10) === String(nx.trade_date).slice(0,10) && sorted[i].exit_time && nx.entry_time) {
            var ex = timeStr(sorted[i].exit_time).split(':'), en = timeStr(nx.entry_time).split(':');
            var gapM = ((parseInt(en[0]) || 0) * 60 + (parseInt(en[1]) || 0)) - ((parseInt(ex[0]) || 0) * 60 + (parseInt(ex[1]) || 0));
            if (gapM >= 0 && gapM <= 5) revN++;
          }
        }
      }
      if (revN > 0) alertCache.revenge.push({ name: name, pnl: monthPnl, n: revN, unit: 'ré-entrée(s) <5min' });
      if (maxStreak >= 5) alertCache.streak.push({ name: name, pnl: monthPnl, n: maxStreak, unit: 'pertes consécutives' });
      var lateN = trades.filter(function (t) { var h = hourOf(t); return isFinite(h) && h >= 17; }).length;
      if (lateN >= 3) alertCache.late.push({ name: name, pnl: monthPnl, n: lateN, unit: 'trades ≥17h' });
    });
    alertMeta = {
      surtrading: { sev: '#ef4444', icon: '🔥', title: 'Surtrading', crit: 'Au moins une journée avec plus de 4 trades.' },
      revenge: { sev: '#ef4444', icon: '😡', title: 'Revenge trading', crit: 'Ré-entrée moins de 5 min après une perte supérieure au R habituel.' },
      streak: { sev: '#f59e0b', icon: '🔻', title: 'Séries de pertes', crit: '5 pertes consécutives ou plus.' },
      late: { sev: '#f59e0b', icon: '🌙', title: 'Sessions tardives', crit: 'Au moins 3 trades pris après 17h.' }
    };
    // Expose la data des alertes sur window (zéro ambiguïté de scope pour le handler)
    window.__coachAlerts = { cache: alertCache, meta: alertMeta };
    var order = ['surtrading', 'revenge', 'streak', 'late'];
    var banner = document.getElementById('coachWarningsBanner'), cont = document.getElementById('coachWarningsContainer');
    if (banner && cont) {
      var shown = order.filter(function (k) { return alertCache[k].length > 0; });
      if (shown.length) {
        banner.style.display = 'block';
        cont.innerHTML = shown.map(function (k) {
          var m = alertMeta[k];
          return '<div class="clickable" data-alert="' + k + '" onclick="window.openCoachAlertDetail(\'' + k + '\')" style="background:rgba(255,255,255,0.04);border-left:4px solid ' + m.sev + ';border-radius:8px;padding:12px 16px;display:flex;align-items:center;gap:12px;">'
            + '<span style="font-size:20px;pointer-events:none;">' + m.icon + '</span><span style="font-weight:500;flex:1;pointer-events:none;">' + alertCache[k].length + ' membre(s) — ' + m.title + ' ce mois</span>'
            + '<span style="color:var(--color-gold,#d4af37);font-size:12px;pointer-events:none;">détail ›</span></div>';
        }).join('');
      } else { banner.style.display = 'none'; }
    }
  }

  // FIX F — modale drill-down d'une alerte
  var alertCache = {}, alertMeta = {};
  window.openCoachAlertDetail = function (key) {
    var data = window.__coachAlerts || { cache: alertCache, meta: alertMeta };
    var m = data.meta[key], list = data.cache[key] || [];
    var modal = document.getElementById('alertDetailModal');
    if (!modal || !m) return;
    document.getElementById('alertDetailTitle').textContent = m.title + ' — ' + (list.length) + ' membre(s)';
    document.getElementById('alertDetailDesc').textContent = m.crit;
    var fmt$ = function (v) { return (v >= 0 ? '+$' : '-$') + Math.abs(v).toLocaleString('fr-FR', { maximumFractionDigits: 0 }); };
    var rows = list.slice().sort(function (a, b) { return b.n - a.n; }).map(function (e) {
      var pc = e.pnl >= 0 ? '#10b981' : '#ef4444';
      return '<div style="display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid rgba(212,175,55,0.12);">'
        + '<span style="flex:1;font-weight:600;">' + e.name + '</span>'
        + '<span style="font-family:\'JetBrains Mono\',monospace;color:' + pc + ';min-width:90px;text-align:right;">' + fmt$(e.pnl) + '</span>'
        + '<span style="min-width:130px;text-align:right;color:var(--aube-text-secondary,rgba(255,255,255,0.6));font-size:12px;">' + e.n + ' ' + e.unit + '</span>'
        + '<button class="trader-btn-secondary" disabled title="Bientôt (#80 impersonation coach)" style="opacity:0.4;cursor:not-allowed;font-size:11px;padding:4px 8px;">Voir journal</button></div>';
    }).join('');
    document.getElementById('alertDetailList').innerHTML = rows || '<div style="padding:20px;text-align:center;color:var(--aube-text-secondary,rgba(255,255,255,0.6));">Aucun élève</div>';
    // Portal défensif : on garantit que la modale est enfant direct de <body> (future-proof
    // si un refactor la déplaçait sous un conteneur à stacking context). Idempotent.
    if (modal.parentElement !== document.body) document.body.appendChild(modal);
    modal.style.display = 'block';
    modal.style.visibility = 'visible'; // visibility est héritée → on la force (cf 2b-ix)
    modal.setAttribute('aria-hidden', 'false');
  };
  window.closeAlertDetailModal = function () { var m = document.getElementById('alertDetailModal'); if (m) { m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); } };

  // FIX E — délégation de clic (robuste vs re-render) : ouvre la modale au clic sur un item alerte
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('#coachWarningsContainer [data-alert]') : null;
    if (el) window.openCoachAlertDetail(el.getAttribute('data-alert'));
  });

  // FIX G — card "Engagement quotidien" (checklist + journal par jour du mois)
  // dailyEngage : { 'YYYY-MM-DD': { checklist: Set, journal: Set } } construit depuis journal_entries.
  window.renderCoachEngagement = function (dailyJournal, dailyChecklist) {
    if (!window.Chart) return;
    dailyChecklist = dailyChecklist || {};
    var y = calDate.getFullYear(), m = calDate.getMonth();
    var nbDays = new Date(y, m + 1, 0).getDate();
    var labels = [], jr = [], cl = [];
    for (var d = 1; d <= nbDays; d++) {
      var iso = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      labels.push(String(d));
      jr.push(dailyJournal[iso] || 0);
      cl.push(dailyChecklist[iso] || 0);
    }
    var c = document.getElementById('coachEngagementChart');
    if (!c) return;
    destroyChart('engage');
    var axisColor = 'rgba(244,228,193,0.7)', gridColor = 'rgba(255,255,255,0.06)';
    // Checklist (or) = vrai critère : clic "Valider la checklist" persisté en base
    // (table checklist_validations, #33). Journal (bleu) = élèves ayant rempli leur journal.
    charts.engage = new Chart(c.getContext('2d'), {
      type: 'bar',
      data: { labels: labels, datasets: [
        { label: 'Checklist validée', data: cl, backgroundColor: '#d4af3799', borderColor: '#d4af37', borderWidth: 1 },
        { label: 'Journal rempli', data: jr, backgroundColor: '#3b82f699', borderColor: '#3b82f6', borderWidth: 1 }
      ] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: true, labels: { color: axisColor } },
          tooltip: { callbacks: { title: function (it) { return 'Jour ' + it[0].label; }, label: function (ctx) { return ctx.dataset.label + ' : ' + ctx.parsed.y + ' membre(s)'; } } } },
        scales: { x: { ticks: { color: axisColor, maxRotation: 0, autoSkip: true }, grid: { display: false } },
                  y: { beginAtZero: true, title: { display: true, text: "Nb de membres", color: axisColor }, ticks: { color: axisColor, precision: 0 }, grid: { color: gridColor } } } }
    });
  };

  /* ==========================================================================
     NAVIGATION MENSUELLE DU CALENDRIER COACH
     --------------------------------------------------------------------------
     Deux implémentations du calendrier coach coexistent et écrivent dans les
     MÊMES éléments DOM (globalCalendarMonthYear, globalCalendarGrid) :
       - /coach-dashboard.js  : état globalCalendarMonth/Year, rendu par
                                updateGlobalCalendar(). Définit previous/nextGlobalMonth.
       - ce fichier           : état calDate, rendu par renderCalendar(), données
                                par loadCoachDashboard(). C'est LUI qui produit le
                                calendrier réellement affiché (P&L, R, %, actions,
                                erreurs, engagement).
     Les boutons pilotaient donc l'ancien calendrier, invisible : calDate n'était
     jamais modifié, d'où l'impression que les flèches ne font rien.

     On réassigne ici window.previous/nextGlobalMonth. L'ordre d'exécution est
     VÉRIFIÉ, pas supposé : les deux fichiers sont des IIFE de premier niveau sans
     DOMContentLoaded ; /coach-dashboard.js est chargé sans defer (index.html
     l.2205) donc pendant le parsing, celui-ci avec defer (l.16330) donc après.
     Nos assignations écrasent bien les siennes. Si l'ancien fichier passait un
     jour ses exports dans un DOMContentLoaded, l'ordre s'inverserait — les scripts
     defer s'exécutant AVANT cet événement.
     ========================================================================== */

  // Rechargement en cours : garde anti-clics multiples. loadCoachDashboard()
  // refait toutes les requêtes ; empiler les appels produirait des rendus
  // concurrents dont le dernier arrivé ne serait pas forcément le dernier demandé.
  var calNavBusy = false;

  function sameMonth(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
  }

  // Le mois courant est la borne haute : un mois futur serait nécessairement vide
  // et passerait pour un bug.
  function isCurrentMonth() {
    return sameMonth(calDate, new Date());
  }

  function setCalNavState(busy) {
    var prev = document.getElementById('coachCalPrev');
    var next = document.getElementById('coachCalNext');
    var grid = document.getElementById('globalCalendarGrid');
    var label = document.getElementById('globalCalendarMonthYear');

    // Grille atténuée pendant le rechargement : sans ce retour, un clic donne
    // l'impression que rien ne se passe — précisément le défaut corrigé ici.
    if (grid) {
      grid.style.transition = 'opacity .15s';
      grid.style.opacity = busy ? '0.45' : '';
      grid.style.pointerEvents = busy ? 'none' : '';
    }
    if (label) label.style.opacity = busy ? '0.5' : '';

    var atCurrent = isCurrentMonth();
    if (prev) {
      prev.disabled = busy;
      prev.style.opacity = busy ? '0.4' : '';
      prev.style.cursor = busy ? 'not-allowed' : '';
    }
    if (next) {
      // Désactivé si on recharge OU si on est déjà sur le mois courant.
      var lock = busy || atCurrent;
      next.disabled = lock;
      next.style.opacity = lock ? '0.35' : '';
      next.style.cursor = lock ? 'not-allowed' : '';
      next.title = atCurrent ? 'Mois courant — pas de navigation vers le futur' : '';
    }
  }
  // Exposé : l'état du bouton › doit être réévalué après chaque rendu.
  window.updateCoachCalNavState = function () { setCalNavState(false); };

  // delta : -1 (mois précédent) | +1 (mois suivant).
  // new Date(année, mois ± 1, 1) plutôt que setMonth() sur l'objet existant :
  // partir du 1er évite les débordements (31 janvier + 1 mois → 3 mars).
  // Le passage d'année est géré nativement (mois -1 → décembre de l'an passé).
  async function shiftMonth(delta) {
    if (calNavBusy) return;                       // clics multiples ignorés
    if (delta > 0 && isCurrentMonth()) return;    // borne haute : pas de futur

    var target = new Date(calDate.getFullYear(), calDate.getMonth() + delta, 1);
    // Ceinture : même si l'appel venait d'ailleurs que du bouton.
    if (target > new Date(new Date().getFullYear(), new Date().getMonth(), 1)) return;

    calNavBusy = true;
    calDate = target;
    setCalNavState(true);
    try {
      // loadCoachDashboard() et non renderCalendar() seul : les données
      // (dailyDollar, dailyR, dailyPct, dailyActions, dailyErrors, dailyJournal,
      // dailyChecklist) sont scopées au mois via mKey et doivent être rechargées.
      await window.loadCoachDashboard();
    } catch (e) {
      console.error('[COACH CAL] Rechargement du mois échoué:', e);
    } finally {
      calNavBusy = false;
      setCalNavState(false);
    }
  }

  window.previousGlobalMonth = function () { return shiftMonth(-1); };
  window.nextGlobalMonth = function () { return shiftMonth(1); };
})();
