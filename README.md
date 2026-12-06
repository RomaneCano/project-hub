# Romy's Hub

Un village en pixel-art qui suit tous mes projets : une maison par projet, un petit personnage par dépôt de code.
Activité, niveau, liens, conversations avec Claude, statistiques, recherche, notes et tutoriel intégré.

## Utiliser la page
- **Village** (page d'accueil) : une seule ligne de maisons qui défile avec les flèches ← →, la molette, les boutons sur les côtés ou les repères en bas. Clic sur une maison ou un personnage pour ouvrir sa fiche. Les liens s'ouvrent dans un nouvel onglet.
- **Reprendre** : ouvre la conversation Claude la plus récente.
- **Recherche** : `Ctrl+K` (projets, dépôts, conversations). Flèches `←` `→` : projet suivant ou précédent.
- **Stats** : calendrier d'activité, classement des dépôts, langages, fiches détaillées.
- **?** : explication de chaque symbole du village, et visite guidée courte de l'onglet affiché. Chaque onglet (Village, Stats, Pro) a sa visite de 3 à 4 étapes, lancée une seule fois à la première visite. « Passer » ou Échap la ferment à tout moment.
- **Connexion** : la case « Garder cet appareil connecté » mémorise une clé non exportable dans le navigateur. Le bouton de sortie l'efface.

## Mode simple et mode détaillé
Par défaut, le village est **simple** : trois chiffres en haut (commits, demandes, alertes), des plaques sobres, peu de décors. Le bouton « Mode simple / Mode détaillé » (en bas à gauche) ou le menu ⚙ **Réglages** (aussi : moment de la journée, saison, thème, trophées, sauvegarde, déconnexion) affiche tous les éléments. Le choix est mémorisé sur l'appareil.
La fiche d'un projet ne montre que l'essentiel (état, trois chiffres, alertes, boutons conversation, site et code). Le reste (demandes, santé, usage, activité, dépôts, conversations, équipe, échéances, tâches, notes) est dans des sections repliables dont l'état est mémorisé. Le sélecteur de période n'apparaît que dans **Stats**.

## Conversations, demandes et collaborateurs externes
- **Conversation principale** : le bouton à droite de chaque plaque l'ouvre en un clic. Elle se choisit dans la fiche du projet (« Choisir ou changer », ou « ☆ Principale » sur une conversation), sinon la plus active est retenue. Pour la rendre permanente, ajoutez `"main": "https://claude.ai/code/session_…"` au projet dans `HUB_PROJECTS` (le bouton « Rendre permanent » prépare le JSON).
- **Demandes en attente** : le bouton à gauche de la plaque, le bouton « Demandes » en haut, la boîte aux lettres et les colis du village ouvrent la liste des propositions (pull requests) et des tâches (issues). Un clic ouvre la demande sur GitHub, dans un nouvel onglet, pour y répondre.
- **Collaborateurs externes** : une personne est « externe » si elle n'est ni vous (`me`), ni dans `team` (global ou par projet, dans la configuration), ni un robot. Ils apparaissent comme des visiteurs au gilet orange. Le bouton « C'est l'équipe » les reclasse sur l'appareil.
- **Période** : 7 jours, 30 jours ou 12 semaines pour les chiffres, les statistiques, le classement et les collaborateurs.

## Suivi : usage, santé, alertes, échéances
- **Usage des sites** (applications Supabase) : utilisateurs inscrits et actifs, données saisies par jour, jours d'activité, volume en base, statut « utilisé / peu utilisé / pas utilisé ». Les utilisateurs apparaissent dans le village comme des personnages à casquette bleue.
  Le hub ne lit que des **totaux** (jamais de noms, d'e-mails ni de contenus), via une fonction SQL `hub_stats` protégée par une clé de lecture :
  1. Bouton « Connecter l'usage de ce site » (fiche du projet, ou puce « usage » du haut) : le hub génère la clé et le script SQL (`usage/hub-stats.sql`).
  2. Exécuter le script dans le SQL Editor de Supabase.
  3. Créer le secret GitHub `HUB_USAGE_KEY` (la même clé pour tous les sites) et recopier la configuration dans `HUB_PROJECTS`.
  Dans la configuration : `"usage": { "supabase": { "url": "https://xxxx.supabase.co", "anon": "clé publique du site" }, "ignore": ["textes"] }`.
  Une autre API peut fournir le même JSON : `"usage": { "endpoint": { "url": "https://…", "tokenEnv": "HUB_USAGE_TOKEN" } }`.
- **Autres sources d'usage** (un projet peut en combiner plusieurs, bouton « Connecter l'usage » puis « Sentry, Better Stack, UptimeRobot ») :
  | Outil | Ce que le hub affiche | Configuration | Secrets GitHub |
  |---|---|---|---|
  | UptimeRobot | disponibilité 7 et 30 jours, temps de réponse, fréquence des contrôles, dernière panne | `"uptimerobot": { "monitors": ["nom ou numéro"] }` (facultatif) | `HUB_UPTIMEROBOT_KEY` (clé API en lecture seule) |
  | Sentry | erreurs par jour, requêtes tracées, problèmes non résolus | `"sentry": { "org": "mon-organisation" }` | `HUB_SENTRY_TOKEN` (droits `org:read`, `project:read`, `event:read`) |
  | Better Stack | lignes de logs par jour (le vrai trafic) | `"betterstack": { "host": "…betterstackdata.com", "source": "t123456_mon_app" }` | `HUB_BETTERSTACK_USER`, `HUB_BETTERSTACK_PASS` (identifiants ClickHouse HTTP) |
  Les erreurs, la disponibilité et les pannes alimentent la santé du projet et le panneau « À surveiller ». Ces trois collecteurs suivent les API publiques des outils ; vérifiez leurs droits et leurs noms de source si une lecture échoue (le hub affiche la cause dans la fiche).
- **Disponibilité** : à chaque mise à jour, chaque site est contrôlé (code HTTP, temps de réponse, expiration du certificat).
- **Santé** (0 à 100) : activité, tests automatiques, propositions qui traînent, site en ligne, usage. Le détail est dans la fiche.
- **À surveiller** : tests en échec, site injoignable, certificat proche, propositions de plus de 30 jours, avis demandé, échéances, usage nul.
- **Échéances et renouvellements** : `"deadline": { "date": "2027-06-12", "label": "Mariage" }` et `"renewals": [{ "label": "Domaine", "date": "2027-03-01", "cost": "12 €" }]` (modifiables avec le crayon).
- **Mes tâches** par projet, **nouveautés depuis la dernière visite**, **résumé de la semaine** à copier, **sauvegarde des réglages** de l'appareil (menu « Modifier le hub »).
- **Modifier le hub** : lien vers la conversation Claude dédiée (`"hub": { "claude": "https://claude.ai/code/session_…" }`) et raccourcis vers le code, la mise à jour et les secrets.

## Couleurs et saisons
Les couleurs du village suivent la saison (selon la date, ou forcée avec le bouton 🍂) : printemps rose et fleuri, été vert, automne orange avec des feuilles qui tombent, hiver enneigé. Ciel à quatre teintes, trois plans de collines, six couleurs de fleurs. Chaque maison a sa propre porte, ses volets, ses jardinières et sa boîte aux lettres, et une guirlande quand le projet a été modifié cette semaine.

## Éléments du village qui reflètent une donnée
Arc-en-ciel (tests au vert), camion (pipeline réussi < 24 h), ballon (version publiée < 3 j), étoile filante (activité < 1 h), volets fermés et toiles (rien depuis 30 j), cheminée et drapeau qui s'agitent avec l'activité, pluie (tests en échec), lettres qui débordent (10 propositions ou plus), personnages bleus (utilisateurs). Chaque élément explique sa signification au survol.
Le bouton « Me balader » permet de marcher dans le village (flèches ou ZQSD, clic au sol, Entrée pour interagir). Quelques surprises sont cachées : les trophées (🏆) les listent.

## Modifier un projet
Le crayon de la fiche change le nom, le logo, la couleur, la description et la liste des dépôts. Nom, logo et couleur s'appliquent tout de suite sur l'appareil. Pour les garder partout, « Rendre permanent » prépare la configuration à coller dans `HUB_PROJECTS`.

## Ajouter un projet
1. Bouton **+ Projet** dans la page : nom, logo, couleur et dépôts. Les dépôts se choisissent dans la liste de vos dépôts, ou se collent (liens GitHub, `proprietaire/nom`, commandes `git clone`, adresses SSH). La page prépare la configuration complète et pose un chantier dans le village.
2. Collez la configuration dans le secret `HUB_PROJECTS` (le bouton ouvre la bonne page GitHub).
3. Lancez le workflow « Sync & deploy » (Run workflow). Le projet apparaît en 1 à 2 minutes.

En local : `node scripts/add.mjs owner/repo [--project id] [--name ...] [--emoji ...]` modifie `projects.json` (ignoré par git).
Si le propriétaire du dépôt est nouveau (autre organisation), créez un token en lecture seule, ajoutez-le comme secret `HUB_TOKEN_<PROPRIÉTAIRE>` et déclarez-le dans `.github/workflows/sync.yml`.

## Logos
Le hub reprend **le vrai logo de chaque site** : à chaque mise à jour, il lit l'icône déclarée dans la page du site (apple-touch-icon, SVG, PNG, `favicon.ico`) et l'intègre à la page chiffrée. Sans site ou sans icône, il retombe sur les logos ci-dessous. L'option « Logo du site » du crayon permet d'y revenir sur un appareil.
Adresses de sites : celles des dépôts (champ « site » de GitHub) et, dans la configuration, `"sites": ["https://mon-site.fr/", "https://app.mon-site.fr/login"]` (surveillées aussi : disponibilité, certificat). Pour forcer un logo : `"logoUrl": "https://mon-site.fr/logo.png"` (lien vers l'image ou vers une page du site), ou le champ « Adresse du logo » du crayon.
12 logos au choix (santé, mariage, cinéma, maison, fusée, cœur, étoile, livre, photo, code, boutique, musique) ou l'initiale du projet. Un projet sans choix explicite reçoit un logo selon son nom. Pour ajouter un logo : une grille 12×12 dans `EMB` (`app.js`).

## Principe de sécurité (dépôt public)
Ce dépôt ne contient **que du code**. Aucune donnée de projet n'y est stockée :
- la liste réelle des dépôts suivis (et les adresses des bases à mesurer) est dans le secret `HUB_PROJECTS` ;
- les données sont lues à chaque exécution avec des tokens en lecture seule (`HUB_TOKEN`, `HUB_TOKEN_<PROPRIÉTAIRE>`) ;
- la page publiée est **chiffrée** (AES-256-GCM, clé dérivée par PBKDF2) avec le secret `HUB_PASSWORD` (16 caractères minimum) ;
- les logs du workflow n'affichent aucun nom de dépôt.

## Développement local
```bash
node scripts/sync.mjs --gh    # lit les dépôts avec la CLI gh, écrit dist/index.html (non chiffré, ne pas publier)
```
Sources : `template.html` (structure et styles), `app.js` (application), `unlock.html` (connexion et chargement), `logo.svg`.

## Espace Pro (agents, prospection, planning)
Onglet **Pro** : tâches du jour (avec bouton « Déléguer » à l'agent), planning avec liens de réunion, prospection (valider, modifier ou refuser les mails un par un, par sélection ou en masse, export CSV), interlocuteurs, stratégie avec graphiques (impression / PDF), veille concurrentielle, échéances, trésorerie (adresse saisie dans les Réglages, jamais dans le dépôt) et discussion avec l'agent.
- Les données restent sur l'appareil par défaut. Pour les partager avec l'agent : exécuter `pro/schema.sql` dans Supabase, créer un utilisateur, puis renseigner l'URL, la clé publique et le compte dans Pro > Réglages.
- Les consignes de l'agent commercial sont dans `agents/commercial.md`. L'agent ne fait que préparer : les mails validés deviennent des brouillons Gmail, jamais des envois.

### Supports et réponse instantanée
- Onglet Supports : modèles de présentation, éditeur, mode présentation, impression (voir `agents/supports.md`).
- Réponse instantanée de l'agent : fonction Edge `agent-chat` (secret `ANTHROPIC_API_KEY` à définir dans Supabase). Les recherches web et la lecture des mails restent traitées par la routine horaire.
