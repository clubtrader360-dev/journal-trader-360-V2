/* LES NOTIFICATIONS ET LES MENTIONS (lot 4, réunion du 02/12/2026).
 *
 * Les notifications sont créées EN BASE, par le déclencheur communaute_notifier, à chaque message
 * écrit dans l'application (jamais pour l'import Discord) :
 *   - « @Prénom » ou « @Prénom N. » : la personne citée ;
 *   - « @trader360 » (ou « @tous ») écrit par un coach : tout le monde, sauf qui a coupé ce salon ;
 *   - une réponse : l'auteur du message d'origine ;
 *   - une nouvelle publication : ceux qui ont choisi « Toutes les publications » pour ce salon.
 * Un membre ne reçoit jamais de notification d'un salon qu'il ne peut pas lire.
 *
 * Ici : la cloche du menu du haut (pastille, panneau, « tout marquer comme lu »), le temps réel,
 * et la suggestion de noms quand on tape « @ » dans un message.
 * Inspirations : la boîte de réception de Linear (une liste courte, lue au clic) et l'autocomplétion
 * des mentions de Slack (liste sous le curseur, flèches + Entrée, Échap pour fermer).
 */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sb = () => window.supabaseClient || null;
  const N = { moi: null, coach: false, liste: [], ouvert: false, canal: null, annuaire: null, pret: false };
  const LIBELLE = { mention: 't’a mentionné', tous: 'a écrit à toute la communauté', reponse: 'a répondu à ton message', salon: 'a publié', niveau: 'a débloqué ton nouveau niveau', annonce: 'a une annonce pour toi' };
  const SANS_SALON = ['niveau', 'annonce']; // pas de salon derrière (28/12)

  const quand = (iso) => {
    const d = new Date(iso); const s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return 'à l’instant'; if (s < 3600) return `il y a ${Math.floor(s / 60)} min`; if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  };

  /* ── La cloche ── */
  function majPastille() {
    const n = N.liste.filter((x) => !x.lu).length;
    document.querySelectorAll('[data-notif-nb]').forEach((b) => { b.textContent = n > 99 ? '99+' : String(n); b.hidden = !n; });
    // 08/12 : la cloche compte aussi dans le chiffre de l icône de l appli (écran d accueil du téléphone).
    try { if (window.T360Appli && window.T360Appli.badgeIcone) window.T360Appli.badgeIcone('cloche', n); } catch (x) { /* rien */ }
    document.querySelectorAll('[data-notif-ouvrir]').forEach((b) => b.setAttribute('aria-label', n ? `Notifications : ${n} non lue${n > 1 ? 's' : ''}` : 'Notifications'));
    // 21/12 02h30 (Manu) : dans l appli, une seule cloche, celle du bas. Elle affiche aussi ces notifications.
    try { window.dispatchEvent(new CustomEvent('t360-cloche', { detail: n })); } catch (x) { /* rien */ }
  }
  async function charger() {
    const { data } = await sb().from('communaute_notifications').select('id, message_id, salon_id, type, auteur_nom, extrait, lu, created_at')
      .eq('user_id', N.moi).order('created_at', { ascending: false }).limit(40);
    N.liste = data || [];
    majPastille();
    if (N.ouvert) dessiner();
  }
  function panneau() {
    let el = document.getElementById('t360Cloche');
    if (el) return el;
    el = document.createElement('div'); el.id = 't360Cloche'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Notifications');
    document.body.appendChild(el);
    el.addEventListener('click', clicPanneau);
    return el;
  }
  function nomSalon(id) {
    const b = document.querySelector(`#communauteApp [data-cm-salon="${CSS.escape(id)}"] .cm-salon__nom`);
    return b ? b.textContent : id;
  }
  function dessiner() {
    const el = panneau();
    const nonLues = N.liste.filter((x) => !x.lu).length;
    el.innerHTML = `<div class="nt-voile" data-notif-fermer></div><div class="nt-carte">
      <div class="nt-tete"><b>Notifications</b><span>${nonLues ? '<button type="button" data-notif-tout-lu>Tout marquer comme lu</button>' : ''}<button type="button" class="nt-fermer" data-notif-fermer aria-label="Fermer">×</button></span></div>
      <div class="nt-liste">${N.liste.length ? N.liste.map((x) => `<button type="button" class="nt-item ${x.lu ? '' : 'est-nouveau'}" data-notif="${esc(x.id)}">
        <span class="nt-ic" aria-hidden="true">${x.type === 'mention' ? '@' : x.type === 'tous' ? '📣' : x.type === 'reponse' ? '↩' : SANS_SALON.includes(x.type) ? '★' : '#'}</span>
        <span class="nt-txt"><span><b>${esc(x.auteur_nom)}</b> ${LIBELLE[x.type] || ''}${SANS_SALON.includes(x.type) ? '' : ` <span class="nt-salon">dans ${esc(nomSalon(x.salon_id))}</span>`}</span>
          ${x.extrait ? `<small>${esc(x.extrait)}</small>` : ''}<em>${esc(quand(x.created_at))}</em></span></button>`).join('')
        : '<p class="nt-vide">Rien de nouveau. Quand quelqu’un te mentionne avec « @ » ou répond à ton message, ça arrive ici.</p>'}</div>
      <p class="nt-pied">Réglage par salon : la cloche 🔔 en haut de chaque salon.</p></div>`;
  }
  // 14/12 13h34 (Manu) : ouvrir la cloche vaut « vu » : la pastille disparaît sans rien cocher. Les nouvelles
  // gardent leur surlignage le temps de cette ouverture (on dessine AVANT de marquer, sans redessiner).
  async function ouvrir() {
    N.ouvert = true; panneau().hidden = false; dessiner(); document.querySelectorAll('[data-notif-ouvrir]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
    const ids = N.liste.filter((x) => !x.lu).map((x) => x.id);
    if (!ids.length) return;
    N.liste.forEach((x) => { if (ids.includes(x.id)) x.lu = true; });
    majPastille();
    const { error } = await sb().from('communaute_notifications').update({ lu: true }).in('id', ids);
    if (error) console.warn('[NOTIFS] marquer vu à l ouverture :', error.message);
  }
  function fermer() { N.ouvert = false; const el = document.getElementById('t360Cloche'); if (el) el.hidden = true; document.querySelectorAll('[data-notif-ouvrir]').forEach((b) => b.setAttribute('aria-expanded', 'false')); }
  async function marquer(ids) {
    if (!ids.length) return;
    N.liste.forEach((x) => { if (ids.includes(x.id)) x.lu = true; });
    majPastille(); if (N.ouvert) dessiner();
    await sb().from('communaute_notifications').update({ lu: true }).in('id', ids);
  }
  // Pour l onglet Notifications de l appli : la liste, « vu » à l ouverture, et l ouverture d une ligne.
  function pourAppli() {
    return N.liste.map((x) => ({ id: x.id, titre: `${x.auteur_nom || ''} ${LIBELLE[x.type] || ''}`.trim(), texte: (SANS_SALON.includes(x.type) ? '' : `Dans ${nomSalon(x.salon_id)}`) + (x.extrait ? (SANS_SALON.includes(x.type) ? '' : ' · ') + x.extrait : ''), ts: new Date(x.created_at).getTime(), lu: !!x.lu }));
  }
  async function toutVu() { return marquer(N.liste.filter((x) => !x.lu).map((x) => x.id)); }
  async function ouvrirUne(id) {
    const x = N.liste.find((y) => y.id === id); if (!x) return;
    marquer([x.id]);
    if (x.type === 'niveau') { try { if (window.Acces && window.Acces.vouloir) window.Acces.vouloir('formation'); } catch (y) { /* rien */ } window.location.reload(); return; }
    const C = window.Communaute; if (!C) return;
    if (x.type === 'annonce') { if (window.T360Appli && document.documentElement.classList.contains('t360-appli')) window.T360Appli.aller('accueil'); else await C.ouvrir('accueil'); return; }
    await C.ouvrir(x.salon_id); await C.aller(x.salon_id, x.message_id);
  }
  async function clicPanneau(e) {
    if (e.target.closest('[data-notif-fermer]')) return fermer();
    if (e.target.closest('[data-notif-tout-lu]')) return marquer(N.liste.filter((x) => !x.lu).map((x) => x.id));
    const b = e.target.closest('[data-notif]'); if (!b) return;
    const x = N.liste.find((y) => y.id === b.dataset.notif); if (!x) return;
    fermer(); marquer([x.id]);
    // 18/12 (Manu) : un déblocage de niveau mène à la Formation. On recharge pour relire le niveau
    // posé par le coach (acces_membre.niveau n est lu qu au chargement) : les modules s ouvrent.
    if (x.type === 'niveau') {
      try { if (window.Acces && window.Acces.vouloir) window.Acces.vouloir('formation'); } catch (y) { /* rien */ }
      window.location.reload(); return;
    }
    const C = window.Communaute; if (!C) return;
    if (x.type === 'annonce') { await C.ouvrir('accueil'); return; }
    await C.ouvrir(x.salon_id);
    await C.aller(x.salon_id, x.message_id);
  }

  /* ── Le temps réel : une nouvelle notification arrive sans recharger ── */
  function ecouter() {
    if (N.canal || !sb()) return;
    N.canal = sb().channel('notifs-' + N.moi)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'communaute_notifications', filter: `user_id=eq.${N.moi}` }, (p) => {
        if (p.new && !N.liste.some((x) => x.id === p.new.id)) { N.liste = N.liste.filter((x) => !p.new.message_id || x.message_id !== p.new.message_id); N.liste.unshift(p.new); majPastille(); if (N.ouvert) dessiner(); }
      }).subscribe();
  }

  async function demarrer(moi, coach) {
    // 15/12 18h23 (Manu) : icône à 2, rien dans l'appli. La barre du haut se redessine sans repasser ici
    // utilement : sa cloche renaissait « 0 cachée » alors que 2 messages attendaient. Déjà démarré = on
    // recopie le compte connu sur les cloches qui viennent d'apparaître.
    if (N.pret && N.moi === moi) { majPastille(); return; }
    N.moi = moi; N.coach = !!coach; N.pret = true;
    try { await charger(); ecouter(); } catch (e) { console.warn('[NOTIFS]', e && e.message); }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-notif-ouvrir]'); if (!b) return;
    e.preventDefault(); if (N.ouvert) fermer(); else ouvrir();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && N.ouvert) fermer(); });

  /* ── « @ » dans un message : les noms qui correspondent ── */
  // 22/12 (Manu) : aussi dans le champ « Modifier », pour citer après coup.
  const SAISIES = 'textarea[data-cm-saisie], textarea[data-cs-question], textarea[data-cm-edition]';
  const M = { champ: null, debut: 0, choix: [], i: 0, el: null };
  async function annuaire() {
    if (N.annuaire) return N.annuaire;
    const { data, error } = await sb().rpc('communaute_annuaire');
    N.annuaire = error ? [] : (data || []).filter((x) => x.id !== N.moi);
    return N.annuaire;
  }
  const sansAccent = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function boite() {
    if (M.el) return M.el;
    M.el = document.createElement('div'); M.el.className = 'nt-mentions'; M.el.hidden = true; M.el.setAttribute('role', 'listbox');
    document.body.appendChild(M.el);
    M.el.addEventListener('mousedown', (e) => { const o = e.target.closest('[data-mention]'); if (o) { e.preventDefault(); inserer(+o.dataset.mention); } });
    return M.el;
  }
  function fermerMentions() { if (M.el) M.el.hidden = true; M.choix = []; }
  async function surSaisie(champ) {
    const av = champ.value.slice(0, champ.selectionStart);
    const m = av.match(/(^|\s)@([A-Za-zÀ-ÖØ-öø-ÿ'-]{0,30})$/);
    if (!m) return fermerMentions();
    const q = sansAccent(m[2]);
    const liste = await annuaire();
    const choix = liste.filter((x) => sansAccent(x.nom).startsWith(q) || sansAccent(x.prenom).startsWith(q)).slice(0, 7).map((x) => ({ texte: x.nom, detail: x.coach ? 'Coach' : '' }));
    if (N.coach && 'trader360'.startsWith(q)) choix.unshift({ texte: 'trader360', detail: 'Toute la communauté' });
    if (!choix.length) return fermerMentions();
    M.champ = champ; M.debut = av.length - m[2].length - 1; M.choix = choix; M.i = 0;
    const r = champ.getBoundingClientRect(); const b = boite();
    b.innerHTML = choix.map((c, i) => `<button type="button" role="option" data-mention="${i}" class="${i === 0 ? 'est-actif' : ''}" aria-selected="${i === 0}"><b>@${esc(c.texte)}</b>${c.detail ? `<small>${esc(c.detail)}</small>` : ''}</button>`).join('');
    b.hidden = false;
    // 16/12 (Nadir) : sur téléphone, la liste partait tout en haut, hors de vue. Le clavier ouvert
    // réduit la partie visible de l écran : on place la liste juste AU-DESSUS du champ, mesurée dans
    // cette partie visible (visualViewport), et en dessous s il n y a pas la place.
    const vv = window.visualViewport; const haut = vv ? vv.offsetTop : 0; const largeur = vv ? vv.width : window.innerWidth;
    const l = Math.min(320, Math.max(220, r.width), largeur - 16);
    b.style.width = l + 'px';
    b.style.left = Math.max(8, Math.min(largeur - l - 8, r.left)) + 'px';
    b.style.bottom = 'auto';
    const h = b.offsetHeight;
    let top = r.top - h - 6;
    if (top < haut + 8) top = r.bottom + 6;
    b.style.top = top + 'px';
  }
  function inserer(i) {
    const c = M.choix[i]; const ch = M.champ; if (!c || !ch) return;
    const fin = ch.selectionStart;
    const texte = '@' + c.texte + ' ';
    ch.value = ch.value.slice(0, M.debut) + texte + ch.value.slice(fin);
    const pos = M.debut + texte.length; ch.setSelectionRange(pos, pos); ch.focus();
    ch.dispatchEvent(new Event('input', { bubbles: true }));
    fermerMentions();
  }
  document.addEventListener('input', (e) => { if (e.target.matches && e.target.matches(SAISIES)) surSaisie(e.target).catch(() => fermerMentions()); }, true);
  document.addEventListener('keydown', (e) => {
    if (!M.choix.length || !M.el || M.el.hidden || e.target !== M.champ) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); M.i = (M.i + (e.key === 'ArrowDown' ? 1 : -1) + M.choix.length) % M.choix.length;
      M.el.querySelectorAll('[data-mention]').forEach((b, k) => { b.classList.toggle('est-actif', k === M.i); b.setAttribute('aria-selected', String(k === M.i)); });
    } else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); inserer(M.i); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fermerMentions(); }
  }, true);
  document.addEventListener('focusout', (e) => { if (e.target === M.champ) setTimeout(fermerMentions, 150); });

  window.T360Notifs = { demarrer, charger, ouvrir, fermer, maj: majPastille, pourAppli, toutVu, ouvrirUne, nonLues: () => N.liste.filter((x) => !x.lu).length };
})();
