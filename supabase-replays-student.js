/**
 * =================================================================
 * JOURNAL TRADER 360 - REPLAYS MODULE ÉLÈVE (#42)
 * Version: 1.0.0
 * Description: Calendrier mensuel + modal vidéos du jour (côté élève)
 * =================================================================
 */

(() => {
    console.log('[REPLAYS-STUDENT] Chargement supabase-replays-student.js...');

    const supabase = window.supabaseClient || window.supabase;

    if (!supabase) {
        console.error('[REPLAYS-STUDENT] ❌ window.supabaseClient manquant');
        throw new Error('supabaseClient manquant');
    }

    const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin',
                       'Juillet','Août','Septembre','Octobre','Novembre','Décembre'];

    let currentReplayYear  = new Date().getFullYear();
    let currentReplayMonth = new Date().getMonth(); // 0-indexed

    const _replayCacheById = {};

    // 02/01/2027 : image de secours quand la vidéo n'est plus sur Vimeo.
    const IMAGE_SEANCE = '/assets/replay-seance.jpg';

    let _activePlayer    = null;
    let _demande         = 0;   // la dernière ouverture demandée, pour ignorer une réponse arrivée trop tard
    let _activeReplayId  = null;
    let _lastUpsertTime  = 0;

    // ===== ENTRY POINT =====

    async function loadStudentReplays() {
        currentReplayYear  = new Date().getFullYear();
        currentReplayMonth = new Date().getMonth();
        await renderReplayCalendar(currentReplayYear, currentReplayMonth);
    }

    // ===== NAVIGATION MOIS =====

    async function changeReplayMonth(delta) {
        currentReplayMonth += delta;
        if (currentReplayMonth > 11) { currentReplayMonth = 0;  currentReplayYear++; }
        if (currentReplayMonth < 0)  { currentReplayMonth = 11; currentReplayYear--; }
        await renderReplayCalendar(currentReplayYear, currentReplayMonth);
    }

    // ===== CALENDRIER =====
    // 16/12/2026 (Manu) : lundi → vendredi par défaut ; samedi et dimanche en option (roue), retenus sur l'appareil.
    const JOURS_COURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
    function weekend() {
        let w = { sat: false, sun: false };
        try { w = { ...w, ...(JSON.parse(localStorage.getItem('replayWeekend') || '{}')) }; } catch (e) { /* défaut */ }
        return w;
    }
    function joursAffiches() { const w = weekend(); return [0, 1, 2, 3, 4].concat(w.sat ? [5] : [], w.sun ? [6] : []); }
    const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    /** Les semaines (lundi) qui touchent le mois. */
    function semainesDuMois(year, month) {
        const premier = new Date(year, month, 1, 12);
        const lundi = new Date(premier); lundi.setDate(premier.getDate() - ((premier.getDay() + 6) % 7));
        const dernier = new Date(year, month + 1, 0, 12);
        const res = [];
        for (let l = new Date(lundi); l <= dernier; l.setDate(l.getDate() + 7)) res.push(new Date(l));
        return res;
    }

    function buildCalendarSkeleton(year, month) {
        const grid = document.getElementById('replayCalendarGrid');
        const tete = document.getElementById('replayCalendarHeader');
        if (!grid) return;
        const jours = joursAffiches();
        // 16/12 (Manu) : comme le tableau de bord, une colonne Semaine à droite des jours.
        const cols = `repeat(${jours.length + 1}, minmax(0, 1fr))`;
        grid.style.gridTemplateColumns = cols;
        if (tete) { tete.style.gridTemplateColumns = cols; tete.innerHTML = jours.map((j) => `<div>${JOURS_COURTS[j]}</div>`).join('') + '<div class="rp-col-sem">Semaine</div>'; }
        const todayStr = isoLocal(new Date());
        let html = '';
        semainesDuMois(year, month).forEach((lundi, i) => {
            jours.forEach((j) => {
                const d = new Date(lundi); d.setDate(lundi.getDate() + j);
                const dateStr = isoLocal(d);
                const hors = d.getMonth() !== month;
                html += `<div class="rp-jour${hors ? ' est-hors' : ''}${dateStr === todayStr ? ' est-auj' : ''}" ${hors ? '' : `data-replay-date="${dateStr}"`}><div class="rp-jour__n">${d.getDate()}</div></div>`;
            });
            html += `<div class="rp-sem est-vide" data-replay-sem="${i}"><div class="rp-sem__t">Semaine ${i + 1}</div><div class="rp-sem__v">0</div></div>`;
        });
        grid.innerHTML = html;
    }

    function markCellsWithReplays(byDate) {
        Object.entries(byDate).forEach(([dateStr, items]) => {
            const cell = document.querySelector(`#replayCalendarGrid [data-replay-date="${dateStr}"]`);
            if (!cell) return;
            const count = items.length;
            const vus = items.filter((x) => x.view && x.view.completed).length;
            cell.classList.add('a-replay');
            cell.setAttribute('role', 'button');
            cell.setAttribute('tabindex', '0');
            cell.setAttribute('aria-label', `${count} ${count === 1 ? 'replay' : 'replays'} le ${dateStr.split('-').reverse().join('/')}`);
            cell.onclick = () => openReplayDayModal(dateStr);
            cell.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReplayDayModal(dateStr); } };
            cell.innerHTML = `<div class="rp-jour__n">${parseInt(dateStr.split('-')[2], 10)}</div>
                <div class="rp-jour__c"><b>${count}</b><span>${count === 1 ? 'replay' : 'replays'}</span></div>
                ${vus ? `<div class="rp-jour__vu">✓ ${vus === count ? 'vu' : `${vus} vu${vus > 1 ? 's' : ''}`}</div>` : ''}`;
        });
    }

    let _dernierRendu = null;
    async function renderReplayCalendar(year, month) {
        const label = document.getElementById('replayCurrentMonthLabel');
        if (!document.getElementById('replayCalendarGrid')) return;
        if (label) label.textContent = `${MONTHS_FR[month]} ${year}`;
        buildCalendarSkeleton(year, month);

        const firstDay = `${year}-${String(month + 1).padStart(2, '0')}-01`;
        const lastDay  = isoLocal(new Date(year, month + 1, 0, 12));
        const { data: replays, error: errReplays } = await supabase
            .from('replays')
            .select('id, title, replay_date, vimeo_video_id, vimeo_hash')
            .gte('replay_date', firstDay)
            .lte('replay_date', lastDay)
            .order('replay_date', { ascending: true });
        if (errReplays) { console.error('[REPLAYS-STUDENT] renderReplayCalendar error:', errReplays?.message || errReplays?.code, errReplays); return; }

        const byDate = {};
        if (replays && replays.length) {
            const { data: views, error: errViews } = await supabase
                .from('replay_views').select('replay_id, completed, progress_seconds').in('replay_id', replays.map(r => r.id));
            const viewsByReplayId = {};
            if (!errViews && views) views.forEach(v => { viewsByReplayId[v.replay_id] = v; });
            replays.forEach(r => { (byDate[r.replay_date] = byDate[r.replay_date] || []).push({ ...r, view: viewsByReplayId[r.id] || null }); });
        }
        _dernierRendu = { byDate, year, month };
        markCellsWithReplays(byDate);
        updateReplayStatsHeader(byDate);
        updateReplayWeekSummary(byDate, year, month);
    }

    function toggleReplaySettings() {
        const r = document.getElementById('replaySettings'); if (!r) return;
        r.hidden = !r.hidden;
        if (!r.hidden) {
            const w = weekend();
            const sat = document.getElementById('replayShowSat'), sun = document.getElementById('replayShowSun');
            if (sat) sat.checked = w.sat; if (sun) sun.checked = w.sun;
            setTimeout(() => document.addEventListener('click', function fermer(e) { if (!r.contains(e.target) && !e.target.closest('.cal-tete__ico')) { r.hidden = true; document.removeEventListener('click', fermer); } }), 0);
        }
    }
    function applyReplayWeekend() {
        const sat = document.getElementById('replayShowSat'), sun = document.getElementById('replayShowSun');
        try { localStorage.setItem('replayWeekend', JSON.stringify({ sat: !!(sat && sat.checked), sun: !!(sun && sun.checked) })); } catch (e) { /* rien */ }
        if (_dernierRendu) {
            buildCalendarSkeleton(_dernierRendu.year, _dernierRendu.month);
            markCellsWithReplays(_dernierRendu.byDate);
            updateReplayWeekSummary(_dernierRendu.byDate, _dernierRendu.year, _dernierRendu.month);
        } else renderReplayCalendar(currentReplayYear, currentReplayMonth);
    }

    // ===== STATS HEADER =====

    function updateReplayStatsHeader(byDate) {
        let total = 0;
        Object.values(byDate).forEach((items) => { total += items.length; });
        const daysCount = Object.keys(byDate).length;
        const totalEl = document.getElementById('replayMonthTotal');
        const daysEl  = document.getElementById('replayMonthDays');
        if (totalEl) totalEl.textContent = String(total);
        if (daysEl) daysEl.textContent = daysCount <= 1 ? `${daysCount} jour` : `${daysCount} jours`;
    }

    // ===== SEMAINES (en grand, lundi → dimanche) =====

    function updateReplayWeekSummary(byDate, year, month) {
        semainesDuMois(year, month).forEach((lundi, i) => {
            const el = document.querySelector(`#replayCalendarGrid [data-replay-sem="${i}"]`);
            if (!el) return;
            let c = 0;
            for (let k = 0; k < 7; k++) {
                const d = new Date(lundi); d.setDate(lundi.getDate() + k);
                const items = d.getMonth() === month ? byDate[isoLocal(d)] : null;
                if (items) c += items.length;
            }
            el.classList.toggle('est-vide', !c);
            el.querySelector('.rp-sem__v').innerHTML = c ? `${c}<small>${c === 1 ? 'replay' : 'replays'}</small>` : '0';
        });
    }

    // ===== SUJETS D'UNE VIDÉO (description : « 00:00 Le sujet » par ligne) =====

    function lireSujets(description) {
        return String(description || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
            const m = l.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s+[-·–]?\s*(.+)$/);
            if (!m) return { texte: l };
            const sec = m[3] !== undefined ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : (+m[1]) * 60 + (+m[2]);
            return { t: m[0].split(/\s/)[0], sec, texte: m[4] };
        });
    }
    function htmlSujets(description, attrs) {
        const s = lireSujets(description);
        if (!s.length) return '';
        return `<div class="rp-sujets__k">Les sujets de la séance</div><ul class="rp-sujets">${s.map((x) => x.sec === undefined
            ? `<li><div class="rp-sujet rp-sujet--texte"><span>${escHtml(x.texte)}</span></div></li>`
            : `<li><button type="button" class="rp-sujet" ${attrs(x)}><time>${escHtml(x.t)}</time><span>${escHtml(x.texte)}</span></button></li>`).join('')}</ul>`;
    }
    const duree = (s) => { const m = Math.round((s || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };

    // ===== MODAL VIDÉOS DU JOUR =====

    /** Les fenêtres vivent dans la page du journal : on les rattache au corps de la page pour
     *  qu'elles s'ouvrent aussi depuis la communauté (16/12, Manu : replays dans Résultats des séances). */
    function versLeCorps(el) { if (el && el.parentElement !== document.body) document.body.appendChild(el); return el; }

    async function openReplayDayModal(dateStr, ids) {
        const modal   = versLeCorps(document.getElementById('replayDayModal'));
        const titleEl = document.getElementById('replayDayModalTitle');
        const listEl  = document.getElementById('replayDayModalList');
        if (!modal || !titleEl || !listEl) return;

        const jour = new Date(dateStr + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        titleEl.textContent = jour.charAt(0).toUpperCase() + jour.slice(1);
        listEl.innerHTML = '<p class="rp-vide">Chargement…</p>';
        modal.classList.remove('hidden');

        const { data: replays, error: errReplays } = await supabase
            .from('replays')
            .select('id, title, description, duration_seconds, vimeo_video_id, vimeo_hash, thumbnail_url, replay_date, youtube_id')
            .eq('replay_date', dateStr)
            .order('created_at', { ascending: true });
        // 16/12 (Manu) : seulement les replays de séance, jamais un webinaire ou un module.
        if (!errReplays && replays) { const garde = replays.filter((r) => !/\b(module|formation|r[ée]union|priv[ée]e?|webinaire|webinar|bonus|tutoriel|tuto|onboarding|interview)\b/i.test(r.title || '') && /\b(?:\d{1,2}\s*h|matin|aprem|am)\b/i.test(r.title || '')); replays.splice(0, replays.length, ...garde); }
        if (!errReplays && replays && Array.isArray(ids) && ids.length) {
            const garde = replays.filter((r) => ids.includes(r.id));
            if (garde.length) replays.splice(0, replays.length, ...garde);
        }
        if (errReplays || !replays || replays.length === 0) { listEl.innerHTML = '<p class="rp-vide">Aucun replay pour ce jour.</p>'; return; }

        const { data: views } = await supabase.from('replay_views').select('replay_id, completed, progress_seconds').in('replay_id', replays.map(r => r.id));
        const viewMap = {};
        (views || []).forEach(v => { viewMap[v.replay_id] = v; });
        replays.forEach(r => { _replayCacheById[r.id] = r; });

        listEl.innerHTML = replays.map(r => {
            const v = viewMap[r.id];
            const badge = v?.completed ? '<span class="rp-badge rp-badge--fini">✓ Vu</span>'
                : v?.progress_seconds > 0 ? '<span class="rp-badge rp-badge--cours">En cours</span>' : '';
            // 16/12 (Manu) : les sujets d'abord, puis l'image de la vidéo avec un gros bouton Regarder au milieu.
            return `<article class="rp-item">
                <h3 class="rp-item__titre">${escHtml(r.title)}</h3>
                <div class="rp-item__meta">${r.duration_seconds ? `<span>${duree(r.duration_seconds)}</span>` : ''}${badge}</div>
                ${htmlSujets(r.description, (x) => `onclick="openReplayPlayer(${r.id}, ${x.sec})" title="Regarder à partir de ${escHtml(x.t)}"`)}
                <button type="button" class="rp-lecteur" onclick="openReplayPlayer(${r.id})" aria-label="Regarder le replay : ${escHtml(r.title)}">
                    <img src="${escHtml(r.thumbnail_url || IMAGE_SEANCE)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${IMAGE_SEANCE}'">
                    <span class="rp-lecteur__btn"><span class="rp-lecteur__rond"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span><b>Regarder</b></span>
                </button>
            </article>`;
        }).join('');
    }

    function closeReplayDayModal() {
        document.getElementById('replayDayModal')?.classList.add('hidden');
    }

    // ===== PLAYER (Phase 5) =====

    async function openReplayPlayer(replayId, depart) {
        const replay  = _replayCacheById[replayId];
        if (!replay) return;

        const modal   = versLeCorps(document.getElementById('replayPlayerModal'));
        const titleEl = document.getElementById('replayPlayerTitle');
        const slotEl  = document.getElementById('replayPlayerIframeSlot');
        const wmEl    = document.getElementById('replayPlayerWatermark');
        if (!modal || !titleEl || !slotEl || !wmEl) return;

        // Watermark
        const u     = window.currentUser || {};
        const name  = u.name  || 'Utilisateur Trader 360';
        const email = u.email || '';
        wmEl.innerHTML = escHtml(name) + (email ? '<br>' + escHtml(email) : '');

        // Titre
        titleEl.textContent = replay.title || 'Replay';

        // 16/12 (Manu) : les sujets de la séance sous la vidéo ; un sujet touché = la vidéo y va.
        const sujetsEl = document.getElementById('replayPlayerSujets');
        if (sujetsEl) sujetsEl.innerHTML = htmlSujets(replay.description, (x) => `data-rp-aller="${x.sec}" title="Aller à ${escHtml(x.t)}"`);
        if (sujetsEl) sujetsEl.onclick = (e) => { const b = e.target.closest('[data-rp-aller]'); if (b && _activePlayer) { _activePlayer.setCurrentTime(+b.dataset.rpAller).then(() => _activePlayer.play()).catch(() => {}); } };

        const demande = ++_demande;
        const surYoutube = !!(window.LecteurYouTube && window.LecteurYouTube.concerne(replay));
        // Un replay récent part tout de suite sur Vimeo, comme avant.
        let lecteur = surYoutube ? null : lecteurVimeo(slotEl, replay);
        if (surYoutube) slotEl.innerHTML = '<div class="rp-attente" role="status"><span class="rp-attente__rond"></span>Ouverture du replay…</div>';

        // Masquer la liste du jour, afficher le player
        document.getElementById('replayDayModal')?.classList.add('hidden');
        modal.classList.remove('hidden');

        // Tracking. En coach-view (#80) : lire l'état "vu" de l'ÉLÈVE, pas celui du coach
        // (auth.getUser() renvoie l'authId du coach car le JWT ne change pas).
        const uid = (window.CoachView && window.CoachView.isActive() && window.currentUserUuid)
            ? window.currentUserUuid
            : (await supabase.auth.getUser()).data?.user?.id;

        const { data: existingView } = await supabase
            .from('replay_views')
            .select('progress_seconds, completed')
            .eq('replay_id', replay.id)
            .eq('user_id', uid)
            .maybeSingle();
        if (demande !== _demande) return;
        const aReprendre = existingView?.progress_seconds > 0 && !existingView?.completed ? existingView.progress_seconds : 0;
        const debut = typeof depart === 'number' && depart >= 0 ? depart : aReprendre;

        // 02/01/2027 (Emmanuel) : un replay de plus de 3 mois se lit depuis YouTube, où il reste en Privée.
        let parYoutube = false;
        if (surYoutube) {
            try {
                lecteur = await window.LecteurYouTube.ouvrir({ cadre: slotEl, replay, depart: debut, encoreVoulu: () => demande === _demande });
                if (!lecteur) return;
                parYoutube = true;
                lecteur.on('error', () => { if (demande === _demande) replayIndisponible(slotEl, replay.id); });
            } catch (e) {
                console.warn('[REPLAYS-STUDENT] YouTube :', e.message);
                if (demande !== _demande) return;
                if (e.code === 429) { replayIndisponible(slotEl, replay.id); return; }
            }
        }
        if (!lecteur) lecteur = lecteurVimeo(slotEl, replay);
        suivreLecteur(lecteur, replay, uid, debut, parYoutube, typeof depart === 'number' && depart >= 0);
        if (!parYoutube && surYoutube) lecteur.ready().catch(() => { if (demande === _demande) replayIndisponible(slotEl, replay.id); });
    }

    /** Ni YouTube ni Vimeo : un message clair et un bouton, jamais un cadre noir. */
    function replayIndisponible(slotEl, replayId) {
        if (_activePlayer) { try { _activePlayer.destroy(); } catch (e) { /* rien */ } _activePlayer = null; _activeReplayId = null; }
        slotEl.innerHTML = `<div class="rp-attente"><p>Ce replay ne s'ouvre pas pour le moment.</p><button type="button" class="rp-btn rp-btn--contour" onclick="openReplayPlayer(${Number(replayId)})">Réessayer</button></div>`;
    }

    // Iframe Vimeo avec player épuré
    function lecteurVimeo(slotEl, replay) {
        const params = new URLSearchParams({ title: '0', byline: '0', portrait: '0', dnt: '1' });
        if (replay.vimeo_hash) params.set('h', replay.vimeo_hash);
        const src = `https://player.vimeo.com/video/${replay.vimeo_video_id}?${params}`;
        slotEl.innerHTML = `<iframe id="replayPlayerIframe"
            src="${src}"
            style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;"
            allow="autoplay; fullscreen; picture-in-picture"
            allowfullscreen></iframe>`;

        return new Vimeo.Player(document.getElementById('replayPlayerIframe'));
    }

    /** Reprise, progression et « vu », identiques pour Vimeo et YouTube. */
    function suivreLecteur(lecteur, replay, uid, debut, parYoutube, demandeExacte) {
        _activePlayer   = lecteur;
        _activeReplayId = replay.id;
        _lastUpsertTime = 0;

        // YouTube démarre déjà au bon moment (réglage « start »).
        if (!parYoutube) lecteur.ready().then(() => {
            if (demandeExacte) { lecteur.setCurrentTime(debut).then(() => lecteur.play()).catch(() => {}); return; }
            if (debut > 0) lecteur.setCurrentTime(debut);
        }).catch(() => {});

        lecteur.on('timeupdate', async ({ seconds, duration }) => {
            const now = Date.now();
            if (now - _lastUpsertTime < 10000) return;
            _lastUpsertTime = now;
            await upsertReplayProgress(_activeReplayId, uid, Math.floor(seconds),
                duration > 0 && seconds / duration >= 0.9);
        });

        lecteur.on('ended', async () => {
            const dur = await lecteur.getDuration();
            await upsertReplayProgress(replay.id, uid, Math.floor(dur), true);
        });
    }

    async function closeReplayPlayer() {
        _demande++;   // une ouverture encore en route est abandonnée
        if (_activePlayer && _activeReplayId) {
            const uid      = (await supabase.auth.getUser()).data?.user?.id;
            const seconds  = await _activePlayer.getCurrentTime().catch(() => 0);
            const duration = await _activePlayer.getDuration().catch(() => 0);
            await upsertReplayProgress(_activeReplayId, uid, Math.floor(seconds),
                duration > 0 && seconds / duration >= 0.9);
            _activePlayer.destroy();
            _activePlayer   = null;
            _activeReplayId = null;
        }
        const slotEl = document.getElementById('replayPlayerIframeSlot');
        if (slotEl) slotEl.innerHTML = '';
        document.getElementById('replayPlayerModal')?.classList.add('hidden');
    }

    // ===== TRACKING =====

    async function upsertReplayProgress(replayId, userId, progressSeconds, completed) {
        if (!userId) return;
        await supabase.from('replay_views').upsert({
            replay_id:        replayId,
            user_id:          userId,
            progress_seconds: progressSeconds,
            completed,
            last_watched_at:  new Date().toISOString(),
        }, { onConflict: 'replay_id,user_id' });
    }

    // ===== UTILITAIRES =====

    function escHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // ===== EXPORTS =====

    window.loadStudentReplays      = loadStudentReplays;
    window.changeReplayMonth       = changeReplayMonth;
    window.renderReplayCalendar    = renderReplayCalendar;
    window.openReplayDayModal      = openReplayDayModal;
    window.closeReplayDayModal     = closeReplayDayModal;
    window.openReplayPlayer        = openReplayPlayer;
    window.closeReplayPlayer       = closeReplayPlayer;
    window.updateReplayStatsHeader = updateReplayStatsHeader;
    window.updateReplayWeekSummary = updateReplayWeekSummary;
    window.toggleReplaySettings    = toggleReplaySettings;
    window.applyReplayWeekend      = applyReplayWeekend;

    console.log('[REPLAYS-STUDENT] ✅ Module chargé.');
})();
