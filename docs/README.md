# Documentation — ResumeBuilder

Ce dossier regroupe l'ensemble de la documentation vivante du projet **ResumeBuilder**. Chaque document a une **responsabilité unique** afin d'éviter la redondance et de guider efficacement les développeurs et les agents IA.

---

## Cartographie & Liens entre Documentations

```text
[README.md]  (Entrée rapide, stack & commandes)
     │
     ├──► [AGENTS.md]                (Règles IA, principes SOLID/DRY/KISS, tests & workflow)
     ├──► [GEMINI.md]                (Standards historiques ATS, PDF & Dark Mode)
     │
     └──► [docs/README.md]           (Ce hub)
               │
               ├──► [ARCHITECTURE.md]   (1. ADRs, architecture système/déploiement, sécurité & compromis)
               ├──► [FEATURES.md]       (2. Catalogue fonctionnel exhaustif & composants associés)
               ├──► [USER_STORIES.md]   (3. Backlog EPICs Fonctionnels → US → EPICs Techniques)
               ├──► [BUGFIXES.md]       (4. Registre des bugs résolus, causes racines & non-régression)
               ├──► [COMMIT_LOG.md]     (5. Journal chronologique des commits reliés aux EPICs / US)
               │
               └──► Archives historiques (planifications initiales : docs/impl/, docs/planning/)
```

---

## Index des Fichiers

| Fichier / Dossier | Contenu | Quand le mettre à jour |
| :--- | :--- | :--- |
| **[ARCHITECTURE.md](ARCHITECTURE.md)** | Décisions d'architecture (**ADR**), diagrammes Mermaid, sécurité, réseau Docker/reverse-proxy et compromis | À chaque décision structurante ou changement de stack/infra |
| **[FEATURES.md](FEATURES.md)** | Inventaire détaillé des fonctionnalités livrées, modes de travail, modèles IA et fichiers sources associés | À chaque ajout ou refonte fonctionnelle |
| **[USER_STORIES.md](USER_STORIES.md)** | EPICs fonctionnels et techniques, User Stories, priorités (`P0`–`P2`), charges (`S`/`M`/`L`) et statuts | À chaque création, avancement ou clôture d'une US |
| **[BUGFIXES.md](BUGFIXES.md)** | Post-mortems des bugs corrigés (symptôme, cause racine, correctif, règle de non-régression) | À chaque correction de bug non triviale |
| **[COMMIT_LOG.md](COMMIT_LOG.md)** | Journal chronologique des commits reliés aux EPICs / US / Fixes | **À chaque commit** |
| `impl/` & `planning/` | Plans d'implémentation initiaux conservés à titre d'archive historique | Lecture seule (ne plus alimenter) |

> **Note :** le dossier local `docs/business/` est volontairement ignoré par Git (`.gitignore`) et ne doit jamais être commité.
