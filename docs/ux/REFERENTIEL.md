# Référentiel visuel de l'espace Pro

Source de vérité pour l'espace Pro du Hub (fichier `pro.js`). Valeurs relevées dans le code au 30/11/2026.

## Identité et périmètre
- L'espace Pro est un outil interne : il garde l'identité du Hub (violet, fond sombre ou clair selon le système). Il n'adopte pas la palette bleue des applications CareWay.
- Les supports de présentation (onglet Supports) suivent la charte CareWay, par thèmes : vert, bleu, clair, marine.
- Du guide de style CareWay, l'espace Pro reprend : formats (date courte « Jeu. 19 nov. », heure « 09h30 », distance « 12,4 km »), rédaction (pas de tiret cadratin, pas d'émoji, vouvoiement), textes jamais sous 11 px, zones tactiles de 44 px.

## 1. Jetons (hérités du Hub, `template.html`)
| Jeton | Sombre | Clair | Usage |
|---|---|---|---|
| `--bg` / `--bg2` | #0f0d24 / #171436 | #f6f2ff / #ece6ff | fond, zones secondaires |
| `--solid` | #1b1740 | #ffffff | cartes |
| `--line` | #3d3490 | #cfc3f5 | bordures |
| `--fg` / `--muted` | #f4f1ff / #aaa4d8 | #241b52 / #6a6196 | texte, texte secondaire |
| `--violet` | #8b6bff | #6a45f0 | action principale |
| `--mint` | #46e6a8 | #0f9f72 | succès |
| `--warn` | #ffb454 | #b86a00 | attente, vigilance |
| `--bad` | #ff6b81 | #d4324e | retard, danger |
| `--blue` | #5ab0ff | #1f78d1 | information |
- Typographie : pile système (`ui-sans-serif, system-ui, Segoe UI, Roboto`). Corps 14 px (réglable par la préférence de taille), étiquettes 11 px en gras, titres de page 20 à 22 px.
- Rayons : carte 12 px, boutons 9 à 12 px, pastilles 99 px.
- Cibles : à porter à 44 px (aujourd'hui 32 px pour les boutons icône `.ib`).

## 2. Statuts (tableau unifié)
| Statut | Ton | Libellé |
|---|---|---|
| Fait, validé | `--mint` | Fait, Validé |
| À faire, à valider | `--warn` | À faire, À valider |
| En retard | `--bad` | En retard |
| Information, planifié | `--blue` | Planifié |
| Neutre, terminé | `--muted` | Terminé |
Règle : un statut porte toujours un libellé en plus de la couleur.

## 3. Composants existants (à réutiliser)
Carte `.pc`, tuile de chiffre clé `.tile`, pastille `.tg`, bouton `.pb` (variantes `.pri`, `.ok`, `.no`, `.sm`), bouton icône `.ib`, onglets `.ptabs` et sous-onglets, ligne `.row`, tableau, modale `.pmodal`, notification `.toast`, bouton flottant `.fab`, diapositive `.sl`.

## 4. Structure
Coque : en-tête du Hub, sélecteur de projet, onglets (Pilotage, Commercial, Stratégie, Supports, Finance, Agent, Réglages), sous-onglets, titre de page avec bouton Imprimer, contenu `#pmain` (marge basse 96 px pour le bouton flottant). Points de rupture : 900 px (calendrier, réglages, supports) et 760 px (navigation, listes).

## 5. Formats et rédaction
Dates : « jeu. 3 déc. », heure « 13h30 » (aujourd'hui le code affiche « 13:30 »). Nombres : `toLocaleString("fr-FR")`, euros via `eur()`. Valeur vide : « Non renseigné » (aujourd'hui « — » sur 5 tuiles). Pas d'émoji (mesuré : 0), pas de tiret cadratin dans le texte affiché.

## 6. Questions ouvertes
1. Adopter la police Plus Jakarta Sans dans Pro ? Recommandation : non, garder la pile système (outil interne, chargement plus rapide).
2. Unifier la palette Pro avec la palette bleue CareWay ? Recommandation : non, garder l'identité du Hub.
