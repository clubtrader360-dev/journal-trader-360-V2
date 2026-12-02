/* L'ADMINISTRATION DE LA COMMUNAUTÉ (lot 4, réunion du 02/12/2026).
 *
 * Réservée à Nadir, Manu et Coach Principal (table communaute_admins, fonction
 * est_admin_communaute()) : un futur coach n'administre pas forcément la communauté.
 * Tout passe par deux fonctions en base, qui refusent quiconque n'est pas administrateur :
 *   - communaute_admin_salons()          : tous les salons, y compris les salons masqués ;
 *   - communaute_admin_enregistrer(json) : ordre, catégorie, nom, icône, description, droits, visibilité.
 * La sécurité est dans la base ; cet écran n'est qu'une façon commode de s'en servir.
 *
 * Ce qu'on peut faire :
 *   - glisser un salon pour le déplacer, y compris vers une autre catégorie (ou ↑ ↓ au clavier) ;
 *   - renommer une catégorie, en créer une nouvelle ;
 *   - renommer un salon, changer son icône et sa description ;
 *   - régler qui le lit et qui y publie ;
 *   - le masquer sans rien supprimer.
 * Rien n'est enregistré tant qu'on n'a pas cliqué « Enregistrer » : on peut tout annuler.
 *
 * Inspirations : les réglages de serveur de Discord (liste des salons à glisser par catégorie)
 * et les écrans de réglages de Linear (une barre d'enregistrement qui n'apparaît qu'en cas de changement).
 */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = { origine: [], groupes: [], ctx: null, centre: null, message: '', glisse: null, onglet: 'salons', roles: [], admins: [], annuaire: [], cherche: '' };

  const copie = (x) => JSON.parse(JSON.stringify(x));
  function versGroupes(salons) {
    const g = [];
    salons.forEach((s) => { let x = g.find((y) => y.nom === s.groupe); if (!x) g.push(x = { nom: s.groupe, salons: [] }); x.salons.push(s); });
    return g;
  }
  function aplatir() {
    const out = [];
    A.groupes.forEach((g, gi) => g.salons.forEach((s, si) => out.push({ ...s, groupe: g.nom, ordre: (gi + 1) * 100 + si })));
    return out;
  }
  function changements() {
    const avant = new Map(A.origine.map((s) => [s.id, s]));
    return aplatir().filter((s) => {
      const a = avant.get(s.id);
      return !a || ['groupe', 'nom', 'icone', 'description', 'ordre', 'lecture', 'ecriture', 'actif'].some((k) => String(a[k] == null ? '' : a[k]) !== String(s[k] == null ? '' : s[k]))
        || ['lecture_roles', 'ecriture_roles'].some((k) => JSON.stringify([...(a[k] || [])].sort()) !== JSON.stringify([...(s[k] || [])].sort()));
    });
  }

  async function rendre(centre, ctx) {
    A.centre = centre; A.ctx = ctx;
    centre.innerHTML = '<p class="cm-attente">Chargement des salons…</p>';
    const [{ data, error }, r, ann] = await Promise.all([ctx.sb().rpc('communaute_admin_salons'), ctx.sb().rpc('communaute_admin_roles'), ctx.sb().rpc('communaute_annuaire')]);
    if (error || r.error) { centre.innerHTML = `<p class="cm-vide">L’administration n’a pas pu être chargée : ${esc((error || r.error).message)}</p>`; return; }
    A.roles = (r.data && r.data.roles) || []; A.admins = (r.data && r.data.admins) || []; A.annuaire = ann.data || [];
    A.origine = copie(data || []);
    A.groupes = versGroupes(copie(data || []));
    A.message = '';
    dessiner();
  }

  function ligne(s, gi, si) {
    return `<li class="ad-salon ${s.actif ? '' : 'est-masque'}" data-ad-salon="${esc(s.id)}" data-g="${gi}" data-i="${si}">
      <span class="ad-poignee" aria-hidden="true" title="Glisser pour déplacer">⠿</span>
      <input class="ad-icone" data-ad-champ="icone" value="${esc(s.icone || '')}" maxlength="8" aria-label="Icône du salon ${esc(s.nom)}">
      <div class="ad-textes">
        <input class="ad-nom" data-ad-champ="nom" value="${esc(s.nom)}" maxlength="60" aria-label="Nom du salon">
        <input class="ad-desc" data-ad-champ="description" value="${esc(s.description || '')}" maxlength="200" placeholder="Description (facultative)" aria-label="Description du salon ${esc(s.nom)}">
        ${s.lien ? `<small class="ad-lien">Lien externe : ${esc(s.lien)}</small>` : ''}
      </div>
      <label class="ad-choix"><small>Qui lit</small><select data-ad-champ="lecture"><option value="tous" ${s.lecture === 'tous' ? 'selected' : ''}>Tous les membres</option><option value="coachs" ${s.lecture === 'coachs' ? 'selected' : ''}>Coachs seulement</option></select></label>
      <label class="ad-choix"><small>Qui publie</small><select data-ad-champ="ecriture"><option value="tous" ${s.ecriture === 'tous' ? 'selected' : ''}>Tous les membres</option><option value="coachs" ${s.ecriture === 'coachs' ? 'selected' : ''}>Coachs (les membres répondent)</option></select></label>
      <label class="ad-actif" title="${s.actif ? 'Visible dans la communauté' : 'Masqué : rien n’est supprimé'}"><input type="checkbox" data-ad-champ="actif" ${s.actif ? 'checked' : ''}><span>${s.actif ? 'Visible' : 'Masqué'}</span></label>
      <span class="ad-fleches"><button type="button" data-ad-monter aria-label="Monter ${esc(s.nom)}">↑</button><button type="button" data-ad-descendre aria-label="Descendre ${esc(s.nom)}">↓</button></span>
      ${A.roles.length && (s.lecture === 'coachs' || s.ecriture === 'coachs') ? `<div class="ad-roles">
        ${s.lecture === 'coachs' ? `<span><small>Lisent aussi :</small>${A.roles.map((r) => `<label><input type="checkbox" data-ad-role="lecture_roles" value="${esc(r.id)}" ${(s.lecture_roles || []).includes(r.id) ? 'checked' : ''}><i style="--role:${esc(r.couleur)}"></i>${esc(r.nom)}</label>`).join('')}</span>` : ''}
        ${s.ecriture === 'coachs' ? `<span><small>Publient aussi :</small>${A.roles.map((r) => `<label><input type="checkbox" data-ad-role="ecriture_roles" value="${esc(r.id)}" ${(s.ecriture_roles || []).includes(r.id) ? 'checked' : ''}><i style="--role:${esc(r.couleur)}"></i>${esc(r.nom)}</label>`).join('')}</span>` : ''}
      </div>` : ''}
    </li>`;
  }

  const ONGLETS = `<nav class="cm-onglets" role="tablist"><button type="button" role="tab" class="cm-onglet" data-ad-onglet="salons">🗂️ Salons</button><button type="button" role="tab" class="cm-onglet" data-ad-onglet="roles">🏷️ Rôles et administrateurs</button></nav>`;
  const ongletsHtml = () => ONGLETS.replace(`data-ad-onglet="${A.onglet}"`, `data-ad-onglet="${A.onglet}" aria-selected="true"`).replace(`class="cm-onglet" data-ad-onglet="${A.onglet}"`, `class="cm-onglet est-actif" data-ad-onglet="${A.onglet}"`);
  const nomDe = (id) => { const x = A.annuaire.find((y) => y.id === id); return x ? x.nom : 'Membre'; };

  function dessinerRoles() {
    const coachs = A.annuaire.filter((x) => x.coach);
    const q = A.cherche.trim().toLowerCase();
    const trouves = q.length >= 2 ? A.annuaire.filter((x) => x.nom.toLowerCase().includes(q)).slice(0, 8) : [];
    A.centre.innerHTML = `<div class="cm-salon-vue ad-vue"><div class="cm-salon-principal">
      <div class="cm-entete"><header class="cm-salon-tete"><div><h1>⚙️ Administration de la communauté</h1>
        <p>Un rôle s’affiche à côté du nom du membre et peut ouvrir des salons réservés (onglet Salons, salon par salon). Le rôle Coach est celui du compte : il se règle dans la gestion des membres, parce qu’il ouvre aussi le journal de tous les élèves.</p></div></header>
        ${ongletsHtml()}</div>
      ${A.message ? `<p class="ad-message">${esc(A.message)}</p>` : ''}
      <section class="ad-groupe"><div class="ad-groupe__t"><b class="ad-titre">Rôles</b><small>${A.roles.length}</small></div>
        <div class="ad-rls">${A.roles.map((r) => `<div class="ad-rl" data-ad-r="${esc(r.id)}">
          <input type="color" value="${esc(r.couleur)}" data-ad-r-couleur aria-label="Couleur du rôle ${esc(r.nom)}">
          <input class="ad-nom" value="${esc(r.nom)}" maxlength="30" data-ad-r-nom aria-label="Nom du rôle">
          <label class="ad-actif"><input type="checkbox" data-ad-r-modo ${r.moderation ? 'checked' : ''}><span>Peut modérer (masquer, épingler)</span></label>
          <div class="ad-rl__m">${(r.membres || []).map((u) => `<span class="ad-chip" style="--role:${esc(r.couleur)}">${esc(nomDe(u))}<button type="button" data-ad-retirer="${esc(u)}" aria-label="Retirer ${esc(nomDe(u))} du rôle ${esc(r.nom)}">✕</button></span>`).join('') || '<small class="cs-sourd">Personne pour l’instant.</small>'}</div>
          <button type="button" class="cm-lien-sourd" data-ad-r-supprimer>Supprimer le rôle</button>
        </div>`).join('')}</div>
        <form class="ad-nouveau" data-ad-r-creer><input name="nom" maxlength="30" placeholder="Nouveau rôle (ex. Modérateur)" required><input type="color" name="couleur" value="#e8b84b" aria-label="Couleur"><button type="submit" class="cs-btn-l">＋ Créer</button></form>
      </section>
      <section class="ad-groupe"><div class="ad-groupe__t"><b class="ad-titre">Donner un rôle à un membre</b></div>
        <input class="ad-cherche" data-ad-cherche value="${esc(A.cherche)}" placeholder="Cherche un membre par son nom…" aria-label="Chercher un membre">
        <div class="ad-trouves">${trouves.map((x) => `<div class="ad-trouve"><b>${esc(x.nom)}</b>${x.coach ? '<em class="cm-coach">Coach</em>' : ''}<span>${A.roles.map((r) => { const a = (r.membres || []).includes(x.id); return `<button type="button" class="ad-chip ${a ? 'est-actif' : ''}" style="--role:${esc(r.couleur)}" data-ad-basculer="${esc(r.id)}" data-membre="${esc(x.id)}">${a ? '✓ ' : '＋ '}${esc(r.nom)}</button>`; }).join('')}</span></div>`).join('') || (q.length >= 2 ? '<p class="cs-sourd">Aucun membre à ce nom.</p>' : '')}</div>
      </section>
      <section class="ad-groupe"><div class="ad-groupe__t"><b class="ad-titre">Administrateurs de la communauté</b><small>accès à cette page</small></div>
        <div class="ad-trouves">${coachs.map((x) => { const a = A.admins.includes(x.id); return `<div class="ad-trouve"><b>${esc(x.nom)}</b><em class="cm-coach">Coach</em><span><button type="button" class="ad-chip ${a ? 'est-actif' : ''}" data-ad-admin="${esc(x.id)}" data-etat="${a ? 'oui' : 'non'}">${a ? '✓ Administrateur' : '＋ Rendre administrateur'}</button></span></div>`; }).join('')}</div>
        <p class="cs-sourd ad-pied">Seul un coach peut être administrateur. Tu ne peux pas te retirer toi-même.</p>
      </section>
    </div></div>`;
    brancherRoles();
  }
  async function action(nom, params, ok) {
    const { error } = await A.ctx.sb().rpc('communaute_admin_role', Object.assign({ action: nom, role_id: params.role_id || '' }, params));
    if (error) { A.message = 'Non enregistré : ' + error.message; }
    else { A.message = ok || ''; const r = await A.ctx.sb().rpc('communaute_admin_roles'); if (!r.error) { A.roles = r.data.roles || []; A.admins = r.data.admins || []; } await A.ctx.apresEnregistrement(); }
    dessinerRoles();
  }
  function brancherRoles() {
    const c = A.centre;
    c.querySelectorAll('[data-ad-onglet]').forEach((b) => b.addEventListener('click', () => { A.onglet = b.dataset.adOnglet; A.message = ''; (A.onglet === 'roles' ? dessinerRoles : dessiner)(); }));
    c.querySelectorAll('[data-ad-r]').forEach((el) => {
      const id = el.dataset.adR;
      el.querySelector('[data-ad-r-couleur]').addEventListener('change', (e) => action('modifier', { role_id: id, couleur: e.target.value }, 'Couleur enregistrée.'));
      el.querySelector('[data-ad-r-nom]').addEventListener('change', (e) => action('modifier', { role_id: id, nom: e.target.value }, 'Nom enregistré.'));
      el.querySelector('[data-ad-r-modo]').addEventListener('change', (e) => action('modifier', { role_id: id, moderation: e.target.checked }, e.target.checked ? 'Ce rôle peut maintenant modérer.' : 'Ce rôle ne modère plus.'));
      el.querySelector('[data-ad-r-supprimer]').addEventListener('click', () => { if (confirm('Supprimer ce rôle ? Les membres le perdent et les salons qui l’ouvraient se referment pour eux. Rien d’autre n’est supprimé.')) action('supprimer', { role_id: id }, 'Rôle supprimé.'); });
      el.querySelectorAll('[data-ad-retirer]').forEach((b) => b.addEventListener('click', () => action('retirer', { role_id: id, membre: b.dataset.adRetirer }, 'Rôle retiré.')));
    });
    c.querySelector('[data-ad-r-creer]').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target; const nom = f.nom.value.trim(); if (nom.length < 2) return;
      const id = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
      if (id.length < 2) { A.message = 'Choisis un nom avec au moins deux lettres.'; dessinerRoles(); return; }
      action('creer', { role_id: id, nom, couleur: f.couleur.value }, `Rôle « ${nom} » créé.`);
    });
    const ch = c.querySelector('[data-ad-cherche]');
    ch.addEventListener('input', () => { A.cherche = ch.value; const p = ch.selectionStart; dessinerRoles(); const n = A.centre.querySelector('[data-ad-cherche]'); n.focus(); n.setSelectionRange(p, p); });
    c.querySelectorAll('[data-ad-basculer]').forEach((b) => b.addEventListener('click', () => {
      const r = A.roles.find((x) => x.id === b.dataset.adBasculer); const a = r && (r.membres || []).includes(b.dataset.membre);
      action(a ? 'retirer' : 'donner', { role_id: b.dataset.adBasculer, membre: b.dataset.membre }, a ? 'Rôle retiré.' : 'Rôle donné.');
    }));
    c.querySelectorAll('[data-ad-admin]').forEach((b) => b.addEventListener('click', () => action(b.dataset.etat === 'oui' ? 'admin_retirer' : 'admin_ajouter', { membre: b.dataset.adAdmin }, b.dataset.etat === 'oui' ? 'Administrateur retiré.' : 'Administrateur ajouté.')));
  }

  function dessiner() {
    if (A.onglet === 'roles') return dessinerRoles();
    const n = changements().length;
    A.centre.innerHTML = `<div class="cm-salon-vue ad-vue"><div class="cm-salon-principal">
      <div class="cm-entete"><header class="cm-salon-tete"><div><h1>⚙️ Administration de la communauté</h1>
        <p>Visible par les administrateurs. Glisse un salon pour le déplacer, y compris d’une catégorie à l’autre. Rien n’est enregistré avant « Enregistrer ».</p></div>
        <div class="cm-salon-tete__actions"><button type="button" class="cs-btn-l" data-ad-categorie>＋ Nouvelle catégorie</button></div></header>
        ${ongletsHtml()}</div>
      ${A.message ? `<p class="ad-message">${esc(A.message)}</p>` : ''}
      <div class="ad-groupes">${A.groupes.map((g, gi) => `<section class="ad-groupe" data-ad-groupe="${gi}">
        <div class="ad-groupe__t"><input data-ad-groupe-nom="${gi}" value="${esc(g.nom)}" maxlength="40" aria-label="Nom de la catégorie"><small>${g.salons.length} salon${g.salons.length > 1 ? 's' : ''}</small>
          <span class="ad-fleches"><button type="button" data-ad-gmonter="${gi}" aria-label="Monter la catégorie">↑</button><button type="button" data-ad-gdescendre="${gi}" aria-label="Descendre la catégorie">↓</button></span></div>
        <ul class="ad-liste" data-ad-depot="${gi}">${g.salons.map((s, si) => ligne(s, gi, si)).join('') || '<li class="ad-vide">Glisse un salon ici. Une catégorie vide disparaît à l’enregistrement.</li>'}</ul>
      </section>`).join('')}</div>
      <p class="cs-sourd ad-pied">Les membres sans accompagnement ne voient jamais la communauté, quels que soient ces réglages. L’accès des membres se règle dans <a href="/back-office.html#/academie/membres" target="_blank" rel="noopener">la gestion des membres ↗</a>.</p>
      <div class="ad-barre ${n ? 'est-visible' : ''}" role="region" aria-live="polite">
        <span>${n} salon${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}</span>
        <button type="button" class="cm-lien-sourd" data-ad-annuler>Annuler</button>
        <button type="button" class="cs-btn-g" data-ad-enregistrer>Enregistrer</button>
      </div>
    </div></div>`;
    brancher();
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
    const el = A.centre.querySelector(`[data-ad-salon="${CSS.escape(id)}"]`); if (el) { el.classList.add('vient-de-bouger'); el.querySelector('.ad-poignee').focus && el.focus(); }
  }

  function brancher() {
    const c = A.centre;
    c.querySelectorAll('[data-ad-onglet]').forEach((b) => b.addEventListener('click', () => { A.onglet = b.dataset.adOnglet; A.message = ''; (A.onglet === 'roles' ? dessinerRoles : dessiner)(); }));
    c.querySelectorAll('[data-ad-role]').forEach((ch) => ch.addEventListener('change', () => {
      const p = trouver(ch.closest('[data-ad-salon]').dataset.adSalon); if (!p) return;
      const s = A.groupes[p.gi].salons[p.si]; const k = ch.dataset.adRole;
      const v = new Set(s[k] || []); if (ch.checked) v.add(ch.value); else v.delete(ch.value); s[k] = [...v]; majBarre();
    }));
    // Champs d un salon
    c.querySelectorAll('[data-ad-salon] [data-ad-champ]').forEach((ch) => ch.addEventListener(ch.type === 'checkbox' || ch.tagName === 'SELECT' ? 'change' : 'input', () => {
      const p = trouver(ch.closest('[data-ad-salon]').dataset.adSalon); if (!p) return;
      const s = A.groupes[p.gi].salons[p.si];
      s[ch.dataset.adChamp] = ch.type === 'checkbox' ? ch.checked : ch.value;
      if (ch.type === 'checkbox' || ch.tagName === 'SELECT') dessiner(); else majBarre();
    }));
    // Nom de catégorie
    c.querySelectorAll('[data-ad-groupe-nom]').forEach((ch) => ch.addEventListener('input', () => { A.groupes[+ch.dataset.adGroupeNom].nom = ch.value; majBarre(); }));
    // Flèches (clavier)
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
    // Glisser-déposer
    c.querySelectorAll('[data-ad-salon]').forEach((li) => {
      // Seule la poignée lance le glisser : les champs du salon restent sélectionnables à la souris.
      li.querySelector('.ad-poignee').addEventListener('pointerdown', () => li.setAttribute('draggable', 'true'));
      li.addEventListener('dragend', () => li.removeAttribute('draggable'));
      li.addEventListener('dragstart', (e) => { A.glisse = li.dataset.adSalon; li.classList.add('est-glisse'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', A.glisse); } catch (x) { /* rien */ } });
      li.addEventListener('dragend', () => { li.classList.remove('est-glisse'); c.querySelectorAll('.est-survol').forEach((x) => x.classList.remove('est-survol')); });
    });
    c.querySelectorAll('[data-ad-depot]').forEach((ul) => {
      ul.addEventListener('dragover', (e) => {
        if (!A.glisse) return; e.preventDefault();
        c.querySelectorAll('.est-survol').forEach((x) => x.classList.remove('est-survol'));
        const cible = e.target.closest('[data-ad-salon]'); (cible || ul).classList.add('est-survol');
      });
      ul.addEventListener('drop', (e) => {
        e.preventDefault(); if (!A.glisse) return;
        const gi = +ul.dataset.adDepot; const cible = e.target.closest('[data-ad-salon]');
        let si = A.groupes[gi].salons.length;
        if (cible) { const r = cible.getBoundingClientRect(); si = +cible.dataset.i + (e.clientY > r.top + r.height / 2 ? 1 : 0); }
        const id = A.glisse; A.glisse = null; deplacer(id, gi, si);
      });
    });
    // Catégorie, annuler, enregistrer
    c.querySelector('[data-ad-categorie]').addEventListener('click', () => {
      A.groupes.push({ nom: 'Nouvelle catégorie', salons: [] }); dessiner();
      const ch = c.querySelector(`[data-ad-groupe-nom="${A.groupes.length - 1}"]`); if (ch) { ch.focus(); ch.select(); ch.scrollIntoView({ block: 'center' }); }
    });
    c.querySelector('[data-ad-annuler]').addEventListener('click', () => { A.groupes = versGroupes(copie(A.origine)); A.message = ''; dessiner(); });
    c.querySelector('[data-ad-enregistrer]').addEventListener('click', enregistrer);
  }
  function majBarre() {
    const n = changements().length; const b = A.centre.querySelector('.ad-barre');
    if (!b) return; b.classList.toggle('est-visible', n > 0); b.querySelector('span').textContent = `${n} salon${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}`;
  }

  async function enregistrer() {
    const liste = changements();
    if (!liste.length) return;
    const vide = liste.find((s) => !String(s.nom || '').trim() || !String(s.groupe || '').trim());
    if (vide) { A.message = 'Chaque salon et chaque catégorie doivent avoir un nom.'; dessiner(); return; }
    const b = A.centre.querySelector('[data-ad-enregistrer]'); b.disabled = true; b.textContent = 'Enregistrement…';
    const { data, error } = await A.ctx.sb().rpc('communaute_admin_enregistrer', { salons: liste.map((s) => ({ id: s.id, groupe: s.groupe.trim(), nom: s.nom.trim(), icone: s.icone, description: s.description || '', ordre: s.ordre, lecture: s.lecture, ecriture: s.ecriture, actif: !!s.actif, lecture_roles: s.lecture_roles || [], ecriture_roles: s.ecriture_roles || [] })) });
    if (error) { A.message = 'Rien n’a été enregistré : ' + error.message; dessiner(); return; }
    A.message = `${data} salon${data > 1 ? 's' : ''} enregistré${data > 1 ? 's' : ''}. Le menu de gauche est à jour pour tout le monde.`;
    await A.ctx.apresEnregistrement();
    const r = await A.ctx.sb().rpc('communaute_admin_salons');
    if (!r.error) { A.origine = copie(r.data || []); A.groupes = versGroupes(copie(r.data || [])); }
    dessiner();
  }

  window.CommunauteAdmin = { rendre };
})();
