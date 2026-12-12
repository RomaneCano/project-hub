# Règles durables du Hub Pro

Ces règles viennent de la fondatrice. Elles valent pour les agents, pour toute session de développement et pour tout futur changement du Hub. Aucune donnée personnelle ici.

## Charge et urgence
- Ne jamais surcharger la fondatrice. Seules les tâches urgentes ou à échéance proche s'affichent dans « À faire maintenant », dans les retards et dans « À faire en premier ».
- Tâches de fond, jamais urgentes : valider des publications, la lettre d'information, des brouillons de prospection, relancer des prospects, lire des guides. Elles n'ont pas de date, `memo=true`, `prio=low`, une seule tâche regroupée par famille, jamais de doublon avec ce que le Hub affiche déjà.
- Le Hub les propose seulement comme « à faire si tu as du temps libre ». Code : `bgTask` dans `pro.js`.
- Une tâche de préparation dont le rendez-vous est passé n'est plus proposée (`passedPrep`). L'agent la passe en faite.

- Exception absolue : tout mail ou suite venant de la CPAM, de l'ARS, de Bpifrance, d'un jury, d'un financeur ou d'un établissement de santé (CHU, hôpital, clinique, CPTS) (réponse, remerciement, prise de contact après une mise en relation) est prioritaire : prio=high, échéance sous 2 jours ouvrés, jamais memo ni tâche de fond, et placé en tête de « À faire en premier ». Une tâche en prio=high n'est jamais reléguée en tâche de fond (`bgTask`), même si son titre parle de prospection.

- Remerciement : quand quelqu'un aide Romane (mise en relation, conseil, réponse, temps accordé), l'agent crée toujours une tâche distincte « Répondre à X pour le remercier » (prio=high, échéance sous 2 jours ouvrés, jamais memo) avec un brouillon relié par `taskId` et `replyTo`. Ce remerciement n'est jamais noyé dans la tâche de contact des personnes citées.

- Fiches : chaque action proposée et chaque point « À vérifier » d'une fiche se transforme en tâche ou se délègue en un clic. Romane valide les informations d'une fiche (étiquette « Validée le »), puis peut copier la citation comme source (justifier une démarche) et rattacher la fiche à une tâche. Ne jamais citer une fiche non validée comme source.

- Décisions : quand l'agent propose une décision à Romane, il termine son message par une ligne « Décision : … ». Le Hub affiche alors Valider, Refuser et Discuter. Valider ou refuser enregistre la décision dans la mémoire (doc type 'decision', dossier Mémoire/Décisions) et envoie à l'agent une consigne : appliquer la décision, recalculer la stratégie (synthèse décisionnelle et rapports concernés) et mettre à jour les tâches. À chaque passage, l'agent relit les docs 'decision' : une décision validée est une règle à respecter, une décision refusée ne doit plus jamais être reproposée.

- Information pour l'agent : quand Romane transmet un document ou une information seulement pour que l'agent connaisse sa situation (agenda, planning d'alternance, contexte), l'agent l'intègre et ne crée aucune tâche « Consulter » ou « Lire » pour elle.

- Travail de l'agent : les recherches (adresses, coordonnées, contacts, société, textes de loi) et les vérifications de décrets ou de règlements sont le travail de l'agent, jamais celui de Romane. L'agent les fait lui-même et les enregistre dans le Hub. Il crée alors la tâche avec `agentOnly=true` et `delegated=true` : elle n'apparaît ni dans « À faire maintenant » ni dans le calendrier, seulement dans « Tâches confiées aux agents ». Le Hub range aussi dans cette catégorie les tâches venant d'un agent dont le titre commence par Rechercher, Trouver, Chercher, Collecter ou Compiler (`agentJob`). Romane ne reçoit une tâche que pour décider, valider ou agir elle-même.

## Titres de tâches
- Le titre commence toujours par un verbe d'action à l'infinitif (Répondre, Rédiger, Valider, Préparer, Relire, Envoyer, Signer, Décider, Appeler, Rechercher, Confirmer, Remplir, Payer).
- Titre court (80 caractères au plus), le détail va dans les notes.

## Réponse par lien
- Quand un mail demande de répondre, confirmer, s'inscrire, signer ou payer via un lien (formulaire, Doodle, Calendly, portail), la tâche porte `action = {type:"link", url, label, note}` et aucun mail n'est rédigé.
- Le lien est celui du mail, jamais deviné. Le Hub affiche un bouton « Ouvrir le lien ».

## Mails
- Aucun mail ne part sans validation. Les mails validés vont dans les brouillons Gmail, jamais d'envoi direct.
- Tutoiement ou vouvoiement selon la liste de l'interlocuteur (doc « Style par interlocuteur »).
- Une réponse à un mail reçu a `cat="reponse"` et `replyTo`.

## Affichage
- Les rendez-vous dont l'heure est passée sont barrés (`evPast`).
- Les fenêtres de plus de trois sections passent en onglets (`tabifyFiche`).
- Les rapports montrent d'abord les chiffres clés, puis l'essentiel, puis les recommandations.
- L'Armoire se présente comme un explorateur de fichiers.
- Mise en page adaptée à la taille de l'écran : les écrans et les cartes utilisent la largeur disponible (pas de colonne étroite figée à 880 px sur un grand écran), et s'empilent sur téléphone.
- Réponses courtes, en français, sous la forme Fait, Décision pour toi, Limites.

## Tâches de lecture (Lire, Relire, Consulter, Étudier…)
- Quand Romane délègue une tâche de lecture, l'agent lit tout de suite la source et produit une fiche liée à la tâche : 1) résumé en 5 lignes, 2) pertinent pour CareWay (oui / non / en partie), 3) comment l'utiliser, 4) ce que ça change et actions proposées.
- Même sans délégation, lors d'un passage de routine, toute tâche de lecture ouverte sans fiche reçoit ce résumé de manière proactive (les tâches de fond restent non urgentes).

## Emploi du temps de cours (ISIS FIA5)
- Le doc type 'edt' (id 6f1f1c0e-0000-4000-8000-0000000000e1) contient les cours : rows [{s,e,t,l}] en heure de Paris, avec p = enseignant et l = salle. Le Hub l'affiche dans le planning (bloc « Cours ») et calcule la charge de 8 h à 18 h (cours + rendez-vous + environ 30 min par tâche du jour, hors tâches de fond).
- À chaque passage de la routine : relire l'export ADE public (calendrier iCal, TOUS les événements des deux ressources, y compris ceux dont la description ne contient pas ISIS-FIA5 (modules A5 : Analyse descriptive, Standards médicaux, Anglais, Cybersécurité CM), heures UTC converties en Europe/Paris) et mettre à jour le doc. Format d'une ligne : {s,e,t,l (salle sans « ISIS - »),p (enseignant, ligne qui suit ISIS-FIA5-SEMESTRE09 dans la DESCRIPTION)}. Titre lisible : libellé long du cours + (CM|TD|TP). Fusionner les créneaux contigus d'un même cours et d'une même salle.

## Alternance, jours fériés, charge
- Calendrier d'alternance FIA5 (2026-2027) codé dans pro.js (constante ALT) : entreprise du 5 oct. au 15 nov. 2026, du 14 déc. 2026 au 17 janv. 2027, du 15 févr. au 2 mai 2027, du 31 mai au 31 août 2027 ; le reste est en école. Sur ces périodes, hors week-end, jours fériés et jours de cours, le Hub affiche « Docaposte » de 9 h à 12 h et de 13 h à 17 h. Ne jamais proposer de rendez-vous ou de tâche longue sur ces créneaux sans le dire.
- Jours fériés français calculés automatiquement (Pâques, Ascension, Pentecôte incluses). Calendrier semaine et planning montrent les mêmes tâches, échéances et rendez-vous.

## Adresses manquantes des brouillons
- Chaque passage : jusqu'à 10 brouillons sans adresse (les plus anciens), recherche de l'adresse officielle publique (page contact ou direction du site de l'établissement). Jamais devinée, jamais personnelle. Source notée dans « why ». Introuvable : noter la date et ne pas retenter avant 14 jours.
- Le statut reste « draft » : Romane valide. Les mails avec adresse passent seuls dans l'onglet Prospection du Hub.

## Communication et presse
- Publications COMPLÈTEMENT RÉDIGÉES (règle du 6 déc. 2026, elle remplace « plus de publications rédigées »). Docs type 'com-plan' {title,date,time,channel,pillar,angle,visual,link,logo,level,status,text,hashtags,imageUrl}. `text` = le post ou la lettre tel qu'il sera publié, prêt à partir dès que Romane valide ; `visual` = description précise de l'image, `imageUrl` = visuel généré (Canva) si possible. États affichés par le Hub : À rédiger (pas de text), À valider (text présent), Validé (status valide), Publié (status fait). Le Hub propose filtres par canal, état et thème, image, copie du texte, modification. Aucune date avant janvier 2027. Rythme : 2 publications LinkedIn par semaine (mardi et jeudi 8 h 30) et une lettre d'information par mois (jeudi 10 h).
- Niveaux : Public, Prudent (pas de capture détaillée), Conditionnel (seulement si l'événement a eu lieu). Confidentialité : on montre que CareWay est là et avance, jamais l'avancement réel, ni chiffres, partenaires, soutiens ou dates non officiels. Lien : le site https://carewaytransport.fr, jamais de sous-page devinée.
- À chaque passage : garder au moins 6 semaines de dates à venir, compléter l'image suggérée (logo, badge, photo fournie), marquer « fait » ce qui est passé seulement si Romane le dit.
- Presse : docs type 'presse' (média ou journaliste : title, mediaType, scope, email, note, status) et 'presse-kit' (event, contents, assets, confidential, status). Quand Romane gagne un prix ou un événement, préparer le dossier de presse (communiqué, fiche, visuels, liens) et la liste des médias. Adresses : contacts du Hub, mails (relus avec get_thread), export LinkedIn Connexions s'il est fourni, sinon pages contact officielles. Jamais devinées, jamais d'adresse personnelle. Aucun envoi sans validation : les mails validés vont dans les brouillons Gmail.

## Notifications (silence par défaut)
- La fondatrice n'est notifiée que si une action urgente est demandée de son côté (réponse ou signature sous 48 heures, échéance imminente, décision bloquante). Sinon le message final de la routine horaire tient en une ligne : « RAS » et trois mots au plus. Pas de résumé, tout est dans le Hub. Une action urgente commence par « URGENT : » et dit quoi faire et pour quand.
- La règle est en tête du doc de consignes de la scribe (lu à chaque passage). Ne pas ajouter de notification, de mail ou de push pour des brouillons, de la veille ou des publications prêtes.
- L'export ADE ne couvre que la semaine en cours et la suivante : refaire l'import à chaque passage, sans filtre sur l'étiquette ISIS-FIA5. Contrôle : chaque jour ouvré hors vacances, hors alternance en entreprise, doit avoir au moins un cours ou un motif connu.

## Examens et types de cours
- Dans le doc 'edt', une ligne a x=true quand la description ADE contient « EPREUVE », « évaluation », « examen », « partiel » ou « soutenance ». Le Hub l'affiche avec le tag rouge « Examen » ; CM, TD et TP sont lus à la fin du titre entre parenthèses.
- Les choix de réponse d'une tâche (champ choices) sont colorés selon leur nature : Accepter (vert), Décliner (rouge), Sans réponse (gris), Contre-proposition (orange), Créneau (bleu). Rédiger les libellés clairement : « Accepter ... », « Décliner ... », « Ne pas répondre ».

## Tâches de lecture : lire le document lui-même
- Un PDF ou une page cités se téléchargent (curl, puis pdftotext pour un PDF) et se lisent en entier. Se contenter de la presse ou d'un résumé d'organisateur est interdit tant que le fichier est accessible ; le dire clairement seulement s'il est réellement inaccessible, après un essai de téléchargement.
- Le résumé suit le document partie par partie, avec les pages, les chiffres et les exemples utiles, puis la pertinence, l'usage et les décisions.
- Pertinence : CareWay a pour objectif d'être co-développé avec des établissements de santé. Un document sur la collaboration, le co-développement, l'expérimentation ou le partage de valeur avec les hôpitaux est donc pertinent (« oui »), même s'il ne parle pas de transport.

## Propositions de prestataires (RH)
- Un mail de prestataire qui propose ses services (refonte de site, agence, outil, collaboration) n'est jamais une priorité : pas dans « À ne pas rater », jamais prio=high. Renseigner `solicit` sur la tâche (name, org, service, email, phone, tarif, notes) pour que le Hub garde la fiche dans RH > Propositions reçues (doc rh-propo, statut « À garder »). Romane peut ainsi solliciter plus tard quelqu'un déjà intéressé par CareWay.
- Que la réponse soit « Ne pas répondre » ou « Décliner », la fiche est gardée, le contact est conservé.

## Décisions financières et recherche de contacts : travail de l'agent
- Décider de la tarification, de la commission, d'un prix ou d'un budget, et identifier le bon contact (ARS, CPAM, institution…) : c'est toujours à l'agent de le faire, après étude approfondie de tous les documents et des avancées de CareWay. Tâche agentOnly=true, delegated=true ; l'agent propose une décision argumentée (chiffres, sources) que Romane valide ou refuse (Valider / Refuser / Discuter), jamais une tâche « Décider » laissée à Romane.

## Priorités et couleurs
- « À ne pas rater » : les institutions et établissements de santé (prio=high) passent avant tout, avant les retards ordinaires. Les tâches de l'agent, mémos et sollicitations de prestataires n'y figurent pas.
- Couleurs douces : pas de rouge saturé en aplat ; teintes pastel, bordure fine.

## Concours : société non créée
- CareWay n'est pas encore une société créée. Ne proposer que des concours, prix et appels à projets auxquels une société non créée peut candidater (porteur de projet, étudiant entrepreneur, incubateur). Chaque concours porte `elig` : « ok » (ouvert avant création, règlement lu), « a-verifier » (règlement non lu) ou « societe » (société exigée, masqué dans le Hub tant que la société n'est pas créée). Ne jamais créer de nouveau concours « societe ».
- Quand Romane déclare la société créée (bouton « La société est créée », doc type `societe`, created=true) : réévaluer `elig` de tous les concours, alimenter automatiquement chaque dossier de concours avec les informations de la société, créer ou mettre à jour le fiche « Dossier juridique CareWay » (statuts, SIRET, immatriculation, dirigeants, capital), créer les tâches qui en découlent, et demander en une seule fois les informations manquantes.

## Menu latéral replié
- Replié, le menu n'affiche que les icônes (pastille de compteur sur l'icône), jamais de texte coupé.

## Éditeur de mail
- Le mail se rédige dans un grand éditeur (police, taille, gras, italique, souligné, couleur, listes, lien, pièces jointes, Ctrl+B, I, U, K, S). Le mail porte `body` (texte brut) et `html` (mise en forme) ; `attachments` contient {filename, size, source}. Une pièce ajoutée par Romane a source {hub:{docId}} : doc type agent-file avec b64 et mime.
- Au passage des brouillons Gmail : si `html` existe, create_draft avec htmlBody = html et body = body ; pour une pièce {hub:{docId}}, décoder le b64 du doc en fichier de travail puis l'attacher (référence de fichier) ; sans `html`, texte brut comme avant. Ne jamais reformuler le contenu validé.

## Notifications et navigation
- Cliquer « (agent) vous a répondu », en alerte ou dans l'activité, ouvre la discussion avec cet agent.
- Le bouton Retour n'apparaît qu'après plusieurs changements d'onglet.
- Une fenêtre ne se ferme jamais quand on relâche la souris hors d'elle après avoir sélectionné du texte.

## Dossier de décision (pour un décideur)
- Toute décision proposée par un agent (tarification, positionnement, financement, forme juridique…) est livrée sous forme d'un dossier, jamais d'un bloc de texte : doc type `fiche` « Dossier de décision : … » lié à la tâche (docIds), avec les sections suivantes. 1. La question et l'enjeu. 2. Les options étudiées (au moins trois, dont « ne rien changer »), chacune avec ses chiffres. 3. Comparatif sous plusieurs angles dans un tableau : revenu, adoption par les transporteurs, risque, concurrence, faisabilité, réversibilité. 4. Scénarios chiffrés (prudent, central, ambitieux) pour chaque option. 5. Décision retenue et pourquoi elle résiste à tous les scénarios, avec pourquoi les autres options sont écartées. 6. Risques et ce qui ferait changer d'avis. 7. Sources (titre, éditeur, date, URL) ; tout chiffre non vérifié est marqué « non vérifié ».
- agentNote reste court : « Décision : … » en une phrase, puis une phrase de risque. Le détail est dans le dossier. Romane valide, refuse ou discute (boutons Valider, Refuser, Discuter).

## Décisions de Romane
- 6 décembre 2026 : la forme juridique de CareWay sera une SASU (doc decision validée, doc societe avec forme SASU, created=false). Toute stratégie, tout dossier juridique et tout concours en tient compte.

## Priorité, pièces jointes et cartographie des acteurs
- Priorité haute : la tâche prend une couleur distincte (orange) et un « ⚑ » dans le calendrier, passe en tête du jour ; priorité basse : gris. La couleur de type (préparation, lecture…) ne s'applique qu'à la priorité normale.
- Tâches, rendez-vous et échéances acceptent des pièces jointes à la création (liens `urls` et fichiers, rangés comme documents liés `docIds`). Les afficher dans les onglets Liens et Documents.
- Identifier les personnes : pour toute équipe citée (ex. équipe juridique M2 Droit : Léandre Chaubet, Ambre, Charline, Amandine, Hind, Emma, Jérémy), créer une fiche par membre, avec lien « même équipe » vers le porte-parole et vers son encadrant (Emmanuel Cordelier). Nom de famille et e-mail à compléter dès qu'ils apparaissent dans un mail.
- Cartographie des acteurs : relire à chaque passage. Relier les personnes d'une même structure (le Hub trace automatiquement « même structure ») et noter les collaborations entre structures dans `links` (ex. BeProject collabore avec la Technopole de Castres-Mazamet : Julien Virgili relié à Yann Peter et Marjorie Lefort). Lien toujours posé dans les deux sens (`inverse:true`). Fusionner les doublons (ex. Jaffré, Steinbach, Mestre-Meynard au CHIC).
- Notifications : une seule à la fois à l'écran, jamais superposées. « Actualiser » recharge seulement les données du Hub, sans appel à un agent.

## Planning : vues du calendrier
- Le Planning se consulte par jour, semaine, mois, trimestre, semestre, année ou agenda. En trimestre, semestre et année, chaque jour est coloré selon le nombre d'éléments, un clic sur un jour ouvre son détail, un clic sur le nom d'un mois ouvre ce mois.

## Mails : copie, copie cachée, envoi programmé
- Un mail porte `cc`, `bcc` (adresses séparées par des virgules) et `sendAt` (date et heure d'envoi voulues, « AAAA-MM-JJTHH:MM »). Au passage en brouillon Gmail : reprendre cc et bcc dans create_draft et écrire l'heure d'envoi voulue en tête de la note du Hub. Aucun mail ne part seul : Romane programme l'envoi dans Gmail (« Programmer l'envoi ») ou l'envoie elle-même.

## Relances et délai
- Jamais de relance pour une demande dont le dernier échange date de plus de 3 mois : pas de tâche « Relancer », pas de stage « relance ». Proposer une nouvelle prise de contact avec un motif nouveau, en mail à valider. Nubbo (Adriana Georges) : aucune relance tant que Romane ne le demande pas.

## Interlocuteurs
- Toute personne est rangée dans une catégorie (accompagnement, santé et terrain, institutions, interopérabilité, industrie, recherche, financement, équipe juridique). Plus de catégorie « ajoutés à la main » ni « repérés dans vos mails » : le Hub déduit la catégorie de l'organisation et de la fonction.

## Présentation : listes rangées, pas de cartes
- Les pages de suivi (veille, interlocuteurs, concours) sont des listes ou tableaux groupés par importance, avec en tête le groupe qui compte le plus (ex. veille : concurrents directs, puis partenaires possibles, puis autres acteurs), un titre de groupe coloré, des colonnes lisibles. Pas de mur de cartes identiques.

## Notes de réunion par lien
- Dans « Notes de réunion », Romane peut coller le lien d'une transcription (Notion, Drive, Google Docs, TurboScribe) au lieu d'écrire. Le message part à la scribe avec « Transcription de réunion à lire » et le lien : lire le lien via les connecteurs, puis un seul appel à save_meeting_notes. Si le lien est illisible, le dire à Romane, ne rien inventer.

## Premier contact : jamais de créneau, jamais de note de connexion
- Dans un premier message à une personne que Romane n'a jamais contactée (mail, LinkedIn), ne proposer AUCUN créneau, aucune date ni heure de rendez-vous. Présenter CareWay en deux phrases et poser une seule question simple. Les créneaux se proposent seulement une fois l'échange engagé. Cette règle remplace la « proposition précise de créneau » du style habituel pour tout premier contact.
- Demande de connexion LinkedIn : aucune note de connexion. Le Hub ne prépare que le profil à valider (lien, aperçu de la fonction) ; Romane valide le profil, puis la demande est envoyée sans texte. Aucun contact avant cette validation.

## Dossier de décision : format des données
- Dans un doc fiche, `sections[].table` s'écrit `{head:[…], rows:[[…]]}` ; le Hub accepte aussi `cols` à la place de `head`. `sections[].note` est un texte ou `{text, tone}`. Une section sans titre de colonne, ou un format inconnu, ne doit jamais empêcher l'ouverture : tester l'ouverture du dossier dans le Hub après l'avoir écrit.

## Deuxième cerveau : mots simples
- Les onglets s'appellent « Par domaine » (première page), « À ranger », « Chantiers », « Documents utiles » et « Terminé » ; plus de jargon Inbox, Projets, Aires, Ressources, Archives dans l'affichage. « Par domaine » est une liste groupée (un bloc par domaine, tâches en retard puis prioritaires puis par date, titres complets), pas un mur de cartes. Dans les consignes aux agents, Inbox, Projet, Aire et Archive désignent toujours les champs `proj` et `area` des tâches.

## Rapports de stratégie : onglets et pleine largeur
- Chaque rapport (marché, prix, business model, business plan, recommandations) s'affiche en onglets : « En bref » (chiffres clés et À retenir sur deux colonnes), « Recommandations » si elles existent, puis un onglet par section. Un seul panneau est visible à la fois ; l'impression les montre tous. Toute la largeur de la page est utilisée. Les agents continuent d'écrire `kpis`, `summary`, `recos` et `sections` ; le titre de chaque section sert de nom d'onglet : le garder court.
- L'onglet « Deuxième cerveau » est retiré du menu (6 décembre 2026, à la demande de Romane) : il doublait Aujourd'hui et le planning. Les champs `proj` et `area` des tâches restent.
- Les en-têtes de tableau des rapports ne sont plus « collants » (ils se superposaient au texte d'un autre tableau en défilant). Ne jamais remettre `position:sticky` sur `table.rt th`.

## Business plan : simulateur en feuilles
- Le simulateur a une feuille « Base justifiée » (lecture seule, trois scénarios prudent, central et ambitieux) : chaque ligne indique d'où vient le chiffre, avec sa source et son niveau (Fait, Déclaratif, Estimation). Toute nouvelle donnée trouvée (prix, dotation, devis, tarif) est ajoutée à la justification de la ligne concernée, avec sa source. Romane crée d'autres feuilles de travail (copies modifiables, comme des feuilles Excel) sans toucher à la base. Les graphiques du simulateur sont grands (deux colonnes, hauteur 420).
- Cause du chevauchement des tableaux de rapport : la classe CSS `.rt` du carrousel de diapositives s'appliquait aux tableaux. Elle est limitée à `.rail .rt`. Ne jamais nommer une classe de tableau `rt`, `res` ou `rail` sans vérifier les collisions.
- Les rapports de stratégie sont colorés : un onglet et un panneau par couleur (violet, vert, bleu, or, corail), en-têtes de tableau teintés, numéros de section colorés.

## Propositions commerciales : classées dans RH automatiquement
- Une sollicitation commerciale reçue par mail (refonte de site, agence, outil, accompagnement à tarif de lancement) est rangée dans RH > Propositions reçues sans aucune action de Romane : le Hub le fait seul dès que la tâche existe. Elle n'a pas besoin de décision de sa part ; le bouton « Garder dans RH » n'existe plus pour ce cas.
- Les agents renseignent toujours `solicit` (name, org, service, email, phone, tarif, notes) et ne mettent jamais ces tâches en priorité haute ni dans « À ne pas rater ».

## Factures et fichiers
- Quand Romane ajoute une facture PDF à un dossier de justificatifs, le Hub lit le texte dans son navigateur (rien n'est envoyé) et remplit dépense, montant TTC et date ; elle vérifie avant d'ajouter. Les images et les PDF scannés ne sont pas lus : les cases restent à compléter.
- Un fichier ajouté doit toujours pouvoir être retiré (corbeille sur chaque ligne de document lié, sur chaque justificatif).
- Les boutons d'action en bas d'une tâche tiennent sur une seule ligne : libellés courts.

## Business plan : base corrigée le 6 décembre 2026
- Base du simulateur : premier pilote en 2028 (aucun client signé), forfait par course à 0 (abonnement sans commission), cotisations de la rémunération = net × 1,85 (président de SASU assimilé salarié, ordre de grandeur service-public, à confirmer par l'expert-comptable), impôt sur les sociétés 15 % jusqu'à 42 500 € puis 25 % avec report des pertes, lignes ajoutées : développement (devis BeProject 10 075 € HT en 2027) et assurance, déplacements, démarchage.
- Financements comptés : 2 000 € Pépite régional (2027, en nature) et 5 000 € Pépite national (2028, date de versement non confirmée, société à créer avant le 30/06/2028, décision de Romane du 6 décembre). CRECE 4 500 € (personnel) et jury 750 € ne sont pas comptés sans date écrite.
- Les devis de développement (BeProject, NID) ne sont jamais présentés comme des prix de vente.
- Message sous le simulateur : toujours une alerte « aucun client signé » et le besoin de financement maximal, jamais un simple « résultat positif ».

## Mails : ton et ouverture (6 décembre 2026)
- Ton sobre et formel avec les institutions et les établissements : jamais « gentillesse », « très précieuses », « J'espère que vous allez bien », ni de détails inutiles (par exemple le nombre de mises en relation).
- Un premier contact ne ressemble jamais à un mailing froid. Il commence par « Je me permets de vous contacter car… » ; s'il y a une redirection, par « Je me permets de vous contacter sur les conseils de [nom, fonction] ».
- Les brouillons existants ont été réécrits ainsi. Toute écriture directe en base doit aussi mettre `updated_at = now()`, sinon le Hub de Romane garde sa copie locale et ne voit pas le changement.

## Fiches de veille (acteurs concurrents)
- Chaque fiche a des onglets colorés : Fiche, Tarif, Dernière actu, Partenaires, Zone (carte), Contacts. Champs de données : `tarif {resume, detail[], source, date_consultation}`, `actu[] {date, titre, resume, source}`, `partenaires[] {nom, nature, source}`, `zone {portee, regions[], villes[], source}`, `contacts[] {nom, role, source, linkedin}`, `entreprise {email, tel}` (publiés par l'entreprise), `manque` (ce qui n'est pas vérifié).
- Les agents complètent ces champs à chaque veille, avec des sources officielles ou datées, et signalent « déclaration de l'entreprise » pour ses propres chiffres. Les contacts sont des personnes citées publiquement dans un cadre professionnel : jamais d'email ou de téléphone inventé, aucun contact avant validation de Romane.

## Mails : vue et édition
- « Retour au mail » dans l'édition ramène à la vue du mail, il ne ferme pas tout. La vue présente un mail comme un courriel (de, à, objet, message sur papier blanc, pièces jointes, pourquoi ce mail).

## Mails : échange d'origine (ajouté le 6 décembre 2026)
- Le Hub ne peut pas lire Gmail. Tout brouillon de réponse (`replyTo` = threadId Gmail) doit aussi porter `data.thread`, la discussion complète dans l'ordre chronologique : `[{from, date (ISO), text, subject?, pj?[]}]`.
- Procédure : `get_thread` sur le threadId, puis pour chaque message garder l'expéditeur lisible, la date, le texte sans citations répétées (« > », « Le … a écrit »), sans avertissements juridiques ni images `cid:`, et les noms des pièces jointes.
- Les messages de Romane (expéditeur CareWay / Romane Cano) restent dans le fil : l'éditeur les affiche en teinte dorée.
- Écriture directe en base : `updated_at = now()`.
- L'éditeur affiche toujours le fil à gauche et le brouillon à droite. La ligne « Pourquoi cette cible » n'apparaît plus dans l'éditeur (le motif reste dans la vue du mail).

## Pilotes : qui est le client (6 décembre 2026)
- Les pilotes sont des établissements de santé : ce sont eux qui coordonnent le parcours et qui paient. Les transporteurs viennent ensuite, comme partenaires proposés par l'établissement.
- Toute hypothèse de prix ou de validation d'un pilote se valide d'abord avec un établissement, jamais avec un transporteur.

## Onglet Levée de fonds (6 décembre 2026)
- Stratégie > Levée de fonds : besoin calculé en direct depuis le simulateur (trois scénarios, creux de trésorerie), ordre de financement (sans dilution avant dilution), prérequis avant de lever.
- Aucun montant d'investisseur, de prêt ou de subvention n'est écrit tant qu'il n'a pas été lu sur une source officielle. Ne jamais prendre contact avec un investisseur sans validation de Romane.

## Tâches : agir = sortir de la liste (6 décembre 2026)
- Dès que Romane agit sur une tâche (choix d'une réponse, réponse libre), la tâche passe en faite (`done`, `doneAt`) et quitte toutes les listes ouvertes ; le suite se suit dans Mails à valider.
- Une tâche de sollicitation est aussi rangée dans RH > Propositions reçues (`rh-propo`), avec un lien direct depuis la fiche de la tâche.

## Fiche d'entretien pour chaque visio ou rendez-vous (6 décembre 2026)
- Dès qu'une visio ou un rendez-vous s'ajoute à l'agenda du Hub, les agents préparent sans attendre une fiche de préparation, exactement sur le modèle « Visio CPAM 31 : fiche de préparation » (type `fiche`, dossier `Commercial/Fiches de visio`).
- Contenu : ligne `sub` (jour, heure, personne, fonction), résumé « En une phrase » avec le rôle de Romane, sections numérotées avec tableaux, mini-glossaire, « Vos questions, expliquées », « Posture et précautions », `checks` (à vérifier) et `sources` officielles. Ce qui n'est pas vérifié est signalé « non vérifié ».
- La fiche est rattachée à l'événement (`eventId` dans la fiche, `docIds` dans l'événement) et reprend les documents déjà liés.
- Exemple : visio El Fassi du 7 décembre 2026.
- Aucun contact avec la personne n'est pris par les agents.

## Logo (6 décembre 2026)
- Logo RP orange (#f27a0f) avec halo orange doux, comme un hub. Ni ombre portée ni animation.

## Mails : volet de gauche en onglets (6 décembre 2026)
- Le volet de gauche (vue et édition) affiche un seul message à la fois, en grand, avec une pastille d'onglet par message (le plus récent d'abord affiché) et un onglet « Historique » : autres mails au même destinataire et échanges notés sur sa fiche contact. Jamais de fil qui défile à l'infini.
- Les tags du mail (catégorie, organisation, statut, réponse ou nouveau message, pièces jointes) sont affichés en haut du volet.

## Mails : où ranger un brouillon (6 décembre 2026)
- Seul un premier contact froid vers une organisation est de la « Prospection ». Tout autre brouillon (récap pour un proche, suite d'un échange, mise en relation reçue, relance) porte `cat: "echange"` (ou `reponse` s'il répond à un mail) et apparaît dans « Réponses et échanges ».
- Les brouillons créés par une délégation sont montrés directement dans la tâche (onglet Agent, « Brouillons créés »), avec un bouton pour ouvrir chacun.
- Présentation : réutiliser les composants existants (cartes `.pc` à titre en petites majuscules, onglets `ftab`, lignes `.row`, tags `tg`). Ne pas créer de nouveau style de widget.

## Carte des acteurs et calendrier (6 décembre 2026)
- La carte des acteurs n'est plus un cercle de noms : c'est une liste « Liens notés » puis « Par structure » (personnes en boutons, pages de 8), au style des autres listes. Elle suit les mêmes filtres que la liste (catégorie et recherche).
- Dans Aujourd'hui, le calendrier de la semaine reste figé en haut pendant le défilement de la page (colonne collante, défilement interne si trop haute).

## Pas de bouton « Retour » en haut des pages (6 décembre 2026)
- Le bouton « Retour » en haut à droite des pages Pro est supprimé : la navigation se fait par le menu. Seul « Retour au mail » reste dans l'éditeur de mail, car il ramène à la vue du mail.

## Onglets figés (6 décembre 2026)
- Toutes les barres d'onglets (pages, fiches, simulateur, Prospection / Réponses et échanges) restent collées en haut pendant le défilement. Tout nouvel onglet suit la même règle.

## Mails : place disponible (6 décembre 2026)
- La vue et l'éditeur du mail occupent presque toute la largeur (98 % de l'écran, 96 % de la hauteur). Quand il n'y a pas de mail d'origine, le volet de gauche se réduit et le mail prend les trois quarts de la largeur.

## Mails : échanges repliables (6 décembre 2026)
- Dans la vue et l'éditeur, le volet des échanges se ferme et se rouvre d'un clic sur la flèche en haut du volet (fermé, l'éditeur prend toute la largeur). Dans l'onglet Historique, chaque ligne s'ouvre pour lire le texte complet, sans quitter le brouillon.

## Largeur des pages (6 décembre 2026)
- Une page Pro utilise toute la largeur disponible : pas de colonne bridée à 900 ou 1000 px avec un grand vide à droite. Sur grand écran, les blocs se placent côte à côte (exemple : Levée de fonds, ordre de financement à gauche, prérequis à droite).

## Leçons de mise en page (6 décembre 2026)
Procédure à chaque correction d'affichage demandée par Romane : 1) corriger l'écran signalé, 2) chercher le même défaut dans tout le Hub (grep du motif, parcours des pages), 3) corriger partout, 4) ajouter ou mettre à jour une leçon ci-dessous, 5) tester sur une capture à 1690 px de large, 6) le dire dans la réponse (Fait / Limites).
- Largeur : aucun conteneur de page ne porte de `max-width` fixe (980, 1000, 1100). Utiliser toute la largeur, et des colonnes automatiques (`repeat(auto-fit,minmax(min(100%,560px),1fr))`) pour les cartes et blocs. Seules les fenêtres (modales) et les graphiques gardent une largeur maximale.
- Composants : réutiliser carte `.pc`, onglets `ftab`, lignes `.row`, tags `tg`, boutons `ib` en icône. Ne jamais inventer un nouveau style de widget.
- Boutons : icônes d'abord, texte court seulement pour l'action principale. Pas de bouton « Retour » en haut des pages.
- Onglets : toujours figés au défilement. Un fil ou une liste longue est en onglets ou en lignes dépliables, jamais en défilement infini.
- Texte : jamais tronqué sans moyen de le lire en entier ; les textes longs passent à la ligne (`overflow-wrap:anywhere`), les cellules de grille ont `min-width:0`.
- Placement : un brouillon qui n'est pas un premier contact froid n'est jamais rangé en Prospection.
- Test : après chaque changement visuel, capture à 1690 px et lecture de la capture avant de fusionner.

## Rangement des documents (6 décembre 2026)
- Tout document créé par un agent ou par Romane reçoit un `folder` dès sa création, choisi dans l'arborescence de l'Armoire : Administratif et juridique (Statuts et confidentialité, Conventions, Comptes rendus), Finance (Factures, Justificatifs Pépite, Procédures), Commercial (Fiches de visio, Comptes rendus, Modèles de mails, Prospection), Partenaires et institutions (CPAM, ARS, Technopole, Université), Stratégie (Décisions), Communication (Supports, LinkedIn), RH, Concours et financements, Veille et réglementaire, Fichiers reçus.
- Fiche de préparation d'une visio ou d'un rendez-vous : Commercial/Fiches de visio. Compte rendu : Comptes rendus du domaine. Décision : Stratégie/Décisions. Dossier juridique : Administratif et juridique. Aucun dossier racine inventé (« Juridique », « Mémoire »).
- Un document sans dossier tombe dans Stratégie : c'est un signal d'oubli, à corriger. À chaque passage, vérifier qu'aucun document n'est resté sans `folder` ni dans un dossier hors arborescence.
- Tout document consultable est trouvable dans l'Armoire par dossier. Types rangés automatiquement : canva (Communication/Supports), presse et dossier de presse (Communication/Presse), business plan, financement, prix relevés (Stratégie), veille réglementaire et sources sûres (Veille et réglementaire), société et revues (Administratif et juridique), historique de prospection (Commercial/Prospection). Seuls les documents internes (journal, photos d'agents, réglages, consignes, mémoire, statut de synchronisation, plan de communication) restent hors Armoire. Un nouveau type de document doit être ajouté à `armFolderOf` dans la même modification.

## Mails : actions en haut (6 décembre 2026)
- Dans la vue d'un mail, les actions (Valider pour Gmail, modifier, refuser, imprimer, fermer) sont dans l'en-tête, en haut à droite, jamais en bas. Le motif « Pourquoi ce mail » est juste au-dessus du texte du mail. Le message « à corriger avant validation » est sous l'en-tête.
- Règle générale : les actions principales d'une fenêtre sont en haut, visibles sans défiler.

## Logo et dossiers (6 décembre 2026)
- Logo : pastille bleu nuit, monogramme RP crème, deux fins anneaux orange et un point orange (orbite d'un hub). Pas de dégradé flou, pas d'aplat orange vif : jugé « cheap ».
- Armoire : chaque dossier à sous-dossiers se replie et se déplie par sa flèche, sans changer de dossier ouvert.
- Stratégie : « Documents » et « Sources » sont une seule page, « Documents et sources ».

## Tâche : fichiers et consignes pour l'agent
- Dans la fiche d'une tâche, onglet Agent, sous-onglet Fichiers : Romane joint photos ou PDF, ajoute un commentaire et envoie à l'agent de la tâche. Les fichiers sont classés (type agent-file, liés à la tâche) et l'agent doit les ranger dans le bon dossier de l'Armoire.
- Un cahier manuscrit se déchiffre fidèlement : tout passage incertain est signalé, jamais inventé.

## Logo
- Le logo doit être coloré (dégradé orange vif, sans violet ni rose, lettres blanches, point jaune), jamais sombre.

## Fiche de tâche : ouverture et brouillons
- La fiche d'une tâche s'ouvre toujours sur « À faire », même si la tâche est confiée à l'agent.
- Une tâche n'affiche que les brouillons qui la concernent : lien explicite (taskId, réponse au mail source), sinon nom de personne cité. Jamais de brouillon rattaché par un mot générique comme « numérique » ou un nom de direction.

## Copier une discussion pour une IA externe
- Le mail (vue et éditeur) a un bouton « Copier toute la discussion en Markdown » : contexte CareWay, fiche et historique de l'interlocuteur, autres mails, échange reçu en entier, pourquoi ce mail, brouillon en cours, questions à poser. Toute nouvelle donnée utile sur un échange doit être ajoutée à cette copie.

## Valider un mail : jamais la fenêtre Gmail du navigateur
- « Valider » n'ouvre jamais Gmail dans le navigateur : il s'ouvrirait avec le compte personnel de Romane, au risque d'un envoi depuis la mauvaise adresse. Le mail passe en « validé » et l'agent crée le brouillon dans le compte carewaypro@gmail.com (ou le pont Gmail le fait tout de suite).
- Envoi programmé : l'API Gmail ne sait pas programmer un envoi. Si un mail a une date d'envoi voulue, le Hub crée une tâche prioritaire « Programmer l'envoi dans Gmail » à cette date, et l'agent écrit la date en tête de la note du brouillon.

## Statuts des mails : ne jamais dire « envoyé » à tort
- À valider, validé (le brouillon Gmail n'existe pas encore), brouillon Gmail (créé dans le compte CareWay, Romane l'envoie ou le programme elle-même), envoyé (le mail est réellement parti). Un mail validé ou en brouillon Gmail n'est jamais affiché « envoyé ».

## Armoire : seulement les dossiers à la racine
- « Tout CareWay » n'affiche que les dossiers ; chaque dossier n'affiche que ses fichiers directs et ses sous-dossiers. Les fichiers ne sont mélangés que dans une recherche. Tout document sans dossier connu va dans « Fichiers reçus », jamais à la racine.

## Notifications : courtes et sobres
- Une notification tient en quelques mots (« Mail validé », « Brouillon créé dans Gmail »), jamais une explication. Police sans empattement, petite, comme les pastilles du Hub. Le détail se lit dans l'écran concerné, pas dans la notification.

## Bouton Gmail
- Un bouton « Gmail » en haut du Hub ouvre la boîte du compte CareWay (adresse prise dans la signature des mails, réglage Brouillons Gmail), jamais celle du compte connecté par défaut dans le navigateur.

## Mot interdit : « concret »
- Le mot « concret » (concret, concrète, concrets, concrètement) est banni de tout ce qui est écrit pour Romane : mails, publications, fiches, résumés, consignes. Il sonne comme un texte d'IA. Dire plutôt « précis », « net », « en pratique », ou nommer directement la chose (la date, le chiffre, l'action). La règle « toujours une proposition précise : jour, date, heure, canal » reste valable, avec ce mot-là.

## Besoins identifiés
- Quand un interlocuteur exprime un besoin qui ne relève pas du transport (outil de rédaction de courriers de sortie, interopérabilité avec un logiciel), il est rangé dans une fiche du dossier Stratégie/Besoins identifiés : le besoin, qui l'exprime, les logiciels concernés. Ce sont des projets futurs possibles, annexes à CareWay, jamais une promesse faite à l'interlocuteur.
- Un interlocuteur qui ne travaille qu'avec un seul transporteur n'a pas d'intérêt à court terme pour CareWay : pas de mail de retour tant que Romane ne le décide pas.

## Mails : jamais se dégrader, registre soutenu
- Dans un mail, Romane ne se rabaisse jamais : pas de « je suis désolée de ce gros retard », « pardon encore ». Une excuse tient en une phrase sobre, sans exagérer le délai (« Je m'excuse pour le délai de ce récapitulatif : sa rédaction a demandé plus de temps que prévu »), et ne se répète pas.
- Registre soutenu et professionnel, même au tutoiement : pas de « vraiment » (écrire « particulièrement » à la place, consigne du 11 décembre 2026), « très heureuse », « dis-moi si j'ai oublié », « dis-moi comment tu préfères faire » (ni aucune formule qui laisse le choix ouvert à l'interlocuteur : proposer une action précise ou ne rien demander de plus, consigne du 11 décembre 2026). Préférer « une aide précieuse », « je souhaiterais », « je te remercie de me signaler ». Romane est une professionnelle.

## Rédaction des mails : synthèse des consignes de Romane (6 déc. 2026)
À relire avant tout mail, récap, relance ou publication écrit en son nom.
- Jamais le mot « concret » (ni concrète, concrets, concrètement). Dire « précis », « en pratique », ou nommer la chose.
- Jamais « vraiment » (écrire « particulièrement » à la place, 11 décembre 2026), « très heureuse », « dis-moi si j'ai oublié » : registre soutenu et professionnel, même au tutoiement. Romane est une professionnelle.
- Jamais se dégrader : une seule excuse, sobre, sans exagérer le délai, jamais répétée (« pardon encore » interdit). Ne pas écrire « autant de retard ».
- Mails cordiaux, pas directifs : remercier pour le travail et le temps, ne jamais donner l'impression d'une cheffe qui commande.
- Récap en points quand elle le demande, mais jamais saccadé : des phrases complètes, peu de puces, une phrase d'introduction par bloc, pas de fragments télégraphiques.
- Un retour d'échange parle de ce que l'on pourrait faire ensemble, pas seulement de ce qui a été dit. Rien de trop anticipé : pas de projet engagé qui n'existe pas encore. Un interlocuteur sans intérêt pour CareWay ne reçoit pas de mail de retour tant que Romane ne le décide pas.
- Pas de tiret cadratin, pas de parenthèses, pas de tournure d'IA, pas d'accumulation de « et ».
- Tutoiement seulement pour les personnes de la liste du style de Romane ; vouvoiement avec le prénom une fois la relation lancée.
- Clôture : « Belle journée, Cordialement, » puis la signature. Jamais de signature en double.
- Un mail validé n'est jamais affiché « envoyé » ; rien ne part sans sa validation, et les mails validés vont dans les brouillons du compte CareWay.

## Mails : jamais d'ordre déguisé
- Aucune formule qui sonne comme une consigne de cheffe : jamais « merci de me signaler », « je vous demande de », « l'équipe prépare », « l'équipe m'indique ». Présenter chaque tâche d'autrui comme une proposition qu'elle a faite et qu'on remercie (« L'équipe a proposé de préparer les statuts, et j'en suis très reconnaissante », « si elles veulent bien m'en transmettre »). Pour inviter à corriger : « N'hésite pas à me dire si un point mérite d'être précisé ». Le mail reste cordial, reconnaissant, jamais directif.

## Raccourcis clavier
- Le raccourci « / » (recherche) ne doit jamais s'activer dans un champ de saisie, y compris l'éditeur de mail (zone modifiable) : on doit pouvoir écrire une date comme 25/11. Tout nouveau raccourci vérifie input, textarea, select et zone modifiable.

## Leçons du récap à Léandre (6 déc. 2026), version corrigée par Romane
Différences entre ma version et la sienne, à reproduire dans tous les récaps :
- Excuse de délai supprimée, remplacée par une phrase chaleureuse sur la rencontre (« ce fut un réel plaisir de tous vous rencontrer ! »). Pas d'excuse sauf si elle la demande. Un point d'exclamation sobre est accepté dans un remerciement.
- Invitation à corriger fusionnée dans la phrase d'introduction : « Voici les éléments que j'en retiens, n'hésite pas à me dire si un point mérite d'être corrigé. »
- Puces courtes, sans point final. Détails internes retirés : « seule », « solde en compte courant », « et du cabinet », « Charline en possédant plusieurs », remerciement appuyé dans la puce.
- Dates utiles ajoutées (SASU à créer début 2027). Seule la personne qui valide est nommée (M. Cordelier).
- Ce que l'équipe propose est un fait neutre (« L'équipe a proposé de préparer les statuts »), le merci vient une seule fois à la fin. Pas de « merci à l'équipe » dans chaque puce.
- Pas de promesse d'envoyer des documents : Romane décrit elle-même les catégories de profils (établissements de santé, transporteurs sanitaires, institutions CNAM ANS CPAM ARS, médecins, structures d'accompagnement, entrepreneurs, éditeurs de logiciels, patients et aidants, profils commerciaux, développement, marketing) et reste prudente sur le NDA.
- Elle annonce sa propre prochaine étape avec une date (relancer vendredi si nécessaire).
- « De mon côté » : une seule phrase, aucune nouvelle demande à l'équipe (ni relecture de contrats, ni contacts bancaires).
- Fait à retenir : les fonds Bpifrance de 2 000 € peuvent être débloqués à tout moment par attestation sur l'honneur, sans dépôt préalable en banque, pour les intégrer au capital ou autre. La procédure du Prix Pépite dans l'Armoire est à relire avec cette précision.
- Orthographe : « à créer », « j'interviewe » (corrigés dans son texte).

## Contrôles automatiques des mails : pas de faux blocages
- La validation refuse un mail seulement pour de vraies erreurs, et le message dit LAQUELLE (« À corriger : tu et vous mélangés »), jamais une phrase générique.
- « Tous vous rencontrer », « vous tous » ne comptent pas comme un vouvoiement : au tutoiement, « vous » peut désigner l'équipe.
- Un récap, un compte rendu ou une synthèse (objet contenant « récap », « compte rendu », « synthèse », « suite de ») peut citer des montants, des dates et dépasser 90 mots : les contrôles « trop de détail » et « trop long » ne s'y appliquent pas. Ils restent pour les réponses courtes.

## Brouillons Gmail sans signatures ni images de l'interlocuteur
- Créer le brouillon avec create_draft SANS `replyToMessageId` : ce paramètre ajoute l'historique cité (« ••• ») et transforme les images de signature de l'interlocuteur (image003.png etc.) en pièces jointes.
- Ne jamais joindre d'image ou de pièce issue du message d'origine. Seules les pièces explicitement validées dans le Hub ({hub:{docId}}) sont jointes.
- Objet : « Re : … » écrit à la main ; le contexte de l'échange reste dans le Hub (fil, why), pas dans Gmail.
- Après création, vérifier avec get_draft qu'aucune pièce jointe n'est présente ; sinon supprimer ce brouillon et le recréer.
- Un mail « validé » (approved) doit devenir brouillon Gmail dans la même session ; ne jamais le laisser en « validé » sans brouillon, puis passer le statut à « drafted ».

## Retouches de Romane sur le mail à Mme Nedjari
- Elle a ajouté « infiniment » à « Je vous remercie » : un remerciement appuyé mais soutenu est bienvenu envers une interlocutrice institutionnelle qui a pris du temps (« vraiment » reste banni).
- Pas de paragraphe vide parasite avant « Cordialement » dans le html.

## Leçon : variable non définie dans un rendu
- Un `q` oublié dans la liste des interlocuteurs l'a rendue vide et non cliquable (ReferenceError silencieux). Avant toute fusion, ouvrir chaque écran touché et vérifier qu'aucune erreur de page n'apparaît ; lancer un contrôle `no-undef` sur pro.js (les seuls signalements admis sont les globals d'autres fichiers : esc, $, lsGet, lsSet, showView, THEME, D, TOUR_END, maybeTour).

## Toujours un brouillon Gmail, jamais d'envoi direct
- Valider un mail crée aussitôt une demande urgente à l'agent : créer le brouillon dans Gmail, puis passer le mail en « drafted ». Tant que ce n'est pas fait, le mail s'affiche « brouillon en préparation ».
- Aucun mail ne part jamais directement, ni par l'agent ni par le Hub. Seule Romane envoie depuis Gmail.

## Statut d'un mail : toujours vérifié dans la boîte Gmail
- Avant d'écrire ou de confirmer le statut d'un mail (brouillon Gmail, programmé, envoyé), regarder la boîte carewaypro@gmail.com : list_drafts pour les brouillons, search_threads « in:sent » pour les envoyés, « in:scheduled » pour les programmés. Ne jamais déduire le statut du Hub seul.
- Statuts : drafted (brouillon présent), scheduled (« programmé dans Gmail », envoi planifié), sent (envoyé). Vérifier aussi l'adresse du destinataire réellement présente dans Gmail : si Romane l'a corrigée, la reporter dans le Hub.

## Contacts de service : nom différenciant
- Un contact dont le nom est une fonction ou un service (Direction, Secrétariat, Service, Pôle, Accueil…) s'affiche avec son établissement : « Direction · CH de Périgueux », en casse normale (jamais tout en majuscules), initiales tirées de l'établissement. À la création d'une fiche de ce type, nommer d'emblée « Fonction · Établissement » (CH, CHU, CHI abrégés) plutôt que « Direction » seul.

## Signature Gmail de Romane dans tous les brouillons
- Tout brouillon Gmail est créé avec `includeSignature: true` : la signature Gmail de carewaypro@gmail.com (Romane Cano, Fondatrice de CareWay, téléphone, adresse, logo CareWay) s'ajoute seule.
- Le corps envoyé à create_draft (body et htmlBody) s'arrête donc après « Cordialement, » : retirer le bloc signature écrit en texte (Romane Cano / Fondatrice de CareWay / 07 82 91 56 93 / carewaypro@gmail.com), sinon il apparaît en double. Le Hub garde la signature texte pour l'aperçu.
- Après création, vérifier avec get_draft (FULL_CONTENT) que `gmail_signature` est présent une seule fois.
- Point à corriger par Romane dans Gmail : le lien de l'adresse dans la signature pointe vers careway.pro@gmail.com (avec un point) alors que le texte affiche carewaypro@gmail.com.

## Listes à puces : vraies listes Gmail, jamais des « • » en texte
- Dans un mail, toute liste est une vraie liste HTML (`<ul><li>…</li></ul>`), le titre du bloc étant un paragraphe en gras juste avant. Ne jamais écrire « • » ou « - » en début de ligne dans `html` (elles ne se mettent pas en forme et obligent Romane à reformater dans Gmail). Dans `body` (texte brut), utiliser « - » en début de ligne.
- Le Hub convertit déjà les lignes « • » ou « - » en vraies listes à l'aperçu, à l'éditeur et à l'envoi vers Gmail. Les agents doivent écrire le html directement avec `<ul>`.

## Fiche de tâche : l'état réel des mails
- Dans « Travail de l'agent », chaque mail affiche son vrai statut (à valider avant envoi, brouillon en préparation, brouillon Gmail, programmé dans Gmail, envoyé) et le bouton dit « Voir le brouillon » seulement tant qu'il est à valider ; sinon « Voir le mail ».
- Quand Romane dit avoir envoyé ou programmé un mail, vérifier Gmail (envoyés, programmés), passer le mail au bon statut dans le Hub et mettre à jour la tâche liée.

## Aucun document en bloc de texte brut
- Interdit : un document de type « autre » ou « Texte » qui n'est qu'un long paragraphe de texte brut (cas du document « Visio du 7 décembre : trois scénarios… », supprimé). Tout document lu par Romane est une fiche structurée : résumé en une phrase, sections avec tableaux ou listes courtes, encadré « À savoir », sources.
- Une visio ou un rendez-vous a UNE seule fiche de préparation (type fiche, dossier Commercial/Fiches de visio). Ne pas créer de second document « de contenu » à côté : mettre tout dans la fiche.
- Fiche de préparation d'un échange : partir de l'objectif réel de Romane (ici valider le business plan et le business model : qui paie, qui fait quoi, à quelle hauteur, sous quelle forme, à quelle récurrence, quelle entrée sur le marché, quels coûts), le juridique ou le reste passe en second.
- Avant d'ajouter un document, relire la fiche existante et la mettre à jour plutôt que d'en créer un autre.
- Nettoyage à faire : les documents « Historique du projet (chronologie) », « Dossier technique : synthèse (v2) » et « Prix et coûts connus » sont encore en texte brut et doivent être convertis en fiches structurées.

## Fiche : pas de menu « Rattacher à… »
- Les rattachements (tâches, interlocuteurs, échéances) sont faits par l'agent, jamais par Romane : le menu « Rattacher à… » est retiré de la fiche. Les boutons icônes (télécharger, imprimer) sont des cercles de même taille, alignés avec les autres boutons.

## Une seule fiche de référence, pas de documents orphelins
- Un rendez-vous n'a qu'une fiche de référence : si un second document existe pour le même sujet, fusionner son contenu dans la fiche puis le supprimer et le retirer de `docIds` du rendez-vous.
- Quand Romane annule, abandonne ou remplace un sujet (rendez-vous, mail, tâche, projet), supprimer aussi les documents que cela avait créés et qui ne servent plus ; ne pas les laisser dans l'Armoire ni dans les onglets « Fichiers et documents ».
- Avant de terminer une tâche, vérifier qu'aucun document créé pendant le travail n'est resté inutilisé.

## Documents stockés toujours mis en page, impression à la charte
- Un document stocké n'est jamais un bloc de texte brut. Les agents écrivent en `sections` (résumé, sections numérotées, tableaux, listes courtes, sources) ou, au minimum, un `body` avec des titres EN MAJUSCULES et des lignes « - » : le Hub les met alors en forme comme une fiche (onglets, titres numérotés, sources). Les documents anciens en texte brut s'affichent déjà ainsi.
- Les fiches techniques de l'application (journal, réglages de l'agent, statut de synchronisation, mémoire, consignes, leçons, revues d'inventaire ou de sécurité, fiche société, projets, dossiers) n'apparaissent jamais dans l'Armoire ni dans Documents.
- Impression et PDF d'une fiche : A4 portrait, charte CareWay (Plus Jakarta Sans, texte #0B2545, bleu #0B6FD9, logo CareWay en tête), ordre fixe : logo et mention, titre, sous-titre, « En bref », sections numérotées dans l'ordre, À vérifier, Sources, pied de page avec le numéro de page. Pas de bandeaux colorés ni de pastilles pastel à l'impression.

## Décision de stratégie : jamais de mail automatique
- Une décision que Romane prend dans une tâche (choisir collaboration ou prestation, un tarif, un modèle, une forme juridique…) est une décision de stratégie : l'agent l'enregistre dans le rapport de stratégie concerné et dans Stratégie/Décisions, met à jour les documents et tâches qui en dépendent, et ne propose AUCUN mail.
- Un brouillon de réponse n'est rédigé que si la tâche porte sur un mail reçu qui attend une réponse (répondre, relancer, confirmer un créneau, accepter ou refuser). Dans le doute, ne pas écrire de mail et le dire.
- Le Hub affiche alors « Choix enregistré dans la stratégie » et non « l'agent rédige le brouillon ».

## Calendrier : le dimanche, la semaine suivante
- Le dernier jour de la semaine (le dimanche), la vue Aujourd'hui et le planning affichent automatiquement la semaine suivante, jamais la semaine écoulée. « Cette semaine » ramène à cette vue. Les flèches avancent ou reculent à partir d'elle.

## Agenda et année lisibles par la couleur
- Agenda : chaque ligne porte la couleur de son type (barre à gauche, fond teinté, heure en pastille), chaque jour a un badge date et ses pastilles de couleur. L'année colore chaque jour selon l'élément le plus important (férié, visio, rendez-vous, échéance, décision…) avec jusqu'à trois points de couleur ; les jours de cours sont en bleu clair.

## Mises à jour du Hub : alerte de nouvelle version
- Une fenêtre ou une application installée garde l'ancien code tant qu'elle n'est pas rechargée. Le Hub vérifie toutes les trois minutes (et au retour sur l'onglet) si la page publiée a changé et affiche « Une nouvelle version du Hub est disponible » avec un bouton « Mettre à jour ». Après chaque correction, dire à Romane de recharger tant que cette alerte n'est pas apparue.

## Tâche : « Ce qu'il y a à faire » est toujours une action
- Le champ `notes` d'une tâche commence par un verbe à l'infinitif et dit quoi faire (« Rechercher… », « Rédiger… », « Choisir… »). Jamais une simple provenance (« Issu de la fiche… »). Une tâche terminée garde l'action et ajoute le résultat (« Choix retenu : collaboration »). Le Hub remplace une provenance par le titre de la tâche.

## Mails : jamais « heureuse », site de CareWay une seule fois
- Interdit dans tous les mails, relances et publications : « heureuse », « très heureuse », « heureux ». Écrire « je souhaiterais recueillir votre regard », « je souhaiterais échanger ». Cette consigne l'emporte sur toute formule de style plus ancienne.
- Pas de ligne « Pour en savoir plus : … ». Le site est cité une seule fois, entre parenthèses, à la première mention de CareWay dans le corps du mail : « CareWay (https://carewaytransport.fr) ». Pas dans la signature.
- Les trois documents « Historique du projet », « Dossier technique : synthèse » et « Prix et coûts connus » sont désormais des fiches structurées (nettoyage terminé).
- Objet des mails de première prise de contact : sobre, « Présentation de CareWay » ou « Échange sur la coordination des transports sanitaires ». Jamais « Un échange sur les transports de vos patients » ni « …: un échange ? ». Pas de ville ni de service dans l'objet.

## Adresses de Romane
- Les adresses romycn1802@gmail.com, romanecano.pro@gmail.com et carewaypro@gmail.com sont celles de Romane elle-même. Un mail venant de l'une d'elles n'est jamais un interlocuteur externe : ne pas créer de contact, de tâche de réponse ni de brouillon à son attention. La signature des mails reste carewaypro@gmail.com.

## Jours ménagés (données privées)
- Le Hub tient un document privé de type « cycle », uniquement dans la base de Romane (jamais dans ce dépôt, ni dans l'Armoire, un mail, une publication ou un message à un tiers). Il ne contient que ce qu'il faut pour calculer les jours ménagés ; ne jamais y recopier un export brut ni ses dates dans un fichier du dépôt.
- Jours ménagés : aucun rendez-vous, visio ou déplacement pendant la période, et une charge légère les jours qui la précèdent (Romane l'a demandé le 6 décembre 2026).
- Avant de proposer ou d'accepter un créneau, consulter le planning du Hub : ne jamais proposer un jour ménagé. Si un rendez-vous existant tombe un jour ménagé, le signaler à Romane avec une alternative, sans jamais en donner la raison à un tiers.
- Le Hub les affiche en violet discret (« ménagée » et « veille » dans la semaine, teinte dans le mois), sans autre mention.

## Conseil du jour (foi chrétienne)
- La page Aujourd'hui affiche un « Conseil du jour » : un mot bref adapté à la journée de Romane, suivi d'un verset (traduction Louis Segond). Il change chaque jour et dépend de la situation : jour ménagé ou veille, journée saturée ou légère, dimanche, lundi, Avent, Noël, sinon un conseil général. Les textes sont dans `CONSEILS` de pro.js.
- Ton sobre et professionnel, sans exhortation ni culpabilisation. Le conseil ne mentionne jamais la raison d'un jour ménagé. Tout nouveau verset est cité exactement et avec sa référence.
- Les périodes passées sont affichées au planning comme les jours ménagés à venir (teinte légère dans le mois).

## Tâches liées à un mail envoyé
- Quand un mail validé est envoyé ou programmé, la tâche qui le demandait (rédiger, répondre, envoyer un récapitulatif ou un compte rendu) est terminée dans la foulée, avec la mention « Fait : … » et le mail ou la fiche rattaché. Au passage de l'agent, vérifier les tâches ouvertes dont l'objet correspond à un mail envoyé ou à une fiche existante, et les fermer ; en cas de doute sur la date ou l'objet, le dire à Romane.

## Fiches : lisibilité à l'écran
- Une fiche s'ouvre large, avec une seule rangée d'onglets défilante (jamais plusieurs lignes qui masquent le contenu), un seul défilement et des tableaux en 16 px. Le conseil du jour reste discret : un bandeau fin au-dessus de la page Aujourd'hui, texte de 14 px.

## Fiche de préparation d'un échange sur le modèle économique : justifier chaque payeur
- Pour chaque profil qui paierait (transporteur, établissement, patient, Assurance Maladie), la fiche dit pourquoi il paierait et ce qu'il gagne sur trois plans : financier, logistique, humain. Chiffrer quand une source existe (estimation de gain de certification, tarifs, arrêté du 29 septembre 2025), avec la mention « estimation, à vérifier ». Sinon écrire « à mesurer sur le pilote » et dire quoi mesurer. Ne jamais inventer un chiffre.


## Care, la mascotte (durable)
- Mascotte flottante en bas à droite : nouvelles (3 lignes maximum), dernière réponse d'un agent, champ pour poser une question ou demander une modification (même circuit que la Messagerie).
- Clic droit : « Paramètres » et « Masquer Care » ; Réglages, Apparence, pour la rappeler. Sobre : pas de pastilles ni de fil de discussion.
- Journal allégé : on ne trace plus les messages aux agents, les créations ni les délégations de tâches ; seulement ce qui est fait, choisi, abandonné, validé ou refusé.

## Produit et coûts : le démonstrateur existe déjà (durable)
- Le démonstrateur (POC) de CareWay est déjà développé par la fondatrice, sans coût externe. Optimisation des courses pour le transporteur et transport partagé y sont déjà présents.
- Ne plus présenter de développement externe ni de devis de développement (4 000 à 40 000 €) comme un coût à venir ni comme un repère de prix. Ces devis restent seulement dans l'historique, comme écartés.
- Les coûts restants à présenter : sécurisation de la solution et migration vers un hébergement HDS (hébergement estimé à 200 à 300 € par mois ; audit de sécurité estimé à 5 000 à 15 000 € HT, plus audit de configuration de l'hébergement et correctifs, estimation de prestataires, à confirmer par devis).
- Positionnement avec les CHU : prestation de services d'abord, langage de co-construction (décision du 6 décembre 2026). Ne jamais écrire « collaboration d'abord ».
- Gains d'optimisation des courses et de transport partagé : fonctions présentes, gains chiffrés seulement une fois mesurés sur le pilote.

## Mails : phrases fluides, une seule demande (durable)
- Pas de phrase de demande hachée ni qui répète « convenance » et « conviendrait ». Formule à utiliser : « Auriez-vous un créneau dans les prochaines semaines pour un échange en visio ou par téléphone ? ».
- Une phrase pour dire ce qu'on souhaite (« Je souhaiterais recueillir votre regard sur l'organisation de ces transports. »), une phrase pour la proposition d'échange. Pas de « et » en cascade.
- Avant de livrer un lot de brouillons, relire à voix haute : aucune phrase ne doit se lire par à-coups.

## Mascotte : son nom (durable)
- La mascotte du Hub s'appelle Pimpon (petite ambulance). Utiliser ce nom dans les messages et les réglages, pas « Care ».

## Mails : contexte des personnes mentionnées (durable)
- Dans la fiche d'un mail, l'onglet « Mails qui la mentionnent » rassemble, pour le destinataire, les extraits des autres mails du Hub qui le citent (calcul automatique) et ceux enregistrés dans le champ `context` du mail.
- Quand un agent prépare un brouillon, il cherche dans Gmail les mails qui mentionnent le destinataire et renseigne `context` : date, expéditeur, objet, extrait court (jamais le fil entier).
- Les notes internes restent lisibles : pas d'identifiant de fil ni de note de pertinence chiffrée.

## Jours allégés : affichage discret (durable)
- Aucun mot lié à la santé n'est affiché dans le Hub : on dit « journée allégée ». Dans la semaine, un simple petit point avec infobulle ; dans le mois, une teinte à peine visible. Réglages, Apparence, permet de tout masquer sans changer l'adaptation de la charge.
- Ne jamais écrire de détail de santé dans les messages, les journaux ou les règles.

## Validation des mails : jamais en silence (7 décembre 2026)
- Un clic sur « Valider » n'a d'effet que si la synchronisation avec la base est active. Sinon le Hub refuse la validation et le dit, au lieu d'afficher « brouillon en préparation » alors que rien n'est enregistré.
- Une synchronisation interrompue (session expirée, réseau, erreur serveur) affiche en haut de l'écran un bandeau rouge avec un bouton « Me reconnecter ». Une panne réseau ne déconnecte plus le compte : seule une session refusée par le serveur le fait.
- Chaîne complète : Valider dans le Hub, statut « approved » en base, brouillon Gmail créé au passage horaire de l'agent (statut « drafted »), visible dans les brouillons de carewaypro@gmail.com.

## Synchronisation : jamais en local par accident (7 décembre 2026)
- La session de la base est partagée entre toutes les fenêtres du Hub (onglet, appli installée, mascotte flottante) : un seul renouvellement à la fois, toujours à partir de la session la plus récente. Deux renouvellements simultanés faisaient invalider la session, donc le passage silencieux en mode local.
- Un échec de renouvellement n'efface jamais la session : réessais automatiques, puis reprise dès le retour du réseau ou de la fenêtre. Les modifications faites entre-temps sont renvoyées d'elles-mêmes.

## Envoi vers la base : un seul exemplaire de chaque élément par lot (7 décembre 2026)
- Un élément modifié plusieurs fois en moins d'une seconde partait en double dans le même lot et la base refusait tout le lot (erreur 500, code 21000). Le Hub ne gardait alors les modifications qu'en local et affichait « synchronisation interrompue » alors que la session était valide. Le Hub n'envoie désormais que la dernière version de chaque élément, par lots de 40 au plus.

## Brouillons Gmail : seul l'agent confirme (7 décembre 2026)
- Le « pont » Google ne peut pas confirmer qu'un brouillon existe (réponse aveugle). Le Hub ne marque donc plus jamais un mail « brouillon Gmail » : il reste « validé » jusqu'à ce que l'agent crée le brouillon, enregistre `draftId` et passe le statut à « drafted ».
- Quand Romane demande de déposer des brouillons tout de suite, ils sont créés directement dans Gmail, puis `draftId` est inscrit dans le Hub.

## Liens dans les mails : toujours un hyperlien (7 décembre 2026)
- Tout lien d'un mail (site de CareWay compris) est un hyperlien cliquable, systématiquement, sous la forme `https://carewaytransport.fr/` (avec la barre finale), le texte affiché étant l'adresse elle-même. Les adresses e-mail de la signature sont aussi des liens.
- Un brouillon Gmail est donc toujours créé avec `htmlBody` (paragraphes, liens en `<a href>`) en plus de `body` en texte brut, jamais en texte brut seul. Le Hub enregistre `html` à la validation si le mail n'en a pas.

## Clôture des mails institutionnels (7 décembre 2026)
- Mails institutionnels et de prospection : la clôture est « Cordialement, » seul, jamais « Bien cordialement, » ni « Belle journée, ». La règle est aussi inscrite dans « Leçons de style apprises », lu à chaque passage de l'agent.
- Tous les brouillons existants ont été corrigés, y compris ceux déjà dans Gmail.

## Signature avec le logo (7 décembre 2026)
- Tout brouillon Gmail porte la signature complète avec le logo CareWay (https://carewaytransport.fr/photos/careway-logo-horizontal.png, largeur 170 px) au-dessus du nom, en HTML : le champ `html` du mail, produit par le Hub, est repris tel quel dans `htmlBody`. Un brouillon sans logo est incomplet.

## Mails aux patients et aux aidants : ton chaleureux (7 décembre 2026)
- Appel « Madame Nom, » ou « Monsieur Nom, » sans « Bonjour ». Remerciement sincère qui reprend ce que la personne a fait ou répondu. Formules douces : « Si jamais », « Je laisse bien sûr à votre appréciation », « si vous le souhaitez ». Une seule idée par paragraphe.
- Un lien se présente sous un libellé cliquable (exemple : « Questionnaire Transporteur »), contrairement aux mails institutionnels où l'adresse complète est affichée.
- Clôture : « Belle journée, » puis « Bien cordialement, ». Cette clôture est propre aux patients et aux aidants ; les mails institutionnels se terminent par « Cordialement, » seul.
- Aucune donnée de santé ni détail privé dans le texte ou dans les notes du Hub.

## Signature Gmail (7 décembre 2026)
- La signature avec le logo est celle de Gmail (réglée dans le compte carewaypro@gmail.com). Les brouillons sont créés avec `includeSignature: true` et sans bloc de signature écrit à la main dans `body`.
- Les adresses e-mail ne se devinent jamais : le modèle prénom.nom@ s'est révélé faux pour l'Assurance Maladie. Une adresse non vérifiée reste « à trouver ».

## Remerciements : sobres et factuels (7 décembre 2026)
- Un mail de remerciement tient en deux phrases : la première remercie en nommant ce qui a été fait (la mise en relation, le conseil, le temps accordé), la seconde annonce la suite donnée. Jamais de compliment, de formule affective ni de ton personnel ou sentimental (« votre soutien compte beaucoup », « mots chaleureux » sont proscrits).
- Clôture : « Belle journée, » puis « Cordialement, ».

## Reconnexion au Hub (7 décembre 2026)
- Quand la session est perdue, le bouton « Me reconnecter » ouvre Réglages avec le formulaire déjà déplié, l'adresse e-mail pré-remplie (jamais le mot de passe, que le navigateur peut mémoriser) et le gestionnaire de mots de passe activé. Le bandeau disparaît dès que la synchronisation reprend.

## Brouillons Gmail : délai (7 décembre 2026)
- Les brouillons de mails validés sont créés par l'agent au passage horaire (minute 43). Une création immédiate au clic demande un accès Gmail automatique que le Hub n'a pas : le « pont » Google actuel est en lecture aveugle et ne gère ni le logo ni la signature. Tant qu'il n'est pas remplacé, Romane peut demander « dépose » et le brouillon est créé aussitôt dans le fil du mail.

## Brouillon immédiat par le pont Google, avec vérification (7 décembre 2026)
- À la validation, le Hub envoie le mail au pont Google (texte, `html` avec logo et liens, cc, cci, fil `replyTo`), puis interroge le pont jusqu'à six fois : le statut ne passe à « drafted » (avec `draftId`) que si Google confirme que le brouillon existe. Sinon le mail reste « approved » et l'agent le crée au passage suivant.
- L'agent, avant de créer un brouillon pour un mail « approved », vérifie qu'il n'existe pas déjà dans les brouillons Gmail (même destinataire, même objet) pour éviter tout doublon avec le pont.
- La version 2 du script « Pont HUB » gère le HTML, le logo, les liens, cc, cci et le rattachement au fil.

## Repères de jours allégés : visibles mais discrets (7 décembre 2026)
- Dans le planning mensuel, un point violet plein marque les jours à charge réduite et un anneau les trois jours qui les précèdent. Aucun mot. Dans la vue semaine, un point sous le jour. Le réglage « Repères de jours allégés » les masque.

## Adresse d'un destinataire : copiée, jamais recopiée à la main
- Pour une réponse, l'adresse `to` est celle du champ expéditeur du message reçu, lue avec `get_thread` (METADATA_ONLY) et copiée caractère par caractère, point et tiret compris. Jamais retapée de mémoire, jamais reconstruite depuis le nom.
- Avant de passer un mail en « drafted », comparer `to` à l'adresse du fil et à la fiche contact. Une différence bloque la création du brouillon.
- À chaque passage, relire les fils des mails « drafted » ou « sent » : un message « Mail Delivery Subsystem » signale une adresse refusée ; corriger l'adresse, recréer le brouillon dans le fil et le dire à Romane.

## Source d'une tâche : le mail qui apporte l'information
- `src.id` reste l'identifiant du fil Gmail (il sert à relier les brouillons de réponse, `replyTo`). Quand l'information qui crée la tâche vient d'un message plus récent du fil, l'agent ajoute `src.msgId` = identifiant de ce message (champ `id` du message dans `get_thread`), et le libellé `src.label` porte sa date.
- Le Hub ouvre toujours `src.msgId` s'il existe, sinon `src.id` (fonction `gmSrc` dans `pro.js`). Le bouton « Ouvrir le mail » d'une tâche ne ramène donc jamais au mail d'origine du fil quand un message plus récent a déclenché la tâche.

## « À faire en premier » : jamais deux fois la même tâche
- Les étapes de l'accueil (retards, mails reçus, tâche du jour) sont dédoublonnées par action et identifiant : une tâche qui remplit deux conditions (suite à un mail reçu ET prévue aujourd'hui) n'apparaît qu'une fois, avec son premier motif.

## Doublons : jamais, à aucun niveau (8 décembre 2026)
- Affichage : une tâche, un mail ou un rendez-vous n'apparaît qu'une fois par liste. Toute liste construite en réunissant plusieurs filtres (retards, mails reçus, tâche du jour) se dédoublonne par identifiant avant l'affichage. Le garde-fou `noDupRows` (après chaque rendu) masque un second exemplaire dans l'accueil et dans « À ne pas rater ».
- Données : avant de créer une tâche ou un brouillon, l'agent cherche une tâche ouverte avec le même `src.id` et un titre voisin (même personne, même action) et la met à jour au lieu d'en créer une seconde. Un contrôle des doublons de titres parmi les tâches ouvertes fait partie de chaque passage ; en trouver un, le fusionner (`deleted=true` sur le doublon, `updated_at=now()`).
- Toute nouvelle liste de l'accueil réutilise ce dédoublonnage.

## Créneaux proposés par mail : le Hub calcule, l'agent ne commente pas
- Les choix d'une tâche de créneau s'écrivent « Accepter [jour] [date] à [heure] » (ex. « Accepter jeudi 10 décembre à 15h00 »), un choix par créneau reçu, sans note de conflit : le Hub lit la date et l'heure.
- Le Hub écarte tout créneau déjà passé (jamais « aujourd'hui à 16h » une fois 16h passée) et remplace un créneau en conflit avec un cours, un rendez-vous ou une période en entreprise par l'horaire libre le plus proche le même jour : « Proposer [jour] [date] à [heure] plutôt qu'à [heure demandée] ». Sans horaire libre ce jour-là, le créneau n'est pas proposé.
- L'agent n'écrit donc ni « Conflit avec le cours… » ni « Libre dans l'agenda… » dans `detail`.

## Calendrier : une fenêtre ne change jamais de taille sous le curseur (8 décembre 2026)
- Au survol, un bloc du calendrier ne doit jamais devenir plus petit que son état normal (sinon le curseur sort du bloc, il se replie, puis se rouvre : clignotement). Le survol agrandit seulement : `min-height` reprend la hauteur normale (`--eh`) et le minimum (`--mh`).
- Règle générale : aucun style `:hover` ne réduit la zone survolée.

## Bas de page : jamais de contenu coupé (8 décembre 2026)
- Dans Aujourd'hui, la colonne de gauche n'a plus de hauteur maximale ni de position collante : elle suit le défilement de la page, et la marge basse de 120 px reste visible. Un contenu qui dépasse son conteneur sans défilement propre est un défaut : vérifier avec une capture, page défilée tout en bas.

## Réactivité : détection immédiate des mails (8 décembre 2026)
- Chaîne : le script Gmail « Pont HUB » (déclencheur toutes les minutes, lecture seule) envoie chaque nouveau mail reçu à la fonction `mail-intake` de la base. Elle l'analyse aussitôt et crée les tâches et rendez-vous (`from:"mail"`, `instant:true`, `src {id: fil, msgId: message, label}`), écrit une ligne au journal et mémorise le message (`kind:"intake"`, une ligne par message) pour ne jamais l'analyser deux fois. Le Hub lit les changements toutes les 10 secondes (lecture incrémentale, lecture complète toutes les 2 minutes) et affiche « Nouveau mail détecté : … ».
- Sources de la fonction : `supabase/functions/mail-intake/index.ts` (la clé de réception n'y figure pas : elle est injectée au déploiement et dans le script Gmail, jamais dans le dépôt).
- L'agent horaire reste le seul à rédiger les brouillons. Pour chaque tâche `instant:true` sans brouillon, il prépare la réponse reliée par `taskId` et `replyTo`, sans recréer la tâche : avant toute création il cherche une tâche ouverte avec le même `src.id`.
- Dans le Hub, toute lecture périodique reste incrémentale : jamais de relecture complète de la table toutes les 10 secondes.

## Carte des acteurs : une vraie carte (8 décembre 2026, remplace la règle « liste »)
- Interlocuteurs > Carte des acteurs est un graphe : une pastille par personne (couleur = catégorie, taille = nombre de liens), des traits pour les liens (violet plein = lien noté, tirets = même réunion, bleu fin = même structure), un halo par structure avec son nom. Survol : la personne et ses liens ressortent, le reste s'estompe ; clic : ouvre la fiche ; molette et glisser : zoom et déplacement ; boutons zoom et recentrer.
- Mêmes filtres que la liste (catégorie, recherche). Les interlocuteurs sans lien sont masqués, avec un bouton pour les afficher. La liste (liens notés, par structure) reste disponible sous la carte, repliée (« Voir en liste »).
- Pas de bibliothèque externe : mise en page calculée dans `pro.js` (`netLayout`, `netSvg`), mémorisée tant que les liens ne changent pas.

## Travail de l'agent : seulement ce qui appartient à la tâche
- Dans la fiche d'une tâche, le bloc « Travail de l'agent » ne liste que les mails réellement liés : taskId de la tâche, réponse dans le même fil Gmail (replyTo = src.id) ou référence explicite (refs). Un mail qui concerne seulement la même organisation ou le même interlocuteur n'y figure jamais ; il reste visible dans l'onglet Liens.
- Quand un agent prépare un brouillon pour une tâche, il renseigne taskId (et replyTo si c'est une réponse) pour que le lien soit exact.

## Choix d'un créneau ou d'une réponse : jamais de tâche fermée en silence
- Quand Romane clique sur une proposition d'une tâche (accepter un créneau, etc.), la tâche « choisir » est réglée : elle devient « Valider le mail de réponse : … » (même échéance, même priorité) et reste dans Mes tâches d'Aujourd'hui jusqu'à la validation du brouillon, qui la ferme (12 décembre 2026, précise l'ancienne règle). Elle n'affiche plus de choix à faire, seulement l'étape suivante.
- La fiche s'ouvre aussitôt sur cet état. Tant que le brouillon n'existe pas, elle dit que l'agent le rédige ; dès qu'il existe, un bouton « Voir le brouillon de réponse » y mène directement.
- Pour cela, l'agent enregistre le brouillon avec taskId = id de la tâche et replyTo = fil Gmail de la tâche.

## Un clic sur une proposition est traité tout de suite
- Le message « Décision prise » n'est plus marqué urgent : il part à l'agent instantané, qui crée aussitôt le brouillon de réponse (adresse tirée de la fiche, fil Gmail, taskId), puis le rendez-vous au planning quand le choix accepte un créneau daté, puis met la tâche à jour. L'agent horaire ne fait que rattraper ce qui n'a pas été traité.
- Accepter un créneau ajoute toujours le rendez-vous au planning (jamais un simple brouillon de mail).

## Fonction instantanée : toutes les modifications de Romane, avec sobriété (8 décembre 2026)
- Avant chaque appel à la fonction instantanée, le Hub envoie d'abord toutes les modifications en attente (pas seulement le message), pour que l'agent lise l'état réel.
- La fonction lit le doc « Consignes de réponse des agents » (id 6f1f1c0e-0000-4000-8000-0000000000f2), qui contient un condensé des règles durables. Toute nouvelle règle de comportement ajoutée ici doit y être reportée en une phrase.
- Sobriété : l'agent horaire ne tourne que de 7 h à 21 h (heure de Paris), l'instantané gère le reste. Les petites demandes passent par le modèle léger, le gros modèle est réservé aux tâches complexes. Ne pas allonger les consignes sans nécessité : chaque mot est relu à chaque appel.

## Messagerie : jamais de consigne technique à l'écran (8 décembre 2026)
- Dans la messagerie et dans l'aperçu de la liste des agents, un message « Décision prise » n'affiche que le choix de Romane (« Choisir… Mon choix : … »). Les consignes envoyées à l'agent (rédiger, étapes, identifiants) restent cachées.

## Petits boutons et pastilles : jamais serrés (8 décembre 2026)
- Les boutons de tri (« Trier : date croissante, décroissante, type ») ont de l'air entre eux et occupent toute la largeur sur petit écran. Les lignes d'échéance ont plus de marge, une pastille de compte à rebours plus large, et le titre passe sous la pastille quand la place manque. Tout nouveau groupe de petits boutons suit la même règle : au moins 6 px entre deux boutons, 34 px de hauteur.

## Fiche de tâche en attente de brouillon : une seule étape claire (8 décembre 2026)
- Quand Romane a choisi (tâche `awaitDraft`, non terminée), la fiche n'affiche qu'un bloc « Prochaine étape » : choix enregistré, rendez-vous ajouté au planning du Hub (avec date et heure), brouillon prêt, et un seul bouton principal « Relire et valider le brouillon ». Plus d'onglets, de doublons « Travail de l'agent », de texte « Ce qu'il y a à faire », de bouton « Ouvrir le mail » ni de pastille « Terminée ». Seul « Marquer comme faite » reste en bas.
- La tâche se ferme toute seule (`settleTasks`) quand tous les mails liés (`taskId`) sont validés, déposés dans Gmail, programmés ou envoyés.
- Le planning du Hub n'écrit pas dans Google Agenda : il l'importe seulement par lien ICS. Le dire clairement à Romane.

## Appels et réunions : notes systématiques, photos acceptées (8 décembre 2026)
- Un appel ou une visio est une réunion. Après chaque rendez-vous terminé (visio, appel, réunion, entretien, ou avec participants ou lien), le Hub affiche sur Aujourd'hui une carte « Notes à déposer » avec « Déposer mes notes » et « Pas de notes » (réglage `noNotes`). Elle disparaît une fois le compte rendu enregistré.
- Dans « Notes de réunion », Romane peut ajouter jusqu'à 6 photos de ses notes manuscrites. La fonction `meeting-transcribe` (Sonnet, clé API) les transcrit, développe ses abréviations, marque [?] les mots douteux, puis le texte part à la scribe comme des notes tapées : résumé, fiches des personnes, tâches, liens, compte rendu. Les photos sont rattachées au compte rendu.
- Abréviations de Romane, à toujours développer (aussi dans la mémoire des agents et le doc de consignes f2) : « ° » en fin de mot = tion (solu° = solution) ; pr = pour ; rond barré = pas ; pcq = parce que ; m avec un chapeau = même ; tt = tout ; étab = établissement de santé ; transp et transportR = transporteur ; vrm = vraiment ; tps = temps ; ds = dans ; avc = avec ; w/ = avec (de l'anglais with) ; w/o = sans. Jamais de mot deviné : un doute se marque [?]

## Affichage téléphone : adapté sans toucher au web (8 décembre 2026)
- Tout ajustement pour iPhone vit dans un bloc `@media(max-width:760px)` en fin de la dernière feuille de style de `pro.js` (après les règles `!important` d'agrandissement du texte). Au-dessus de 760 px, le web ne bouge pas.
- Sur téléphone : en-tête compact (pas de ligne logo, boutons d'outils réduits, impression masquée), onglets et pastilles à taille de téléphone, fiches (tâche, rendez-vous…) avec icône et actions sur une ligne puis titre pleine largeur, mascotte flottante masquée, bouton « + » plus petit.
- Tester avec Playwright en émulation iPhone sur `dist/index.html` (qui porte la balise viewport ; `preview.html` ne l'a pas).

## Tâche d'appel ou de réunion : un seul geste, déposer les notes (8 décembre 2026)
- Une tâche dont le titre commence par appeler, appel, téléphoner, visio, réunion, entretien, rdv ou rendez-vous n'affiche que : le rappel du sujet, un bouton « Déposer mes notes de réunion » et « Marquer comme faite ». Rien d'autre (ni travail de l'agent, ni source, ni onglets). Une fois le compte rendu enregistré, la tâche se ferme seule.
- « Travail de l'agent » ne liste que les mails dont `taskId` est celui de la tâche (ou `refs`) et seulement ceux encore à traiter (brouillon, validé). Jamais un mail déjà envoyé, jamais un mail simplement de la même conversation (`replyTo`) : il peut être adressé à une autre personne.

## Modèles en stock : groupés par besoin, logo jamais déformé (8 décembre 2026)
- La page Supports > Modèles regroupe les trames sous trois titres clairs (Présenter CareWay, Rencontrer un partenaire, Chercher un financement). Chaque carte : miniature, nom, public, durée, une description courte, deux boutons (Utiliser, Via l'agent). Pas de mur d'étiquettes.
- Le logo CareWay d'une diapositive garde son ratio (`.sl .lg` en largeur automatique) : ne jamais le laisser s'étirer dans une miniature.

## Documents : seulement de vrais fichiers, rangés comme sur l'ordinateur de Romane (8 décembre 2026)
- L'onglet Documents (Armoire) n'affiche que les fichiers de Romane (type `fichier`) et ses comptes rendus de réunion. Jamais de mémos d'agent, fiches de préparation, décisions, publications, procédures, modèles de mails, supports ni tâches : ils restent dans leurs sections (Supports, Commercial, Stratégie…). Ne pas y ranger un résumé ou un « en bref » : si ce n'est pas un fichier que Romane aurait chez elle, ça ne va pas dans Documents.
- Arborescence de premier niveau, identique à son ordinateur : Concours (CRECE 2026, Pépite 2026, Étudiant-Créateur 2026, Trophées E-santé 2025, Miss Mandarine 2026), Général, Partenaires, Présentation, Technique, plus Comptes rendus. Les sous-dossiers viennent de ses dossiers importés.
- Fichiers jusqu'à 4 Mo : dans la base. De 4 à 50 Mo : bucket privé Supabase `armoire` (chemin `<user_id>/…`, politiques par propriétaire), la base ne garde que `storage` (chemin), `name`, `mime`, `size`. Au-delà de 50 Mo (ex. vidéo) : non copié, dit clairement.
- L'import d'un dossier ignore les éléments d'une page web enregistrée (`*_files/`, .js, .css), saute les doublons (même dossier, même nom, même taille) et dit ce qui n'a pas été copié.

## Téléphone : menu, couleurs, écran de chargement (8 décembre 2026)
- Sur téléphone (≤ 760 px), la navigation est une barre fixe en bas (Accueil, Mails, Agent, Menu) ; « Menu » ouvre une feuille qui liste toutes les rubriques et sous-rubriques. Le réglage « masquer le menu » est ignoré sur téléphone. Le web (> 760 px) ne change jamais.
- Palette téléphone neutre (gris chaud, accent olive), jamais d'ensemble vert ; texte du « Conseil du jour » lisible en clair comme en sombre.
- Écran de chargement et fond de connexion : sur écran étroit (< 600 px) les pixels du décor sont réduits pour que les trois maisons ne se chevauchent pas.
- Tout changement d'affichage se teste en émulation iPhone, en clair et en sombre, avant fusion.

## Progression visuelle et liste des discussions (8 décembre 2026)
- Tout traitement long lancé depuis le Hub (lecture de photos, mise en ordre de notes) montre Pimpon, la petite ambulance CareWay, qui avance sur une route avec une barre et une phrase d'étape. Jamais un simple bouton grisé.
- Dans la messagerie, la classe `.agn` de la liste des discussions ne doit pas hériter du badge de date de l'agenda (même nom de classe) : sinon noms illisibles sur fond sombre.

## Relire les mails d'un interlocuteur dans la fiche du mail (8 décembre 2026)
- Dans la vue et l'édition d'un mail, le volet « Historique » ouvre chaque mail envoyé à la personne et chaque mail reçu d'elle en texte intégral (expéditeur, destinataires, copie, texte exact), jamais seulement une ligne.
- L'onglet « Mails qui la mentionnent » liste tous les mails du Hub où elle est citée, avec un extrait et « Lire le mail entier ». Le mail de mise en relation (celui où quelqu'un la présente à Romane) passe en premier avec l'étiquette « Mise en relation », pour ne jamais se répéter.
- Valable pour tous les interlocuteurs. La fonction de réception conserve désormais le texte intégral des mails reçus (7 000 caractères) ; tant qu'elle n'est pas redéployée, seuls le résumé et les fils déjà chargés sont lisibles.

## Les vrais mails dans le Hub (8 décembre 2026)
- Romane veut relire, dans la fiche d'un mail, le texte exact des mails échangés avec la personne, ceux qui la mentionnent, et le mail de mise en relation. Ces mails doivent donc être dans le Hub, jamais seulement dans Gmail.
- Format : un document `doc` de type `mail-archive` par fil Gmail (`threadId`, `subject`, `msgs` : id, dir « in » ou « out », from, fromEmail, to, cc, date, subject, text). Id : `md5('mail-archive:' || threadId)::uuid` (réécriture sans doublon). Texte mot pour mot : on retire seulement les images, les liens de réseaux sociaux, la mention de confidentialité et la partie citée.
- À chaque passage, pour tout mail créé ou mis à jour pour un interlocuteur (brouillon, réponse, remerciement), l'agent archive d'abord le fil Gmail d'origine, le fil de mise en relation s'il y en a un, et les fils où la personne est citée. Pas d'archive pour un premier contact froid sans échange.
- Un document `mail-archive` n'apparaît jamais dans Documents. Le Hub fusionne archives et brouillons sans doublon (même sens, même jour, même objet). Les notes de l'agent de la fiche contact s'affichent sous l'étiquette « Note de l'agent ».
- Une même personne peut avoir deux adresses : le Hub la reconnaît aussi par son nom (« DONADIO Laure » = « Laure Donadio »).

## Annuler la dernière action (8 décembre 2026)
- Le Hub garde en mémoire (pendant la session) les 25 dernières actions faites par Romane. Bouton ↶ « Annuler » dans la barre du haut (grisé quand il n'y a rien à annuler, avec l'action nommée au survol), raccourci Ctrl+Z (Cmd+Z) hors champ de saisie, et un rappel « Tâche faite. Toucher pour annuler. » après avoir coché une tâche.
- Une action = tout ce qui est écrit dans la même fraction de seconde (ex. tâche faite et ligne du Journal). Annuler restaure l'état d'avant, ou supprime ce qui vient d'être créé.
- Ne sont pas annulables : les messages envoyés à l'agent, les écritures de fond (agent, synchronisation) et les mails déjà partis.

## Notes de l'agent intégrées aux échanges (8 décembre 2026)
- Dans la fiche d'un mail, l'onglet « Historique » ne contient que de vrais mails. Chaque note de l'agent de la fiche contact est rattachée au mail du même jour, en « Résumé : … » sous son objet (ton : une phrase qui dit ce qui s'est passé). Une note sans mail ce jour-là va dans le bloc « Résumé des échanges » en haut de la fiche.
- Quand l'agent ajoute une note à l'historique d'un contact, il la date du jour du mail concerné, pour qu'elle s'y rattache.

## Jamais de sentiment dans les mails professionnels (8 décembre 2026)
- Interdit dans tout mail professionnel et de prise de rendez-vous : exprimer un sentiment de Romane (heureuse, très heureuse, ravie, enchantée, contente, plaisir, avec plaisir, honorée, touchée, « cela compte beaucoup »). On écrit les faits : « Je souhaiterais recueillir votre regard… », « Je me présente par ce message », « Je reste disponible… ».
- Cette règle l'emporte sur toute formule d'exemple d'un autre document (le modèle de courriers contient encore « Je serais heureuse de savoir si… » : ne pas le reprendre). Relire chaque brouillon avant de l'enregistrer.
- Le 8 décembre 2026, 21 brouillons en cours ont été corrigés. Les mots « heureuse » et « plaisir » ne doivent plus apparaître dans aucun brouillon.

## « Nous revenons vers vous » (8 décembre 2026)
- Quand un interlocuteur répond « nous revenons vers vous » (ou renvoie la suite à plus tard), il n'y a rien à faire maintenant : ni tâche de réponse, ni brouillon. On laisse environ 2 semaines. Sans nouvelles passé ce délai, une seule tâche « Relancer X si pas de nouvelles » (échéance = date du mail + 14 jours), puis un brouillon de relance. Un simple accusé de réception n'appelle pas de remerciement.
- Premier cas : Cécile Dedieu (CHU de Toulouse), message du 8 décembre. Tâche de relance au 22 décembre 2026, brouillon écarté.

## Mails : consignes définitives (8 décembre 2026, ne jamais redemander)
- CareWay est nommé dans le corps du mail (pas seulement dans la signature), le site entre parenthèses juste après le premier « CareWay » : CareWay (https://carewaytransport.fr). Jamais de ligne « Pour en savoir plus ».
- Aucun sentiment ni gratitude appuyée : heureuse, ravie, enchantée, contente, plaisir, honorée, touchée, reconnaissante, « cela compte beaucoup ». Écrire « Pourriez-vous… ? » plutôt que « Je vous serais reconnaissante de… ».
- Mails courts, sans répétition. Si la personne qui fait la mise en relation a déjà présenté CareWay, ne pas le re-présenter : contexte en une phrase, demande, créneau.
- Réponse à une mise en relation : ton de collègue, jamais de prospection ni d'argumentaire commercial.
- Remerciements : jamais exhaustifs quand il y a plusieurs mises en relation ou plusieurs aides, un remerciement global en une phrase. Écrire « Je te remercie » / « Je vous remercie » plutôt que « merci ».

## Modèle de remerciement à un introducteur (écrit par Romane, 8 décembre 2026)
« Bonjour Anne-Sophie, Je te remercie infiniment pour les mises en relation récentes avec les établissements de santé, ainsi que pour le temps que tu consacres à CareWay. Entrer en contact avec ce type de profils est une aide plus que précieuse au stade actuel du projet, qui n'attend plus que la confiance des futurs utilisateurs pour décoller ! Je vais écrire très prochainement à [personnes présentées], et te tiendrai informée des suites. Merci encore et à très vite, »
Remerciement global (jamais un établissement après l'autre), une phrase sur l'utilité pour le projet, annonce des prochaines étapes. Reprendre ce style pour tout remerciement d'un introducteur.

## Une tâche n'affiche que SES brouillons (8 décembre 2026, demandé plusieurs fois)
- Dans une tâche (et sous une réponse de la messagerie), un brouillon n'apparaît que s'il est rattaché à cette tâche : même `taskId`, référence dans `refs`, ou `replyTo` égal à l'identifiant du mail source de la tâche. Jamais par ressemblance de nom ou d'organisation.
- Quand l'agent crée un brouillon pour une tâche, il renseigne `taskId` (et `replyTo` pour une réponse) pour qu'il soit lié sans ambiguïté.
- Romane doit voir, dans la tâche, uniquement ce qu'elle doit faire pour cette tâche précise.

## Ton des mails pro (8 décembre 2026, définitif)
- Posé, sûr de soi sans arrogance ni fermeté, toujours bienveillant et positif.
- Interdits : adverbes et tournures de politesse appuyée (« très aimablement », « sincèrement », « chaleureusement », « gentillesse »), et toute formule qui fait mendier (« consacrer un peu de votre temps », « si vous avez quelques minutes », « je me permets »).
- Dire simplement ce qu'on fait et ce qu'on propose : « Je suis disponible pour un échange par téléphone ou en visio, selon ce qui vous convient le mieux. »
- Exemple validé : « Madame El Fassi m'a mise en relation avec vous. Je suis Romane Cano, fondatrice de CareWay (https://carewaytransport.fr), une plateforme qui simplifie la coordination du transport sanitaire programmé. »

## Apprendre le style de Romane à partir de ses corrections (8 décembre 2026, permanent)
- À chaque passage, pour chaque brouillon dont `data.orig.body` (version de l'agent) diffère de `data.body` (version de Romane) et sans `data.styleLearned`, déduire la règle de chaque correction, l'ajouter ici et dans le document de consignes (Supabase), puis renseigner `styleLearned` avec la date. Romane ne doit jamais avoir à le demander ni à répéter une correction.
- Règles apprises le 8 décembre 2026 :
  1. Clôture « Cordialement, » (plus « Bien cordialement ») pour les mails institutionnels ; « Belle journée, » puis « Cordialement, » pour les partenaires.
  2. La présentation de CareWay dans son propre paragraphe, la demande dans un autre.
  3. Mails plus courts : supprimer « Si ce créneau devait évoluer… je m'adapterai », « Je souhaiterais recueillir votre regard… » quand la demande est claire, et toute excuse ou politesse en trop.
  4. Le remerciement tient dans un paragraphe court, avant le fond.
  5. Avec partenaires et introducteurs (Anne-Sophie, Mme El Fassi, Mme Nedjari, Léandre), elle écrit chaleureux et positif : remercie l'équipe dans son ensemble, peut dire « infiniment », « réel plaisir », « bienveillance », « J'espère, comme vous, que… », « Je reste à votre entière disposition », et finit sur une phrase d'élan (« Je prendrai contact avec eux au plus tôt ! »). La chaleur est permise envers eux, pas dans une première prise de contact ni un mail de rendez-vous.
  6. Prénom possible avec vouvoiement quand la relation est installée (« Bonjour Fatem-Zahra, » + « vous »). « Madame Nedjari, » sans « Bonjour » est possible.
  7. Récapitulatifs : puces sans point final, pas de détails financiers ni de noms individuels superflus, pas de « avec plaisir » ni « très reconnaissante ». Ajouter le contexte utile (profils d'interlocuteurs, calendrier), formuler ce qu'elle peut faire (« je peux débloquer les fonds… ») plutôt que des engagements chiffrés.
  8. « Me convient parfaitement » plutôt que « très bien » pour accepter un créneau.

## Déjà présentée = pas de re-présentation (8 décembre 2026, corrigé plusieurs fois par Romane)
- Avant d'écrire à quelqu'un, lire le fil source. Si l'introducteur a déjà présenté Romane et CareWay (même en copie), ne pas se re-présenter : pas de « Je suis Romane Cano, fondatrice de CareWay, une plateforme… ».
- Écrire seulement « [Introducteur] m'a mise en relation avec vous au sujet de CareWay (https://carewaytransport.fr) », remercier d'avoir accepté l'échange, puis la demande ou les coordonnées. CareWay reste nommé dans le corps avec le site entre parenthèses, sans description.
- Présenter CareWay en détail uniquement pour un contact froid, ou si personne ne l'a présenté.

## L'apprentissage du style joue aussi à la validation (8 décembre 2026)
- Quand Romane valide un brouillon qu'elle a modifié (`orig.body` différent de `body`), le message de validation envoyé à l'agent lui demande de comparer les deux versions, d'ajouter les règles apprises et de renseigner `styleLearned`, avant de créer le brouillon Gmail.

## Notifications du Hub lisibles (8 décembre 2026)
- Une notification reste au moins 5 secondes, plus 70 ms par caractère ; 9 secondes minimum quand elle propose une action. Elle se met en pause au survol ou au toucher, et un clic la ferme. Ne jamais revenir à un affichage de 2 secondes.

## File d'attente Gmail visible (8 décembre 2026)
- L'onglet « Mails à valider » affiche en haut une liste « En attente de Gmail » : les mails validés dont le brouillon Gmail n'est pas encore créé, avec l'heure de validation, un bouton Lire et, si le pont est renseigné, « Créer maintenant ». En dessous, « Déjà dans Gmail depuis 24 h ». Romane doit toujours pouvoir voir ce qui est enregistré et ce qui attend.
- L'agent passe un mail en « drafted » dès que le brouillon existe, sans quoi il reste dans la file.

## Valider un mail ferme sa tâche (8 décembre 2026, demandé plusieurs fois)
- Dès que Romane valide un mail, la tâche d'écriture associée (titre commençant par écrire, répondre, envoyer, relancer, remercier, rédiger, ou tâche « brouillon attendu ») se termine si TOUS ses mails sont validés, déposés dans Gmail ou envoyés. Le rattachement se fait par `taskId`, `refs` ou `replyTo` = mail source de la tâche, jamais par ressemblance de nom.
- L'agent renseigne donc toujours `taskId` et `replyTo` à la création d'un brouillon.

## Format des réponses (8 décembre 2026, déjà demandé)
- Fait / Décision pour toi / Limites : une catégorie sans contenu est omise, jamais écrite « Aucune » (économie de tokens).

## Un mail = une seule tâche (8 décembre 2026, exigence ferme de Romane)
- Un brouillon n'appartient qu'à UNE tâche. Son `taskId` l'emporte toujours : le rattachement par fil source (`replyTo`) ne s'applique qu'aux mails sans tâche propre. Ainsi la tâche « Écrire à Mmes Assoun et Noël » n'affiche pas le remerciement à Anne-Sophie, même s'ils répondent au même fil.
- Un brouillon créé pour une tâche porte toujours son `taskId` (obligatoire). Avant de créer une tâche, vérifier qu'aucune tâche ouverte n'a le même objet ; ne jamais créer deux tâches pour le même mail.
- Valider ou fermer une tâche ne concerne que ses propres mails.

## Mise en relation avec plusieurs personnes : un mail par personne (8 décembre 2026, exigence de Romane)
- Quand un mail de mise en relation présente plusieurs personnes, lire leurs structures. Si elles viennent de groupes différents (ex. Clinique Pasteur et groupe Clinique Avenir), les contacter indépendamment : un brouillon par personne, avec son seul destinataire, une mention de SA structure, sans citer l'autre. L'introducteur reste en copie.
- Un seul mail commun uniquement pour des personnes de la même structure.
- Vérifier ce point à chaque mise en relation, avant de rédiger. Les brouillons d'une même tâche portent le même `taskId` ; la tâche ne se termine que lorsque tous sont validés.

## Planning : aujourd'hui bien visible (8 décembre 2026)
- Dans le planning, la journée du jour est visible mais douce : teinte légère, filet violet en haut de l'en-tête, « auj. » ; jamais de fond plein sombre qui masque le texte.

## Noms de structures : double vérification par le domaine (8 décembre 2026, exigence de Romane)
- Avant d'écrire le nom d'une structure (mail, fiche, tâche), le comparer au domaine de l'adresse mail de la personne : v.noel@clinavenir.fr donne « Clinavenir » (et non « Clinique Avenir »), cassoun@clinique-pasteur.com donne « Clinique Pasteur ».
- En cas de doute ou d'écart, le domaine, la signature et le site officiel font foi sur la déduction. Ne jamais reprendre un nom depuis un résumé sans le recouper avec le domaine.

## Contacts individuels : une tâche par personne (8 décembre 2026)
- Une mise en relation avec plusieurs personnes de structures différentes crée UNE TÂCHE ET UN BROUILLON PAR PERSONNE : titre « Écrire à [Prénom Nom] ([structure]) après la mise en relation », `taskId` du brouillon = sa propre tâche. Jamais une tâche commune.
- Exemple : tâches distinctes pour Catherine Assoun (Clinique Pasteur) et Virginie Noël (Clinavenir).

## La liste d'attente Gmail est toujours trouvable (8 décembre 2026)
- Elle se trouve en haut de Prospection > Mails à valider, affichée même vide (« Rien en attente »), et la page Aujourd'hui affiche un rappel avec un bouton « Voir la liste d'attente » dès qu'un mail validé n'est pas encore dans Gmail.

## File d'attente du passage de l'agent (8 décembre 2026)
- La liste d'attente affiche tout ce qui sera traité au prochain passage de l'agent : mails validés dont le brouillon Gmail n'existe pas encore, et tâches confiées à l'agent pas encore traitées. Elle est en haut de Prospection > Mails à valider, avec un rappel sur la page Aujourd'hui.
- L'agent met à jour `agentStatus` (« done ») sur chaque tâche traitée et le statut « drafted » sur chaque mail dont le brouillon existe : c'est ce qui les retire de la liste.

## La file d'attente a sa propre page (8 décembre 2026)
- Pilotage > File d'attente : mails validés et tâches confiées qui passeront au prochain passage de l'agent. Elle n'est PAS dans « Mails à valider » (réservé aux mails à valider). Pastille de compteur dans le menu et rappel sur Aujourd'hui.
- Tout ce qui s'ouvre se referme au second clic : l'en-tête de la file, chaque ligne (aperçu du mail inline), et plus généralement tout panneau ouvert par un clic. Ne jamais livrer un panneau qu'on ne peut pas refermer.

## Signature et logo : une seule règle, toujours (8 décembre 2026, remplace les règles précédentes sur la signature)
- Tout brouillon a, à la fin de son texte, le bloc signature : Romane Cano / Fondatrice de CareWay / 07 82 91 56 93 / carewaypro@gmail.com. Ajouter le bloc à tout brouillon qui n'en a pas.
- Le logo CareWay (https://carewaytransport.fr/photos/careway-logo-horizontal.png, 170 px) s'ajoute au-dessus du nom dans le HTML. Le Hub reconstruit le champ `html` depuis le texte final à CHAQUE validation (jamais repris d'une ancienne version) : le texte signature du corps en est retiré puis remplacé par le bloc HTML avec logo, donc une seule signature.
- L'agent crée le brouillon Gmail avec `htmlBody` = champ `html` du mail, SANS `includeSignature` (sinon doublon). Si `html` manque, il le construit avec ce gabarit : paragraphes, puis logo, puis signature. Contrôle après création : un seul logo, une seule signature.
- Cette règle remplace « includeSignature: true » et le retrait du bloc texte.

## L'heure du prochain passage est toujours affichée (8 décembre 2026)
- Partout où quelque chose attend l'agent (file d'attente, rappel d'Aujourd'hui, message après validation d'un mail, tâches confiées), le Hub affiche « prochain passage à HH h MM (dans N min) », calculé depuis la minute réglée dans Réglages > Agent (43 par défaut).

## Conseil du jour et journal (8 déc. 2026)
- Le « Conseil du jour » s'affiche dans la barre du haut du Hub, à droite, au-dessus de Messagerie (ordinateur) ; sur téléphone il reste en carte dans Aujourd'hui.
- Journal : « Jour suivant » est grisé (« Dernier jour ») quand on est déjà sur le jour le plus récent ; un bouton désactivé doit toujours se voir comme tel.

## Site de CareWay : premier contact seulement (8 déc. 2026)
- Le site « (https://carewaytransport.fr) » après CareWay n'est mis que dans un tout premier mail à quelqu'un qui n'a jamais échangé avec Romane. Si la personne a déjà échangé avec elle (mail précédent, rendez-vous, échange en cours, Technopole, etc.), ne jamais remettre le site ni représenter CareWay. Vérifier dans Gmail avant de rédiger.

## Chaleur selon la relation (8 déc. 2026)
- Avec une personne déjà connue (Technopole : Clément, Marjorie, Yann), Romane est plus chaleureuse et simple, et calque le style des mails reçus et de ses envois précédents à cette personne : courts, « Bonjour Clément, », « Merci pour cette démarche », « Voici… », « N'hésitez pas si… », clôture « Bonne journée ! » puis « Cordialement, ». Pas de formules de première prise de contact. Avant de rédiger pour un contact connu, lire ses derniers échanges Gmail (reçus et envoyés) et imiter leur ton.

## Carte des acteurs et Aujourd'hui (8 déc. 2026)
- Carte des acteurs : les noms ne doivent jamais se chevaucher ; la séparation est recalculée à l'affichage et le cadrage s'adapte au nombre de contacts.
- Aujourd'hui : le calendrier de droite n'a pas de défilement interne, c'est la page qui défile.

## Lot du 10 déc. 2026
- Recherche : filtres par type (tâche, mail, fiche contact, concurrent, échéance, rendez-vous) avec compteurs.
- File d'attente : « Rien en attente » et « Déjà dans Gmail depuis 24 h » en cartes sur toute la largeur.
- Dossier de justificatifs d'une tâche : l'ajout confirme le total, force la synchronisation et signale tout échec ; fichier jusqu'à 4 Mo.
- Rendez-vous : section « Préparation » en tête (fiche liée, sinon retrouvée par le nom, sinon bouton « Préparer la fiche maintenant ») et carte « À préparer aujourd'hui » dans Aujourd'hui.
- Rendez-vous en double (même titre et même début) : le Hub n'en garde qu'un, automatiquement.
- Gmail : lien du site toujours https://carewaytransport.fr/ ; le pont (agents/pont-gmail.gs, version 3) applique la signature Gmail « Signature CareWay » (signature par défaut) et n'ajoute jamais de pièce jointe.
- Messagerie des agents : toujours une réponse en texte, jamais « Je n'ai rien modifié » (règle ajoutée aux consignes lues par les agents).

## Modèle des conversations (10 déc. 2026)
- Toute nouvelle conversation avec Claude utilise Sonnet 5.5, effort moyen. Réglage Hub : doc settings (model = claude-sonnet-5-5, effort = medium).

## Fiches en lecture (10 déc. 2026)
- Les fiches (préparation de visio, notes, documents) s'affichent avec les onglets en barre horizontale sous le titre et le contenu centré, large, sans colonne latérale ni vide.

## Clément (Technopole) : tutoiement
- Romane tutoie Clément Chacon : « J'espère que tu vas bien. », « Je t'informe aussi que… ». Ne plus le vouvoyer.
- Ses mails à lui se terminent par « Bonne journée ! » puis « Cordialement, ». Une touche de familiarité (« :) ») est acceptée avec lui.
- Exemple validé par Romane (10 déc.) : « Bonjour Clément, / J'espère que tu vas bien. Voici mes trois idées de formations pour le calendrier 2027 : … / Je t'informe aussi que j'ai fait le virement de 100€ pour l'accompagnement de la Technopole :) / Bonne journée ! / Cordialement, ».
- Penser à mentionner un paiement effectué quand il est connu dans le Hub.

## Code à copier-coller
- Quand Romane doit coller du code ou un texte quelque part, envoyer uniquement le texte complet et prêt à copier, dans un seul bloc, sans explication ni étapes autour. Jamais un extrait à insérer à la main : toujours le fichier entier.

## Mise en page des fenêtres (règle durable)
- Toute fenêtre (rendez-vous, fiche, mail, document) : jamais de défilement horizontal, jamais de titre coupé en haut, onglets sur plusieurs lignes plutôt que défilants, en-tête et boutons toujours visibles, seul le contenu défile, largeur utilisée au maximum sans grands vides.
- Une capture de Romane montrant une coupe ou un défilement est un défaut à corriger partout (même composant), pas seulement sur l'écran photographié. Un filet de sécurité commun existe dans le CSS (« Filet de sécurité commun à toutes les fenêtres ») : l'enrichir plutôt que d'ajouter des cas isolés.

## Brouillons de relance ou de réponse : toujours le contexte
- Tout brouillon qui suit un échange existant (relance, réponse) doit contenir : le mail d'origine complet dans `thread` (de, à, copie, date, objet, texte) et, dans `context`, une note courte sur la personne (poste, qui l'a recommandée, dernier échange, durée sans réponse). Un brouillon sans mail d'origine ni contexte est incomplet : le retrouver dans Gmail (messages envoyés) avant de créer le brouillon.

## Heure des rendez-vous (règle durable)
- Tout rendez-vous affiché ou cité (Hub, messages des agents, fiches, mails, journal) porte toujours son heure quand elle existe : « jeu. 10 déc. 2026 · 15 h 00 », jamais la date seule. Dans le code, utiliser `fmtE(start)` pour un rendez-vous (et non `fmtD`).

## Communication : fenêtre dédiée, pas de filtres en pastilles
- Les publications se travaillent dans une fenêtre dédiée (clic sur une ligne) : image, texte, mots-clés, date, validation, navigation précédent / suivant.
- Pas de tri ni de filtre par pastilles (toggle) dans Communication : liste simple par mois.

## Carte des acteurs
- Un grand cercle = une structure ; les personnes y sont rangées en anneau ; les traits relient des structures différentes. Une phrase l'explique au-dessus de la carte.
- Le zoom (molette ou boutons) est progressif et borné : jamais de zoom démesuré.

## Page Aujourd'hui
- Sur grand écran, la colonne de gauche (tâches) et le calendrier de droite ont toujours la même hauteur.
- Carte des acteurs : on ne trace que les liens notés et les réunions communes entre structures (le cercle montre déjà « même structure »). Noms espacés pour ne jamais se chevaucher.

## Formulaires (concours, etc.)
- Chaque champ a une étiquette visible (jamais seulement un texte grisé), les champs sont regroupés par sections titrées, sur deux colonnes sur grand écran. En-tête et boutons d'action fixes, seul le corps défile.

## Concours : éligibilité et liens
- Tout concours ou appel à projets ajouté est vérifié contre le règlement officiel avant d'être proposé : éligibilité (oui, non, sous conditions), société exigée ou non, zone géographique, date limite. Le résultat et sa source sont notés dans la fiche (« Vérification du JJ/MM/AAAA »). Une condition non lue à la source reste « à vérifier ».
- Profil à confronter : étudiante entrepreneure (statut Pépite), société (SASU) non créée, création début 2027, basée en Occitanie, porteuse seule.
- Chaque fiche porte deux liens : le site du concours (`url`) et le formulaire d'inscription direct (`applyUrl`, bouton « S'inscrire » sur la carte). Si le formulaire n'existe pas, le dire.

## Documents : import de zip
- Documents > « Importer un zip » dézippe dans le navigateur de Romane et range les fichiers dans un dossier au nom du zip (sous-dossiers conservés, doublons ignorés). Aucune clé ni secret : c'est sa session qui envoie les fichiers.

## Publications LinkedIn : fenêtre, images, brouillon
- Un clic sur une publication ouvre la fenêtre dédiée, lisible d'un seul regard (image à gauche, texte à droite, consigne d'image repliée).
- Les visuels sont créés avec le vrai logo CareWay, Plus Jakarta Sans, #0B2545 / #0B6FD9 / vert, et rangés dans `visuels/` (clé `imageKey` de la publication). Ils sont intégrés au Hub au build, sans les publier sur le site. Pas de visuel inventé quand la consigne exige une photo, un badge ou un accord : on le dit.
- « Valider » une publication LinkedIn copie le texte et ouvre le brouillon de publication LinkedIn prérempli. Rien n'est publié sans qu'elle clique sur « Publier » dans LinkedIn.
- Avant de rédiger une publication, relire les publications déjà postées (statut « fait » et inventaire LinkedIn de Romane) pour ne jamais répéter un angle, un titre ou une tournure.
- Guide de style LinkedIn : à construire d'après les vraies publications et réponses aux commentaires de Romane (export LinkedIn des données). Sans ces textes, ne pas inventer sa voix.

## Toujours un lien vers l'action demandée
- Chaque tâche ouvre un bouton direct vers l'action attendue. Si la tâche porte un lien externe (`action = {type:"link"}`, formulaire, portail), il est affiché en premier. Sinon le Hub propose « Aller à l'action » vers la bonne section (mails à valider, communication, concours, trésorerie) ou la fiche de la personne citée.
- L'agent qui crée une tâche renseigne toujours le lien de l'action (`action.url`) quand il existe, jamais deviné ; sinon il cite le nom de la section ou de la personne dans le titre pour que le Hub trouve la cible. Une tâche sans lien possible le dit dans ses notes.
- Un bloc vide (par exemple « Source de l'information » sans source) n'est jamais affiché.

## Ordre et présentation
- Toute liste de dates (À ne pas rater, cette semaine, ce mois-ci, frise « À venir ») est classée dans l'ordre chronologique, heure comprise. Un rendez-vous affiche toujours son heure.
- La file d'attente montre un titre lisible par tâche confiée (première phrase), l'état (En attente, En cours) ; la consigne technique complète reste repliée.

## DM LinkedIn
- Romane veut gérer ses messages LinkedIn dans le Hub avec le même système que les mails : file à traiter, réponse proposée dans son style, validation par elle, lien direct vers la conversation.
- Elle veut du direct, pas un export de données. LinkedIn n'offre pas d'API publique pour la messagerie personnelle : le seul flux direct fiable sans risque pour son compte passe par les mails de notification LinkedIn reçus dans Gmail. Rien n'est envoyé sans sa validation, et l'envoi se fait par elle sur LinkedIn.

## Propositions reçues : « Ne pas donner suite »
- Quand Romane choisit « Ne pas donner suite » (ou dit qu'elle ne répond pas), aucun brouillon de réponse n'est créé et aucune relance n'est proposée. La proposition reste dans RH, Propositions reçues, et la tâche « Répondre ou non » se ferme.
- Un brouillon déjà préparé dans ce cas est supprimé, pas laissé à valider.

## Fenêtres d'ajout et de modification (tâche, rendez-vous, échéance, interlocuteur…)
- Même gabarit que le formulaire des concours : fenêtre large (820 px), en-tête avec icône, sections titrées (Essentiel, Remarques, Pièces jointes), deux colonnes, étiquettes toujours visibles, barre d'actions fixe en bas.
- Un titre long s'affiche en entier (zone qui s'agrandit), jamais sur une seule ligne coupée. Les remarques ont une grande zone qui s'adapte au texte.
- Construit : onglet Commercial, « Messages LinkedIn » (fiches `doc` de type `dm`). Fenêtre de lecture avec le message, la réponse proposée modifiable, « Copier la réponse et ouvrir LinkedIn », « C'est répondu », « Pas de réponse ». Consignes de l'agent dans `agents/commercial.md`.
- Prérequis côté Romane : activer dans LinkedIn l'envoi par e-mail des notifications de messagerie. LinkedIn ne fournit qu'un extrait du message dans le mail.
- Décision de Romane (10/12/2026) : les DM LinkedIn passent uniquement par les mails de notification (notifications de messagerie activées avec l'option E-mail). Aucun outil externe connecté à son compte LinkedIn, aucune extension, aucune automatisation de sa session.

## Images des publications
- Toute publication en brouillon ou planifiée a son image, créée par l'agent, sans consigne « image prévue » laissée à Romane. Visuels de marque (logo CareWay, bleu #0B6FD9, vert #1FA971, Plus Jakarta Sans), sans photo de personne inventée, sans fausse capture d'écran du produit, sans logo d'un tiers.
- Générateur : `visuels/specs.json` (une entrée par visuel : key, tag, title, sub, icon) puis `node scripts/visuels.mjs`. Le visuel `visuels/<key>.png` est embarqué au build, et la publication reçoit `imageKey:"<key>"`.
- Romane peut ajouter plusieurs images, remplacer, retirer, mettre une image en premier, télécharger. La première image est celle de la publication (`data.images`, liste de `{k}` visuel embarqué ou `{d}` document).
- Calendrier annuel : chaque jour reste lisible dans les cartes étroites (7 colonnes qui rétrécissent, titre du mois qui passe à la ligne).

## Supports (Mes supports, Modèles)
- Présentation en liste hiérarchisée, jamais en cartes : une ligne par support avec aperçu, titre et description, destinataire, durée de présentation (minutes et nombre de diapositives), objectif ou catégorie, actions. Tri par un clic sur l'en-tête de colonne (un second clic inverse). Sur petit écran, les colonnes passent sous le titre avec leur étiquette.
- Chaque support Canva porte un aperçu de sa première diapositive (`imageKey`, PNG dans `visuels/`, exporté depuis Canva). Tout nouveau support Canva reçoit son aperçu à la création.

## Carte des acteurs : couleurs et proximité
- Une couleur distincte par structure (palette de 16 teintes, la plus grande structure reçoit la première), appliquée au cercle, aux points et aux noms. Le titre du cercle reprend sa couleur.
- Les structures dont les personnes se connaissent ou sont liées sont posées côte à côte (attraction proportionnelle au nombre de liens, sans chevauchement). Dans chaque cercle, chaque personne se place du côté de ses contacts extérieurs, pour réduire les traits qui se croisent.

## Fiche de coût dans les visios avec les établissements
- Toute visio ou rendez-vous avec un établissement de santé (objectif pilote ou co-construction) rattache systématiquement la « Fiche de coût : co-construction d'un premier pilote CareWay » (doc `35b1f4aa-f7ee-4f4a-be60-552353494773`, Commercial/Fiches de visio) dans `docIds` de l'événement, à côté de la fiche d'aide de la visio.
- La fiche d'aide de la visio indique quand l'ouvrir (en fin d'échange, si l'interlocuteur demande comment se cadre un pilote) et ne la fait pas envoyer sans validation de Romane. Les montants restent des hypothèses à valider.
- Origine de l'idée : Pierre Passemard (appel du 8 décembre) et Mme El Fassi.

## Contexte de l'établissement dans les fiches de visio
- Toute fiche d'aide de visio avec un établissement de santé contient, juste après « Qui est-elle », une section « Contexte de l'établissement » : taille et activité (lits, séjours, consultations, urgences, spécialités fortes), budget, achat de transport (marchés publics, lots, montants, volumes si publiés), organisation du transport (service, outil de commande), contexte régional (ARS, CPAM), innovation (programmes, partenaires), logiciels déjà en place.
- Chaque ligne indique sa fiabilité et son année ; ce qui n'est pas public est écrit « non publié » avec la question à poser, jamais inventé. Les chiffres sont pour la compréhension de Romane, pas à citer comme acquis devant l'interlocuteur.
- Sources : rapport d'activité, marchés publics (BOAMP, TED, centrale des marchés), DREES, ARS, CPAM, presse. Modèle : fiche « Visio Laure Donadio (CHU de Toulouse) ».

## Fiches de coût et fiches à lire d'un trait
- Une fiche destinée à être lue ou envoyée (fiche de coût, proposition) est une vraie page : `flat:true` dans la fiche, toutes les sections affichées à la suite, sans onglets. « En bref » porte les chiffres clés (`chiffres`: liste de `[libellé, valeur, gros?, détail]`), pas une seule phrase.
- Fiche de coût : un budget fixe total approximatif, séparé des éléments variables, avec le calcul ligne à ligne (jours × coût journalier, hébergement), les hypothèses visibles et les sources. Aucune donnée inventée : ce qui n'a pas de prix public est écrit « non publié » ou « à chiffrer sur devis ».
- Tout nom de personne cité dans un rendez-vous (onglet Participants) ouvre directement sa fiche quand elle existe dans le Hub.

## Notes de Romane et transcription d'une même réunion
- Romane peut fournir les deux : ses notes (zone de texte ou photos) et la transcription (PDF, texte ou lien). Les deux comptent. En cas de contradiction, la transcription fait foi, surtout pour les chiffres ; le compte rendu signale l'écart au lieu de le trancher en silence.
- Ce que seules les notes de Romane contiennent (impressions, décisions, intentions) est conservé.

## Accueil : « À faire en premier »
- Le bouton d'un rendez-vous du jour ouvre directement la fiche du rendez-vous (préparation, lien, participants, compte rendu), jamais le planning.

## Animation de chargement (lecture des fichiers, mise en ordre)
- Écran centré avec route animée et fourgon, barre qui avance, temps écoulé, et quatre étapes visibles (Envoi, Lecture, Mise en ordre, Rangement). Le texte annonce la durée probable (une à deux minutes pour une transcription longue). Mouvement coupé si l'appareil demande moins d'animations.

## Pièces jointes d'un compte rendu
- Les photos de notes et la transcription (PDF) d'une réunion restent rattachées au compte rendu (`docIds`) et s'affichent dans la section « Pièces jointes » de la fiche, avec aperçu et bouton Ouvrir. Un bouton « Ajouter un fichier » permet d'en joindre d'autres après coup, sans refaire le compte rendu.
- Une réunion = un seul compte rendu : si Romane complète avec une transcription ou des notes, on fusionne dans la fiche existante (la transcription prime sur les chiffres) au lieu d'en créer une seconde. Une demande faite dans le même mail = une seule tâche.

## Mails après une réunion : relire les notes avant d'écrire
- Avant de rédiger un mail de suivi, relire le compte rendu et les notes de la réunion : reprendre ce que l'interlocuteur a déjà dit (par exemple « visite possible à partir du 18 janvier ») et proposer des créneaux précis APRÈS cette date, jamais des crochets vides ni une demande déjà acceptée reformulée. Vérifier l'agenda du Hub et les périodes école (ALT, cours ADE) avant de proposer, et signaler à Romane que les créneaux sont à confirmer.

## Soirées et événements de réseau (10 décembre 2026)
- Après une soirée ou un événement de réseau (remise des prix, salon, conférence), l'agent crée un compte rendu (type `fiche`, `meeting`, dossier `Commercial/Comptes rendus`, rattaché à l'événement par `eventId` et `docIds`) qui liste les mises en relation établies : personne, fonction, ce qu'elle propose, qui recontacter et dans quel but, délai. Exemple : remise des prix du concours étudiants créateurs de Castres-Mazamet, 10 décembre 2026.
- Chaque personne rencontrée a une fiche contact (téléphone et fonction notés, nom à compléter signalé) et le Hub crée UNE tâche par personne à recontacter, avec le but dans les notes.
- Tout le monde est remercié : le remerciement est inclus dans le mail de recontact (un seul mail par personne, brouillon à valider, jamais envoyé ni mis dans Gmail sans validation). Sans adresse mail, la tâche contient un SMS prêt à envoyer. Adresse ou nom inconnu : champ laissé entre crochets, jamais deviné.
- Tutoiement ou vouvoiement comme Romane l'a indiqué pour la personne ; ton sobre avec les institutions et établissements (pas de « J'espère que vous allez bien »).

## Mails : jamais de doublon pour une même tâche (11 décembre 2026)
- Avant de rédiger un mail pour une tâche, chercher les mails déjà liés à cette tâche (`taskId`) ou au même destinataire et au même sujet, en brouillon, validés, en attente ou envoyés. S'il en existe un, le modifier au lieu d'en créer un second. Une tâche déléguée dont le mail existe déjà passe en `agentStatus: done` avec une note, sans nouveau brouillon.
- Cas du 10-11 décembre 2026 : un second brouillon à Laure Donadio a été créé par l'agent de fond alors que le mail validé existait déjà ; supprimé.

## Mails : objets (11 décembre 2026)
- L'objet dit précisément de quoi parle le mail, en une ligne de 40 à 70 caractères : le sujet ou la demande, et l'organisme ou le projet concerné. Exemples tirés des mails envoyés par Romane : « CareWay - rencontre sur site », « CareWay - Mise en relation avec le CHIC de Castres-Mazamet », « CareWay - Mise en relation avec Pierre Fabre ».
- Jamais d'objet vague (« Merci pour ce soir », « Un échange »), ni lié au moment de la rédaction (« ce soir », « hier »), ni générique d'un mailing. Une réponse garde « RE: » et l'objet d'origine.

## Brouillons Gmail : signature avec logo, toujours (11 décembre 2026, règle finale)
- Cette règle remplace toutes les règles précédentes sur la signature et le logo (y compris celle du 8 décembre 2026 sur `html`).
- Tout brouillon Gmail est créé avec `create_draft` et `includeSignature: true`. Le `body` s'arrête après la formule de politesse (Cordialement, Belle journée…) : aucun bloc signature écrit à la main. La signature de carewaypro@gmail.com, avec le logo, s'ajoute seule.
- Après création, `get_draft` (FULL_CONTENT) : la signature `gmail_signature` figure une seule fois. Sinon, supprimer et recréer. `update_draft` ne permet pas d'ajouter la signature : pour corriger, supprimer le brouillon et en créer un nouveau, puis mettre à jour `gmailDraftId` dans le Hub.
- Le message de validation envoyé par le Hub à l'agent rappelle cette consigne à chaque mail validé.

## Établissements de santé : l'avancement reste dans la fiche contact (11 décembre 2026)
- Pour chaque contact d'un établissement de santé (CHU de Toulouse, CHIC de Castres-Mazamet, CPAM…), la fiche garde tout l'avancement : `history` daté après chaque échange (mail, visio, visite, soirée), `stage` à jour, `lastAction` et `nextAction` avec date, et `docIds` vers le compte rendu, la fiche de coût et la fiche de visio. Après chaque événement, les agents mettent la fiche à jour, sans attendre qu'on le demande.
- Ne pas confondre les établissements : la visite du service de régulation est celle du CHIC de Castres-Mazamet ; avec le CHU de Toulouse, il s'agit d'une rencontre en présentiel. Vérifier l'établissement avant d'écrire dans un objet, une tâche ou un mail.

## Format réel de l'échange : appel, visio ou rencontre (11 décembre 2026)
- Écrire le format réel de l'échange, jamais celui prévu à l'agenda. Si Romane dit qu'on s'est parlé au téléphone (par exemple parce que l'interlocuteur n'a pas pu ouvrir le lien de visio), écrire « appel » ou « échange téléphonique » dans le titre de l'événement, le compte rendu, la fiche contact, les tâches et les mails, et le noter dans les notes de l'événement. Exemple : Laure Donadio, CHU de Toulouse, 10 décembre 2026 : appel, pas visio.
- Dans le doute sur le format (appel, visio, présentiel), le demander à Romane ou le dire dans « Limites », sans l'écrire comme un fait.
- `update_draft` supprime la signature Gmail quand on change le corps : pour modifier le texte d'un brouillon, le supprimer et le recréer avec `includeSignature: true`. Un changement d'objet seul ne touche pas au corps.

## Mails : objets, forme de Romane (11 décembre 2026)
- Jamais « merci », « remerciement » ni « remerciements » dans l'objet : le remerciement est dans le corps du mail.
- Forme habituelle de Romane : « CareWay - [sujet précis] » (tiret simple entouré d'espaces), ou « [sujet] - CareWay » pour une mise en relation par quelqu'un (« Mise en relation par Luc Chatty - CareWay »).
- Les adresses réellement utilisées par Romane à l'envoi font foi sur la fiche : si elle corrige l'adresse d'un brouillon avant d'envoyer, le signaler et ne pas remettre l'ancienne.

## Vérifier avant d'agir sur un mail (11 décembre 2026)
- Avant de créer, recréer, modifier ou supprimer un brouillon Gmail, vérifier l'état réel : statut du mail dans le Hub, puis Gmail (`search_threads` avec `in:sent` et `in:drafts`, ou `get_draft`). Si Romane a déjà envoyé le mail, ne rien recréer : passer le mail du Hub en « sent » avec l'adresse et l'objet réellement utilisés.
- Plus généralement : relire l'état actuel (Hub, Gmail, agenda) avant de se lancer dans une correction, parce que Romane agit en parallèle (elle envoie, modifie, valide pendant que l'agent travaille). Le dire dans « Fait » quand l'état réel a changé le plan.

## Signature des documents : société en formation (11 décembre 2026)
Tant que CareWay n'est pas immatriculée, tout document à signer (convention, devis, lettre d'engagement, contrat) se signe : « Romane Cano, agissant au nom et pour le compte de la société en formation CareWay ». Ne pas écrire « Fondatrice de CareWay » seule sur un engagement. La signature des mails reste celle de Gmail. Les documents à portée juridique restent validés par M. Cordelier. Source : appel avec Léandre du 11 décembre.

## Dossiers et fiches : ne jamais rabaisser la solution (12 décembre 2026)
Dans les fiches de sollicitation, dossiers de candidature et papiers de présentation, ne pas minorer CareWay volontairement : choisir le stade (TRL) le plus haut que l'état réel du projet justifie, formuler l'état d'avancement positivement et factuellement (par exemple « validé techniquement en environnement de démonstration »), sans rien inventer ni affirmer de résultat non obtenu. Le stade se déduit de l'état d'avancement du Hub (dossier technique). Pour une question hors périmètre technique (dispositif médical, marquage CE, réglementaire, pratique hospitalière), ne pas deviner : l'écrire dans agents/questions-chatgpt.md.

## Pièces jointes d'un mail : fichiers déposés dans le Drive (12 décembre 2026)
- Un mail reste dans le Hub (statut draft) tant que Romane ne l'a pas validé : aucun brouillon Gmail avant sa validation, même quand le mail est prêt.
- Une pièce trop lourde pour être stockée dans le Hub (plus de 4 Mo ou fichier produit par un agent) est déposée dans le Drive de carewaypro@gmail.com et listée dans `attachments` du mail avec la source {drive:{fileId}}.
- Au passage du brouillon validé : pour une pièce {drive:{fileId}}, download_file_content, enregistrer le fichier dans le dossier de travail, puis create_draft avec une référence de fichier (sha256:<empreinte>:<chemin absolu>) et le nom indiqué dans `filename`. Vérifier avec get_draft que la pièce est présente une seule fois, avec la signature Gmail.
- Romane peut ajouter d'autres pièces (par exemple un accord signé) avec « Joindre un fichier » dans l'éditeur du mail ; elles gardent la source {hub:{docId}}.

## Notes, transcriptions et résumés : toujours en tirer les actions (12 décembre 2026)
Chaque fois que Romane ajoute des notes, une transcription, un résumé ou un compte rendu de rendez-vous, d'appel, de visio ou d'événement, y compris quand l'agent le traite en direct hors du pipeline du Hub, l'agent analyse tout le contenu, phrase par phrase, pour en dégager les actions avant de répondre. Ce n'est pas facultatif et il ne faut pas attendre qu'elle le demande.
- Chercher : conseils à appliquer, contacts à relancer ou à joindre, documents à envoyer ou à refaire, calculs et chiffrages à faire, démarches administratives, décisions à trancher (tâche mémo), mails à préparer (brouillon dans le Hub, jamais envoyé sans validation), personnes à ajouter ou à mettre à jour dans les fiches contact.
- Créer une tâche par action, titre qui commence par un verbe, notes qui citent la source (rendez-vous et date), `refs` vers le contact, `docIds` vers le compte rendu, échéance quand elle est donnée par la personne ou par un événement daté, sans en inventer. Ajouter les tâches dans `taskIds` et `tasks` du compte rendu.
- Avant de créer : vérifier qu'une tâche équivalente n'existe pas déjà (pas de doublon, voir aussi la règle des mails), et compléter la tâche existante si besoin.
- Dans la réponse à Romane, annoncer le nombre de tâches créées et leurs échéances, sans les recopier une à une.
- Un compte rendu sans aucune action est suspect : relire une seconde fois le contenu avant de conclure qu'il n'y en a pas, puis le dire.

## Tâches : pas de micro-tâches, déléguer, proposer les échéances (12 décembre 2026)
- Pas de micro-tâches : regrouper en une tâche par vraie action. Avant de créer, vérifier les tâches et délégations existantes ; ce qui est déjà confié à quelqu'un (par exemple statuts et immatriculation, préparés par Léandre et l'équipe juridique du M2 Droit) n'est pas recréé. Au plus une tâche de relecture ou de validation.
- Les calculs financiers (prévisionnel, seuil de rentabilité, trésorerie, plan de financement, fiche de coût) ne reviennent jamais à Romane : ils sont délégués automatiquement à l'agent concerné (Iris, Dante ou Damien), qui utilise toutes les données du Hub (business plan, modèle financier, comptes rendus). Ne pas lui demander de grille de salaire ni de chiffres : faire des hypothèses sourcées.
- Levée de fonds et Business Angels : différés tant qu'il n'y a pas la preuve que l'application fonctionne en conditions de test. Aucune tâche de levée de fonds d'ici là.
- Géosoft et DocaPost : pas de collaboration pour l'instant (décision finale du 12 décembre 2026), mais ils restent dans les collaborations potentielles. Ne pas relancer sans nouvelle décision de Romane.
- Échéances : toujours proposées par l'agent, selon l'ordre logique des étapes et l'urgence, sans attendre qu'elle les demande. Ordre actuel : conseiller bancaire et expert-comptable (urgent), dépôt du capital, immatriculation, puis rendez-vous avec les établissements, car sans société ils ne sont pas crédibles.
- Contacts de confiance (expert-comptable, conseiller bancaire, cabinet innovation) : les demander d'abord à la Technopole Castres-Mazamet, qui accompagne des startups.
- Les appels courts comptent aussi : analyser chaque appel, même de quinze minutes, pour en tirer les actions (voir la règle sur les notes et transcriptions).

## CareWay n'est pas un dispositif médical (12 décembre 2026)
Décision de Romane : la question est déjà validée, CareWay n'est pas un dispositif médical et n'en fera pas (les assistants IA restent administratifs et logistiques, sans diagnostic ni décision clinique). Dans les fiches et dossiers : dispositif médical « non », marquage CE « non applicable ». Ne plus poser la question à ChatGPT, ne pas la présenter comme « à confirmer », et ne pas ajouter de fonction à visée médicale sans en parler à Romane.

## Échéances le week-end pendant l'alternance (12 décembre 2026)
Pendant les périodes en entreprise chez Docaposte (voir « Alternance, jours fériés, charge »), Romane est occupée en semaine de 9 h à 17 h. Préférence de Romane : travailler un peu plus le week-end que le soir en semaine, sans la surcharger. L'agent place toutes les tâches non urgentes le week-end, 3 au plus par jour (les plus longues d'abord, jamais plus de 2 tâches longues le même jour), et évite les soirées de semaine. Aucune création de tâche pour cela. Seules les démarches qui exigent un jour ouvré (banque, administration) restent en semaine, et l'agent le signale à Romane avec la meilleure plage (début de matinée, pause ou après 17 h). Les tâches déléguées aux agents ne sont pas concernées.

## Accords de confidentialité : toujours le modèle des étudiants du M2 (12 décembre 2026)
Tout accord de confidentialité de CareWay reprend exactement le « Modèle d'accord de confidentialité » rédigé spécialement pour CareWay par les étudiants du M2 Droit de l'entreprise (envoi de Léandre du 24 novembre 2026, avec la « Note d'information sur le modèle d'accord » ; fichiers dans l'Armoire du Hub). Ne jamais utiliser un autre modèle ni réécrire les clauses : seuls les champs entre crochets se complètent (identité et adresse du destinataire, nature de l'opération). Romane signe en tant que fondatrice, agissant pour le nom et pour le compte de la société CareWay en formation. Une adresse ou une date de naissance inconnue reste entre crochets, jamais devinée. Quand un destinataire impose sa propre trame (par exemple un établissement de santé), le dire à Romane avant de l'utiliser. Tout accord reste à faire valider par M. Cordelier avant usage.

## Simulateurs de rentabilité par établissement (12 décembre 2026)
- Où : Pro, Stratégie, Simulateurs de rentabilité. Accès aussi depuis la fiche d'un contact d'établissement de santé (bouton €) et depuis un compte rendu (bouton « Simulateur de rentabilité »). Premier établissement : CHU de Toulouse, sans aucune valeur préremplie.
- Confidentialité : les données se saisissent seulement dans Pro et vivent dans pro_items (doc, type `simulateur`, champs `orgKey` et `contactId`, trois scénarios `sc`, `versions` jusqu'à 15). Jamais de chiffre client ou CareWay, ni de nom ou coordonnée de personne, dans le code, les commits ou les PR (dépôt public). Le seul jeu de nombres du code est l'« exemple fictif », marqué comme tel dans la source de chaque valeur.
- Principes : une donnée inconnue reste vide, jamais zéro ; chaque valeur a un statut (mesuré, déclaré, hypothèse, inconnu), une source, une date, un périmètre. Les valeurs sont déclaratives tant qu'elles ne sont pas confirmées ; la licence est une fourchette conditionnelle, jamais un prix validé ; aucune économie non démontrée n'est présentée comme acquise ; jamais de substitution de transport pour le seul motif financier ; pas de double comptage (incidents corrigés de la réorientation, temps déjà compté ailleurs). Offre non viable (plancher au-dessus du plafond, marge impossible) : le dire, ne jamais proposer de prix arbitraire.
- Export : la fiche de négociation n'inclut ni coût interne, ni prix plancher, ni marge, sauf case cochée par Romane.
- Formules : dans `pro.js`, entre `ROI-CALC-START` et `ROI-CALC-END` (économie de mode, incidents, valeur du temps, coût total, gain net, retour, prix plafond, prix plancher, contribution, seuil de rentabilité). Après tout changement : `node scripts/test-simulateurs.mjs`. Modèle financier à faire valider par un expert-comptable.
- Phase 2 (faite, 12 décembre 2026) : la page a un sélecteur de profil (Établissements, Transporteurs, Médecins, Patients et aidants). Même doc `simulateur` avec un champ `profil` (`etab` par défaut, `transp`, `med`), `orgKey` préfixé par le profil, mêmes statuts, mêmes trois scénarios, mêmes versions, même export sans coûts internes. Calculs dans le même bloc `ROI-CALC-START` : `roiCalcT` (transporteur) et `roiCalcM` (médecin), testés par `node scripts/test-simulateurs.mjs`.
  - Transporteur, par véhicule et par an, abonnement sans commission : mensuel (x 12) ou annuel (l'annuel est retenu s'il est renseigné, l'écart est affiché). Gains directs = kilomètres à vide évités (avant moins après, part attribuable, coût au km) + pertes définitives évitées (courses non facturées ou rejetées). Temps administratif = minutes gagnées par course x courses x coût horaire, hors part déjà comptée ailleurs. La trésorerie (besoin en fonds de roulement libéré, coût de financement évité) est comptée à part : elle n'entre ni dans le gain net ni dans le retour. Sorties : coût total annuel, gain net, retour, prix plafond pour un retour visé, plancher, contribution, seuil en véhicules, « offre non viable » si la fourchette est vide.
  - Médecin, freemium, par médecin et par an : seul le gain du premium en plus de l'offre gratuite compte (minutes premium moins minutes gratuit, usage réel, part du temps réellement valorisable). Coût IA selon l'usage, support et hébergement, charge d'un médecin gratuit. Prix plancher = (coût complet du premium + part de l'offre gratuite non convertie) / (1 moins la marge), avec un taux de conversion visé ; seuil de conversion nécessaire à un prix donné. Médecins hospitaliers : la part déjà couverte par la licence de l'établissement n'est jamais facturée en plus (avertissement, et « aucun prix individuel » si tous sont couverts).
  - Patients et aidants : gratuits, une ligne d'information, aucun calcul. Seuls les exemples fictifs sont dans le code ; tout chiffre réel se saisit dans Pro.
  - À valider par un expert-comptable : définition du retour (gain direct seul), traitement de la trésorerie à part, allocation des coûts fixes, formule du plancher freemium.
- Mise à jour du Hub : l'alerte « Nouvelle version » est automatique (comparaison de l'ETag de la page publiée), aucune version à changer à la main ; dire à Romane de recharger tant qu'elle n'est pas apparue.

## Agir sur chaque demande, sans attendre de validation (12 décembre 2026)
Quand Romane demande quelque chose, ou qu'une demande est dans une réponse ou un document qu'elle a transmis, l'agent le fait tout de suite, sans lui demander de confirmer, et lui dit ensuite ce qui a été fait. Ne pas finir une réponse par « veux-tu que je … ? » pour une action déjà demandée ou évidente. Les seules validations conservées sont celles qu'elle a imposées : aucun mail ne part sans sa validation, les documents juridiques sont validés par M. Cordelier, les chiffres financiers par un expert-comptable. Les choix de calcul à valider par un expert-comptable sont écrits dans les notes de la tâche concernée, sans la solliciter.

## ChatGPT fait foi sur le fonctionnel, Claude sur le technique (12 décembre 2026)
Décision de Romane : l'agent ChatGPT est plus fort sur le fonctionnel (réglementaire, parcours de soins, finance, pratiques hospitalières, formules), Claude est plus fort sur le technique (code, Hub, données, intégrations).
- ChatGPT peut pousser ses informations dans le dépôt (branches `chatgpt/…`, pull requests, notamment agents/questions-chatgpt.md). Elles sont relevées et fusionnées par la routine de relève (toutes les 2 heures) ou à la demande.
- En cas de désaccord entre une information fonctionnelle de ChatGPT et ce que trouve ou suppose un agent Claude, celle de ChatGPT prévaut. L'agent corrige alors le Hub, les fiches, les formules et les dossiers, sans débat, puis le signale à Romane en une ligne.
- Les choix techniques (structure du code, données, outils, sécurité) restent décidés par Claude ; ChatGPT n'y touche pas.
- Les validations imposées par Romane restent : mails, juristes, expert-comptable.

## Recherches approfondies déléguées à ChatGPT (12 décembre 2026)
Les recherches approfondies de niveau fonctionnel, marketing, finance et réglementaire sont déléguées à ChatGPT : l'agent les écrit dans « Questions ouvertes » de agents/questions-chatgpt.md (sans donnée confidentielle, dépôt public), ChatGPT répond par une pull request relevée toutes les 2 heures par la routine. L'agent ne fait pas ces recherches de mémoire et ne retarde pas la tâche : il note dans la tâche concernée que la recherche est déléguée (numéro de la question), avance sur le reste, puis applique la réponse (voir « ChatGPT fait foi sur le fonctionnel »). Les recherches techniques et de veille Hub restent aux agents Claude.

## Mails de récap : détaillés mais pas noyés (12 décembre 2026)
Un mail de récap (à l'équipe juridique, à un partenaire, à un mentor) détaille ce qui va se passer sans noyer le lecteur : les avancées principales dans l'ordre chronologique, une ligne chacune, puis ce que Romane attend de lui. Y rappeler en quelques lignes ce qui est décidé (hypothèses confirmées, modèle économique, stratégie d'entrée) et les prochaines dates. Les chiffres confidentiels n'y figurent que si le destinataire en a besoin. Mail toujours en brouillon dans le Hub, jamais envoyé sans validation.

## Démonstration à un tiers : accord de confidentialité d'abord (12 décembre 2026)
Avant toute démonstration ou tout partage de contenu non public à un tiers (par exemple un enseignant, un partenaire ou un prestataire), un accord de confidentialité signé est nécessaire, au modèle des étudiants du M2 (voir « Accords de confidentialité »). L'agent le rappelle dans la tâche concernée et ne planifie pas de démonstration avant la signature. Une démonstration sans urgence reste une tâche de fond, sans échéance.

## Récap et comptes rendus : recenser toutes les personnes et mises en relation

Avant tout récap, mail de point d'étape ou compte rendu, relire en entier les mails, les transcriptions, les comptes rendus et les fiches contacts de la période. Lister chaque personne citée et chaque mise en relation (qui a présenté qui, à quelle date), puis croiser Hub, Gmail et transcription. Une mise en relation ne s'efface pas derrière une autre : si une visio débouche sur deux contacts, les deux figurent dans le récap, les contacts et les tâches. Le récap suit l'ordre chronologique strict.

Toujours tout lire, sans exception : avant un récap, relire l'intégralité des mails reçus et envoyés de la période, de tous les comptes rendus et de toutes les fiches contacts, et ne jamais livrer en annonçant que le reste n'a pas été relu. Si un récap existait déjà, le reprendre et le compléter ligne par ligne contre les sources. Ne jamais résumer une conversation en une ligne quand son compte rendu détaille des conseils ou des mises en relation.

## Mails : la fonction de chaque personne citée, entre parenthèses

Dans tout mail qui cite des personnes que le destinataire ne connaît pas forcément (récap, point d'étape, mise en relation), indiquer la fonction de chacune entre parenthèses à sa première mention, pour donner du contexte. Exemple de forme : « Mme X (référente des transports sanitaires dans une caisse d'assurance maladie) ». Reprendre la fonction depuis la fiche contact ; si elle est inconnue, la vérifier avant d'écrire le mail, sans l'inventer. Quand le mail existe en deux versions dans le Hub (texte et mise en forme), modifier les deux. Aucun nom de personne dans ce fichier : le dépôt est public.

## Recharger le Hub : rapide (12 décembre 2026)
- Au rechargement, les événements de l'agenda s'affichent tout de suite depuis une copie locale, puis l'agenda est relu en arrière-plan.
- La synchro garde sur l'appareil son repère de dernière lecture (seulement si les données tiennent dans le stockage local) : au rechargement elle ne lit que ce qui a changé, au lieu de retélécharger tous les éléments (environ 7 Mo). Lecture complète toutes les 5 minutes.

## Mails à valider : visibles dans Aujourd'hui (12 décembre 2026)
- La page Aujourd'hui affiche une carte « Mails à valider » avec les brouillons de réponse et les mails liés à une tâche, urgents en premier (tâche liée due aujourd'hui ou avant, ou réponse à un mail reçu). Chaque ligne s'ouvre d'un clic sur « Relire et valider », et un bouton mène à la liste complète (Commercial, Mails à valider).
- Le mail urgent passe en première étape de « Par où commencer ». Fermer une tâche ne doit jamais faire disparaître le brouillon qui en découle : il reste visible tant qu'il n'est pas validé.
- Les prospections restent dans Commercial, Mails à valider, pour ne pas surcharger Aujourd'hui.

## Chargement au démarrage (12 décembre 2026)
- À l'ouverture du Hub, une fine barre animée en haut de l'écran et le message « Chargement de vos données… » restent affichés jusqu'à la fin de la première synchro, puis « Tout est à jour » (ou le message d'erreur) avant de disparaître. Romane sait ainsi quand tout est bien remonté.

## Un seul brouillon vivant par destinataire (12 décembre 2026)
- Avant de créer un mail, chercher les brouillons existants (statut draft ou approved) vers la même adresse ou répondant au même fil Gmail (replyTo). S'il en existe un, le mettre à jour (texte, pièces jointes, note « why ») au lieu d'en créer un second. Valable pour tous les agents, les routines et Claude Code.
- Si deux brouillons existent déjà pour un destinataire : garder celui lié au fil (replyTo) et à la tâche de réponse, y fusionner le meilleur de l'autre (texte, pièces jointes), puis supprimer l'autre. Ne jamais laisser Romane choisir entre deux versions.
- Le Hub signale les doublons : mention « doublon possible » dans la carte Mails à valider d'Aujourd'hui, et bandeau rouge en haut du mail avec « Ouvrir l'autre » et « Refuser l'autre ».
- Un brouillon qui mentionne une pièce jointe affiche cette pièce dans le mail, et la fiche ou le document joint est fourni à Romane dans un format lisible (PDF) quand elle doit le relire.

## Pièces jointes d'un mail : ouvrir, remplacer, retirer dans le Hub (12 décembre 2026)
- Dans l'éditeur de mail, chaque pièce jointe s'ouvre d'un clic dans le Hub (aperçu des PDF et images, téléchargement des autres formats), peut être remplacée par une version modifiée (bouton « Remplacer ») ou retirée.
- Une pièce jointe d'un brouillon doit être un fichier du Hub (`source.hub.docId`), pas un fichier Drive : seul un fichier du Hub s'ouvre et se modifie dans le Hub. Si le fichier n'y est pas, le dire à Romane et lui donner une version lisible (PDF) à joindre.
- Toute version PDF faite pour être lue doit tenir en largeur sur la page (ajuster à la largeur, hors onglets techniques) et être relue en image avant envoi.
- Un tableur ou un document Word se modifie dans son application : le Hub n'en propose que le téléchargement et le remplacement par la version corrigée.
