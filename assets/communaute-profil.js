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
 * Inspirations : le menu compte de Linear et de GitHub (un seul rond, un panneau court).
 */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initiales = (n) => String(n || '?').replace(/\./g, '').split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const sb = () => window.supabaseClient || null;
  const nombre = (n) => Number(n || 0).toLocaleString('fr-FR').replace(/ /g, ' ');

  /* ── Les photos de tous les membres (communauté, menu) : un cache commun ── */
  const photos = {};
  async function chargerPhotos(ids) {
    const manquants = [...new Set(ids)].filter((id) => id && !(id in photos));
    if (!manquants.length || !sb()) return photos;
    manquants.forEach((id) => { photos[id] = null; });
    try {
      const { data } = await sb().from('profils').select('user_id, photo_url').in('user_id', manquants);
      (data || []).forEach((p) => { photos[p.user_id] = p.photo_url || null; });
    } catch (e) { /* les initiales restent */ }
    return photos;
  }
  /** Un avatar : la photo si elle existe, sinon les initiales. */
  function avatar(userId, nom, classe) {
    const url = photos[userId];
    return url
      ? `<span class="${classe} a-photo"><img src="${esc(url)}" alt="" loading="lazy" decoding="async"></span>`
      : `<span class="${classe}">${esc(initiales(nom))}</span>`;
  }

  /* ── L état du panneau ── */
  const P = { moi: null, nom: '', email: '', photo: null, reperes: null, ouvert: false };

  async function charger() {
    const c = sb();
    const { data } = await c.auth.getUser();
    const u = data && data.user;
    if (!u) return false;
    P.moi = u.id; P.email = u.email || '';
    const [me, pr, rep] = await Promise.all([
      c.from('users').select('name').eq('uuid', u.id).maybeSingle(),
      c.from('profils').select('photo_url, discord_id, discord_pseudo, discord_lie_le, prenom, nom_famille').eq('user_id', u.id).maybeSingle(),
      c.rpc('mon_profil'),
    ]);
    P.nom = String((me.data && me.data.name) || '').trim() || P.email.split('@')[0];
    P.photo = (pr.data && pr.data.photo_url) || null;
    if (pr.data && pr.data.prenom) P.nom = [pr.data.prenom, pr.data.nom_famille].filter(Boolean).join(' ');
    P.discord = pr.data ? { id: pr.data.discord_id, pseudo: pr.data.discord_pseudo, prouve: !!pr.data.discord_lie_le } : null;
    photos[u.id] = P.photo;
    P.reperes = rep.error ? null : rep.data;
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
    el.addEventListener('change', (e) => { if (e.target.matches('[data-profil-fichier]')) envoyerPhoto(e.target.files && e.target.files[0]); });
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
          <label class="pf-photo ${P.photo ? 'a-photo' : ''}" title="Changer ma photo">
            ${P.photo ? `<img src="${esc(P.photo)}" alt="Ta photo">` : `<span>${esc(initiales(P.nom))}</span>`}
            <input type="file" accept="image/*" data-profil-fichier hidden>
            <em>Changer</em>
          </label>
          <div class="pf-id"><b>${esc(P.nom)}</b><small>${esc(P.email)}</small>${depuis ? `<span class="pf-depuis">Membre depuis le ${esc(depuis)}</span>` : ''}</div>
        </div>
        ${message ? `<p class="pf-message">${esc(message)}</p>` : ''}
        ${P.reperes ? `<div class="pf-reperes">${tuiles.map(([l, v, s]) => `<div><b>${nombre(v)}</b><span>${esc(l)}</span><small>${esc(s)}</small></div>`).join('')}</div>` : ''}
        ${accompagne ? `<div class="pf-discord">
          <span class="pf-discord__ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M19.6 5.6A16 16 0 0 0 15.7 4.4l-.5 1a14.7 14.7 0 0 0-4.4 0l-.5-1a16 16 0 0 0-3.9 1.2C3.9 9.3 3.2 12.9 3.5 16.4a16 16 0 0 0 4.8 2.4l1-1.6a10 10 0 0 1-1.6-.8l.4-.3a11.4 11.4 0 0 0 9.8 0l.4.3c-.5.3-1 .6-1.6.8l1 1.6a16 16 0 0 0 4.8-2.4c.4-4-.6-7.6-2.9-10.8zM9.5 14.3c-.9 0-1.7-.9-1.7-1.9s.7-1.9 1.7-1.9 1.7.9 1.7 1.9-.8 1.9-1.7 1.9zm5 0c-.9 0-1.7-.9-1.7-1.9s.7-1.9 1.7-1.9 1.7.9 1.7 1.9-.8 1.9-1.7 1.9z"/></svg></span>
          <div><b>Discord</b><small>${P.discord && P.discord.prouve ? `Relié${P.discord.pseudo ? ' à ' + esc(P.discord.pseudo) : ''} : ton historique et ta photo sont rattachés.` : 'Relie ton compte pour retrouver tes messages Discord et ta photo dans la communauté.'}</small></div>
          ${P.discord && P.discord.prouve ? '<span class="pf-discord__ok">✓</span>' : '<button type="button" data-profil-discord>Relier</button>'}
        </div>` : ''}
        <div class="pf-actions">
          <button type="button" data-profil-theme><svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>${sombre ? 'Passer en thème clair' : 'Passer en thème sombre'}</button>
          ${accompagne ? '<button type="button" data-profil-compte><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/></svg>Réglages du compte</button>' : ''}
          ${window.T360Tuto && window.T360Tuto.actif() ? '<button type="button" data-tuto-ouvrir><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/></svg>Revoir la vidéo de présentation</button>' : ''}
          <button type="button" class="pf-sortir" data-profil-sortir><svg viewBox="0 0 24 24"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 17l-5-5 5-5M5 12h11"/></svg>Se déconnecter</button>
        </div>
        <p class="pf-note">Ta photo est visible par les membres dans la communauté.</p>
      </div>`;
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

  function clic(e) {
    const b = e.target.closest('[data-profil-fermer],[data-profil-theme],[data-profil-compte],[data-profil-sortir],[data-profil-discord]');
    if (!b) return;
    if (b.hasAttribute('data-profil-fermer')) return fermer();
    if (b.hasAttribute('data-profil-discord')) return relierDiscord(b);
    if (b.hasAttribute('data-profil-theme')) { if (typeof window.toggleTheme === 'function') window.toggleTheme(); return rendre(); }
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

  /** Recadre au centre, réduit à 320 px, encode en WebP (JPEG si le navigateur ne sait pas). */
  function preparer(fichier) {
    return new Promise((ok, ko) => {
      const img = new Image();
      const url = URL.createObjectURL(fichier);
      img.onload = () => {
        const cote = Math.min(img.naturalWidth, img.naturalHeight);
        const cv = document.createElement('canvas'); cv.width = 320; cv.height = 320;
        cv.getContext('2d').drawImage(img, (img.naturalWidth - cote) / 2, (img.naturalHeight - cote) / 2, cote, cote, 0, 0, 320, 320);
        URL.revokeObjectURL(url);
        cv.toBlob((b) => {
          if (b && b.type === 'image/webp') return ok({ blob: b, ext: 'webp', type: 'image/webp' });
          cv.toBlob((j) => (j ? ok({ blob: j, ext: 'jpg', type: 'image/jpeg' }) : ko(new Error('image illisible'))), 'image/jpeg', 0.86);
        }, 'image/webp', 0.86);
      };
      img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('ce fichier n’est pas une image lisible')); };
      img.src = url;
    });
  }
  async function envoyerPhoto(fichier) {
    if (!fichier) return;
    if (fichier.size > 15 * 1024 * 1024) return rendre('Photo trop lourde (15 Mo au plus).');
    rendre('Envoi de ta photo…');
    try {
      const { blob, ext, type } = await preparer(fichier);
      const c = sb();
      const chemin = `${P.moi}/photo-${Date.now()}.${ext}`;
      const { error: e1 } = await c.storage.from('avatars').upload(chemin, blob, { contentType: type, upsert: false, cacheControl: '31536000' });
      if (e1) throw e1;
      const url = c.storage.from('avatars').getPublicUrl(chemin).data.publicUrl;
      const { error: e2 } = await c.from('profils').upsert({ user_id: P.moi, photo_url: url, photo_source: 'app' }, { onConflict: 'user_id' });
      if (e2) throw e2;
      P.photo = url; photos[P.moi] = url;
      majRonds();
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
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && P.ouvert) fermer(); });

  /** Au chargement de la session : les ronds prennent la photo. */
  async function preparerRonds() { try { if (await charger()) { majRonds(); retourDiscord(); } } catch (e) { /* les initiales restent */ } }

  window.T360Profil = { ouvrir, fermer, avatar, chargerPhotos, photos, majRonds, preparerRonds };
})();
