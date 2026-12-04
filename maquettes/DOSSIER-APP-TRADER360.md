# Dossier · Application Trader 360

Phase de réflexion (Nadir + Claude). Rien n'est en création. Ce fichier rassemble les décisions et les idées au fil des échanges, pour le jour où on construira.

Dernière mise à jour : 01/12/2026.

## Principe

- Une application Trader 360 (App Store, Google Play) **et** une version web, avec le même identifiant que le journal aujourd'hui.
- Menu principal : **Accueil · Journal · Formation · Communauté · Live**.
- La Communauté remplace Discord.
- L'ordinateur compte autant que le téléphone : beaucoup d'élèves tradent sur deux écrans.
- Charte du site : noir et or, avec un thème sombre et un thème clair crème.
- Fond sombre : un anthracite neutre légèrement éclairé, ni noir pur ni bleuté (retour de Nadir du 27/11).

## Droits d'accès (décision de Nadir, 01/12/2026)

- Deux droits séparés : **l'accompagnement** (Journal, Communauté, Live) et **la formation**.
- À la fin de l'accompagnement, beaucoup de membres gardent **la formation seule**. Leur menu devient **Accueil · Formation**, et leur Accueil ne montre que la formation, leur lien d'affiliation et les codes partenaires.
- Côté base, la Communauté refuse tout membre sans accompagnement (`est_membre_actif()` exige `a_acces_journal()`). Le menu n'est qu'un confort, la sécurité est dans la RLS.
- ⚠️ Le Live est aujourd'hui une page de l'espace Formation (`Formation.ouvrir('live')`) : un membre « formation seule » peut encore l'ouvrir depuis la Formation. À arbitrer avec Manu.

## Maquettes (dossier `maquettes/`)

| Fichier | Contenu |
|---|---|
| `app-accueil-ordinateur.html` | Page d'accueil : bandeau du live du jour, codes d'affiliation et promo, checklist, résumé de la dernière séance, prochain live avec rappel 10 min avant, compte prop firm. |
| `app-communaute-ordinateur.html` | Communauté : salons cliquables, chaque salon découpé en onglets. |
| `app-resultats-seance.html` | Résultats des séances : vue élève (calendrier, cartes, fiche) et vue coach (publier en collant un texte). |

## Communauté : organisation des salons

- **Essentiel** : Annonces · Planning et événements (dont un onglet Événements communautaires) · FAQ
- **Trading** : Résultats des séances · Positions à corriger · Questions
- **Psychologie** : Mental et émotions · Pièges à éviter
- **Réussites** : Podiums (de la semaine et discipline) · Succès et témoignages (évaluations validées, payouts, témoignages, paliers)
- **Ressources** : Bibliothèque (reels éducatifs, code de l'indicateur, livres, archives du plan 7h) · Boutique Trader 360 · lien vers le site trader360.fr
- **Communauté** : Présentations (avec photo) · Café · Écosystème 360 · Ambassadeurs · Idées et suggestions
- **Coachs** : Équipe · Gestion des accès (rôles, permissions salon par salon, modération)

Règles retenues :

- Chaque salon a de vrais onglets bien visibles, pas de petites étiquettes.
- Le panneau de droite (FAQ et membres en ligne) n'apparaît que dans Questions et FAQ.
- L'or reste un accent.
- Les podiums classent la discipline et l'implication, jamais les gains.
- Les payouts : le montant peut être masqué par le membre, le justificatif est vérifié par un coach, et le rappel du risque est présent.

## Résultats des séances

**Côté élève**

- **Vue d'ensemble** :
  - 4 chiffres du mois : résultat en R, séances en live, séances positives, trades pris ;
  - un **calendrier** du mois, chaque jour avec la séance du matin et celle de l'après-midi ;
  - un filtre Matin / Après-midi ;
  - les **dernières séances en petites cartes**.
- **Fiche d'une séance**, au clic :
  - bilan, graphique avec les trades numérotés, une carte par trade, courbe de la séance en R ;
  - la leçon, avec un bouton « Noter dans mon journal » ;
  - les réactions et les commentaires.
- Rappel du risque en bas de chaque écran qui montre des résultats.

**Côté coach**

- **Coller un texte brut** (celui de ChatGPT ou un message Discord), puis « Mettre en forme ». L'app range tout :
  - le titre donne la séance, la date et l'heure ;
  - chaque « Trade N : xR » donne une ligne, avec un setup deviné ;
  - le bilan se calcule tout seul, et l'arrondi est proposé ;
  - le texte après « Bilan » devient la leçon.
- Dans l'app réelle, une IA fera ce rangement même sur un texte moins structuré.
- Autre voie : **importer les trades depuis le journal du coach** (R, heure, capture).
- Options : notifier les membres, épingler, programmer la publication, rappel du risque.

## Idées notées, à arbitrer

1. **Live entre membres** : dans l'onglet Live, ouvert par les membres et modéré par les coachs. À voir avec Manu.
2. **Messages privés** : entre membres et avec les coachs, ou seulement avec les coachs ? À décider.
3. **Accueil des nouveaux** : un parcours en 3 étapes (se présenter, lire les règles, installer l'indicateur).
4. **Notifications** : couper un salon, et un « mode séance » silencieux pendant le live.
5. **Recherche ⌘K** dans toute la communauté.
6. **Export des données Discord** : à faire avant la bascule, pour remplir la FAQ avec les vraies questions.

## À fournir plus tard

- Les vrais prix de la boutique.
- Le calcul exact du podium hebdomadaire de Discord.
- L'identifiant du serveur Discord pour l'export.

## Retours de la réunion Nadir + Manu (02/12/2026), à livrer par lots

**Lot 1. Accueil, menu du haut, espaces**
- Accueil : les 4 chiffres tout en haut, sous « Bonjour » ; Prochain live à gauche, À surveiller à droite ; carte « Le brief du jour » ; pastille « Annonce du jour » à côté de la checklist, seulement s il y a une annonce non lue ; « Personnaliser le dashboard » (engrenage dans le menu du haut) pour déplacer et masquer les blocs.
- Menu du haut : logo Trader 360 à la taille de celui de l espace membre ; l interrupteur de thème de l espace membre à la place de la lune ; le zoom ; pour les coachs, « Espace coach » ET « Mon journal » (mode coach / mode perso).
- Espace membre : retirer le logo, Live, Revenir à l espace coach, Se déconnecter, le thème (tout est dans le menu du haut).
- Journal : retirer le logo au-dessus de Formation, le bouton Formation, le thème, le zoom (dans le menu du haut).

**Lot 2. Planning éditable** : palette de blocs prêts (Live Nadir 2 h, Live Manu 2 h, Coaching 2 h, Webinaire, Événement) à glisser sur la grille ; étirer / réduire la durée ; naviguer d une semaine à l autre (semaines suivantes vides tant qu elles ne sont pas remplies).

**Lot 3. Communauté, mise en page Discord**
- Colonne des salons redimensionnable.
- Dans chaque salon : en-tête et onglets FIXES, la discussion défile dessous.
- Colonne des publications (cartes) à gauche du fil, comme les forums Discord : Annonces, Résultats, Positions, Questions.
- Planning → « Événements » (le planning est sur l Accueil). FAQ et Psychologie (Mental, Pièges) rangés dans Ressources. Retirer le panneau « en ligne ». Retirer le salon Équipe (cadenas).
- Résultats des séances : vue d ensemble avec calendrier, un clic mène au résumé de la séance ; présentation en publications.
- Questions : repérer si la question est déjà dans la FAQ et donner la réponse directe.
- Podiums : visuel « Instagram » à trois marches.
- Présentations : photos toutes au même format, plus petites, aucun texte sur la photo.
- Archives des plans : sortir de l application, archive dans Google Drive.

**Lot 4. Administration de la communauté (Nadir, Manu, Coach Principal uniquement)**
- Déplacer les salons (glisser), les changer de catégorie, renommer les catégories.
- Rôles et permissions salon par salon, DANS l application (plus de page séparée).
- Mentions : « @trader360 » notifie tout le monde, « @Prénom » notifie la personne ; réponses directes à un message.
- Côté membre : activer ou couper les alertes salon par salon.

**Lot 5. Relier mon Discord** (rattachement sûr de l historique et de la photo).

À fournir : l adresse de production de la salle live de Manu (aperçu : t360-live-test.vercel.app).

### Lot 6 : la première connexion au nouvel espace (demande de Nadir, 02/12, à faire après les lots 3 à 5)
Parcours imposé, dans cet ordre, avant d'accéder à l'espace :
1. **Relier son Discord** (lot 5, OAuth `identify`), avec la consigne de renommer son pseudo en **Prénom + initiale du nom** (« Johan D. ») : plusieurs « Johan » ou un « yo » ne permettent pas de savoir qui parle.
2. **Regarder la vidéo de présentation de l'univers** (tournée par Nadir), **80 % minimum** du visionnage réel avant que l'accès s'ouvre. Mesure côté lecteur (temps réellement joué, pas la position du curseur : un saut en fin de vidéo ne compte pas), état enregistré en base pour ne la montrer qu'une fois.
À fournir : la vidéo (Vimeo).
