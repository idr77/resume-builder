# AGENTS.md — Règles & Conventions du projet ResumeBuilder

Ce fichier est la **source de vérité opérationnelle** pour tout développeur ou agent IA intervenant sur le dépôt **ResumeBuilder**. Il unifie et complète les règles de [GEMINI.md](GEMINI.md) avec la gouvernance documentaire et le workflow de traçabilité.

---

## 1. Principes d'Ingénierie & Qualité du Code (Priorité absolue)

### Principes fondamentaux
* **KISS & YAGNI :** privilégier la lisibilité et la maintenabilité sur la sur-ingénierie.
* **DRY :** centraliser constantes, dictionnaires de compétences (`frontend/src/utils/itSkillsDictionary.ts`), traductions (`frontend/src/i18n/translations.ts`), schémas de données (`frontend/src/types/`) et configurations de modèles IA (`frontend/src/utils/llmApiService.ts`).
* **SOLID :**
  * **S (Single Responsibility) :** isoler le parsing, le calcul de score ATS, les appels IA, la génération PDF et la gestion de formulaires. Côté back-end : `controller` (HTTP), `service` (métier/passerelle IA), `service/llm` (clients LLM), `repository` (BDD), `entity` (JPA), `config` (sécurité/JWT).
  * **O (Open/Closed) :** le système de templates PDF et le registre des modèles/fournisseurs LLM (`LlmClient`) doivent permettre d'ajouter un design ou un modèle sans modifier le moteur central.
  * **D (Dependency Inversion) :** s'appuyer sur des abstractions (`LlmClient`) et injecter les dépendances par constructeur côté back-end.

### Règles impératives héritées de `GEMINI.md`
* **PDF & Conformité ATS :**
  * `@react-pdf/renderer` est la **seule bibliothèque autorisée** pour l'export PDF (captures d'écran, canvas ou images strictement interdits).
  * Structure hiérarchique simple et **couche texte sélectionnable obligatoire**.
  * Zéro texte caché, police 0px, texte blanc ou hack ATS.
  * **Anti-Hack Policy :** ne jamais injecter de statuts artificiels (*"Approved"*, *"Moved to the next stage"*, etc.) ni de placeholders entre crochets (`[Nom]`, `[Date]`) dans les documents générés.
* **Dark Mode & Accessibilité :**
  * Tout champ, bouton, carte, sélecteur et bulle de chat doit explicitement appairer ses classes clair/sombre (`bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100`).
  * Utiliser exclusivement **Tailwind CSS v4** et des tokens couleur réellement définis (les variantes `gray-750`, `gray-850`, `gray-950` sont déclarées dans `frontend/src/index.css` via `@theme`).
* **Préservation & Rétrocompatibilité :**
  * Ne jamais supprimer ou altérer une fonctionnalité existante sans demande explicite.
  * Toute évolution du schéma JSON `ResumeData` ou `JobApplication` doit rester rétrocompatible (valeurs par défaut sûres pour les données `localStorage` et PostgreSQL existantes).
* **Sécurité & Secrets :**
  * Aucune clé API (`AIzaSy...`), mot de passe de production ou token JWT en dur dans le dépôt. Toute variable d'environnement est documentée dans [.env.example](.env.example).

---

## 2. Architecture Cible & Conventions Techniques

Sources de vérité détaillées : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (ADRs, flux & déploiement) et [docs/FEATURES.md](docs/FEATURES.md) (catalogue fonctionnel).

### Front-end (`frontend/`)
* **Stack :** React 19, TypeScript, Vite 8, Tailwind CSS v4, `@react-pdf/renderer`, `lucide-react`, Vitest 4.
* **Workspace unifié :** 4 modes de travail (`editor`, `ats`, `preview`, `tracker`) cohérents sur desktop et mobile.
* **Mode hybride Local / Cloud :** l'application doit rester utilisable hors ligne (`localStorage`) et se synchroniser de façon transparente avec le back-end PostgreSQL lorsqu'il est détecté (`apiService.checkHealth()`).
* **Modèles IA multi-fournisseurs :** Google Gemini (modèle par défaut **`gemini-4-hydrogen`**, `DEFAULT_GEMINI_MODEL`), OpenAI-compatible (URL de base configurable), Groq et Anthropic Claude ; sélection et **découverte dynamique** des modèles par fournisseur via `frontend/src/utils/llmApiService.ts` (`GET /api/llm/models` en mode Cloud, `fetchLlmModelsDirect` en BYOK avec cache `localStorage` 24h et repli statique ; les fonctions historiques de `geminiApiService.ts` restent rétrocompatibles) ou un ID personnalisé. Le fournisseur de la clé serveur est configurable via `APP_SERVER_LLM_PROVIDER` (ex. `GROQ` avec `GROQ_API_KEY` pour les comptes Free). Pour un compte Free utilisant la clé serveur Gemini, le modèle est forcé à `gemini-3.5-flash-lite` (`GEMINI_FREE_SERVER_MODEL`).
* **JSDoc :** documenter les fonctions complexes (parsing, scoring ATS, construction de prompts IA).

### Conventions UI/UX Premium & Refontes Visuelles
* **Direction artistique & cohérence visuelle :** privilégier une palette sobre, une hiérarchie typographique claire et des espacements/cartes/modales harmonisés via les tokens Tailwind v4 (`frontend/src/index.css`) ; éviter les rendus génériques bruyants (dégradés décoratifs superflus, surcharge de badges ou ombres lourdes).
* **Système d'icônes unifié (`lucide-react`) :** utiliser un seul style de trait fin/épuré (`strokeWidth={1.75}`) partout dans l'interface ; **seule l'icône de l'onglet de navigation actif** utilise une variante pleine.
* **Feedback immédiat, réversibilité & états UI :** fournir des confirmations claires après action, un **toast avec bouton « Annuler »** sur les actions sensibles/destructives, un guidage discret vers l'étape suivante, ainsi que des états vides (`EmptyState`) et cas d'erreur (`ErrorState`) utiles et rassurants (ne pas laisser de messages techniques bruts ni de `window.alert`/`window.confirm`).
* **Micro-interactions :** transitions douces et états de validation animés, implémentés composant par composant en respectant `prefers-reduced-motion`.
* **Séparation stricte Vue / Logique métier :** lors d'une refonte UI/UX, ne jamais modifier la logique métier (scoring ATS, appels IA, persistance `localStorage`/PostgreSQL, rendu vectoriel `@react-pdf/renderer`) ni les contrats de données ; exécuter `cd frontend && npm test -- --run` et `cd frontend && npm run build` après chaque story UI.

### Back-end (`backend/`)
* **Stack :** Java 25 (LTS, Virtual Threads activés), Spring Boot 4.1.x, Spring Security (JWT stateless), Spring Data JPA / Hibernate ORM 7, PostgreSQL 17.
* **JPA / Transactions :** conserver `spring.jpa.open-in-view: false` et ne jamais déclarer `hibernate.dialect` manuellement (auto-détecté par Hibernate 7). Ne pas maintenir une transaction BDD ouverte pendant un appel HTTP externe vers Gemini/OpenAI.
* **Chiffrement :** les clés API personnelles stockées en base sont chiffrées en AES-256-GCM via `EncryptionService`.

### Déploiement & Infra
* **Docker Compose (`docker-compose.yml`) :** 3 services isolés sur `ats_network` (`ats_postgres`, `ats_backend`, `ats_frontend` exposé sur le port `3081`), tous en `restart: unless-stopped`.
* **Reverse Proxy :** géré sur la VM par un conteneur indépendant `reverse-proxy` (`~/reverse-proxy/`, port 80) qui route `/resume-builder/` vers `ats_frontend` sans aucun couplage avec d'autres applications.

---

## 3. Stratégie de Tests & Non-Régression

Avant tout commit ou déploiement (et vérifiés par `.github/workflows/ci.yml` + `.github/workflows/sonarcloud.yml` non bloquant) :
1. **Lint Front-end (ESLint) :**
   ```bash
   cd frontend && npm run lint
   ```
2. **Tests unitaires & composants Front-end (Vitest + couverture V8) :**
   ```bash
   cd frontend && npm test -- --run
   cd frontend && npm run test:coverage
   ```
   Toute nouvelle logique métier (calcul ATS, parsing, formatage, services IA, helpers Tracker) doit inclure des tests dans `frontend/src/utils/__tests__/`.
3. **Build TypeScript + Vite & Smoke E2E Playwright :**
   ```bash
   cd frontend && npm run build && npm run test:e2e
   ```
   Doit compiler sans aucune erreur `tsc` ni erreur de bundle.
4. **Tests Back-end (JUnit 5 + `@WebMvcTest` + Flyway + JaCoCo) :**
   ```bash
   cd backend && mvn test
   ```
5. **Vérifications de non-régression manuelles / fonctionnelles :**
   * Import/Export JSON et gestion des versions (verrouillage + branchement automatique sans doublons).
   * Génération PDF (CV + Lettre de motivation) avec texte sélectionnable.
   * Lisibilité complète en thèmes **Clair** et **Sombre**.
   * Healthcheck back-end (`GET /api/health` → `{"status":"UP"}`) après toute modification Java.

---

## 4. Règles de Collaboration avec l'IA & Traçabilité

### 1. Où lire avant d'agir
Avant toute modification, l'agent IA consulte dans l'ordre :
1. **[AGENTS.md](AGENTS.md)** (ce fichier) et **[GEMINI.md](GEMINI.md)** pour les règles.
2. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** pour les décisions techniques et contraintes d'infra.
3. **[docs/FEATURES.md](docs/FEATURES.md)** et **[docs/USER_STORIES.md](docs/USER_STORIES.md)** pour le périmètre fonctionnel.
4. **[docs/BUGFIXES.md](docs/BUGFIXES.md)** pour ne jamais réintroduire un bug déjà résolu.

### 2. Mise à jour documentaire obligatoire à chaque changement
* **À chaque commit significatif :**
  1. Ajouter une entrée dans **[docs/COMMIT_LOG.md](docs/COMMIT_LOG.md)** (date, hash, type/EPIC, résumé).
  2. Mettre à jour **[docs/USER_STORIES.md](docs/USER_STORIES.md)** si une US / EPIC évolue ou est créée.
  3. Mettre à jour **[docs/FEATURES.md](docs/FEATURES.md)** si une fonctionnalité est ajoutée ou modifiée.
  4. Ajouter une entrée dans **[docs/BUGFIXES.md](docs/BUGFIXES.md)** pour toute correction de bug non triviale (symptôme, cause racine, correctif, garde-fou de non-régression).
  5. Ajouter ou réviser un ADR dans **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** pour toute décision structurante.
* **Synchronisation GitHub Issues & Project v2 :**
  * Le backlog ouvert est piloté via le [Project v2 #8 (`ResumeBuilder — Backlog EPIC-F10`)](https://github.com/users/idr77/projects/8) et le [milestone #1 (`EPIC-F10`)](https://github.com/idr77/resume-builder/milestone/1).
  * Toute nouvelle issue du backlog doit porter les labels `epic:*`, `status:*` (`status:planned` / `status:in-progress`), `priority:P0|P1|P2`, `size:S|M|L`, `type:*` et `area:*`, et être référencée dans [docs/USER_STORIES.md](docs/USER_STORIES.md).
  * Le workflow [.github/workflows/project-sync.yml](.github/workflows/project-sync.yml) synchronise automatiquement les issues vers le Project v2 (champs `Status`, `Priorité`, `Charge`, `US`) dès que le secret `PROJECT_TOKEN` (PAT `project` + `repo`) est configuré. En attendant, fermer l'issue avec `Fixes #<num>` dans le commit/PR ou mettre à jour son label `status:*`.

### 3. Commits & Hygiène Git
* **Commits sémantiques :** `feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`, `refactor(...)`, `test(...)`.
* **Hygiène stricte :** ne jamais commiter `backend/target/`, `dist/`, `node_modules/`, `.env`, `docs/business/`, `Notes.md` ou `TODO.md`.
* Vérifier `git status` et `git diff` avant chaque push pour garantir l'absence de secrets ou de données personnelles.
