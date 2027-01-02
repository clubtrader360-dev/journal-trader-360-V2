/**
 * LECTEUR YOUTUBE DES VIEUX REPLAYS (Emmanuel, 02/01/2027)
 * Même mode d'emploi que Vimeo.Player (ready, play, setCurrentTime, getCurrentTime, getDuration, on, destroy),
 * pour que le suivi « vu », la reprise et les sujets marchent sans rien changer.
 * window.LecteurYouTube.ouvrir({ cadre, replay, depart }) -> lecteur
 */
(() => {
    let _api = null;
    function chargerApi() {
        if (window.YT && window.YT.Player) return Promise.resolve();
        if (_api) return _api;
        _api = new Promise((ok, ko) => {
            const avant = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = () => { if (avant) avant(); ok(); };
            const s = document.createElement('script');
            s.src = 'https://www.youtube.com/iframe_api';
            s.onerror = () => ko(new Error('lecteur YouTube injoignable'));
            document.head.appendChild(s);
            setTimeout(() => ko(new Error('lecteur YouTube trop long')), 15000);
        }).catch((e) => { _api = null; throw e; });
        return _api;
    }

    async function demander(corps) {
        const sb = window.supabaseClient || window.supabase;
        const jeton = (await sb.auth.getSession()).data?.session?.access_token;
        if (!jeton) throw new Error('connexion expirée');
        const r = await fetch('/api/user/replay-youtube', {
            method: 'POST', keepalive: corps.action === 'fermer',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify(corps)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { const e = new Error(d.error || 'YouTube ne répond pas'); e.code = r.status; throw e; }
        return d;
    }

    class Lecteur {
        constructor(cadre, { youtube_id, ouverture }, depart) {
            this._cb = { timeupdate: [], ended: [], error: [] };
            this._fini = false;
            this._depart = Math.max(0, Math.floor(depart || 0));
            this._pret = new Promise((ok, ko) => { this._ok = ok; this._ko = ko; });
            this._pret.catch(() => {});
            const hote = document.createElement('div');
            cadre.innerHTML = '';
            cadre.appendChild(hote);
            const refermer = () => {
                if (this._referme) return;
                this._referme = true;
                demander({ action: 'fermer', ouverture }).catch(() => { /* le serveur referme tout seul */ });
            };
            this._refermer = refermer;
            this._p = new window.YT.Player(hote, {
                host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: youtube_id,
                playerVars: { autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, start: this._depart, origin: location.origin },
                events: {
                    onReady: () => { const i = this._p.getIframe(); if (i) { i.title = 'Replay de la séance'; i.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;'; } this._ok(); },
                    onStateChange: ({ data }) => {
                        // La lecture a démarré : 5 secondes de marge, puis la vidéo repasse en Privée.
                        if (data === 1 && !this._parti) { this._parti = true; setTimeout(refermer, 5000); }
                        if (data === 0) this._cb.ended.forEach((f) => f({}));
                    },
                    onError: ({ data }) => { const e = new Error('YouTube ' + data); this._ko(e); this._cb.error.forEach((f) => f(e)); }
                }
            });
            this._minuteur = setInterval(() => {
                if (this._fini || !this._p.getPlayerState || this._p.getPlayerState() !== 1) return;
                this._cb.timeupdate.forEach((f) => f({ seconds: this._p.getCurrentTime() || 0, duration: this._p.getDuration() || 0 }));
            }, 1000);
        }
        ready() { return this._pret; }
        on(quoi, f) { (this._cb[quoi] = this._cb[quoi] || []).push(f); }
        async play() { this._p.playVideo(); }
        async setCurrentTime(s) { this._p.seekTo(s, true); return s; }
        /** Tant que rien n'a démarré, on rend le point de reprise : fermer trop vite n'efface pas la progression. */
        async getCurrentTime() { return this._parti && this._p.getCurrentTime ? this._p.getCurrentTime() || 0 : this._depart; }
        async getDuration() { return this._p.getDuration ? this._p.getDuration() || 0 : 0; }
        destroy() { this._fini = true; clearInterval(this._minuteur); this._refermer(); try { this._p.destroy(); } catch (e) { /* déjà parti */ } }
    }

    /** L'outil de YouTube se charge d'abord, la vidéo ne s'ouvre qu'ensuite : elle reste ouverte le moins possible. */
    async function ouvrir({ cadre, replay, depart, encoreVoulu }) {
        await chargerApi();
        if (encoreVoulu && !encoreVoulu()) return null;
        const o = await demander({ action: 'ouvrir', replay_id: replay.id });
        if (encoreVoulu && !encoreVoulu()) { demander({ action: 'fermer', ouverture: o.ouverture }).catch(() => {}); return null; }
        return new Lecteur(cadre, o, depart);
    }

    /** Un replay de plus de 3 mois relié à sa vidéo YouTube. */
    function concerne(replay) {
        if (!replay || !replay.youtube_id || !replay.replay_date) return false;
        const l = new Date(); l.setMonth(l.getMonth() - 3);
        const limite = `${l.getFullYear()}-${String(l.getMonth() + 1).padStart(2, '0')}-${String(l.getDate()).padStart(2, '0')}`;
        return String(replay.replay_date) < limite;
    }

    window.LecteurYouTube = { ouvrir, concerne };
})();
