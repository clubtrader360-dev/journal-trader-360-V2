/* Côté Tradovate et TopstepX (même fenêtre, la lecture propre à chacun est dans T360Lecture) : rien tant que le journal n a pas ouvert cet onglet. Ensuite, un panneau demande au membre
   de se connecter lui-même, de choisir la période et les comptes, puis d AUTORISER la lecture.
   Si Tradovate était déjà ouvert, le panneau vient sur cet onglet, sans le recharger. */
(() => {
  'use strict';
  const P = T360Lecture;
  let ouvert = null; let rouvrir = null; // la fenêtre en cours, et de quoi la remettre en grand
  chrome.runtime.onMessage.addListener((m, de, repondre) => {
    if (m && m.type === P.cle) repondre({ [P.cle]: true, page: !P.surPage || P.surPage() });
    if (m && m.type === 'panneau') { repondre({ ok: true }); panneau(); }
  });
  async function panneau() {
  const r = await chrome.runtime.sendMessage({ type: 'demande' }).catch(() => null);
  if (!r || !r.demande) return;
  if (ouvert && ouvert.isConnected && rouvrir) { rouvrir(); return; } // déjà là : on la remet en grand, sans perdre les choix
  if (ouvert) ouvert.remove();
  // Une mise à jour de l extension laisse son ancienne fenêtre dans la page, sans vie : on l enlève (Manu 22/12 20h50)
  for (const e of [...document.documentElement.children]) if (e.style && e.style.zIndex === '2147483647' && e.style.left === '20px' && e.style.bottom === '20px') e.remove();

  const hote = document.createElement('div'); ouvert = hote;
  hote.style.cssText = 'position:fixed;left:20px;bottom:20px;z-index:2147483647';
  const o = hote.attachShadow({ mode: 'closed' });
  o.innerHTML = `<style>
    *{box-sizing:border-box}
    section{width:340px;background:radial-gradient(120% 60% at 50% 0,#1d1810,#0c0c0d 70%);color:#f2f2f2;border:1px solid rgba(212,175,55,.55);position:relative;border-radius:16px;padding:20px;font:15px/1.5 Inter,system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.45)}
    h2{margin:0 0 4px;font-size:17px;font-weight:700;color:#d4af37}
    p{margin:8px 0}.petit{font-size:13px;color:#bdbab3}.err{color:#ffb4b4}
    fieldset{border:0;margin:14px 0 0;padding:0}legend{padding:0;font-size:13px;color:#bdbab3;margin-bottom:6px}
    select{width:100%;min-height:42px;border-radius:10px;border:1px solid #45413a;background:#1b1b1d;color:#f2f2f2;padding:0 10px;font:inherit}
    label{display:flex;gap:10px;align-items:center;min-height:36px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:13px}
    .pf{display:flex;gap:22px}.pf label{font-family:inherit;font-size:15px}#pf[hidden]{display:none}
    input{width:18px;height:18px;accent-color:#d4af37;margin:0}
    .b{display:flex;gap:10px;margin-top:16px}.b+.b{margin-top:10px}
    button{flex:1;min-height:44px;border-radius:10px;border:1px solid #45413a;background:transparent;color:#f2f2f2;font:inherit;font-weight:600;cursor:pointer}
    button.or{background:#d4af37;border-color:#d4af37;color:#14110a;flex:1.6}
    button.red{position:absolute;top:12px;right:12px;width:36px;min-height:36px;flex:none;border:0;font-size:22px;line-height:1;color:#b9b9bd}
    button.red:hover{color:#d4af37}
    svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block;margin:auto}
    .loupe{position:absolute;top:15px;right:50px;display:flex;align-items:center;height:30px;border:1px solid #45413a;border-radius:15px;color:#d4af37}.loupe>svg{width:15px;height:15px;margin:0}
    .loupe button{flex:none;width:30px;height:28px;min-height:0;padding:0;border:0;color:#f2f2f2}.loupe button svg{width:14px;height:14px}.loupe button:hover{color:#d4af37}.loupe button:disabled{opacity:.35;cursor:default}
    button.mini{display:none;width:52px;height:52px;min-height:0;padding:0;border:0;border-radius:8px;background:transparent;opacity:.8;transition:opacity .2s}
    button.mini:hover,button.mini:focus-visible{opacity:1}button.mini img{display:block;width:100%;height:100%}
    .petite section{display:none}.petite button.mini{display:block}
    button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #f0d27a;outline-offset:2px}
  </style><div id="tout"><section role="region" aria-label="Journal Trader 360"><h2>Journal Trader 360</h2><div class="loupe" role="group" aria-label="Taille de la fenêtre"><button type="button" id="moins" title="Plus petit" aria-label="Fenêtre plus petite"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg><button type="button" id="plus" title="Plus grand" aria-label="Fenêtre plus grande"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg></button></div><button type="button" class="red" title="Réduire" aria-label="Réduire la fenêtre Journal Trader 360"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button><fieldset id="pf"><legend>Plateforme</legend><div class="pf">${[['tradovate', 'Tradovate'], ['topstepx', 'TopstepX']].map(([k, n]) => `<label><input type="radio" name="pf" value="${k}"${k === P.cle ? ' checked' : ''}>${n}</label>`).join('')}</div></fieldset><div id="c" aria-live="polite"></div></section><button type="button" class="mini" title="Journal Trader 360" aria-label="Rouvrir la fenêtre Journal Trader 360"><img alt="" src="${chrome.runtime.getURL('icone-128.png')}"></button></div>`;
  const c = o.getElementById('c');
  document.documentElement.appendChild(hote);
  // Taille (Manu 22/12) : réglable avec − loupe + (19h54), gardée sur cet ordinateur. Au départ : taille normale (19h33, moitié du double essayé), jamais plus grande que la fenêtre.
  const cadre = o.querySelector('section');
  const MIN = 0.7; const MAX = 2;
  let choisie = Number((await chrome.storage.local.get('taille').catch(() => ({}))).taille) || 0;
  const moins = o.getElementById('moins'); const plus = o.getElementById('plus');
  const place = () => { cadre.style.zoom = 1; return Math.max(MIN, Math.min(MAX, (innerHeight - 40) / cadre.offsetHeight, (innerWidth - 40) / 340)); };
  const taille = () => {
    if (!cadre.offsetHeight) return;
    const z = Math.min(choisie || 1, place());
    cadre.style.zoom = z; moins.disabled = z <= MIN + 0.01; plus.disabled = z >= place() - 0.01; cadre.style.zoom = z;
  };
  const changer = (pas) => { const z = Number(cadre.style.zoom); choisie = Math.round(Math.max(MIN, Math.min(place(), z + pas)) * 100) / 100; taille(); chrome.storage.local.set({ taille: choisie }).catch(() => {}); };
  moins.addEventListener('click', () => changer(-0.1)); plus.addEventListener('click', () => changer(0.1));
  // Réduite (Manu 22/12) : juste le logo Trader 360 dans le coin, un clic la rouvre
  const tout = o.getElementById('tout');
  const reduire = (oui) => { tout.classList.toggle('petite', oui); if (!oui) taille(); };
  rouvrir = () => reduire(false);
  const reduite = () => tout.classList.contains('petite');
  o.querySelector('.red').addEventListener('click', () => { reduire(true); o.querySelector('.mini').focus({ preventScroll: true }); });
  o.querySelector('.mini').addEventListener('click', () => { reduire(false); o.querySelector('.red').focus({ preventScroll: true }); });
  new MutationObserver(taille).observe(c, { childList: true, subtree: true, characterData: true });
  addEventListener('resize', taille); taille();
  const attendre = (ms) => new Promise((x) => setTimeout(x, ms));
  const p = (t, cl) => { const e = document.createElement('p'); if (cl) e.className = cl; e.textContent = t; return e; };
  const bouton = (t, cl, faire) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (cl) b.className = cl; b.addEventListener('click', faire); return b; };
  const barre = (...b) => { const d = document.createElement('div'); d.className = 'b'; d.append(...b); return d; };
  const autre = async () => { const x = await chrome.runtime.sendMessage({ type: 'autre' }).catch(() => null); if (x && x.ok) hote.remove(); };
  const arreter = () => { chrome.runtime.sendMessage({ type: 'annuler' }).catch(() => {}); hote.remove(); };

  // Plateforme (Manu 22/12 23h52) : celle de la page est cochée, l autre s ouvre dans son propre onglet
  const pf = o.getElementById('pf');
  pf.addEventListener('change', async (e) => {
    const x = await chrome.runtime.sendMessage({ type: 'changer', plateforme: e.target.value }).catch(() => null);
    if (x && x.ok) hote.remove(); else for (const i of pf.querySelectorAll('input')) i.checked = i.value === P.cle;
  });

  async function connexion() {
    c.replaceChildren(p('Connecte-toi à ' + P.nom + ' comme d’habitude.'), p('Ton identifiant et ton mot de passe restent entre toi et ' + P.nom + ', Trader 360 ne les voit pas.', 'petit'), barre(bouton('Annuler', '', arreter)));
    while (hote.isConnected && !P.compteActif()) await attendre(800);
    if (!hote.isConnected) return;
    if (P.surPage && !P.surPage()) { location.assign(P.page); return; } // onglet ouvert par l extension : retour sur la page Performance après la connexion
    choix();
  }

  async function choix(erreur) {
    pf.hidden = false;
    let liste;
    try { if (P.surPage) c.replaceChildren(p('Lecture de tes comptes…')); liste = await P.comptes(); }
    catch (x) { c.replaceChildren(p('La liste des comptes n’a pas pu être lue : ' + x.message + '.', 'err'), barre(bouton('Annuler', '', arreter), bouton('Réessayer', 'or', () => choix()))); return; }
    const per = document.createElement('fieldset'); per.innerHTML = '<legend>Période à importer</legend>';
    const s = document.createElement('select'); s.setAttribute('aria-label', 'Période à importer');
    for (const [v, t] of P.choix) s.add(new Option(t, v));
    per.append(s);
    const cpt = document.createElement('fieldset'); cpt.innerHTML = '<legend>Comptes à lire</legend>';
    for (const x of liste) { const l = document.createElement('label'); const i = document.createElement('input'); i.type = 'checkbox'; i.value = x.nom; i.checked = true; l.append(i, x.libelle || x.nom); if (x.libelle) l.title = x.nom; cpt.append(l); }
    const e = p(erreur || '', 'err'); e.setAttribute('role', 'alert');
    c.replaceChildren(per, cpt, p('Trader 360 lit seulement tes trades et leurs frais sur cette période, et ajoute les nouveaux à ton journal. Aucun ordre ne sera passé. Fais-le de préférence sans position ouverte.', 'petit'), e,
      barre(bouton('Annuler', '', arreter), bouton('Autoriser l’import', 'or', () => {
        const noms = [...cpt.querySelectorAll('input:checked')].map((i) => i.value);
        if (!noms.length) { e.textContent = 'Coche au moins un compte.'; return; }
        lire(s.value, noms);
      })), ...(P.autre ? [barre(bouton('Ouvrir un autre Tradovate', '', autre))] : []));
  }

  async function lire(periode, noms) {
    if (!(chrome.runtime && chrome.runtime.id)) { // fenêtre d avant une mise à jour : elle ne peut plus parler au journal
      c.replaceChildren(p('L’extension vient d’être mise à jour. Ferme cette fenêtre, puis clique sur l’icône Trader 360 en haut de Chrome.', 'err'), barre(bouton('Fermer', 'or', () => hote.remove())));
      return;
    }
    pf.hidden = true;
    const etat = p('Lecture en cours…');
    c.replaceChildren(etat, p('Ne touche à rien pendant quelques secondes. ' + P.attente, 'petit'));
    try {
      const comptes = await P.lire(periode, noms, (n) => { etat.textContent = 'Lecture du compte ' + n + '…'; });
      const env = await chrome.runtime.sendMessage({ type: 'trades', periode, comptes }).catch(() => null);
      if (!env || !env.ok) throw new Error('ton journal n’a pas répondu. Recommence');
      rouvrir = null;
      if (reduite() && !env.bloque) { hote.remove(); return; }
      if (env.bloque) {
        reduire(false);
        c.replaceChildren(p('Tes trades sont lus, mais Chrome empêche l’extension d’accéder à ton journal.', 'err'),
          p('Dans les réglages, partie « Accès aux sites », allume « Autoriser automatiquement l’accès aux sites suivants ». Recharge ensuite ton journal, tes trades s’ajouteront tout seuls.'),
          barre(bouton('Fermer', '', () => hote.remove()), bouton('Ouvrir les réglages', 'or', () => { chrome.runtime.sendMessage({ type: 'reglages' }).catch(() => {}); })));
        return;
      }
      c.replaceChildren(p(env.attente ? 'Tes trades sont lus. Ton journal vient de s’ouvrir : connecte-toi, ils s’ajouteront tout seuls.' : 'C’est envoyé, tes trades arrivent dans ton journal.'), barre(bouton('Fermer', '', () => hote.remove())));
    } catch (e) {
      reduire(false);
      choix((e.compteChange ? '' : 'La lecture n’a pas marché : ') + e.message + (e.compteChange ? '' : '.'));
    }
  }
  if (P.compteActif() && (!P.surPage || P.surPage())) choix(); else connexion();
  }
  panneau();
})();
