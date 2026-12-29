# ResumeBuilder — ATS CV Builder, AI Optimizer & Job Tracker

**ResumeBuilder** est une application web full-stack (mode hybride **Local / Cloud**) permettant de concevoir des CV 100 % compatibles ATS, d'optimiser son profil face à une offre d'emploi via IA multi-fournisseurs (Google Gemini, OpenAI-compatible, Groq, Anthropic), de générer des lettres de motivation ciblées, d'estimer sa rémunération (CDI / Freelance TJM) et de piloter ses candidatures.

Ce README sert de **point d'entrée rapide** pour les développeurs et les agents IA. Toute la documentation vivante (architecture, features, user stories, bugfixes, journal des commits) est structurée dans [`docs/`](docs/README.md).

---

## Navigation de la Documentation (Sources de Vérité)

| Document | Rôle unique |
| :--- | :--- |
| **[AGENTS.md](AGENTS.md)** | Règles d'ingénierie (SOLID/DRY/KISS), conventions IA, stratégie de tests, traçabilité et workflow Git |
| **[GEMINI.md](GEMINI.md)** | Standards historiques du projet (conformité ATS, Dark Mode, `@react-pdf/renderer`, règles de préservation) |
| **[docs/README.md](docs/README.md)** | Hub central et cartographie de toute la documentation du projet |
| **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** | Décisions d'architecture (**ADR**), diagrammes système/déploiement, sécurité et compromis |
| **[docs/FEATURES.md](docs/FEATURES.md)** | Catalogue détaillé des fonctionnalités livrées (Éditeur, ATS, PDF, Versions, Tracker, Chat IA) |
| **[docs/USER_STORIES.md](docs/USER_STORIES.md)** | Backlog produit et technique (**EPICs Fonctionnels → User Stories → EPICs Techniques**) |
| **[docs/BUGFIXES.md](docs/BUGFIXES.md)** | Registre des correctifs majeurs (cause racine, solution et règles de non-régression) |
| **[docs/COMMIT_LOG.md](docs/COMMIT_LOG.md)** | Journal chronologique des commits reliés aux EPICs / User Stories / Fixes |

---

## Stack Technique

* **Front-end (`frontend/`) :** React 19, TypeScript 5.9, Vite 8, Tailwind CSS v4, `@react-pdf/renderer` (PDF texte sélectionnable, chargé via `React.lazy`), `lucide-react`, Vitest 4 + Testing Library / jsdom + `@vitest/coverage-v8`, Playwright (smoke E2E).
* **Back-end (`backend/`) :** Java 25 (LTS, Virtual Threads), Spring Boot 4.1.2, Spring Security (JWT stateless), Spring Data JPA / Hibernate ORM 7, Flyway (`ddl-auto: validate`), PostgreSQL 17, JaCoCo `0.8.14`.
* **IA multi-fournisseurs :** Google Gemini (`gemini-4-hydrogen` par défaut, `gemini-3.5-flash-lite` forcé pour les comptes Free sur clé serveur, `gemini-4-argon`), OpenAI-compatible (URL configurable), Groq et Anthropic Claude, avec **découverte dynamique des modèles** (`GET /api/llm/models`, cache `localStorage` 24h) en appel direct BYOK ou via proxy serveur sécurisé.
* **Déploiement :** Docker Compose (`ats_postgres`, `ats_backend`, `ats_frontend`) derrière un reverse proxy Nginx indépendant sur le port 80 (`/resume-builder/`).

---

## Démarrage Rapide

### Prérequis
* **Node.js 22+** & **npm**
* **Docker** & **Docker Compose** *(pour lancer le back-end Java 25 + PostgreSQL 17 sans installer le JDK localement)*

### 1. Front-end seul (mode local `localStorage`)
```bash
cd frontend
npm ci
npm run dev
# Accessible sur http://localhost:5173
```

### 2. Stack complète (Front-end + Back-end Spring Boot 4 + PostgreSQL 17)
```bash
# Copier le modèle de variables d'environnement (ne jamais commiter .env)
cp .env.example .env

# Construire et démarrer les 3 conteneurs
docker compose up -d --build

# Vérifications
curl http://localhost:8080/api/health
# Front-end : http://localhost:3081/resume-builder/
```

### 3. Commandes de validation (CI locale)
```bash
# Front-end (ESLint + Vitest + TypeScript + Vite Build)
cd frontend && npm run lint && npm test -- --run && npm run build

# Front-end — tests de composants (Testing Library + jsdom, inclus dans npm test)
cd frontend && npm test -- --run src/components/__tests__

# Front-end — smoke E2E Playwright (nécessite le build et Chromium : npx playwright install chromium)
cd frontend && npm run build && npm run test:e2e

# Back-end (Java 25 + JUnit 5 + WebMvcTest + Flyway)
cd backend && mvn test

# Docker Compose
docker compose --env-file .env.example config --quiet
```

---

## Structure du Dépôt

```text
ResumeBuilder/
├── .github/workflows/ci.yml  # Pipeline CI GitHub Actions (frontend, e2e, backend, docker)
├── .github/workflows/sonarcloud.yml # Analyse SonarQube Cloud non bloquante (couverture LCOV + JaCoCo)
├── sonar-project.properties  # Configuration SonarQube Cloud mono-repo (front + back)
├── AGENTS.md                 # Règles IA, conventions & workflow
├── GEMINI.md                 # Standards ATS, PDF & Dark Mode
├── README.md                 # Ce point d'entrée rapide
├── .env.example              # Modèle de variables d'environnement (sans secrets)
├── docker-compose.yml        # Stack Docker (ats_postgres, ats_backend, ats_frontend)
├── docs/                     # Documentation vivante (voir docs/README.md)
├── frontend/                 # Application React 19 + TypeScript + Vite 8
│   ├── Dockerfile            # Build multi-stage Front-end (Node 22 → Nginx Alpine)
│   ├── nginx.conf            # Configuration Nginx de ats_frontend (/resume-builder/ & /api/)
│   ├── package.json          # Dépendances & scripts npm (dev, test, test:coverage, test:e2e, build, lint)
│   ├── playwright.config.ts  # Configuration smoke E2E (vite preview sur port 4173)
│   ├── e2e/                  # Specs Playwright (smoke.spec.ts, mode hors-ligne forcé)
│   └── src/                  # components/ (+ __tests__ composants), hooks/, i18n/, types/, utils/, test/
└── backend/                  # API Spring Boot 4 / Java 25
    ├── Dockerfile            # Build multi-stage (eclipse-temurin:25-jdk → jre-alpine)
    ├── pom.xml               # Dépendances Maven (Spring Boot 4.1.2, Java 25, Flyway, JJWT, JaCoCo)
    └── src/
        ├── main/             # config, controller, dto, entity, repository, service, db/migration
        └── test/             # Tests unitaires, @WebMvcTest & validation Flyway/H2
```
