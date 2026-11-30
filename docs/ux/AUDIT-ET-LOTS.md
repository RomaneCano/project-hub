# Audit UX et lots de correction

Méthode : 18 pages capturées à 1 440 px avec des données fictives de test, 8 pages à 390 px, mesures de code. Limites : le mode sombre, la largeur 1 024 px, la navigation au clavier et un lecteur d'écran n'ont pas été testés. Les captures de téléphone des pages Interlocuteurs et Réglages n'ont pas pu être produites par le test.

## Défauts corrigés pendant la revue
| Défaut | Cause racine | Correction |
|---|---|---|
| Page Aujourd'hui : cartes superposées et débordement de 30 px sur téléphone | style en ligne plus fort que la règle responsive | classe `twocol` (PR 6) |
| Barre de stats du village écrasée sur téléphone (5 px de haut, police 0) | ma classe `.chip` du calendrier était globale et écrasait celle du Hub | renommée `.cch` (mesure après : 46 px) |
| Diapositives : cartes de chiffres sans style, fiche une page qui se chevauche | classe `.st` en collision avec le Hub | renommée `.sx`, mise en page recentrée |

## Constats par catégorie (preuve entre parenthèses)
1. Hiérarchie : bonne, chiffres clés en tête de chaque page (captures Aujourd'hui, Échéances, Synthèse).
2. Guidage : bon, sous-onglets et compteurs ; manque d'indice quand les onglets sont coupés sur téléphone (capture 390 px).
3. Cohérence : bonne dans Pro ; deux familles de statuts (tags et pastilles) à unifier.
4. Lisibilité : 2 textes sous 11 px (mesure).
5. Mise en page : défauts ci-dessus corrigés.
6. États : états vides présents (Trésorerie, Supports, Agent) ; état d'erreur de synchronisation à vérifier.
7. Contenu : 5 valeurs vides en « — » ; heures au format « 13:30 » au lieu de « 13h30 ».
8. Accessibilité : boutons icône de 32 px, 10 occurrences de boîtes natives `confirm`, 1 `outline:none` compensé.
9. Responsive : onglets du haut coupés à 390 px.
10. Confiance : chiffres sourcés par pastilles dans les rapports ; supports : mention « estimation à vérifier » quand il n'y a pas de source.

## Lots
**Lot 1, socle (risque faible)**
- Fichiers : `pro.js` (CSS `.ib`, `.cal .dh`, badge 10,5 px).
- Après : `.ib` à 44 px de zone tactile (icône 18 px), textes à 11 px minimum.
- Critères : zéro texte sous 11 px, zone `.ib` mesurée à 44 px.
**Lot 2, contenus et formats (risque faible)**
- Remplacer « — » par « Non renseigné » ou « Aucun » dans 5 tuiles (lignes 632, 633, 753, 769 et le graphique).
- Heures au format « 13h30 », dates courtes « jeu. 3 déc. ».
- Critères : zéro « — » affiché, zéro « hh:mm » affiché.
**Lot 3, boîtes de dialogue (risque moyen)**
- Remplacer `confirm()` par une modale du même style que `.pmodal` (suppression d'élément, de diapositive, effacement des données, mails avec champs à compléter).
- Critères : zéro `confirm`, focus piégé dans la modale, touche Échap qui annule.
**Lot 4, mobile (risque faible)**
- Indiquer le défilement des onglets du haut (dégradé de bord ou flèche).
- Critères : captures à 390 px de toutes les pages, aucun débordement horizontal.
**Lot 5, preuves (aucun risque)**
- Campagne de captures automatisées : 1 920, 1 440, 1 024, 390 px, clair et sombre, avec les données fictives du dépôt.

## Décisions ouvertes
1. Police : garder la pile système. Recommandation : oui.
2. Palette : garder l'identité du Hub. Recommandation : oui.
3. Remplacer les `select` natifs par un composant maison : recommandation non, le natif est plus accessible sur téléphone.
