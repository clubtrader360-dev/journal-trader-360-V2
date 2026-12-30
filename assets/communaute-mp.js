/* LA MESSAGERIE PRIVÉE (demande de Nadir, 03/12/2026).
 *
 * Un membre écrit à un autre membre ou à un coach. Seuls les deux participants lisent la
 * conversation : ni les coachs ni les administrateurs n'y ont accès (politiques en base).
 * Le nom affiché et l'heure viennent de la base ; une conversation à deux est unique
 * (communaute_mp_ouvrir la retrouve au lieu d'en créer une seconde).
 *
 * L'écran : la liste des conversations à gauche (non-lus en or), « Nouveau message » pour
 * chercher n'importe quel membre ou coach, et la conversation ouverte à droite. Entrée envoie,
 * Maj + Entrée va à la ligne. Les messages arrivent en temps réel.
 * Inspirations : les messages privés de Slack et de Linear (liste dense, fil sobre).
 */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const texte = (s) => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\n/g, '<br>');
  const initiales = (n) => String(n || '?').replace(/\./g, '').split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const M = { ctx: null, centre: null, liste: [], conv: null, autre: null, messages: [], annuaire: null, nouveau: false, cherche: '', canal: null, moi: null, photos: [], envoiPhotos: false, brouillon: '' };

  const heure = (iso) => {
    const d = new Date(iso); const auj = new Date();
    if (d.toDateString() === auj.toDateString()) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  };
  const avatar = (id, nom, cls) => (window.T360Profil ? window.T360Profil.avatar(id, nom, cls) : `<span class="${cls}">${esc(initiales(nom))}</span>`);

  async function chargerListe() {
    const { data, error } = await M.ctx.sb().rpc('communaute_mp_liste');
    M.liste = error ? [] : (data || []);
    if (window.T360Profil) await window.T360Profil.chargerPhotos(M.liste.map((x) => x.autre_id));
    M.ctx.majNonLus(M.liste.reduce((a, x) => a + (x.non_lus || 0), 0));
  }
  async function annuaire() {
    if (M.annuaire) return M.annuaire;
    const { data } = await M.ctx.sb().rpc('communaute_annuaire');
    M.annuaire = (data || []).filter((x) => x.id !== M.moi);
    if (window.T360Profil) await window.T360Profil.chargerPhotos(M.annuaire.map((x) => x.id));
    return M.annuaire;
  }

  async function rendre(centre, ctx, cible) {
    M.centre = centre; M.ctx = ctx; M.moi = ctx.moi;
    centre.innerHTML = '<p class="cm-attente">Chargement des messages…</p>';
    await chargerListe();
    ecouter();
    if (cible) await ouvrirAvec(cible); else { if (!M.conv && M.liste[0] && window.innerWidth >= 1024) await ouvrirConv(M.liste[0].conversation_id); dessiner(); }
  }

  async function ouvrirAvec(userId) {
    const { data, error } = await M.ctx.sb().rpc('communaute_mp_ouvrir', { autre: userId });
    if (error) { M.erreur = error.message; dessiner(); return; }
    M.nouveau = false; M.cherche = '';
    await ouvrirConv(data, userId);
  }
  async function ouvrirConv(id, autreId) {
    M.conv = id;
    const l = M.liste.find((x) => x.conversation_id === id);
    const ann = (!l && autreId) ? (await annuaire()).find((x) => x.id === autreId) : null;
    M.autre = l ? { id: l.autre_id, nom: l.autre_nom, coach: l.autre_coach } : ann ? { id: ann.id, nom: ann.nom, coach: ann.coach } : { id: autreId, nom: 'Membre', coach: false };
    let req = M.ctx.sb().from('communaute_mp').select('id, user_id, auteur_nom, contenu, piece, supprime, created_at').eq('conversation_id', id).order('created_at', { ascending: true }).limit(300);
    if (l && l.masque_a) req = req.gt('created_at', l.masque_a); // conversation supprimée de mon côté : seulement ce qui a suivi
    const { data } = await req;
    M.messages = data || []; M.photos = []; M.brouillon = '';
    dessiner();
    marquerLu();
  }
  async function marquerLu() {
    if (!M.conv) return;
    await M.ctx.sb().from('communaute_conversation_membres').update({ lu_a: new Date().toISOString() }).eq('conversation_id', M.conv).eq('user_id', M.moi);
    const l = M.liste.find((x) => x.conversation_id === M.conv); if (l) l.non_lus = 0;
    M.ctx.majNonLus(M.liste.reduce((a, x) => a + (x.non_lus || 0), 0));
    const it = M.centre && M.centre.querySelector(`[data-mp-conv="${M.conv}"]`); if (it) it.classList.remove('est-nonlu');
  }

  function dessiner() {
    if (!M.centre || !M.centre.isConnected) return;
    const q = M.cherche.trim().toLowerCase();
    const resultats = M.nouveau && M.annuaire ? M.annuaire.filter((x) => !q || x.nom.toLowerCase().includes(q)).sort((a, b) => (b.coach - a.coach) || a.nom.localeCompare(b.nom, 'fr')) : [];
    M.centre.innerHTML = `<div class="cm-salon-vue mp-vue ${M.conv ? 'a-conv' : ''}"><div class="cm-salon-principal">
      <div class="cm-entete"><header class="cm-salon-tete mp-tete"><div class="cm-salon-titre"><h1>💬 Messages</h1><button type="button" class="cm-info" aria-label="À propos des messages" aria-expanded="false" onclick="const e=this.closest('.cm-entete');this.setAttribute('aria-expanded',e.classList.toggle('info-ouverte'))">i</button><p>Écris à un membre ou à un coach. Seules les deux personnes de la conversation la lisent.</p></div>
        <div class="cm-salon-tete__actions"><button type="button" class="cs-btn-g mp-btn-nv" data-mp-nouveau><span class="mp-btn-nv__ic" aria-hidden="true">✎</span><span class="mp-btn-nv__t"><span>Nouveau</span> <span>message</span></span></button></div></header></div>
      ${M.erreur ? `<p class="ad-message">${esc(M.erreur)}</p>` : ''}
      <div class="mp-ecran">
        <aside class="mp-liste">
          ${M.liste.length ? M.liste.map((x) => `<button type="button" class="mp-it ${x.conversation_id === M.conv ? 'est-actif' : ''} ${x.non_lus ? 'est-nonlu' : ''}" data-mp-conv="${esc(x.conversation_id)}">
              ${avatar(x.autre_id, x.autre_nom, 'mp-av')}
              <span class="mp-it__t"><span class="mp-it__l"><b>${esc(x.autre_nom)}</b>${x.autre_coach ? '<em class="cm-coach">Coach</em>' : ''}<small>${esc(heure(x.derniere_activite))}</small></span>
                <span class="mp-it__d">${x.dernier_auteur === M.moi ? 'Toi : ' : ''}${esc(x.dernier || '')}</span></span>
              ${x.non_lus ? `<i class="mp-nb">${x.non_lus}</i>` : ''}</button>`).join('')
            : (M.nouveau ? '' : '<p class="cs-sourd mp-vide">Aucune conversation. « Nouveau message » pour écrire à quelqu’un.</p>')}
        </aside>
        <section class="mp-fil">${M.conv ? `
          <div class="mp-fil__t"><button type="button" class="cm-lien-sourd mp-retour" data-mp-retour aria-label="Retour aux conversations">←</button>${avatar(M.autre.id, M.autre.nom, 'mp-av')}<b>${esc(M.autre.nom)}</b>${M.autre.coach ? '<em class="cm-coach">Coach</em>' : ''}<button type="button" class="cm-lien-sourd mp-suppr" data-mp-supprimer title="Supprimer la conversation de ta liste">Supprimer la conversation</button></div>
          <div class="mp-msgs" data-mp-msgs>${M.messages.length ? M.messages.map((m, i) => {
            const mien = m.user_id === M.moi; const prev = M.messages[i - 1];
            const jour = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
            return `${jour ? `<div class="mp-jour">${esc(new Date(m.created_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>` : ''}
              <div class="mp-m ${mien ? 'est-mien' : ''}" data-mp-m="${esc(m.id)}"><div class="mp-bulle">${m.supprime ? '<em class="cs-sourd">Message retiré</em>' : `${(m.piece && m.piece.images || []).filter((u) => /^https:\/\/zgihbpgoorymomtsbxpz\.supabase\.co\/storage\/v1\/object\/public\/communaute-fichiers\//.test(u)).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join('')}${m.contenu ? texte(m.contenu) : ''}`}</div>
                <small>${esc(new Date(m.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))}${mien && !m.supprime ? ` · <button type="button" class="cm-lien-sourd" data-mp-retirer="${esc(m.id)}">Retirer</button>` : ''}</small></div>`;
          }).join('') : `<p class="cs-sourd mp-vide">Commence la conversation avec ${esc(M.autre.nom)}.</p>`}</div>
          <form class="mp-composer" data-mp-form>
            <div class="cm-apercus mp-apercus">${M.photos.map((u, i) => `<span class="cm-apercu"><img src="${esc(u)}" alt=""><button type="button" data-mp-photo-retirer="${i}" aria-label="Retirer la photo">✕</button></span>`).join('')}${M.envoiPhotos ? '<span class="cm-apercu cm-apercu--charge">…</span>' : ''}</div>
            <div class="cm-outils"><label class="cm-photo-btn" title="Joindre des photos (4 au plus)" aria-label="Joindre des photos"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/></svg><input type="file" accept="image/*" multiple data-mp-photos hidden></label>${window.T360Emoji ? window.T360Emoji.bouton('[data-mp-saisie]') : ''}</div>
            <textarea data-mp-saisie rows="1" maxlength="4000" placeholder="Écris à ${esc(M.autre.nom)}…" aria-label="Ton message">${esc(M.brouillon)}</textarea>
            <button type="submit" class="cm-envoyer" aria-label="Envoyer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg></button></form>`
          : '<div class="mp-accueil"><span>💬</span><b>Tes conversations privées</b><small>Choisis une conversation, ou écris à un membre ou à un coach avec « Nouveau message ».</small></div>'}</section>
      </div></div></div>
      ${M.nouveau ? `<div class="mp-pop ${M.popVu ? '' : 'mp-pop--entre'}" data-mp-pop role="dialog" aria-modal="true" aria-label="Nouveau message"><div class="mp-pop__fond" data-mp-pop-fermer></div>
        <div class="mp-pop__carte"><div class="mp-pop__tete"><b>Nouveau message</b><button type="button" class="mp-pop__x" data-mp-pop-fermer aria-label="Fermer">✕</button></div>
        <div class="mp-nouveau"><input type="search" data-mp-cherche value="${esc(M.cherche)}" placeholder="Cherche un membre ou un coach…" aria-label="Chercher un membre">
            <div class="mp-res">${resultats.map((x) => `<button type="button" class="mp-it" data-mp-avec="${esc(x.id)}">${avatar(x.id, x.nom, 'mp-av')}<span class="mp-it__t"><b>${esc(x.nom)}</b>${x.coach ? '<em class="cm-coach">Coach</em>' : ''}</span></button>`).join('') || '<p class="cs-sourd">Personne à ce nom.</p>'}</div></div></div></div>` : ''}`;
    if (M.nouveau) M.popVu = true; else M.popVu = false;
    brancher();
    const box = M.centre.querySelector('[data-mp-msgs]'); if (box) box.scrollTop = box.scrollHeight;
  }

  function brancher() {
    const c = M.centre; M.erreur = '';
    c.querySelector('[data-mp-nouveau]').addEventListener('click', async () => { M.nouveau = !M.nouveau; M.cherche = ''; if (M.nouveau) await annuaire(); dessiner(); const ch = c.querySelector('[data-mp-cherche]'); if (ch) ch.focus(); });
    c.querySelectorAll('[data-mp-pop-fermer]').forEach((b) => b.addEventListener('click', () => { M.nouveau = false; dessiner(); }));
    if (!M.echapBranche) { M.echapBranche = true; document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && M.nouveau) { M.nouveau = false; dessiner(); } }); }
    const ch = c.querySelector('[data-mp-cherche]');
    if (ch) ch.addEventListener('input', () => { M.cherche = ch.value; const p = ch.selectionStart; dessiner(); const n = M.centre.querySelector('[data-mp-cherche]'); n.focus(); n.setSelectionRange(p, p); });
    c.querySelectorAll('[data-mp-avec]').forEach((b) => b.addEventListener('click', () => { M.nouveau = false; ouvrirAvec(b.dataset.mpAvec); }));
    c.querySelectorAll('[data-mp-conv]').forEach((b) => b.addEventListener('click', () => { M.nouveau = false; ouvrirConv(b.dataset.mpConv); }));
    const r = c.querySelector('[data-mp-retour]'); if (r) r.addEventListener('click', () => { M.conv = null; dessiner(); });
    c.querySelectorAll('[data-mp-retirer]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Retirer ce message ? Il sera remplacé par « Message retiré ».')) return;
      await M.ctx.sb().from('communaute_mp').update({ supprime: true }).eq('id', b.dataset.mpRetirer);
      const m = M.messages.find((x) => x.id === b.dataset.mpRetirer); if (m) m.supprime = true; dessiner();
    }));
    const sup = c.querySelector('[data-mp-supprimer]');
    if (sup) sup.addEventListener('click', async () => {
      if (!confirm(`Supprimer la conversation avec ${M.autre.nom} ? Elle disparaît de ta liste, pas de la sienne. Si cette personne t’écrit à nouveau, la conversation revient avec ses nouveaux messages seulement.`)) return;
      const { error } = await M.ctx.sb().rpc('communaute_mp_masquer', { p_conv: M.conv });
      if (error) { M.erreur = 'Non supprimée : ' + error.message; dessiner(); return; }
      M.conv = null; await chargerListe(); dessiner();
    });
    const f = c.querySelector('[data-mp-form]');
    if (f) {
      const t = f.querySelector('[data-mp-saisie]'); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
      t.addEventListener('input', () => { M.brouillon = t.value; });
      const fichiers = f.querySelector('[data-mp-photos]');
      const joindre = async (liste) => {
        if (!liste.length) return; M.envoiPhotos = true; dessiner();
        try { M.photos.push(...await M.ctx.televerserPhotos(liste, 4 - M.photos.length)); } catch (e) { M.erreur = 'Photo non envoyée : ' + ((e && e.message) || 'réessaie'); }
        M.envoiPhotos = false; dessiner();
      };
      fichiers.addEventListener('change', () => { joindre([...fichiers.files]); fichiers.value = ''; });
      t.addEventListener('paste', (e) => { const imgs = [...((e.clipboardData && e.clipboardData.files) || [])].filter((x) => /^image\//.test(x.type)); if (imgs.length) { e.preventDefault(); joindre(imgs); } });
      f.querySelectorAll('[data-mp-photo-retirer]').forEach((b) => b.addEventListener('click', () => { M.photos.splice(+b.dataset.mpPhotoRetirer, 1); dessiner(); }));
      t.addEventListener('input', () => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 180) + 'px'; });
      t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } });
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); const contenu = t.value.trim(); if (!contenu && !M.photos.length) return;
        if (M.envoiPhotos) return;
        t.disabled = true;
        const ligne = { conversation_id: M.conv, contenu: contenu || null };
        if (M.photos.length) ligne.piece = { images: M.photos.slice(0, 4) };
        const { data, error } = await M.ctx.sb().from('communaute_mp').insert(ligne).select('id, user_id, auteur_nom, contenu, piece, supprime, created_at').single();
        t.disabled = false;
        if (error) { M.erreur = 'Message non envoyé : ' + error.message; dessiner(); return; }
        if (!M.messages.some((x) => x.id === data.id)) M.messages.push(data);
        M.photos = []; M.brouillon = ''; t.value = ''; // 07/12 (Nadir) : le champ se vide dès l envoi
        await chargerListe(); dessiner();
      });
    }
  }

  /* Le temps réel : un message reçu s'affiche, la liste et les pastilles se mettent à jour */
  function ecouter() {
    if (M.canal || !M.ctx) return;
    M.canal = M.ctx.sb().channel('mp-' + M.moi)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'communaute_mp' }, async (p) => {
        const m = p.new; if (!m) return;
        const ouverte = M.conv === m.conversation_id && M.centre && M.centre.isConnected && M.centre.querySelector('.mp-vue');
        if (ouverte && !M.messages.some((x) => x.id === m.id)) { M.messages.push(m); }
        await chargerListe();
        if (ouverte) { dessiner(); if (m.user_id !== M.moi) marquerLu(); }
        else if (M.centre && M.centre.isConnected && M.centre.querySelector('.mp-vue')) dessiner();
      }).subscribe();
  }

  /** Les non-lus, au démarrage de la communauté (pour la pastille du menu) */
  async function compter(ctx) {
    M.ctx = M.ctx || ctx; M.moi = M.moi || ctx.moi;
    const { data } = await ctx.sb().rpc('communaute_mp_liste');
    ecouter();
    return (data || []).reduce((a, x) => a + (x.non_lus || 0), 0);
  }

  /* 30/12 (idée de Philippe, demande de Manu) : écrire à plusieurs membres d un coup, depuis la carte.
     Chacun reçoit le message dans SA conversation privée avec l auteur : personne ne voit les autres
     destinataires, et chacun répond à l auteur seul. Rien de nouveau en base. */
  function ecrireAPlusieurs({ sb, moi, titre, gens, voirMessages }) {
    const racine = document.getElementById('communauteApp'); if (!racine) return;
    const vu = racine.querySelector('[data-mp-plusieurs]'); if (vu) vu.remove();
    const pop = document.createElement('div'); pop.className = 'mp-pop mp-pop--entre'; pop.dataset.mpPlusieurs = '';
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-label', titre);
    pop.innerHTML = `<div class="mp-pop__fond" data-fermer></div><form class="mp-pop__carte mp-plus">
      <div class="mp-pop__tete"><b>${esc(titre)}</b><button type="button" class="mp-pop__x" data-fermer aria-label="Fermer">✕</button></div>
      <div class="mp-plus__gens">${gens.filter((g) => g.id !== moi).map((g) => `<label class="mp-plus__g"><input type="checkbox" value="${esc(g.id)}" checked>${avatar(g.id, g.nom, 'mp-av')}<span>${esc(g.nom)}</span><small></small></label>`).join('')}</div>
      <textarea rows="4" maxlength="4000" placeholder="Ton message…" aria-label="Ton message"></textarea>
      <p class="cs-sourd mp-plus__note">Chacun le reçoit en privé et te répond à toi seul.</p>
      <p class="cm-composer__erreur" hidden></p>
      <button type="submit" class="cs-btn-g"></button></form>`;
    racine.appendChild(pop);
    const f = pop.querySelector('form'); const zone = f.querySelector('textarea'); const err = f.querySelector('.cm-composer__erreur'); const envoyer = f.querySelector('[type=submit]');
    let enCours = false;
    const choisis = () => [...f.querySelectorAll('.mp-plus__g input:checked:not(:disabled)')];
    const maj = () => { const n = choisis().length; envoyer.disabled = enCours || !n || !zone.value.trim(); envoyer.textContent = enCours ? 'Envoi…' : n > 1 ? `Envoyer aux ${n} membres` : 'Envoyer'; };
    const touche = (e) => { if (e.key === 'Escape') fermer(); };
    const fermer = () => { if (enCours) return; document.removeEventListener('keydown', touche); pop.remove(); };
    document.addEventListener('keydown', touche);
    pop.querySelectorAll('[data-fermer]').forEach((b) => b.addEventListener('click', fermer));
    f.addEventListener('input', maj); f.addEventListener('change', maj); maj();
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const contenu = zone.value.trim(); const cases = choisis();
      if (enCours || !contenu || !cases.length) return;
      enCours = true; err.hidden = true; maj(); let rates = 0;
      for (const c of cases) {
        const etat = c.closest('label').querySelector('small'); let ok = false;
        try {
          const { data: conv, error } = await sb().rpc('communaute_mp_ouvrir', { autre: c.value });
          if (!error && conv) { const { error: e2 } = await sb().from('communaute_mp').insert({ conversation_id: conv, contenu }); ok = !e2; }
        } catch (x) { ok = false; }
        // Une personne servie n est plus cochable : un second essai ne lui envoie pas le message deux fois.
        if (ok) { c.disabled = true; etat.textContent = 'Envoyé'; } else { rates++; etat.textContent = 'Non envoyé'; }
      }
      enCours = false;
      if (rates) { err.textContent = rates > 1 ? `${rates} messages ne sont pas partis. Réessaie, les autres ne le recevront pas en double.` : 'Un message n’est pas parti. Réessaie, les autres ne le recevront pas en double.'; err.hidden = false; maj(); return; }
      f.innerHTML = `<div class="mp-pop__tete"><b>Message envoyé</b><button type="button" class="mp-pop__x" aria-label="Fermer">✕</button></div><p class="cs-sourd mp-plus__note">Les réponses arrivent dans tes messages privés.</p><button type="button" class="cs-btn-g">Voir mes messages</button>`;
      f.querySelector('.mp-pop__x').addEventListener('click', fermer);
      f.querySelector('.cs-btn-g').addEventListener('click', () => { fermer(); if (voirMessages) voirMessages(); });
    });
    if (!(window.matchMedia && window.matchMedia('(max-width: 1023.98px)').matches)) zone.focus();
  }

  window.CommunauteMP = { rendre, compter, ecrireAPlusieurs };
})();
