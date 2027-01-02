/* LE PROFIL DU MEMBRE (02/12/2026, demande de Nadir).
 *
 * Le rond en haut à droite du menu ouvre un panneau : la photo (modifiable), le nom, la date
 * d inscription, quelques repères d implication, le thème, les réglages du compte et la
 * déconnexion. Sur téléphone, le même panneau s ouvre depuis l avatar de l Accueil.
 *
 * Les repères (rpc mon_profil, calculés en base) : lives suivis (au moins 5 min de présence),
 * jours de journal remplis, messages dans la communauté (Discord compris une fois l import
 * fait), leçons vues. On montre de l implication, jamais un résultat de trading.
 *
 * La photo : celle de la présentation Discord à l import (photo_source = 'discord'), que le
 * membre peut remplacer ici (photo_source = 'app'). Redimensionnée dans le navigateur en
 * 320 × 320 WebP avant l envoi : une photo de téléphone de 4 Mo devient ~25 Ko.
 * Depuis le 09/12 : une étape de recadrage (glisser, zoomer, dézoomer) avant l envoi, en 480 × 480.
 * Inspirations : le menu compte de Linear et de GitHub (un seul rond, un panneau court).
 */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initiales = (n) => String(n || '?').replace(/\./g, '').split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const sb = () => window.supabaseClient || null;
  const nombre = (n) => Number(n || 0).toLocaleString('fr-FR').replace(/ /g, ' ');

  /* ── Les photos de tous les membres (communauté, menu) : un cache commun ──
     16/12 (Manu) : comme Discord, une personne = une photo, partout et tout de suite. Chaque rond porte
     data-av-user ; quand une photo change (la sienne, ou celle d un autre relue après 5 min), TOUS les
     ronds déjà affichés de cette personne sont remplacés. Avant : un cache figé pour la session, et les
     messages déjà à l écran gardaient l ancienne photo. */
  const photos = {};
  const lu = {};
  const FRAIS = 5 * 60 * 1000;
  function appliquer(id) {
    const url = photos[id];
    document.querySelectorAll(`[data-av-user="${CSS.escape(String(id))}"]`).forEach((el) => {
      const img = el.querySelector('img');
      if (url && img && img.getAttribute('src') === url) return;
      if (url) { el.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy" decoding="async">`; el.classList.add('a-photo'); }
      else { el.textContent = initiales(el.dataset.avNom || '?'); el.classList.remove('a-photo'); }
    });
  }
  async function chargerPhotos(ids) {
    const maintenant = Date.now();
    const manquants = [...new Set(ids)].filter((id) => id && (!(id in photos) || maintenant - (lu[id] || 0) > FRAIS));
    if (!manquants.length || !sb()) return photos;
    manquants.forEach((id) => { if (!(id in photos)) photos[id] = null; lu[id] = maintenant; });
    try {
      const { data } = await sb().from('profils').select('user_id, photo_url').in('user_id', manquants);
      const trouves = {};
      (data || []).forEach((p) => { trouves[p.user_id] = p.photo_url || null; });
      manquants.forEach((id) => {
        const nouvelle = trouves[id] || null;
        if (photos[id] !== nouvelle) { photos[id] = nouvelle; appliquer(id); }
      });
    } catch (e) { /* les photos connues restent */ }
    return photos;
  }
  /** Un avatar : la photo si elle existe, sinon les initiales. */
  function avatar(userId, nom, classe) {
    const url = photos[userId];
    const lien = userId ? ` data-av-user="${esc(userId)}" data-av-nom="${esc(nom)}"` : '';
    return url
      ? `<span class="${classe} a-photo"${lien}><img src="${esc(url)}" alt="" loading="lazy" decoding="async"></span>`
      : `<span class="${classe}"${lien}>${esc(initiales(nom))}</span>`;
  }

  /* ── L état du panneau ── */
  const P = { moi: null, nom: '', email: '', photo: null, reperes: null, ouvert: false };

  async function charger() {
    const c = sb();
    const { data } = await c.auth.getUser();
    const u = data && data.user;
    if (!u) return false;
    P.moi = u.id; P.email = u.email || '';
    const [me, pr, rep, niv] = await Promise.all([
      c.from('users').select('name').eq('uuid', u.id).maybeSingle(),
      c.from('profils').select('photo_url, discord_id, discord_pseudo, discord_lie_le, prenom, nom_famille').eq('user_id', u.id).maybeSingle(),
      c.rpc('mon_profil'),
      // 23/12 (Manu) : le niveau et ce qui manque pour le suivant. La fonction fait aussi le passage
      // automatique (Intermédiaire, Confirmé) ; la notification de félicitations part de la base.
      c.rpc('progression_niveau').then((x) => x, () => ({ error: true })),
    ]);
    P.nom = String((me.data && me.data.name) || '').trim() || P.email.split('@')[0];
    P.photo = (pr.data && pr.data.photo_url) || null;
    if (pr.data && pr.data.prenom) P.nom = [pr.data.prenom, pr.data.nom_famille].filter(Boolean).join(' ');
    P.discord = pr.data ? { id: pr.data.discord_id, pseudo: pr.data.discord_pseudo, prouve: !!pr.data.discord_lie_le } : null;
    photos[u.id] = P.photo; lu[u.id] = Date.now(); appliquer(u.id);
    P.reperes = rep.error ? null : rep.data;
    P.niveau = niv && !niv.error && niv.data && niv.data.actif ? niv.data : null;
    return true;
  }

  /** Les ronds « moi » de l application (menu, accueil) suivent la photo. */
  function majRonds() {
    document.querySelectorAll('[data-profil-rond]').forEach((r) => {
      r.innerHTML = P.photo ? `<img src="${esc(P.photo)}" alt="">` : esc(initiales(P.nom));
      r.classList.toggle('a-photo', !!P.photo);
    });
  }

  function panneau() {
    let el = document.getElementById('t360Profil');
    if (el) return el;
    el = document.createElement('div');
    el.id = 't360Profil';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Mon profil');
    document.body.appendChild(el);
    el.addEventListener('click', clic);
    el.addEventListener('change', (e) => { if (e.target.matches('[data-profil-fichier]')) recadrer(e.target.files && e.target.files[0]); });
    el.addEventListener('input', (e) => { if (e.target.matches('[data-rc-zoom]')) zoomer(Number(e.target.value)); });
    return el;
  }

  function rendre(message) {
    const el = panneau();
    const A = window.Acces || {};
    const droitsConnus = !!(A.droits && A.droits());
    const coach = !!(window.Communaute && document.documentElement.classList.contains('t360-nav') && document.querySelector('#t360Nav [data-nav="coach"]'));
    const accompagne = coach || !droitsConnus || !!(A.aJournal && A.aJournal());
    const r = P.reperes || {};
    const depuis = r.inscrit_le ? new Date(r.inscrit_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
    const messages = (r.messages_app || 0) + (r.messages_discord || 0);
    const tuiles = (accompagne ? [
      ['Lives suivis', r.lives_suivis, 'au moins 5 min de présence'],
      ['Jours de journal', r.jours_journal, 'journées remplies'],
      ['Messages', messages, r.messages_discord ? `dont ${nombre(r.messages_discord)} sur Discord` : 'dans la communauté'],
      ['Leçons vues', r.lecons_vues, 'dans la formation'],
    ] : [['Leçons vues', r.lecons_vues, 'dans la formation']]);
    const sombre = document.body.classList.contains('dark-mode');
    el.innerHTML = `
      <div class="pf-voile" data-profil-fermer></div>
      <div class="pf-carte">
        <div class="pf-haut">
          ${P.photo ? `<div class="pf-photo-zone">
            <button type="button" class="pf-photo a-photo" data-profil-photo-menu aria-haspopup="menu" aria-expanded="false" title="Ma photo"><img src="${esc(P.photo)}" alt="Ta photo"><em>Modifier</em></button>
            <div class="pf-photo-menu" role="menu" hidden>
              <button type="button" role="menuitem" data-profil-recadrer>Recadrer ma photo</button>
              <label role="menuitem">Changer de photo<input type="file" accept="image/*" data-profil-fichier hidden></label>
            </div>
          </div>` : `<label class="pf-photo" title="Ajouter ma photo"><span>${esc(initiales(P.nom))}</span><input type="file" accept="image/*" data-profil-fichier hidden><em>Ajouter</em></label>`}
          <div class="pf-id"><b>${esc(P.nom)}</b><small>${esc(P.email)}</small>${depuis ? `<span class="pf-depuis">Membre depuis le ${esc(depuis)}</span>` : ''}</div>
        </div>
        ${message ? `<p class="pf-message">${esc(message)}</p>` : ''}
        ${P.reperes ? `<div class="pf-reperes">${tuiles.map(([l, v, s]) => `<div><b>${nombre(v)}</b><span>${esc(l)}</span><small>${esc(s)}</small></div>`).join('')}</div>` : ''}
        ${P.niveau ? blocNiveau(P.niveau) : ''}
        <div class="pf-actions">
          ${accompagne ? `<button type="button" data-profil-codes><svg viewBox="0 0 24 24"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>Codes promo prop firms</button>
          <div class="pf-parrain" data-profil-parrain><svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg><span><b>Mon lien de parrainage</b><small data-profil-parrain-lien>Chargement…</small></span></div>
          <button type="button" data-profil-ambassadeur hidden><svg viewBox="0 0 24 24"><path d="M12 3l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900-5.300 2.900 1.100-6L3.400 9.300l6-.8z"/></svg>Mon espace ambassadeur</button>` : '<button type="button" data-profil-ambassadeur hidden><svg viewBox="0 0 24 24"><path d="M12 3l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900-5.300 2.900 1.100-6L3.400 9.300l6-.8z"/></svg>Mon espace ambassadeur</button>'}
          ${(() => { const T = window.T360Appli; if (!(T && T.estCoach && T.estCoach() && document.documentElement.classList.contains('t360-appli'))) return ''; /* 21/12 10h02 (Manu) : dans l appli, Admin et Back-office des coachs sont dans le menu du profil. */ return (T.ouvrirAdmin ? '<button type="button" data-profil-admin><svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2.5"/><rect x="9" y="2.5" width="6" height="3.5" rx="1"/></svg>Admin</button>' : ''); })()}
          ${document.documentElement.classList.contains('t360-appli') ? (() => { /* 21/12 10h54 (Manu) : dans l appli, le choix sombre / clair vit dans le profil et vaut pour tous les écrans. */ const sombre = document.body.classList.contains('dark-mode'); return `<div class="pf-theme" role="radiogroup" aria-label="Apparence"><span><svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>Apparence</span><div><button type="button" role="radio" aria-checked="${sombre}" class="${sombre ? 'est-actif' : ''}" data-profil-theme="sombre">Sombre</button><button type="button" role="radio" aria-checked="${!sombre}" class="${sombre ? '' : 'est-actif'}" data-profil-theme="clair">Clair</button></div></div>`; })() : ''}
          ${accompagne ? '<button type="button" data-profil-compte><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/></svg>Réglages du compte</button>' : ''}
          <button type="button" data-tuto-ouvrir><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/></svg>Revoir la vidéo de présentation de ta plateforme</button>
          <button type="button" class="pf-sortir" data-profil-sortir><svg viewBox="0 0 24 24"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 17l-5-5 5-5M5 12h11"/></svg>Se déconnecter</button>
        </div>
      </div>`;
    if (accompagne) remplirParrainage(); else montrerAmbassadeur();
  }

  /* ── 23/12 (Manu) : le niveau, la barre vers le suivant et ce qui manque (au clic ou par le « i ») ── */
  // Le badge Confirmé, même famille que les badges de la formation (écusson à double anneau, métal or).
  const BADGE_CONFIRME = `<svg class="pf-niveau__badge" viewBox="0 0 64 64" role="img" aria-label="Badge Confirmé"><defs>
    <linearGradient id="pfBadgeOr" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#f3d585"/><stop offset=".52" stop-color="#e8b84b"/><stop offset="1" stop-color="#b98a2e"/></linearGradient></defs>
    <path d="M32 2 58 17v30L32 62 6 47V17Z" fill="#0d0f13" stroke="url(#pfBadgeOr)" stroke-width="2.6"/>
    <path d="M32 8 52.8 20v24L32 56 11.2 44V20Z" fill="none" stroke="url(#pfBadgeOr)" stroke-width="1.1" opacity=".55"/>
    <path d="M32 13 48 22.2v19.6L32 51 16 41.8V22.2Z" fill="url(#pfBadgeOr)" opacity=".13"/>
    <path d="M32 19.5l3.9 8.7 9.5 1-7.1 6.4 2 9.3L32 40.1l-8.3 4.8 2-9.3-7.1-6.4 9.5-1z" fill="url(#pfBadgeOr)"/></svg>`;
  const NOMS_NIVEAU = { debutant: 'Débutant', intermediaire: 'Intermédiaire', confirme: 'Confirmé' };
  function etapesNiveau(n) {
    if (n.rang === 1) {
      const q = Math.min(4, n.quiz_debutant || 0); const j = Math.min(14, n.jours || 0);
      return { suivant: 'Intermédiaire', items: [
        { ok: q >= 4, part: q / 4, texte: q >= 4 ? 'Les 4 quiz du niveau Débutant sont réussis.' : `Réussis les quiz du niveau Débutant (${q} sur 4 pour l’instant).` },
        n.levee_le
          ? { ok: true, part: 1, texte: 'Tu as signé la levée de ton délai de rétractation.' }
          : !n.dans_delai
            ? { ok: true, part: 1, texte: 'Tes 14 jours de rétractation sont passés.' }
            : { ok: false, part: j / 14, texte: `Ton niveau peut s’ouvrir à partir du ${new Date(n.fin_delai + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}, à la fin de tes 14 jours de rétractation.` },
      ] };
    }
    if (n.rang === 2) {
      const q = (n.quiz_05 ? 1 : 0) + (n.quiz_06 ? 1 : 0); const s = Math.min(30, n.seances_conformes || 0);
      return { suivant: 'Confirmé', items: [
        { ok: q >= 2, part: q / 2, texte: q >= 2 ? 'Les quiz des modules 05 et 06 sont réussis.' : `Réussis le${q ? '' : 's'} quiz ${[!n.quiz_05 && '05', !n.quiz_06 && '06'].filter(Boolean).join(' et ')} à 80 % ou plus.` },
        { ok: s >= 30, part: s / 30, texte: s >= 30 ? 'Tes 30 séances conformes sont faites.' : `${s} séance${s > 1 ? 's' : ''} conforme${s > 1 ? 's' : ''} sur 30. Une séance conforme, c’est un jour de trading où tous tes trades sont dans la méthode.` },
      ] };
    }
    return null;
  }
  function blocNiveau(n) {
    const e = etapesNiveau(n);
    const nom = NOMS_NIVEAU[n.niveau] || 'Débutant';
    // 23/12 16h01 (Manu) : au dernier niveau, le badge Confirmé à la place d une barre pleine.
    if (!e) return `<div class="pf-niveau pf-niveau--max">${BADGE_CONFIRME}<div><span class="pf-niveau__eyebrow">Mon niveau</span><b>${esc(nom)}</b><p class="pf-niveau__fin">Tu as atteint le dernier niveau.</p></div></div>`;
    const pct = Math.round(100 * e.items.reduce((t, x) => t + x.part, 0) / e.items.length);
    return `<div class="pf-niveau${P.niveauDetail ? ' est-ouvert' : ''}">
      <div class="pf-niveau__tete"><span>Mon niveau</span><b>${esc(nom)}</b>
        <button type="button" class="pf-niveau__i" data-profil-niveau aria-expanded="${!!P.niveauDetail}" aria-label="Ce qu’il faut pour passer ${esc(e.suivant)}">i</button></div>
      <button type="button" class="pf-niveau__barre" data-profil-niveau aria-label="Progression vers ${esc(e.suivant)}, ${pct} %"><i style="width:${pct}%"></i></button>
      <div class="pf-niveau__bas"><span>Vers ${esc(e.suivant)}</span><span>${pct} %</span></div>
      ${P.niveauDetail ? `<ul class="pf-niveau__liste">${e.items.map((x) => `<li class="${x.ok ? 'est-ok' : ''}">${esc(x.texte)}</li>`).join('')}</ul>` : ''}
      ${n.peut_lever ? '<p class="pf-niveau__levee">Tu as fini le niveau Débutant avant la fin de tes 14 jours. Tu peux commencer l’Intermédiaire tout de suite en renonçant à ton délai de rétractation.</p><button type="button" class="pf-niveau__bouton" data-profil-lever>Commencer plus tôt</button>' : ''}
    </div>`;
  }

  async function versLevee() {
    try { if (window.Acces && window.Acces.entrer) window.Acces.entrer('formation'); } catch (x) { /* rien */ }
    for (let i = 0; i < 60; i++) {
      const bt = document.querySelector('#formationApp [data-lever-delai]');
      if (bt) { bt.scrollIntoView({ behavior: 'smooth', block: 'center' }); bt.click(); return; }
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  async function ouvrir() {
    const el = panneau();
    el.hidden = false;
    P.ouvert = true;
    document.querySelectorAll('[data-profil-ouvrir]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
    if (!P.moi) { el.innerHTML = '<div class="pf-voile" data-profil-fermer></div><div class="pf-carte"><p class="pf-message">Chargement…</p></div>'; }
    else rendre();
    try { await charger(); rendre(); majRonds(); } catch (e) { rendre('Ton profil n’a pas pu être chargé. Réessaie dans un instant.'); }
  }
  function fermer() {
    const el = document.getElementById('t360Profil');
    if (el) el.hidden = true;
    P.ouvert = false;
    document.querySelectorAll('[data-profil-ouvrir]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  }

  async function versBlocCodes() {
    // Depuis le journal ou la formation, l espace communauté est fermé : il faut l OUVRIR sur l Accueil, pas seulement changer de vue.
    try { const C = window.Communaute; const app = document.getElementById('communauteApp');
      if (C && C.ouvrir && (!app || app.hidden)) await C.ouvrir('accueil'); else if (C && C.aller) await C.aller('accueil'); } catch {}
    for (let i = 0; i < 70; i++) { const el = document.querySelector('[data-ac-bloc="codes"]');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('ac-bloc--repere'); setTimeout(() => el.classList.remove('ac-bloc--repere'), 2200); return; }
      await new Promise((r) => setTimeout(r, 150)); }
  }
  // 02/01/2027 : un ancien membre garde sa page tant qu il a des filleuls, ce qui est débloqué lui reste dû. Aucun lien n est créé ici.
  async function montrerAmbassadeur() {
    try {
      const { data } = await window.supabaseClient.auth.getSession(); const jeton = data && data.session && data.session.access_token; if (!jeton) return;
      const r = await fetch('/api/coach/membres', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ action: 'espace_ambassadeur_existe' }) });
      const c = await r.json().catch(() => ({})); const amb = document.querySelector('#t360Profil [data-profil-ambassadeur]');
      if (r.ok && c.ok && c.resultat.espace && amb && window.EspaceAmbassadeur) amb.hidden = false;
    } catch { /* le menu reste comme il est */ }
  }
  // 14/12 (Manu) : le lien de parrainage (affiliation, 20 %) se retrouve dans ce menu, avec un bouton Copier.
  async function remplirParrainage() {
    const zone = document.querySelector('#t360Profil [data-profil-parrain-lien]'); if (!zone) return;
    try {
      const { data } = await window.supabaseClient.auth.getSession(); const jeton = data && data.session && data.session.access_token;
      const r = await fetch('/api/coach/membres', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify({ action: 'mon_affiliation' }) });
      const c = await r.json().catch(() => ({})); const af = c && c.ok ? c.resultat : null;
      if (!r.ok || !af || !af.lien || af.actif === false) { const coach = !!document.querySelector('#t360Nav [data-nav="coach"]');
        zone.textContent = af && af.actif === false ? 'En pause : écris-nous pour le réactiver.' : 'Indisponible pour le moment.' + (coach && c && c.motif ? ' (' + c.motif + ')' : ''); return; }
      const z = document.querySelector('#t360Profil [data-profil-parrain-lien]'); if (!z) return;
      // 31/12 : la page des filleuls et des commissions. Masquée pour un partenariat à part (`espace` à false).
      const amb = document.querySelector('#t360Profil [data-profil-ambassadeur]'); if (amb && af.espace !== false && window.EspaceAmbassadeur) amb.hidden = false;
      z.innerHTML = `${esc(String(af.lien).replace(/^https?:\/\//, ''))} · 20 % de commission`;
      const ligne = z.closest('[data-profil-parrain]');
      if (ligne && !ligne.querySelector('[data-profil-parrain-copier]')) { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'pf-copier'; bt.dataset.profilParrainCopier = af.lien; bt.textContent = 'Copier'; ligne.appendChild(bt); }
    } catch { zone.textContent = 'Indisponible pour le moment.'; }
  }

  function clic(e) {
    if (e.target.closest('[data-profil-niveau]')) { P.niveauDetail = !P.niveauDetail; return rendre(); }
    // 23/12 15h51 (Manu) : la levée de rétractation se signe dans la Formation (fenêtre du 22/12), on y va et on l ouvre.
    if (e.target.closest('[data-profil-lever]')) { fermer(); return versLevee(); }
    if (e.target.closest('[data-profil-ambassadeur]')) { fermer(); window.EspaceAmbassadeur.ouvrir(); return; }
    if (e.target.closest('[data-profil-admin]')) { fermer(); try { window.T360Appli.ouvrirAdmin(); } catch (x) { /* rien */ } return; }
    if (e.target.closest('[data-profil-backoffice]')) { fermer(); try { window.Communaute.quitterVers('coach'); } catch (x) { /* rien */ } return; }
    const menu = document.querySelector('#t360Profil .pf-photo-menu');
    const b = e.target.closest('[data-profil-codes],[data-profil-parrain-copier],[data-profil-fermer],[data-profil-theme],[data-profil-compte],[data-profil-sortir],[data-profil-discord],[data-profil-recadrer],[data-rc-annuler],[data-rc-valider],[data-rc-pas],[data-profil-photo-menu]');
    // 09/12 16h30 (Manu) : taper sur la photo propose « Recadrer » ou « Changer de photo ».
    if (b && b.hasAttribute('data-profil-photo-menu')) {
      if (menu) { menu.hidden = !menu.hidden; b.setAttribute('aria-expanded', String(!menu.hidden)); }
      return;
    }
    if (menu && !menu.hidden && !e.target.closest('.pf-photo-menu')) { menu.hidden = true; }
    if (!b) return;
    if (b.hasAttribute('data-profil-recadrer')) return recadrer(null, P.photo);
    if (b.hasAttribute('data-rc-annuler')) { R.img = null; return rendre(); }
    if (b.hasAttribute('data-rc-pas')) return zoomer(R.z * (b.getAttribute('data-rc-pas') === '+' ? 1.15 : 1 / 1.15));
    if (b.hasAttribute('data-rc-valider')) return enregistrerRecadrage();
    if (b.hasAttribute('data-profil-fermer')) return fermer();
    // 14/12 (Manu) : « Codes promo prop firms » mène au bloc de l Accueil, mis en évidence.
    if (b.hasAttribute('data-profil-codes')) { fermer(); return versBlocCodes(); }
    if (b.hasAttribute('data-profil-parrain-copier')) { const l = b.dataset.profilParrainCopier;
      try { navigator.clipboard.writeText(l); b.textContent = 'Copié'; setTimeout(() => { b.textContent = 'Copier'; }, 1600); } catch {} return; }
    if (b.hasAttribute('data-profil-discord')) return relierDiscord(b);
    if (b.hasAttribute('data-profil-theme')) {
      const veut = b.getAttribute('data-profil-theme'); const sombre = document.body.classList.contains('dark-mode');
      if ((veut === 'sombre') !== sombre && typeof window.toggleTheme === 'function') window.toggleTheme();
      // Même effet que l interrupteur du menu : journal, Accueil, Communauté ET formation.
      const dk = document.body.classList.contains('dark-mode'); const f = document.getElementById('formationApp');
      if (f) { if (dk) f.removeAttribute('data-theme'); else f.setAttribute('data-theme', 'clair'); }
      try { localStorage.setItem('formationTheme', dk ? 'sombre' : 'clair'); } catch (er) { /* rien */ }
      return rendre();
    }
    if (b.hasAttribute('data-profil-compte')) {
      fermer();
      if (window.Communaute) window.Communaute.quitterVers('journal');
      setTimeout(() => { if (window.showSection) window.showSection('myProfile'); }, 60);
      return;
    }
    if (b.hasAttribute('data-profil-sortir')) {
      fermer();
      const A = window.Acces || {};
      if (A.deconnecter) A.deconnecter(); else if (typeof window.logout === 'function') window.logout();
    }
  }

  /* « Relier mon Discord » (lot 5) : le serveur prépare l autorisation, Discord renvoie ensuite sur
     /api/discord/retour, qui rattache l historique et revient ici avec ?discord=ok&messages=N. */
  async function relierDiscord(b) {
    b.disabled = true; b.textContent = '…';
    try {
      const { data } = await sb().auth.getSession();
      const jeton = data && data.session && data.session.access_token;
      const r = await fetch('/api/user/profile?action=discord-debut', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ retour: location.pathname }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.error || 'réessaie dans un instant');
      location.href = j.url;
    } catch (e) { rendre('La liaison Discord n’a pas pu démarrer : ' + e.message); }
  }
  /** Au retour de Discord : le message dans le panneau, et l adresse nettoyée. */
  function retourDiscord() {
    const p = new URLSearchParams(location.search); const etat = p.get('discord'); if (!etat) return;
    ['discord', 'messages', 'motif'].forEach((k) => p.delete(k));
    history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash);
    const motifs = { expire: 'le lien a expiré, recommence', pris: 'ce compte Discord est déjà relié à un autre membre', annule: '', discord: 'Discord n’a pas répondu, réessaie', base: 'l’enregistrement a échoué, réessaie' };
    const msg = etat === 'ok' ? `Ton Discord est relié${retourDiscord.n ? ` : ${retourDiscord.n} message${retourDiscord.n > 1 ? 's' : ''} rattaché${retourDiscord.n > 1 ? 's' : ''} à ton profil` : ''}.`
      : etat === 'annule' ? 'Liaison annulée.' : `La liaison n’a pas abouti : ${motifs[retourDiscord.motif] || 'réessaie'}.`;
    setTimeout(async () => { await ouvrir(); rendre(msg); }, 600);
  }
  (function () { const p = new URLSearchParams(location.search); retourDiscord.n = Number(p.get('messages')) || 0; retourDiscord.motif = p.get('motif') || ''; })();

  /* ── RECADRER LA PHOTO (09/12, Manu : « je peux même pas dézoomer la photo ou la recadrer »).
     Comme WhatsApp, Slack ou Discord : la photo s affiche derrière un cercle, on la fait glisser
     avec la souris ou le doigt, on zoome avec le curseur, la molette ou deux doigts. On peut
     dézoomer jusqu à voir la photo entière (le reste du rond est alors rempli de noir).
     À l enregistrement, ce qui est dans le cercle devient la photo (480 × 480, WebP). ── */
  const D = 240;          // côté de la zone de recadrage, en pixels écran
  const SORTIE = 480;     // côté de la photo enregistrée
  const R = { img: null, z: 1, zmin: 1, zmax: 4, x: 0, y: 0, base: 1, ptrs: new Map(), pinch: 0 };

  function chargerImage(fichier, url) {
    return new Promise((ok, ko) => {
      const img = new Image();
      const src = fichier ? URL.createObjectURL(fichier) : url;
      if (!fichier) img.crossOrigin = 'anonymous';
      img.onload = () => ok(img);
      img.onerror = () => ko(new Error('ce fichier n’est pas une image lisible'));
      img.src = src;
    });
  }
  async function recadrer(fichier, url) {
    if (!fichier && !url) return;
    if (fichier && fichier.size > 15 * 1024 * 1024) return rendre('Photo trop lourde (15 Mo au plus).');
    try { R.img = await chargerImage(fichier, url); } catch (e) { return rendre('La photo n’a pas pu être ouverte : ' + e.message); }
    const w = R.img.naturalWidth, h = R.img.naturalHeight;
    R.base = D / Math.min(w, h);                 // zoom 1 = la photo couvre tout le cercle
    R.zmin = Math.min(1, D / Math.max(w, h) / R.base); // dézoom max = photo entière visible
    R.z = 1; R.x = 0; R.y = 0;
    const el = panneau();
    const carte = el.querySelector('.pf-carte');
    carte.innerHTML = `
      <div class="rc">
        <b class="rc-titre">Recadrer ta photo</b>
        <p class="rc-aide">Fais glisser la photo, zoome avec le curseur.</p>
        <div class="rc-scene" data-rc-scene style="width:${D}px;height:${D}px"><img alt="" draggable="false" src="${esc(R.img.src)}"><span class="rc-cercle"></span></div>
        <div class="rc-zoom">
          <button type="button" data-rc-pas="-" aria-label="Dézoomer">−</button>
          <input type="range" data-rc-zoom min="${R.zmin}" max="${R.zmax}" step="0.01" value="1" aria-label="Zoom">
          <button type="button" data-rc-pas="+" aria-label="Zoomer">+</button>
        </div>
        <div class="rc-actions"><button type="button" data-rc-annuler>Annuler</button><button type="button" class="rc-ok" data-rc-valider>Enregistrer</button></div>
      </div>`;
    brancherScene(carte.querySelector('[data-rc-scene]'));
    dessiner();
  }
  function borner() {
    const W = R.img.naturalWidth * R.base * R.z, H = R.img.naturalHeight * R.base * R.z;
    const mx = Math.abs(W - D) / 2, my = Math.abs(H - D) / 2;
    R.x = Math.max(-mx, Math.min(mx, R.x));
    R.y = Math.max(-my, Math.min(my, R.y));
  }
  function dessiner() {
    const scene = document.querySelector('#t360Profil [data-rc-scene]');
    if (!scene || !R.img) return;
    borner();
    const W = R.img.naturalWidth * R.base * R.z, H = R.img.naturalHeight * R.base * R.z;
    const img = scene.querySelector('img');
    img.style.width = W + 'px'; img.style.height = H + 'px';
    img.style.transform = `translate(${(D - W) / 2 + R.x}px, ${(D - H) / 2 + R.y}px)`;
    const curseur = document.querySelector('#t360Profil [data-rc-zoom]');
    if (curseur && Number(curseur.value) !== R.z) curseur.value = R.z;
  }
  function zoomer(z) {
    if (!R.img) return;
    const avant = R.z;
    R.z = Math.max(R.zmin, Math.min(R.zmax, z));
    const f = R.z / avant; R.x *= f; R.y *= f;   // le centre reste au même endroit de la photo
    dessiner();
  }
  function brancherScene(scene) {
    scene.addEventListener('pointerdown', (e) => { scene.setPointerCapture(e.pointerId); R.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); R.pinch = 0; });
    scene.addEventListener('pointermove', (e) => {
      const p = R.ptrs.get(e.pointerId); if (!p) return;
      if (R.ptrs.size === 2) {
        const [a, b] = [...R.ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX; p.y = e.clientY;
        const [a2, b2] = [...R.ptrs.values()];
        const d2 = Math.hypot(a2.x - b2.x, a2.y - b2.y);
        if (d > 0) zoomer(R.z * d2 / d);
        return;
      }
      R.x += e.clientX - p.x; R.y += e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      dessiner();
    });
    const lacher = (e) => { R.ptrs.delete(e.pointerId); };
    scene.addEventListener('pointerup', lacher);
    scene.addEventListener('pointercancel', lacher);
    scene.addEventListener('wheel', (e) => { e.preventDefault(); zoomer(R.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
  }
  function exporter() {
    return new Promise((ok, ko) => {
      const k = SORTIE / D;
      const W = R.img.naturalWidth * R.base * R.z, H = R.img.naturalHeight * R.base * R.z;
      const cv = document.createElement('canvas'); cv.width = SORTIE; cv.height = SORTIE;
      const cx = cv.getContext('2d');
      cx.fillStyle = '#0b0c0f'; cx.fillRect(0, 0, SORTIE, SORTIE);
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(R.img, ((D - W) / 2 + R.x) * k, ((D - H) / 2 + R.y) * k, W * k, H * k);
      cv.toBlob((b) => {
        if (b && b.type === 'image/webp') return ok({ blob: b, ext: 'webp', type: 'image/webp' });
        cv.toBlob((j) => (j ? ok({ blob: j, ext: 'jpg', type: 'image/jpeg' }) : ko(new Error('image illisible'))), 'image/jpeg', 0.88);
      }, 'image/webp', 0.88);
    });
  }
  async function enregistrerRecadrage() {
    if (!R.img) return;
    let fichier;
    try { fichier = await exporter(); } catch (e) { return rendre('La photo n’a pas pu être préparée : ' + ((e && e.message) || 'réessaie')); }
    R.img = null;
    envoyerPhoto(fichier);
  }
  async function envoyerPhoto({ blob, ext, type }) {
    rendre('Envoi de ta photo…');
    try {
      const c = sb();
      const chemin = `${P.moi}/photo-${Date.now()}.${ext}`;
      const { error: e1 } = await c.storage.from('avatars').upload(chemin, blob, { contentType: type, upsert: false, cacheControl: '31536000' });
      if (e1) throw e1;
      const url = c.storage.from('avatars').getPublicUrl(chemin).data.publicUrl;
      const { error: e2 } = await c.from('profils').upsert({ user_id: P.moi, photo_url: url, photo_source: 'app' }, { onConflict: 'user_id' });
      if (e2) throw e2;
      P.photo = url; photos[P.moi] = url; lu[P.moi] = Date.now();
      majRonds(); appliquer(P.moi);
      rendre('Photo mise à jour.');
    } catch (e) {
      console.warn('[PROFIL] photo :', e && e.message);
      rendre('La photo n’a pas pu être enregistrée : ' + ((e && e.message) || 'réessaie'));
    }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-profil-ouvrir]');
    if (!b) return;
    e.preventDefault();
    if (P.ouvert) fermer(); else ouvrir();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !P.ouvert) return;
    if (R.img) { R.img = null; rendre(); } else fermer();
  });

  /** Au chargement de la session : les ronds prennent la photo. */
  async function preparerRonds() { try { if (await charger()) { majRonds(); retourDiscord(); } } catch (e) { /* les initiales restent */ } }

  // 16/12 : une photo changée ailleurs arrive aussi sur un écran resté ouvert (l appli peut rester ouverte des jours).
  setInterval(() => {
    if (document.hidden) return;
    const ids = [...document.querySelectorAll('[data-av-user]')].map((el) => el.dataset.avUser);
    if (ids.length) chargerPhotos(ids);
  }, FRAIS);

  window.T360Profil = { ouvrir, fermer, avatar, chargerPhotos, photos, majRonds, preparerRonds };
})();
