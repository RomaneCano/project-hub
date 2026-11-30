# Inventaire des écrans de l'espace Pro

Tous les écrans sont dans `pro.js` (1 057 lignes, un seul module). Profil unique : la fondatrice.

| Onglet | Écran | Fonction (`pro.js`) | État |
|---|---|---|---|
| Pilotage | Aujourd'hui | `V.today` | existant |
| Pilotage | Planning (mois, agenda) | `V.plan` | existant |
| Pilotage | Échéances | `V.dead` | existant |
| Commercial | Prospection (validation des mails) | `V.pros` | existant |
| Commercial | Interlocuteurs + fiche contact | `V.contacts`, `openFiche` | existant |
| Commercial | Modèles de mails | `V.models` | existant |
| Commercial | Veille concurrentielle | `V.veille` | existant |
| Stratégie | Synthèse, Marché, Prix, Business model, Business plan, Recommandations, Sources, Documents | `V.strat(sub)` | existant (alimenté par l'import des rapports) |
| Supports | Mes supports, Modèles, Charte | `V.sup(sub)` | existant (9 modèles) |
| Finance | Trésorerie | `V.treso` | existant |
| Agent | Conversation | `V.agent` | existant |
| Réglages | Compte, Apparence, Planning, Agent et prospection, Trésorerie, Données | `V.set(sub)` | existant |
Modales : éditeur générique, fiche contact, éditeur de diapositive, mode présentation.

## Mesures de code (script de comptage reproductible, `grep` sur `pro.js`)
| Mesure | Valeur au 30/11/2026 |
|---|---|
| Couleurs hexadécimales codées en dur | 110 (la grande majorité : thèmes des supports, voulu) |
| `select` natifs | 8 |
| Champ date natif | 1 |
| `alert`, `confirm`, `prompt` | 10 occurrences |
| Tailles de texte sous 11 px | 2 (10 px sur les jours du calendrier mobile, 10,5 px sur un badge) |
| Émojis | 0 |
| Tiret cadratin dans l'interface | 5 (valeur vide « — » dans des tuiles) |
| `aria-label` / boutons | 17 / 67 |
| `outline:none` | 1 (liste d'interlocuteurs, avec `:focus-visible` de remplacement) |
| Dégradés | 1 |
| Boutons icône `.ib` | 32 px (cible tactile insuffisante) |
