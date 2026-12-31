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

    /* ── 🎉 ÉVÉNEMENTS (ex-Planning, réunion du 02/12) : les rendez-vous ponctuels.
       La semaine des lives vit désormais sur l Accueil, une seule fois. ── */
    planning(s, o) {
      return {
        composer: 'replie', publier: 'Ajouter un événement',
        aide: 'Un rendez-vous par message : la date et l’heure en première ligne, puis le détail.',
        options: (m) => ({ classe: 'cs-evt' }),
        hautDePage: true,
      };
    },

    /* ── 💡 FAQ : recherche + accordéon (1re ligne = la question, le reste = la réponse) ── */
    faq(s, o, visibles) {
      const { esc } = o;
      return {
        sansEpingles: true,
        avant: `<label class="cs-cherche"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" data-cs-faq-cherche placeholder="Cherche une réponse…" aria-label="Chercher dans la FAQ"></label>
          <p class="cs-faq__rien" data-cs-faq-rien hidden>Pas de réponse à ces mots pour l’instant. Pose ta question dans ❓ Questions.</p>`,
        options: (m) => {
          const ong = (o.ongletsDe(s).find((x) => x.id === m.onglet) || {});
          return { liste: ong.nom ? `<span class="cs-pill">${esc(ong.icone || '')} ${esc(ong.nom)}</span>` : '' };
        },
        videAide: 'La FAQ se remplit avec les meilleures réponses des coachs. Une question qui revient ? Pose-la dans ❓ Questions.',
        publier: 'Ajouter une réponse à la FAQ',
        placeholder: '1re ligne : la question. Ensuite : la réponse.',
        aide: '<b>1re ligne</b> : la question. <b>Ensuite</b> : la réponse. Choisis la rubrique.',
      };
    },

    /* ── 📈 RÉSULTATS DES SÉANCES : un fil par séance, résultat en R mis en avant ── */
    resultats(s, o) {
      return {
        corps: vueResultats(o),
        sansEpingles: true, hautDePage: true,
        composer: o.S.resSeance ? 'bas' : (o.S.coach ? 'replie' : 'aucun'),
        publier: 'Publier une séance',
        placeholder: o.S.resSeance ? 'Commenter la séance…' : 'Colle ton texte de séance…',
        aide: 'Colle ton texte tel quel, à ta façon : la date, le résultat (« +1R », « No trade », ou « Standard : … / Agressif : … » si tu distingues les deux), les trades, le lien du réel, puis le contexte et le déroulé. L’app le met dans la même forme que toutes les autres séances. Choisis la rubrique Matin ou Après-midi.',
      };
    },

    /* ── 🎯 POSITIONS À CORRIGER : la position jointe depuis le journal + statut ── */
    positions(s, o) {
      const { esc, S } = o;
      return {
        action: '<button type="button" class="cs-btn-g" data-cs-soumettre>Soumettre une position</button>', sansNouvelle: true,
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
        sansNouvelle: true, enBasAuTelephone: true,
        avant: S.onglet === 'tous' || S.onglet === 'sans' || S.onglet === 'miennes' ? `<section class="cs-ask">
          <textarea data-cs-question rows="2" maxlength="4000" placeholder="Pose ta question : sois précis (contexte, capture, ce que tu as essayé)…" aria-label="Ta question"></textarea>
          <div class="cs-ask__sugg" data-cs-sugg hidden></div>
          <div class="cs-ask__pied">${window.T360Emoji ? window.T360Emoji.bouton('[data-cs-question]') : ''}<span class="cs-sourd">Une question = un fil. Les meilleures réponses rejoignent la FAQ.</span><button type="button" class="cs-btn-g" data-cs-poser>Poser la question</button></div>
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
        // Le numéro vient du titre (« 10. Ne pas respecter… ») : le Discord les publiait de 10 à 1.
        corps: visibles.length ? `<div class="cs-pg">${visibles.map((m, i) => ({ m, n: parseInt((String(m.contenu).match(/^\s*(\d+)[.)]/) || [])[1], 10) })).sort((a, b) => (isNaN(a.n) ? 999 : a.n) - (isNaN(b.n) ? 999 : b.n) || new Date(a.m.created_at) - new Date(b.m.created_at)).map(({ m, n }, i) => {
          const l = lignes(m.contenu); const reflexe = l.find((x) => /^(le réflexe|solution)\s*:/i.test(x));
          const corps = l.slice(1).filter((x) => x !== reflexe).join('\n').replace(/^erreur\s*:\s*/i, '');
          return `<article class="cs-pgc" id="cm-m-${esc(m.id)}"><div class="cs-pgc__n">${String(isNaN(n) ? i + 1 : n).padStart(2, '0')}</div><div class="cs-pgc__t">${esc((l[0] || '').replace(/^\s*\d+[.)]\s*/, ''))}</div>
            ${corps ? `<p>${texte(corps)}</p>` : ''}${reflexe ? `<div class="cs-pgc__s">${esc(reflexe.replace(/^solution\s*:/i, 'Le réflexe :'))}</div>` : ''}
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
      const ic = { evaluations: '✅', payouts: '💸', partages: '📊', temoignages: '💬' };
      return {
        action: '<button type="button" class="cs-btn-g" data-cm-nouvelle>Partager mon succès</button>', sansNouvelle: true,
        options: (m) => ({ classe: 'cs-succ', badge: m.onglet ? `<span class="cs-pill">${ic[m.onglet] || '🎉'} ${esc((o.ongletsDe(s).find((x) => x.id === m.onglet) || {}).nom || '')}</span>` : '' }),
        publier: 'Partager mon succès',
        placeholder: 'Raconte l’étape franchie : évaluation validée, payout, ce qui a fait la différence… Le montant n’est pas obligatoire.',
        aide: 'Choisis la rubrique. Tu peux taire les montants : c’est l’étape qui compte.',
      };
    },

    /* ── 📚 BIBLIOTHÈQUE : des cartes, un lien par ressource ── */
    bibliotheque(s, o, visibles) {
      const { esc, texte, S } = o;
      const ic = { reels: '🎬', indicateur: '📈', livres: '📖', archives: '🗂️' };
      // 16/12 (Manu) : dans Reels éducatifs, une série = un bloc, comme sur Discord (cover, titre,
      // parties collées, liens nommés Instagram · TikTok · YouTube · Facebook). Le reste en cartes.
      // 25/12 9h05 (Manu) : tous les Reels de séance dans UN bloc, comme les blocs des séries (rubrique à part).
      const seances = visibles.filter((m) => o.estReelSeance(m));
      const series = visibles.filter(estSerie).sort((a, b) => numSerie(a) - numSerie(b));
      const nouveaux = visibles.filter((m) => m.piece && m.piece.reels_nouveau);
      // 25/12 9h24 (Manu) : les vidéos isolées quittent Reels éducatifs pour un bloc dans « Autres vidéos ».
      const videos = visibles.filter((m) => o.rubriqueDe(m) === 'videos');
      const autres = visibles.filter((m) => !estSerie(m) && !(m.piece && m.piece.reels_nouveau) && !o.estReelSeance(m) && o.rubriqueDe(m) !== 'videos');
      // 25/12 (Manu) : ordre de Discord, le plus ancien en haut et le plus récent en bas (on arrive en bas).
      const cartes = autres.map((m) => {
          if (m.onglet === 'livres') return carteLivre(m, o);
          const lien = (String(m.contenu).match(/(?<!\]\()https?:\/\/[^\s)]+/) || [])[0];
          const desc = reste(m.contenu).replace(/(?<!\]\()https?:\/\/[^\s)]+/g, '').trim();
          return `<article class="cs-li" id="cm-m-${esc(m.id)}"><div class="cs-li__i">${ic[m.onglet] || '📄'}</div><div class="cs-li__t">${esc(premiere(m.contenu).replace(/https?:\/\/\S+/g, ''))}</div>
            ${desc ? `<div class="cs-li__s">${texte(desc.slice(0, 160))}</div>` : ''}
            <div class="cs-li__a">${lien ? `<a class="cs-btn-l" href="${esc(lien)}" target="_blank" rel="noopener noreferrer">Ouvrir</a>` : ''}${S.coach ? `<button type="button" data-cm-supprimer="${esc(m.id)}">Supprimer</button>` : ''}</div></article>`;
        }).join('');
      const blocs = (seances.length ? blocSeances(seances, o) : '') + (videos.length ? blocVideos(videos, o) : '') + series.map((m) => blocSerie(m, o)).join('');
      const nouv = nouveaux.map((m) => blocNouveau(m, o)).join('');
      return {
        sansEpingles: true,
        corps: visibles.length ? `${blocs ? `<div class="cs-series">${blocs}</div>` : ''}${cartes ? `${blocs ? '<div class="cs-series__autres">Autres vidéos</div>' : ''}<div class="cs-lib">${cartes}</div>` : ''}${nouv}` : null,
        composer: 'replie', publier: 'Ajouter une ressource',
        aide: '<b>1re ligne</b> : le titre. Puis une phrase et le lien. Choisis la rubrique. Pour un lien sur un mot : [le mot](https://…).',
      };
    },

    /* ── 👋 PRÉSENTATIONS : la galerie, avec la photo du profil ── */
    presentations(s, o, visibles) {
      const { esc, S } = o;
      const carte = '<section class="cs-carte" data-cs-carte><p class="cm-attente">Chargement de la carte…</p></section>';
      /* 25/12 10h54 (Manu) : la carte et les membres à part, en deux rubriques comme dans la Bibliothèque.
         « Carte » : la carte seule, on arrive en haut, pas de zone d écriture. « Membres » : les présentations.
         Une ville choisie sur la carte mène à « Membres » avec seulement ses présentations. */
      if (S.onglet === 'carte') return { hautDePage: true, composer: 'aucun', corps: '', avant: carte };
      const f = S.onglet === 'membres' && S.prVille ? S.prVille : null;
      const liste = f ? visibles.filter((m) => f.uids.includes(m.user_id)) : visibles;
      const filtre = f ? `<p class="cs-pr-filtre"><span><b>${liste.length}</b> présentation${liste.length > 1 ? 's' : ''} · ${esc(f.ville)}</span><button type="button" class="cm-lien-sourd" data-cs-pr-tout>Tout afficher</button></p>` : '';
      return {
        // 25/12 (Manu) : ordre de Discord, la présentation la plus récente en bas, et on arrive en bas.
        avant: S.onglet === 'membres' ? '' : carte,
        hautDePage: !!f,
        corps: f && !liste.length ? `${filtre}<p class="cm-vide">Aucune présentation pour cette ville.</p>` : liste.length ? `${filtre}<div class="cs-gal">${liste.map((m) => fichePresentation(m, o)).join('')}</div>` : null,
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
  const EN_VIE = ['bibliotheque', 'presentations', 'boutique', 'pieges'];
  const S0 = (o) => o.S;

  /* Un livre : la couverture publiée sur Discord, le résumé, et « Les 10 concepts clés »
     (fichier texte ou PDF déposé en réponse au post). Les PDF du livre entier ne sont pas
     repris : l application est servie depuis un stockage public, et diffuser un livre
     sous droits n est pas à nous de le faire. */
  /* Les séries de Reels éducatifs (16/12/2026, Manu) : le texte repris de Discord, mis en forme à l affichage
     (titre et parties en gras, les 4 plateformes sur une ligne en liens nommés), sans réécrire la base. */
  /** 16/12 (Manu) : un replay de séance seulement, jamais un webinaire ou un module (même règle que le bot). */
  const estReplayDeSeance = (r) => !/\b(module|formation|r[ée]union|priv[ée]e?|webinaire|webinar|bonus|tutoriel|tuto|onboarding|interview)\b/i.test(r.title || '') && /\b(?:\d{1,2}\s*h|matin|aprem|am)\b/i.test(r.title || '');
  const PLATEFORMES = /^(instagram|tiktok|youtube|facebook)\s*:?\s+(https?:\/\/\S+)$/i;
  const NOMS = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook' };
  const nu = (x) => String(x || '').replace(/^\*\*|\*\*$/g, '').trim();
  function estSerie(m) { return !!(m.piece && m.piece.reels_serie) || /^\**\s*S[ée]rie\s+\d+\s*·/i.test(String(m.contenu || '')); }
  function numSerie(m) { return (m.piece && m.piece.reels_serie) || parseInt((String(m.contenu).match(/S[ée]rie\s+(\d+)/i) || [])[1], 10) || 999; }
  /** Les parties d un texte de série : [{ titre, liens: [[nom, url]], texte: [lignes] }]. */
  function parties(l) {
    const res = []; let cur = null;
    l.forEach((x) => {
      const y = nu(x);
      if (/^partie\s+\d+/i.test(y)) { cur = { titre: y, liens: [], texte: [] }; res.push(cur); return; }
      const p = y.match(PLATEFORMES);
      if (p && cur) { cur.liens.push([NOMS[p[1].toLowerCase()], p[2]]); return; }
      if (cur) cur.texte.push(x);
    });
    return res;
  }
  /* 25/12 9h06 (Manu) : « à la place de mettre Insta, Facebook, YouTube, des icônes cliquables, comme dans
     Prog 360 ». Mêmes dessins que Prog 360 (assets/reseaux, déjà dans ce dépôt), teintés en or. Le nom du réseau
     reste lu par les lecteurs d écran et s affiche au survol. Un lien d un autre site garde son nom en toutes lettres. */
  const ICONES = { Instagram: 'instagram', TikTok: 'tiktok', YouTube: 'youtube', Facebook: 'facebook' };
  function lienReseau(n, u, esc) {
    const ic = ICONES[n];
    return ic
      ? `<a class="cs-reseau cs-reseau--${ic}" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(n)}" title="${esc(n)}"><i aria-hidden="true"></i></a>`
      : `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n)}</a>`;
  }
  /** Le bloc unique des Reels de séance : une ligne par Reel, de la plus ancienne à la plus récente. */
  function blocSeances(ms, o) {
    const { esc, S } = o;
    const jour = (m) => { const d = String(m.contenu || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); return d ? new Date(Number(d[3].length === 2 ? '20' + d[3] : d[3]), Number(d[2]) - 1, Number(d[1])).getTime() : new Date(m.created_at).getTime(); };
    const tries = ms.slice().sort((a, b) => jour(a) - jour(b) || new Date(a.created_at) - new Date(b.created_at));
    const vus = {};
    const ps = tries.map((m) => {
      const titre0 = premiere(m.contenu).replace(/\s*expliqu[ée]e en vid[ée]o\s*$/i, '').replace(/https?:\/\/\S+/g, '').trim() || 'Séance';
      vus[titre0] = (vus[titre0] || 0) + 1;
      const lien = (String(m.contenu).match(/https?:\/\/[^\s)]+/) || [])[0];
      const nom = lien && /instagram\.com/i.test(lien) ? 'Instagram' : lien && /tiktok\.com/i.test(lien) ? 'TikTok' : lien && /youtu/i.test(lien) ? 'YouTube' : lien && /facebook\.com/i.test(lien) ? 'Facebook' : 'Ouvrir';
      return { id: m.id, chiffres: true, titre: titre0 + (vus[titre0] > 1 ? ' (' + vus[titre0] + ')' : ''), liens: lien ? [[nom, lien]] : [], texte: [],
        plus: S.coach ? `<button type="button" class="cs-lien-sourd cs-serie__suppr" data-cm-supprimer="${esc(m.id)}" aria-label="Supprimer ce Reel" title="Supprimer ce Reel">✕</button>` : '' };
    });
    return `<article class="cs-serie cs-serie--seances">
      <div class="cs-serie__k">${ps.length} Reel${ps.length > 1 ? 's' : ''}</div>
      <h3 class="cs-serie__t">Les séances expliquées en vidéo</h3>
      <div class="cs-serie__s">Le Reel explicatif de chaque séance, publié dans Résultats des séances.</div>
      <div class="cs-serie__corps">${htmlParties(ps, o)}</div></article>`;
  }
  /** 25/12 9h24 (Manu : « mets ça ailleurs, range-moi tout ») : les vidéos isolées dans UN bloc, comme les séries. */
  function blocVideos(ms, o) {
    const { esc, S } = o;
    const ps = ms.map((m) => {
      const lien = (String(m.contenu).match(/(?<!\]\()https?:\/\/[^\s)]+/) || [])[0];
      const nom = lien && /instagram\.com/i.test(lien) ? 'Instagram' : lien && /tiktok\.com/i.test(lien) ? 'TikTok' : lien && /youtu/i.test(lien) ? 'YouTube' : lien && /facebook\.com/i.test(lien) ? 'Facebook' : 'Ouvrir';
      const desc = reste(m.contenu).replace(/(?<!\]\()https?:\/\/[^\s)]+/g, '').split('\n').map((x) => x.trim()).filter(Boolean);
      return { id: m.id, titre: premiere(m.contenu).replace(/https?:\/\/\S+/g, '').trim() || 'Vidéo', liens: lien ? [[nom, lien]] : [], texte: desc,
        plus: S.coach ? `<button type="button" class="cs-lien-sourd cs-serie__suppr" data-cm-supprimer="${esc(m.id)}" aria-label="Supprimer cette vidéo" title="Supprimer cette vidéo">✕</button>` : '' };
    });
    return `<article class="cs-serie cs-serie--videos">
      <div class="cs-serie__k">${ps.length} vidéo${ps.length > 1 ? 's' : ''}</div>
      <h3 class="cs-serie__t">Autres vidéos</h3>
      <div class="cs-serie__corps">${htmlParties(ps, o)}</div></article>`;
  }
  function htmlParties(ps, o) {
    const { esc, texte } = o;
    return `<ol class="cs-serie__p">${ps.map((p) => {
      const m = p.titre.match(/^(.*?)\s*·\s*(\d{2}\/\d{2}\/\d{4})$/);
      const t = esc(m ? m[1] : p.titre);
      return `<li${p.id ? ` id="cm-m-${esc(p.id)}"` : ''}><div class="cs-serie__pt"><b>${p.chiffres ? t.replace(/(\d{1,2}\/\d{1,2}\/\d{2,4})/, '<span>$1</span>') : t}</b>${m ? `<span>${esc(m[2])}</span>` : ''}</div>
        ${p.liens.length ? `<div class="cs-serie__l cs-serie__l--ic">${p.liens.map(([n, u]) => lienReseau(n, u, esc)).join('')}</div>` : ''}${p.plus || ''}
        ${p.texte.length ? `<div class="cs-serie__x">${texte(p.texte.join('\n'))}</div>` : ''}</li>`;
    }).join('')}</ol>`;
  }
  function blocSerie(m, o) {
    const { esc, texte, S } = o;
    const l = lignes(m.contenu);
    const titre = nu(l[0]);
    const sous = l[1] && !/^\**\s*partie/i.test(l[1]) ? nu(l[1]) : '';
    const couv = m.piece && m.piece.images && m.piece.images[0];
    const t = titre.match(/^(S[ée]rie\s+\d+)\s*·\s*(.*)$/i);
    // 16/12 14h57 (Manu) : le titre tout à gauche sur toute la largeur, la cover centrée à côté des
    // parties 1 à 9 ; Modifier / Supprimer au clic droit (coachs), sans boutons dans le bloc.
    return `<article class="cs-serie" id="cm-m-${esc(m.id)}"${S.coach ? ` data-cs-serie-menu="${esc(m.id)}"` : ''}>
      <div class="cs-serie__k">${esc(t ? t[1] : 'Série')}</div>
      <h3 class="cs-serie__t">${esc(t ? t[2] : titre)}</h3>
      ${sous ? `<div class="cs-serie__s">${texte(sous)}</div>` : ''}
      <div class="cs-serie__corps">
        ${couv ? `<img class="cs-serie__c" src="${esc(couv)}" alt="${esc(titre)}" loading="lazy">` : ''}
        ${htmlParties(parties(l), o)}
      </div></article>`;
  }
  function blocNouveau(m, o) {
    const { esc } = o;
    const l = lignes(m.contenu);
    return `<article class="cs-serie-n" id="cm-m-${esc(m.id)}"><span class="cs-serie-n__k">Nouveau</span><div class="cs-serie-n__b"><div class="cs-serie-n__t">${esc(nu(l[0]).replace(/^nouveau\s*·\s*/i, ''))}</div>${htmlParties(parties(l), o)}</div></article>`;
  }

  function carteLivre(m, o) {
    const { esc, texte, S } = o;
    const couv = m.piece && m.piece.images && m.piece.images[0];
    const fichiers = (S.reponses[m.id] || []).flatMap((r) => (r.piece && r.piece.fichiers) || []).filter((f) => f && /^https?:\/\//i.test(String(f.url || '')));
    const concepts = fichiers.filter((f) => /\.txt$/i.test(f.nom) || /concept/i.test(f.nom));
    const titre = premiere(m.contenu).replace(/^[^\p{L}\d]+/u, '');
    const desc = reste(m.contenu).replace(/^description courte\s*:\s*/i, '');
    return `<article class="cs-livre" id="cm-m-${esc(m.id)}">
      <div class="cs-livre__c">${couv ? `<img src="${esc(couv)}" alt="Couverture : ${esc(titre)}" loading="lazy">` : '<span>📖</span>'}</div>
      <div class="cs-livre__b"><div class="cs-li__t">${esc(titre)}</div>
        <div class="cs-livre__d" data-cs-livre-texte>${texte(desc)}</div>
        <div class="cs-li__a">${desc.length > 260 ? '<button type="button" class="cs-pr__plus" data-cs-livre-plus>Lire la suite</button>' : ''}
          ${concepts.map((f) => (/\.txt$/i.test(f.nom)
            ? `<button type="button" class="cs-btn-l" data-cs-concepts="${esc(f.url)}">Les 10 concepts clés</button>`
            : `<a class="cs-btn-l" href="${esc(f.url)}" target="_blank" rel="noopener">Les 10 concepts clés (PDF)</a>`)).join('')}
          ${S.coach ? `<button type="button" data-cm-supprimer="${esc(m.id)}">Supprimer</button>` : ''}</div>
        <div class="cs-livre__concepts" data-cs-concepts-boite hidden></div>
      </div></article>`;
  }

  /* ══ RÉSULTATS DES SÉANCES (réunion du 02/12, maquette app-resultats-seance.html) ══
     Sur Discord, chaque mois était UN fil (« Séances Matin NOVEMBRE 2026 ») et chaque séance
     une réponse dans ce fil. On reconstruit donc les séances : un message de coach daté ou
     chiffré ouvre une séance ; une image envoyée juste après par le même coach s y rattache ;
     le reste (questions, bravos) devient ses commentaires. L affichage est le même pour
     toutes, quelle que soit la façon dont le texte a été écrit. */
  const MOIS = ['janvier', 'février', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'aout', 'septembre', 'octobre', 'novembre', 'décembre', 'decembre'];
  const NUM_MOIS = { janvier: 1, février: 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, août: 8, aout: 8, septembre: 9, octobre: 10, novembre: 11, décembre: 12, decembre: 12 };
  const TYPES = { matin: { nom: 'Session du matin', court: 'Matin', ic: '🌅' }, openus: { nom: 'Session de l’après-midi', court: 'Après-midi', ic: '🇺🇸' }, maj: { nom: 'Mise à jour de trade', court: 'Mise à jour', ic: '🔄' } };
  const jourParis = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: PARIS });
  const nettoyer = (t) => String(t || '').replace(/\*\*/g, '').replace(/__/g, '');

  /** « après-midi », « open US », « 15h » dans le début du récap → session de l après-midi. */
  function sessionDuTexte(texte) {
    const debut = nettoyer(texte).slice(0, 220);
    if (/apr[èe]s[\s-]?midi|open\s*us|\b1[45]\s?h/i.test(debut)) return 'openus';
    if (/mise\s+[àa]\s+jour|\bupdate\b/i.test(debut)) return 'maj';
    return 'matin';
  }

  function dateSeance(m) {
    const debut = nettoyer(m.contenu).slice(0, 180);
    const cree = new Date(m.created_at);
    let j = null, mo = null, an = cree.getUTCFullYear();
    const a = debut.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (a) { j = +a[1]; mo = +a[2]; if (a[3]) an = a[3].length === 2 ? 2000 + +a[3] : +a[3]; }
    else {
      const b = debut.match(new RegExp('\\b(\\d{1,2})(?:er)?\\s+(' + MOIS.join('|') + ')\\b', 'i'));
      if (b) { j = +b[1]; mo = NUM_MOIS[b[2].toLowerCase()]; }
    }
    if (!j || !mo || mo > 12 || j > 31) return null;
    const iso = `${an}-${String(mo).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
    const ecart = Math.abs(Date.parse(iso + 'T12:00:00Z') - cree.getTime()) / 86400000;
    return ecart <= 40 ? iso : null; // une date lue trop loin du message est une autre date (un rappel, un exemple)
  }

  /** Les résultats annoncés, quelle que soit la façon dont ils ont été écrits depuis un an :
   *  « +1R », « R+1 », « RR 2,1 », « = BE », « 1SL , 1TP : 0% », « Standard : … / Agressif (réel) : … »,
   *  « Trade 1 : -1R … », ou seulement « 2 SL ». Par ordre de confiance :
   *   1. un total écrit (« = +1,3R », « Total : +1R », « Résultats : +1,86R »)
   *   2. les approches Standard / Agressif / Réel (on retient le réel)
   *   3. plusieurs créneaux dans la même ligne (« 8h : -2R  9h : +1,2R ») : leur somme
   *   4. la somme des « Trade N : xR »
   *   5. un résultat en R dans la ligne de résumé (signe donné par ✅ / ❌ s il manque)
   *   6. un % du compte (règle de Nadir : 0,5 % = 1 R)
   *   7. le décompte TP / SL / BE (1 TP = +1 R, 1 petit TP = +0,5 R, 1 SL = −1 R) : marqué « estimé »
   *  Un bilan de semaine n est pas une séance : il est repéré à part. */
  function lireResultats(texte) {
    const t = nettoyer(texte);
    const nb = (s) => parseFloat(String(s).replace('−', '-').replace(/\s/g, '').replace(',', '.'));
    const arr = (v) => Math.round(v * 100) / 100;
    const puces = [];
    const re = /(Très agressif|Standard|Agressif|Réel)\s*(\([^)]*\))?\s*:\s*([+\-−]?\s?\d+(?:[.,]\d+)?)\s?R\b/gi;
    let x;
    while ((x = re.exec(t)) && puces.length < 4) puces.push({ nom: x[1], note: (x[2] || '').replace(/[()]/g, '').trim(), r: nb(x[3]) });
    // La ligne de résumé : la première ligne utile (sans les titres « Séances Matin NOVEMBRE » / « Résultats du 17/08 au 21/08 »)
    const lignes = t.split('\n').map((l) => l.trim()).filter(Boolean).filter((l) => !/^\W*s[ée]ances?\s+(matin|open)/i.test(l) && !/^\W*r[ée]sultats?\s+du\s+\d{1,2}\/\d{1,2}\s+au\s+\d/i.test(l));
    let tete = lignes[0] || '';
    if (lignes[1] && !/\d\s?R\b|R\s?[+\-]\d|%|(?:\d|\b)(TP|SL|BE)\b|no\s*(trade|signal)/i.test(tete)) tete += ' ' + lignes[1];
    const tetePropre = tete.replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ').replace(/\b\d{1,2}h\d{0,2}(-\d{1,2}h\d{0,2})?\b/g, (m) => m); // les dates ne sont pas des résultats
    const signe = (v, brut) => (/[+\-−]/.test(brut) ? v : (/❌/.test(tete) && !/✅/.test(tete) ? -Math.abs(v) : v));
    const semaine = /^\W*r[ée]sultats?\s+(des\s+\d{1,2}\s*h\s+)?(de\s+la\s+)?semaine|\bcette semaine\b|\bsemaine\s*\d?\s*:/i.test(tete) && !/\d{1,2}\/\d{1,2}/.test(tete);
    let r = null, estime = false;
    const reel = puces.find((p) => /réel|pris aujourd/i.test(p.nom + ' ' + p.note));
    // 08/12 (Nadir) : « Bilan de la session — 5 trades, +2,6 R. » et « Résultat de la séance : +1R »,
    // n importe où dans le texte (le récap commence souvent par un titre, pas par le chiffre).
    // Le bilan exige un SIGNE : « 5 trades » ne doit jamais être lu comme un résultat.
    // Le DERNIER bilan du texte : un récap dit souvent « ramène mon bilan à −1,4 R » en cours de
    // séance, et seul le bilan final compte (relevé le 08/12 : −1,4 R lu au lieu de +2,6 R).
    const bilans = [...t.matchAll(/\bbilan\b[^\n]{0,60}?([+\-−]\s?\d+(?:[.,]\d+)?)\s?R\b/gi)];
    const bilan = bilans[bilans.length - 1]
      || t.match(/\br[ée]sultat\s+(?:de\s+la\s+(?:s[ée]ance|session)|final|du\s+jour)\s*:?\s*\**\s*([+\-−]?\s?\d+(?:[.,]\d+)?)\s?R\b/i);
    // 14/12 (Nadir) : la phrase de conclusion, en fin de récap : « ✅ Belle session, +2 R en un seul
    // trade de 7 minutes. » Seulement les 4 dernières lignes, une ligne qui commence par ✅ / 🎯 / ❌
    // ou par Bilan / Total / Résultat / Conclusion, et un R SIGNÉ (« viser 2 R » n est pas un résultat).
    const conclusion = (() => {
      const ls = t.split('\n').map((l) => l.trim()).filter(Boolean);
      for (let i = ls.length - 1; i >= Math.max(0, ls.length - 4); i--) {
        // La ligne COMMENCE par l emoji ou le mot de conclusion ; « vente après session… pas compté
        // dans le résultat + 1R » (une remarque en fin de message) ne doit jamais être lue.
        if (!/^\W*(?:✅|🎯|❌|🏁|(?:bilan|total|r[ée]sultat|conclusion)\b)/i.test(ls[i])) continue;
        if (/pas\s+compt|non\s+compt|hors\s+(session|s[ée]ance|r[ée]sultat)/i.test(ls[i])) continue;
        const m = ls[i].match(/([+\-−]\s?\d+(?:[.,]\d+)?)\s?R\b/);
        if (m) return m;
      }
      return null;
    })();
    const total = bilan || conclusion || t.match(/(?:=|\btotal\s*:|\bsoit)\s*\**\s*([+\-−]?\s?\d+(?:[.,]\d+)?)\s?R\b/i) || tetePropre.match(/^\W*r[ée]sultats?[^:]{0,12}:\s*\**\s*([+\-−]\s?\d+(?:[.,]\d+)?)\s?R\b/i);
    const creneaux = [...lignes.slice(0, 4).join('\n').replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ').matchAll(/\b\d{1,2}\s?h(?:\s?-\s?\d{1,2}\s?h)?\s*:[^\n]{0,40}?([+\-−]\s?\d+(?:[.,]\d+)?)\s?R\b/gi)];
    const trades = [...t.matchAll(/Trade\s*\d+[^:\n]{0,30}:\s*([+\-−]?\s?\d+(?:[.,]\d+)?)\s?R\b/gi)].map((y) => nb(y[1]));
    // Format des récaps de décembre : « 1er trade — Vente sur modèle ICT | +2 R », « 4e trade — … | BE ».
    const tradesTitres = [...t.matchAll(/^\W*\d+\s*(?:er|re|e|[èe]me)?\s+trade\b[^\n]*?\|\s*(?:([+\-−]?\s?\d+(?:[.,]\d+)?)\s?R\b|(BE)\b)/gim)].map((y) => (y[2] ? 0 : nb(y[1])));
    if (total) r = nb(total[1]);
    else if (/=\s*\**\s*BE\b/i.test(t) || /^\W*r[ée]sultats?\s*\(?\s*BE\s*\)?/i.test(tete)) r = 0;
    else if (reel) r = reel.r;
    else if (puces.length) r = puces[0].r;
    else if (creneaux.length >= 2) r = arr(creneaux.reduce((a, y) => a + nb(y[1]), 0));
    else if (trades.length >= 2) r = arr(trades.reduce((a, b) => a + b, 0));
    else if (tradesTitres.length) r = arr(tradesTitres.reduce((a, b) => a + b, 0));
    else {
      const enR = tetePropre.match(/([+\-−]?\s?\d+(?:[.,]\d+)?)\s?R\b(?!R)/) ;
      let rApres = tetePropre.match(/\bR{1,2}\s?([+\-−]?\s?\d+(?:[.,]\d+)?)\b(.{0,25})/); // « R+1 », « RR 2,1 », « RR1 »
      if (rApres && /fait mais|aurait|potentiel|pour certains/i.test(rApres[2] + tetePropre.slice(Math.max(0, rApres.index - 12), rApres.index))) rApres = null; // un R hypothétique
      if (enR) r = signe(nb(enR[1]), enR[1]);
      else if (rApres && /\bTP\b|✅/i.test(tetePropre) && !/\bSL\b/i.test(tetePropre)) r = Math.abs(nb(rApres[1]));
    }
    const sans = r == null && /no\s*(trade|signal)|aucun trade|pas de trade/i.test(t.slice(0, 200));
    let pct = null;
    if (r == null && !sans) {
      const p = tetePropre.replace(/(\d)\s*O,/g, '$1 0,').replace(/-\s?O,/g, '-0,').match(/([+\-−]?\s?\d+(?:[.,]\d+)?)\s?%/);
      if (p) { pct = signe(nb(p[1]), p[1]); r = arr(pct / 0.5); } // règle de Nadir (02/12) : 0,5 % du compte = 1 R
    }
    if (r == null && !sans && !semaine) {
      // Le seul décompte : « 2 SL », « SL + BE + SL », « 1TP, 1SL », « TP ✅ », « Petit TP »
      const zone = tetePropre.replace(/\(.*?\)/g, ' ').replace(/\b(uptrade|en uptrade)\b.*$/i, '');
      const compte = (mot) => { let n = 0; zone.replace(new RegExp('(?<![\\d.,])(\\d{1,2})?\\s?(petit\\s+)?' + mot + '(?![a-z])', 'gi'), (m, k, petit) => { n += (k ? +k : 1) * (petit && mot === 'TP' ? 0.5 : 1); return m; }); return n; };
      const tp = compte('TP'), sl = compte('SL');
      // Garde-fou : un « 7422,50 TP » est un prix, pas cinquante trades.
      if ((tp || sl || /(?:\d|\b)BE\b|b\.e/i.test(zone)) && tp <= 6 && sl <= 6) { r = arr(tp - sl); estime = true; }
    }
    return { puces, r, pct, estime, semaine, sans: sans ? (/no\s*signal/i.test(t) ? 'No signal' : 'No trade') : '' };
  }

  function construireSeances(S) {
    const sortie = [];
    S.messages.filter((m) => !m.supprime).forEach((racine) => {
      // Sans onglet choisi (publié depuis « Toutes ») : la session se lit dans le titre du récap.
      const type = TYPES[racine.onglet] ? racine.onglet : sessionDuTexte(racine.contenu);
      // Une réponse présente deux fois (chargements croisés) ne compte jamais deux séances (16/12).
      const vus = new Set([racine.id]);
      const fil = [racine, ...((S.reponses[racine.id] || []).filter((r) => !r.supprime && !vus.has(r.id) && vus.add(r.id)))];
      let cour = null;
      fil.forEach((m) => {
        const coach = m.auteur_role === 'coach';
        const imgs = (m.piece && m.piece.images) || [];
        const vide = !String(m.contenu || '').trim();
        if (coach && vide && cour && cour.msg.user_id === m.user_id && Date.parse(m.created_at) - Date.parse(cour.msg.created_at) < 20 * 60000) { cour.images.push(...imgs); return; }
        const d = dateSeance(m);
        const lu = lireResultats(m.contenu);
        const net = nettoyer(m.contenu).trim();
        // Les anciens fils « Plan 7h du 05/01 au 09/01 » : chaque jour, un plan, puis un message
        // « Résultats : … » du coach. Le plan ouvre la séance, le résultat s y rattache.
        const plan = net.match(/^\W*plan\s*(\d{1,2})?\s*h?\b[^\n]{0,40}?\bdu\s+\d/i) || (m === racine && /^\W*plan\b/i.test(net));
        const resultat = coach && /^\W*r[ée]sultats?\b/i.test(net);
        if (lu.semaine) { if (cour) cour.commentaires.push(m); return; } // un bilan de semaine n est pas une séance
        if (resultat && cour && cour.plan && !cour.resultat && (!d || d === cour.jour)) { cour.resultat = m; cour.lu = lu; cour.images.push(...imgs); return; }
        const ouvre = m === racine ? (coach && (!vide || imgs.length)) : (coach && (d || lu.puces.length || lu.r != null || lu.sans || plan || resultat));
        if (ouvre) {
          const dernier = [...net.matchAll(/plan\s*(\d{1,2})\s*h/gi)].pop();
          const heure = dernier ? +dernier[1] : null;
          cour = { id: m.id, msg: m, racine, type: heure != null ? (heure >= 13 ? 'openus' : 'matin') : type, heure, plan: !!plan, jour: d || jourParis(m.created_at), lu: plan ? { puces: [], r: null, pct: null, sans: '' } : lu, images: [], commentaires: m === racine ? [] : (S.reponses[m.id] || []).filter((r) => !r.supprime) }; // une racine : ses réponses sont le fil, triées une à une
          sortie.push(cour);
        } else if (cour) cour.commentaires.push(m);
      });
    });
    return sortie.sort((a, b) => (a.jour < b.jour ? 1 : a.jour > b.jour ? -1 : Date.parse(b.msg.created_at) - Date.parse(a.msg.created_at)));
  }

  const nomMois = (cle) => capital(new Date(cle + '-15T12:00:00Z').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
  const jourLisible = (iso) => capital(new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }));
  const pastillePct = (v) => `<span class="cs-r ${v > 0 ? 'est-pos' : v < 0 ? 'est-neg' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %</span>`;
  const resPastille = (x) => (x.lu.r != null ? pastilleR(x.lu.r) : x.lu.pct != null ? pastillePct(x.lu.pct) : x.lu.sans ? `<span class="cs-pill">${x.lu.sans}</span>` : x.plan ? '<span class="cs-pill">Plan</span>' : '');
  const RISQUE_RES = '<p class="cs-sourd cs-cal__pied">Résultats passés, non représentatifs des résultats futurs. Le trading comporte un risque de perte en capital.</p>';

  function vueResultats(o) {
    const { esc, S } = o;
    const toutes = construireSeances(S);
    const filtre = ['matin', 'openus', 'maj'].includes(S.onglet) ? S.onglet : null;
    // À partir de 2026 seulement (Nadir, 02/12) : 2025 ne s affiche plus.
    // Les séances de Guillaume (ancien coach) ne sont pas reprises : prises de position en points, sans R (Nadir, 03/12).
    const liste = toutes.filter((x) => x.jour >= '2026-01-01' && !/guillaume/i.test(x.msg.auteur_nom || '') && (filtre ? x.type === filtre : x.type !== 'maj'));
    const mois = [...new Set(liste.map((x) => x.jour.slice(0, 7)))];
    if (!S.resMois || !mois.includes(S.resMois)) S.resMois = mois[0] || jourParis(new Date().toISOString()).slice(0, 7);
    const choisie = S.resSeance ? toutes.find((x) => x.id === S.resSeance) : null;
    if (S.resSeance && !choisie) S.resSeance = null;
    S.resParent = choisie ? choisie.msg.id : null;

    const somme = (xs) => Math.round(xs.reduce((a, x) => a + (x.lu.r || 0), 0) * 100) / 100;
    // Les mois anciens sont notés en % du compte : on n additionne jamais des R et des %.
    const bilanMois = (xs) => (xs.some((x) => x.lu.r != null) ? pastilleR(somme(xs)) : '');
    const annees = [...new Set(mois.map((m) => m.slice(0, 4)))];
    const gauche = `<nav class="cs-res__mois" aria-label="Séances par mois">${annees.map((a) => { const da = liste.filter((x) => x.jour.startsWith(a)); return `<button type="button" class="cs-res__an" data-cs-res-mois="${esc(mois.find((m) => m.startsWith(a)) || '')}" title="Voir le calendrier du dernier mois"><div><small>Résultat ${a}</small><span class="cs-sourd">${da.length} séance${da.length > 1 ? 's' : ''}</span></div>${bilanMois(da) || '<b>0 R</b>'}</button>
      <p class="cs-res__note">Résultat indicatif : tous les résumés de séance n’ont pas été publiés cette année, et certains sont estimés d’après le nombre de TP et de SL.</p>`; }).join('')}${mois.length ? mois.map((cle) => {
      const du = liste.filter((x) => x.jour.startsWith(cle));
      const ouvert = cle === S.resMois;
      return `<div class="cs-res__m ${ouvert ? 'est-ouvert' : ''}">
        <button type="button" class="cm-post" data-cs-res-mois="${cle}" aria-expanded="${ouvert}">
          <span class="cm-post__t">${esc(nomMois(cle))}</span>
          <span class="cm-post__m">${du.length} séance${du.length > 1 ? 's' : ''}</span>
          <span class="cm-post__b">${bilanMois(du)}</span></button>
        ${ouvert ? calendrierResultats(o, du, mois, true) : ''}
        ${ouvert ? `<div class="cs-res__jours" data-cs-res-jours="${cle}">${du.map((x) => `<button type="button" class="cs-res__j ${choisie && choisie.id === x.id ? 'est-actif' : ''}" data-cs-res-seance="${esc(x.id)}" data-cs-jour="${x.jour}" data-cs-type="${x.type}">
          <span>${TYPES[x.type].ic}</span><span class="cs-res__jt"><b>${esc(jourLisible(x.jour))}</b><small>${TYPES[x.type].court}${x.heure != null ? ' · ' + x.heure + 'h' : ''}</small></span>${resPastille(x)}</button>`).join('')}</div>` : ''}</div>`;
    }).join('') : '<p class="cm-vide">Aucune séance publiée.</p>'}</nav>`;

    let droite;
    if (choisie) {
      const x = choisie; const m = x.msg;
      const brut = String(m.contenu || '');
      const lignes = brut.split('\n');
      const corps = (dateSeance({ contenu: lignes[0], created_at: m.created_at }) || /^\W*(séances?|session)/i.test(nettoyer(lignes[0])) ? lignes.slice(1) : lignes).join('\n').trim();
      const lien = (brut.match(/https:\/\/(?:www\.)?(?:instagram\.com|youtu\.be|youtube\.com)\/\S+/) || [])[0];
      let html = fichierSections(corps, esc);
      if (x.plan) {
        // Une séance des anciens fils de plans : le plan du jour en tableau, puis le résultat noté.
        const lignesPlan = brut.split('\n').map((l) => nettoyer(l).trim()).filter((l) => l && !/^plan\b/i.test(l) && !/https?:\/\//.test(l));
        const rangs = lignesPlan.map((l) => { const kv = l.match(/^([^:]{2,40}?)\s*:\s*(.+)$/); return kv ? `<li><span class="cs-fiche__h">${esc(kv[1])}</span><span>${esc(kv[2])}</span></li>` : `<li><span class="cs-fiche__h cs-fiche__h--vide"></span><span>${esc(l)}</span></li>`; }).join('');
        const res = x.resultat ? String(x.resultat.contenu || '').replace(/^\W*r[ée]sultats?\s*:?\s*/i, '') : '';
        html = `${rangs ? `<section class="cs-fiche__s"><h3>Le plan${x.heure != null ? ' de ' + x.heure + 'h' : ''}</h3><ul class="cs-fiche__fil">${rangs}</ul></section>` : ''}
          <section class="cs-fiche__s cs-fiche__s--retenir"><h3>Résultat</h3>${res ? `<p>${esc(res).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*\*?/g, '').replace(/\n/g, '<br>')}</p>` : '<p>Pas de résultat noté pour cette séance.</p>'}</section>`;
      }
      const decor = `<div class="cs-fiche">
        <div class="cs-fiche__t"><span class="cs-pill">${TYPES[x.type].ic} ${TYPES[x.type].nom}</span><h2>${esc(jourLisible(x.jour))}</h2>${x.lu.puces.length || x.lu.r != null ? '' : resPastille(x).replace('cs-r ', 'cs-r cs-r--grand ')}</div>
        <div class="cs-fiche__ligne">
        ${(() => {
          // Chaque coach écrit à sa façon : Manu distingue Standard et Agressif, Nadir annonce un
          // seul résultat et ses trades. La ligne de chiffres a donc la même place pour tous, et
          // ne montre que ce que le texte dit.
          const puces = x.lu.puces.length ? x.lu.puces.slice() : (x.lu.r != null ? [{ nom: 'Résultat de la séance', note: x.lu.estime ? 'estimé : 1 TP = +1 R, 1 SL = −1 R' : x.lu.pct != null ? `noté ${String(x.lu.pct).replace('.', ',')} % (0,5 % = 1 R)` : '', r: x.lu.r }] : []);
          const tr = [...nettoyer(m.contenu).matchAll(/Trade\s*\d+[^:\n]{0,30}:\s*([+\-−]?\s?\d+(?:[.,]\d+)?)\s?R\b/gi)].map((y) => parseFloat(y[1].replace('−', '-').replace(/\s/g, '').replace(',', '.')));
          const extra = tr.length >= 2 ? `<span class="cs-fiche__puce"><small>Trades</small><b>${tr.length} · ${tr.filter((v) => v > 0).length} gagnant${tr.filter((v) => v > 0).length > 1 ? 's' : ''}, ${tr.filter((v) => v < 0).length} perdant${tr.filter((v) => v < 0).length > 1 ? 's' : ''}</b></span>` : '';
          return puces.length || extra ? `<div class="cs-fiche__p">${puces.map((p) => `<span class="cs-fiche__puce"><small>${esc(p.nom)}${p.note ? ' · ' + esc(p.note) : ''}</small>${pastilleR(p.r)}</span>`).join('')}${extra}</div>` : '';
        })()}
        <div class="cs-fiche__replay" data-cs-replay-jour="${esc(x.jour)}" data-cs-replay-type="${esc(x.type)}" hidden></div>
        </div>
        ${lien ? `<a class="cs-btn-l cs-fiche__video" href="${esc(lien)}" target="_blank" rel="noopener noreferrer">▶ Voir la séance en vidéo</a>` : ''}
        ${html}
        ${x.images.length ? `<div class="cm-images cm-images--${Math.min(x.images.length, 3)}">${x.images.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join('')}</div>` : ''}
      </div>`;
      droite = `<button type="button" class="cm-lien-sourd cs-res__retour" data-cs-res-retour>← Toutes les séances de ${esc(nomMois(x.jour.slice(0, 7)).toLowerCase())}</button>
        ${o.htmlMessage(m, false, { decor, sansTexte: true, classe: 'cm-msg--ouvert cs-seance' })}
        ${x.commentaires.length ? `<div class="cs-res__com"><div class="cs-k">Commentaires</div>${x.commentaires.map((c) => o.htmlMessage(c, true)).join('')}</div>` : ''}
        ${RISQUE_RES}`;
    } else {
      const du = liste.filter((x) => x.jour.startsWith(S.resMois));
      const pos = du.filter((x) => (x.lu.r || x.lu.pct || 0) > 0).length;
      const sans = du.filter((x) => x.lu.sans).length;
      droite = `<div class="cs-res__chiffres">
          <div><small>Résultat du mois</small>${bilanMois(du) || '<b>0 R</b>'}</div>
          <div><small>Séances</small><b>${du.length}</b></div>
          <div><small>Séances positives</small><b>${pos}</b></div>
          <div><small>No trade / no signal</small><b>${sans}</b></div></div>
        ${calendrierResultats(o, du, mois)}${RISQUE_RES}`;
    }
    return `<div class="cm-forum cs-res">${'<div class="cm-forum__liste">' + gauche + '</div>'}<div class="cm-forum__detail">${droite}</div></div>`;
  }

  /* La fiche, toujours dans la même forme : Contexte, Déroulé de la séance, À retenir.
     Les intertitres déjà écrits (« **Contexte** », « **Déroulement de la séance** », « Bilan »…)
     sont rangés dans la bonne case ; un ancien texte sans intertitre est réparti : une ligne qui
     commence par une heure (« 9h44 : »), un « Trade 2 » ou une puce va dans le déroulé, le reste
     dans le contexte. Les lignes de résultat et de lien sont déjà affichées plus haut. */
  const SECTIONS = [
    ['contexte', 'Contexte', /^(contexte|macro|analyse du march|plan|situation|lecture du march)/i],
    ['deroule', 'Déroulé de la séance', /^(d[ée]roul|positions? prises?|analyse de la s[ée]ance|trades?\b|comparatif|gestion|signaux|ex[ée]cution|th[ée]orie|pratique)/i],
    ['retenir', 'À retenir', /^(bilan|conclusion|le[çc]on|à retenir|a retenir|enseignement|ce qu.il faut retenir|rappel|objectif)/i],
  ];
  function fichierSections(corps, esc) {
    const cases = { contexte: [], deroule: [], retenir: [] };
    let cour = null;
    String(corps || '').split('\n').forEach((brute) => {
      let l = brute.trim();
      if (!l) return;
      const nu = nettoyer(l).replace(/^[#>\s]+/, '').replace(/^[^\p{L}\d*•-]+/u, '').trim();
      if (/https?:\/\//.test(l) && nu.replace(/https?:\/\/\S+/g, '').replace(/^(instagram|youtube|détail.*|réel.*|séance détaillée)\s*:?/i, '').trim().length < 3) return;
      if (/^(détail|réel explicatif|séance détaillée)[^:]*:\s*$/i.test(nu) || /^(instagram|youtube)\s*:/i.test(nu)) return;
      if (/^(très agressif|standard|agressif|réel)\s*(\([^)]*\))?\s*:/i.test(nu)) return;
      if (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/.test(nu) && nu.length < 120 && !cases.contexte.length && !cases.deroule.length) return; // la ligne de titre « 07/10/26 : BE »
      // Un intertitre : une ligne courte, en gras ou terminée par « : », qui nomme une case
      const titre = nu.replace(/\s*:\s*$/, '');
      const lSansSymbole = l.replace(/^[^\p{L}\d*#]+/u, '');
      const estTitre = titre.length <= 45 && !/\d/.test(titre) && (/^\*\*[^*]+\*\*\s*:?\s*$/.test(lSansSymbole) || /:\s*$/.test(nu) || /^#/.test(lSansSymbole));
      const sec = SECTIONS.find((x) => x[2].test(titre));
      if (estTitre && sec) { cour = sec[0]; return; }
      // Un intertitre en tête de ligne : « **Contexte :** texte… »
      const enTete = l.match(/^\*\*([^*]{2,40}?)\s*:?\s*\*\*\s*:?\s*(.+)$/);
      if (enTete) { const s2 = SECTIONS.find((x) => x[2].test(enTete[1].trim())); if (s2 && !/^\d/.test(enTete[1])) { cases[s2[0]].push(/^(contexte|bilan|conclusion|à retenir|le[çc]on)$/i.test(enTete[1].trim()) ? enTete[2] : l); cour = s2[0]; return; } }
      const ligneDeroule = /^[*•\-🔹🔸▪️]|^\**\s*\d{1,2}h\d{0,2}|^\**\s*(\d+(er|e|ème)?\s+(trade|signal|retournement)|trade\s*\d|vers\s+\d{1,2}h|vente|achat|retournement|pullback|cassure)/i.test(nettoyer(l).replace(/^[^\p{L}\d*•-]+/u, ''));
      // Une fois le déroulé commencé sans intertitre, les lignes qui suivent le prolongent
      // (la description sous « Trade 1 : -1R »), jusqu au prochain intertitre.
      if (!cour && ligneDeroule) cour = 'deroule';
      cases[cour || 'contexte'].push(l);
    });
    const rendre = (l) => {
      const t = l.replace(/^\s*[*•\-🔹🔸▪️]+\s*/u, '');
      const h = t.match(/^\**\s*(\d{1,2}h\d{0,2}(?:\s*\([^)]*\))?|\d+(?:er|e|ème)?\s+(?:trade|signal)[^:]{0,40}|Trade\s*\d+[^:]{0,20})\s*:?\s*\**\s*:\s*(.*)$/i);
      const fmt = (x) => esc(x).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*\*?/g, '');
      const puce = /^\s*[*•\-🔹🔸▪️]/u.test(l);
      return h ? `<li><span class="cs-fiche__h">${fmt(h[1].trim())}</span><span>${fmt(h[2])}</span></li>`
        : `<li><span class="cs-fiche__h ${puce ? 'cs-fiche__h--vide' : 'cs-fiche__h--suite'}"></span><span>${fmt(t)}</span></li>`;
    };
    return SECTIONS.filter(([cle]) => cases[cle].length).map(([cle, nom]) => `<section class="cs-fiche__s cs-fiche__s--${cle}"><h3>${nom}</h3>
      ${cle === 'deroule' ? `<ul class="cs-fiche__fil">${cases[cle].map(rendre).join('').replace(/<\/span><\/li><li><span class="cs-fiche__h cs-fiche__h--suite"><\/span><span>/g, '<br>')}</ul>`
        : cases[cle].map((l) => `<p>${esc(l.replace(/^\s*[*•\-🔹🔸▪️]+\s*/u, '')).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*\*?/g, '')}</p>`).join('')}</section>`).join('');
  }

  /* Jours de fermeture et de séance courte du NYSE (calendrier officiel 2026, nyse.com) :
     un jour sans séance tombe souvent là. À compléter chaque année. */
  const FERIES_US = {
    '2026-01-01': 'Nouvel An', '2026-01-19': 'Martin Luther King Day', '2026-02-16': 'Presidents’ Day', '2026-04-03': 'Vendredi saint',
    '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth', '2026-07-03': 'Independence Day', '2026-09-07': 'Labor Day',
    '2026-11-26': 'Thanksgiving', '2026-12-25': 'Noël',
  };
  const COURTES_US = { '2026-07-02': 'veille de l’Independence Day', '2026-11-27': 'lendemain de Thanksgiving', '2026-12-24': 'veille de Noël' };

  /* Le calendrier du mois : pour chaque jour, la séance du matin et celle de l après-midi.
     Le vert et le rouge sont ici à leur place : ce sont des résultats. */
  /* 17/12 7h48 (Manu) : sur l application, le calendrier passe en premier dans le mois ouvert, avant la
     liste des séances, et un glissement de gauche à droite change de mois (mob = cette version-là). */
  function calendrierResultats(o, du, mois, mob) {
    const { esc, S } = o;
    const cle = S.resMois; const an = +cle.slice(0, 4); const mo = +cle.slice(5, 7) - 1;
    const auj = jourParis(new Date().toISOString());
    // Du lundi au vendredi seulement : on ne trade pas le week-end.
    const jsem = (d) => new Date(Date.UTC(an, mo, d)).getUTCDay();
    const nb = new Date(Date.UTC(an, mo + 1, 0)).getUTCDate();
    let premier = 1; while ([0, 6].includes(jsem(premier))) premier++;
    const cases = [];
    for (let i = 0; i < jsem(premier) - 1; i++) cases.push('<span class="cs-cal__c est-hors"></span>');
    for (let d = premier; d <= nb; d++) {
      if ([0, 6].includes(jsem(d))) continue;
      const j = `${cle}-${String(d).padStart(2, '0')}`;
      const xs = du.filter((x) => x.jour === j).sort((a) => (a.type === 'matin' ? -1 : 1));
      const we = [0, 6].includes(new Date(j + 'T12:00:00Z').getUTCDay());
      const sm = xs.reduce((a, x) => a + (x.lu.r || 0), 0);
      const passe = j < auj;
      const vide = !xs.length && passe ? (FERIES_US[j] ? `<span class="cs-cal__f" title="Marché américain fermé : ${esc(FERIES_US[j])}">Férié US</span>`
        : COURTES_US[j] ? `<span class="cs-cal__f" title="Séance courte aux États-Unis : ${esc(COURTES_US[j])}">Séance courte US</span>`
        : '<span class="cs-cal__f">Pas de trading</span>') : '';
      cases.push(`<div data-cs-jour="${j}" class="cs-cal__c ${xs.length ? 'a-seance' : ''} ${xs.length && sm > 0 ? 'est-pos' : xs.length && sm < 0 ? 'est-neg' : ''} ${we ? 'est-we' : ''} ${j === auj ? 'est-auj' : ''}"><span>${d}</span>
        ${vide}${xs.map((x) => `<button type="button" class="cs-cal__s ${x.lu.r > 0 ? 'est-pos' : x.lu.r < 0 ? 'est-neg' : ''}" data-cs-res-seance="${esc(x.id)}" data-cs-type="${x.type}" title="${esc(TYPES[x.type].nom)}">${TYPES[x.type].ic}<em>${x.lu.r != null ? `${x.lu.r > 0 ? '+' : x.lu.r < 0 ? '−' : ''}${Math.abs(x.lu.r).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} R` : x.lu.pct != null ? `${x.lu.pct > 0 ? '+' : x.lu.pct < 0 ? '−' : ''}${Math.abs(x.lu.pct).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %` : x.lu.sans ? 'NT' : x.plan ? 'plan' : '·'}</em></button>`).join('')}</div>`);
    }
    const i = mois.indexOf(cle);
    return `<section class="cs-cal${mob ? ' cs-cal--mob' : ''}${mob && S.resSens ? ' cs-glisse-' + S.resSens : ''}" aria-label="Calendrier des séances"${mob ? ' data-cs-res-glisse' : ''}>
      <div class="cs-cal__h"><button type="button" class="cs-cal__nav" data-cs-res-mois="${esc(mois[i + 1] || '')}" aria-label="Mois précédent" ${mois[i + 1] ? '' : 'disabled'}>‹</button><b>${esc(nomMois(cle))}</b><button type="button" class="cs-cal__nav" data-cs-res-mois="${esc(mois[i - 1] || '')}" aria-label="Mois suivant" ${i > 0 ? '' : 'disabled'}>›</button>
        <span class="cs-sourd cs-cal__bilan">🌅 matin · 🇺🇸 après-midi · NT : no trade</span></div>
      <div class="cs-cal__g cs-cal__g--5">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'].map((x) => `<span class="cs-cal__j">${x}</span>`).join('')}${cases.join('')}</div>
    </section>`;
  }

  /* La fiche d'une présentation : la même dans « Membres » et sous la carte (30/12). */
  function fichePresentation(m, o) {
    const { esc, texte, S } = o;
    const av = (x) => (window.T360Profil ? window.T360Profil.avatar(x.user_id, x.auteur_nom, 'cs-pr__ph') : `<span class="cs-pr__ph">${esc(o.initiales(x.auteur_nom))}</span>`);
    return `<article class="cs-pr" id="cm-m-${esc(m.id)}" data-cs-pr-user="${esc(m.user_id || '')}">${av(m)}
            <div class="cs-pr__b"><b>${esc(m.auteur_nom)}</b>${m.auteur_role === 'coach' ? ' <em class="cm-coach">Coach</em>' : ''}<span class="cs-sourd">${esc(o.quand(m.created_at))}</span>
              <div class="cs-pr__t" data-cs-pr-texte>${texte(String(m.contenu))}</div>
              ${String(m.contenu).length > 220 ? '<button type="button" class="cs-pr__plus" data-cs-pr-plus aria-expanded="false">Lire la suite</button>' : ''}
              <div class="cs-pr__a"><button type="button" data-cm-repondre="${esc(m.id)}">👋 Souhaiter la bienvenue${(S.reponses[m.id] || []).length ? ' · ' + S.reponses[m.id].length : ''}</button>${m.user_id && m.user_id !== S.moi ? `<button type="button" data-cm-mp="${esc(m.user_id)}">✉️ Écrire</button>` : ''}${m.user_id === S.moi ? `<button type="button" data-cm-modifier="${esc(m.id)}">Modifier</button>` : ''}</div>
            </div></article>`;
  }
  const brancherPlus = (racine) => racine.querySelectorAll('[data-cs-pr-plus]').forEach((b) => b.addEventListener('click', () => {
    const t = b.parentElement.querySelector('[data-cs-pr-texte]'); const ouvert = t.classList.toggle('est-ouvert');
    b.textContent = ouvert ? 'Réduire' : 'Lire la suite'; b.setAttribute('aria-expanded', String(ouvert));
  }));

  /* ══ LA CARTE DES MEMBRES (idée de Manu, 03/12/2026) ══════════════════════
     Chacun CHOISIT d'y figurer, à la ville près, jamais plus fin : le centre de la commune,
     arrondi au kilomètre. Les villes viennent de l'API officielle des communes (geo.api.gouv.fr,
     Etalab), appelée depuis le navigateur ; un membre hors de France indique seulement son pays.
     Visible par les membres seulement (la lecture des profils l'exige en base). */
  const CARTE = { etat: null, resultats: [], recherche: null };
  async function carteMembres(boite, o) {
    const { esc, S, sb } = o; const c = sb();
    const F = window.T360_CARTE_FRANCE; if (!F) { boite.remove(); return; }
    const [{ data: profs }, { data: ann }] = await Promise.all([
      c.from('profils').select('user_id, ville, ville_pays, ville_lat, ville_lon').eq('carte', true),
      c.rpc('communaute_annuaire'),
    ]);
    const noms = new Map((ann || []).map((x) => [x.id, x.nom]));
    const membres = (profs || []).filter((p) => noms.has(p.user_id) || p.user_id === S.moi);
    const moi = membres.find((p) => p.user_id === S.moi) || null;
    // Regrouper par ville
    const villes = new Map(); const ailleurs = new Map();
    membres.forEach((p) => {
      const nom = noms.get(p.user_id) || 'Toi';
      if (p.ville_lat != null && p.ville_lon != null) {
        const k = `${p.ville}|${p.ville_lat}|${p.ville_lon}`;
        const v = villes.get(k) || { ville: p.ville, lat: +p.ville_lat, lon: +p.ville_lon, gens: [] }; v.gens.push({ nom, moi: p.user_id === S.moi, uid: p.user_id }); villes.set(k, v);
      } else if (p.ville_pays) { const a = ailleurs.get(p.ville_pays) || []; a.push(nom); ailleurs.set(p.ville_pays, a); }
    });
    const xy = (lat, lon) => [(lon - F.LON0) * F.C * F.K, (F.LAT0 - lat) * F.K];
    const points = [...villes.values()].map((v) => ({ ...v, p: xy(v.lat, v.lon) })).filter((v) => v.p[0] > -10 && v.p[0] < F.largeur + 10 && v.p[1] > -10 && v.p[1] < F.hauteur + 10);
    // 25/12 : « points » contient des COPIES des villes, donc includes(v) répondait toujours non et TOUTES les villes
    // de France étaient aussi listées sous « Ailleurs dans le monde ». On compare la ville et sa position.
    const horsCadre = [...villes.values()].filter((v) => !points.some((q) => q.ville === v.ville && q.lat === v.lat && q.lon === v.lon)); // DOM-TOM : listés à côté
    horsCadre.forEach((v) => { const a = ailleurs.get(v.ville) || []; a.push(...v.gens.map((g) => g.nom)); ailleurs.set(v.ville, a); });
    const total = membres.length;
    boite.innerHTML = `<div class="cs-carte__g">
        <svg viewBox="0 0 ${F.largeur} ${F.hauteur}" class="cs-carte__svg" role="img" aria-label="Carte de France des membres : ${total} membre${total > 1 ? 's' : ''}">
          <defs><pattern id="cs-trame" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.1" class="cs-carte__trame"/></pattern></defs>
          <path d="${F.d}" class="cs-carte__fond"/><path d="${F.d}" fill="url(#cs-trame)"/><path d="${F.d}" class="cs-carte__bord"/>
          ${points.sort((a, b) => b.gens.length - a.gens.length).map((v) => { const r = 4 + Math.min(10, Math.sqrt(v.gens.length) * 3); const moiIci = v.gens.some((g) => g.moi);
            return `<g class="cs-carte__pt ${moiIci ? 'est-moi' : ''}" tabindex="0" data-cs-pt="${esc(v.ville)} · ${esc(v.gens.map((g) => g.nom).join(', '))}" transform="translate(${v.p[0].toFixed(1)} ${v.p[1].toFixed(1)})">
              <circle r="${(r + 6).toFixed(1)}" class="cs-carte__halo"/><circle r="${r.toFixed(1)}" class="cs-carte__rond"/>${v.gens.length > 1 ? `<text dy="3.5">${v.gens.length}</text>` : ''}</g>`; }).join('')}
        </svg>
        <div class="cs-carte__bulle" data-cs-bulle hidden></div>
      </div>
      <div class="cs-carte__cote">
        <div class="cs-k">La communauté sur la carte</div>
        <div class="cs-carte__chiffres"><b>${total}</b><span>membre${total > 1 ? 's' : ''} enregistré${total > 1 ? 's' : ''} · ${villes.size} ville${villes.size > 1 ? 's' : ''}</span></div>
        ${villes.size ? `<label class="cs-carte__filtre"><small>Voir les présentations d’une ville</small><select data-cs-filtre-ville><option value="">Toutes les villes</option>${[...villes.values()].sort((a, b) => b.gens.length - a.gens.length || a.ville.localeCompare(b.ville, 'fr')).map((v) => `<option value="${esc(v.ville)}">${esc(v.ville)} · ${v.gens.length}</option>`).join('')}</select></label>
        <p class="cs-carte__filtre-etat" data-cs-filtre-etat hidden></p>` : ''}
        ${ailleurs.size ? `<div class="cs-carte__ailleurs"><small>Ailleurs dans le monde</small>${[...ailleurs.entries()].map(([pays, gens]) => `<span title="${esc(gens.join(', '))}">🌍 ${esc(pays)} · ${gens.length}</span>`).join('')}</div>` : ''}
        <div class="cs-carte__moi" data-cs-carte-moi>
          ${moi ? `<p>📍 Tu es sur la carte : <b>${esc(moi.ville || moi.ville_pays)}</b></p><div class="cs-carte__btns"><button type="button" class="cs-btn-l" data-cs-carte-placer>Changer de ville</button><button type="button" class="cm-lien-sourd" data-cs-carte-retirer>Me retirer de la carte</button></div>`
            : '<button type="button" class="cs-btn-g" data-cs-carte-placer>📍 Me placer sur la carte</button>'}
        </div>
        <p class="cs-sourd cs-carte__note">Seule ta ville apparaît, et seulement si tu le choisis. La carte n’est visible que par les membres.</p>
      </div>`;
    // 21/12 01h30 (suggestion de Philippe, GO de Manu) : filtrer les présentations par ville, avec la liste
    // ou en touchant un point de la carte. Seuls les membres placés sur la carte sont rattachés à une ville.
    // 30/12 (Philippe, demande de Manu) : la ville choisie montre SES fiches juste sous la carte, et rien d autre.
    // Elle reste choisie quand on passe à « Membres ». « Écrire » : à la personne, ou en privé à chacun de la ville.
    const parVille = new Map(); [...villes.values()].forEach((v) => parVille.set(v.ville, (parVille.get(v.ville) || []).concat(v.gens)));
    const selVille = boite.querySelector('[data-cs-filtre-ville]'); const etat = boite.querySelector('[data-cs-filtre-etat]');
    const fiches = document.createElement('div'); fiches.className = 'cs-ville-fiches'; fiches.hidden = true; boite.insertAdjacentElement('afterend', fiches);
    const filtrer = (ville, montrer) => {
      const gens = parVille.get(ville) || null; const uids = gens ? gens.map((g) => g.uid) : [];
      S.prVille = gens ? { ville, uids } : null;
      if (selVille) selVille.value = gens ? ville : '';
      const liste = gens ? (S.messages || []).filter((m) => !m.supprime && uids.includes(m.user_id)) : [];
      fiches.hidden = !liste.length;
      fiches.innerHTML = liste.length ? `<div class="cs-gal">${liste.map((m) => fichePresentation(m, o)).join('')}</div>` : '';
      brancherPlus(fiches);
      if (etat) {
        etat.hidden = !gens; etat.innerHTML = '';
        if (gens) {
          const autres = gens.filter((g) => !g.moi && g.uid !== S.moi);
          etat.innerHTML = `<span>${gens.length} membre${gens.length > 1 ? 's' : ''} à ${esc(ville)} · ${liste.length} présentation${liste.length > 1 ? 's' : ''}</span>
            <span class="cs-carte__noms">${gens.map((g) => `<i>${esc(g.nom)}</i>`).join('')}</span>
            ${autres.length ? `<button type="button" class="cs-btn-l" data-cs-ville-ecrire>✉️ ${autres.length > 1 ? `Écrire aux ${autres.length} membres` : `Écrire à ${esc(autres[0].nom)}`}</button>` : ''}<button type="button" class="cm-lien-sourd" data-cs-filtre-tout>Toutes les villes</button>`;
          etat.querySelector('[data-cs-filtre-tout]').addEventListener('click', () => filtrer(''));
          const ecrire = etat.querySelector('[data-cs-ville-ecrire]');
          if (ecrire) ecrire.addEventListener('click', () => {
            if (autres.length === 1 || !window.CommunauteMP || !window.CommunauteMP.ecrireAPlusieurs) { o.aller('messages', autres[0].uid); return; }
            window.CommunauteMP.ecrireAPlusieurs({ sb, moi: S.moi, titre: `Écrire aux membres de ${ville}`, gens: autres.map((g) => ({ id: g.uid, nom: g.nom })), voirMessages: () => o.aller('messages') });
          });
        }
      }
      // On amène la ville ET ses premières fiches à l écran : sur ordinateur, elles tombaient juste sous le bord.
      if (gens && montrer && etat) (window.innerWidth < 1024 ? selVille.closest('.cs-carte__filtre') : etat).scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
    if (selVille) selVille.addEventListener('change', () => filtrer(selVille.value, true));
    boite.querySelectorAll('[data-cs-pt]').forEach((g) => g.addEventListener('click', () => filtrer(String(g.dataset.csPt).split(' · ')[0])));
    if (S.prVille) filtrer(S.prVille.ville);
    // L infobulle d un point
    const bulle = boite.querySelector('[data-cs-bulle]');
    const montrer = (g) => { const r = g.getBoundingClientRect(); const rb = boite.querySelector('.cs-carte__g').getBoundingClientRect(); bulle.textContent = g.dataset.csPt; bulle.hidden = false; bulle.style.left = (r.left + r.width / 2 - rb.left) + 'px'; bulle.style.top = (r.top - rb.top - 8) + 'px'; };
    boite.querySelectorAll('[data-cs-pt]').forEach((g) => { g.addEventListener('mouseenter', () => montrer(g)); g.addEventListener('focus', () => montrer(g)); g.addEventListener('click', () => montrer(g)); g.addEventListener('mouseleave', () => { bulle.hidden = true; }); g.addEventListener('blur', () => { bulle.hidden = true; }); });
    // Se placer / se retirer
    const zone = boite.querySelector('[data-cs-carte-moi]');
    const retirer = boite.querySelector('[data-cs-carte-retirer]');
    if (retirer) retirer.addEventListener('click', async () => { await c.from('profils').upsert({ user_id: S.moi, carte: false, ville: null, ville_pays: null, ville_lat: null, ville_lon: null }, { onConflict: 'user_id' }); carteMembres(boite, o); });
    boite.querySelector('[data-cs-carte-placer]').addEventListener('click', () => {
      zone.innerHTML = `<label class="cs-carte__champ"><small>Ta ville</small><input type="search" data-cs-ville placeholder="Ex. Nantes, Annecy…" autocomplete="off" aria-label="Ta ville"></label>
        <div class="cs-carte__choix" data-cs-ville-choix></div>
        <details class="cs-carte__hors"><summary>Je vis hors de France</summary><div class="cs-carte__btns"><input data-cs-pays placeholder="Pays (ex. Belgique, Indonésie)" maxlength="60" aria-label="Ton pays"><button type="button" class="cs-btn-l" data-cs-pays-ok>Valider</button></div></details>
        <button type="button" class="cm-lien-sourd" data-cs-carte-annuler>Annuler</button>`;
      const champ = zone.querySelector('[data-cs-ville]'); const choix = zone.querySelector('[data-cs-ville-choix]'); champ.focus();
      let att = null;
      champ.addEventListener('input', () => {
        clearTimeout(att); const q = champ.value.trim();
        if (q.length < 2) { choix.innerHTML = ''; return; }
        att = setTimeout(async () => {
          try {
            const r = await fetch(`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q)}&fields=nom,codeDepartement,centre&boost=population&limit=6`);
            const l = r.ok ? await r.json() : [];
            CARTE.resultats = l.filter((x) => x.centre && x.centre.coordinates);
            choix.innerHTML = CARTE.resultats.map((x, i) => `<button type="button" data-cs-ville-i="${i}">${esc(x.nom)} <small>${esc(x.codeDepartement || '')}</small></button>`).join('') || '<p class="cs-sourd">Aucune commune à ce nom.</p>';
          } catch (e) { choix.innerHTML = '<p class="cs-sourd">La recherche de villes ne répond pas, réessaie.</p>'; }
        }, 250);
      });
      choix.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-cs-ville-i]'); if (!b) return;
        const x = CARTE.resultats[+b.dataset.csVilleI]; const [lon, lat] = x.centre.coordinates;
        const { error } = await c.from('profils').upsert({ user_id: S.moi, carte: true, ville: x.nom, ville_pays: null, ville_lat: Math.round(lat * 100) / 100, ville_lon: Math.round(lon * 100) / 100 }, { onConflict: 'user_id' });
        if (error) { choix.innerHTML = `<p class="cm-composer__erreur">Non enregistré : ${esc(error.message)}</p>`; return; }
        carteMembres(boite, o);
      });
      zone.querySelector('[data-cs-pays-ok]').addEventListener('click', async () => {
        const pays = zone.querySelector('[data-cs-pays]').value.trim(); if (pays.length < 2) return;
        await c.from('profils').upsert({ user_id: S.moi, carte: true, ville: null, ville_pays: pays, ville_lat: null, ville_lon: null }, { onConflict: 'user_id' });
        carteMembres(boite, o);
      });
      zone.querySelector('[data-cs-carte-annuler]').addEventListener('click', () => carteMembres(boite, o));
    });
  }

  /* ══ LES DONNÉES POSÉES APRÈS LE RENDU ══════════════════════════════════════ */
  async function brancher(centre, s, o) {
    const { S, esc, sb } = o;
    const c = sb();

    // 16/12 15h02 (Manu) : un replay sans séance publiée s affiche quand même, « quoi qu il arrive » :
    // sa date et « Replay », dans le calendrier et dans la liste du mois. L équipe complète ensuite.
    const listeJours = centre.querySelector('[data-cs-res-jours]');
    const cal = centre.querySelector('.cs-cal');
    const cals = [...centre.querySelectorAll('.cs-cal')]; // ordinateur + version application
    if ((listeJours || cal) && S.resMois) {
      const debut = S.resMois + '-01';
      const fin = new Date(Date.UTC(+S.resMois.slice(0, 4), +S.resMois.slice(5, 7), 0)).toISOString().slice(0, 10);
      const { data } = await c.from('replays').select('id, title, replay_date').gte('replay_date', debut).lte('replay_date', fin).order('replay_date');
      const sessionDe = (t) => (/\b1[3-6]\s?h|apr[èe]s[\s-]?midi|\baprem\b|\bam\b|open\s*us/i.test(t || '') ? 'openus' : /matin|\b[7-9]\s?h\b/i.test(t || '') ? 'matin' : null);
      const seances = [...centre.querySelectorAll('[data-cs-res-seance][data-cs-jour], .cs-cal__c[data-cs-jour] [data-cs-res-seance]')].map((b) => ({ jour: b.dataset.csJour || b.closest('[data-cs-jour]').dataset.csJour, type: b.dataset.csType }));
      // 16/12 15h38 (Manu) : un replay sans séance publiée s affiche comme une séance (sa session et son
      // résultat lus dans le titre du replay, « No signal » compris), pas comme un carré « Replay ».
      const orphelins = {};
      (data || []).filter(estReplayDeSeance).forEach((r) => {
        const du = seances.filter((x) => x.jour === r.replay_date);
        const ss = sessionDe(r.title);
        const couvert = ss ? du.some((x) => x.type === ss) : du.length > 0;
        if (!couvert) (orphelins[r.replay_date] = orphelins[r.replay_date] || []).push({ id: r.id, type: ss || 'matin', lu: /\bno\s*(trade|signal)\b/i.test(r.title || '') ? { r: null, sans: /signal/i.test(r.title) ? 'No signal' : 'No trade' } : lireResultats(String(r.title || '').replace(/^\s*\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\s*-?/, '')) });
      });
      const ouvrir = (jour, ids) => { if (window.openReplayDayModal) window.openReplayDayModal(jour, ids); };
      const court = (lu) => (lu.r != null ? `${lu.r > 0 ? '+' : lu.r < 0 ? '−' : ''}${Math.abs(lu.r).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} R` : lu.sans ? (/signal/i.test(lu.sans) ? 'NS' : 'NT') : '·');
      Object.keys(orphelins).forEach((jour) => {
        const cellules = cals.map((k) => k.querySelector(`.cs-cal__c[data-cs-jour="${jour}"]`)).filter(Boolean);
        orphelins[jour].forEach((o) => {
          cellules.forEach((cellule) => {
            cellule.querySelectorAll('.cs-cal__f').forEach((x) => x.remove());
            cellule.classList.add('a-seance');
            const b = document.createElement('button');
            b.type = 'button'; b.className = `cs-cal__s ${o.lu.r > 0 ? 'est-pos' : o.lu.r < 0 ? 'est-neg' : ''}`; b.title = TYPES[o.type].nom;
            b.innerHTML = `${TYPES[o.type].ic}<em>${esc(court(o.lu))}</em>`;
            b.addEventListener('click', () => ouvrir(jour, [o.id]));
            // Matin avant après-midi, comme les séances publiées.
            if (o.type === 'matin' && cellule.querySelector('.cs-cal__s')) cellule.insertBefore(b, cellule.querySelector('.cs-cal__s')); else cellule.appendChild(b);
          });
          if (listeJours) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'cs-res__j'; b.dataset.csJour = jour;
            b.innerHTML = `<span>${TYPES[o.type].ic}</span><span class="cs-res__jt"><b>${esc(capital(new Date(jour + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })))}</b><small>${TYPES[o.type].court}</small></span>${o.lu.r != null ? pastilleR(o.lu.r) : o.lu.sans ? `<span class="cs-pill">${esc(o.lu.sans)}</span>` : ''}`;
            b.addEventListener('click', () => ouvrir(jour, [o.id]));
            const apres = [...listeJours.children].find((x) => (x.dataset.csJour || '') < jour);
            listeJours.insertBefore(b, apres || null);
          }
        });
      });
    }

    // Reels éducatifs : clic droit sur une série (coachs) → Modifier / Supprimer.
    centre.querySelectorAll('[data-cs-serie-menu]').forEach((bloc) => bloc.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      document.querySelectorAll('.cm-menu-salon, .cm-menu-salon__voile').forEach((x) => x.remove());
      const id = bloc.dataset.csSerieMenu;
      const voile = document.createElement('div'); voile.className = 'cm-menu-salon__voile';
      const menu = document.createElement('div'); menu.className = 'cm-menu-salon'; menu.setAttribute('role', 'menu');
      menu.innerHTML = `<button type="button" role="menuitem" data-cm-modifier="${esc(id)}"><span class="cm-menu-salon__coche">✎</span><span><b>Modifier</b></span></button>
        <button type="button" role="menuitem" data-cm-supprimer="${esc(id)}"><span class="cm-menu-salon__coche">🗑</span><span><b>Supprimer</b></span></button>`;
      const fermer = () => { voile.remove(); menu.remove(); document.removeEventListener('keydown', echap, true); };
      const echap = (k) => { if (k.key === 'Escape') fermer(); };
      voile.addEventListener('click', fermer); voile.addEventListener('contextmenu', (k) => { k.preventDefault(); fermer(); });
      menu.addEventListener('click', () => setTimeout(fermer, 0));
      (document.getElementById('communauteApp') || document.body).append(voile, menu);
      const r = menu.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(e.clientX, innerWidth - r.width - 8)) + 'px';
      menu.style.top = Math.max(8, Math.min(e.clientY, innerHeight - r.height - 8)) + 'px';
      document.addEventListener('keydown', echap, true);
    }));

    // 16/12 (Manu) : la carte « Voir le replay » dans la fiche d une séance. Le replay du même jour
    // et de la même session (« Matin » / « 15h » dans son titre) ; sinon tous les replays du jour.
    const rep = centre.querySelector('[data-cs-replay-jour]');
    if (rep) {
      const jour = rep.dataset.csReplayJour, type = rep.dataset.csReplayType;
      const { data } = await c.from('replays').select('id, title, thumbnail_url, duration_seconds').eq('replay_date', jour).order('created_at');
      const tous = (data || []).filter(estReplayDeSeance);
      const deLaSession = tous.filter((r) => (type === 'openus' ? /\b1[3-6]\s?h|apr[èe]s[\s-]?midi|\baprem\b|\bam\b|open\s*us/i : /matin|\b[7-9]\s?h\b/i).test(r.title || ''));
      const liste = deLaSession.length ? deLaSession : tous;
      if (liste.length && rep.isConnected) {
        const r0 = liste[0];
        rep.innerHTML = `<button type="button" class="cs-replay" data-cs-replay-ouvrir>
          <span class="cs-replay__img">${r0.thumbnail_url ? `<img src="${esc(r0.thumbnail_url)}" alt="" loading="lazy">` : ''}<span class="cs-replay__play"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span></span>
          <span class="cs-replay__t"><b>Voir le replay</b><small>${liste.length > 1 ? `${liste.length} vidéos de la séance` : 'Les sujets de la séance et la vidéo'}${r0.duration_seconds ? ' · ' + Math.round(r0.duration_seconds / 60) + ' min' : ''}</small></span>
          <span class="cs-replay__fl" aria-hidden="true">›</span></button>`;
        rep.hidden = false;
        rep.querySelector('[data-cs-replay-ouvrir]').addEventListener('click', () => { if (window.openReplayDayModal) window.openReplayDayModal(jour, liste.map((r) => r.id)); });
      }
    }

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

    // Les podiums : toujours un podium visible. Si la semaine en cours n a encore personne
    // de classé (un lundi matin), on montre celui de la semaine dernière.
    const pod = centre.querySelector('[data-cs-podiums]');
    if (pod) {
      const passees = S.onglet === 'passees';
      const typ = S.onglet === 'discipline' ? 'discipline' : 'implication';
      const photos = async (ds) => { if (window.T360Profil) await window.T360Profil.chargerPhotos(ds.flatMap((d) => [...(d.discipline || []), ...(d.implication || [])]).map((x) => x.id).filter(Boolean)); };
      const marches = (liste, petit) => `<div class="cs-pd ${petit ? 'cs-pd--petit' : ''}">${[liste[1], liste[0], liste[2]].map((x, i) => {
        const rg = ['2', '1', '3'][i];
        if (!x) return `<div class="cs-pd__col est-vide"><div class="cs-pd__marche cs-pd__marche--${rg}"><span class="cs-pl">${rg}</span></div></div>`;
        const av = window.T360Profil && x.id ? window.T360Profil.avatar(x.id, x.nom, 'cs-pd__av') : `<span class="cs-pd__av">${esc(o.initiales(x.nom))}</span>`;
        return `<div class="cs-pd__col ${rg === '1' ? 'est-premier' : ''}">${rg === '1' && !petit ? '<span class="cs-pd__couronne" aria-hidden="true">👑</span>' : ''}${av}<b>${esc(x.nom)}${x.moi ? ' (toi)' : ''}</b>${petit ? '' : `<small>${esc(x.detail)}</small>`}
          <div class="cs-pd__marche cs-pd__marche--${rg}"><span class="cs-pl">${rg}</span></div></div>`;
      }).join('')}</div>`;
      // Le podium de la semaine et l historique : la note des membres sur 100, celle du podium du samedi
      // (04/01/2027). La discipline reste calculée dans le journal.
      const avecId = (l) => l.map((x) => ({ ...x, id: x.user_id, moi: x.user_id === S.moi, detail: x.score != null ? `${String(x.score).replace('.', ',')} / 100` : '' }));
      if (passees) {
        const { data: h } = await c.from('podium_hebdo').select('semaine, classement').order('semaine', { ascending: false }).limit(12);
        const sem = (h || []).map((x) => ({ ...x, l: avecId(x.classement || []) }));
        if (window.T360Profil) await window.T360Profil.chargerPhotos(sem.flatMap((x) => x.l.map((y) => y.id)).filter(Boolean));
        pod.innerHTML = sem.length ? `<div class="cs-pd-hist">${sem.map((x) => `<section class="cs-pd-sem"><div class="cs-pd-sem__t">Podium du samedi ${new Date(x.semaine + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })}</div>
          ${marches(x.l.slice(0, 3), true)}${x.l.length > 3 ? `<p class="cs-sourd cs-pd-suite">${x.l.slice(3, 5).map((y) => `${y.rang}. ${esc(y.nom)}`).join(' · ')}</p>` : ''}</section>`).join('')}</div>`
          : '<p class="cs-sourd">L’historique se remplit chaque samedi.</p>';
      } else if (typ === 'implication') {
        try {
          const { data: ses } = await c.auth.getSession();
          const r = await fetch('/api/coach/membres', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ses && ses.session && ses.session.access_token}` }, body: JSON.stringify({ action: 'podium_tableur' }) });
          const j = await r.json();
          if (!r.ok || !j.ok) throw new Error(j.motif || r.status);
          const l = avecId(j.resultat.classement || []);
          if (window.T360Profil) await window.T360Profil.chargerPhotos(l.map((x) => x.id).filter(Boolean));
          const moi = l.find((x) => x.moi);
          pod.innerHTML = `<section class="cs-podium"><div class="cs-podium__t">🏆 Podium Trader 360</div>
            ${l.length ? marches(l.slice(0, 3), false) : '<p class="cs-sourd">Pas encore de classement.</p>'}
            ${l.length > 3 ? `<ol class="cs-pd-liste" start="4">${l.slice(3, 10).map((x) => `<li class="${x.moi ? 'est-moi' : ''}"><span>${esc(x.nom)}${x.moi ? ' (toi)' : ''}</span><b>${esc(x.detail)}</b></li>`).join('')}</ol>` : ''}
            <p class="cs-sourd cs-podium__s">La note sur 100, la même que le podium du samedi. Tenue du journal 35, scoring trader 20, formation 13, lives 10, entraide 8, ambassadeur 7, témoignage 5, comptabilité 2. Le maximum dépend du compte que tu trades. Démo 20, challenge 50, financé 75, financé avec un payout de moins de 30 jours 100. Les montants gagnés ne comptent pas.</p></section>
            ${moi ? '' : '<section class="cs-card cs-moi"><div class="cs-x"><div class="cs-card__h">Pour monter au classement</div><div class="cs-sourd">Remplis ton journal chaque jour, viens en live, avance dans la formation et aide les autres membres.</div></div><button type="button" class="cs-btn-l" data-cm-quitter-vers="checklist">Ma checklist du jour</button></section>'}`;
        } catch (e) { pod.innerHTML = `<p class="cm-vide">Le classement n’a pas pu être lu : ${esc(e.message)}</p>`; }
      } else {
        let { data: d, error } = await c.rpc('podium_semaine', { decalage: 0 });
        if (error || !d) { pod.innerHTML = '<p class="cm-vide">Les podiums n’ont pas pu être calculés.</p>'; return; }
        let precedente = false;
        if (!(d[typ] || []).length) {
          const r = await c.rpc('podium_semaine', { decalage: 1 });
          if (r.data && (r.data[typ] || []).length) { precedente = true; d = Object.assign({}, r.data, { moi: d.moi }); }
        }
        await photos([d]);
        const liste = d[typ] || [];
        const moi = d.moi;
        const rang = moi && moi['rang_' + typ];
        pod.innerHTML = `<section class="cs-podium"><div class="cs-podium__t">${typ === 'discipline' ? '🎯 Podium discipline' : '🏆 Podium de la semaine'} · ${precedente ? 'semaine dernière, ' : ''}${fmtSem(d)}</div>
          ${liste.length ? marches(liste, false) : '<p class="cs-sourd">Personne n’est encore classé : le podium se remplit au fil des jours.</p>'}
          ${precedente ? '<p class="cs-sourd cs-podium__s">Personne n’est encore classé cette semaine : voici le podium de la semaine dernière.</p>' : ''}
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

    // FAQ : la recherche filtre les cartes de la liste (masquage en !important, cf. CLAUDE.md)
    const fq = centre.querySelector('[data-cs-faq-cherche]');
    if (fq) fq.addEventListener('input', () => {
      const mots = fq.value.toLowerCase().split(/\s+/).filter((x) => x.length > 1);
      let n = 0;
      centre.querySelectorAll('.cm-post[data-cm-texte]').forEach((d) => {
        const ok = !mots.length || mots.every((w) => d.dataset.cmTexte.includes(w));
        if (ok) { d.style.removeProperty('display'); n++; } else d.style.setProperty('display', 'none', 'important');
      });
      const rien = centre.querySelector('[data-cs-faq-rien]'); if (rien) { if (n > 0) rien.style.setProperty('display', 'none', 'important'); else { rien.hidden = false; rien.style.removeProperty('display'); } }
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
          box.innerHTML = notes.length ? `<div class="cs-sugg__t">💡 Ta question a peut-être déjà sa réponse</div>${notes.map((x, i) => `<details class="cs-sugg__r" ${i === 0 ? 'open' : ''}><summary>${esc(premiere(x.m.contenu))}</summary>
            <div class="cs-sugg__rep">${o.texte(reste(x.m.contenu))}</div>
            <button type="button" class="cs-lien-sourd" data-cm-aller="faq" data-cm-cible="${esc(x.m.id)}">Voir dans la FAQ</button></details>`).join('')}
            <p class="cs-sourd cs-sugg__p">Ça ne répond pas à ta question ? Pose-la quand même, un coach te répond.</p>` : '';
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
    // 22/12 (Manu) : arrivé depuis « Partager » sur un trade de l Accueil, ce trade est déjà coché.
    if (soum && S.tradeAPartager) { const id = S.tradeAPartager; S.tradeAPartager = null; ouvrirPicker(centre, o, id); }

    // Succès : ouvrir le composer
    const ps = centre.querySelector('[data-cs-partager-succes]');
    if (ps) ps.addEventListener('click', () => { const t = centre.querySelector('[data-cm-saisie]'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } });

    // Livres : déplier le résumé, afficher les 10 concepts clés sur place
    centre.querySelectorAll('[data-cs-livre-plus]').forEach((b) => b.addEventListener('click', () => {
      const t = b.closest('.cs-livre').querySelector('[data-cs-livre-texte]'); const ouvert = t.classList.toggle('est-ouvert');
      b.textContent = ouvert ? 'Réduire' : 'Lire la suite';
    }));
    centre.querySelectorAll('[data-cs-concepts]').forEach((b) => b.addEventListener('click', async () => {
      const boite = b.closest('.cs-livre').querySelector('[data-cs-concepts-boite]');
      if (!boite.hidden) { boite.hidden = true; return; }
      boite.hidden = false; boite.innerHTML = '<p class="cm-attente">Chargement…</p>';
      try {
        const r = await fetch(b.dataset.csConcepts);
        if (!r.ok) throw new Error(r.status);
        boite.innerHTML = `<div class="cs-livre__ct">${o.texte((await r.text()).trim())}</div>`;
      } catch (e) { boite.innerHTML = `<p class="cm-vide">Le fichier n’a pas pu être chargé. <a href="${esc(b.dataset.csConcepts)}" target="_blank" rel="noopener">L’ouvrir</a></p>`; }
    }));

    // Présentations : la carte des membres
    const carte = centre.querySelector('[data-cs-carte]');
    if (carte) carteMembres(carte, o).catch((e) => { carte.innerHTML = `<p class="cm-vide">La carte n’a pas pu être chargée.</p>`; console.warn('[CARTE]', e && e.message); });

    // Présentations : retirer le tri par ville dans « Membres »
    centre.querySelectorAll('[data-cs-pr-tout]').forEach((b) => b.addEventListener('click', () => { o.S.prVille = null; o.rendreSalon(); }));
    // Présentations : déplier le texte d une carte
    brancherPlus(centre);

    // Résultats : changer de mois
    centre.querySelectorAll('[data-cs-res-mois]').forEach((b) => b.addEventListener('click', () => { if (!b.dataset.csResMois) return; S.resSens = b.classList.contains('cs-cal__nav') ? (b.getAttribute('aria-label') === 'Mois suivant' ? 'g' : 'd') : null; S.resMois = b.dataset.csResMois; S.resSeance = null; o.rendreSalon(); }));
    // Glisser sur le mois ouvert (application) : vers la gauche = mois suivant, vers la droite = mois précédent.
    const glisse = centre.querySelector('[data-cs-res-glisse]');
    if (glisse) {
      const bloc = glisse.closest('.cs-res__m') || glisse;
      let x0 = null; let y0 = 0;
      bloc.addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
      bloc.addEventListener('touchend', (e) => {
        if (x0 == null) return; const t = e.changedTouches[0]; const dx = t.clientX - x0; const dy = t.clientY - y0; x0 = null;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        const cible = glisse.querySelector(`.cs-cal__nav[aria-label="${dx < 0 ? 'Mois suivant' : 'Mois précédent'}"]`);
        if (!cible || cible.disabled || !cible.dataset.csResMois) return;
        S.resSens = dx < 0 ? 'g' : 'd'; S.resMois = cible.dataset.csResMois; S.resSeance = null; o.rendreSalon();
        const neuf = document.querySelector('#communauteApp .cs-res__m.est-ouvert');
        if (neuf) neuf.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }, { passive: true });
    }
    S.resSens = null;
    centre.querySelectorAll('[data-cs-res-seance]').forEach((b) => b.addEventListener('click', () => { S.resSeance = b.dataset.csResSeance; o.rendreSalon(); centre.scrollTop = 0; }));
    const rr = centre.querySelector('[data-cs-res-retour]'); if (rr) rr.addEventListener('click', () => { S.resSeance = null; o.rendreSalon(); });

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
  async function ouvrirPicker(centre, o, choisi) {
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
      ${liste.length ? `<div class="cs-picker__l">${liste.map((t, i) => { const p = piece(t); return `<label class="cs-picker__t"><input type="radio" name="cs-trade" value="${i}" ${choisi && String(t.id) === String(choisi) ? 'checked' : ''}>
        <span><b>${esc([p.symbole, p.sens, p.heure].filter(Boolean).join(' · '))}</b> <span class="cs-sourd">${esc(p.date)}</span></span>
        ${p.methode ? '<span class="cs-tag cs-tag--meth">Méthode</span>' : p.hors_methode ? '<span class="cs-tag">Hors méthode</span>' : ''}${p.r != null ? pastilleR(p.r) : ''}</label>`; }).join('')}</div>
        <textarea data-cs-picker-q rows="2" maxlength="4000" placeholder="Ta question au coach : « Entrée trop tôt ? », « Stop au bon endroit ? »…"></textarea>
        <label class="cs-picker__photo">Ajouter une capture<input type="file" accept="image/*" data-cs-picker-photo></label>
        <div class="cs-picker__p"><span class="cs-sourd">Visible par le groupe, résultat en R, sans montant en dollars.${liste.some((t) => !risque(t.account_id)) ? ' Pour afficher le R, renseigne le risque par trade de ton compte.' : ''}</span><button type="button" class="cs-btn-g" data-cs-picker-envoyer>Envoyer au coach</button></div>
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
      const p = piece(liste[+sel.value]);
      const photo = box.querySelector('[data-cs-picker-photo]').files[0];
      if (photo) {
        try { p.images = await o.deposerPhotos([photo]); p.app = true; if (!p.images.length) throw new Error('vide'); }
        catch (x) { env.disabled = false; err.textContent = 'La capture n’a pas pu être envoyée. Réessaie, ou retire-la.'; err.hidden = false; return; }
      }
      const { error: e } = await c.from('communaute_messages').insert({ salon_id: 'positions', contenu: q, piece: p });
      env.disabled = false;
      if (e) { err.textContent = 'Non envoyé : ' + e.message; err.hidden = false; return; }
      o.recharger();
    });
  }

  window.CommunauteSalons = {
    /* 25/12 9h35 (Manu, capture) : deux blocs « NOUVEAU » (série 7 partie 9, série 8 partie 1) traînaient seuls en
       bas de Reels éducatifs. Ils sont SUPPRIMÉS en base depuis le 15 et le 16/12, mais ces vues en cartes
       affichaient tout ce qu elles recevaient, supprimé ou non. Elles ne reçoivent plus que les ressources en vie. */
    vue: (s, o, visibles) => { const f = VUES[s.id]; return f ? f(s, o, EN_VIE.includes(s.id) ? visibles.filter((m) => !m.supprime) : visibles) : null; },
    brancher: (centre, s, o) => { brancher(centre, s, o).catch((e) => console.warn('[COMMUNAUTÉ] vue', s.id, e && e.message)); },
    _resultatR: resultatR,
    _lire: (t) => lireResultats(t),
    _session: (t) => sessionDuTexte(t),
    _seances: (S) => construireSeances(S), // pour les bancs d essai // pour les bancs d essai
  };
})();
