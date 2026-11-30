---
name: revue-ux-complete
description: Revue UX complète et autonome d'un site, logiciel ou app : référentiel visuel, audit par profil, lots de refonte détaillés, suivi quotidien. Adaptée à l'identité, à l'usage et au public.
---

# Revue UX complète et autonome

Objectif : auditer un produit numérique de bout en bout sous l'angle de l'expérience utilisateur, fixer un référentiel visuel unique, puis produire des refontes par lots, décrites assez précisément pour qu'un agent de développement les applique sans question, et suivre leur prise en compte chaque jour.

Règle d'or : mesurer, ne pas deviner. Chaque défaut cité s'appuie sur une capture, une mesure de code ou une ligne de fichier. Ne jamais inventer une fonctionnalité, une donnée ou un écran. Ce qui n'a pas de fonctionnalité réelle derrière lui est retiré ou marqué « À valider ».

## 0. Cadrage (poser au plus 3 questions, sinon prendre des défauts et les écrire)

Collecter ou déduire du code et des documents du projet :
- **Identité souhaitée** : couleurs, typographie, ton, formes, logo, tout guide de style existant (chercher d'abord une compétence de style du projet et la charger ; elle prime sur tout choix de ce document).
- **Usage** : tâches principales par profil, fréquence, contexte (bureau, mobile, terrain, urgence), niveau de contrainte (métier réglementé, santé, finance).
- **Public cible** : profils, âge, aisance numérique, accessibilité nécessaire, langue.
- **Périmètre** : sites, apps, profils, surfaces (web, mobile, e-mails, PDF).
- **Accès** : dépôts de code, comptes de démonstration, captures existantes, environnement de préproduction. Vérifier que les données sont fictives avant toute capture.
- **Canal de livraison** : tickets du dépôt, documents, commentaires de PR, tâche programmée.
- **Autonomie accordée** : si l'utilisatrice dit de ne pas attendre sa validation, publier directement et lister les décisions ouvertes à la fin.

## 1. Référentiel visuel unique

Produire un fichier `REFERENTIEL` (dans le dépôt de documentation) qui devient la source de vérité :
1. Jetons : couleurs (fond, surface, bordure, texte, secondaire, action, états succès/attente/info/neutre/danger), mode sombre, typographie (famille, échelle, graisses), rayons, ombres, espacements, hauteurs de contrôles (44 px minimum tactile).
2. Tableau unifié des statuts : statut, ton, icône, libellé. Aucun statut porté par la couleur seule.
3. Composants : bouton, champ, carte, pastille, onglets segmentés, liste, tableau, modale, bandeau d'état, état vide, chargement, erreur, fenêtre de confirmation.
4. Structure : coque (menu, en-tête, fil d'Ariane), grille, largeurs maximales, comportement responsive, mobile.
5. Formats et rédaction : dates, nombres, valeurs vides (« Non renseigné »), pluriels, casse des libellés, accents, pas d'émoji, pas de tiret cadratin, vouvoiement ou tutoiement.
6. Questions ouvertes : tout choix non tranché est listé avec sa recommandation.

Si plusieurs systèmes de style coexistent (jetons différents par produit), les recenser et choisir la cible, ne pas les additionner.

## 2. Inventaire des écrans

Pour chaque profil et chaque surface : liste des routes ou écrans, fichier source, rôle, état (existant, partiel, vide). Ajouter un tableau de mesures par fichier. Fichier `INVENTAIRE-ECRANS`.

## 3. Preuves : mesures et captures

Mesures de code (scripts réutilisables, mêmes comptages à chaque passage) : couleurs codées en dur, classes de palette hors jetons, `select` ou champs date natifs, `alert` et `confirm` natifs, émojis, dégradés, formats de nombre ou de date ad hoc, « N/A », libellés d'accessibilité manquants, rayons divergents, fichiers de plus de 400 lignes.

Captures : lire celles qui existent ; sinon demander une campagne de captures automatisées (tests de navigation, tous profils, clair et sombre, largeurs 1920, 1440, 1024, 390), publiée dans le dépôt de documentation. Dire clairement à l'utilisatrice quand la revue repose surtout sur le code faute de captures.

## 4. Audit par grille

Pour chaque écran, noter par catégorie, avec preuve :
1. **Hiérarchie** : l'information principale est la plus grande et la plus visible, une seule action principale visible sans défiler.
2. **Guidage** : l'utilisateur sait où il en est et ce qui suit, pas de cul-de-sac.
3. **Cohérence** : jetons, composants, vocabulaire, icônes identiques d'un écran à l'autre.
4. **Lisibilité** : tailles (pas sous 11 px), contrastes AA, densité, espacement, longueur des lignes, troncatures.
5. **Mise en page** : superpositions, contenu coupé, éléments flottants qui masquent, vides démesurés, sticky qui rogne, clavier mobile.
6. **États** : chargement, vide, erreur, hors ligne, succès, confirmation d'action sensible.
7. **Contenu** : libellés clairs, jargon, accents, fautes, doublons d'information, majuscules abusives.
8. **Accessibilité** : clavier, focus visible, libellés, cible tactile, couleur seule, taille de texte système.
9. **Responsive et mobile** : adaptation 1024 et 390 px, zones sûres, barre d'onglets.
10. **Confiance** : pour un domaine sensible (santé, argent, administration), ton rassurant, preuves visibles, aucune information alarmante inutile.

Trouver la **cause racine** (ex. un composant partagé, un espace réservé au clavier qui ne se libère pas) avant de décrire la correction : un défaut répété se corrige une fois, dans le socle.

## 5. Découpage en lots

Ordre : socle (jetons, composants partagés, coque) d'abord, puis surfaces par profil, par ordre d'usage et de gravité, puis captures et recette. Un lot = un thème cohérent, une PR relisible.

Chaque lot contient :
- Objectif et profils concernés.
- Fichiers et composants à modifier (chemins réels).
- Description écran par écran : avant (défaut mesuré), après (comportement et valeurs exactes : couleurs, tailles, marges, textes).
- Ce qui n'existe pas dans le code : retiré ou « À valider ».
- Critères d'acceptation vérifiables (captures avant/après, tests de navigation, zéro occurrence de tel motif).
- Niveau de risque, dépendances, points d'arrêt de validation.

Les lots se rédigent dans le dépôt de documentation ; une demande de travail par surface et par dépôt est publiée dans le gestionnaire de tickets avec libellés de type, priorité et risque, plus un ticket de suivi général qui les liste.

## 6. Corrections directes (cas d'un défaut isolé)

Si l'utilisatrice signale un écran précis (capture) : retrouver le fichier, établir la cause racine, corriger si le défaut est petit et local (branche, vérifications du projet, PR, fusion selon les règles du dépôt), sinon ouvrir un ticket détaillé. Toujours dire si le correctif n'est pas testé sur l'appareil réel et comment le vérifier. Ne pas modifier les fichiers de règles du projet.

## 7. Suivi quotidien en autonomie

Créer une tâche programmée (une fois par jour, heure hors pointe) dont le texte est autonome et contient : relire le journal de suivi, relancer les mêmes mesures, comparer aux valeurs de la veille, lire les PR fusionnées et les captures nouvelles, commenter les PR qui s'écartent du référentiel avec preuve, ouvrir une demande pour tout nouveau défaut, mettre à jour le journal `SUIVI` par PR dans le dépôt de documentation, notifier seulement si quelque chose est cassé ou bloqué. Limites strictes : jamais modifier le code applicatif, jamais fusionner, jamais fermer les tickets d'autrui, jamais toucher aux fichiers de règles, aucun secret, aucune donnée réelle.

## 8. Livrables et communication

Résumé court à l'utilisatrice : ce qui est publié (liens), ce qui est mesuré, limites connues, décisions ouvertes (une ligne chacune avec recommandation), prochaine étape. Pas de récit des étapes. Ton direct, factuel, sans formules creuses, sans tiret cadratin, sans émoji. Vérifier chaque chiffre cité avant de l'écrire.

## Garde-fous

- Données fictives uniquement ; sinon demander avant de capturer.
- Aucune dépense ni création de compte sans accord.
- Respecter les règles du dépôt (branches, PR, vérifications) ; ne jamais pousser sur la branche principale.
- Signaler honnêtement ce qui n'a pas été vérifié.
