/* ========================================================================
   RUBRIQUE ADMIN : ÉTOILE CLAUDE + VERSION SITE (12/12/2026, demande de Manu)
   ------------------------------------------------------------------------
   1. Étoile Claude, discrète en haut à droite de chaque bloc CEO, Rapport et Brief (appli ET site) :
      un appui ouvre l'application Claude sur une nouvelle conversation, le bloc déjà écrit (17/12).
      Aucun lien Claude ne vise un projet avec un message pré-écrit : la conversation s'ouvre hors projet.
   2. Sur le site (navigateur, appli non installée), la rubrique Admin s'ouvre aussi pour les coachs,
      depuis le bouton Admin de l'Accueil de la communauté. Mêmes données (/api/app/admin), même rendu.
      Jamais pour un élève : l'API refuse tout compte non coach.
   ======================================================================== */
(function () {
  'use strict';
  const PROJET = 'https://claude.ai/project/01a0a52b-39e8-7228-85d1-21621e9fad5c';
  const AVEC_ETOILE = ['ceo', 'rapport', 'brief'];
  const OR = '#ac862b';
  // Astérisque à huit branches, trait or : rappelle l'étoile de Claude sans reprendre son logo.
  const ICONE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/></svg>';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const style = document.createElement('style');
  style.textContent = `
  .t360-claude{position:absolute;top:8px;right:8px;width:30px;height:30px;display:grid;place-items:center;border-radius:50%;border:1px solid rgba(172,134,43,.28);background:rgba(172,134,43,.06);color:${OR};opacity:.6;cursor:pointer;padding:0;transition:opacity .2s cubic-bezier(.16,1,.3,1),background .2s cubic-bezier(.16,1,.3,1)}
  .t360-claude:hover,.t360-claude:focus-visible{opacity:1;background:rgba(172,134,43,.14)}
  /* 24/12 18h02 (Manu) : le + à droite des onglets ouvre la fenêtre des widgets, avec leurs liens. */
  .t360-rang{display:flex;align-items:center;gap:8px}
  #t360Admin .t360-rang>.onglets{gap:6px}
  #t360Admin .t360-rang>.onglets button{padding:8px 12px}
  .t360-rang>.onglets{flex:1 1 auto;min-width:0}
  .t360-rang>.t360-plus{flex:none;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;border:1px solid rgba(172,134,43,.5);background:rgba(172,134,43,.1);color:#d9b45a;cursor:pointer;padding:0;transition:background .2s cubic-bezier(.16,1,.3,1)}
  .t360-rang>.t360-plus:hover,.t360-rang>.t360-plus:focus-visible{background:rgba(172,134,43,.22)}
  dialog.t360-wdg{width:min(420px,calc(100vw - 32px));max-height:calc(100dvh - 48px);margin:auto;overflow:auto;padding:22px 20px 20px;border:1px solid rgba(172,134,43,.45);border-radius:20px;background:#0c0c0f;color:#ececee;font-family:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,sans-serif;box-shadow:0 24px 60px -16px rgba(0,0,0,.8)}
  dialog.t360-wdg::backdrop{background:rgba(5,5,6,.72)}
  .t360-wdg__h{display:flex;align-items:center;justify-content:space-between;margin:0 0 14px}
  .t360-wdg__h h3{margin:0;font-size:20px;font-weight:700;color:#fff}
  .t360-wdg__h button{width:44px;height:44px;margin:-6px -8px -6px 0;border:0;background:none;color:#c4c4c8;font-size:26px;line-height:1;cursor:pointer}
  .t360-wdg__c{border:1px solid rgba(255,255,255,.1);border-radius:14px;background:rgba(255,255,255,.03);padding:14px}
  .t360-wdg__c b{display:block;font-size:16px;color:#fff}
  .t360-wdg__c p{margin:4px 0 12px;font-size:14.5px;line-height:1.5;color:#c4c4c8}
  .t360-wdg__c a{display:flex;align-items:center;justify-content:center;min-height:46px;border-radius:40px;background:#d4af37;color:#0b0b0e;font-weight:700;font-size:15px;text-decoration:none}
  .t360-wdg ol{list-style:decimal;margin:16px 0 0;padding-left:20px;font-size:14.5px;line-height:1.5;color:#c4c4c8}
  .t360-wdg li{margin:0 0 6px;padding-left:4px}
  .t360-wdg button:focus-visible,.t360-wdg a:focus-visible,.t360-plus:focus-visible{outline:2px solid #d4af37;outline-offset:2px}
  #t360Admin .msg,#t360AdminSite .msg{position:relative}
  #t360Admin .msg.avec-claude,#t360AdminSite .msg.avec-claude{padding-right:46px}
  .t360-claude-toast{position:fixed;left:50%;bottom:calc(var(--t360-barre,0px) + 24px);transform:translateX(-50%);z-index:2147483600;background:#111114;color:#ececee;border:1px solid rgba(172,134,43,.5);border-radius:12px;padding:10px 14px;font:500 14px/1.4 "Inter",-apple-system,sans-serif;max-width:calc(100vw - 32px);text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.45)}
  #t360AdminSite{position:fixed;inset:0;z-index:2147482995;background:#050506;display:none;overflow:auto;color:#ececee;padding:0 16px 24px;font-family:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,sans-serif}
  #t360AdminSite.ouvert{display:block}
  #t360AdminSite .in{max-width:640px;margin:0 auto}
  #t360AdminSite .haut{position:sticky;top:0;z-index:2;background:#050506;margin:0 -16px 14px;padding:14px 16px 10px;border-bottom:1px solid rgba(172,134,43,.35)}
  #t360AdminSite .tete{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
  #t360AdminSite h2{font-size:13px;font-weight:700;letter-spacing:.26em;text-transform:uppercase;margin:0;color:${OR}}
  #t360AdminSite .fermer{background:none;border:1px solid rgba(255,255,255,.15);color:#ececee;border-radius:50%;width:36px;height:36px;font-size:20px;line-height:1;cursor:pointer}
  #t360AdminSite .onglets{display:flex;gap:8px;overflow-x:auto;padding:4px 0;scrollbar-width:none}
  #t360AdminSite .onglets button{flex-shrink:0;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);color:#c4c4c8;border-radius:999px;padding:8px 14px;font-weight:600;font-size:14px;cursor:pointer}
  #t360AdminSite .onglets button.actif{background:${OR};border-color:${OR};color:#050506}
  #t360AdminSite .msg{border:1px solid rgba(255,255,255,.08);border-radius:12px;background:rgba(255,255,255,.03);padding:12px 14px;margin-bottom:10px}
  #t360AdminSite .msg time{display:block;font-size:12px;color:#9b9b9f;margin-bottom:6px}
  #t360AdminSite .msg p{margin:0 0 6px;white-space:pre-wrap;word-break:break-word;font-size:14.5px;line-height:1.5;color:#ececee}
  #t360AdminSite .msg p b{color:#fff}
  #t360AdminSite .msg p.titre{font-weight:700;color:${OR}}
  #t360AdminSite .msg pre{margin:6px 0;white-space:pre-wrap;word-break:break-word;font:12.5px/1.55 "JetBrains Mono","SF Mono",ui-monospace,monospace;color:#d9d9dc;background:rgba(255,255,255,.03);border-radius:8px;padding:10px}
  #t360AdminSite .vide{color:#9b9b9f;font-size:14px}
  #t360AdminSite .onglets .nb-onglet{display:inline-block;margin-left:6px;min-width:18px;padding:0 5px;border-radius:9px;background:#e5484d;color:#fff;font-size:11px;line-height:18px;text-align:center}
  #t360AdminSite .onglets .nb-onglet[hidden]{display:none}
  /* 12/12 (Manu) : sur ordinateur, plus de plein écran façon appli. Un tiroir à droite, sous la barre du haut,
     comme la boîte de réception de Linear ou les notifications de GitHub : la page reste visible à gauche,
     Échap ou un clic à côté referme. */
  #t360AdminVoile{display:none}
  @media (min-width:1024px){
    #t360AdminVoile.ouvert{display:block;position:fixed;inset:var(--t360-nav-haut,56px) 0 0 0;z-index:2147482994;background:rgba(0,0,0,.28)}
    #t360AdminSite{inset:var(--t360-nav-haut,56px) 0 0 auto;width:min(680px,46vw);min-width:520px;max-width:92vw;padding:0 18px 24px;border-left:1px solid rgba(172,134,43,.35);box-shadow:-24px 0 60px -20px rgba(0,0,0,.6);background:#0a0b0e;transform:translateX(102%);display:block;visibility:hidden;transition:transform .32s cubic-bezier(.16,1,.3,1),visibility 0s linear .32s}
    #t360AdminSite.ouvert{transform:none;visibility:visible;transition:transform .32s cubic-bezier(.16,1,.3,1),visibility 0s}
    #t360AdminSite .in{max-width:none}
    #t360AdminSite .haut{margin:0 -18px 12px;padding:14px 18px 10px;background:#0a0b0e}
    #t360AdminSite .tete{margin-bottom:10px}
    #t360AdminSite h2{font-size:12px}
    #t360AdminSite .fermer{width:30px;height:30px;font-size:17px}
    #t360AdminSite .onglets{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:0;padding:3px;border:1px solid rgba(255,255,255,.1);border-radius:10px;background:rgba(255,255,255,.02)}
    #t360AdminSite .onglets button{border:0;border-radius:8px;padding:7px 8px;font-size:13px;background:none}
    #t360AdminSite .onglets button.actif{background:#ac862b;color:#050506}
    #t360AdminSite .msg{padding:11px 13px;margin-bottom:8px;border-radius:10px;transition:border-color .2s cubic-bezier(.16,1,.3,1)}
    #t360AdminSite .msg:hover{border-color:rgba(172,134,43,.45)}
    #t360AdminSite .msg p{font-size:13.5px;line-height:1.5}
    #t360AdminSite .msg time{font-size:11.5px}
    #t360AdminSite .msg .t360-claude{opacity:.5;top:6px;right:6px;width:28px;height:28px}
    #t360AdminSite .msg:hover .t360-claude,#t360AdminSite .msg .t360-claude:focus-visible{opacity:.85}
  }
  @media (min-width:1024px) and (prefers-reduced-motion:reduce){#t360AdminSite,#t360AdminSite.ouvert{transition:none}}`;
  document.head.appendChild(style);

  /* ---------- 1. L'étoile Claude ---------- */
  const TITRES = { ceo: 'CEO', rapport: 'Rapport', brief: 'Brief' };
  function texteNet(t) { return String(t || '').replace(/```\w*\n?/g, '').replace(/\[(.+?)\]\(<?(https?:[^)>]+)>?\)/g, '$1 ($2)').replace(/\*\*(.+?)\*\*/g, '$1').trim(); }
  function sujet(canal, m) {
    const quand = m.ts ? new Date(m.ts).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }) : '';
    return 'Sujet remonté dans la rubrique Admin de l’appli, onglet ' + (TITRES[canal] || canal) + (quand ? ', le ' + quand : '') + ' :\n\n'
      + texteNet(m.texte).slice(0, 8000) + '\n\nRegarde ce point et dis-moi quoi faire.';
  }
  function toast(t) {
    document.querySelectorAll('.t360-claude-toast').forEach((x) => x.remove());
    const d = document.createElement('div'); d.className = 't360-claude-toast'; d.setAttribute('role', 'status'); d.textContent = t;
    document.body.appendChild(d); setTimeout(() => d.remove(), 4200);
  }
  async function copier(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch {}
    try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; }
  }
  // HTML du bouton (vide pour les onglets sans étoile, comme Replays).
  function etoile(canal, i) { return AVEC_ETOILE.includes(canal) ? '<button type="button" class="t360-claude" data-claude="' + i + '" aria-label="Ouvrir ce sujet dans l’application Claude" title="Ouvrir dans l’application Claude, message déjà écrit">' + ICONE + '</button>' : ''; }
  function ouvrirClaude(texte) {
      copier(texte);
      const appli = 'claude://claude.ai/new?q=' + encodeURIComponent(texte);
      let parti = false;
      const vu = () => { if (document.visibilityState === 'hidden') parti = true; };
      document.addEventListener('visibilitychange', vu);
      window.addEventListener('pagehide', vu);
      location.href = appli;
      setTimeout(() => {
        document.removeEventListener('visibilitychange', vu); window.removeEventListener('pagehide', vu);
        if (!parti) toast('L’application Claude ne s’est pas ouverte. Le message est copié, colle-le dans Claude.');
      }, 1800);
  }
  function brancher(zone, canal, messages) {
    zone.querySelectorAll('[data-claude]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const m = messages[Number(b.dataset.claude)]; if (!m) return;
      // 17/12 8h52 (Manu) : un appui ouvre l'APPLICATION Claude (ordinateur ou téléphone) sur une
      // nouvelle conversation où le bloc est déjà écrit, sans passer par une page de connexion.
      // Lien officiel claude://claude.ai/new?q= (support.claude.com, article 14729294 ; q coupé vers
      // 14 000 caractères). Le texte est aussi copié, au cas où l'application ne s'ouvre pas.
      const texte = sujet(canal, m).slice(0, 12000);
      ouvrirClaude(texte);
    }));
  }
  window.T360Claude = { etoile, brancher, ouvrir: ouvrirClaude, icone: ICONE, avecEtoile: (c) => AVEC_ETOILE.includes(c) };

  /* ---------- Ce qui a été lu dans Admin, partagé entre appareils (14/12, Manu) ----------
     Avant : mémorisé dans le navigateur seul (localStorage « t360.admin.vu »). Lu sur le téléphone, encore
     « non lu » sur l'ordinateur. Désormais rangé aussi dans la base (table admin_vus, une ligne par coach) :
     à chaque chargement on fusionne (le plus récent gagne, onglet par onglet), à chaque lecture on renvoie. */
  const CLE_VU = 't360.admin.vu';
  const recentVu = (a, b) => a.length !== b.length ? a.length > b.length : a > b;
  const lireLocal = () => { try { return JSON.parse(localStorage.getItem(CLE_VU)) || {}; } catch { return {}; } };
  /* 31/12, 0h55 (Manu) : un message d'alerte se supprime en le glissant vers la gauche. Il disparaît de la liste de
     CE coach, sur tous ses appareils ; l'autre coach le garde et la base aussi (les tâches s'en servent pour ne pas
     répéter une alerte). Rangé avec le « lu », sous la clé _sup : numéros séparés par des virgules. */
  const CLE_SUP = '_sup';
  const numeros = (t) => String(t || '').split(',').filter((x) => /^\d+$/.test(x));
  const unir = (a, b) => [...new Set([...numeros(a), ...numeros(b)])].sort((x, y) => (recentVu(x, y) ? -1 : 1)).slice(0, 300).join(',');
  let envoi = null;
  async function moiId() { try { const { data } = await window.supabaseClient.auth.getSession(); return (data && data.session && data.session.user && data.session.user.id) || ''; } catch { return ''; } }
  window.T360AdminVus = {
    // Base → navigateur : garde, pour chaque onglet, le « dernier lu » le plus récent des deux.
    async tirer() {
      const id = await moiId(); if (!id || !window.supabaseClient) return lireLocal();
      try {
        const { data } = await window.supabaseClient.from('admin_vus').select('vus').eq('user_id', id).maybeSingle();
        const loc = lireLocal(), dist = (data && data.vus) || {}; let plusLocal = false;
        const sup = unir(loc[CLE_SUP], dist[CLE_SUP]); if (sup !== unir(dist[CLE_SUP])) plusLocal = true;
        delete loc[CLE_SUP]; delete dist[CLE_SUP];
        Object.keys(dist).forEach((k) => { const d = String(dist[k] || ''); if (!loc[k] || recentVu(d, String(loc[k]))) loc[k] = d; });
        Object.keys(loc).forEach((k) => { if (!dist[k] || recentVu(String(loc[k]), String(dist[k]))) plusLocal = true; });
        if (sup) loc[CLE_SUP] = sup;
        try { localStorage.setItem(CLE_VU, JSON.stringify(loc)); } catch {}
        if (plusLocal) this.pousser();
        return loc;
      } catch { return lireLocal(); }
    },
    supprimer(id) { const l = lireLocal(); l[CLE_SUP] = unir(l[CLE_SUP], String(id)); try { localStorage.setItem(CLE_VU, JSON.stringify(l)); } catch {} this.pousser(); },
    // Les sections sans les messages supprimés par ce coach.
    garder(sections) {
      const sup = new Set(numeros(lireLocal()[CLE_SUP])); if (!sup.size) return sections;
      return sections.map((x) => { const m = (x.messages || []).filter((y) => !sup.has(String(y.id))); return Object.assign({}, x, { messages: m, nettoyee: m.length < (x.messages || []).length }); });
    },
    // Navigateur → base (regroupé : un envoi au plus toutes les 1,5 s).
    pousser() {
      clearTimeout(envoi);
      envoi = setTimeout(async () => { const id = await moiId(); if (!id || !window.supabaseClient) return;
        try { await window.supabaseClient.from('admin_vus').upsert({ user_id: id, vus: lireLocal(), maj: new Date().toISOString() }); } catch {} }, 1500);
    },
  };

  /* ---------- Widgets (24/12, 18h02, Manu) : le + de la rubrique Admin ---------- */
  const WIDGETS = [{ nom: 'Widget coach', texte: 'Tes alertes et tes rapports sur l’écran d’accueil de l’iPhone, avec le prochain live, les questions et les journaux du jour.', lien: 'https://claude.ai/artifact/P7ZLjLchZH77RDSVjYfAjW' }];
  window.T360Widgets = {
    plus: '<button type="button" class="t360-plus" data-widgets aria-label="Ajouter un widget" title="Ajouter un widget"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>',
    ouvrir() {
      let d = document.getElementById('t360Widgets');
      if (!d) {
        d = document.createElement('dialog'); d.id = 't360Widgets'; d.className = 't360-wdg'; d.setAttribute('aria-labelledby', 't360WidgetsTitre');
        d.innerHTML = '<div class="t360-wdg__h"><h3 id="t360WidgetsTitre">Widgets</h3><button type="button" data-fermer aria-label="Fermer">×</button></div>'
          + WIDGETS.map((w) => '<div class="t360-wdg__c"><b>' + esc(w.nom) + '</b><p>' + esc(w.texte) + '</p><a href="' + esc(w.lien) + '" target="_blank" rel="noopener">Ouvrir le widget</a></div>').join('')
          + '<ol><li>Ouvre le lien dans l’appli Claude.</li><li>Reste appuyé sur l’écran d’accueil, puis ajoute « Widgets » de Claude.</li><li>Reste appuyé dessus, touche « Modifier le widget » et choisis Trader 360 Coach.</li></ol>';
        d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-fermer]')) d.close(); });
        document.body.appendChild(d);
      }
      if (!d.open) d.showModal();
    },
    brancher(zone) { const b = zone.querySelector('[data-widgets]'); if (b) b.addEventListener('click', () => window.T360Widgets.ouvrir()); },
  };

  /* ---------- 2. La rubrique Admin sur le site (coachs) ---------- */
  if (window.T360_APPLI_INSTALLEE) return; // dans l'appli, c'est appli-trader360.js qui l'affiche
  let test = false; try { test = sessionStorage.getItem('t360.app') === '1' || new URLSearchParams(location.search).get('source') === 'app'; } catch {}
  if (test) return;
  const A = { sections: [], onglet: 'ceo' };
  const estCoach = () => { const u = window.currentUser || {}; return ['coach', 'admin'].includes(u.role); };
  // Même format que l'appli (appli-trader360.js).
  const heure = (ms) => { const d = new Date(ms); if (isNaN(d)) return ''; const j = d.toDateString() === new Date().toDateString() ? 'Aujourd’hui' : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }); return j + ' à ' + d.getHours() + 'h' + String(d.getMinutes()).padStart(2, '0'); };
  function rendreTexte(t) {
    return String(t).split('```').map((bout, i) => {
      if (i % 2) return '<pre>' + esc(bout.replace(/^\w*\n/, '').replace(/\n$/, '')) + '</pre>';
      return bout.split('\n').filter((l, k, a) => l.trim() || (k && k < a.length - 1)).map((l) => {
        const titre = /^#{1,3}\s/.test(l);
        const html = esc(l.replace(/^#{1,3}\s/, '').replace(/\[(.+?)\]\(<?https?:[^)>]+>?\)/g, '$1')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
        return html.trim() ? '<p' + (titre ? ' class="titre"' : '') + '>' + html + '</p>' : '';
      }).join('');
    }).join('');
  }
  async function jeton() { try { const { data } = await window.supabaseClient.auth.getSession(); return (data && data.session && data.session.access_token) || ''; } catch { return ''; } }
  async function charger() {
    const t = await jeton(); if (!t) return;
    try { const r = await fetch('/api/app/admin', { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' }); if (!r.ok) return; A.sections = window.T360AdminVus.garder((await r.json()).sections || []); } catch {}
    const ov = document.getElementById('t360AdminSite'); if (ov && ov.classList.contains('ouvert')) rendre();
  }
  function rendre() {
    const ov = document.getElementById('t360AdminSite'); if (!ov) return; const zone = ov.firstElementChild;
    const sec = A.sections.find((x) => x.cle === A.onglet) || A.sections[0];
    let h = '<div class="haut"><div class="tete"><h2>Admin</h2><button type="button" class="fermer" aria-label="Fermer">×</button></div><div class="t360-rang"><div class="onglets">';
    A.sections.forEach((x) => { h += '<button type="button" data-sec="' + esc(x.cle) + '" class="' + (x === sec ? 'actif' : '') + '">' + esc(x.titre) + '<b class="nb-onglet" data-nb-onglet="' + esc(x.cle) + '" hidden></b></button>'; });
    h += '</div>' + window.T360Widgets.plus + '</div></div>';
    if (!sec) h += '<p class="vide">Chargement…</p>';
    else if (sec.erreur) h += '<p class="vide">Salon illisible pour l’instant (' + esc(sec.erreur) + ').</p>';
    else if (!sec.messages.length) h += '<p class="vide">' + (sec.cle === 'brief' ? 'Aucun souci sur le Brief.' : sec.nettoyee ? 'Plus aucun message ici.' : 'Rien pour l’instant.') + '</p>';
    else sec.messages.forEach((m, i) => { h += '<div class="msg' + (AVEC_ETOILE.includes(sec.cle) ? ' avec-claude' : '') + '">' + etoile(sec.cle, i) + '<time>' + heure(m.ts) + '</time>' + rendreTexte(m.texte) + '</div>'; });
    zone.innerHTML = h;
    zone.querySelector('.fermer').addEventListener('click', fermer); window.T360Widgets.brancher(zone);
    zone.querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', () => { A.onglet = b.dataset.sec; rendre(); ov.scrollTop = 0; }));
    if (sec && sec.messages) brancher(zone, sec.cle, sec.messages);
    if (sec && window.T360AdminSite) window.T360AdminSite._marquerVu(sec);
    peindreOnglets();
  }
  function fermer() { const ov = document.getElementById('t360AdminSite'); if (ov) ov.classList.remove('ouvert'); const v = document.getElementById('t360AdminVoile'); if (v) v.classList.remove('ouvert'); document.removeEventListener('keydown', echap); }
  function echap(e) { if (e.key === 'Escape') fermer(); }
  function ouvrir() {
    if (!estCoach()) return;
    let ov = document.getElementById('t360AdminSite');
    if (!ov) { ov = document.createElement('div'); ov.id = 't360AdminSite'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Admin'); ov.innerHTML = '<div class="in"></div>'; document.body.appendChild(ov); }
    let v = document.getElementById('t360AdminVoile');
    if (!v) { v = document.createElement('div'); v.id = 't360AdminVoile'; v.addEventListener('click', fermer); document.body.appendChild(v); }
    // Deuxième clic sur le bouton travailleur : referme le tiroir.
    if (ov.classList.contains('ouvert')) { fermer(); return; }
    ov.classList.add('ouvert'); v.classList.add('ouvert'); document.addEventListener('keydown', echap); rendre(); charger();
  }
  // Le compteur du bouton Admin de la barre du haut : messages arrivés depuis la dernière ouverture de chaque onglet
  // (même mémoire que l appli : localStorage « t360.admin.vu »). Vérifié chaque minute, page visible seulement.
  const vus = () => { try { return JSON.parse(localStorage.getItem('t360.admin.vu')) || {}; } catch { return {}; } };
  const plusRecent = (a, b) => a.length !== b.length ? a.length > b.length : a > b;
  function afficherCompte() {
    const v = vus(); let total = 0, change = false;
    A.sections.forEach((sec) => { if (!v[sec.cle]) { v[sec.cle] = (sec.messages[0] && sec.messages[0].id) || '0'; change = true; } total += sec.messages.filter((m) => plusRecent(m.id, v[sec.cle])).length; });
    if (change) { try { localStorage.setItem('t360.admin.vu', JSON.stringify(v)); } catch {} window.T360AdminVus.pousser(); }
    document.querySelectorAll('[data-admin-nb]').forEach((x) => { x.hidden = !total; x.textContent = total > 99 ? '99+' : String(total); });
  }
  function marquerVu(sec) { if (!sec || !sec.messages[0]) return; const v = vus(); if (v[sec.cle] && !plusRecent(sec.messages[0].id, v[sec.cle])) return; v[sec.cle] = sec.messages[0].id; try { localStorage.setItem('t360.admin.vu', JSON.stringify(v)); } catch {} window.T360AdminVus.pousser(); afficherCompte(); const ov = document.getElementById('t360AdminSite'); if (ov && ov.classList.contains('ouvert')) peindreOnglets(); }
  // 14/12 (Manu) : chaque onglet montre ses messages non lus, comme dans l'appli ; il se vide quand on l'ouvre.
  function peindreOnglets() { const v = vus(); document.querySelectorAll('#t360AdminSite [data-nb-onglet]').forEach((b) => { const sec = A.sections.find((x) => x.cle === b.dataset.nbOnglet);
    const n = sec && v[sec.cle] ? sec.messages.filter((m) => plusRecent(m.id, v[sec.cle])).length : 0; b.hidden = !n; b.textContent = n > 99 ? '99+' : String(n); }); }
  let minuterie = null;
  async function compter() {
    if (!estCoach()) return;
    await window.T360AdminVus.tirer(); await charger(); afficherCompte();
    if (!minuterie) minuterie = setInterval(() => { if (!document.hidden) window.T360AdminVus.tirer().then(charger).then(afficherCompte); }, 60000);
  }
  window.T360AdminSite = { ouvrir, estCoach, compter, _marquerVu: marquerVu };
})();
