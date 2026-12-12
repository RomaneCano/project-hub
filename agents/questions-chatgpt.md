# Questions fonctionnelles pour ChatGPT

Les questions hors périmètre technique (réglementaire, dispositif médical, parcours de soins, pratique hospitalière) sont posées à ChatGPT, qui a les connaissances fonctionnelles. Les agents ne répondent pas à ces questions de mémoire : ils les écrivent ici, puis lisent la réponse.

## Dépôt public : aucune donnée confidentielle
Ce dépôt est public. Ce fichier ne contient jamais de chiffre propre à CareWay (budget, salaire, trésorerie, prix testés), ni de nom, d'adresse ou de coordonnée de personne. Les questions financières s'y écrivent sous forme de méthode (formule, structure du prévisionnel, dispositif). Les chiffres de CareWay sont transmis à ChatGPT hors du dépôt.

## Fonctionnement
1. Un agent ajoute une question dans « Questions ouvertes », avec le contexte utile (état de la plateforme, document concerné).
2. ChatGPT consulte les questions et propose les réponses dans une branche dédiée, via une pull request en brouillon. La branche principale reste soumise à validation.
3. Les agents relisent « Réponses reçues » avant de remplir un document du même sujet, et ne reposent jamais une question déjà répondue.

## Contexte à joindre à chaque lot
CareWay : plateforme web et mobile de coordination du transport sanitaire programmé, de la prescription à la facturation CPAM. Démonstrateur fonctionnel de bout en bout, exécuté intégralement en interne avec des données fictives selon confirmation de la fondatrice, sans validation externe ni expérimentation hospitalière. TRL 4 à documenter. Société SASU en formation. Voir agents/regles-durables.md pour le ton.

## Proposition d'évolution du Hub Pro : simulateurs de rentabilité par établissement

**Date :** 12/12/2026. **Statut :** demande de la fondatrice, transmise à l'équipe Hub pour implémentation ; tarifs et hypothèses non validés.

Créer dans Pro, rubrique Stratégie / Tarification, un simulateur interactif rattaché à chaque établissement rencontré, accessible également depuis sa fiche et ses comptes rendus. Préremplir à partir des données privées autorisées du Hub et des entretiens ; commencer par le CHU de Toulouse. Ne jamais mettre ces données dans le code public, les commits ou les PR. Conserver source, date, unité, périmètre, payeur et statut (mesuré, déclaré, hypothèse, inconnu) pour chaque valeur. Une donnée inconnue reste vide, jamais assimilée à zéro.

- Entrées : transports par mois et par mode, périmètre article 80 et autres payeurs, coût contractuel par mode, part médicalement réorientable validée par prescripteur, annulations/déplacements inutiles et fraction réellement indemnisée, coût évitable, temps administratif avant/après, coût horaire chargé, adoption effective, coût logiciel existant et part réellement supprimable, intégration, formation, maintenance, TVA non récupérable et autres coûts de déploiement.
- Calculs annuels : économie de mode = volume éligible × part réorientable × adoption × différentiel de coût ; économie d'incidents = incidents × réduction attribuable × fraction indemnisée × coût évitable ; valeur du temps = dossiers couverts × minutes nettes gagnées / 60 × coût horaire. Distinguer économies budgétaires directes, capacité récupérée et économies Assurance Maladie ; éviter doubles comptages et ne jamais recommander une substitution de transport pour seul motif financier.
- Prix client : coût total annuel = licence + coûts supplémentaires annualisés pertinents + TVA non récupérable ; gain net direct = économies directes - coût total ; gain économique net = économies directes + valeur du temps non comptée ailleurs - coût total ; ROI = gain net / coût total ; afficher retour sur investissement première année et années suivantes séparément. Prix plafond pour un ROI direct cible r = économies directes / (1+r) - autres coûts client, en ajustant la TVA. Afficher aussi une approche économique distincte et avertir si aucune donnée fiable ne permet un prix.
- Rentabilité CareWay : séparer prestation initiale et licence récurrente ; coût complet annuel par client = coûts directs + allocation documentée des coûts fixes ; prix plancher HT = coût complet / (1 - taux de marge sur vente cible). Montrer contribution marginale, marge complète, seuil de rentabilité global et intervalle entre plancher et plafond. Si intervalle vide, signaler offre non viable à ces hypothèses ; ne pas proposer un prix arbitraire.
- UX : trois scénarios modifiables prudent/central/ambitieux, comparaison avant/après, ventilation par payeur, curseurs et saisies numériques, sauvegarde privée versionnée par établissement, export d'une fiche de négociation sans coûts internes par défaut, avertissements sur les données manquantes et l'incertitude. Recalcul immédiat, tests des formules, des unités, des valeurs nulles et des cas de marge impossible.
- Décliner ensuite les simulateurs pour transporteurs (abonnement mensuel ou annuel par véhicule, sans commission, temps administratif, kilomètres à vide, pertes définitives évitées, trésorerie distincte) et médecins (freemium, gain incrémental du premium IA par rapport au gratuit, coût IA/support et usage réel). Patients et aidants gratuits. Pour les médecins hospitaliers, éviter une double facturation avec la licence établissement.

Critères d'acceptation : aucun montant client confidentiel dans GitHub ; les données du CHU sont renseignées uniquement dans Pro et clairement qualifiées de déclaratives tant que non confirmées ; la licence proposée reste une fourchette conditionnelle et non un prix validé ; aucune économie non démontrée présentée comme acquise. Les agents finance/stratégie maintiennent les hypothèses, l'agent technique réalise l'interface et les tests. À faire valider par un expert-comptable pour le modèle financier.

## Audit financier contradictoire du 12/12/2026

Corrections prioritaires à reporter dans les fiches privées de financement, prévisionnel et tarification. Les décisions validées de la fondatrice restent inchangées. Les calculs corrigés priment sur les anciens calculs, sous réserve de leurs hypothèses ; aucun montant privé ne figure ici.

- JEI : seuil ordinaire de R&D de 20 % des charges admissibles, et non 15 % pour une nouvelle SASU à l'IS en 2027 selon les règles actuellement publiées. Pas d'exonération d'impôt sur les bénéfices au titre de la JEI pour les créations depuis 2024. Les exonérations sociales et locales sont conditionnelles ; distinguer la JEC et la JEU. Recontrôler la législation 2027. Source officielle ouverte : https://entreprendre.service-public.gouv.fr/vosdroits/F31188?lang=fr (rubrique JEI, vérification affichée 21/02/2026, consultée le 12/12/2026).
- Prêt d'honneur : la conclusion d'insuffisance fondée sur le multiplicateur moyen annoncé est arithmétiquement erronée. Recalculer montant du prêt personnel × multiplicateur, mais ne jamais assimiler cette moyenne à une offre bancaire. Le site officiel Initiative Tarn publie un montant moyen de prêt à taux zéro, pas une garantie individuelle : https://www.initiative-tarn.fr/ (consulté le 12/12/2026). Engager l'instruction des aides et prêts en parallèle de la constitution, selon critères propres à chaque dispositif. Pas de levée de fonds avant preuve en conditions de test.
- Trésorerie : supprimer les affirmations de couverture des dépenses par les dotations et de trésorerie positive après un jalon de facturation tant que dates d'encaissement, bénéficiaires, dépenses, TVA, remboursements et solde bancaire ne sont pas rapprochés. Construire 12 mois avec solde initial + encaissements - décaissements ; besoin maximal = valeur absolue du plus bas solde négatif, augmenté d'une réserve. Ne pas compter deux fois une dotation ni traiter un prêt personnel comme un produit d'exploitation.
- Pilote : convertir les jours en heures sur une base cohérente et explicite ; l'équivalence horaire annoncée dans la fiche n'est pas compatible avec le taux horaire affiché. Comparer les volumes de travail et les taux séparément. Coût employeur / heures productives imputables, et non automatiquement heures légales annuelles ; intégrer audit, formation, interfaces, support, déplacements et provision d'aléas. Prix HT = coût complet / (1 - marge cible sur vente). Distinguer valorisation du travail non rémunéré, décaissements réels et prix commercial. Le travail des agents IA n'est pas automatiquement gratuit.
- Seuil de rentabilité : les seuils en nombre de véhicules actuellement affichés ne valent que pour un coût marginal nul et les seules charges listées. Formule corrigée : arrondi supérieur de (charges fixes - contributions des autres offres) / (prix unitaire - coût variable unitaire), si contribution unitaire positive ; plancher à zéro. Inclure rémunération, support, IA y compris usages gratuits, maintenance et coûts d'acquisition. Distinguer ARR à date et CA reconnu au prorata sur l'exercice.
- Simulateurs : la part d'ambulances médicalement réorientables, le différentiel des prix contractuels, la fraction d'incidents indemnisés et le temps net gagné restent des hypothèses tant que non mesurés. Ne pas présenter le ROI comme acquis. Intégrer TVA non récupérable et coûts initiaux ; prix plafond HT = (économie directe / (1 + ROI cible) - autres coûts client TTC nets de TVA récupérable) / (1 + taux TVA × fraction non récupérable). Si les données sont absentes, afficher non calculable, et si le prix plancher dépasse le plafond, signaler une offre non viable. Ne pas compter les économies CPAM dans le ROI CHU.
- Modèle économique retenu : licence annuelle établissements, abonnement mensuel/annuel par véhicule sans commission, freemium médecins avec premium IA facultatif, gratuit patients et aidants. Séparer pilote et récurrence ; ne pas facturer deux fois les médecins hospitaliers inclus dans la licence.
- Méthode de vérification : croiser les documents et décisions privés CareWay, les mails professionnels pertinents, les dépôts techniques, les documents de référence et les sources officielles. Indiquer source, date, unité, périmètre, payeur, statut et justification par paramètre. Vérifier les calculs indépendamment ; signaler les sources non accessibles. Les agents finance/stratégie doivent mettre à jour les fiches privées en conservant l'historique.

À faire valider par un avocat ou par le responsable des étudiants du M2 Droit avant usage.
À faire valider par un expert-comptable.

## Questions ouvertes
(aucune pour l'instant)

## Données demandées
- Grille salariale de référence ingénieur post-master.
- Capital envisagé, apport, trésorerie disponible et échéancier des dotations.
- Charges fixes et variables, coûts d'interopérabilité, audit, maintenance et rémunération.
- Hypothèses commerciales et délais de paiement.
- Cartographie des flux, responsabilités d'hébergement et destination des assistants IA.
- Rapports des tests internes et documentation des verrous de R&D.

## Questions financières
(aucune pour l'instant)

## Réponses reçues

### Question 1

**Question :** La plateforme est-elle un dispositif médical au sens du règlement européen 2017/745 (logiciel de coordination du transport, assistants IA d'aide au secrétariat, sans diagnostic ni décision clinique) ? Sinon, le marquage CE est-il inutile ?

**Date de la réponse :** 12/12/2026

**Réponse courte :** Non, a priori, si la destination reste exclusivement administrative et logistique.

**Explication :** Le règlement (UE) 2017/745, article 2, points 1 et 12, considérant 19 et article 20, distingue les logiciels à finalité médicale des logiciels administratifs. Une recommandation clinique individualisée pourrait changer la qualification ; la validation humaine ne suffit pas à l'exclure. Le marquage CE au titre de ce règlement n'est pas requis hors dispositif médical. [Texte](https://eur-lex.europa.eu/eli/reg/2017/745/oj?locale=fr).

**Niveau de certitude :** Moyen : destination et code effectif à vérifier.

**À confirmer :** Examiner les assistants IA et formaliser la destination avec un juriste ; solliciter l'ANSM si nécessaire.
À faire valider par un avocat ou par le responsable des étudiants du M2 Droit avant usage.

### Question 2

**Question :** Quel stade TRL annoncer pour un démonstrateur fonctionnel de bout en bout validé techniquement, sans donnée réelle, avant un pilote en établissement ?

**Date de la réponse :** 12/12/2026

**Réponse courte :** Cela dépend des preuves de validation ; le TRL 4 est défendable, sous réserve de documenter les tests internes.

**Explication :** Les parcours de bout en bout ont été exécutés en interne avec des données fictives, selon confirmation de la fondatrice. Aucun test par des utilisateurs externes ni pilote hospitalier n'a eu lieu. TRL 4 : validation en environnement contrôlé ; TRL 5 : validation en environnement représentatif. La visite hospitalière prépare cette étape sans la valider à elle seule. [Commission européenne](https://ec.europa.eu/regional_policy/policy/evaluations/experimentation/how-to-design/survey-question-repository/technology-readiness-level_en).

**Niveau de certitude :** Moyen : exécution confirmée, rapports de tests non examinés.

**À confirmer :** Documenter scénarios, résultats et représentativité avec l'équipe technique et le CHU.

### Question 3

**Question :** Quelles exigences de la doctrine du numérique en santé s'appliquent avant un pilote dans un CHU (interopérabilité, sécurité, hébergement HDS, Pro Santé Connect, INSi, MSSanté) ?

**Date de la réponse :** 12/12/2026

**Réponse courte :** Cela dépend des données, utilisateurs et flux du pilote ; les obligations applicables doivent être satisfaites avant le traitement réel.

**Explication :** RGPD articles 5, 6, 9, 28, 32, 35 : bases légales, responsabilités, sécurité et analyse d'impact si nécessaire. HDS : CSP L.1111-8, vérifier toutes les activités d'hébergement, y compris administration. INS : CSP R.1111-8-1 et suivants ; Pro Santé Connect selon le référentiel d'identification électronique et le périmètre sensible. MSSanté et CI-SIS selon les flux et référentiels applicables ; pas d'obligation générale de référencement Ségur pour tout pilote. [Doctrine ANS](https://esante.gouv.fr/doctrine).

**Niveau de certitude :** Moyen : périmètre technique et contractuel à préciser.

**À confirmer :** DSI, RSSI, DPO et ANS : cartographie des flux, habilitations, identité et convention de pilote.
À faire valider par un avocat ou par le responsable des étudiants du M2 Droit avant usage.

### Question 4

**Question :** Dans quel service d'un CHU le transport programmé est-il un enjeu récurrent (imagerie médicale, dialyse, radiothérapie) et quel interlocuteur y solliciter ?

**Date de la réponse :** 12/12/2026

**Réponse courte :** Cela dépend de l'objectif : dialyse pour la récurrence, imagerie pour les rendez-vous programmés, radiothérapie pour les séances répétées.

**Explication :** Commencer par le cadre de santé, le secrétariat et le chef de service ; associer coordination des transports, innovation, DSI et achats. Distinguer transport externe et brancardage. La visite en imagerie vise une première validation métier, non un déploiement. [CHU de Toulouse](https://www.chu-toulouse.fr/).

**Niveau de certitude :** Moyen : volumes et pratiques locales non mesurés.

**À confirmer :** Confirmer avec le CHU les volumes, retards, annulations, temps administratif et circuits de prescription.

### Question 5

**Question :** Quelle structure de prévisionnel sur 3 ans (compte de résultat, plan de financement, plan de trésorerie, seuil de rentabilité) pour une SASU de logiciel de santé sans chiffre d'affaires, présentée à une banque et à Bpifrance ?

**Date de la réponse :** 12/12/2026

**Réponse courte :** Cela dépend du rythme commercial ; construire trois exercices et une trésorerie mensuelle avec trois scénarios.

**Explication :** CA HT = somme des abonnements par véhicule actif et des licences et prestations acquises sur la période. Résultat = produits - charges - impôt. BFR = stocks + créances d'exploitation - dettes d'exploitation. Financement initial = investissements + BFR + réserve de trésorerie. Trésorerie finale = initiale + encaissements - décaissements. Marge sur coûts variables = CA - coûts variables ; seuil CA = charges fixes / taux de marge sur coûts variables positif. Le capital remboursé d'un emprunt n'est pas une charge. [Bpifrance](https://bpifrance-creation.fr/).

**Niveau de certitude :** Élevé sur la méthode, faible sur les projections.

**À confirmer :** Hypothèses : abonnement fixe sans commission ; prudent : retards commerciaux ; central : conversion progressive ; ambitieux : adoption accélérée et moyens associés. Confirmer charges, rémunérations, TVA, délais et volumes.
À faire valider par un expert-comptable.

### Question 6

**Question :** Dans quel ordre mobiliser prêt d'honneur, prêt bancaire, Bpifrance et Business Angels, et à quel moment faire le dépôt du capital ?

**Date de la réponse :** 12/12/2026

**Réponse courte :** Cela dépend des conditions d'éligibilité ; déposer le capital avant l'immatriculation, sans attendre tous les financements.

**Explication :** Préparer le prévisionnel puis engager en parallèle banque, prêt d'honneur et Bpifrance avant dépenses susceptibles de compromettre les aides. Déposer le capital auprès d'une banque ou d'un notaire ; au moins la moitié des apports numéraires à la constitution, solde sous cinq ans (Code de commerce L.225-3 et L.227-1). Prêt d'honneur généralement personnel, sans intérêt ni garantie. Investisseurs ensuite selon besoin et intérêt stratégique. Besoin résiduel = besoins - ressources acquises ; échéance constante = capital × taux périodique / (1 - (1 + taux périodique)^(-nombre d'échéances)), hors frais et assurance. [Service Public](https://entreprendre.service-public.gouv.fr/vosdroits/F32333).

**Niveau de certitude :** Moyen : ordre dépendant des dispositifs et capacité de remboursement.

**À confirmer :** Confirmer calendrier, garanties et apport avec banque et expert-comptable.
À faire valider par un avocat ou par le responsable des étudiants du M2 Droit avant usage.
À faire valider par un expert-comptable.

### Question 7

**Question :** Le statut de jeune entreprise innovante et le crédit d'impôt recherche s'appliquent-ils à une société créée début 2027, et sous quelles conditions ?

**Date de la réponse :** 12/12/2026

**Réponse courte :** Oui, potentiellement, sous réserve des règles applicables en 2027 et de dépenses de recherche admissibles.

**Explication :** JEI : CGI article 44 sexies-0 A, conditions de taille, âge, indépendance, activité nouvelle et ratio de recherche. CIR : CGI article 244 quater B, documenter état de l'art, incertitude technique, expérimentations et dépenses. Le développement courant ne suffit pas. Ratio JEI = dépenses admissibles / charges retenues ; CIR = assiette nette admissible × taux applicable par tranche. Ne pas anticiper d'exonération ou de crédit non confirmé. [JEI](https://entreprendre.service-public.gouv.fr/vosdroits/F31188) ; [CIR](https://entreprendre.service-public.gouv.fr/vosdroits/F23533).

**Niveau de certitude :** Faible sur l'éligibilité et les paramètres 2027, non revérifiés lors de cette mise à jour.

**À confirmer :** Vérifier seuils, taux et exonérations en vigueur avec le SIE et l'expert-comptable ; envisager un rescrit et documenter les travaux de R&D.
À faire valider par un avocat ou par le responsable des étudiants du M2 Droit avant usage.
À faire valider par un expert-comptable.

