/* LES VUES DE SALON DE LA COMMUNAUTÉ (02/12/2026), reprises de la maquette
 * maquettes/app-communaute-ordinateur.html (27/11), salon par salon.
 *
 * Chaque vue rend un objet lu par communaute.js (rendreSalon) :
 *   action      bouton à droite du titre (« Poser une question », « Soumettre une position »…)
 *   avant       bloc au-dessus du fil (règles épinglées, semaine des lives, boîte à question…)
 *   corps       remplace le fil (grilles : FAQ, pièges, bibliothèque, présentations, podiums)
 *   options(m)  décor d un message du fil (statut, position jointe, résultat en R…)
 *   composer    'bas' (discussion) | 'replie' (publication des coachs) | 'aucun'
 *   aide, placeholder, publier, videAide, hautDePage, sansEpingles
 * Les données lentes (semaine des lives, podiums, « lu par », lien d ambassadeur) se posent
 * APRÈS le rendu, dans brancher(), sans bloquer l ouverture du salon.
 *
 * Inspirations : Discord (salons, fils), Linear (onglets soulignés, statuts en pastilles),
 * Circle et Skool (galerie de présentations, classement d implication), Stripe Docs (FAQ en
 * accordéon avec recherche).
 * ⛔ Aucun classement sur les gains : les podiums mesurent la discipline et l implication.
 */
(function () {
  'use strict';
  const PARIS = 'Europe/Paris';
  const RISQUE = 'Résultats passés, non représentatifs des résultats futurs. Le trading comporte un risque de perte en capital.';
  const lignes = (t) => String(t || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const premiere = (t) => lignes(t)[0] || '';
  const reste = (t) => lignes(t).slice(1).join('\n');
  const jourLong = (iso) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PARIS });
  const heure = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS }).replace(':', 'h');
  const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  /** Le premier résultat en R écrit dans un texte (« +2,1 R », « -1R »). */
  const resultatR = (t) => { const m = String(t || '').match(/([+\-−]\s?\d+(?:[.,]\d+)?)\s?R\b/); if (!m) return null; return parseFloat(m[1].replace('−', '-').replace(/\s/g, '').replace(',', '.')); };
  const pastilleR = (v, ou) => (v == null ? '' : `<span class="cs-r ${v > 0 ? 'est-pos' : v < 0 ? 'est-neg' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} R</span>`);

  const VUES = {
    /* ── 📌 ANNONCES : les règles épinglées en tête, chaque annonce en carte de coach ── */
    annonces(s, o, visibles) {
      const { S, esc, texte } = o;
      const lu = S.luAvant ? new Date(S.luAvant) : null;
      const regles = S.messages.filter((m) => m.epingle && !m.supprime);
      return {
        sansEpingles: true,
        avant: S.onglet === 'tous' && regles.length ? regles.map((m) => {
          const l = lignes(m.contenu);
          const liste = l.slice(1).filter((x) => /^(\d+[.)]|[-•])\s*/.test(x));
          return `<section class="cs-pin"><div class="cs-pin__t">📌 Épinglé · ${esc(l[0] || '')}</div>
            ${liste.length ? `<ol class="cs-regles">${liste.map((x) => `<li>${esc(x.replace(/^(\d+[.)]|[-•])\s*/, ''))}</li>`).join('')}</ol>` : `<div class="cs-pin__texte">${texte(l.slice(1).join('\n'))}</div>`}
            <div class="cs-pin__pied">${esc(m.auteur_nom)} · ${esc(o.quand(m.created_at))}${S.coach ? ` · <button type="button" data-cm-epingler="${esc(m.id)}">Désépingler</button>` : ''}</div></section>`;
        }).join('') : '',
        options: (m) => ({
          classe: 'cs-post-coach',
          badge: m.user_id !== S.moi && (!lu || new Date(m.created_at) > lu) ? '<span class="cs-pill cs-pill--or">Nouveau</span>' : '',
          apres: `<div class="cs-lu" data-cs-lu="${esc(m.id)}"></div>`,
        }),
        composer: 'replie', publier: 'Publier une annonce',
        aide: 'Une annonce = un message. Épingle les règles pour qu’elles restent en tête du salon.',
      };
    },

    /* ── 📅 PLANNING : le live en cours, la semaine des lives (planning des coachs), les rendez-vous ── */
    planning(s, o) {
      return {
        avant: S0(o).onglet === 'tous' || S0(o).onglet === 'lives' ? '<div data-cs-semaine><p class="cm-attente">Chargement de la semaine…</p></div>' : '',
        corps: S0(o).onglet === 'lives' ? '' : null,
        composer: 'replie', publier: 'Ajouter un rendez-vous',
        aide: 'Un rendez-vous par message : la date et l’heure en première ligne, puis le détail.',
        options: (m) => ({ classe: 'cs-evt' }),
        hautDePage: true,
      };
    },

    /* ── 💡 FAQ : recherche + accordéon (1re ligne = la question, le reste = la réponse) ── */
    faq(s, o, visibles) {
      const { esc, texte, S } = o;
      return {
        sansEpingles: true, hautDePage: true,
        corps: `<label class="cs-cherche"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" data-cs-faq-cherche placeholder="Cherche une réponse…" aria-label="Chercher dans la FAQ"></label>
          ${visibles.length ? `<div class="cs-faq">${visibles.map((m) => `
            <details class="cs-fq" id="cm-m-${esc(m.id)}" data-cs-faq-texte="${esc(String(m.contenu).toLowerCase())}">
              <summary>${esc(premiere(m.contenu))}</summary>
              <div class="cs-fq__r">${texte(reste(m.contenu))}</div>
              <div class="cs-fq__s">${esc(m.auteur_nom)} · ${esc(o.quand(m.created_at))}${S.coach || m.user_id === S.moi ? ` · <button type="button" data-cm-modifier="${esc(m.id)}">Modifier</button> · <button type="button" data-cm-supprimer="${esc(m.id)}">Supprimer</button>` : ''}</div>
            </details>`).join('')}</div><p class="cs-faq__rien" data-cs-faq-rien hidden>Pas de réponse à ce mot pour l’instant. Pose ta question dans ❓ Questions.</p>`
            : '<div class="cm-vide cm-vide--grand"><span>💡</span><b>La FAQ se remplit avec les meilleures réponses des coachs.</b><small>Une question qui revient ? Pose-la dans ❓ Questions.</small></div>'}`,
        composer: 'replie', publier: 'Ajouter une réponse à la FAQ',
        aide: '<b>1re ligne</b> : la question. <b>Ensuite</b> : la réponse. Choisis la rubrique.',
      };
    },

    /* ── 📈 RÉSULTATS DES SÉANCES : un fil par séance, résultat en R mis en avant ── */
    resultats(s, o) {
      const { esc } = o;
      return {
        options: (m) => {
          const r = resultatR(m.contenu);
          const ong = (o.ongletsDe(s).find((x) => x.id === m.onglet) || {});
          return {
            classe: 'cs-seance',
            decor: `<div class="cs-seance__tete"><span class="cs-pill">${esc(ong.icone || '📈')} ${esc(ong.nom || 'Séance')} · ${esc(capital(jourLong(m.created_at)))}</span>${pastilleR(r)}${/no trade/i.test(m.contenu) && r == null ? '<span class="cs-pill">No trade</span>' : ''}</div>`,
          };
        },
        composer: 'replie', publier: 'Publier une séance',
        aide: 'Exemple : « Open US · jeudi » puis « Trade 1 : +2,1 R, 2e touche du VWAP » puis « Bilan : … ». Le résultat en R est repris automatiquement.',
      };
    },

    /* ── 🎯 POSITIONS À CORRIGER : la position jointe depuis le journal + statut ── */
    positions(s, o) {
      const { esc, S } = o;
      return {
        action: '<button type="button" class="cs-btn-g" data-cs-soumettre>Soumettre une position</button>',
        avant: '<div data-cs-picker hidden></div>',
        options: (m) => {
          const p = m.piece || null;
          const corrige = o.resolu(m);
          return {
            badge: corrige ? '<span class="cs-pill cs-pill--ok">Corrigée</span>' : '<span class="cs-pill cs-pill--or">À corriger</span>',
            apres: p ? `<div class="cs-share"><div class="cs-share__h">📓 Position partagée depuis le journal</div>
              <div class="cs-share__b"><b>${esc([p.symbole, p.sens, p.heure].filter(Boolean).join(' · '))}</b>
                ${p.methode ? '<span class="cs-tag cs-tag--meth">Méthode</span>' : p.hors_methode ? '<span class="cs-tag">Hors méthode</span>' : ''}
                ${p.r != null ? pastilleR(p.r) : ''}${p.setup ? `<span class="cs-sourd">${esc(p.setup)}</span>` : ''}<span class="cs-sourd">${esc(p.date || '')}</span></div></div>` : '',
          };
        },
        composer: 'aucun',
        videAide: 'Ouvre un trade de ton journal avec « Soumettre une position » : un coach le corrige, tout le monde apprend.',
      };
    },

    /* ── ❓ QUESTIONS : la boîte à question en haut, avec les réponses déjà dans la FAQ ── */
    questions(s, o) {
      const { esc, S } = o;
      return {
        avant: S.onglet === 'tous' || S.onglet === 'sans' || S.onglet === 'miennes' ? `<section class="cs-ask">
          <textarea data-cs-question rows="2" maxlength="4000" placeholder="Pose ta question : sois précis (contexte, capture, ce que tu as essayé)…" aria-label="Ta question"></textarea>
          <div class="cs-ask__sugg" data-cs-sugg hidden></div>
          <div class="cs-ask__pied"><span class="cs-sourd">Une question = un fil. Les meilleures réponses rejoignent la FAQ.</span><button type="button" class="cs-btn-g" data-cs-poser>Poser la question</button></div>
          <p class="cm-composer__erreur" data-cs-erreur hidden></p></section>` : '',
        options: (m) => ({
          badge: o.resolu(m) ? '<span class="cs-pill cs-pill--ok">Résolu</span>' : '<span class="cs-pill">Sans réponse</span>',
          actions: S.coach && o.resolu(m) ? `<button type="button" data-cs-vers-faq="${esc(m.id)}">★ Ajouter à la FAQ</button>` : '',
        }),
        composer: 'aucun',
      };
    },

    /* ── 🧠 MENTAL : le texte de la semaine de Nadir en tête, puis les échanges ── */
    mental(s, o) {
      const { esc, texte, S } = o;
      const txt = S.messages.filter((m) => m.onglet === 'textes' && !m.supprime).slice(-1)[0];
      return {
        avant: txt && (S.onglet === 'tous' || S.onglet === 'semaine') ? `<section class="cs-psy">
          <div class="cs-k">Le texte de la semaine · ${esc(txt.auteur_nom)}</div>
          <div class="cs-psy__t">${esc(premiere(txt.contenu))}</div>
          <div class="cs-psy__fr">${texte(reste(txt.contenu).slice(0, 320))}${reste(txt.contenu).length > 320 ? '…' : ''}</div>
          <button type="button" class="cs-btn-l" data-cm-cible="${esc(txt.id)}">Lire et répondre</button></section>` : '',
      };
    },

    /* ── ⚠️ PIÈGES À ÉVITER : une carte par piège, numérotée, avec « le réflexe » ── */
    pieges(s, o, visibles) {
      const { esc, texte, S } = o;
      return {
        hautDePage: true, sansEpingles: true,
        corps: visibles.length ? `<div class="cs-pg">${visibles.slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).map((m, i) => {
          const l = lignes(m.contenu); const reflexe = l.find((x) => /^le réflexe/i.test(x));
          const corps = l.slice(1).filter((x) => x !== reflexe).join('\n');
          return `<article class="cs-pgc" id="cm-m-${esc(m.id)}"><div class="cs-pgc__n">${String(i + 1).padStart(2, '0')}</div><div class="cs-pgc__t">${esc(l[0] || '')}</div>
            ${corps ? `<p>${texte(corps)}</p>` : ''}${reflexe ? `<div class="cs-pgc__s">${esc(reflexe)}</div>` : ''}
            ${S.coach ? `<div class="cs-pgc__a"><button type="button" data-cm-modifier="${esc(m.id)}">Modifier</button><button type="button" data-cm-supprimer="${esc(m.id)}">Supprimer</button></div>` : ''}</article>`;
        }).join('')}</div>` : null,
        composer: 'replie', publier: 'Ajouter un piège',
        aide: '<b>1re ligne</b> : le piège. Puis l’explication. Puis une ligne « Le réflexe : … ».',
      };
    },

    /* ── 🏆 PODIUMS : calculés en base, chaque semaine, discipline et implication ── */
    podiums(s, o) {
      return {
        avant: '<div data-cs-podiums><p class="cm-attente">Calcul des podiums…</p></div>',
        hautDePage: true, composer: 'replie', publier: 'Publier un mot sur la semaine',
      };
    },

    /* ── 🎉 SUCCÈS ET TÉMOIGNAGES ── */
    succes(s, o) {
      const { esc } = o;
      const ic = { evaluations: '✅', payouts: '💸', temoignages: '💬' };
      return {
        action: '<button type="button" class="cs-btn-g" data-cs-partager-succes>Partager mon succès</button>',
        options: (m) => ({ classe: 'cs-succ', badge: m.onglet ? `<span class="cs-pill">${ic[m.onglet] || '🎉'} ${esc((o.ongletsDe(s).find((x) => x.id === m.onglet) || {}).nom || '')}</span>` : '' }),
        placeholder: 'Raconte l’étape franchie : évaluation validée, payout, ce qui a fait la différence… Le montant n’est pas obligatoire.',
        aide: 'Choisis la rubrique. Tu peux taire les montants : c’est l’étape qui compte.',
      };
    },

    /* ── 📚 BIBLIOTHÈQUE : des cartes, un lien par ressource ── */
    bibliotheque(s, o, visibles) {
      const { esc, texte, S } = o;
      const ic = { reels: '🎬', indicateur: '📈', livres: '📖', archives: '🗂️' };
      return {
        hautDePage: true, sansEpingles: true,
        corps: visibles.length ? `<div class="cs-lib">${visibles.slice().reverse().map((m) => {
          const lien = (String(m.contenu).match(/https?:\/\/\S+/) || [])[0];
          const desc = reste(m.contenu).replace(/https?:\/\/\S+/g, '').trim();
          return `<article class="cs-li" id="cm-m-${esc(m.id)}"><div class="cs-li__i">${ic[m.onglet] || '📄'}</div><div class="cs-li__t">${esc(premiere(m.contenu).replace(/https?:\/\/\S+/g, ''))}</div>
            ${desc ? `<div class="cs-li__s">${texte(desc.slice(0, 160))}</div>` : ''}
            <div class="cs-li__a">${lien ? `<a class="cs-btn-l" href="${esc(lien)}" target="_blank" rel="noopener noreferrer">Ouvrir</a>` : ''}${S.coach ? `<button type="button" data-cm-supprimer="${esc(m.id)}">Supprimer</button>` : ''}</div></article>`;
        }).join('')}</div>` : null,
        composer: 'replie', publier: 'Ajouter une ressource',
        aide: '<b>1re ligne</b> : le titre. Puis une phrase et le lien. Choisis la rubrique.',
      };
    },

    /* ── 👋 PRÉSENTATIONS : la galerie, avec la photo du profil ── */
    presentations(s, o, visibles) {
      const { esc, texte, S } = o;
      const av = (m) => (window.T360Profil ? window.T360Profil.avatar(m.user_id, m.auteur_nom, 'cs-pr__ph') : `<span class="cs-pr__ph">${esc(o.initiales(m.auteur_nom))}</span>`);
      return {
        hautDePage: true,
        corps: visibles.length ? `<div class="cs-gal">${visibles.slice().reverse().map((m) => `
          <article class="cs-pr" id="cm-m-${esc(m.id)}">${av(m)}
            <div class="cs-pr__b"><b>${esc(m.auteur_nom)}</b>${m.auteur_role === 'coach' ? ' <em class="cm-coach">Coach</em>' : ''}<span class="cs-sourd">${esc(o.quand(m.created_at))}</span>
              <p>${texte(String(m.contenu).slice(0, 360))}${String(m.contenu).length > 360 ? '…' : ''}</p>
              <div class="cs-pr__a"><button type="button" data-cm-repondre="${esc(m.id)}">👋 Souhaiter la bienvenue${(S.reponses[m.id] || []).length ? ' · ' + S.reponses[m.id].length : ''}</button>${m.user_id === S.moi ? `<button type="button" data-cm-modifier="${esc(m.id)}">Modifier</button>` : ''}</div>
            </div></article>`).join('')}</div>` : null,
        placeholder: 'Présente-toi : qui tu es, d’où tu pars en trading, ton objectif avec Trader 360.',
        aide: 'Ta photo de profil s’affiche sur ta carte (rond en haut à droite pour la changer).',
      };
    },

    /* ── 🤝 AMBASSADEURS : ton lien en tête ── */
    ambassadeurs() { return { avant: '<div data-cs-ambassadeur></div>' }; },

    /* ── 🛍️ BOUTIQUE : les produits publiés (repris du Discord), sans prix inventé ── */
    boutique(s, o, visibles) {
      const { esc, texte, S } = o;
      return {
        hautDePage: true, sansEpingles: true, composer: 'replie', publier: 'Ajouter un produit',
        aide: '<b>1re ligne</b> : le nom du produit. Puis la description, le prix et le lien.',
        corps: visibles.length ? `<div class="cs-shop">${visibles.slice().reverse().map((m) => {
          const img = m.piece && m.piece.images && m.piece.images[0];
          const lien = (String(m.contenu).match(/https?:\/\/\S+/) || [])[0];
          return `<article class="cs-prod" id="cm-m-${esc(m.id)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : '<div class="cs-prod__vide">🛍️</div>'}
            <div class="cs-prod__b"><b>${esc(premiere(m.contenu))}</b><p>${texte(reste(m.contenu).replace(/https?:\/\/\S+/g, '').slice(0, 220))}</p>
            ${lien ? `<a class="cs-btn-l" href="${esc(lien)}" target="_blank" rel="noopener noreferrer">Voir le produit</a>` : ''}${S.coach ? ` <button type="button" class="cs-lien-sourd" data-cm-supprimer="${esc(m.id)}">Supprimer</button>` : ''}</div></article>`;
        }).join('')}</div>`
          : '<div class="cm-vide cm-vide--grand"><span>🛍️</span><b>La boutique Trader 360 arrive.</b><small>Les produits et leurs prix seront publiés ici par l’équipe.</small></div>',
      };
    },
  };
  const S0 = (o) => o.S;

  /* ══ LES DONNÉES POSÉES APRÈS LE RENDU ══════════════════════════════════════ */
  async function brancher(centre, s, o) {
    const { S, esc, sb } = o;
    const c = sb();

    // « Lu par N membres » sous les annonces
    const lus = [...centre.querySelectorAll('[data-cs-lu]')];
    if (lus.length) {
      const { data } = await c.rpc('communaute_lus', { ids: lus.map((x) => x.dataset.csLu) });
      (data || []).forEach((r) => { const x = centre.querySelector(`[data-cs-lu="${r.message_id}"]`); if (x && r.lecteurs) x.textContent = `Lu par ${r.lecteurs} membre${r.lecteurs > 1 ? 's' : ''}`; });
    }

    // La semaine des lives (planning des coachs)
    const sem = centre.querySelector('[data-cs-semaine]');
    if (sem) {
      const auj = new Date().toLocaleDateString('sv-SE', { timeZone: PARIS });
      const d0 = new Date(auj + 'T12:00:00Z'); const jd = d0.getUTCDay();
      const lun = new Date(d0); lun.setUTCDate(d0.getUTCDate() + (jd === 0 ? 1 : jd === 6 ? 2 : 1 - jd));
      const jours = [0, 1, 2, 3, 4].map((i) => { const x = new Date(lun); x.setUTCDate(lun.getUTCDate() + i); return x.toISOString().slice(0, 10); });
      const { data } = await c.from('planning_creneaux').select('id, debut, fin, type, titre, animateur').gte('debut', jours[0] + 'T00:00:00Z').lt('debut', new Date(Date.parse(jours[4] + 'T00:00:00Z') + 2 * 86400000).toISOString()).order('debut');
      const cr = data || [];
      const nom = { live: 'Live', coaching: 'Coaching', webinaire: 'Webinaire', evenement: 'Événement' };
      const maintenant = Date.now();
      const enCours = cr.find((x) => new Date(x.debut) <= maintenant && new Date(x.fin) > maintenant);
      const jourDe = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: PARIS });
      sem.innerHTML = `${enCours ? `<section class="cs-live-now"><span class="ac-pulse cs-pulse"></span><div class="cs-x"><b>${esc(nom[enCours.type] || 'Live')} en cours${enCours.animateur ? ' · ' + esc(enCours.animateur) : ''}</b><span class="cs-sourd">jusqu’à ${heure(enCours.fin)}</span></div><button type="button" class="cs-btn-g" data-cs-rejoindre>Rejoindre</button></section>` : ''}
        <div class="cs-wk">${jours.map((j) => {
          const items = cr.filter((x) => jourDe(x.debut) === j);
          return `<div class="cs-day ${j === auj ? 'est-auj' : ''}"><div class="cs-dd">${esc(capital(new Date(j + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace('.', '')))}</div>
            ${items.length ? items.map((x) => `<div class="cs-ev ${/manu|emmanuel/i.test(x.animateur || '') ? 'est-gris' : 'est-or'}"><b>${heure(x.debut)}</b> ${esc(nom[x.type] || 'Live')}${x.animateur ? ' · ' + esc(x.animateur) : ''}${x.titre ? `<small>${esc(x.titre)}</small>` : ''}
              ${new Date(x.debut) > maintenant ? `<button type="button" class="cs-rappel" data-cs-ics="${esc(x.debut)}" data-fin="${esc(x.fin)}" data-titre="${esc((nom[x.type] || 'Live') + (x.animateur ? ' · ' + x.animateur : '') + ' · Trader 360')}">Me rappeler</button>` : ''}</div>`).join('') : '<div class="cs-ev cs-ev--vide">—</div>'}</div>`;
        }).join('')}</div>
        <p class="cs-sourd cs-wk__pied">Heure de Paris · le planning complet est aussi sur ton Accueil.</p>`;
    }

    // Les podiums
    const pod = centre.querySelector('[data-cs-podiums]');
    if (pod) {
      const passees = S.onglet === 'passees';
      const typ = S.onglet === 'discipline' ? 'discipline' : 'implication';
      if (passees) {
        const sem = await Promise.all([1, 2, 3, 4].map((k) => c.rpc('podium_semaine', { decalage: k })));
        pod.innerHTML = `<section class="cs-card"><div class="cs-card__h">Semaines passées</div>${sem.map((r) => r.data).filter(Boolean).map((d) => `
          <div class="cs-row"><span class="cs-sourd cs-row__d">${fmtSem(d)}</span><div class="cs-x">${['discipline', 'implication'].map((k) => `<div><span class="cs-sourd">${k === 'discipline' ? 'Discipline' : 'Implication'} :</span> ${(d[k] || []).map((x, i) => ['🥇', '🥈', '🥉'][i] + ' ' + esc(x.nom)).join(' · ') || '—'}</div>`).join('')}</div></div>`).join('')}</section>`;
      } else {
        const { data: d, error } = await c.rpc('podium_semaine', { decalage: 0 });
        if (error || !d) { pod.innerHTML = '<p class="cm-vide">Les podiums n’ont pas pu être calculés.</p>'; return; }
        const liste = d[typ] || [];
        const ordre = [liste[1], liste[0], liste[2]];
        const moi = d.moi;
        const rang = moi && moi['rang_' + typ];
        pod.innerHTML = `<section class="cs-podium"><div class="cs-podium__t">${typ === 'discipline' ? '🎯 Podium discipline' : '🏆 Podium de la semaine'} · ${fmtSem(d)}</div>
          ${liste.length ? `<div class="cs-pd">${ordre.map((x, i) => x ? `<div class="${i === 1 ? 'est-premier' : ''}"><span class="cs-pl">${['2', '1', '3'][i]}</span><span class="cs-pd__av">${esc(o.initiales(x.nom))}</span><b>${esc(x.nom)}${x.moi ? ' (toi)' : ''}</b><small>${esc(x.detail)}</small></div>` : '<div class="est-vide"></div>').join('')}</div>`
            : '<p class="cs-sourd">Personne n’est encore classé cette semaine : le podium se remplit au fil des jours.</p>'}
          <p class="cs-sourd cs-podium__s">${typ === 'discipline' ? 'Jours de journal remplis et checklists validées, du lundi au vendredi.' : 'Lives suivis (au moins 5 min), réponses données dans la communauté, positions soumises.'} Jamais les gains.</p></section>
          ${moi ? `<section class="cs-card cs-moi"><div class="cs-x"><div class="cs-card__h">Ta place cette semaine</div>
            <div class="cs-sourd">${rang ? `${rang}${rang === 1 ? 'er' : 'e'} sur ${moi.participants}` : 'Pas encore classé'} · journal ${moi.journal}/5 · checklist ${moi.checklist}/5 · ${moi.lives} live${moi.lives > 1 ? 's' : ''} suivi${moi.lives > 1 ? 's' : ''}</div></div>
            <button type="button" class="cs-btn-l" data-cm-quitter-vers="checklist">Ma checklist du jour</button></section>` : ''}`;
      }
    }

    // L ambassadeur : son lien
    const amb = centre.querySelector('[data-cs-ambassadeur]');
    if (amb) {
      try {
        const { data } = await c.auth.getSession();
        const jeton = data && data.session && data.session.access_token;
        const r = await fetch('/api/coach/membres', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ action: 'mon_affiliation' }) });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.motif || r.status);
        const a = j.resultat;
        amb.innerHTML = a && a.actif && a.lien ? `<section class="cs-amb"><div><div class="cs-lab">Ton lien</div><div class="cs-val">${esc(String(a.lien).replace(/^https?:\/\//, ''))}</div></div>
          <div><div class="cs-lab">Ouvertures</div><div class="cs-val">${a.clics || 0}</div></div><div><div class="cs-lab">Candidatures</div><div class="cs-val">${a.candidatures || 0}</div></div>
          <button type="button" class="cs-btn-l" data-cs-copier="${esc(a.lien)}">Copier le lien</button>
          <p class="cs-sourd cs-amb__p"><b>20 %</b> de commission sur le prix HT de la formation, à chaque personne qui s’inscrit grâce à ton lien.</p></section>` : '';
      } catch (e) { amb.innerHTML = ''; }
    }

    // FAQ : la recherche
    const fq = centre.querySelector('[data-cs-faq-cherche]');
    if (fq) fq.addEventListener('input', () => {
      const mots = fq.value.toLowerCase().split(/\s+/).filter((x) => x.length > 1);
      let n = 0;
      centre.querySelectorAll('[data-cs-faq-texte]').forEach((d) => {
        const ok = !mots.length || mots.every((w) => d.dataset.csFaqTexte.includes(w));
        d.hidden = !ok; if (ok) n++;
        if (mots.length && ok) d.open = true;
      });
      const rien = centre.querySelector('[data-cs-faq-rien]'); if (rien) rien.hidden = n > 0;
    });

    // Questions : suggestions de la FAQ pendant la frappe, puis envoi
    const q = centre.querySelector('[data-cs-question]');
    if (q) {
      let faqTout = null, att = null;
      q.addEventListener('input', () => {
        q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 220) + 'px';
        clearTimeout(att);
        att = setTimeout(async () => {
          const mots = q.value.toLowerCase().split(/[\s,.?!']+/).filter((x) => x.length > 3);
          const box = centre.querySelector('[data-cs-sugg]');
          if (mots.length < 2) { box.hidden = true; return; }
          if (!faqTout) { const { data } = await c.from('communaute_messages').select('id, contenu').eq('salon_id', 'faq').is('parent_id', null).eq('supprime', false).limit(200); faqTout = data || []; }
          const notes = faqTout.map((m) => ({ m, n: mots.filter((w) => String(m.contenu).toLowerCase().includes(w)).length })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, 3);
          box.hidden = !notes.length;
          box.innerHTML = notes.length ? `<div class="cs-sugg__t">Déjà répondu dans la FAQ</div>${notes.map((x) => `<button type="button" class="cs-sugg__r" data-cm-aller="faq" data-cm-cible="${esc(x.m.id)}">💡 ${esc(premiere(x.m.contenu))}</button>`).join('')}` : '';
        }, 300);
      });
      centre.querySelector('[data-cs-poser]').addEventListener('click', async () => {
        const contenu = q.value.trim(); if (!contenu) return q.focus();
        const err = centre.querySelector('[data-cs-erreur]');
        const { error } = await c.from('communaute_messages').insert({ salon_id: 'questions', contenu });
        if (error) { err.textContent = 'Question non envoyée : ' + error.message; err.hidden = false; return; }
        o.recharger();
      });
    }

    // Questions → FAQ (coach) : la question + la dernière réponse de coach
    centre.querySelectorAll('[data-cs-vers-faq]').forEach((b) => b.addEventListener('click', async () => {
      const m = S.messages.find((x) => x.id === b.dataset.csVersFaq); if (!m) return;
      const rep = (S.reponses[m.id] || []).filter((r) => r.auteur_role === 'coach' && !r.supprime).pop();
      const faqS = S.salons.find((x) => x.id === 'faq');
      const cats = (faqS && faqS.onglets || []).filter((x) => x.type !== 'statut');
      const choix = prompt(`Rubrique de la FAQ (${cats.map((x) => x.id).join(', ')}) :`, cats[0] ? cats[0].id : '');
      if (choix === null) return;
      const { error } = await c.from('communaute_messages').insert({ salon_id: 'faq', contenu: `${premiere(m.contenu)}\n${rep ? rep.contenu : ''}`.slice(0, 4000), onglet: cats.some((x) => x.id === choix) ? choix : null });
      b.textContent = error ? 'Échec : ' + error.message : '★ Ajoutée à la FAQ'; b.disabled = !error;
    }));

    // Positions : choisir un trade du journal, l envoyer avec la question
    const soum = centre.querySelector('[data-cs-soumettre]');
    if (soum) soum.addEventListener('click', () => ouvrirPicker(centre, o));

    // Succès : ouvrir le composer
    const ps = centre.querySelector('[data-cs-partager-succes]');
    if (ps) ps.addEventListener('click', () => { const t = centre.querySelector('[data-cm-saisie]'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } });

    // Planning : rejoindre, rappel agenda
    const rj = centre.querySelector('[data-cs-rejoindre]'); if (rj) rj.addEventListener('click', () => o.quitterVers('live'));
    centre.querySelectorAll('[data-cs-ics]').forEach((b) => b.addEventListener('click', () => ics(b.dataset.csIcs, b.dataset.fin, b.dataset.titre)));
    centre.querySelectorAll('[data-cs-copier]').forEach((b) => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.csCopier); b.textContent = 'Copié'; } catch (e) { /* rien */ } }));
  }

  /** « du 30 nov. au 4 décembre » : la semaine de trading, lundi → vendredi. */
  function fmtSem(d) {
    const deb = new Date(d.du + 'T12:00:00Z'); const fin = new Date(deb); fin.setUTCDate(deb.getUTCDate() + 4);
    const f = (x, o) => x.toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' });
    return `du ${f(deb, deb.getUTCMonth() === fin.getUTCMonth() ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} au ${f(fin, { day: 'numeric', month: 'long' })}`;
  }

  function ics(debut, fin, titre) {
    const fmt = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const corps = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Trader 360//Planning//FR', 'BEGIN:VEVENT', `UID:${fmt(debut)}-${Math.random().toString(36).slice(2)}@journaltrader360.fr`, `DTSTAMP:${fmt(Date.now())}`,
      `DTSTART:${fmt(debut)}`, `DTEND:${fmt(fin || new Date(new Date(debut).getTime() + 7200000))}`, `SUMMARY:${String(titre).replace(/[,;]/g, ' ')}`, `URL:${location.origin}/#accueil`,
      'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:Dans 10 minutes', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([corps], { type: 'text/calendar' })); a.download = 'trader360.ics';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /** Le choix d une position : les trades des 30 derniers jours du journal du membre. */
  async function ouvrirPicker(centre, o) {
    const { esc, sb, S } = o;
    const box = centre.querySelector('[data-cs-picker]'); if (!box) return;
    box.hidden = false;
    box.innerHTML = '<section class="cs-picker"><p class="cm-attente">Chargement de tes trades…</p></section>';
    box.scrollIntoView({ block: 'nearest' });
    const c = sb();
    const depuis = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const [{ data: trades, error }, { data: comptes }] = await Promise.all([
      c.from('trades').select('id, account_id, trade_date, entry_time, direction, trade_type, type, symbol, instrument, setup, pnl, is_methode, is_hors_methode').eq('user_id', S.moi).gte('trade_date', depuis).order('trade_date', { ascending: false }).order('entry_time', { ascending: false }).limit(25),
      c.from('accounts').select('id, risk_per_trade').eq('user_id', S.moi),
    ]);
    if (error) { box.innerHTML = `<section class="cs-picker"><p class="cm-vide">Tes trades n’ont pas pu être chargés : ${esc(error.message)}</p></section>`; return; }
    const risque = (id) => { const a = (comptes || []).find((x) => String(x.id) === String(id)); const r = a ? parseFloat(a.risk_per_trade) : NaN; return isFinite(r) && r > 0 ? r : null; };
    const sens = (t) => { const v = String(t.direction || t.trade_type || t.type || '').toUpperCase(); return v.includes('LONG') ? 'Long' : v.includes('SHORT') ? 'Short' : ''; };
    const piece = (t) => ({
      trade_id: t.id, symbole: t.symbol || t.instrument || '', sens: sens(t), date: new Date(t.trade_date + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }),
      heure: t.entry_time ? String(t.entry_time).slice(11, 16).replace(':', 'h') : '', methode: !!t.is_methode, hors_methode: !!t.is_hors_methode, setup: t.setup || '',
      r: risque(t.account_id) ? Math.round(100 * (parseFloat(t.pnl) || 0) / risque(t.account_id)) / 100 : null,
    });
    const liste = trades || [];
    box.innerHTML = `<section class="cs-picker"><div class="cs-picker__h"><b>Quelle position veux-tu faire corriger ?</b><button type="button" data-cs-picker-fermer aria-label="Fermer">✕</button></div>
      ${liste.length ? `<div class="cs-picker__l">${liste.map((t, i) => { const p = piece(t); return `<label class="cs-picker__t"><input type="radio" name="cs-trade" value="${i}">
        <span><b>${esc([p.symbole, p.sens, p.heure].filter(Boolean).join(' · '))}</b> <span class="cs-sourd">${esc(p.date)}</span></span>
        ${p.methode ? '<span class="cs-tag cs-tag--meth">Méthode</span>' : p.hors_methode ? '<span class="cs-tag">Hors méthode</span>' : ''}${p.r != null ? pastilleR(p.r) : ''}</label>`; }).join('')}</div>
        <textarea data-cs-picker-q rows="2" maxlength="4000" placeholder="Ta question au coach : « Entrée trop tôt ? », « Stop au bon endroit ? »…"></textarea>
        <div class="cs-picker__p"><span class="cs-sourd">Le coach voit l’instantané du trade (sans montant en dollars).</span><button type="button" class="cs-btn-g" data-cs-picker-envoyer>Envoyer au coach</button></div>
        <p class="cm-composer__erreur" data-cs-picker-err hidden></p>`
        : '<p class="cm-vide">Aucun trade dans ton journal sur les 30 derniers jours.</p>'}</section>`;
    box.querySelector('[data-cs-picker-fermer]').addEventListener('click', () => { box.hidden = true; box.innerHTML = ''; });
    const env = box.querySelector('[data-cs-picker-envoyer]');
    if (env) env.addEventListener('click', async () => {
      const sel = box.querySelector('input[name="cs-trade"]:checked');
      const err = box.querySelector('[data-cs-picker-err]');
      if (!sel) { err.textContent = 'Choisis un trade.'; err.hidden = false; return; }
      const q = box.querySelector('[data-cs-picker-q]').value.trim();
      if (!q) { err.textContent = 'Écris ta question en une phrase.'; err.hidden = false; return; }
      env.disabled = true;
      const { error: e } = await c.from('communaute_messages').insert({ salon_id: 'positions', contenu: q, piece: piece(liste[+sel.value]) });
      env.disabled = false;
      if (e) { err.textContent = 'Non envoyé : ' + e.message; err.hidden = false; return; }
      o.recharger();
    });
  }

  window.CommunauteSalons = {
    vue: (s, o, visibles) => { const f = VUES[s.id]; return f ? f(s, o, visibles) : null; },
    brancher: (centre, s, o) => { brancher(centre, s, o).catch((e) => console.warn('[COMMUNAUTÉ] vue', s.id, e && e.message)); },
    _resultatR: resultatR,
  };
})();
