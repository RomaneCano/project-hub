# Questions fonctionnelles pour ChatGPT

Les questions hors périmètre technique (réglementaire, dispositif médical, parcours de soins, pratique hospitalière) sont posées à ChatGPT, qui a les connaissances fonctionnelles. Les agents ne répondent pas à ces questions de mémoire : ils les écrivent ici, puis lisent la réponse.

## Fonctionnement
1. Un agent ajoute une question dans « Questions ouvertes », avec le contexte utile (état de la plateforme, document concerné).
2. Romane colle tout le bloc « Questions ouvertes » dans ChatGPT, puis colle la réponse dans le Hub. Un agent la recopie dans « Réponses reçues ».
3. Les agents relisent « Réponses reçues » avant de remplir un document du même sujet, et ne reposent jamais une question déjà répondue.

## Contexte à joindre à chaque lot
CareWay : plateforme web et mobile de coordination du transport sanitaire programmé, de la prescription à la facturation CPAM. Démonstrateur fonctionnel de bout en bout, validé techniquement en environnement de démonstration avec des données fictives, sans donnée de santé réelle. Société SASU en formation. Voir agents/regles-durables.md pour le ton.

## Questions ouvertes
1. La plateforme est-elle un dispositif médical au sens du règlement européen 2017/745 (logiciel de coordination du transport, assistants IA d'aide au secrétariat, sans diagnostic ni décision clinique) ? Sinon, le marquage CE est-il inutile ?
2. Quel stade TRL annoncer pour un démonstrateur fonctionnel de bout en bout validé techniquement, sans donnée réelle, avant un pilote en établissement ?
3. Quelles exigences de la doctrine du numérique en santé s'appliquent avant un pilote dans un CHU (interopérabilité, sécurité, hébergement HDS, Pro Santé Connect, INSi, MSSanté) ?
4. Dans quel service d'un CHU le transport programmé est-il un enjeu récurrent (imagerie médicale, dialyse, radiothérapie) et quel interlocuteur y solliciter ?

## Réponses reçues
(aucune pour l'instant)
