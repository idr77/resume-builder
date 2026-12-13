# Architecture & Décisions Techniques (ADR) — ResumeBuilder

Ce document rassemble la vue d'ensemble de l'architecture de **ResumeBuilder** ainsi que les **Architecture Decision Records (ADR)** reliant chaque choix technique à son besoin fonctionnel ([USER_STORIES.md](USER_STORIES.md)), ses compromis et ses conditions de révision.

---

## 1. Vue d'Ensemble Système & Déploiement

```mermaid
flowchart LR
    User["Navigateur (Desktop / Mobile)"] -->|"HTTP :80 /resume-builder/*"| RP["reverse-proxy (Nginx :80)<br/>~/reverse-proxy/ (Indépendant)"]
    RP -->|"ats_network (DNS dynamique)"| FE["ats_frontend (Nginx :80 / :3081)<br/>React 19 + Vite + @react-pdf"]
    FE -->|"/resume-builder/api/* → /api/*"| BE["ats_backend (Spring Boot 4.1.2 :8080)<br/>Java 25 + Virtual Threads + JWT"]
    BE -->|"JDBC (Hibernate ORM 7)"| DB[("ats_postgres<br/>PostgreSQL 17")]
    BE -->|"HTTPS (Proxy LLM / clé chiffrée AES-256-GCM)"| GEM["Google Gemini API<br/>(gemini-4-hydrogen / 4-argon / 3.5-flash-lite)"]
    User -.->|"Mode hors-ligne / appel direct (optionnel)"| GEM
```

### Couches applicatives
* **Front-end (`frontend/src/`) :** SPA React 19 + TypeScript servie sous `/resume-builder/`. Gère le rendu PDF côté client via `@react-pdf/renderer`, le calcul ATS instantané, la gestion des versions, le tracker de candidatures et le widget de chat IA.
* **Back-end (`backend/src/main/java/com/resumebuilder/`) :**
  * `config/` : `SecurityConfig` (JWT stateless, CORS), `JwtFilter`, `JwtUtils`.
  * `controller/` : `HealthController`, `AuthController`, `ResumeController`, `ApplicationController`, `LlmController`.
  * `entity/` & `repository/` : `User`, `PasswordResetToken`, `Resume`, `ResumeVersion`, `JobApplication`, `InterviewStep`, `UserApiKey`, `UserTokensQuota`, `TokenUsageLog`.
  * `service/` & `service/llm/` : `PasswordResetService`, `AiGatewayService`, `EncryptionService` (AES-256-GCM), `LlmClient` (`GeminiLlmClient`, `OpenAiLlmClient`).

---

## 2. Décisions d'Architecture (ADR)

### ADR-01 — Mode Hybride Local-First (`localStorage`) + Cloud Optionnel (PostgreSQL)
* **Besoin fonctionnel :** Permettre d'utiliser l'outil sans serveur (mode local/Vercel) tout en offrant la synchronisation multi-appareils et un compte protégé lorsqu'un backend est déployé (`EPIC-F5`).
* **Décision :** Au démarrage, `apiService.checkHealth()` sonde `/api/health` (timeout court `1,5 s`). Si le serveur répond `UP`, une page de connexion (`CloudLoginPage`) est présentée avec option *"Continuer hors-ligne"*. Sinon, l'application bascule silencieusement sur `localStorage`.
* **Faiblesses & Compromis :** La dualité `localStorage` / API impose une discipline stricte de rétrocompatibilité de schéma et une gestion du quota navigateur (`QuotaExceededError`, gérée par pruning réactif et compression d'image `imageCompressor.ts`).
* **Condition de révision :** Si le mode local est abandonné à terme, unifier l'état serveur via TanStack Query.

### ADR-02 — Génération PDF 100 % vectorielle via `@react-pdf/renderer`
* **Besoin fonctionnel :** Produire des CV et lettres de motivation au texte sélectionnable, lisibles par tous les parseurs ATS (`EPIC-F1`, `EPIC-F3`).
* **Décision :** Utilisation exclusive de `@react-pdf/renderer` (`PDFTemplate.tsx`, `CoverLetterPDFTemplate.tsx`). Interdiction formelle de `html2canvas` / captures d'écran / texte caché.
* **Faiblesses & Compromis :** Le moteur `@react-pdf/renderer` reste volumineux mais est désormais isolé dans un chunk dédié chargé à la demande via `React.lazy` (`PdfStudio.tsx`), allégeant le bundle initial de l'application ; le rendu asynchrone reste debouncé pour préserver la fluidité de saisie.

### ADR-03 — Workspace unifié en 4 Modes de Travail (Desktop & Mobile)
* **Besoin fonctionnel :** Éliminer la surcharge cognitive ("usine à gaz") sur desktop tout en offrant une expérience cohérente et responsive sur smartphone (`EPIC-F1`, `EPIC-F6`).
* **Décision :** Remplacement de l'ancienne séparation `appMode` / `mobilePanel` par un état unique `workflowTab: 'editor' | 'ats' | 'preview' | 'tracker'`, avec `VersionManager` déplacé en bannière compacte + modale et `StyleControls` repliable en popover (`🎨 Style & Design ▾`).
* **Faiblesses & Compromis :** Sur écran large (`>= xl`), l'utilisateur peut toujours réactiver l'aperçu PDF côte-à-côte dans l'éditeur via un bouton dédié (`showLivePreviewInEditor`).

### ADR-04 — Stack Back-end Moderne : Java 25 (LTS) + Spring Boot 4.1.2 + Hibernate ORM 7
* **Besoin fonctionnel :** Garantir une stack pérenne, rapide et maintenable sans dette de dépendances (`EPIC-T1`, `EPIC-T4`).
* **Décision :** Java 25 (`eclipse-temurin:25`) avec Virtual Threads (`spring.threads.virtual.enabled=true`), Spring Boot `4.1.2`, Hibernate ORM `7.4.x`, **Flyway** (`V1__init_schema.sql`, `V2__password_reset_tokens.sql`, `baseline-on-migrate: true`, `ddl-auto: validate`), PostgreSQL 17, `spring.jpa.open-in-view: false`, sans déclaration manuelle de `hibernate.dialect`.
* **Tests & CI :** Suite de 16 tests back-end (unitaires `EncryptionServiceTest`, `PasswordResetServiceTest`, `JwtUtilsTest`, `@WebMvcTest` sur `/api/health` & `/api/auth/*`, et `@SpringBootTest` Flyway + H2 `MODE=PostgreSQL` validant le schéma), exécutée en CI GitHub Actions (`.github/workflows/ci.yml`).

### ADR-05 — Passerelle IA Multi-Modèles & Sélection Dynamique Gemini
* **Besoin fonctionnel :** Éviter les modèles dépréciés et permettre à l'utilisateur de choisir le compromis vitesse/qualité par tâche (`EPIC-F2`, `EPIC-F4`).
* **Décision :** Registre centralisé `AVAILABLE_GEMINI_MODELS` dans `frontend/src/utils/geminiApiService.ts` avec **`gemini-4-hydrogen`** par défaut (`gemini-3.5-flash-lite`, `gemini-4-argon`, ou ID libre), transmis dynamiquement au proxy back-end (`LlmController` → `AiGatewayService` → `GeminiLlmClient`).
* **Sécurité :** Les clés API personnelles enregistrées côté serveur sont chiffrées en **AES-256-GCM** (`EncryptionService`).
* **Faiblesses & Compromis :** Dépendance aux identifiants de modèles de l'API Google Generative Language (`v1beta`).

### ADR-06 — Isolation Réseau & Reverse Proxy Indépendant sur la VM
* **Besoin fonctionnel :** Éviter qu'une mise à jour d'une autre application hébergée sur la même VM ne provoque un `502 Bad Gateway` sur `/resume-builder/`, et garantir le redémarrage automatique après reboot (`EPIC-T3`).
* **Décision :**
  * Déploiement d'un conteneur dédié `reverse-proxy` (`~/reverse-proxy/`, `nginx:stable-alpine`, port 80, `restart: unless-stopped`) totalement découplé des applications.
  * Résolution DNS dynamique Docker (`resolver 127.0.0.11 valid=10s ipv6=off` + variables `$upstream`) afin que Nginx démarre et reste sain même si un service applicatif redémarre.
  * Tous les conteneurs configurés en `restart: unless-stopped` + services systemd `docker` et `containerd` activés (`enabled`).
* **Faiblesses & Compromis :** Exposition en HTTP sur le réseau local ; l'exposition publique HTTPS passe par un tunnel ou un terminateur TLS dédié si nécessaire.

### ADR-07 — Tailwind CSS v4 & Tokens de Contraste Dark Mode
* **Besoin fonctionnel :** Garantir une lisibilité irréprochable en mode clair et sombre sur l'ensemble des formulaires, modales, simulateurs et bulles de chat IA (`GEMINI.md`, `BUG-06`).
* **Décision :** Utilisation de Tailwind CSS v4 avec `@custom-variant dark (&:where(.dark, .dark *));` et déclaration explicite des nuances intermédiaires (`--color-gray-750`, `--color-gray-850`, `--color-gray-950`) dans `@theme` (`frontend/src/index.css`), couplée à des classes de contraste standard explicites (`bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100`).

### ADR-08 — Direction Artistique Premium, Système d'Icônes Unifié & Séparation Vue / Logique Métier
* **Besoin fonctionnel :** Donner à l'application une identité visuelle sobre, cohérente et réactive (feedback réversible, micro-interactions, états vides et erreurs soignés) sans jamais introduire de régression fonctionnelle ou PDF (`EPIC-F7`, `EPIC-T6`).
* **Décision :**
  * **Tokens & direction artistique :** extension rétrocompatible de `@theme` dans `frontend/src/index.css` pour centraliser surfaces, bordures, hiérarchie typographique, espacements et durées de transition (palette sobre, accent principal unique, zéro dégradé décoratif superflu).
  * **Système d'icônes unifié (`lucide-react`) :** un seul style de trait fin et épuré (`strokeWidth={1.75}`) sur l'ensemble de l'interface ; **seule l'icône de l'élément de navigation actif** est affichée en version pleine.
  * **Primitives UI transverses :** centralisation dans `frontend/src/components/Common/` des composants `Toast` (incluant l'action **« Annuler »** sur les opérations sensibles), `EmptyState` et `ErrorState`, tous appairés Clair/Sombre et bilingues FR/EN.
  * **Séparation stricte Vue / Logique métier :** toute refonte visuelle reste strictement isolée dans la couche présentation (JSX, classes Tailwind, micro-interactions respectant `prefers-reduced-motion`). Les types (`frontend/src/types/`), le moteur ATS (`atsOptimizer.ts`), la couche IA (`geminiApiService.ts`, `aiChatService.ts`), la persistance hybride (`apiService.ts` / `localStorage`) et les templates vectoriels `@react-pdf/renderer` ne doivent pas être couplés aux refontes UI.
* **Faiblesses & Compromis :** L'annulation (*Undo*) sur les suppressions sensibles requiert une restauration d'état propre (ou une exécution différée de l'appel DELETE) afin de rester cohérente entre le mode `localStorage` et la synchronisation PostgreSQL (`ADR-01`).

### ADR-09 — Secrets de déploiement obligatoires et PostgreSQL non exposé publiquement
* **Besoin fonctionnel :** Empêcher qu'une valeur secrète connue du dépôt permette de forger des JWT, déchiffrer des clés API, ou accéder directement à PostgreSQL.
* **Décision :** Les mots de passe DB, `APP_JWT_SECRET` et `AES_MASTER_KEY` sont fournis uniquement par l'environnement de déploiement, sans valeur de repli. Compose lie le port PostgreSQL à `127.0.0.1`; le backend continue d'y accéder via le réseau Docker privé. Les clés JWT/AES sont validées au démarrage.
* **Faiblesses & Compromis :** Une nouvelle clé JWT invalide les sessions existantes. La clé AES doit rester identique pour déchiffrer les clés API déjà enregistrées ; son remplacement nécessite une migration/re-saisie préalable. Le mot de passe déclaré dans Compose ne change pas celui d'une base déjà initialisée dans un volume persistant : toute rotation doit également modifier le rôle PostgreSQL.
* **Condition de révision :** Ajouter une procédure de rotation AES transactionnelle avant de remplacer la clé d'un déploiement qui possède des clés API enregistrées.

### ADR-10 — Modèle Freemium (Option A BYOK), Admin Pro Offert & Protection IA Freebox
* **Besoin fonctionnel :** Permettre la monétisation SaaS (Free vs Pro) tout en préservant le mode auto-hébergé/hors-ligne (`ADR-01`), en offrant un accès Admin Pro gratuit au propriétaire de l'instance et en protégeant une clé Gemini payante hébergée sur une Freebox exposée publiquement.
* **Décision :**
  * **Feature Flag `APP_FREEMIUM_ENABLED`** (`false` par défaut pour ne pas casser le self-host, `true` en SaaS).
  * **Migration Flyway `V4__freemium_billing.sql` :** enrichissement de `user_tokens_quota` (`plan_tier`, `billing_cycle`, `monthly_token_limit`, `quota_reset_at`, `stripe_customer_id`, `stripe_subscription_id`, `cancel_at_period_end`, `granted_by_admin`) + table `stripe_webhook_events` pour l'idempotence des webhooks Stripe.
  * **Politique Option A BYOK (`PlanEntitlementsService`) :** une clé API personnelle évite la consommation du quota serveur sur les fonctionnalités Free, mais les fonctionnalités Pro (`Modern`/`Executive`, versions/candidatures illimitées, Optimisation globale, Traduction, Lettre PDF, Prépa entretien IA, Simulateur salarial, Conseiller ATS, Chat multimodal, `gemini-4-argon`) restent réservées au plan Pro.
  * **Garde-fous IA & Transactions (`AiGatewayService`, `RateLimitService`) :** appel HTTP LLM strictement sorti de toute transaction BDD (`TransactionTemplate`), plafond quotidien global `APP_GLOBAL_DAILY_TOKEN_CAP`, rate-limiting inscription/LLM en mémoire, et interrupteur `APP_FREE_GLOBAL_AI_ENABLED`.
  * **Admin Bootstrap (`APP_ADMIN_EMAILS`) & Stripe Progressif :** promotion automatique `ROLE_ADMIN` + `PRO` offert (`COMPLIMENTARY`) via variable d'environnement, endpoints `/api/admin/**` protégés par `hasRole("ADMIN")`, et intégration Stripe (`BillingController`, `StripeWebhookController`) qui se désactive proprement si `STRIPE_SECRET_KEY` est vide.
* **Faiblesses & Compromis :** Le rate-limiting en mémoire convient parfaitement à un déploiement mono-instance (Freebox / VPS) ; une montée en charge multi-réplicas nécessiterait un store partagé (Redis).
