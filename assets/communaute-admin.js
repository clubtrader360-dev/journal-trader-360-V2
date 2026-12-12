/* L'ADMINISTRATION DE LA COMMUNAUTÉ (lot 4, 02-03/12/2026).
 *
 * Réservée aux administrateurs (table communaute_admins, fonction est_admin_communaute()).
 * La sécurité est dans la base : toutes les écritures passent par des fonctions qui refusent
 * quiconque n'est pas administrateur. Cet écran n'est qu'une façon commode de s'en servir.
 *
 * Le modèle, celui de Discord (demande de Nadir, 03/12) :
 *   - les droits se donnent à des RÔLES : « voir » et « publier » ;
 *   - on les règle sur une CATÉGORIE, et chaque salon « synchronisé » en hérite ;
 *     un salon désynchronisé a ses propres droits ;
 *   - « Trader 360 » = tous les membres accompagnés, sauf ceux qui ont « Nouveau » ;
 *   - « Nouveau » est posé à l'arrivée d'un membre et retiré dès qu'il publie sa présentation ;
 *   - les coachs voient et publient partout ; on peut toujours répondre là où l'on peut lire.
 *
 * Deux onglets :
 *   🗂️ Salons : glisser pour ranger, renommer, droits par catégorie ou par salon, masquer.
 *                Rien n'est enregistré avant « Enregistrer ».
 *   🏷️ Rôles  : la liste des rôles à gauche ; à droite, le rôle choisi : Affichage, Autorisations,
 *                Membres (ajouter, retirer). Chaque action s'enregistre aussitôt.
 *
 * Inspirations : les réglages de serveur de Discord (Rôles : liste à gauche, onglets Affichage /
 * Autorisations / Gérer les membres ; Salons : « Synchronisé avec la catégorie ») et la barre
 * d'enregistrement de Linear, qui n'apparaît qu'en cas de changement.
 */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = {
    ctx: null, centre: null, message: '', onglet: 'salons', glisse: null,
    origine: [], groupesOrigine: [], groupes: [],
    roles: [], admins: [], annuaire: [],
    role: 'trader360', sousOnglet: 'membres', ajout: false, cherche: '', choisis: new Set(),
  };
  const copie = (x) => JSON.parse(JSON.stringify(x));
  const SYSTEME = { trader360: 'Tous les membres accompagnés, sauf ceux qui ont le rôle Nouveau. Il se donne tout seul.', nouveau: 'Posé à l’arrivée d’un membre, retiré automatiquement dès qu’il publie sa présentation.' };

  /* ── Chargement ── */
  async function rendre(centre, ctx) {
    A.centre = centre; A.ctx = ctx;
    centre.innerHTML = '<p class="cm-attente">Chargement de l’administration…</p>';
    const sb = ctx.sb();
    const [s, g, r, ann] = await Promise.all([sb.rpc('communaute_admin_salons'), sb.rpc('communaute_admin_groupes'), sb.rpc('communaute_admin_roles'), sb.rpc('communaute_annuaire')]);
    const err = s.error || g.error || r.error;
    if (err) { centre.innerHTML = `<p class="cm-vide">L’administration n’a pas pu être chargée : ${esc(err.message)}</p>`; return; }
    A.origine = copie(s.data || []); A.groupesOrigine = copie(g.data || []);
    A.roles = (r.data && r.data.roles) || []; A.admins = (r.data && r.data.admins) || []; A.annuaire = ann.data || [];
    reconstruire(); A.message = ''; A.onglet = ctx.cible ? 'salons' : A.onglet;
    // 12/12 (Manu) : arrivée depuis le menu d un salon (clic droit / appui long). On montre ce salon ;
    // « masquer » le décoche tout de suite, mais rien n est enregistré avant « Enregistrer ».
    const cible = ctx.cible && trouver(ctx.cible.salon) ? ctx.cible : null;
    if (cible && cible.action === 'masquer') { const p = trouver(cible.salon); A.groupes[p.gi].salons[p.si].actif = false; }
    dessiner();
    if (cible && cible.action !== 'ouvrir') {
      const li = centre.querySelector(`[data-ad-salon="${CSS.escape(cible.salon)}"]`);
      if (li) {
        li.classList.add('est-cible'); li.scrollIntoView({ block: 'center', behavior: 'smooth' });
        const champ = cible.action === 'modifier' ? li.querySelector('.ad-nom') : cible.action === 'droits' ? (li.querySelector('.ad-salon__droits input') || li.querySelector('[data-ad-champ="herite"]')) : null;
        if (champ) setTimeout(() => champ.focus({ preventScroll: true }), 350);
        setTimeout(() => li.classList.remove('est-cible'), 2600);
      }
    }
  }
  function reconstruire() {
    const perms = new Map(A.groupesOrigine.map((g) => [g.nom, g]));
    A.groupes = [];
    copie(A.origine).forEach((s) => {
      let x = A.groupes.find((y) => y.ancien === s.groupe);
      if (!x) { const p = perms.get(s.groupe) || { lecture_roles: ['trader360'], ecriture_roles: ['trader360'] }; A.groupes.push(x = { nom: s.groupe, ancien: s.groupe, lecture_roles: [...p.lecture_roles], ecriture_roles: [...p.ecriture_roles], salons: [] }); }
      x.salons.push(s);
    });
  }
  async function recharger() {
    const r = await A.ctx.sb().rpc('communaute_admin_roles');
    if (!r.error) { A.roles = r.data.roles || []; A.admins = r.data.admins || []; }
  }

  /* ── Les changements des salons (enregistrés d'un bloc) ── */
  const memes = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());
  function aplatir() {
    const out = [];
    A.groupes.forEach((g, gi) => g.salons.forEach((s, si) => out.push({ ...s, groupe: g.nom, ordre: (gi + 1) * 100 + si })));
    return out;
  }
  function changements() {
    const avant = new Map(A.origine.map((s) => [s.id, s]));
    const salons = aplatir().filter((s) => {
      const a = avant.get(s.id);
      return !a || ['groupe', 'nom', 'icone', 'description', 'ordre', 'actif', 'herite'].some((k) => String(a[k] == null ? '' : a[k]) !== String(s[k] == null ? '' : s[k]))
        || !memes(a.lecture_roles, s.lecture_roles) || !memes(a.ecriture_roles, s.ecriture_roles);
    });
    const gAvant = new Map(A.groupesOrigine.map((g) => [g.nom, g]));
    const groupes = A.groupes.filter((g) => { const a = gAvant.get(g.ancien); return !a || g.nom !== g.ancien || !memes(a.lecture_roles, g.lecture_roles) || !memes(a.ecriture_roles, g.ecriture_roles); });
    return { salons, groupes, n: salons.length + groupes.length };
  }

  /* ── Les droits d'une cible (catégorie ou salon) : une pastille par rôle, Voir et Publier ── */
  function htmlDroits(cible, attr) {
    return `<div class="ad-droits">${A.roles.map((r) => {
      const voit = (cible.lecture_roles || []).includes(r.id); const publie = (cible.ecriture_roles || []).includes(r.id);
      return `<span class="ad-perm ${voit ? 'est-actif' : ''}" style="--role:${esc(r.couleur)}"><i></i><b>${esc(r.nom)}</b>
        <label title="Voir le salon"><input type="checkbox" ${attr} data-perm="lecture_roles" value="${esc(r.id)}" ${voit ? 'checked' : ''}>Voir</label>
        <label title="Publier (on peut toujours répondre là où l’on voit)"><input type="checkbox" ${attr} data-perm="ecriture_roles" value="${esc(r.id)}" ${publie ? 'checked' : ''}>Publier</label></span>`;
    }).join('')}<span class="ad-perm ad-perm--coach"><b>Coachs</b><small>voient et publient partout</small></span></div>`;
  }

  function ligne(s, gi, si) {
    return `<li class="ad-salon ${s.actif ? '' : 'est-masque'}" data-ad-salon="${esc(s.id)}" data-g="${gi}" data-i="${si}">
      <span class="ad-poignee" aria-hidden="true" title="Glisser pour déplacer">⠿</span>
      <input class="ad-icone" data-ad-champ="icone" value="${esc(s.icone || '')}" maxlength="8" aria-label="Icône du salon ${esc(s.nom)}">
      <div class="ad-textes">
        <input class="ad-nom" data-ad-champ="nom" value="${esc(s.nom)}" maxlength="60" aria-label="Nom du salon">
        <input class="ad-desc" data-ad-champ="description" value="${esc(s.description || '')}" maxlength="200" placeholder="Description (facultative)" aria-label="Description du salon ${esc(s.nom)}">
      </div>
      <label class="ad-actif" title="Ses droits suivent ceux de la catégorie"><input type="checkbox" data-ad-champ="herite" ${s.herite ? 'checked' : ''}><span>${s.herite ? '🔗 Synchronisé' : 'Droits propres'}</span></label>
      <label class="ad-actif" title="${s.actif ? 'Visible dans la communauté' : 'Masqué : rien n’est supprimé'}"><input type="checkbox" data-ad-champ="actif" ${s.actif ? 'checked' : ''}><span>${s.actif ? 'Visible' : 'Masqué'}</span></label>
      <span class="ad-fleches"><button type="button" data-ad-monter aria-label="Monter ${esc(s.nom)}">↑</button><button type="button" data-ad-descendre aria-label="Descendre ${esc(s.nom)}">↓</button></span>
      ${s.herite ? '' : `<div class="ad-salon__droits">${htmlDroits(s, 'data-ad-perm-salon')}</div>`}
    </li>`;
  }

  const ongletsHtml = () => `<nav class="cm-onglets" role="tablist">${[['salons', '🗂️ Salons et catégories'], ['roles', '🏷️ Rôles']].map(([k, l]) => `<button type="button" role="tab" class="cm-onglet ${A.onglet === k ? 'est-actif' : ''}" aria-selected="${A.onglet === k}" data-ad-onglet="${k}">${l}</button>`).join('')}</nav>`;
  const tete = (texte, actions) => `<div class="cm-entete"><header class="cm-salon-tete"><div><h1>⚙️ Administration de la communauté</h1><p>${texte}</p></div>${actions ? `<div class="cm-salon-tete__actions">${actions}</div>` : ''}</header>${ongletsHtml()}</div>`;

  function dessiner() {
    if (A.onglet === 'roles') return dessinerRoles();
    const { n } = changements();
    A.centre.innerHTML = `<div class="cm-salon-vue ad-vue"><div class="cm-salon-principal">
      ${tete('Les droits se règlent sur la catégorie : ses salons « synchronisés » suivent. Décoche « Synchronisé » pour donner des droits propres à un salon. Glisse un salon pour le déplacer. Rien n’est enregistré avant « Enregistrer ».', '<button type="button" class="cs-btn-l" data-ad-categorie>＋ Nouvelle catégorie</button>')}
      ${A.message ? `<p class="ad-message">${esc(A.message)}</p>` : ''}
      <div class="ad-groupes">${A.groupes.map((g, gi) => `<section class="ad-groupe" data-ad-groupe="${gi}">
        <div class="ad-groupe__t"><input data-ad-groupe-nom="${gi}" value="${esc(g.nom)}" maxlength="40" aria-label="Nom de la catégorie"><small>${g.salons.length} salon${g.salons.length > 1 ? 's' : ''}</small>
          <span class="ad-fleches"><button type="button" data-ad-gmonter="${gi}" aria-label="Monter la catégorie">↑</button><button type="button" data-ad-gdescendre="${gi}" aria-label="Descendre la catégorie">↓</button></span></div>
        <div class="ad-groupe__droits"><small>Accès à la catégorie</small>${htmlDroits(g, `data-ad-perm-groupe="${gi}"`)}</div>
        <ul class="ad-liste" data-ad-depot="${gi}">${g.salons.map((s, si) => ligne(s, gi, si)).join('') || '<li class="ad-vide">Glisse un salon ici. Une catégorie vide disparaît à l’enregistrement.</li>'}</ul>
      </section>`).join('')}</div>
      <p class="cs-sourd ad-pied">Les membres sans accompagnement ne voient jamais la communauté, quels que soient ces réglages. L’accès des membres se règle dans <a href="/back-office.html#/academie/membres" target="_blank" rel="noopener">la gestion des membres ↗</a>.</p>
      <div class="ad-barre ${n ? 'est-visible' : ''}" role="region" aria-live="polite">
        <span>${n} modification${n > 1 ? 's' : ''} non enregistrée${n > 1 ? 's' : ''}</span>
        <button type="button" class="cm-lien-sourd" data-ad-annuler>Annuler</button>
        <button type="button" class="cs-btn-g" data-ad-enregistrer>Enregistrer</button>
      </div>
    </div></div>`;
    brancherSalons();
  }

  function trouver(id) {
    for (let gi = 0; gi < A.groupes.length; gi++) { const si = A.groupes[gi].salons.findIndex((s) => s.id === id); if (si >= 0) return { gi, si }; }
    return null;
  }
  function deplacer(id, gi, si) {
    const p = trouver(id); if (!p) return;
    const [s] = A.groupes[p.gi].salons.splice(p.si, 1);
    if (p.gi === gi && p.si < si) si--;
    A.groupes[gi].salons.splice(Math.max(0, Math.min(si, A.groupes[gi].salons.length)), 0, s);
    dessiner();
    const el = A.centre.querySelector(`[data-ad-salon="${CSS.escape(id)}"]`); if (el) el.classList.add('vient-de-bouger');
  }
  // « Publier » suppose « Voir » ; retirer « Voir » retire « Publier »
  function basculerDroit(cible, champ, role, actif) {
    const set = (k, on) => { const v = new Set(cible[k] || []); if (on) v.add(role); else v.delete(role); cible[k] = [...v]; };
    set(champ, actif);
    if (champ === 'ecriture_roles' && actif) set('lecture_roles', true);
    if (champ === 'lecture_roles' && !actif) set('ecriture_roles', false);
  }
  function majBarre() {
    const { n } = changements(); const b = A.centre.querySelector('.ad-barre'); if (!b) return;
    b.classList.toggle('est-visible', n > 0); b.querySelector('span').textContent = `${n} modification${n > 1 ? 's' : ''} non enregistrée${n > 1 ? 's' : ''}`;
  }

  function brancherCommun() {
    A.centre.querySelectorAll('[data-ad-onglet]').forEach((b) => b.addEventListener('click', () => { A.onglet = b.dataset.adOnglet; A.message = ''; dessiner(); }));
  }
  function brancherSalons() {
    const c = A.centre; brancherCommun();
    c.querySelectorAll('[data-ad-salon] [data-ad-champ]').forEach((ch) => ch.addEventListener(ch.type === 'checkbox' ? 'change' : 'input', () => {
      const p = trouver(ch.closest('[data-ad-salon]').dataset.adSalon); if (!p) return;
      const s = A.groupes[p.gi].salons[p.si];
      if (ch.type === 'checkbox') {
        s[ch.dataset.adChamp] = ch.checked;
        // Désynchroniser part des droits de la catégorie : rien ne change tant qu'on n'y touche pas
        if (ch.dataset.adChamp === 'herite' && !ch.checked) { s.lecture_roles = [...A.groupes[p.gi].lecture_roles]; s.ecriture_roles = [...A.groupes[p.gi].ecriture_roles]; }
        dessiner();
      } else { s[ch.dataset.adChamp] = ch.value; majBarre(); }
    }));
    c.querySelectorAll('[data-ad-perm-salon]').forEach((ch) => ch.addEventListener('change', () => {
      const p = trouver(ch.closest('[data-ad-salon]').dataset.adSalon); if (!p) return;
      basculerDroit(A.groupes[p.gi].salons[p.si], ch.dataset.perm, ch.value, ch.checked); dessiner();
    }));
    c.querySelectorAll('[data-ad-perm-groupe]').forEach((ch) => ch.addEventListener('change', () => {
      basculerDroit(A.groupes[+ch.dataset.adPermGroupe], ch.dataset.perm, ch.value, ch.checked); dessiner();
    }));
    c.querySelectorAll('[data-ad-groupe-nom]').forEach((ch) => ch.addEventListener('input', () => { A.groupes[+ch.dataset.adGroupeNom].nom = ch.value; majBarre(); }));
    c.querySelectorAll('[data-ad-monter],[data-ad-descendre]').forEach((b) => b.addEventListener('click', () => {
      const id = b.closest('[data-ad-salon]').dataset.adSalon; const p = trouver(id);
      if (b.hasAttribute('data-ad-monter')) { if (p.si > 0) deplacer(id, p.gi, p.si - 1); else if (p.gi > 0) deplacer(id, p.gi - 1, A.groupes[p.gi - 1].salons.length); }
      else if (p.si < A.groupes[p.gi].salons.length - 1) deplacer(id, p.gi, p.si + 2); else if (p.gi < A.groupes.length - 1) deplacer(id, p.gi + 1, 0);
    }));
    c.querySelectorAll('[data-ad-gmonter],[data-ad-gdescendre]').forEach((b) => b.addEventListener('click', () => {
      const gi = +(b.dataset.adGmonter ?? b.dataset.adGdescendre); const vers = b.hasAttribute('data-ad-gmonter') ? gi - 1 : gi + 1;
      if (vers < 0 || vers >= A.groupes.length) return;
      const [g] = A.groupes.splice(gi, 1); A.groupes.splice(vers, 0, g); dessiner();
    }));
    c.querySelectorAll('[data-ad-salon]').forEach((li) => {
      li.querySelector('.ad-poignee').addEventListener('pointerdown', () => li.setAttribute('draggable', 'true'));
      li.addEventListener('dragstart', (e) => { A.glisse = li.dataset.adSalon; li.classList.add('est-glisse'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', A.glisse); } catch (x) { /* rien */ } });
      li.addEventListener('dragend', () => { li.removeAttribute('draggable'); li.classList.remove('est-glisse'); c.querySelectorAll('.est-survol').forEach((x) => x.classList.remove('est-survol')); });
    });
    c.querySelectorAll('[data-ad-depot]').forEach((ul) => {
      ul.addEventListener('dragover', (e) => { if (!A.glisse) return; e.preventDefault(); c.querySelectorAll('.est-survol').forEach((x) => x.classList.remove('est-survol')); (e.target.closest('[data-ad-salon]') || ul).classList.add('est-survol'); });
      ul.addEventListener('drop', (e) => {
        e.preventDefault(); if (!A.glisse) return;
        const gi = +ul.dataset.adDepot; const cible = e.target.closest('[data-ad-salon]');
        let si = A.groupes[gi].salons.length;
        if (cible) { const r = cible.getBoundingClientRect(); si = +cible.dataset.i + (e.clientY > r.top + r.height / 2 ? 1 : 0); }
        const id = A.glisse; A.glisse = null; deplacer(id, gi, si);
      });
    });
    c.querySelector('[data-ad-categorie]').addEventListener('click', () => {
      A.groupes.push({ nom: 'Nouvelle catégorie', ancien: '', lecture_roles: ['trader360'], ecriture_roles: ['trader360'], salons: [] }); dessiner();
      const ch = c.querySelector(`[data-ad-groupe-nom="${A.groupes.length - 1}"]`); if (ch) { ch.focus(); ch.select(); ch.scrollIntoView({ block: 'center' }); }
    });
    c.querySelector('[data-ad-annuler]').addEventListener('click', () => { reconstruire(); A.message = ''; dessiner(); });
    c.querySelector('[data-ad-enregistrer]').addEventListener('click', enregistrer);
  }

  async function enregistrer() {
    const { salons, n } = changements();
    if (!n) return;
    if (A.groupes.some((g) => !String(g.nom).trim()) || salons.some((s) => !String(s.nom || '').trim())) { A.message = 'Chaque salon et chaque catégorie doivent avoir un nom.'; dessiner(); return; }
    const b = A.centre.querySelector('[data-ad-enregistrer]'); b.disabled = true; b.textContent = 'Enregistrement…';
    // Toutes les catégories partent (renommage + droits) ; seuls les salons modifiés partent
    const groupes = A.groupes.filter((g) => g.salons.length).map((g) => ({ nom: g.nom.trim(), ancien: g.ancien, lecture_roles: g.lecture_roles, ecriture_roles: g.ecriture_roles }));
    const { data, error } = await A.ctx.sb().rpc('communaute_admin_enregistrer', {
      salons: salons.map((s) => ({ id: s.id, groupe: s.groupe.trim(), nom: s.nom.trim(), icone: s.icone, description: s.description || '', ordre: s.ordre, actif: !!s.actif, herite: !!s.herite, lecture_roles: s.lecture_roles || [], ecriture_roles: s.ecriture_roles || [] })),
      groupes,
    });
    if (error) { A.message = 'Rien n’a été enregistré : ' + error.message; dessiner(); return; }
    A.message = `Enregistré (${data} salon${data > 1 ? 's' : ''} touché${data > 1 ? 's' : ''}). Le menu de gauche est à jour pour tout le monde.`;
    await A.ctx.apresEnregistrement();
    const [s, g] = await Promise.all([A.ctx.sb().rpc('communaute_admin_salons'), A.ctx.sb().rpc('communaute_admin_groupes')]);
    if (!s.error && !g.error) { A.origine = copie(s.data || []); A.groupesOrigine = copie(g.data || []); reconstruire(); }
    dessiner();
  }

  /* ══ Les rôles, à la façon de Discord ══ */
  const nomDe = (id) => { const x = A.annuaire.find((y) => y.id === id); return x ? x.nom : 'Membre'; };
  function membresDe(r) {
    if (r.id === 'trader360') { const nouveaux = new Set((A.roles.find((x) => x.id === 'nouveau') || {}).membres || []); return A.annuaire.filter((x) => !x.coach && !nouveaux.has(x.id)).map((x) => x.id); }
    return r.membres || [];
  }
  function salonsDe(roleId) {
    const out = [];
    A.groupes.forEach((g) => g.salons.forEach((s) => { const src = s.herite ? g : s; const v = (src.lecture_roles || []).includes(roleId); const p = (src.ecriture_roles || []).includes(roleId); if (s.actif && v) out.push({ s, p }); }));
    return out;
  }

  function dessinerRoles() {
    const r = A.roles.find((x) => x.id === A.role) || (A.role === '__admins' ? null : A.roles[0]); if (r) A.role = r.id;
    const systeme = r && SYSTEME[r.id];
    const membres = r ? membresDe(r) : [];
    const q = A.cherche.trim().toLowerCase();
    const peutAjouter = r && r.id !== 'trader360';
    const candidats = peutAjouter ? A.annuaire.filter((x) => !membres.includes(x.id) && (r.id !== 'nouveau' || !x.coach) && (!q || x.nom.toLowerCase().includes(q))).slice(0, 40) : [];
    A.centre.innerHTML = `<div class="cm-salon-vue ad-vue"><div class="cm-salon-principal">
      ${tete('Choisis un rôle à gauche, puis ses membres et ce qu’il peut faire. Les droits sur les salons se règlent dans l’onglet Salons et catégories. Le rôle Coach est celui du compte : il se règle dans la gestion des membres, parce qu’il ouvre aussi le journal de tous les élèves.')}
      ${A.message ? `<p class="ad-message">${esc(A.message)}</p>` : ''}
      <div class="ad-roles-ecran">
        <aside class="ad-roles-liste">
          <form class="ad-nouveau" data-ad-r-creer><input name="nom" maxlength="30" placeholder="Nouveau rôle" aria-label="Nom du nouveau rôle" required><button type="submit" class="cs-btn-l" aria-label="Créer le rôle">＋</button></form>
          ${A.roles.map((x) => `<button type="button" class="ad-rl-b ${x.id === A.role ? 'est-actif' : ''}" data-ad-role-choisir="${esc(x.id)}" style="--role:${esc(x.couleur)}"><i></i><span>${esc(x.nom)}</span><small>${membresDe(x).length}</small></button>`).join('')}
          <button type="button" class="ad-rl-b ${A.role === '__admins' ? 'est-actif' : ''}" data-ad-role-choisir="__admins" style="--role:#e8b84b"><span>👑 Administrateurs</span><small>${A.admins.length}</small></button>
        </aside>
        <section class="ad-roles-detail">${A.role === '__admins' ? htmlAdmins() : r ? `
          <div class="ad-rd-tete" style="--role:${esc(r.couleur)}"><i></i><h2>${esc(r.nom)}</h2>${systeme ? '<span class="cs-pill">Rôle système</span>' : ''}</div>
          ${systeme ? `<p class="cs-sourd">${esc(systeme)}</p>` : ''}
          <nav class="cm-onglets">${[['affichage', 'Affichage'], ['autorisations', 'Autorisations'], ['membres', `Membres (${membres.length})`]].map(([k, l]) => `<button type="button" class="cm-onglet ${A.sousOnglet === k ? 'est-actif' : ''}" data-ad-sous="${k}">${l}</button>`).join('')}</nav>
          ${A.sousOnglet === 'affichage' ? `<div class="ad-rd-bloc">
              <label class="ad-champ"><small>Nom du rôle</small><input class="ad-nom" value="${esc(r.nom)}" maxlength="30" data-ad-r-nom></label>
              <label class="ad-champ"><small>Couleur (à côté du nom dans les messages)</small><input type="color" value="${esc(r.couleur)}" data-ad-r-couleur></label>
              ${systeme ? '' : '<button type="button" class="cm-lien-sourd ad-danger" data-ad-r-supprimer>Supprimer ce rôle</button>'}</div>`
          : A.sousOnglet === 'autorisations' ? `<div class="ad-rd-bloc">
              <label class="ad-toggle"><input type="checkbox" data-ad-r-modo ${r.moderation ? 'checked' : ''}><span><b>Modérer</b><small>Masquer et épingler les messages des autres. Jamais réécrire leur texte.</small></span></label>
              <div class="ad-rd-salons"><small>Salons ouverts à ce rôle</small><div>${salonsDe(r.id).map(({ s, p }) => `<span class="ad-chip">${esc(s.icone || '')} ${esc(s.nom)}${p ? '' : ' · lecture'}</span>`).join('') || '<p class="cs-sourd">Aucun : coche-le dans l’onglet Salons et catégories, sur une catégorie ou un salon.</p>'}</div></div></div>`
          : `<div class="ad-rd-bloc">
              ${peutAjouter ? `<div class="ad-rd-ajout"><button type="button" class="${A.ajout ? 'cs-btn-l' : 'cs-btn-g'}" data-ad-ajout-ouvrir>${A.ajout ? 'Fermer' : '＋ Ajouter des membres'}</button>${A.ajout ? `
                <input class="ad-cherche" data-ad-cherche value="${esc(A.cherche)}" placeholder="Cherche par le nom…" aria-label="Chercher un membre">
                <div class="ad-candidats">${candidats.map((x) => `<label class="ad-trouve"><input type="checkbox" data-ad-choisi="${esc(x.id)}" ${A.choisis.has(x.id) ? 'checked' : ''}><b>${esc(x.nom)}</b>${x.coach ? '<em class="cm-coach">Coach</em>' : ''}</label>`).join('') || '<p class="cs-sourd">Personne à ajouter.</p>'}</div>
                <button type="button" class="cs-btn-g" data-ad-ajouter ${A.choisis.size ? '' : 'disabled'}>Ajouter ${A.choisis.size || ''} membre${A.choisis.size > 1 ? 's' : ''}</button>` : ''}</div>` : ''}
              <div class="ad-candidats">${membres.map((id) => `<div class="ad-trouve"><b>${esc(nomDe(id))}</b>${r.id === 'trader360' ? '' : `<button type="button" class="cm-lien-sourd" data-ad-retirer="${esc(id)}">Retirer</button>`}</div>`).join('') || '<p class="cs-sourd">Personne pour l’instant.</p>'}</div></div>`}
        ` : ''}</section>
      </div>
    </div></div>`;
    brancherRoles();
  }
  function htmlAdmins() {
    const coachs = A.annuaire.filter((x) => x.coach);
    return `<div class="ad-rd-tete" style="--role:#e8b84b"><h2>👑 Administrateurs de la communauté</h2></div>
      <p class="cs-sourd">Ils ont accès à cette page. Seul un coach peut l’être, et personne ne peut se retirer lui-même.</p>
      <div class="ad-candidats">${coachs.map((x) => { const a = A.admins.includes(x.id); return `<div class="ad-trouve"><b>${esc(x.nom)}</b><em class="cm-coach">Coach</em><button type="button" class="ad-chip ${a ? 'est-actif' : ''}" data-ad-admin="${esc(x.id)}" data-etat="${a ? 'oui' : 'non'}">${a ? '✓ Administrateur' : '＋ Rendre administrateur'}</button></div>`; }).join('')}</div>`;
  }
  async function action(nom, params, ok) {
    const { error } = await A.ctx.sb().rpc('communaute_admin_role', Object.assign({ action: nom, role_id: params.role_id || '' }, params));
    A.message = error ? 'Non enregistré : ' + error.message : (ok || '');
    if (!error) { await recharger(); await A.ctx.apresEnregistrement(); }
    dessinerRoles();
  }
  function brancherRoles() {
    const c = A.centre; brancherCommun();
    const r = A.roles.find((x) => x.id === A.role);
    const q = (s) => c.querySelector(s);
    c.querySelectorAll('[data-ad-role-choisir]').forEach((b) => b.addEventListener('click', () => { A.role = b.dataset.adRoleChoisir; A.ajout = false; A.cherche = ''; A.choisis = new Set(); A.message = ''; dessinerRoles(); }));
    c.querySelectorAll('[data-ad-sous]').forEach((b) => b.addEventListener('click', () => { A.sousOnglet = b.dataset.adSous; dessinerRoles(); }));
    q('[data-ad-r-creer]').addEventListener('submit', (e) => {
      e.preventDefault(); const nom = e.target.nom.value.trim(); if (nom.length < 2) return;
      const id = nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
      if (id.length < 2) { A.message = 'Choisis un nom avec au moins deux lettres.'; return dessinerRoles(); }
      A.role = id; A.sousOnglet = 'membres'; A.ajout = true;
      action('creer', { role_id: id, nom }, `Rôle « ${nom} » créé : ajoute ses membres, puis ouvre-lui des salons dans l’onglet Salons et catégories.`);
    });
    if (r && q('[data-ad-r-nom]')) q('[data-ad-r-nom]').addEventListener('change', (e) => action('modifier', { role_id: r.id, nom: e.target.value }, 'Nom enregistré.'));
    if (r && q('[data-ad-r-couleur]')) q('[data-ad-r-couleur]').addEventListener('change', (e) => action('modifier', { role_id: r.id, couleur: e.target.value }, 'Couleur enregistrée.'));
    if (r && q('[data-ad-r-modo]')) q('[data-ad-r-modo]').addEventListener('change', (e) => action('modifier', { role_id: r.id, moderation: e.target.checked }, e.target.checked ? 'Ce rôle peut maintenant modérer.' : 'Ce rôle ne modère plus.'));
    if (r && q('[data-ad-r-supprimer]')) q('[data-ad-r-supprimer]').addEventListener('click', () => { if (confirm(`Supprimer le rôle « ${r.nom} » ? Ses membres le perdent et les salons qu’il ouvrait se referment pour eux. Aucun message n’est supprimé.`)) { A.role = 'trader360'; action('supprimer', { role_id: r.id }, 'Rôle supprimé.'); } });
    if (q('[data-ad-ajout-ouvrir]')) q('[data-ad-ajout-ouvrir]').addEventListener('click', () => { A.ajout = !A.ajout; A.choisis = new Set(); A.cherche = ''; dessinerRoles(); const ch = q('[data-ad-cherche]'); if (ch) ch.focus(); });
    if (q('[data-ad-cherche]')) q('[data-ad-cherche]').addEventListener('input', (e) => { A.cherche = e.target.value; const p = e.target.selectionStart; dessinerRoles(); const n = q('[data-ad-cherche]'); n.focus(); n.setSelectionRange(p, p); });
    c.querySelectorAll('[data-ad-choisi]').forEach((ch) => ch.addEventListener('change', () => { if (ch.checked) A.choisis.add(ch.dataset.adChoisi); else A.choisis.delete(ch.dataset.adChoisi); const b = q('[data-ad-ajouter]'); if (b) { b.disabled = !A.choisis.size; b.textContent = `Ajouter ${A.choisis.size || ''} membre${A.choisis.size > 1 ? 's' : ''}`; } }));
    if (q('[data-ad-ajouter]')) q('[data-ad-ajouter]').addEventListener('click', async () => {
      const ids = [...A.choisis]; A.choisis = new Set(); A.ajout = false; A.message = '';
      for (const id of ids) { const { error } = await A.ctx.sb().rpc('communaute_admin_role', { action: 'donner', role_id: r.id, membre: id }); if (error) { A.message = 'Non enregistré : ' + error.message; break; } }
      if (!A.message) A.message = `${ids.length} membre${ids.length > 1 ? 's' : ''} ajouté${ids.length > 1 ? 's' : ''} au rôle « ${r.nom} ».`;
      await recharger(); await A.ctx.apresEnregistrement(); dessinerRoles();
    });
    c.querySelectorAll('[data-ad-retirer]').forEach((b) => b.addEventListener('click', () => action('retirer', { role_id: r.id, membre: b.dataset.adRetirer }, `Retiré du rôle « ${r.nom} ».`)));
    c.querySelectorAll('[data-ad-admin]').forEach((b) => b.addEventListener('click', () => action(b.dataset.etat === 'oui' ? 'admin_retirer' : 'admin_ajouter', { membre: b.dataset.adAdmin }, b.dataset.etat === 'oui' ? 'Administrateur retiré.' : 'Administrateur ajouté.')));
  }

  /* 12/12 (Manu) : monter ou descendre une catégorie depuis son clic droit dans la liste des salons, comme
     Discord. Même enregistrement que le bouton « Enregistrer » (la base refuse tout non-administrateur). */
  async function deplacerCategorie(ctx, nom, sens) {
    const sb = ctx.sb();
    const [s, g] = await Promise.all([sb.rpc('communaute_admin_salons'), sb.rpc('communaute_admin_groupes')]);
    const err = s.error || g.error; if (err) return { erreur: err.message };
    A.origine = copie(s.data || []); A.groupesOrigine = copie(g.data || []); reconstruire();
    const i = A.groupes.findIndex((x) => x.nom === nom); const j = i + sens;
    if (i < 0 || j < 0 || j >= A.groupes.length) return { erreur: 'déplacement impossible' };
    [A.groupes[i], A.groupes[j]] = [A.groupes[j], A.groupes[i]];
    const { salons } = changements();
    const groupes = A.groupes.filter((x) => x.salons.length).map((x) => ({ nom: x.nom.trim(), ancien: x.ancien, lecture_roles: x.lecture_roles, ecriture_roles: x.ecriture_roles }));
    const { error } = await sb.rpc('communaute_admin_enregistrer', {
      salons: salons.map((x) => ({ id: x.id, groupe: x.groupe.trim(), nom: x.nom.trim(), icone: x.icone, description: x.description || '', ordre: x.ordre, actif: !!x.actif, herite: !!x.herite, lecture_roles: x.lecture_roles || [], ecriture_roles: x.ecriture_roles || [] })),
      groupes,
    });
    return error ? { erreur: error.message } : { ok: true };
  }
  window.CommunauteAdmin = { rendre, deplacerCategorie };
})();
