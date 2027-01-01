/**
 * ══ ACADÉMIE · FORMATIONS : TOUT SE MODIFIE ICI (GO d'Emmanuel, 01/01/2027, 23h09) ══
 *
 * « Le moindre titre ou sous titre ou lien des vidéos modifiables par nous ou doc a ajouté. »
 * « On aurait même 2 choix. Le publié et la préversion. » « Le publier à tout moment à partir
 * du back office. »
 *
 * ⛔ CET ÉCRAN N'ÉCRIT RIEN LUI-MÊME. Il demande à /api/coach/membres (action `formation`), qui
 * vérifie et écrit dans la PRÉVERSION. Les élèves ne changent de version qu'au clic sur Publier.
 * ⛔ Les deux versions affichées sortent de `FormationDonnees.composer`, la même fonction que
 * l'espace de l'élève : pas de seconde façon de ranger une leçon.
 */
(function () {
  'use strict';

  const txt = (s) => { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML.replace(/"/g, '&quot;'); };
  const D = () => window.FormationDonnees;
  const duree = (s) => { const m = Math.floor(s / 60); const r = Math.round(s % 60); return m ? `${m} min${r ? ` ${String(r).padStart(2, '0')}` : ''}` : `${r} s`; };
  const quand = (iso) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
  // Tant que l'outil n'est pas en ligne, l'essai se fait sur la préversion du site. À retirer à la mise en ligne.
  const ESSAI = /\.vercel\.app$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);

  let BO = null;       // l'appel serveur du back-office
  let dire = () => {}; // le message en bas de l'écran
  let zone = null;
  let S = null;        // { publie, preversion, changements, versions, videos }
  let _vue = 'preversion';
  const _ouverts = new Set();
  let _occupe = false;
  let P = null;        // le panneau ouvert

  const reglages = (v = _vue) => (S[v] && S[v].reglages) || {};
  const modules = (v = _vue) => D().composer(reglages(v), v === 'preversion');
  const trouver = (id, v = 'preversion') => { for (const m of modules(v)) { const l = m.lecons.find((x) => x.id === id); if (l) return { m, l }; } return null; };
  const videoDe = (l) => l.videoPosee || (l.attente ? null : S.videos[l.videoCle || l.id]) || null;
  const enAttente = (cle) => S.changements.find((c) => c.cle === cle);

  async function demander(sous_action, corps, silencieux) {
    if (_occupe) return null;
    _occupe = true; document.body.classList.add('fo-occupe');
    try {
      const r = await BO('formation', { sous_action, ...(corps || {}) });
      if (r && r.preversion) { S = r; if (D().appliquer) D().appliquer(r.publie.reglages); }
      return r;
    } catch (e) {
      if (!silencieux) dire(e.message, 'error');
      if (silencieux) throw e;
      return null;
    } finally { _occupe = false; document.body.classList.remove('fo-occupe'); }
  }

  /* ══ L'ÉCRAN ═══════════════════════════════════════════════════════════════ */
  function rendre() {
    const n = S.changements.length;
    const pre = _vue === 'preversion';
    const M = modules();
    const total = M.reduce((s, m) => s + m.lecons.filter((l) => !l.masquee).length, 0);
    zone.innerHTML = `
      ${ESSAI ? '<div class="fo-essai"><i class="fas fa-flask"></i><p><b>Tu es sur la préversion du site.</b> Essaie tout, les élèves ne voient rien. Ce que tu publies ici sera visible le jour de la mise en ligne.</p></div>' : ''}
      <div class="bo-carte fo-tete">
        <div class="fo-tete__haut">
          <div class="fo-choix" role="group" aria-label="Version affichée">
            <button type="button" data-fo-vue="preversion" aria-pressed="${pre}">Préversion${n ? ` <b>${n}</b>` : ''}</button>
            <button type="button" data-fo-vue="publie" aria-pressed="${!pre}">Publié</button>
          </div>
          <div class="fo-tete__actions">
            <a class="bo-btn bo-btn--fantome" href="/formation?version=${_vue}"><i class="fas fa-eye"></i> Voir comme un élève</a>
            <button type="button" class="bo-btn bo-btn--fantome" data-fo-historique><i class="fas fa-clock-rotate-left"></i> Versions d'avant</button>
            <button type="button" class="bo-btn bo-btn--or" data-fo-publier="tout" ${n ? '' : 'disabled'}>${n ? `Publier (${n})` : 'Rien à publier'}</button>
          </div>
        </div>
        <p class="fo-tete__dit">${pre
          ? (n ? `${pluriel(n, 'modification attend', 'modifications attendent')}. Les élèves ne ${n > 1 ? 'les' : 'la'} voient pas encore.` : 'La préversion et la version des élèves sont identiques. Ouvre un module pour modifier une leçon.')
          : `C'est ce que voient les élèves en ce moment, ${total} leçons. Pour modifier, passe sur Préversion.`}</p>
        ${pre && n ? `<ul class="fo-attente">${S.changements.slice(0, 5).map((c) => `<li><button type="button" data-fo-aller="${txt(c.cle)}"><span>${txt(c.nom)}</span> ${txt(c.titre)}<small>${c.nouvelle ? 'nouvelle leçon' : txt(c.champs.map((x) => x.nom.toLowerCase()).join(', '))}</small></button><button type="button" class="fo-petit" data-fo-annuler="${txt(c.cle)}" aria-label="Annuler cette modification : ${txt(c.titre)}">Annuler</button></li>`).join('')}${n > 5 ? `<li class="fo-attente__reste">et ${n - 5} de plus, toutes montrées avant de publier</li>` : ''}</ul>` : ''}
      </div>
      ${M.map((m) => carteModule(m, pre)).join('')}
      <p class="bo-source">Les questions des quiz se changent encore dans le code. Une leçon ajoutée compte comme un bonus, 10 XP en plus. Masquer ou ranger une leçon ne retire de points à personne.</p>`;
  }

  function carteModule(m, pre) {
    const ouvert = _ouverts.has(m.cle);
    const nb = S.changements.filter((c) => c.module === m.cle).length;
    const visibles = m.lecons.filter((l) => !l.masquee);
    const sans = visibles.filter((l) => !videoDe(l)).length;
    return `<section class="bo-carte fo-module" data-fo-module="${m.cle}">
      <button type="button" class="fo-module__tete" data-fo-ouvrir="${m.cle}" aria-expanded="${ouvert}">
        <span class="fo-module__n">${txt(m.numero)}</span>
        <span class="fo-module__t"><b>${txt(m.titre)}</b><small>${m.certification ? 'Examen final' : `${pluriel(visibles.length, 'leçon', 'leçons')}${sans ? ` · ${sans} sans vidéo` : ''}`}</small></span>
        ${pre && nb ? `<span class="bo-pill bo-pill--ok">${nb} à publier</span>` : ''}
        <i class="fas fa-chevron-down" aria-hidden="true"></i>
      </button>
      ${ouvert ? `<div class="fo-module__corps">
        ${m.lecons.length ? `<ol class="fo-lecons">${m.lecons.map((l, i) => ligneLecon(m, l, i, pre)).join('')}</ol>` : '<p class="bo-vide">L\'examen de certification se change dans le code.</p>'}
        ${pre ? `<div class="fo-module__pied">
          ${m.certification || m.introduction ? '' : `<button type="button" class="bo-btn bo-btn--fantome" data-fo-ajouter="${m.cle}"><i class="fas fa-plus"></i> Ajouter une leçon</button>`}
          <button type="button" class="bo-btn bo-btn--fantome" data-fo-module-editer="${m.cle}"><i class="fas fa-pen"></i> Titre du module</button></div>` : ''}
      </div>` : ''}
    </section>`;
  }

  function ligneLecon(m, l, i, pre) {
    const v = videoDe(l);
    const c = pre && enAttente(`lecon:${l.id}`);
    const pastilles = [
      c ? `<span class="bo-pill bo-pill--ok">${c.nouvelle ? 'Nouvelle' : 'Modifiée'}</span>` : '',
      l.masquee ? '<span class="bo-pill">Masquée</span>' : '',
      l.bonus ? '<span class="bo-pill">Bonus</span>' : '',
      l.parcours && m.choix ? `<span class="bo-pill">${txt((m.choix.options.find((o) => o.cle === l.parcours) || {}).nom || l.parcours)}</span>` : '',
      v ? '' : '<span class="bo-pill bo-pill--non">Sans vidéo</span>'].join('');
    const voisine = (k) => m.lecons[k] && (m.lecons[k].parcours || '') === (l.parcours || '');
    const corps = `<b>${txt(l.titre)}</b><small>${v ? `${duree(v.duree_s)}${v.nom ? ` · ${txt(v.nom)}` : ''}` : 'Aucune vidéo'}</small>${pastilles ? `<span class="fo-pastilles">${pastilles}</span>` : ''}`;
    return `<li class="fo-lecon ${l.masquee ? 'fo-lecon--masquee' : ''}" data-fo-lecon="${l.id}">
      ${pre ? `<button type="button" class="fo-lecon__corps" data-fo-editer="${l.id}">${corps}</button>
      <span class="fo-fleches"><button type="button" data-fo-bouger="-1" data-id="${l.id}" aria-label="Monter : ${txt(l.titre)}" ${voisine(i - 1) ? '' : 'disabled'}><i class="fas fa-arrow-up"></i></button><button type="button" data-fo-bouger="1" data-id="${l.id}" aria-label="Descendre : ${txt(l.titre)}" ${voisine(i + 1) ? '' : 'disabled'}><i class="fas fa-arrow-down"></i></button></span>`
        : `<a class="fo-lecon__corps" href="/formation?version=publie&lecon=${l.id}">${corps}</a>`}
    </li>`;
  }

  /* ══ LE PANNEAU : une leçon, un module, la publication, l'historique ═══════ */
  function ouvrirPanneau(html, { etroit } = {}) {
    fermerPanneau();
    const avant = document.activeElement;
    const d = document.createElement('div');
    d.className = 'fo-voile';
    d.innerHTML = `<div class="fo-panneau ${etroit ? 'fo-panneau--centre' : ''}" role="dialog" aria-modal="true" aria-labelledby="foTitre" tabindex="-1">${html}</div>`;
    document.body.appendChild(d);
    document.documentElement.classList.add('fo-fige');
    P = { d, avant, sale: false };
    d.querySelector('.fo-panneau').focus({ preventScroll: true });
    return d;
  }
  function fermerPanneau() {
    if (!P) return;
    const { d, avant } = P;
    P = null; d.remove(); document.documentElement.classList.remove('fo-fige');
    if (avant && avant.isConnected) avant.focus({ preventScroll: true });
  }
  /** ⛔ Une saisie pas enregistrée ne part jamais sans qu'on l'ait dit. */
  function vouloirFermer() {
    if (!P) return;
    if (!P.sale) { fermerPanneau(); return; }
    const pied = P.d.querySelector('.fo-pied');
    if (!pied || pied.querySelector('[data-fo-quitter]')) return;
    pied.dataset.avant = '1';
    pied.insertAdjacentHTML('afterbegin', '<p class="fo-garde">Tu n\'as pas enregistré.<button type="button" class="fo-petit" data-fo-quitter>Fermer quand même</button></p>');
  }
  const tete = (sur, titre) => `<header class="fo-panneau__tete"><div><span class="bo-eyebrow">${sur}</span><h2 id="foTitre">${titre}</h2></div><button type="button" class="fo-fermer" data-fo-fermer aria-label="Fermer"><i class="fas fa-xmark"></i></button></header>`;
  const champ = (nom, libelle, valeur, { lignes, max, aide } = {}) => `<label class="bo-tun-champ"><span>${libelle}</span>${lignes
    ? `<textarea data-c="${nom}" rows="${lignes}" maxlength="${max}">${txt(valeur)}</textarea>` : `<input data-c="${nom}" type="text" maxlength="${max}" value="${txt(valeur)}" autocomplete="off">`}${aide ? `<small>${aide}</small>` : ''}</label>`;

  /* ── Une leçon ── */
  let _v = null; // { video, depart } : la vidéo choisie dans le panneau
  function editerLecon(id) {
    const ou = trouver(id);
    if (!ou) return;
    const { m, l } = ou;
    const docs = l.documents || [
      ...(l.fichier && l.fichier.url ? [{ type: 'fichier', libelle: l.fichier.libelle, url: l.fichier.url }] : []),
      ...(l.lien && l.lien.url ? [{ type: 'lien', libelle: l.lien.libelle, url: l.lien.url }] : [])];
    const notes = [...(l.notes || []), ...(l.mentions || [])];
    _v = { video: l.videoPosee || null, depart: l.attente ? null : S.videos[l.videoCle || l.id] || null };
    const d = ouvrirPanneau(`
      ${tete(`Module ${txt(m.numero)}${l.bonus ? ' · Bonus' : ''}`, 'Modifier la leçon')}
      <div class="fo-corps">
        ${champ('titre', 'Titre', l.titre, { max: 160 })}
        ${champ('sousTitre', 'Sous-titre', l.sousTitre || '', { max: 200, aide: 'Facultatif. Il s\'affiche juste sous le titre.' })}
        ${champ('description', 'Description', l.description || '', { lignes: 4, max: 2000 })}
        <section class="fo-bloc"><h3>Vidéo</h3><div data-video></div>
          <label class="bo-tun-champ"><span>Lien Vimeo</span><span class="fo-ligne"><input data-lien type="url" inputmode="url" placeholder="https://vimeo.com/…" autocomplete="off"><button type="button" class="bo-btn bo-btn--fantome" data-fo-verifier>Vérifier</button></span><small>Colle l'adresse de la vidéo. Le titre et la durée se lisent tout seuls.</small></label>
        </section>
        <section class="fo-bloc"><h3>Sous la vidéo</h3>
          <div data-docs>${docs.map(ligneDoc).join('')}</div><div data-notes>${notes.map(ligneNote).join('')}</div>
          <div class="fo-ajouts"><label class="bo-btn bo-btn--fantome"><i class="fas fa-file-arrow-up"></i> PDF ou image<input type="file" data-fichier hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx"></label>
            <button type="button" class="bo-btn bo-btn--fantome" data-fo-plus="lien"><i class="fas fa-link"></i> Lien</button>
            <button type="button" class="bo-btn bo-btn--fantome" data-fo-plus="note"><i class="fas fa-note-sticky"></i> Note</button></div>
        </section>
        ${l.exercice ? `<section class="fo-bloc"><h3>Exercice</h3>
          ${champ('exTitre', 'Titre', l.exercice.titre || '', { max: 160 })}${champ('exIntro', 'Introduction', l.exercice.intro || '', { max: 400 })}
          ${champ('exEtapes', 'Étapes', (l.exercice.etapes || []).join('\n'), { lignes: 6, max: 8000, aide: 'Une étape par ligne.' })}
          ${champ('exFin', 'Phrases de fin', (l.exercice.fin || []).join('\n'), { lignes: 3, max: 4000, aide: 'Une phrase par ligne.' })}</section>` : ''}
        <label class="fo-case"><input type="checkbox" data-masquee ${l.masquee ? 'checked' : ''}><span><b>Masquer cette leçon</b><small>Elle disparaît de la formation. Ceux qui l'ont déjà vue gardent leurs points.</small></span></label>
      </div>
      <footer class="fo-pied">
        ${enAttente(`lecon:${id}`) ? '<button type="button" class="bo-btn bo-btn--fantome" data-fo-seule>Publier cette leçon</button>' : ''}
        <button type="button" class="bo-btn bo-btn--fantome" data-fo-regarder>Voir</button>
        <button type="button" class="bo-btn bo-btn--or" data-fo-enregistrer>Enregistrer</button></footer>`);
    d.dataset.lecon = id;
    afficherVideo();
  }
  const ligneDoc = (x) => `<div class="fo-doc" data-doc="${txt(JSON.stringify({ type: x.type, chemin: x.chemin, url: x.type === 'fichier' ? x.url : undefined, taille: x.taille }))}">
      <i class="fas ${x.type === 'fichier' ? 'fa-file-lines' : 'fa-link'}" aria-hidden="true"></i>
      <div><input type="text" data-libelle maxlength="120" value="${txt(x.libelle || '')}" placeholder="${x.type === 'fichier' ? 'Nom du document' : 'Texte du bouton'}" aria-label="${x.type === 'fichier' ? 'Nom du document' : 'Texte du bouton'}">
      ${x.type === 'fichier' ? `<small>${txt(String(x.chemin || x.url || '').split('/').pop().split('?')[0])}</small>` : `<input type="url" data-url inputmode="url" value="${txt(x.url || '')}" placeholder="https://…" aria-label="Adresse du lien">`}</div>
      <button type="button" class="fo-fermer" data-fo-retirer aria-label="Retirer"><i class="fas fa-trash"></i></button></div>`;
  const ligneNote = (t) => `<div class="fo-doc" data-note><i class="fas fa-note-sticky" aria-hidden="true"></i><div><textarea rows="3" maxlength="800" aria-label="Note" placeholder="Une phrase affichée sous la vidéo">${txt(t)}</textarea></div><button type="button" class="fo-fermer" data-fo-retirer aria-label="Retirer la note"><i class="fas fa-trash"></i></button></div>`;

  function afficherVideo(plus) {
    const z = P && P.d.querySelector('[data-video]');
    if (!z) return;
    const v = _v.video || _v.depart;
    z.innerHTML = `${v ? `<div class="fo-video">${plus && plus.image ? `<img src="${txt(plus.image)}" alt="">` : '<span class="fo-video__ic"><i class="fas fa-play"></i></span>'}<div><b>${txt(v.nom || `Vidéo ${v.vimeo_id}`)}</b><small>${duree(v.duree_s)}${_v.video ? ' · choisie ici' : ''}</small></div>
        ${_v.video ? `<button type="button" class="fo-petit" data-fo-video-depart>${_v.depart ? 'Remettre celle de départ' : 'Retirer'}</button>` : ''}</div>`
      : '<p class="fo-rien">Pas encore de vidéo. Les élèves lisent « Cette vidéo arrive ».</p>'}
      ${((plus && plus.alertes) || []).map((a) => `<p class="fo-alerte"><i class="fas fa-triangle-exclamation"></i> ${txt(a)}</p>`).join('')}`;
  }
  async function verifierVideo() {
    const i = P.d.querySelector('[data-lien]');
    if (!i.value.trim()) return true;
    const b = P.d.querySelector('[data-fo-verifier]'); b.disabled = true; b.textContent = 'Je regarde…';
    try {
      const r = await demander('video', { lien: i.value.trim() }, true);
      if (!r || !P) return false;
      if (!r.utilisable) { afficherVideo({ alertes: r.alertes.length ? r.alertes : ['Vimeo ne donne pas encore la durée. Réessaie dans quelques minutes.'] }); return false; }
      _v.video = r.video; i.value = ''; P.sale = true; afficherVideo(r);
      return true;
    } catch (e) { if (P) afficherVideo({ alertes: [e.message] }); return false; }
    finally { if (b.isConnected) { b.disabled = false; b.textContent = 'Vérifier'; } }
  }
  const lignes = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
  function lireChamps() {
    const q = (s) => P.d.querySelector(s);
    const c = (n) => (q(`[data-c="${n}"]`) ? q(`[data-c="${n}"]`).value : '');
    return {
      titre: c('titre'), sousTitre: c('sousTitre'), description: c('description'), video: _v.video, masquee: q('[data-masquee]').checked,
      documents: [...P.d.querySelectorAll('[data-doc]')].map((e) => { const x = JSON.parse(e.dataset.doc); return { ...x, libelle: e.querySelector('[data-libelle]').value, ...(x.type === 'lien' ? { url: e.querySelector('[data-url]').value } : {}) }; }),
      mentions: [...P.d.querySelectorAll('[data-note] textarea')].map((e) => e.value).filter((t) => t.trim()),
      exercice: q('[data-c="exTitre"]') ? { titre: c('exTitre'), intro: c('exIntro'), etapes: lignes(c('exEtapes')), fin: lignes(c('exFin')) } : false,
    };
  }
  /** @returns {boolean} vrai si la préversion contient bien ce qui est à l'écran */
  async function enregistrerLecon() {
    const id = P.d.dataset.lecon;
    // Un lien collé mais pas vérifié se vérifie tout seul : sinon il partirait sans rien dire.
    if (P.d.querySelector('[data-lien]').value.trim() && !(await verifierVideo())) { dire('Le lien Vimeo ne passe pas, regarde le message sous la vidéo.', 'error'); return false; }
    if (!P) return false;
    const r = await demander('enregistrer', { quoi: 'lecon', id, champs: lireChamps() });
    if (!r) return false;
    if (P) P.sale = false;
    rendre();
    return true;
  }
  async function deposerFichier(f) {
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) { dire('Ce fichier dépasse 25 Mo.', 'error'); return; }
    const id = P.d.dataset.lecon;
    const bouts = f.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/^(.*?)(\.[a-z0-9]+)?$/);
    const nom = (bouts[1].replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'document').slice(0, 80);
    const chemin = `${id}/${Date.now().toString(36)}-${nom}${bouts[2] || ''}`;
    dire('Le fichier part…');
    const { error } = await window.supabaseClient.storage.from('formation-documents').upload(chemin, f, { contentType: f.type || undefined, upsert: false });
    if (error) { dire(/mime/i.test(error.message) ? 'Ce type de fichier n’est pas accepté. PDF, image, Word, Excel ou PowerPoint.' : `Le fichier n’est pas parti : ${error.message}`, 'error'); return; }
    if (!P || P.d.dataset.lecon !== id) return;
    P.sale = true;
    P.d.querySelector('[data-docs]').insertAdjacentHTML('beforeend', ligneDoc({ type: 'fichier', chemin, taille: f.size, libelle: f.name.replace(/\.[^.]+$/, '') }));
    dire('Fichier reçu. Enregistre pour le garder.');
  }

  /* ── Le titre d'un module ── */
  function editerModule(cle) {
    const m = modules('preversion').find((x) => x.cle === cle);
    const d = ouvrirPanneau(`${tete(`Module ${txt(m.numero)}`, 'Modifier le module')}
      <div class="fo-corps">${champ('titre', 'Titre', m.titre, { max: 160 })}${champ('resume', 'Phrase de la carte', m.resume || '', { max: 300, aide: 'La phrase courte sur la carte du module.' })}
      ${champ('description', 'Description', m.description || '', { lignes: 5, max: 2000, aide: 'En haut de la page du module.' })}</div>
      <footer class="fo-pied"><button type="button" class="bo-btn bo-btn--or" data-fo-enregistrer-module="${cle}">Enregistrer</button></footer>`);
    d.dataset.module = cle;
  }

  /* ── Publier ── */
  let _aPublier = null;
  async function preparerPublication(cles) {
    const r = await demander('controler', cles === 'tout' ? { tout: true } : { cles });
    if (!r) return;
    _aPublier = { cles, revisions: r.revisions };
    const e = r.effet;
    ouvrirPanneau(`${tete('Publier', r.changements.length > 1 ? `${r.changements.length} modifications` : txt(r.changements[0].titre))}
      <div class="fo-corps">
        <ul class="fo-diff">${r.changements.map((c) => `<li><p class="fo-diff__t"><span>${txt(c.nom)}</span> <b>${txt(c.titre)}</b>${c.nouvelle ? ' <span class="bo-pill bo-pill--ok">Nouvelle leçon</span>' : ''}</p>
          ${c.champs.map((x) => `<dl><dt>${txt(x.nom)}</dt>${c.nouvelle ? '' : `<dd class="fo-avant"><small>Avant</small>${txt(x.avant)}</dd>`}<dd class="fo-apres"><small>${c.nouvelle ? 'Vidéo' : 'Après'}</small>${txt(x.apres)}</dd></dl>`).join('')}</li>`).join('')}</ul>
        ${r.sansVideo.length ? `<p class="fo-alerte"><i class="fas fa-triangle-exclamation"></i> Il manque encore la vidéo de ${txt(r.sansVideo.map((t) => `« ${t} »`).join(', '))}.</p>` : ''}
        <p class="fo-effet ${e.perdants ? 'fo-alerte' : ''}"><i class="fas ${e.perdants ? 'fa-triangle-exclamation' : 'fa-shield-halved'}"></i> ${e.perdants ? `${pluriel(e.perdants, 'élève perdrait', 'élèves perdraient')} des points. La publication est bloquée.` : `Aucun élève ne perd de points, vérifié sur ${e.eleves}.`}</p>
      </div>
      <footer class="fo-pied"><button type="button" class="bo-btn bo-btn--fantome" data-fo-fermer>Pas maintenant</button><button type="button" class="bo-btn bo-btn--or" data-fo-confirmer ${e.perdants ? 'disabled' : ''}>Publier pour tous les élèves</button></footer>`);
  }

  /* ── Les versions d'avant ── */
  function historique() {
    ouvrirPanneau(`${tete('Formation', 'Versions d\'avant')}
      <div class="fo-corps"><p class="fo-rien">Revenir en arrière change tout de suite ce que voient les élèves. Ta préversion reste comme elle est.</p>
      <ol class="fo-versions">${S.versions.map((v, i) => `<li><div><b>${quand(v.publie_le)}</b><small>${txt(v.auteur)}</small><ul>${(v.resume || []).slice(0, 4).map((x) => `<li>${txt(x)}</li>`).join('')}${(v.resume || []).length > 4 ? `<li>et ${v.resume.length - 4} de plus</li>` : ''}</ul></div>
        ${i ? `<button type="button" class="bo-btn bo-btn--fantome" data-fo-revenir="${v.id}">Revenir à celle-ci</button>` : '<span class="bo-pill bo-pill--ok">En ce moment</span>'}</li>`).join('')}</ol></div>`);
  }

  /* ══ LES GESTES ════════════════════════════════════════════════════════════ */
  async function bouger(id, sens) {
    const { m } = trouver(id);
    const ids = m.lecons.map((l) => l.id);
    const i = ids.indexOf(id); const j = i + sens;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    if (await demander('enregistrer', { quoi: 'ordre', module: m.cle, ids })) {
      rendre();
      const b = zone.querySelector(`[data-fo-bouger="${sens}"][data-id="${id}"]`);
      if (b && !b.disabled) b.focus(); else { const c = zone.querySelector(`[data-fo-editer="${id}"]`); if (c) c.focus(); }
    }
  }
  document.addEventListener('click', async (e) => {
    if (!S) return;
    if (P && e.target === P.d) { vouloirFermer(); return; }
    const b = e.target.closest('button, a');
    if (!b || !(zone.contains(b) || (P && P.d.contains(b)))) return;
    const a = b.dataset;
    if (a.foVue) { _vue = a.foVue; rendre(); } else if (a.foOuvrir) {
      if (_ouverts.has(a.foOuvrir)) _ouverts.delete(a.foOuvrir); else _ouverts.add(a.foOuvrir);
      rendre(); const t = zone.querySelector(`[data-fo-ouvrir="${a.foOuvrir}"]`); if (t) t.focus({ preventScroll: true });
    } else if (a.foEditer) editerLecon(a.foEditer);
    else if (a.foModuleEditer) editerModule(a.foModuleEditer);
    else if (a.foBouger) bouger(a.id, Number(a.foBouger));
    else if (a.foAller) {
      const c = enAttente(a.foAller); if (!c) return;
      _ouverts.add(c.module); rendre();
      if (c.lecon) editerLecon(c.lecon); else if (a.foAller.startsWith('module')) editerModule(c.module); else zone.querySelector(`[data-fo-module="${c.module}"]`).scrollIntoView({ block: 'start' });
    } else if (a.foAnnuler) { if (await demander('annuler', { cle: a.foAnnuler })) { rendre(); dire('Annulé. La préversion est revenue à la version publiée pour ce point.'); } } else if (a.foAjouter) {
      const r = await demander('ajouter', { module: a.foAjouter });
      if (r) { _ouverts.add(a.foAjouter); rendre(); editerLecon(r.lecon); P.d.querySelector('[data-c="titre"]').select(); }
    } else if (a.foPublier) preparerPublication(a.foPublier);
    else if ('foHistorique' in a) historique();
    else if ('foFermer' in a) vouloirFermer();
    else if ('foQuitter' in a) fermerPanneau();
    else if ('foVerifier' in a) verifierVideo();
    else if ('foVideoDepart' in a) { _v.video = null; P.sale = true; afficherVideo(); } else if ('foRetirer' in a) { b.closest('.fo-doc').remove(); P.sale = true; } else if (a.foPlus) {
      P.d.querySelector(a.foPlus === 'note' ? '[data-notes]' : '[data-docs]').insertAdjacentHTML('beforeend', a.foPlus === 'note' ? ligneNote('') : ligneDoc({ type: 'lien' }));
      P.sale = true; [...P.d.querySelectorAll(a.foPlus === 'note' ? '[data-note] textarea' : '[data-libelle]')].pop().focus();
    } else if ('foEnregistrer' in a) { if (await enregistrerLecon()) { fermerPanneau(); dire('Enregistré dans la préversion. Les élèves ne voient rien tant que tu ne publies pas.'); } } else if ('foSeule' in a) {
      const id = P.d.dataset.lecon; if (P.sale && !(await enregistrerLecon())) return;
      if (enAttente(`lecon:${id}`)) preparerPublication([`lecon:${id}`]); else { fermerPanneau(); dire('Cette leçon est déjà identique à la version publiée.'); }
    } else if ('foRegarder' in a) {
      const id = P.d.dataset.lecon; if (P.sale && !(await enregistrerLecon())) return;
      const l = trouver(id).l; if (l.masquee) { dire('Cette leçon est masquée, un élève ne la voit pas.', 'error'); return; }
      location.href = `/formation?version=preversion&lecon=${id}`;
    } else if (a.foEnregistrerModule) {
      const c = (n) => P.d.querySelector(`[data-c="${n}"]`).value;
      if (await demander('enregistrer', { quoi: 'module', module: a.foEnregistrerModule, champs: { titre: c('titre'), description: c('description'), resume: c('resume') } })) { P.sale = false; fermerPanneau(); rendre(); dire('Enregistré dans la préversion.'); }
    } else if ('foConfirmer' in a) {
      const r = await demander('publier', { ...(_aPublier.cles === 'tout' ? { tout: true } : { cles: _aPublier.cles }), revisions: _aPublier.revisions });
      if (r) { fermerPanneau(); rendre(); dire(r.publies > 1 ? `${r.publies} modifications publiées.` : 'C’est publié.'); }
    } else if (a.foRevenir) {
      // Deux temps : le même bouton demande confirmation avant de changer ce que voient les élèves.
      if (!b.dataset.sur) { P.d.querySelectorAll('[data-sur]').forEach((x) => { delete x.dataset.sur; x.textContent = 'Revenir à celle-ci'; x.classList.remove('bo-btn--or'); }); b.dataset.sur = '1'; b.textContent = 'Oui, pour tous les élèves'; b.classList.add('bo-btn--or'); return; }
      if (await demander('revenir', { version: Number(a.foRevenir) })) { fermerPanneau(); rendre(); dire('C’est revenu. Les élèves voient cette version.'); }
    }
  });
  document.addEventListener('input', (e) => { if (P && P.d.contains(e.target) && !e.target.matches('[data-lien]')) P.sale = true; });
  document.addEventListener('change', (e) => { if (P && e.target.matches('[data-fichier]')) { deposerFichier(e.target.files[0]); e.target.value = ''; } });
  document.addEventListener('paste', (e) => { if (P && e.target.matches && e.target.matches('[data-lien]')) setTimeout(() => { if (/vimeo\.com\/.*\d{5}/.test(e.target.value)) verifierVideo(); }, 0); });
  document.addEventListener('keydown', (e) => {
    if (!P) return;
    if (e.key === 'Escape') { vouloirFermer(); return; }
    if (e.key === 'Enter' && e.target.matches('[data-lien]')) { e.preventDefault(); verifierVideo(); return; }
    if (e.key !== 'Tab') return;
    const f = [...P.d.querySelectorAll('button:not(:disabled), input:not([hidden]), textarea, a[href]')].filter((x) => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === P.d.firstElementChild)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  window.addEventListener('beforeunload', (e) => { if (P && P.sale) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('hashchange', fermerPanneau);

  window.BoFormations = {
    async charger(z, outils) {
      zone = z; BO = outils.BO; dire = outils.dire;
      if (!D() || !D().composer) throw new Error('fichier de la formation trop ancien, recharge la page');
      const r = await BO('formation', { sous_action: 'lire' });
      S = r; D().appliquer(r.publie.reglages);
      rendre();
    },
  };
})();
