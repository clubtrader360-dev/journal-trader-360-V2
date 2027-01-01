/* ==========================================================================
   APPLICATION « TRADER 360 » (03/12/2026, demande de Manu)
   --------------------------------------------------------------------------
   Active SEULEMENT dans l'app installée sur l'écran d'accueil (ou, pour tester sur
   ordinateur, avec ?source=app dans l'adresse). Dans un onglet normal du journal,
   ce fichier ne fait rien.
   - L'app s'ouvre directement sur l'espace de formation.
   - Barre d'onglets en bas, comme l'app Discord : Formation, Journal, (Communauté dès qu'elle
     est en ligne), Live, Notifications.
   - Live = la salle live dans l'app (cadre intégré, entrée par la session du journal),
     elle reste connectée quand on change d'onglet.
   - Session gardée (supabase-config.js) : on ne se reconnecte pas à chaque ouverture.
   - Notifications réglables une par une dans l'onglet Notifications : live du matin, live
     de l'après-midi, mentions, Brief marché, planning de la semaine, replays. Compteur rouge sur l'icône et sur les onglets (non vues), comme Discord.
   ⛔ Aucune écriture en base ici : l'abonnement passe par /api/app/push.
   ========================================================================== */
(function () {
  'use strict';
  const Q = new URLSearchParams(location.search);
  let test = false;
  try { if (Q.get('source') === 'app') sessionStorage.setItem('t360.app', '1'); test = sessionStorage.getItem('t360.app') === '1'; } catch {}
  const INSTALLEE = !!window.T360_APPLI_INSTALLEE;
  if (!INSTALLEE && !test) return;

  const ongletDemande = Q.get('onglet');
  const cibleDemandee = Q.get('cible'); // 13/12 : type de la notification touchée (planning, live, mention…)
  // 03/12 (Nadir et Manu) : l'app s'ouvre sur l'ACCUEIL de la communauté (assets/communaute*.js),
  // posé par-dessus l'espace auquel le membre a droit. Plus d'ouverture forcée sur la formation.
  // On nettoie l'adresse (source / onglet) sans recharger.
  try { if (Q.has('source') || Q.has('onglet') || Q.has('cible')) { Q.delete('source'); Q.delete('onglet'); Q.delete('cible'); history.replaceState(null, '', location.pathname + (Q.toString() ? '?' + Q : '') + location.hash); } } catch {}

  const OR = '#ac862b';
  const css = `
  html.t360-appli,html.t360-appli body{overflow-x:hidden;touch-action:pan-x pan-y}
  /* En-tête de la formation dans l'app (demande de Manu, 03/12 17h57) : une seule ligne. Le Live est dans la barre du bas, le niveau est déjà dans la page. */
  html.t360-appli #formationApp .formation-live-mobile,html.t360-appli #formationApp .xp-chip{display:none!important}
  html.t360-appli #formationApp .top-in::after{display:none!important}
  html.t360-appli #formationApp .top-in{flex-wrap:nowrap!important;gap:6px!important;padding:10px 12px!important}
  html.t360-appli #formationApp .logo .marque{width:100px!important}
  html.t360-appli #formationApp .theme-btn[role="switch"]{gap:4px!important;padding:0 8px!important}
  html.t360-appli #formationApp .btn.formation-retour{padding:9px 10px!important}
  html.t360-appli #formationApp .t360-admin-btn{order:1!important}
  html.t360-appli #formationApp [data-theme-btn]{order:2!important}
  html.t360-appli #formationApp [data-theme-btn],html.t360-appli #formationApp .theme-btn{display:none!important}
  html.t360-appli #formationApp .formation-retour-journal,html.t360-appli #formationApp .formation-retour-coach,html.t360-appli #formationApp .formation-deconnexion{order:3!important}
  /* 12/12 17h59 (Manu) : plus de bandeau noir en haut de la formation dans l'app. Ses boutons flottent en haut à droite, sur la page, à hauteur de « Espace formation ». */
  html.t360-appli #formationApp{position:relative}
  html.t360-appli #formationApp .top{position:absolute!important;top:0!important;left:0!important;right:0!important;background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;border-bottom:0!important;box-shadow:none!important;padding-top:env(safe-area-inset-top,0px)!important;pointer-events:none;z-index:20}
  html.t360-appli #formationApp .top-in{justify-content:flex-end!important;padding:24px 10px 0!important;max-width:none!important;pointer-events:none}
  html.t360-appli #formationApp .top .t360-admin-btn{width:40px!important;height:40px!important}
  @media (max-width:380px){html.t360-appli #formationApp .hero .eyebrow{letter-spacing:.16em}}
  html.t360-appli #formationApp .top-in>*{pointer-events:auto}
  html.t360-appli #formationApp main{padding-top:env(safe-area-inset-top,0px)!important}
  #formationApp .t360-admin-btn{position:relative!important;display:grid!important;place-items:center;width:42px!important;height:42px!important;border-radius:50%!important;border:1px solid rgba(172,134,43,.45)!important;background:rgba(172,134,43,.1)!important;color:${OR}!important;cursor:pointer;flex-shrink:0;padding:0!important;font-size:0}
  #formationApp .t360-admin-btn svg{width:22px;height:22px}
  #formationApp .t360-admin-btn .t360-pastille{position:absolute;top:-4px;left:auto;right:-6px;min-width:17px;height:17px;padding:0 5px;border-radius:9px;background:#ef4444;color:#fff;font-size:10.5px;font-style:normal;font-weight:700;line-height:17px;text-align:center;border:2px solid #050506;box-sizing:content-box}
  #t360Admin,#t360Notifs,#t360Commu,#t360Demande,#t360Barre{font-family:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,sans-serif!important}
  #t360Admin{position:fixed;left:0;right:0;top:0;bottom:var(--t360-barre);z-index:2147482995;background:#050506;display:none;overflow:auto;color:#ececee;padding:0 16px 24px}
  #t360Admin.ouvert{display:block}
  #t360Admin .in{max-width:640px;margin:0 auto}
  #t360Admin .tete{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
  #t360Admin h2{font-size:13px;font-weight:700;letter-spacing:.26em;text-transform:uppercase;margin:0;color:${OR}}
  #t360Admin .fermer{background:none;border:1px solid rgba(255,255,255,.15);color:#ececee;border-radius:50%;width:36px;height:36px;font-size:20px;line-height:1;cursor:pointer}
  #t360Admin .haut{position:sticky;top:0;z-index:2;background:#050506;margin:0 -16px 14px;padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 10px;border-bottom:1px solid rgba(172,134,43,.35)}
  #t360Admin .onglets{display:flex;gap:8px;overflow-x:auto;padding:10px 8px 4px 0;margin-top:-4px;scrollbar-width:none}
  #t360Admin .onglets::-webkit-scrollbar{display:none}
  #t360Admin .onglets button{position:relative;flex-shrink:0;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);color:#c4c4c8;border-radius:999px;padding:8px 14px;font-weight:600;font-size:14px;cursor:pointer}
  #t360Admin .onglets button.actif{background:${OR};border-color:${OR};color:#050506}
  #t360Admin .onglets .t360-pastille{top:-6px;left:auto;right:-6px;font-style:normal}
  #t360Admin .msg{border:1px solid rgba(255,255,255,.08);border-radius:12px;background:rgba(255,255,255,.03);padding:12px 14px;margin-bottom:10px}
  #t360Admin .msg.neuf{border-color:rgba(172,134,43,.6)}
  #t360Admin .msg time{display:block;font-size:12px;color:#9b9b9f;margin-bottom:6px}
  #t360Admin .msg p{margin:0 0 6px;white-space:pre-wrap;word-break:break-word;font-size:14.5px;line-height:1.5;color:#ececee}
  #t360Admin .msg p b{color:#fff}
  #t360Admin .msg p.titre{font-weight:700;color:${OR}}
  #t360Admin .msg pre{margin:6px 0;white-space:pre-wrap;word-break:break-word;font:12.5px/1.55 "JetBrains Mono","SF Mono",ui-monospace,monospace;color:#d9d9dc;background:rgba(255,255,255,.03);border-radius:8px;padding:10px}
  /* 31/12, 0h55 (Manu) : glisser un message vers la gauche montre « Supprimer ». */
  #t360Admin .glisse{position:relative;border-radius:12px;overflow:hidden;margin-bottom:10px}
  #t360Admin .glisse .msg{margin:0;background:#0c0c0d;position:relative;z-index:1;touch-action:pan-y;transition:transform .28s cubic-bezier(.16,1,.3,1)}
  #t360Admin .glisse.suit .msg{transition:none}
  #t360Admin .glisse .suppr{position:absolute;top:1px;right:1px;bottom:1px;width:104px;border:0;border-radius:0 11px 11px 0;background:#ef4444;color:#fff;font:600 14.5px/1 Inter,sans-serif;cursor:pointer;visibility:hidden}
  #t360Admin .glisse.bouge .suppr{visibility:visible}
  #t360Admin .glisse.part{transition:max-height .28s cubic-bezier(.16,1,.3,1),margin .28s cubic-bezier(.16,1,.3,1),opacity .2s cubic-bezier(.16,1,.3,1);max-height:0!important;margin-bottom:0;opacity:0}
  #t360Admin .vide{color:#9b9b9f;font-size:14px}
  html.t360-appli .formation-deconnexion,html.t360-appli .logoutBtn{background:rgba(220,60,60,.14)!important;border:1px solid rgba(220,60,60,.35)!important;color:#f1b4b4!important;border-radius:10px}
  html.t360-appli .formation-deconnexion:hover,html.t360-appli .logoutBtn:hover{background:rgba(220,60,60,.22)!important}
  html.t360-appli{--t360-bas:max(env(safe-area-inset-bottom,0px),18px);--t360-barre:calc(64px + var(--t360-bas))}
  html.t360-appli.t360-connecte body{padding-bottom:var(--t360-barre)!important}
  #t360Barre{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;height:var(--t360-barre);padding-bottom:var(--t360-bas);display:none;grid-auto-flow:column;grid-auto-columns:1fr;background:#0b0b0d;border-top:1px solid rgba(172,134,43,.55);box-shadow:0 -6px 18px rgba(0,0,0,.45);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-family:inherit}
  html.t360-connecte #t360Barre{display:grid}
  /* 29/12 (Manu, bandeau flou) : iOS 26 floute lui-même le haut d'une appli installée, sauf s'il y trouve un bandeau fixe, large et d'une COULEUR UNIE. Un dégradé n'est pas une couleur pour lui : ne jamais en remettre ici, ni transparence, ni flou. Contrôle : outils/bandeau-net-banc.mjs */
  #t360Bandeau{display:none}
  html.t360-appli.t360-connecte.t360-avec-bandeau #t360Bandeau{display:grid;grid-template-columns:41px 41px minmax(0,1fr) auto minmax(0,1fr) 46px 36px;align-items:center;position:fixed;left:0;right:0;top:0;z-index:2147483001;padding:calc(env(safe-area-inset-top,0px) + 6px) 16px 10px;background:#000;border-bottom:1px solid rgba(255,255,255,.06);transition:transform .35s cubic-bezier(0.16,1,0.3,1)}
  html.t360-appli.t360-avec-bandeau #t360Bandeau.cache{transform:translateY(-100%)}
  #t360Bandeau .t360-bd-b{display:grid;place-items:center;width:36px;height:36px;padding:0;border-radius:12px;cursor:pointer;color:#fff;border:1px solid rgba(255,255,255,.07);background:#16161a;box-shadow:inset 0 1px 0 rgba(255,255,255,.04);position:relative;overflow:visible;font:700 13px/1 Inter,sans-serif}
  #t360Bandeau .t360-bd-b svg{width:23px;height:23px}
  #t360Bandeau .t360-bd-bo svg{width:26px;height:26px}
  #t360Bandeau .t360-bd-moi{grid-column:1;overflow:hidden;width:38px;height:38px;border-color:rgba(255,255,255,.14)}
  #t360Bandeau .t360-bd-moi img{width:100%;height:100%;object-fit:cover;border-radius:11px}
  #t360Bandeau .t360-bd-logo{grid-column:4;display:block;height:33px;width:176px;max-width:52vw;background:url('/assets/marque/t360-logo-metal.png?v=3') center/contain no-repeat;filter:drop-shadow(0 2px 8px rgba(212,175,55,.2))}
  #t360Bandeau .t360-bd-bo{grid-column:6;justify-self:start}
  #t360Bandeau > span{grid-column:6}
  #t360Bandeau .t360-bd-cert{grid-column:2;justify-self:end}
  #t360Bandeau .t360-bd-adm{grid-column:2;justify-self:end;position:relative}
  html.t360-appli.t360-avec-bandeau body #communauteApp > .cm-burger{top:calc(env(safe-area-inset-top,0px) + 62px)!important;z-index:6!important}
  #t360Bandeau .t360-bd-adm svg{width:24px;height:24px}
  #t360Bandeau .t360-bd-nb{position:absolute;top:-6px;right:-6px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#ef4444;color:#fff;font:700 10.5px/17px Inter,sans-serif;font-style:normal;text-align:center}
  #t360Bandeau .t360-bd-b.t360-bd-cert,#t360Bandeau .t360-bd-b.t360-bd-cert.est-certifie{background:none!important;border:0!important;box-shadow:none!important}
  #t360Bandeau .t360-bd-cert svg{width:31px;height:31px;overflow:visible}
  #t360Bandeau .t360-bd-cert .c-ext,#t360Bandeau .t360-bd-cert .c-int,#t360CertPop .cp-badge .c-ext,#t360CertPop .cp-badge .c-int{fill:none;stroke:rgba(255,255,255,.45);stroke-width:3.4;stroke-linejoin:round}
  #t360Bandeau .t360-bd-cert .c-int,#t360CertPop .cp-badge .c-int{stroke-width:2;fill:rgba(255,255,255,.04)}
  #t360Bandeau .t360-bd-cert text,#t360CertPop .cp-badge text{font:800 19px/1 'JetBrains Mono',ui-monospace,monospace;fill:rgba(255,255,255,.55);letter-spacing:-1px}
  #t360Bandeau .t360-bd-cert.est-certifie{border-color:rgba(232,184,75,.55);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 0 14px -3px rgba(232,184,75,.55)}
  #t360Bandeau .t360-bd-cert.est-certifie .c-ext,#t360Bandeau .t360-bd-cert.est-certifie .c-int,#t360CertPop .cp-badge.est-certifie .c-ext,#t360CertPop .cp-badge.est-certifie .c-int{stroke:url(#t360CertOr)}
  #t360Bandeau .t360-bd-cert.est-certifie .c-int,#t360CertPop .cp-badge.est-certifie .c-int{fill:rgba(16,185,129,.14)}
  #t360Bandeau .t360-bd-cert.est-certifie text,#t360CertPop .cp-badge.est-certifie text{fill:url(#t360CertOr)}
  #t360Bandeau .t360-bd-cert.est-certifie svg,#t360CertPop .cp-badge.est-certifie svg{filter:drop-shadow(0 0 5px rgba(16,185,129,.6))}
  #t360CertPop{position:fixed;inset:0;z-index:2147483005;display:grid;place-items:center;padding:20px}
  #t360CertPop .cp-voile{position:absolute;inset:0;background:rgba(0,0,0,.6);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  #t360CertPop .cp-carte{position:relative;width:min(100%,380px);max-height:86vh;overflow:auto;background:linear-gradient(180deg,#1d1d22,#121215);border:1px solid rgba(232,184,75,.35);border-radius:22px;padding:26px 22px 22px;color:#ececee;font-family:Inter,-apple-system,sans-serif;text-align:center;box-shadow:0 30px 60px -20px rgba(0,0,0,.9);animation:t360-cp .45s cubic-bezier(0.16,1,0.3,1)}
  @keyframes t360-cp{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}
  #t360CertPop .cp-x{position:absolute;top:10px;right:12px;width:34px;height:34px;border:0;border-radius:12px;background:rgba(255,255,255,.06);color:#fff;font-size:22px;line-height:34px;cursor:pointer}
  #t360CertPop .cp-badge svg{width:84px;height:84px;overflow:visible}
  #t360CertPop .cp-badge text{font-size:19px}
  #t360CertPop h3{margin:12px 0 6px;font-size:20px;font-weight:700;color:#fff}
  #t360CertPop .cp-sous{margin:0 0 16px;font-size:14px;line-height:1.45;color:rgba(236,236,238,.7)}
  #t360CertPop .cp-etapes{list-style:none;counter-reset:e;margin:0 0 18px;padding:0;text-align:left;display:grid;gap:10px}
  #t360CertPop .cp-etapes li{counter-increment:e;position:relative;padding:12px 12px 12px 46px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
  #t360CertPop .cp-etapes li::before{content:counter(e);position:absolute;left:12px;top:12px;width:24px;height:24px;border-radius:8px;background:rgba(232,184,75,.16);color:#e8b84b;font:700 13px/24px 'JetBrains Mono',monospace;text-align:center}
  #t360CertPop .cp-etapes b{display:block;font-size:14.5px;color:#fff;margin-bottom:3px}
  #t360CertPop .cp-etapes span{display:block;font-size:13px;line-height:1.45;color:rgba(236,236,238,.68)}
  #t360CertPop .cp-btn{width:100%;height:46px;border:0;border-radius:14px;background:linear-gradient(180deg,#f3d886,#d4af37 55%,#a8832c);color:#1a1306;font:700 15px Inter,sans-serif;cursor:pointer}
  html.t360-appli.t360-avec-bandeau body #communauteApp .ac--v2 .ac-hello{margin:0!important}
  #t360Bandeau .t360-bd-cloche{grid-column:7;justify-self:end}
  #t360Bandeau .t360-bd-cloche i{position:absolute;top:-6px;right:-6px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#ef4444;color:#fff;font:700 10.5px/17px Inter,sans-serif;font-style:normal;text-align:center}
  html.t360-appli.t360-avec-bandeau .sidebar-toggle{top:calc(env(safe-area-inset-top,0px) + 62px)!important;z-index:2147483000!important;transition:top .35s cubic-bezier(0.16,1,0.3,1)}
  html.t360-appli.t360-avec-bandeau:is(.t360-o-journal,.t360-o-coach) body.sidebar-open #t360Bandeau{transform:translateY(-100%)}
  html.t360-appli.t360-avec-bandeau.t360-bd-cache .sidebar-toggle{top:calc(env(safe-area-inset-top,0px) + 10px)!important}
  html.t360-appli #dashboard.dash-edit [data-block-id]{animation:t360-remue .3s linear infinite alternate}
  html.t360-appli #dashboard.dash-edit [data-block-id]:nth-child(2n){animation-delay:-.13s;animation-duration:.3s}
  html.t360-appli #dashboard.dash-edit [data-row-block]{animation:none}
  html.t360-appli #dashboard [data-block-id]{-webkit-touch-callout:none}
  @keyframes t360-remue{from{rotate:-.7deg}to{rotate:.7deg}}
  html.t360-appli #mobileDashEditBtn{display:none!important}
  html.t360-appli:not(.t360-o-journal):not(.t360-o-coach) .sidebar-toggle{display:none!important}
  html.t360-appli.t360-avec-bandeau body #communauteApp .ac--v2 .ac-hello > *,html.t360-appli.t360-avec-bandeau body #communauteApp .ac--v2 .ac-hello > * > *,html.t360-appli.t360-avec-bandeau body #communauteApp .ac--v2 .ac-hello > * > * > *{display:none!important;visibility:hidden!important}
  html.t360-appli.t360-avec-bandeau #communauteApp{padding-top:calc(env(safe-area-inset-top,0px) + 52px)!important}
  html.t360-appli.t360-avec-bandeau #communauteApp .ac--v2 .ac-hello{height:0!important;min-height:0!important;padding:0!important;margin:0 0 18px!important;border:0!important;overflow:visible!important}
  html.t360-appli.t360-avec-bandeau #communauteApp .ac--v2 .ac-hello > *{display:none!important}
  html.t360-appli #dashFloatPanel{bottom:calc(var(--t360-barre,64px) + env(safe-area-inset-bottom,0px) + 18px)!important;z-index:2147483003!important;left:50%!important;right:auto!important;top:auto!important;transform:translateX(-50%)!important;width:min(92vw,360px)}
  html.t360-appli #dashFloatPanel [data-grip]{cursor:default!important;pointer-events:none}
  html.t360-appli #dashboard{-webkit-user-select:none;user-select:none}
  
  html.t360-appli.t360-avec-bandeau body{padding-top:calc(env(safe-area-inset-top,0px) + 54px)!important}
  html.t360-appli.t360-avec-bandeau #t360Notifs,html.t360-appli.t360-avec-bandeau #t360Commu{padding-top:calc(env(safe-area-inset-top,0px) + 72px)}
  #t360Barre button{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;padding:0;background:none;border:0;color:#c4c4c8;font-size:12px;font-weight:600;letter-spacing:.02em;cursor:pointer;-webkit-tap-highlight-color:transparent}
  #t360Barre button[hidden]{display:none}
  #t360Barre button svg{width:23px;height:23px;padding:4px 11px;border-radius:15px;box-sizing:content-box;transition:background-color .25s cubic-bezier(0.16,1,0.3,1),box-shadow .25s cubic-bezier(0.16,1,0.3,1)}
  #t360Barre button{color:#a9a8ad}
  #t360Barre button.actif svg{background:rgba(232,184,75,.16);box-shadow:inset 0 0 0 1px rgba(232,184,75,.35)}
  #t360Barre button span{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important}
  #t360Barre .t360-pastille{top:10px}
  #t360Barre .t360-direct{top:13px}
  #t360Barre button.actif{color:#f3d585}
  .t360-pastille{position:absolute;top:5px;left:calc(50% + 6px);min-width:17px;height:17px;padding:0 5px;border-radius:9px;background:#ef4444;color:#fff;font-size:10.5px;font-weight:700;line-height:17px;text-align:center;border:2px solid #050506;box-sizing:content-box}
  .t360-pastille[hidden]{display:none!important}
  .t360-direct{position:absolute;top:8px;left:calc(50% + 9px);width:9px;height:9px;border-radius:50%;background:#ef4444;border:2px solid #050506}
  .t360-direct[hidden]{display:none!important}
  #t360Commu{position:fixed;left:0;right:0;top:0;bottom:var(--t360-barre);z-index:2147482990;background:#050506;display:none;color:#ececee;padding:calc(env(safe-area-inset-top,0px) + 18px) 18px 24px}
  #t360Commu.ouvert{display:block}
  #t360Commu .in{max-width:560px;margin:0 auto}
  #t360Commu h2{font-size:20px;margin:0 0 14px;color:${OR}}
  #t360Commu p{color:#c9c9cc;font-size:15px;line-height:1.55;margin:0 0 12px}
  #t360Live,#t360Notifs{position:fixed;left:0;right:0;top:0;bottom:var(--t360-barre);z-index:2147482990;background:#050506;display:none}
  #t360Live.ouvert,#t360Notifs.ouvert{display:block}
  #t360Live iframe{width:100%;height:100%;border:0;display:block;background:#050506}
  #t360Live .vide{display:flex;height:100%;align-items:center;justify-content:center;color:#c9c9cc;font-size:15px;padding:24px;text-align:center}
  #t360Notifs{overflow:auto;color:#ececee;padding:calc(env(safe-area-inset-top,0px) + 18px) 18px 24px}
  #t360Notifs .in{max-width:560px;margin:0 auto}
  #t360Notifs h2{font-size:20px;margin:0 0 14px;color:${OR}}
  #t360Notifs .t360-entete{display:flex;align-items:center;gap:10px;margin:0 0 14px}
  #t360Notifs .t360-entete h2{margin:0;flex:1}
  #t360Notifs .t360-reglages{display:inline-flex;align-items:center;gap:6px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#ececee;border-radius:999px;padding:7px 13px 7px 10px;font-size:14px;font-weight:600;cursor:pointer}
  #t360Notifs .t360-reglages svg{width:18px;height:18px}
  #t360Notifs .t360-retour{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#ececee;cursor:pointer;flex:0 0 auto}
  #t360Notifs .t360-retour svg{width:20px;height:20px}
  #t360Notifs h3{font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:#9b9b9f;margin:22px 0 8px}
  .t360-ligne{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border:1px solid rgba(255,255,255,.08);border-radius:12px;margin-bottom:8px;background:rgba(255,255,255,.03)}
  .t360-ligne small{display:block;color:#9b9b9f;font-size:12px;margin-top:2px}
  .t360-inter{position:relative;width:46px;height:28px;flex:0 0 auto;border-radius:14px;background:#3a3a3f;border:0;cursor:pointer;transition:background .15s}
  .t360-inter::after{content:'';position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .15s}
  .t360-inter[aria-checked="true"]{background:${OR}}
  .t360-inter[aria-checked="true"]::after{transform:translateX(18px)}
  .t360-inter:disabled{opacity:.4}
  .t360-btn{border:2px solid ${OR};color:${OR};background:transparent;border-radius:10px;padding:9px 16px;font-weight:700;font-size:14px;cursor:pointer}
  .t360-btn.plein{background:${OR};color:#050506}
  .t360-notif{padding:11px 14px;border-radius:12px;margin-bottom:6px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);cursor:pointer}
  .t360-notif.neuve{border-color:rgba(172,134,43,.55)}
  .t360-notif__tag{display:inline-block;font-style:normal;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#d4af37;margin-bottom:3px}
  .t360-notif b{display:block;font-size:14px}
  .t360-notif span{display:block;font-size:13px;color:#c9c9cc;margin-top:2px}
  .t360-notif time{display:block;font-size:11px;color:#8a8a8f;margin-top:4px}
  .t360-etat{font-size:13px;color:#c9c9cc;margin:6px 0 0}
  #t360Demande{position:fixed;inset:0;z-index:2147483100;background:rgba(5,5,6,.97);display:none;align-items:center;justify-content:center;padding:28px;color:#ececee;text-align:center}
  #t360Demande.ouvert{display:flex}
  #t360Demande .in{max-width:380px}
  #t360Demande h2{color:${OR};font-size:22px;margin:0 0 10px}
  #t360Demande p{color:#c9c9cc;font-size:15px;line-height:1.5;margin:0 0 22px}
  #t360Splash{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:radial-gradient(ellipse 80% 55% at 50% 0%,rgba(232,184,75,.14),transparent 62%),radial-gradient(ellipse 120% 90% at 50% 50%,#101014,#0a0a0d 70%);transition:opacity .35s ease}
  #t360Splash.fin{opacity:0;pointer-events:none}
  #t360Splash i{display:block;width:280px;max-width:80vw;aspect-ratio:2100/394;background:url('/assets/marque/t360-logo-metal.png?v=3') no-repeat center/contain}
  /* 13/12 (Manu) : barre du bas flottante façon Instagram, verre fumé arrondi ; elle se réduit quand on fait défiler vers le bas et revient en entier vers le haut. */
  html.t360-appli #t360Barre{left:12px;right:12px;bottom:calc(var(--t360-bas) - 8px);height:62px;padding:0 6px;border-radius:31px;border:1px solid rgba(255,255,255,.09);border-top-color:rgba(255,255,255,.14);background:rgba(18,18,22,.62);backdrop-filter:blur(22px) saturate(160%);-webkit-backdrop-filter:blur(22px) saturate(160%);box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 12px 30px -10px rgba(0,0,0,.85);transition:left .45s cubic-bezier(0.16,1,0.3,1),right .45s cubic-bezier(0.16,1,0.3,1),height .45s cubic-bezier(0.16,1,0.3,1),bottom .45s cubic-bezier(0.16,1,0.3,1)}
  html.t360-appli #t360Barre button svg{transition:width .45s cubic-bezier(0.16,1,0.3,1),height .45s cubic-bezier(0.16,1,0.3,1),padding .45s cubic-bezier(0.16,1,0.3,1),background-color .25s cubic-bezier(0.16,1,0.3,1)}
  html.t360-appli #t360Barre button.actif svg{padding:7px 14px;border-radius:22px}
  html.t360-appli #t360Barre.reduite{left:18%;right:18%;height:46px;bottom:calc(var(--t360-bas) - 4px)}
  html.t360-appli #t360Barre.reduite button svg{width:19px;height:19px;padding:3px 6px}
  html.t360-appli #t360Barre.reduite button.actif svg{padding:4px 9px}
  html.t360-appli #t360Barre.reduite .t360-pastille{top:4px}
  html.t360-appli #t360Barre.reduite .t360-direct{top:6px}
  /* 13/12 09h19 (Manu) : plus de bande noire autour de la barre flottante ; les pages défilent jusqu'en bas de l'écran, sous le verre, et gardent une marge en fin de page pour ne rien cacher. */
  html.t360-appli #communauteApp{padding-bottom:0!important}
  html.t360-appli #communauteApp .cm-centre{padding-bottom:calc(var(--t360-barre) + 8px)}
  /* 13/12 09h42 (Manu) : dans un salon, la zone d'écriture descend jusqu'à la barre flottante, sans vide entre les deux. */
  html.t360-appli #communauteApp .cm-centre:has(.cm-composer){padding-bottom:0!important}
  /* 25/12 (Manu) : dans la liste des publications d'un salon (Annonces, Positions, Questions, Succès), la zone d'écriture est masquée sur téléphone mais restait comptée : la dernière publication passait SOUS la barre flottante. Avec l'ordre de Discord, c'est la plus récente : elle garde la marge de fin de page. */
  @media (max-width:1023.98px){html.t360-appli #communauteApp .cm-centre:has(.est-forum.forum-liste){padding-bottom:calc(var(--t360-barre) + 8px)!important}}
  html.t360-appli #communauteApp .cm-composer{bottom:0!important;padding-bottom:calc(var(--t360-bas) + 62px)!important}
  html.t360-appli #t360Admin{bottom:0;padding-bottom:calc(var(--t360-barre) + 24px)}
  html.t360-appli #t360Commu,html.t360-appli #t360Notifs{bottom:0;padding-bottom:calc(var(--t360-barre) + 24px)}
  /* 13/12 09h25 (Manu) : icônes de la barre un peu plus grandes, la barre elle-même ne bouge pas. */
  html.t360-appli #t360Barre button svg{width:27px;height:27px}
  html.t360-appli #t360Barre button.actif svg{padding:6px 13px}
  html.t360-appli #t360Barre.reduite button svg{width:22px;height:22px}
  html.t360-appli #t360Barre.reduite button.actif svg{padding:3px 8px}
  /* 13/12 09h28 (Manu) : comme Instagram, icônes plus présentes dans la barre : trait plus épais, gris plus clair, pastille de l'onglet ouvert presque haute comme la barre. Barre inchangée. */
  html.t360-appli #t360Barre button{color:#e6e5e2}
  html.t360-appli #t360Barre button.actif{color:#f3d585}
  html.t360-appli #t360Barre button svg{width:28px;height:28px}
  html.t360-appli #t360Barre svg [stroke-width="1.5"]{stroke-width:2}
  html.t360-appli #t360Barre svg [stroke-width="1.6"]{stroke-width:2.2}
  html.t360-appli #t360Barre button.actif svg{padding:10px 15px;border-radius:24px}
  html.t360-appli #t360Barre.reduite button svg{width:23px;height:23px}
  html.t360-appli #t360Barre.reduite button.actif svg{padding:6px 10px;border-radius:18px}
  /* 13/12 09h31 (Manu) : icônes nettement plus grosses (32 px), barre strictement inchangée. */
  html.t360-appli #t360Barre button svg{width:32px;height:32px}
  html.t360-appli #t360Barre button.actif svg{padding:8px 13px;border-radius:24px}
  html.t360-appli #t360Barre.reduite button svg{width:26px;height:26px}
  html.t360-appli #t360Barre.reduite button.actif svg{padding:5px 9px;border-radius:18px}
  /* 13/12 09h59 (Manu) : comme Instagram, le fond de la barre laisse deviner légèrement ce qui passe dessous. */
  html.t360-appli #t360Barre{background:rgba(18,18,22,.58)!important;backdrop-filter:blur(12px) saturate(150%)!important;-webkit-backdrop-filter:blur(12px) saturate(150%)!important}
  /* 13/12 14h19 (Manu) : taille progressive comme Instagram. --k va de 0 (grande) à 1 (petite) et tout se calcule à partir de lui.
     Pendant le défilement, aucune transition : la barre suit le doigt. Classe .doux = fin en douceur (arrêt, haut de page, toucher). */
  html.t360-appli #t360Barre{--k:0;transition:none;left:calc(12px + var(--k) * (18% - 12px));right:calc(12px + var(--k) * (18% - 12px));height:calc(62px - 16px * var(--k));border-radius:calc(31px - 8px * var(--k));bottom:calc(var(--t360-bas) - 8px + 4px * var(--k))}
  html.t360-appli #t360Barre button svg,html.t360-appli #t360Barre.reduite button svg{transition:background-color .25s cubic-bezier(0.16,1,0.3,1);width:calc(32px - 6px * var(--k));height:calc(32px - 6px * var(--k))}
  html.t360-appli #t360Barre button.actif svg,html.t360-appli #t360Barre.reduite button.actif svg{padding:calc(8px - 3px * var(--k)) calc(13px - 4px * var(--k));border-radius:calc(24px - 6px * var(--k))}
  html.t360-appli #t360Barre .t360-pastille,html.t360-appli #t360Barre.reduite .t360-pastille{top:calc(10px - 6px * var(--k))}
  html.t360-appli #t360Barre .t360-direct,html.t360-appli #t360Barre.reduite .t360-direct{top:calc(13px - 7px * var(--k))}
  html.t360-appli #t360Barre.doux{transition:left .35s cubic-bezier(.16,1,.3,1),right .35s cubic-bezier(.16,1,.3,1),height .35s cubic-bezier(.16,1,.3,1),border-radius .35s cubic-bezier(.16,1,.3,1),bottom .35s cubic-bezier(.16,1,.3,1)}
  html.t360-appli #t360Barre.doux button svg{transition:width .35s cubic-bezier(.16,1,.3,1),height .35s cubic-bezier(.16,1,.3,1),padding .35s cubic-bezier(.16,1,.3,1),border-radius .35s cubic-bezier(.16,1,.3,1),background-color .25s cubic-bezier(0.16,1,0.3,1)}
  html.t360-appli #t360Barre.doux .t360-pastille,html.t360-appli #t360Barre.doux .t360-direct{transition:top .35s cubic-bezier(.16,1,.3,1)}
  #t360Demande .plus-tard{display:block;margin:14px auto 0;background:none;border:0;color:#9b9b9f;font-size:14px;cursor:pointer}
  `;
  document.documentElement.classList.add('t360-appli');
  // 13/12 (Manu) : barre d'état de l'iPhone toujours noire dans l'appli, comme l'Accueil et la Formation.
  try { document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', '#050506')); const sb = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'); if (sb) sb.content = 'black'; } catch {}
  // iPhone : sans viewport-fit=cover, la marge de la barre noire du bas (indicateur d'accueil) vaut 0.
  // App figée comme une vraie app : pas de zoom au pincement ni de dézoom, la barre du bas garde toujours sa taille.
  try { const vp = document.querySelector('meta[name="viewport"]'); if (vp) vp.content = 'width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover'; } catch {}
  try {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
    document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
    let dernier = 0; document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - dernier < 300 && !(e.target.closest && e.target.closest('input,textarea,select,[contenteditable]'))) e.preventDefault(); dernier = n; }, { passive: false });
  } catch {}
  const st = document.createElement('style'); st.id = 't360-appli-style'; st.textContent = css; document.head.appendChild(st);

  // Écran d'ouverture : le logo s'allume comme un écran : un trait de lumière qui s'ouvre puis zoome (~2,3 s) avant d'afficher l'app, à chaque ouverture de l'app (sur iPhone, la mémoire de session survit à la fermeture : on ne s'en sert plus).
  try {
    {
      const sp = document.createElement('div'); sp.id = 't360Splash';
      sp.innerHTML = '<i role="img" aria-label="TRADER 360"></i>';
      document.documentElement.appendChild(sp);
      setTimeout(() => { sp.classList.add('fin'); setTimeout(() => sp.remove(), 350); }, 700);
    }
  } catch {}

  // 13/12 (Manu) : icônes pleines deux tons, même esprit que les icônes de l'accueil ; pas d'écriture.
  const ICONES = {
    accueil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke-width="1.5" d="M4 10.8 12 4l8 6.8V19a1 1 0 0 1-1 1h-4v-5.5h-6V20H5a1 1 0 0 1-1-1z"/></svg>',
    formation: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" stroke="none" d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path fill="currentColor" fill-opacity=".2" stroke-width="1.5" d="M6.5 11.8v4.4c3.2 2.3 7.8 2.3 11 0v-4.4L12 14.5z"/><path stroke-width="1.6" d="M20 10v5"/></svg>',
    journal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke-width="1.5" d="M6 3.5h8.5l4 4V20a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z"/><path fill="currentColor" stroke="none" d="M14.5 3.5v4h4z"/><path stroke-width="1.6" d="M9 12.5h6M9 16h4"/></svg>',
    live: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect fill="currentColor" fill-opacity=".2" stroke-width="1.5" x="3" y="7" width="12.5" height="10" rx="2.5"/><path fill="currentColor" stroke="none" d="m16.5 10.6 4.5-2.6v8l-4.5-2.6z"/></svg>',
    communaute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke-width="1.5" d="M4.5 19.5 6 16a7.5 7.5 0 1 1 3 2.7z"/><circle fill="currentColor" stroke="none" cx="9" cy="11.5" r="1.1"/><circle fill="currentColor" stroke="none" cx="12" cy="11.5" r="1.1"/><circle fill="currentColor" stroke="none" cx="15" cy="11.5" r="1.1"/></svg>',
    notifs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".2" stroke-width="1.5" d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path stroke-width="1.6" d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  };
  const TYPES = [
    { cle: 'live_matin', titre: 'Live du matin', aide: 'Quand la séance du matin commence' },
    { cle: 'live_am', titre: 'Live de l’après-midi', aide: 'Quand la séance de l’après-midi commence' },
    { cle: 'mention', titre: 'Mentions', aide: 'Quand quelqu’un écrit @ton prénom dans le chat du live' },
    // 12/12 (Manu) : Brief et Replays retirés (pas d envoi). Planning le dimanche à 20h, Coaching au début du coaching.
    // 22/12 (Manu, audit de l espace membre) : Replays remis, cette fois avec un vrai envoi, et rappel du journal à 20h30.
    { cle: 'journal', titre: 'Rappel du journal', aide: 'À 20h30 les jours de bourse, si ta séance du jour n’est pas encore notée' },
    { cle: 'replay', titre: 'Replays', aide: 'Quand le replay d’un live est en ligne' },
    { cle: 'planning', titre: 'Planning de la semaine', aide: 'Le dimanche soir, quand le planning de la semaine est publié' },
    { cle: 'coaching', titre: 'Coaching', aide: 'Quand le coaching commence' },
    { cle: 'communaute', titre: 'Messages de la communauté', aide: 'Nouvelles publications, mentions et réponses (réglable salon par salon avec la cloche du salon)' },
  ];

  const $ = (id) => document.getElementById(id);
  const sb = () => window.supabaseClient;
  const E = { onglet: 'accueil', salle: '', liveCharge: false, direct: false, cle: null, reg: null, endpoint: '', prefs: null, demandeFaite: false, demarre: false };
  try { E.prefs = JSON.parse(localStorage.getItem('t360.app.prefs') || 'null'); } catch {}
  const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const estCoach = () => { const u = window.currentUser || {}; return ['coach', 'admin'].includes(u.role); };

  async function jeton() {
    try { const { data } = await sb().auth.getSession(); return (data && data.session && data.session.access_token) || ''; } catch { return ''; }
  }
  async function api(corps) {
    const t = await jeton(); if (!t) throw new Error('session');
    const r = await fetch('/api/app/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(corps) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || ('erreur ' + r.status)); return d;
  }

  /* ---------- Notifications rangées par le service worker (IndexedDB) ---------- */
  const base = () => new Promise((ok, ko) => { const r = indexedDB.open('t360-app', 1); r.onupgradeneeded = () => r.result.createObjectStore('notifs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  async function liste() { try { const db = await base(); return await new Promise((ok) => { const r = db.transaction('notifs').objectStore('notifs').getAll(); r.onsuccess = () => ok(r.result.sort((a, b) => b.ts - a.ts)); r.onerror = () => ok([]); }); } catch { return []; } }
  async function marquerVues(filtre) {
    try { const db = await base(); await new Promise((ok) => { const t = db.transaction('notifs', 'readwrite'); const s = t.objectStore('notifs'); const r = s.getAll();
      r.onsuccess = () => r.result.forEach((n) => { if (!n.vu && (!filtre || filtre(n))) { n.vu = true; s.put(n); } }); t.oncomplete = ok; t.onerror = ok; }); } catch {}
    return majCompteurs();
  }
  const estLive = (n) => /^live/.test(n.type || '');
  /* 08/12, 19h37 (Manu) : le chiffre sur l'icône de l'appli (écran d'accueil du téléphone), comme Messages.
     Il additionne TOUT ce qui attend dans l'appli : les notifications (lives, annonces), la cloche de la
     communauté et, pour un coach, le travailleur. À zéro, l'icône n'a pas de pastille. */
  const BADGE = { push: 0, cloche: 0, admin: 0 };
  function badgeIcone(cle, n) {
    BADGE[cle] = Math.max(0, Number(n) || 0);
    const total = BADGE.push + BADGE.cloche + BADGE.admin;
    try { if ('setAppBadge' in navigator) { if (total) navigator.setAppBadge(total).catch(() => {}); else navigator.clearAppBadge().catch(() => {}); } } catch {}
    try { caches.open('t360-badge').then((c) => c.put('/__t360-badge-autres', new Response(String(BADGE.cloche + BADGE.admin)))).catch(() => {}); } catch {}
  }
  async function majCompteurs() {
    const l = await liste(); const nv = l.filter((n) => !n.vu);
    // Compteur = notifications non vues (icône de l'app + onglet Notifications), comme Discord.
    // Onglet Live : nombre de lives annoncés et pas encore vus, sinon point rouge tant qu'une séance est en direct.
    let cloche = 0; try { cloche = (window.T360Notifs && window.T360Notifs.nonLues) ? window.T360Notifs.nonLues() : 0; } catch {}
    const total = nv.length + cloche, live = nv.filter(estLive).length;
    const p = (id, n) => { const el = $(id); if (!el) return; el.hidden = !n; el.textContent = n > 99 ? '99+' : String(n); };
    p('t360PNotifs', total); p('t360PLive', live);
    // 21/12 09h35 (Manu) : la cloche est en haut à droite de l Accueil, son compteur la suit.
    document.querySelectorAll('[data-ac-cloche-n]').forEach((el) => { el.hidden = !total; el.textContent = total > 99 ? '99+' : String(total); });
    if ($('t360DLive')) $('t360DLive').hidden = !E.direct || live > 0;
    badgeIcone('push', nv.length);
    return l;
  }

  /* ---------- Barre d'onglets ---------- */
  /* 21/12 11h23 (Manu) : le badge de certification à côté du profil. Pâle tant que la certification n est pas
     obtenue, doré et lumineux une fois l examen final réussi. Un toucher ouvre une fenêtre qui dit quoi faire.
     Les conditions viennent du code de la formation (formation-donnees.js moduleTermine, supabase-formation.js
     certOuverte, formation-certification.js seuil 0,8). */
  const CERT_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="t360CertOr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b7f5d2"/><stop offset=".45" stop-color="#34d399"/><stop offset="1" stop-color="#0f9d6b"/></linearGradient></defs>'
    + '<path class="c-ext" d="M32 3.5 56.7 17.75v28.5L32 60.5 7.3 46.25v-28.5Z"/><path class="c-int" d="M32 10.5 50.6 21.25v21.5L32 53.5 13.4 42.75v-21.5Z"/>'
    + '<text x="32" y="38.8" text-anchor="middle">360</text></svg>';
  const certEtat = { ok: false, date: null };
  async function lireCertification() {
    const c = window.supabaseClient; if (!c) return;
    try {
      const { data: s } = await c.auth.getSession(); const id = s && s.session && s.session.user && s.session.user.id; if (!id) return;
      const { data } = await c.from('formation_quiz_resultats').select('created_at').eq('user_id', id).eq('module_cle', '10').eq('reussi', true).order('created_at', { ascending: true }).limit(1);
      certEtat.ok = Array.isArray(data) && data.length > 0; certEtat.date = certEtat.ok ? data[0].created_at : null;
      document.querySelectorAll('.t360-bd-cert').forEach((b) => { b.classList.toggle('est-certifie', certEtat.ok); b.setAttribute('aria-label', certEtat.ok ? 'Trader 360 certifié' : 'Certification Trader 360 : pas encore obtenue'); });
    } catch {}
  }
  function fenetreCertification() {
    const vieille = document.getElementById('t360CertPop'); if (vieille) vieille.remove();
    const f = document.createElement('div'); f.id = 't360CertPop';
    const date = certEtat.date ? new Date(certEtat.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    f.innerHTML = '<div class="cp-voile" data-cp-fermer></div><div class="cp-carte" role="dialog" aria-label="Certification Trader 360">'
      + '<button type="button" class="cp-x" data-cp-fermer aria-label="Fermer">×</button>'
      + '<div class="cp-badge ' + (certEtat.ok ? 'est-certifie' : '') + '">' + CERT_SVG + '</div>'
      + (certEtat.ok
        ? '<h3>Tu es Trader 360 certifié</h3><p class="cp-sous">' + (date ? 'Examen final réussi le ' + date + '.' : 'Examen final réussi.') + ' Ton badge vert s’affiche à côté de ta photo.</p>'
          + '<button type="button" class="cp-btn" data-cp-formation>Voir ma formation</button>'
        : '<h3>Obtenir ta certification</h3><p class="cp-sous">Le badge s’allume en vert quand tu as validé ces deux étapes.</p>'
          + '<ol class="cp-etapes"><li><b>Termine les modules 01 à 08</b><span>7 bis compris. Un module est terminé quand son quiz est réussi, ou, s’il n’a pas de quiz, quand tous ses chapitres sont vus. L’Introduction et le module 09 « Pour aller plus loin » ne comptent pas.</span></li>'
          + '<li><b>Réussis l’examen final</b><span>Le module 10 s’ouvre une fois les modules terminés. Il mêle questions et exercices sur graphique. Il faut au moins 80 % de bonnes réponses.</span></li></ol>'
          + '<button type="button" class="cp-btn" data-cp-formation>Continuer ma formation</button>')
      + '</div>';
    document.body.appendChild(f);
    f.addEventListener('click', (e) => {
      if (e.target.closest('[data-cp-fermer]')) f.remove();
      else if (e.target.closest('[data-cp-formation]')) { f.remove(); aller('formation'); }
    });
  }
  function construire() {
    const b = document.createElement('nav'); b.id = 't360Barre'; b.setAttribute('aria-label', 'Application Trader 360');
    b.innerHTML =
      '<button type="button" data-onglet="accueil" id="t360OAccueil">' + ICONES.accueil + '<span>Accueil</span></button>' +
      '<button type="button" data-onglet="formation">' + ICONES.formation + '<span>Formation et bonus</span></button>' +

      // 21/12 09h35 (Manu) : le Live en gros rond doré au centre exact de la barre, la cloche monte en haut à
      // droite de l Accueil, le profil prend sa place en bas à droite. L onglet Notifications reste joignable par la cloche.
      '<button type="button" data-onglet="live">' + ICONES.live + '<span>Live</span><i class="t360-pastille" id="t360PLive" hidden></i><i class="t360-direct" id="t360DLive" hidden></i></button>' +
      // 21/12 09h52 (Manu) : le profil remonte en haut à gauche de l Accueil. Il reste 5 boutons, le Live au milieu.
      '<button type="button" data-onglet="journal" id="t360OJournal">' + ICONES.journal + '<span>Journal</span></button>' +
      '<button type="button" data-onglet="communaute" id="t360OCommu">' + ICONES.communaute + '<span>Communauté</span></button>' +
      '<button type="button" data-onglet="notifs" class="t360-onglet-cache" tabindex="-1" aria-hidden="true">' + ICONES.notifs + '<span>Notifications</span><i class="t360-pastille" id="t360PNotifs" hidden></i></button>';
    document.body.appendChild(b);
    // 21/12 10h41 (Manu) : le bandeau noir de l Accueil (profil, logo, cloche, Back-office des coachs) sur tous
    // les onglets sauf le Live (l Accueil garde le sien, avec le réglage des blocs). Il se cache quand on descend
    // et revient quand on remonte, comme Instagram.
    const bd = document.createElement('header'); bd.id = 't360Bandeau'; bd.setAttribute('aria-label', 'Trader 360');
    bd.innerHTML = '<button type="button" class="t360-bd-b t360-bd-moi" data-profil-ouvrir data-profil-rond aria-haspopup="dialog" aria-label="Mon profil"></button>' +
      '<button type="button" class="t360-bd-b t360-bd-cert" aria-label="Certification Trader 360 : pas encore obtenue" aria-haspopup="dialog">' + CERT_SVG + '</button>' +
      '<i class="t360-bd-logo" role="img" aria-label="Trader 360"></i>' +
      '<span class="t360-bd-place"></span>' +
      '<button type="button" class="t360-bd-b t360-bd-cloche" aria-label="Notifications"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><i data-ac-cloche-n hidden></i></button>';
    document.body.appendChild(bd);
    bd.querySelector('.t360-bd-cloche').addEventListener('click', () => aller('notifs'));
    bd.querySelector('.t360-bd-cert').addEventListener('click', fenetreCertification);
    lireCertification(); setTimeout(lireCertification, 4000); setInterval(lireCertification, 10 * 60 * 1000);
    // 21/12 11h20 (Manu) : le Back-office des coachs apparaît dès que le rôle est connu (il ne l est pas toujours à la construction).
    const BO_HTML = '<button type="button" class="t360-bd-b t360-bd-bo" aria-label="Back-office"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3.4" width="18" height="17.2" rx="4" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="6.6" y="12.4" width="2.6" height="5" rx="1.1" fill="currentColor"/><rect x="10.7" y="9.6" width="2.6" height="7.8" rx="1.1" fill="currentColor"/><rect x="14.8" y="6.8" width="2.6" height="10.6" rx="1.1" fill="currentColor"/></svg></button>';
    const majBandeauCoach = () => {
      if (!estCoach()) return;
      // 22/12 8h36 (Manu) : pour les coachs (Manu, Nadir), le travailleur (panneau Admin : CEO, replays,
      // rapports, brief) prend la place du badge de certification, avec son compteur.
      const cert = bd.querySelector('.t360-bd-cert');
      if (cert) {
        const a = document.createElement('button'); a.type = 'button'; a.className = 't360-bd-b t360-bd-adm'; a.setAttribute('aria-label', 'Admin');
        a.innerHTML = ICONE_ADMIN + '<i class="t360-bd-nb" data-ac-admin-nb hidden></i>';
        a.addEventListener('click', ouvrirAdmin); cert.replaceWith(a);
        try { poserBoutonAdmin(); majAdmin(); } catch {}
      }
      const place = bd.querySelector('.t360-bd-place'); if (!place) return;
      place.outerHTML = BO_HTML;
      const b2 = bd.querySelector('.t360-bd-bo'); if (b2) b2.addEventListener('click', () => { try { window.Communaute.quitterVers('coach'); } catch {} });
    };
    majBandeauCoach(); let essaisBo = 0; const tBo = setInterval(() => { majBandeauCoach(); if ((!bd.querySelector('.t360-bd-place') && !(estCoach() && bd.querySelector('.t360-bd-cert'))) || ++essaisBo > 60) clearInterval(tBo); }, 1000);
    let dernierY = new WeakMap();
    document.addEventListener('scroll', (e) => {
      if (!document.documentElement.classList.contains('t360-avec-bandeau')) return;
      const el = e.target === document ? document.scrollingElement : e.target; if (!el || el.nodeType !== 1) return;
      const y = el.scrollTop || 0, avant = dernierY.get(el) || 0; dernierY.set(el, y);
      bd.classList.remove('cache'); // 21/12 13h42 (Manu) : le bandeau reste toujours visible, il ne se cache plus au défilement.
      document.documentElement.classList.toggle('t360-bd-cache', bd.classList.contains('cache'));
    }, { capture: true, passive: true });
    // 21/12 10h59 (Manu) : sur le journal aussi, un appui de 2 s sur un bloc ouvre la personnalisation
    // (les blocs tremblent et se déplacent, comme sur l Accueil).
    let appuiJ = null, jx = 0, jy = 0;
    const annulerJ = () => { clearTimeout(appuiJ); appuiJ = null; };
    document.addEventListener('pointerdown', (e) => {
      const b = e.target.closest && e.target.closest('#dashboard [data-block-id]');
      const d = document.getElementById('dashboard');
      if (!b || !d || d.classList.contains('dash-edit') || typeof window.personnaliserDashboard !== 'function') return;
      jx = e.clientX; jy = e.clientY; annulerJ();
      appuiJ = setTimeout(() => { appuiJ = null; try { window.personnaliserDashboard(); } catch {} }, 2000);
    }, true);
    document.addEventListener('pointermove', (e) => { if (appuiJ && Math.hypot(e.clientX - jx, e.clientY - jy) > 10) annulerJ(); }, true);
    ['pointerup', 'pointercancel', 'scroll'].forEach((t) => document.addEventListener(t, annulerJ, true));
    // Le rond Profil de la barre suit la photo (comme ceux de l Accueil).
    [400, 2500, 6000].forEach((t) => setTimeout(() => { try { if (window.T360Profil) { if (window.T360Profil.majRonds) window.T360Profil.majRonds(); if (window.T360Profil.preparerRonds) window.T360Profil.preparerRonds(); } } catch {} }, t));
    const live = document.createElement('div'); live.id = 't360Live'; live.innerHTML = '<div class="vide">Chargement de la salle live…</div>'; document.body.appendChild(live);
    const cm = document.createElement('div'); cm.id = 't360Commu'; cm.innerHTML = '<div class="in"><h2>Communauté</h2><p>L’espace d’échange entre membres de TRADER 360 arrive très bientôt dans l’app.</p><p>Tu pourras y discuter avec les autres membres et les coachs, partager tes trades et suivre les annonces.</p></div>'; document.body.appendChild(cm);
    const nt = document.createElement('div'); nt.id = 't360Notifs'; nt.innerHTML = '<div class="in"></div>'; document.body.appendChild(nt);
    const dm = document.createElement('div'); dm.id = 't360Demande'; dm.innerHTML = '<div class="in"><h2>Active les notifications</h2><p>Sois prévenu dès qu’un live commence et quand on te mentionne dans le chat. Tu choisis ensuite lesquelles tu reçois.</p><button type="button" class="t360-btn plein" id="t360DemOui">Activer</button><button type="button" class="plus-tard" id="t360DemNon">Plus tard</button></div>';
    document.body.appendChild(dm);
    b.addEventListener('click', (e) => { const x = e.target.closest('[data-onglet]'); if (!x) return;
      // 31/12 19h19 (Emmanuel) : même fenêtre que le menu du site, Espace Formation, Espace Bourse, Espace Swing.
      if (x.dataset.onglet === 'formation' && window.FormationBonus) { window.FormationBonus.choisir(() => aller('formation')); return; }
      aller(x.dataset.onglet); });
    // 13/12 14h19 (Manu) : comme Instagram, la barre suit le doigt. k va de 0 (grande) à 1 (petite) :
    // environ 180 px de défilement (13/12 14h25, Manu : 90 px trop rapide) pour passer de l'une à l'autre, retour à 0 en haut de page (moins de 12 px),
    // fin en douceur vers 0 ou 1 après 160 ms sans mouvement, retour en grand au toucher.
    // Modèle : barre du bas de Bourse 360 (preview v4.72). Ici plusieurs zones défilent : chacune garde sa position.
    (() => {
      const derniers = new WeakMap(); let k = 0, tFin = null, dernierEl = null;
      const poser = (v, doux) => {
        k = Math.max(0, Math.min(1, v));
        b.classList.toggle('doux', !!doux);
        b.style.setProperty('--k', k.toFixed(3));
        b.classList.toggle('reduite', k > 0.5);
      };
      document.addEventListener('scroll', (e) => {
        const el = e.target === document ? (document.scrollingElement || document.documentElement) : e.target;
        if (!el || el.nodeType !== 1 || b.contains(el)) return;
        const y = el.scrollTop, avant = derniers.has(el) ? derniers.get(el) : y; derniers.set(el, y); dernierEl = el;
        if (y < 12) poser(0, true); else poser(k + (y - avant) / 180, false);
        clearTimeout(tFin);
        tFin = setTimeout(() => { const yy = dernierEl ? dernierEl.scrollTop : 0; if (yy >= 12 && k > 0 && k < 1) poser(k > 0.5 ? 1 : 0, true); }, 160);
      }, { capture: true, passive: true });
      b.addEventListener('touchstart', () => poser(0, true), { passive: true });
      b.addEventListener('mousedown', () => poser(0, true));
      b.addEventListener('click', () => poser(0, true));
    })();
    $('t360DemOui').addEventListener('click', async () => { dm.classList.remove('ouvert'); await activer(); if (E.onglet === 'notifs') rendreNotifs(); });
    $('t360DemNon').addEventListener('click', () => dm.classList.remove('ouvert'));
    // Le bouton « Live » de l'espace formation ouvre l'onglet Live de l'app (la nouvelle salle).
    document.addEventListener('click', (e) => { const x = e.target.closest && e.target.closest('#formationApp [data-go="live"]'); if (x) { e.preventDefault(); e.stopImmediatePropagation(); aller('live'); } }, true);
  }

  function marquer(o) {
    // 31/12 11h34 (Manu, capture) : le menu du journal resté « ouvert » après un changement d onglet gardait le
    // bandeau du haut caché partout, avec un trou à sa place. Changer d onglet referme ce menu.
    if (document.body.classList.contains('sidebar-open') && typeof window.closeSidebar === 'function') window.closeSidebar();
    document.querySelectorAll('#t360Barre [data-onglet]').forEach((x) => x.classList.toggle('actif', x.dataset.onglet === o));
    // 21/12 11h10 (Manu) : le même bandeau, à la même taille, sur tous les onglets sauf le Live (Accueil compris).
    document.documentElement.classList.toggle('t360-avec-bandeau', !!o && o !== 'live');
    document.documentElement.classList.toggle('t360-o-journal', o === 'journal');
    document.documentElement.classList.toggle('t360-o-coach', o === 'coach'); }

  // Onglet Communauté : il apparaît tout seul le jour où la communauté de Nadir est en ligne (window.Communaute).
  const commu = () => window.Communaute && typeof window.Communaute.ouvrir === 'function' ? window.Communaute : null;
  /* 22/12 (Manu, signalé par Nadir) : le Back-office s ouvrait DERRIÈRE les Notifications ou le panneau Admin,
     et le menu de l espace coach (qui mène au back-office) restait caché hors de l onglet Journal. */
  function versCoach() {
    try { window.T360Notifs && window.T360Notifs.fermer(); } catch {}
    clearInterval(guetAccueil);
    ['t360Live', 't360Notifs', 't360Commu', 't360Admin'].forEach((i) => { if ($(i)) $(i).classList.remove('ouvert'); });
    E.notifsVue = 'liste'; E.onglet = 'coach'; E.section = ''; marquer('coach');
  }
  function aller(o) {
    try { window.T360Notifs && window.T360Notifs.fermer(); } catch {}
    const surCommu = (x) => x === 'communaute' || x === 'accueil';
    if (surCommu(E.onglet) && !surCommu(o) && commu()) { try { commu().fermer(); } catch {} }
    if (o !== 'notifs') E.notifsVue = 'liste'; // on revient toujours sur la liste en rouvrant l'onglet
    E.onglet = o; marquer(o);
    if ($('t360Bandeau')) $('t360Bandeau').classList.remove('cache'); document.documentElement.classList.remove('t360-bd-cache');
    if (o !== 'journal') E.section = ''; memoriserPlace();
    $('t360Live').classList.toggle('ouvert', o === 'live');
    $('t360Notifs').classList.toggle('ouvert', o === 'notifs');
    $('t360Commu').classList.toggle('ouvert', o === 'communaute' && !commu());
    if ($('t360Admin')) $('t360Admin').classList.remove('ouvert');
    if (o === 'formation') { if (window.Acces) window.Acces.entrer('formation'); }
    else if (o === 'journal') {
      // 04/12, 17h47 (Manu) : pour un coach, l onglet Journal ouvre SON journal perso, plus le
      // back-office (qui a son propre bouton sur l Accueil). S il regardait le journal d un élève,
      // il en sort d abord : jamais les trades de l élève à la place des siens.
      if (estCoach() && window.CoachView && window.CoachView.isActive && window.CoachView.isActive()) { window.CoachView.exit('/journal'); return; }
      if (window.Acces) window.Acces.entrer('journal');
      if (estCoach() && window.showSection) { try { window.showSection('dashboard'); } catch {} }
      // 04/12, 17h53 (Manu) : le journal d un coach s ouvrait vide (pas de calendrier). À la
      // connexion, un coach atterrit dans le back-office et ses données de journal ne sont
      // jamais chargées. On les charge à la première ouverture de l onglet Journal.
      // 23/12 : l Accueil les charge déjà ; un seul chargement par page, partagé avec le site.
      if (estCoach() && window.Acces && window.Acces.chargerJournalCoach) window.Acces.chargerJournalCoach();
    } else if (o === 'live') { ouvrirLive(); marquerVues(estLive); }
    else if (o === 'notifs') { rendreNotifs(); }
    else if (o === 'communaute' && commu()) { try { commu().ouvrir(E.salonVoulu || 'cafe'); } catch {} E.salonVoulu = ''; } // 13/12 (Manu) : l'onglet Communauté ouvre le salon de discussion (Café)
    else if (o === 'accueil') { if (commu()) { try { commu().ouvrir('accueil'); } catch {} veillerAccueil(); } else aller('formation'); }
  }
  /* 13/12 21h41 (Manu) : toucher une notification (dans la liste ou sur l'écran verrouillé) ouvre ce
     dont elle parle. Planning → le planning de la semaine sur l'Accueil ; live, coaching et mention
     (le chat de la salle) → l'onglet Live ; message de la communauté → la Communauté. */
  function destination(type, url, titre) {
    let o = ''; try { o = new URL(url || '', location.origin).searchParams.get('onglet') || ''; } catch {}
    if (type === 'planning' || (!type && /planning/i.test(titre || ''))) return { onglet: 'accueil', ancre: '.ac-planning-sem' };
    if (type === 'journal') return { onglet: 'journal' };
    if (type === 'replay') return { onglet: 'communaute', salon: 'resultats' };
    if (type === 'communaute') return { onglet: 'communaute' };
    if (/^(live_matin|live_am|coaching|mention)$/.test(type || '') || o === 'live') return { onglet: 'live' };
    return o ? { onglet: o } : null;
  }
  function ouvrirNotif(type, url, titre) {
    E.notifA = Date.now(); // 25/12 : une notification touchée passe devant le retour à l Accueil après 10 minutes
    const d = destination(type, url, titre); if (!d) return;
    E.salonVoulu = d.salon || '';
    aller(d.onglet);
    if (!d.ancre) return;
    // L'Accueil se dessine (et se redessine) après le chargement de ses données : on descend sur le bloc
    // dès qu'il est là, et encore une fois s'il est redessiné dans les 4 s qui suivent.
    let n = 0, fait = null, fin = 0; const t = setInterval(() => {
      n++;
      const el = accueilRendu() && document.querySelector('#communauteApp ' + d.ancre);
      if (el && el !== fait) { fait = el; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (!fin) fin = n + 16; }
      if (E.onglet !== d.onglet || n > 60 || (fin && n > fin)) clearInterval(t);
    }, 250);
  }
  /* 04/12, 17h39 (Manu) : en touchant Accueil, la page ne s affichait pas ; il fallait passer par un
     autre onglet et revenir. Cause : à l ouverture de l appli, le premier chargement peut rester bloqué
     (session encore en cours de rafraîchissement) et l ancien filet le prenait pour un succès
     (« Chargement de ton accueil… » n était pas reconnu). Le guetteur vérifie que l Accueil est VRAIMENT
     rendu (.ac--v2) et le redemande toutes les 3 s, 20 s au plus. */
  let guetAccueil = null;
  function accueilRendu() { const a = $('communauteApp'); return !!(a && !a.hidden && a.querySelector('.ac--v2')); }
  function veillerAccueil() {
    clearInterval(guetAccueil); let n = 0;
    guetAccueil = setInterval(() => {
      n++;
      if (E.onglet !== 'accueil' || !commu() || accueilRendu() || n > 13) { clearInterval(guetAccueil); return; }
      if (n % 2 === 0) { try { commu().ouvrir('accueil'); } catch {} }
    }, 1500);
  }

  /* ---------- Onglet Live : la salle dans un cadre, avec la session du journal ---------- */
  async function etatLive() {
    const t = await jeton(); if (!t) return null;
    try { const r = await fetch('/api/live/etat', { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' }); if (!r.ok) return null; const d = await r.json();
      if (d && /^https:\/\/[a-z0-9.-]+(\/live)?$/i.test(String(d.salle_url || ''))) E.salle = d.salle_url;
      E.direct = !!(d && d.en_direct); majCompteurs(); return d; } catch { return null; }
  }
  async function chargerLive(force) {
    if (E.liveCharge && !force) return;
    if (!E.salle) await etatLive();
    const t = await jeton();
    const zone = $('t360Live');
    if (!E.salle || !t) { zone.innerHTML = '<div class="vide">Salle live momentanément injoignable. Réessaie dans un instant.</div>'; return; }
    E.liveCharge = true;
    zone.textContent = '';
    const f = document.createElement('iframe');
    f.title = 'Salle live Trader 360';
    f.allow = 'camera; microphone; display-capture; autoplay; fullscreen; clipboard-write; picture-in-picture; screen-wake-lock';
    f.setAttribute('allowfullscreen', '');
    f.src = E.salle + '/#at=' + encodeURIComponent(t);
    zone.appendChild(f);
  }
  function ouvrirLive() { chargerLive(false); }
  // Messages de la salle (cadre) : changer d'onglet, ou redonner une session fraîche.
  window.addEventListener('message', (e) => {
    if (!E.salle || !e.data || e.data.t360 !== 'salle') return; let o = ''; try { o = new URL(E.salle).origin; } catch {} if (e.origin !== o) return; // 04/12 : la salle peut être sur le même domaine (/live)
    if (['journal', 'formation', 'accueil'].includes(e.data.onglet)) aller(e.data.onglet); // 04/12 (Manu) : quitter la salle ramène sur l'Accueil
    // 18/12 19h30 (Manu) : bouton Checklist de la salle = directement la checklist.
    if (e.data.onglet === 'journal' && e.data.section === 'checklist') { let n = 0; const essai = () => { if (typeof window.showSection === 'function') { try { window.showSection('checklist'); } catch {} return; } if (++n < 15) setTimeout(essai, 200); }; setTimeout(essai, 250); }
    if (e.data.connexion) { E.liveCharge = false; chargerLive(true); }
  });

  /* ---------- Notifications : autorisation, abonnement, réglages ---------- */
  function b64(k) { const p = '='.repeat((4 - k.length % 4) % 4), raw = atob((k + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); }
  async function enregistrerSW() {
    if (!pushOk()) return null;
    try { E.reg = await navigator.serviceWorker.register('/sw.js'); } catch { E.reg = null; }
    return E.reg;
  }
  async function cle() {
    if (E.cle) return E.cle;
    try { E.cle = (await (await fetch('/api/app/push', { cache: 'no-store' })).json()).key || null; } catch { E.cle = null; }
    return E.cle;
  }
  // Abonnement de cet appareil, renvoyé au serveur à CHAQUE ouverture : après une réinstallation, iOS garde l'autorisation
  // mais l'abonnement est neuf (cause probable de la 2e notification jamais reçue le 27/11).
  async function abonner() {
    const k = await cle(); if (!k || !E.reg) return false;
    let sub = await E.reg.pushManager.getSubscription().catch(() => null);
    if (!sub) { try { await navigator.serviceWorker.ready; sub = await E.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k) }); } catch { sub = null; } }
    if (!sub) return false;
    E.endpoint = sub.endpoint;
    try { const d = await api({ action: 'subscribe', sub: sub.toJSON(), prefs: E.prefs || undefined }); garderPrefs(d.prefs); return true; } catch { return false; }
  }
  function garderPrefs(p) { if (p) { E.prefs = p; try { localStorage.setItem('t360.app.prefs', JSON.stringify(p)); } catch {} } }
  async function activer() {
    if (!pushOk()) return false;
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return false;
    if (!E.reg) await enregistrerSW();
    return abonner();
  }
  async function initNotifs() {
    if (!pushOk()) return;
    await enregistrerSW(); if (!E.reg) return;
    if (Notification.permission === 'granted') { if (!(await abonner())) proposer(true); return; }
    if (Notification.permission === 'default') proposer(false);
  }
  // Fenêtre plein écran à l'ouverture de l'app tant que ni accordé ni refusé (« Plus tard » = reproposée à la suivante).
  function proposer(force) { if (E.demandeFaite) return; E.demandeFaite = true; if (force || Notification.permission === 'default') $('t360Demande').classList.add('ouvert'); }

  const heure = (ms) => { const d = new Date(ms); const j = d.toDateString() === new Date().toDateString() ? 'Aujourd’hui' : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }); return j + ' à ' + d.getHours() + 'h' + String(d.getMinutes()).padStart(2, '0'); };
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // État micro / caméra (API Permissions quand elle existe, sinon mémoire de la dernière demande).
  E.medias = (() => { try { return JSON.parse(localStorage.getItem('t360.app.medias')) || {}; } catch { return {}; } })();
  function garderMedias() { try { localStorage.setItem('t360.app.medias', JSON.stringify(E.medias)); } catch {} }
  async function lireMedias() {
    if (!navigator.permissions || !navigator.permissions.query) return;
    for (const [cle, nom] of [['micro', 'microphone'], ['camera', 'camera']]) {
      try { const r = await navigator.permissions.query({ name: nom }); if (r && r.state) E.medias[cle] = r.state; } catch {}
    }
    garderMedias();
  }
  async function demanderMedia(cle) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { E.medias[cle] = 'denied'; return; }
    try {
      const flux = await navigator.mediaDevices.getUserMedia(cle === 'micro' ? { audio: true } : { video: true });
      flux.getTracks().forEach((t) => t.stop());
      E.medias[cle] = 'granted';
    } catch (err) { E.medias[cle] = (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) ? 'denied' : (E.medias[cle] || 'prompt'); }
    garderMedias();
  }

  async function rendreNotifs() {
    const zone = $('t360Notifs').firstElementChild;
    const l = await liste();
    await lireMedias();
    const perm = pushOk() ? Notification.permission : 'indispo';
    const actif = perm === 'granted' && !!E.endpoint;
    const prefs = E.prefs || {};
    // 13/12 21h17 (Manu) : l'onglet ouvre la liste des notifications reçues ; un bouton « Réglages »
    // mène aux choix de notifications et aux autorisations micro et caméra (bouton « Retour » pour revenir).
    if (E.notifsVue !== 'reglages') {
      let hl = '<div class="t360-entete"><h2>Notifications</h2><button type="button" class="t360-reglages" id="t360VersReglages" aria-label="Réglages des notifications"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg><span>Réglages</span></button></div>';
      // 21/12 02h30 (Manu) : une seule cloche dans l appli. Les notifications de la communauté (réponses,
      // mentions, publications) rejoignent ici celles du téléphone (lives, annonces), en un seul fil.
      const TN = window.T360Notifs; const cm = (TN && TN.pourAppli) ? TN.pourAppli() : [];
      const tout = l.map((n) => ({ k: 'push', n, ts: n.ts })).concat(cm.map((c) => ({ k: 'commu', c, ts: c.ts }))).sort((a, b) => b.ts - a.ts);
      if (!tout.length) hl += '<p class="t360-etat">Aucune notification pour l’instant.</p>';
      tout.forEach((x) => {
        if (x.k === 'commu') { const c = x.c; hl += '<div class="t360-notif' + (c.lu ? '' : ' neuve') + '" data-commu="' + esc(c.id) + '"><i class="t360-notif__tag">Communauté</i><b>' + esc(c.titre) + '</b>' + (c.texte ? '<span>' + esc(c.texte) + '</span>' : '') + '<time>' + heure(c.ts) + '</time></div>'; return; }
        const n = x.n; hl += '<div class="t360-notif' + (n.vu ? '' : ' neuve') + '" data-url="' + esc(n.url) + '" data-type="' + esc(n.type || '') + '" data-titre="' + esc(n.titre) + '"><i class="t360-notif__tag">' + (estLive(n) ? 'Live' : n.type === 'admin' ? 'Coachs' : 'Annonce') + '</i><b>' + esc(n.titre) + '</b><span>' + esc(n.texte) + '</span><time>' + heure(n.ts) + '</time></div>';
      });
      zone.innerHTML = hl;
      zone.querySelectorAll('[data-commu]').forEach((x) => x.addEventListener('click', async () => { aller('communaute'); setTimeout(() => { try { TN.ouvrirUne(x.dataset.commu); } catch {} }, 350); }));
      $('t360VersReglages').addEventListener('click', () => { E.notifsVue = 'reglages'; $('t360Notifs').scrollTop = 0; rendreNotifs(); });
      zone.querySelectorAll('.t360-notif:not([data-commu])').forEach((x) => x.addEventListener('click', () => ouvrirNotif(x.dataset.type, x.dataset.url, x.dataset.titre)));
      try { if (TN && TN.toutVu) TN.toutVu(); } catch {}
      await marquerVues();
      return;
    }
    let h = '<div class="t360-entete"><button type="button" class="t360-retour" id="t360RetourNotifs" aria-label="Retour aux notifications"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><h2>Réglages</h2></div>';
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (perm !== 'indispo' && !actif) h += '<div class="t360-ligne"><div>Notifications désactivées<small>' + (perm === 'denied' ? (ios ? 'iPhone : Réglages › Notifications › TRADER 360 › Autoriser.' : 'Android : Infos sur l’appli › Notifications › Autoriser.') : 'Active-les pour être prévenu des lives et des mentions.') + '</small></div><button type="button" class="t360-btn plein" id="t360Act">Activer</button></div>';
    h += '<h3>Ce que je reçois</h3>';
    TYPES.forEach((t) => { h += '<div class="t360-ligne"><div>' + t.titre + '<small>' + t.aide + '</small></div><button type="button" class="t360-inter" role="switch" data-type="' + t.cle + '" aria-checked="' + (prefs[t.cle] !== false) + '" aria-label="' + t.titre + '"' + (actif ? '' : ' disabled') + '></button></div>'; });
    // Micro et caméra : demandés par le téléphone pour prendre la parole ou la caméra dans le live.
    // 13/12 (Manu) : des interrupteurs comme pour les notifications au-dessus, plus de bouton « Autoriser ».
    // Allumé = le téléphone a donné l'accès. Un accès donné ne se retire que dans les réglages du téléphone.
    h += '<h3>Autorisation micro et caméra</h3>';
    [['micro', 'Micro', 'Pour prendre la parole pendant le live'], ['camera', 'Caméra', 'Pour activer ta caméra pendant le live']].forEach(([cle, titre, aide]) => {
      const e = E.medias[cle];
      h += '<div class="t360-ligne"><div>' + titre + '<small>' + (e === 'denied' ? 'Refusé sur ce téléphone' : aide) + '</small></div><button type="button" class="t360-inter" role="switch" data-media="' + cle + '" aria-checked="' + (e === 'granted') + '" aria-label="' + titre + '"></button></div>';
    });
    h += '<p class="t360-etat" id="t360MediaAide" hidden>' + (ios ? 'Pour retirer l’accès : Réglages › Apps › Safari › Micro et Appareil photo.' : 'Pour retirer l’accès : appui long sur l’icône TRADER 360 › Infos sur l’appli › Autorisations.') + '</p>';
    if (E.medias.micro === 'denied' || E.medias.camera === 'denied') h += '<p class="t360-etat">' + (ios ? 'iPhone : Réglages › Apps › Safari › Micro et Appareil photo › Demander ou Autoriser, puis rouvre l’app.' : 'Android : appui long sur l’icône TRADER 360 › Infos sur l’appli › Autorisations › Micro et Appareil photo › Autoriser.') + '</p>';
    if (estCoach() && actif) {
      h += '<h3>Essai (visible des coachs seulement)</h3><div class="t360-ligne"><div>Envoyer une notification d’essai à mes appareils</div></div><div style="display:flex;gap:8px;flex-wrap:wrap">';
      TYPES.forEach((t) => { h += '<button type="button" class="t360-btn" data-essai="' + t.cle + '">' + t.titre + '</button>'; });
      h += '</div><p class="t360-etat" id="t360EssaiEtat"></p>';
    }
    zone.innerHTML = h;
    $('t360RetourNotifs').addEventListener('click', () => { E.notifsVue = 'liste'; $('t360Notifs').scrollTop = 0; rendreNotifs(); });
    const a = $('t360Act'); if (a) a.addEventListener('click', async () => { a.disabled = true; const ok = await activer(); if (!ok && Notification.permission === 'denied') { a.disabled = false; a.textContent = 'Toujours bloqué'; return; } rendreNotifs(); });
    zone.querySelectorAll('[data-media]').forEach((x) => x.addEventListener('click', async () => {
      if (x.getAttribute('aria-checked') === 'true') { const aide = $('t360MediaAide'); if (aide) aide.hidden = false; return; }
      x.disabled = true; await demanderMedia(x.dataset.media); rendreNotifs();
    }));
    zone.querySelectorAll('.t360-inter[data-type]').forEach((x) => x.addEventListener('click', async () => {
      const v = x.getAttribute('aria-checked') !== 'true'; x.setAttribute('aria-checked', String(v)); x.disabled = true;
      try { const d = await api({ action: 'prefs', endpoint: E.endpoint, prefs: { [x.dataset.type]: v } }); garderPrefs(d.prefs); }
      catch { x.setAttribute('aria-checked', String(!v)); }
      x.disabled = false;
    }));
    zone.querySelectorAll('[data-essai]').forEach((x) => x.addEventListener('click', async () => {
      const e = $('t360EssaiEtat'); e.textContent = 'Envoi…';
      try { const d = await api({ action: 'test', type: x.dataset.essai }); e.textContent = d.envoyees ? 'Envoyée sur ' + d.envoyees + ' appareil(s). Elle arrive dans quelques secondes.' : 'Rien envoyé : ' + ((d.details || []).map((z) => z.statut).join(', ') || 'aucun appareil abonné'); }
      catch (err) { e.textContent = 'Échec : ' + err.message; }
    }));
  }

  /* ---------- Rubrique admin (coachs seulement) : ce que les admins ont dans Discord ---------- */
  const ICONE_ADMIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.6 9.6a6.4 6.4 0 0 1 12.8 0v.9H5.6z" fill="currentColor" fill-opacity=".22"/><path d="M10.2 3.6h3.6v3.2h-3.6z" fill="currentColor"/><path d="M3.8 10.5h16.4"/><path d="M7.9 11.3a4.1 4.1 0 0 0 8.2 0"/><path d="M4.6 21c.7-3.3 3.8-5.6 7.4-5.6s6.7 2.3 7.4 5.6"/><path d="M12 15.4v2.4"/></svg>'; // 22/12 8h55 (Manu) : travailleur redessiné, casque plein.
  const ADMIN = { sections: [], onglet: 'ceo' };
  const vusAdmin = () => { try { return JSON.parse(localStorage.getItem('t360.admin.vu')) || {}; } catch { return {}; } };
  const plusRecent = (a, b) => a.length !== b.length ? a.length > b.length : a > b;
  function nonVus(sec, vus) { const v = vus[sec.cle]; if (!v) return 0; return sec.messages.filter((m) => plusRecent(m.id, v)).length; }
  /* 04/12, 17h33 (Manu) : la rubrique Admin doit aussi s ouvrir depuis l Accueil (bouton des coachs),
     plus seulement depuis l en-tête de la Formation. Le panneau existe donc dès qu un coach est
     connecté ; le bouton de la Formation reste en plus. Jamais pour un élève (estCoach). */
  function poserBoutonAdmin() {
    if (!estCoach()) return;
    if (!$('t360Admin')) {
      const ov = document.createElement('div'); ov.id = 't360Admin'; ov.innerHTML = '<div class="in"></div>'; document.body.appendChild(ov);
      chargerAdmin(); setInterval(() => { if (!document.hidden) chargerAdmin(); }, 60000);
    }
    if (document.querySelector('.t360-admin-btn')) return;
    const droite = document.querySelector('#formationApp .top-right'); if (!droite) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 't360-admin-btn'; b.title = 'Admin';
    b.setAttribute('aria-label', 'Admin'); b.innerHTML = ICONE_ADMIN + '<i class="t360-pastille" id="t360PAdmin" hidden></i>';
    b.addEventListener('click', ouvrirAdmin); droite.insertBefore(b, droite.firstChild);
    majAdmin();
  }
  async function chargerAdmin() {
    const t = await jeton(); if (!t) return;
    try {
      const r = await fetch('/api/app/admin', { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' }); if (!r.ok) return;
      const d = await r.json();
      if (window.T360AdminVus) await window.T360AdminVus.tirer(); // 14/12 : lu sur un autre appareil = lu ici aussi
      ADMIN.sections = window.T360AdminVus ? window.T360AdminVus.garder(d.sections || []) : d.sections || []; // 31/12 : sans les messages supprimés
      // Première fois : on part de maintenant, pas de tout l'historique en non lu.
      const vus = vusAdmin(); let change = false;
      ADMIN.sections.forEach((sec) => { if (!vus[sec.cle]) { vus[sec.cle] = (sec.messages[0] && sec.messages[0].id) || '0'; change = true; } });
      if (change) { try { localStorage.setItem('t360.admin.vu', JSON.stringify(vus)); } catch {} if (window.T360AdminVus) window.T360AdminVus.pousser(); }
      majAdmin();
    } catch {}
  }
  function majAdmin() {
    const vus = vusAdmin(); const total = ADMIN.sections.reduce((n, sec) => n + nonVus(sec, vus), 0);
    const p = $('t360PAdmin'); if (p) { p.hidden = !total; p.textContent = total > 99 ? '99+' : String(total); }
    document.querySelectorAll('[data-ac-admin-nb]').forEach((x) => { x.hidden = !total; x.textContent = total > 99 ? '99+' : String(total); });
    badgeIcone('admin', estCoach() ? total : 0);
    if ($('t360Admin') && $('t360Admin').classList.contains('ouvert') && !$('t360Admin').querySelector('.glisse.bouge')) rendreAdmin(); // pas pendant un glissement
  }
  // Le texte Discord à la police de la DA : Inter, blocs de code en JetBrains Mono, titres « # » en or, **gras**.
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
  function ouvrirAdmin() { if (!estCoach()) return; poserBoutonAdmin(); if (!$('t360Admin')) return; $('t360Admin').classList.add('ouvert'); rendreAdmin(); chargerAdmin(); }
  /* 31/12, 0h55 (Manu) : « En glissant dessus fais que j'aie cette option ». Le geste de Mail sur l'iPhone : le message suit
     le doigt vers la gauche, « Supprimer » apparaît, un appui supprime. Un appui ailleurs ou un glissement à droite referme. */
  function glisserMessages(zone) {
    const L = 104; const boites = [...zone.querySelectorAll('.glisse')];
    const poser = (g, x) => { g.dataset.x = x; g.querySelector('.msg').style.transform = x ? 'translateX(' + x + 'px)' : ''; if (x) g.classList.add('bouge'); };
    const fermer = (g) => { if (!g.classList.contains('bouge')) return; poser(g, 0); setTimeout(() => { if (!+g.dataset.x) g.classList.remove('bouge'); }, 280); };
    boites.forEach((g) => {
      const m = g.querySelector('.msg'); let d = null, avale = false;
      m.addEventListener('pointerdown', (e) => { if (e.button) return; boites.forEach((x) => { if (x !== g) fermer(x); }); avale = false; d = { x: e.clientX, y: e.clientY, de: +g.dataset.x || 0, sens: 0, id: e.pointerId }; });
      m.addEventListener('pointermove', (e) => {
        if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.sens) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return; if (Math.abs(dx) <= Math.abs(dy)) { d = null; return; } d.sens = 1; g.classList.add('suit'); try { m.setPointerCapture(d.id); } catch {} }
        poser(g, Math.round(Math.max(-L - 24, Math.min(0, d.de + dx))));
      });
      const lacher = (e) => {
        if (!d) return; const f = d; d = null; g.classList.remove('suit');
        if (!f.sens) { if (f.de && e.type === 'pointerup') { avale = true; fermer(g); } return; }
        avale = true; const x = +g.dataset.x || 0;
        if (f.de ? x < -L * .75 : x < -L * .4) poser(g, -L); else { g.classList.add('bouge'); fermer(g); }
      };
      m.addEventListener('pointerup', lacher); m.addEventListener('pointercancel', lacher);
      // La fin d'un glissement ne doit pas ouvrir Claude par l'étoile.
      m.addEventListener('click', (e) => { if (avale) { avale = false; e.stopPropagation(); e.preventDefault(); } }, true);
      const b = g.querySelector('.suppr'); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) poser(g, -L); });
      b.addEventListener('click', () => {
        const id = g.dataset.msg; if (window.T360AdminVus) window.T360AdminVus.supprimer(id);
        ADMIN.sections = ADMIN.sections.map((x) => x.messages && x.messages.some((y) => y.id === id) ? Object.assign({}, x, { messages: x.messages.filter((y) => y.id !== id), nettoyee: true }) : x);
        g.style.maxHeight = g.offsetHeight + 'px'; void g.offsetHeight; g.classList.add('part');
        setTimeout(() => { g.classList.remove('bouge'); majAdmin(); }, 300);
      });
    });
  }
  function rendreAdmin() {
    const zone = $('t360Admin').firstElementChild; const vus = vusAdmin();
    const sec = ADMIN.sections.find((x) => x.cle === ADMIN.onglet) || ADMIN.sections[0];
    let h = '<div class="haut"><div class="tete"><h2>Admin</h2><button type="button" class="fermer" aria-label="Fermer">×</button></div><div class="t360-rang"><div class="onglets">';
    ADMIN.sections.forEach((x) => { const n = x === sec ? 0 : nonVus(x, vus); h += '<button type="button" data-sec="' + x.cle + '" class="' + (x === sec ? 'actif' : '') + '">' + esc(x.titre) + (n ? '<i class="t360-pastille">' + n + '</i>' : '') + '</button>'; });
    h += '</div>' + (window.T360Widgets ? window.T360Widgets.plus : '') + '</div></div>';
    if (!sec) h += '<p class="vide">Chargement…</p>';
    else if (sec.erreur) h += '<p class="vide">Salon illisible pour l’instant (' + esc(sec.erreur) + ').</p>';
    else if (!sec.messages.length) h += '<p class="vide">' + (sec.cle === 'brief' ? 'Aucun souci sur le Brief.' : sec.nettoyee ? 'Plus aucun message ici.' : 'Rien pour l’instant. Les messages arrivent dès que la source est branchée.') + '</p>';
    else {
      // 12/12 (Manu) : étoile Claude en haut à droite des blocs CEO, Rapport et Brief (assets/admin-fil.js).
      const C = window.T360Claude; const etoile = C && C.avecEtoile(sec.cle);
      sec.messages.forEach((m, i) => { h += '<div class="glisse" data-msg="' + esc(m.id) + '"><button type="button" class="suppr" aria-label="Supprimer ce message">Supprimer</button><div class="msg' + (plusRecent(m.id, vus[sec.cle] || '0') ? ' neuf' : '') + (etoile ? ' avec-claude' : '') + '">' + (etoile ? C.etoile(sec.cle, i) : '') + '<time>' + heure(m.ts) + '</time>' + rendreTexte(m.texte) + '</div></div>'; });
    }
    zone.innerHTML = h; glisserMessages(zone);
    if (sec && sec.messages && window.T360Claude) window.T360Claude.brancher(zone, sec.cle, sec.messages);
    zone.querySelector('.fermer').addEventListener('click', () => $('t360Admin').classList.remove('ouvert')); if (window.T360Widgets) window.T360Widgets.brancher(zone);
    zone.querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', () => { ADMIN.onglet = b.dataset.sec; rendreAdmin(); $('t360Admin').scrollTop = 0; }));
    if (sec && sec.messages[0]) { const v = vusAdmin(); if (!v[sec.cle] || plusRecent(sec.messages[0].id, v[sec.cle])) { v[sec.cle] = sec.messages[0].id; try { localStorage.setItem('t360.admin.vu', JSON.stringify(v)); } catch {} if (window.T360AdminVus) window.T360AdminVus.pousser(); const p = $('t360PAdmin'); const total = ADMIN.sections.reduce((n, x) => n + nonVus(x, v), 0); if (p) { p.hidden = !total; p.textContent = String(total); } } }
  }

  /* ---------- Démarrage : après la connexion ---------- */
  function connecte() {
    const auth = $('authScreen'); const u = window.currentUser;
    return !!u && !(auth && getComputedStyle(auth).display !== 'none');
  }
  /* 21/12 01h25 (Manu) : sortir de l'appli puis y revenir ramenait toujours sur l'Accueil (l'iPhone relance la
     page, ou une nouvelle version la recharge). On retient où il était (onglet, section du journal, défilement)
     et on l'y remet à chaque retour. Une notification touchée garde la priorité. */
  const CLE_PLACE = 't360.appli.place';
  /* 25/12 11h31 (Manu) : « attention, si plus de 10 min de déconnexion, par défaut c est l Accueil qui doit
     s ouvrir en premier ». La place n est reprise que si on a quitté l appli depuis 10 minutes au plus (l heure
     est écrite avec la place, au moment où l appli passe à l arrière-plan). Au-delà : l Accueil. Pareil quand
     l iPhone garde l appli en mémoire et qu on y revient sans rechargement. Deux exceptions : une notification
     touchée garde la priorité, et on ne sort jamais quelqu un de la salle de live. */
  const PLACE_MAX_MS = 10 * 60 * 1000;
  const placeFraiche = (p) => !!p && typeof p.t === 'number' && Date.now() - p.t <= PLACE_MAX_MS;
  function memoriserPlace() {
    if (!E.placePrete) return; // rien n'est écrit avant d'avoir remis l'utilisateur à sa place
    try { localStorage.setItem(CLE_PLACE, JSON.stringify({ o: E.onglet, s: E.section || '', y: Math.round(window.scrollY || 0), t: Date.now() })); } catch {}
  }
  function lirePlace() { try { return JSON.parse(localStorage.getItem(CLE_PLACE) || 'null'); } catch { return null; } }
  function suivreSections() {
    if (typeof window.showSection !== 'function' || window.showSection.__t360place) return;
    const orig = window.showSection;
    const enveloppe = function (nom) { if (E.onglet === 'journal' && typeof nom === 'string') { E.section = nom; memoriserPlace(); } return orig.apply(this, arguments); };
    enveloppe.__t360place = true; window.showSection = enveloppe;
  }
  let minuterieDefil = null;
  window.addEventListener('scroll', () => { clearTimeout(minuterieDefil); minuterieDefil = setTimeout(memoriserPlace, 400); }, { passive: true });
  window.addEventListener('pagehide', memoriserPlace);
  window.addEventListener('t360-cloche', () => { majCompteurs().catch(() => {}); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { E.cacheDepuis = Date.now(); memoriserPlace(); return; }
    const depuis = E.cacheDepuis; E.cacheDepuis = 0;
    if (!depuis || Date.now() - depuis <= PLACE_MAX_MS || !E.demarre || !connecte()) return;
    // Retour après plus de 10 minutes, sans rechargement : l Accueil. On laisse 400 ms à une notification touchée pour passer devant.
    setTimeout(() => { if (Date.now() - (E.notifA || 0) < 3000 || E.onglet === 'live' || E.onglet === 'accueil') return; aller(commu() ? 'accueil' : 'formation'); }, 400);
  });
  function remettrePlace(p) {
    const onglets = ['accueil', 'journal', 'formation', 'communaute', 'live', 'notifs'];
    if (!p || !onglets.includes(p.o) || !placeFraiche(p)) return false;
    if (p.o === 'journal' && $('t360OJournal') && $('t360OJournal').hidden) return false;
    const section = p.s, y = p.y || 0;
    // 25/12 (Manu) : dans la Communauté, on revient dans le SALON où on était, pas au Café.
    if (p.o === 'communaute') { try { E.salonVoulu = localStorage.getItem('t360.communaute.vue') || ''; } catch {} }
    aller(p.o);
    let n = 0;
    const fin = () => {
      if (p.o === 'journal' && section) {
        if (typeof window.showSection !== 'function') { if (++n < 20) return setTimeout(fin, 300); }
        else { try { window.showSection(section); } catch {} }
      }
      if (y > 0) setTimeout(() => { try { window.scrollTo(0, y); } catch {} }, 700);
    };
    setTimeout(fin, 500);
    return true;
  }
  async function demarrer() {
    if (E.demarre) return; E.demarre = true;
    document.documentElement.classList.add('t360-connecte');
    // Un membre « formation seule » n'a pas d'onglet Journal (comme dans l'espace formation).
    const majJournal = () => { const b = $('t360OJournal'); if (b) b.hidden = !estCoach() && !(window.Acces && window.Acces.aJournal && window.Acces.aJournal()); };
    majJournal(); setTimeout(majJournal, 2500);
    const majCommu = () => {};
    majCommu(); setTimeout(majCommu, 2500);
    const dDem = destination(cibleDemandee || '', '/?onglet=' + (ongletDemande || ''), '');
    if (dDem && dDem.onglet === 'live') aller('live');
    else if (dDem && dDem.onglet !== 'accueil') { marquer(dDem.onglet); setTimeout(() => ouvrirNotif(cibleDemandee || '', '/?onglet=' + (ongletDemande || ''), ''), 600); }
    else if (dDem) { marquer('accueil'); setTimeout(() => { if (E.onglet === 'accueil') { if (commu()) ouvrirNotif(cibleDemandee || '', '', ''); else aller('formation'); } }, 600); }
    else if (suivreSections(), (E.reprise = remettrePlace(lirePlace()))) { setTimeout(suivreSections, 2500); setTimeout(() => { E.placePrete = true; }, 2500); }
    else {
      // L'Accueil d'abord (03/12) ; sans la communauté (formation seule), l'espace formation.
      marquer('accueil');
      setTimeout(() => { if (E.onglet === 'accueil') aller(commu() ? 'accueil' : 'formation'); }, 600);
      // 04/12 (Manu) : à l'ouverture, l'Accueil restait vide tant qu'on ne passait pas par un autre onglet.
      // Filet : s'il n'est toujours pas à l'écran, on le redemande (2 s puis 4,5 s).
      // Le guetteur de l Accueil (veillerAccueil) remplace l ancien filet à 2 s et 4,5 s.
    }
    suivreSections(); setTimeout(suivreSections, 2500);
    if (!E.placePrete) setTimeout(() => { E.placePrete = true; memoriserPlace(); }, 2600);
    etatLive(); setInterval(() => { if (!document.hidden) etatLive(); }, 30000);
    poserBoutonAdmin(); setTimeout(poserBoutonAdmin, 2500);
    majCompteurs();
    initNotifs();
  }
  function veiller() {
    if (connecte()) return demarrer();
    if (E.demarre && !window.currentUser) { document.documentElement.classList.remove('t360-connecte'); }
    setTimeout(veiller, 500);
  }

  navigator.serviceWorker && navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.t360app === 'notif') { majCompteurs(); if (E.onglet === 'notifs') rendreNotifs(); }
    if (d.t360app === 'ouvrir') ouvrirNotif(d.type || '', '/?onglet=' + (d.onglet || ''), d.titre || '');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; verifierVersion(); if (estCoach() && $('t360Admin')) chargerAdmin(); if (pushOk() && Notification.permission === 'granted' && !E.endpoint) abonner().then((ok) => { if (ok && E.onglet === 'notifs') rendreNotifs(); }); if (E.onglet === 'live') marquerVues(estLive); else if (E.onglet === 'notifs') rendreNotifs(); else majCompteurs(); });

  // L'iPhone garde l'app ouverte en arrière-plan : à chaque retour, on recharge si une nouvelle version est en ligne.
  const VERSION = '513'; // 13/12 : doit toujours égaler assets/appli-version.txt et le ?v= de index.html
  async function verifierVersion() {
    try { const r = await fetch('/assets/appli-version.txt', { cache: 'no-store' }); if (!r.ok) return; const v = (await r.text()).trim(); if (v && v !== VERSION) { let d = 0; try { d = +sessionStorage.getItem('t360RechargeVersion') || 0; } catch {} if (Date.now() - d < 120000) return; try { sessionStorage.setItem('t360RechargeVersion', String(Date.now())); } catch {} location.reload(); } } catch {}
  }
  // La communauté prévient la barre quand on change d'espace depuis l'Accueil (cartes, liens).
  /* 25/12 8h05 (Manu) : « quand je reviens sur l'appli ça me renvoie dans l'accueil, remets-moi toujours là où
     j'étais ». L'arrivée de la communauté (assets/communaute.js, atterrir) rouvrait l'Accueil par-dessus la place
     qu'on venait de remettre, puis la mémoire était écrasée par « accueil ». Elle demande maintenant ici si une
     place est à reprendre, et dans ce cas elle n'ouvre plus l'Accueil. Une notification touchée garde la priorité. */
  function aSaPlace() {
    if (cibleDemandee || ongletDemande) return false;
    const p = lirePlace();
    if (!p || !['journal', 'formation', 'communaute', 'live', 'notifs'].includes(p.o)) return false;
    // 25/12 11h31 : après plus de 10 minutes d absence, la place n est pas reprise (décidé une fois, au démarrage).
    if (E.reprise == null ? !placeFraiche(p) : !E.reprise) return false;
    return !(p.o === 'journal' && $('t360OJournal') && $('t360OJournal').hidden);
  }
  window.T360Appli = { aSaPlace, badgeIcone, aller, versCoach, majCompteurs: () => majCompteurs().catch(() => {}), marquer: (o) => { E.onglet = o; marquer(o); }, rechargerLive: () => { E.liveCharge = false; }, ouvrirAdmin, majAdmin: () => { try { majAdmin(); } catch {} }, estCoach };
  function go() { construire(); veiller(); verifierVersion(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
