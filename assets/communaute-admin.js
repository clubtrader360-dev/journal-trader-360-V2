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
  const A = { origine: [], groupes: [], ctx: null, centre: null, message: '', glisse: null };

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
      return !a || ['groupe', 'nom', 'icone', 'description', 'ordre', 'lecture', 'ecriture', 'actif'].some((k) => String(a[k] == null ? '' : a[k]) !== String(s[k] == null ? '' : s[k]));
    });
  }

  async function rendre(centre, ctx) {
    A.centre = centre; A.ctx = ctx;
    centre.innerHTML = '<p class="cm-attente">Chargement des salons…</p>';
    const { data, error } = await ctx.sb().rpc('communaute_admin_salons');
    if (error) { centre.innerHTML = `<p class="cm-vide">L’administration n’a pas pu être chargée : ${esc(error.message)}</p>`; return; }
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
    </li>`;
  }

  function dessiner() {
    const n = changements().length;
    A.centre.innerHTML = `<div class="cm-salon-vue ad-vue"><div class="cm-salon-principal">
      <div class="cm-entete"><header class="cm-salon-tete"><div><h1>⚙️ Administration de la communauté</h1>
        <p>Visible par Nadir, Manu et Coach Principal. Glisse un salon pour le déplacer, y compris d’une catégorie à l’autre. Rien n’est enregistré avant « Enregistrer ».</p></div>
        <div class="cm-salon-tete__actions"><button type="button" class="cs-btn-l" data-ad-categorie>＋ Nouvelle catégorie</button></div></header></div>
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
    const { data, error } = await A.ctx.sb().rpc('communaute_admin_enregistrer', { salons: liste.map((s) => ({ id: s.id, groupe: s.groupe.trim(), nom: s.nom.trim(), icone: s.icone, description: s.description || '', ordre: s.ordre, lecture: s.lecture, ecriture: s.ecriture, actif: !!s.actif })) });
    if (error) { A.message = 'Rien n’a été enregistré : ' + error.message; dessiner(); return; }
    A.message = `${data} salon${data > 1 ? 's' : ''} enregistré${data > 1 ? 's' : ''}. Le menu de gauche est à jour pour tout le monde.`;
    await A.ctx.apresEnregistrement();
    const r = await A.ctx.sb().rpc('communaute_admin_salons');
    if (!r.error) { A.origine = copie(r.data || []); A.groupes = versGroupes(copie(r.data || [])); }
    dessiner();
  }

  window.CommunauteAdmin = { rendre };
})();
