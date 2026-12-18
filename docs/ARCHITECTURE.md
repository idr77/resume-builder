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
    BE -->|"HTTPS (Proxy LLM multi-fournisseurs / clés chiffrées AES-256-GCM)"| LLM["Fournisseurs IA<br/>Google Gemini · OpenAI-compatible · Groq · Anthropic"]
    User -.->|"Mode hors-ligne / appel direct BYOK (optionnel)"| LLM
```

### Couches applicatives
* **Front-end (`frontend/src/`) :** SPA React 19 + TypeScript servie sous `/resume-builder/`. Gère le rendu PDF côté client via `@react-pdf/renderer`, le calcul ATS instantané, la gestion des versions, le tracker de candidatures et le widget de chat IA.
* **Back-end (`backend/src/main/java/com/resumebuilder/`) :**
  * `config/` : `SecurityConfig` (JWT stateless, CORS), `JwtFilter`, `JwtUtils`.
  * `controller/` : `HealthController`, `AuthController`, `ResumeController`, `ApplicationController`, `LlmController`.
  * `entity/` & `repository/` : `User`, `PasswordResetToken`, `Resume`, `ResumeVersion`, `JobApplication`, `InterviewStep`, `UserApiKey`, `UserTokensQuota`, `TokenUsageLog`.
  * `service/` & `service/llm/` : `PasswordResetService`, `AiGatewayService`, `EncryptionService` (AES-256-GCM), `LlmClient` (`GeminiLlmClient`, `OpenAiCompatibleLlmClient` → `OpenAiLlmClient` / `GroqLlmClient`, `AnthropicLlmClient`).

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

### ADR-05 — Passerelle IA Multi-Fournisseurs & Sélection Dynamique des Modèles
* **Besoin fonctionnel :** Éviter les modèles dépréciés, permettre à l'utilisateur de choisir son fournisseur/modèle (Gemini, OpenAI-compatible, Groq, Anthropic) et réduire le coût de l'IA financée par le serveur pour les comptes Free (`EPIC-F2`, `EPIC-F4`, `US-F41`).
* **Décision :**
  * **Front-end :** registre centralisé `LLM_PROVIDERS` / `callLlmDirect` dans `frontend/src/utils/llmApiService.ts` (Gemini `gemini-4-hydrogen` par défaut, OpenAI-compatible avec URL de base configurable, Groq, Anthropic). `geminiApiService.ts` conserve ses fonctions historiques mais route désormais tous les appels vers l'adaptateur multi-fournisseurs. Les clés/modèles sont stockés par fournisseur dans `localStorage` (`gemini_api_key`/`gemini_model` restent rétrocompatibles) et synchronisés chiffrés côté Cloud.
  * **Back-end :** registre de beans `LlmClient` (`GEMINI`, `OPENAI`, `GROQ`, `ANTHROPIC`) via `LlmController` → `AiGatewayService`. Le proxy accepte `provider`, `model` et transmet les pièces jointes image au format natif de chaque fournisseur (`inlineData` Gemini, `image_url` OpenAI-compatible, bloc `image` base64 Anthropic). Les identifiants de modèles incompatibles avec le fournisseur cible sont remappés sur son modèle par défaut.
  * **Clé serveur (sans BYOK) :** `AiGatewayService` résout la clé serveur selon `APP_SERVER_LLM_PROVIDER` (`GEMINI` par défaut, ou `OPENAI` / `ANTHROPIC` / `GROQ`) avec repli automatique sur la première clé serveur configurée (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`). Les modèles par défaut et URLs de base sont configurables via `OPENAI_BASE_URL`/`OPENAI_MODEL`, `GROQ_BASE_URL`/`GROQ_MODEL`, `ANTHROPIC_BASE_URL`/`ANTHROPIC_MODEL`.
  * **Modèle low-cost pour Gemini Free :** lorsque la clé serveur Gemini est utilisée par un compte Free (sans clé personnelle ni plan Pro), `AiGatewayService` force le modèle **`gemini-3.5-flash-lite`** (`GEMINI_FREE_SERVER_MODEL`) indépendamment du modèle demandé côté client (`gemini-4-hydrogen` n'est pas fiable/économique sur le free tier). Les comptes Pro et les appels BYOK conservent le modèle sélectionné.
* **Sécurité :** Les clés API personnelles enregistrées côté serveur sont chiffrées en **AES-256-GCM** (`EncryptionService`) et indexées par fournisseur (`user_api_keys(user_id, provider)`).
* **Faiblesses & Compromis :** La compatibilité dépend des formats d'API respectifs (Chat Completions pour OpenAI/Groq, Messages pour Anthropic, `v1beta` pour Gemini) ; l'URL de base personnalisée OpenAI-compatible est utilisée en appel direct navigateur, tandis que le mode Cloud s'appuie sur `OPENAI_BASE_URL` côté serveur (pas d'URL arbitraire envoyée au backend).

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
* **Besoin fonctionnel :** Permettre la monétisation SaaS (Free vs Pro) tout en préservant le mode auto-hébergé/hors-ligne (`ADR-01`), en offrant un accès Admin Pro gratuit au propriétaire de l'instance et en protégeant la clé serveur hébergée sur une Freebox exposée publiquement.
* **Décision :**
  * **Feature Flag `APP_FREEMIUM_ENABLED`** (`false` par défaut pour ne pas casser le self-host, `true` en SaaS).
  * **Migration Flyway `V4__freemium_billing.sql` :** enrichissement de `user_tokens_quota` (`plan_tier`, `billing_cycle`, `monthly_token_limit`, `quota_reset_at`, `stripe_customer_id`, `stripe_subscription_id`, `cancel_at_period_end`, `granted_by_admin`) + table `stripe_webhook_events` pour l'idempotence des webhooks Stripe.
  * **Politique Option A BYOK (`PlanEntitlementsService`) :** une clé API personnelle (par fournisseur : Gemini, OpenAI, Groq ou Anthropic) évite la consommation du quota serveur sur les fonctionnalités Free, mais les fonctionnalités Pro (`Modern`/`Executive`, versions/candidatures illimitées, Optimisation globale, Traduction, Lettre PDF, Prépa entretien IA, Simulateur salarial, Conseiller ATS, Chat multimodal, modèles avancés `gemini-4-argon`/`gpt-4o`/`claude-sonnet-4-5`) restent réservées au plan Pro.
  * **Clé serveur pour les comptes sans BYOK (dont Free) :** `AiGatewayService` utilise la clé du fournisseur configuré par `APP_SERVER_LLM_PROVIDER` (par défaut `GEMINI` ; alternative `GROQ` avec `GROQ_API_KEY`). Cette clé serveur est en réalité partagée par tout utilisateur authentifié sans clé personnelle (Free comme Pro), dans la limite de son quota de jetons et du plafond quotidien global. En cas d'absence de clé pour le fournisseur configuré, le serveur bascule sur la première clé disponible (`GEMINI`, `GROQ`, `OPENAI`, `ANTHROPIC`). Pour un compte Free utilisant la clé serveur Gemini, le modèle est forcé à `gemini-3.5-flash-lite` (`GEMINI_FREE_SERVER_MODEL`) afin d'éviter les coûts et les limites du free tier sur `gemini-4-hydrogen`.
  * **Garde-fous IA & Transactions (`AiGatewayService`, `RateLimitService`) :** appel HTTP LLM strictement sorti de toute transaction BDD (`TransactionTemplate`), plafond quotidien global `APP_GLOBAL_DAILY_TOKEN_CAP`, rate-limiting inscription/LLM en mémoire, et interrupteur `APP_FREE_GLOBAL_AI_ENABLED`.
  * **Admin Bootstrap (`APP_ADMIN_EMAILS`) & Stripe Progressif :** promotion automatique `ROLE_ADMIN` + `PRO` offert (`COMPLIMENTARY`) via variable d'environnement, endpoints `/api/admin/**` protégés par `hasRole("ADMIN")`, et intégration Stripe (`BillingController`, `StripeWebhookController`) qui se désactive proprement si `STRIPE_SECRET_KEY` est vide.
* **Faiblesses & Compromis :** Le rate-limiting en mémoire convient parfaitement à un déploiement mono-instance (Freebox / VPS) ; une montée en charge multi-réplicas nécessiterait un store partagé (Redis).

### ADR-11 — Durcissement Sécurité & Validation des Entrées (Lot 1)
* **Besoin fonctionnel :** Réduire la surface d'attaque de l'API et du front sans casser le mode hybride/BYOK ni les déploiements existants (`EPIC-F5`, `EPIC-T5`).
* **Décision :**
  * **CORS configurable :** `SecurityConfig` lit `app.cors.allowed-origins` (surchargeable par `APP_CORS_ALLOWED_ORIGINS`, liste séparée par des virgules) au lieu d'un `*` en dur. Défaut : `http://localhost:5173,http://localhost:3081` (dev local et Docker Compose same-origin via Nginx).
  * **En-têtes de sécurité :** `frontend/nginx.conf` (et `vercel.json`) ajoute `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` minimal et une CSP `default-src 'self'` autorisant `'wasm-unsafe-eval'`/`blob:` pour `pdfjs-dist` et `@react-pdf`, `data:`/`blob:` pour les images, et `connect-src 'self' https:` pour les appels BYOK directs aux fournisseurs LLM.
  * **Bean Validation & erreurs uniformes :** `spring-boot-starter-validation`, annotations sur les DTO d'auth (`@NotBlank`, `@Email`, `@Size(min=8,max=200)`), `@Valid` dans `AuthController`, et `GlobalExceptionHandler` (`@RestControllerAdvice`) qui renvoie `{"error": "..."}` (format attendu par `apiService.ts` / `CloudLoginPage.tsx`) au lieu du `ProblemDetail` Spring.
  * **Inscription :** plus d'auto-connexion lorsqu'un email existe déjà (même avec un mot de passe correct) ; réponse `400 {"error": "Cet email est déjà utilisé."}` et passage obligatoire par `/login`.
* **Faiblesses & Compromis :** La CSP autorise `style-src 'unsafe-inline'` et `connect-src https:` (nécessaires au BYOK multi-fournisseurs) ; un déploiement derrière un autre reverse-proxy doit propager ces en-têtes ou configurer `APP_CORS_ALLOWED_ORIGINS` explicitement.
* **Condition de révision :** Restreindre `connect-src` à une liste blanche de domaines fournisseurs si les URL BYOK personnalisées sont abandonnées ; ajouter des nonces CSP si les styles inline sont supprimés.

### ADR-12 — Session robuste : access token courte durée + refresh token HttpOnly avec rotation (Lot 2)
* **Besoin fonctionnel :** Réduire l'exposition du JWT d'accès (auparavant 24 h dans `localStorage`, vol possible par XSS et déconnexion brutale à l'expiration) tout en offrant une session Cloud persistante et révocable (`EPIC-F5`, `US-T11`).
* **Décision :**
  * **Access token courte durée :** `app.jwt.expirationMs` passe à 15 min par défaut (`APP_JWT_EXPIRATION_MS=900000`), `JwtUtils` inchangé pour la génération. Le token reste retourné en JSON (`AuthResponse`) et stocké dans `localStorage` pour rétrocompatibilité.
  * **Refresh token opaque haché :** 32 octets aléatoires encodés base64url, stocké **haché SHA-256** dans la table `refresh_tokens` (Flyway `V10__refresh_tokens.sql` : `id`, `user_id` FK `ON DELETE CASCADE`, `token_hash` unique, `expires_at`, `revoked_at`, `created_at`, `last_used_at`, `user_agent`, `ip_address`). TTL 30 jours par défaut (`app.auth.refresh-expiration-days` / `APP_REFRESH_TOKEN_EXPIRATION_DAYS`).
  * **Cookie HttpOnly :** `ats_refresh_token`, `HttpOnly`, `SameSite=Lax`, `Path=/api/auth`, `Secure` piloté par `app.auth.refresh-cookie-secure` (`APP_REFRESH_COOKIE_SECURE`, défaut `false` pour le dev HTTP local, `true` attendu en HTTPS). Émis au signup et au login.
  * **Rotation & révocation (`RefreshTokenService`, `AuthController`) :** `POST /api/auth/refresh` valide le cookie, révoque l'ancien token (`revoked_at`, `last_used_at`), émet un nouveau refresh token et un nouvel access token ; la réutilisation d'un token déjà révoqué est traitée comme un vol et révoque **toute la famille** de tokens actifs de l'utilisateur. `POST /api/auth/logout` révoque le token courant et efface le cookie. La réinitialisation de mot de passe (`PasswordResetService`) révoque tous les refresh tokens de l'utilisateur.
  * **CORS avec credentials :** `SecurityConfig` active `allowCredentials(true)` uniquement lorsque des origines explicites sont configurées (jamais avec `*`), compatible `APP_CORS_ALLOWED_ORIGINS` du lot 1 pour le dev cross-origin `localhost:5173 → localhost:8080`.
  * **Front-end (`apiService.ts`, `App.tsx`) :** toutes les requêtes API partent en `credentials: 'include'` ; sur 401 hors `/auth/*`, un seul `POST /api/auth/refresh` est tenté (single-flight pour les 401 concurrents) puis la requête est rejouée une fois avec le nouvel access token ; en cas d'échec la session locale est purgée et l'UI revient à l'écran de connexion. Au démarrage en mode cloud, `apiService.restoreSession()` tente un refresh silencieux avant de considérer l'utilisateur déconnecté ; `offlineBypass` et le mode hors-ligne sont préservés.
* **Faiblesses & Compromis :** Le refresh token nécessite un navigateur avec cookies (le mode hors-ligne local n'utilise aucune session). En dev cross-origin, `SameSite=Lax` exige que le front et l'API soient same-site (localhost:5173 et localhost:8080 le sont) ; un déploiement front/API sur des sites distincts nécessiterait `SameSite=None; Secure`. Les tokens révoqués ne sont pas purgés automatiquement (nettoyage possible par tâche planifiée sur `expires_at`).
* **Condition de révision :** Ajouter un nettoyage périodique des refresh tokens expirés/révoqués et envisager un stockage par famille (`family_id`) si l'on souhaite tracer les rotations.

### ADR-13 — Gestion de compte & conformité RGPD : export et suppression définitive (Lot 3)
* **Besoin fonctionnel :** Permettre à tout utilisateur Cloud d'exporter l'intégralité de ses données personnelles (droit d'accès/portabilité) et de supprimer définitivement son compte et ses données associées (droit à l'effacement) sans casser le mode hors-ligne ni les flux d'authentification (`EPIC-F5`, `US-T12`).
* **Décision :**
  * **Export (`GET /api/account/export`, authentifié) :** `AccountService.exportAccountData(userId)` lit uniquement les lignes de l'utilisateur authentifié et construit un JSON versionné (`formatVersion: "1.0"`) avec les sections `user`, `resumes`, `resumeVersions`, `applications` (avec `interviewSteps`), `careerTracking`, `chatSessions` (avec `messages`), `subscription`, `tokenUsageLogs` et `apiKeys`. Les clés API ne sont exportées que sous forme de métadonnées (`id`, `provider`, `createdAt`, `updatedAt`) : `encrypted_api_key`, `encryption_iv`, le hash de mot de passe et les tables `password_reset_tokens` / `refresh_tokens` ne sont jamais exposés. Réponse `application/json` avec `Content-Disposition: attachment; filename="resumebuilder-export-<date>.json"`.
  * **Suppression (`DELETE /api/account`, authentifié) :** le corps `{"password":"..."}` est validé par `PasswordEncoder.matches(...)`. Un mot de passe invalide ou vide renvoie `400 {"error": "..."}`. Le dernier compte `ROLE_ADMIN` restant est protégé (refus explicite) pour éviter le verrouillage de l'instance ; les autres comptes, y compris les admins non uniques, peuvent être supprimés avec un mot de passe valide.
  * **Nettoyage exhaustif :** `AccountService.deleteAccount` supprime explicitement, dans l'ordre des dépendances FK, `interview_steps`, `applications`, `resume_versions`, `resumes`, `ai_chat_messages`, `ai_chat_sessions`, `career_tracking_profiles`, `user_api_keys`, `user_tokens_quota`, `token_usage_logs`, `password_reset_tokens`, révoque puis supprime `refresh_tokens`, puis supprime `users`. La migration Flyway `V11__account_cascade_deletes.sql` ajoute `ON DELETE CASCADE` sur les FK de V1 qui n'en avaient pas (`resumes`, `resume_versions`, `applications`, `interview_steps`, `user_api_keys`, `user_tokens_quota`, `token_usage_logs`) comme filet de sécurité relationnel. La réponse `200` efface le cookie HttpOnly `ats_refresh_token` (`Max-Age=0`).
  * **Front-end :** `apiService.exportAccount()` réutilise `apiFetch` (retry/refresh) et retourne un `Blob` ; `apiService.deleteAccount(password)` envoie `DELETE /api/account` puis purge la session locale (`clearSession()`). `SettingsModal.tsx` propose une section « Compte & données personnelles (RGPD) » avec export téléchargé et modale de confirmation exigeant le mot de passe, toasts FR/EN, contrastes clair/sombre et explication en mode local/hors-ligne (les données locales restant gérées par l'export/import JSON existant).
* **Faiblesses & Compromis :** La suppression est physique et immédiate (pas de période de grâce ni de corbeille) ; les événements Stripe déjà traités (`stripe_webhook_events`) ne sont pas liés à un utilisateur et restent pour l'idempotence. Les données locales du navigateur ne sont volontairement pas effacées lors de la suppression du compte Cloud.
* **Condition de révision :** Ajouter une suppression différée (soft delete + purge planifiée) ou une confirmation par e-mail si une période de rétractation réglementaire est requise ; étendre l'export si de nouvelles tables liées à l'utilisateur sont introduites (et mettre à jour `V11`/tests d'intégration).

### ADR-14 — Synchronisation local ↔ cloud avec concurrence optimiste et résolution de conflits (Lot 4)
* **Contexte :** Le mode hybride local-first (`ADR-01`) permettait de travailler hors-ligne mais la reconnexion rechargeait le cloud en ignorant les versions locales non poussées ; le back-end écrasait par nom sans contrôle de révision.
* **Décision :**
  * Ajout d'une `revision` entière monotone et d'un `updated_at` fiable sur `resume_versions` (migration rétrocompatible `V12__resume_version_revision.sql`, défaut `revision = 1`).
  * `POST /api/resumes/versions` accepte `baseRevision` optionnel et renvoie `409` avec `code: VERSION_CONFLICT` et `server` en cas de révision périmée ; sans `baseRevision`, le comportement historique est conservé.
  * `POST /api/resumes/sync` ne remplace jamais une version cloud plus récente que la version locale fournie (comparaison date/révision, protection du placeholder).
  * Le client fusionne au démarrage (versions par id/serveur/nom et candidatures par id ou triplet société/rôle/date), persiste une file d'attente (`ats_pending_sync`), rejoue sur `online`/health-check et expose une bannière de conflit non bloquante (locale vs cloud) sans `window.confirm`/`window.alert`.
* **Conséquences :** aucune perte silencieuse de données locales ; les conflits réels sont résolus explicitement par l'utilisateur ; rétrocompatibilité des données `localStorage` et PostgreSQL existantes ; le mode local pur reste inchangé.

### ADR-15 — Import d'une offre d'emploi par URL avec garde-fous SSRF (Lot 10)

* **Besoin fonctionnel :** Permettre d'importer une offre d'emploi directement depuis son URL dans l'onglet Matching ATS sans copier-coller manuel, tout en conservant le repli collage en mode local/hors-ligne (`US-F43`, `EPIC-F2`).
* **Décision :**
  * **Endpoint authentifié `POST /api/jobs/extract`** (`JobController`) protégé par `SecurityConfig` (`anyRequest().authenticated()`) et limité en débit par `RateLimitService.checkJobExtractRateLimit` (10 requêtes/min par utilisateur, clé `user:<id>` avec repli IP).
  * **Garde-fous SSRF (`JobOfferUrlGuard`) :** schémas `http`/`https` uniquement, refus des identifiants intégrés (`user:pass@`), des hôtes locaux (`localhost`, `*.localhost`, `*.local`, `*.internal`, `metadata.google.internal`, `host.docker.internal`, `kubernetes.default.svc`, etc.) et de toutes les adresses résolues par DNS dans les plages loopback, RFC1918 (`10/8`, `172.16/12`, `192.168/16`), link-local (`169.254/16`, `fe80::/10`), CGNAT (`100.64/10`), unique-local IPv6 (`fc00::/7`), multicast/réservé, ainsi que les IPv4-mapped `::ffff:a.b.c.d`. La résolution DNS est effectuée avant chaque requête et revalidée à chaque redirection.
  * **Récupération contrôlée (`JobPageFetcher`) :** `HttpClient` Java avec `Redirect.NEVER`, suivi manuel de 3 redirections maximum (chaque cible repasse par `JobOfferUrlGuard`), timeout de connexion 5 s et de requête 10 s, lecture bornée à 2 Mo, `Content-Type` `text/html` ou `text/plain` uniquement (sinon `415`), charset déduit de l'en-tête avec repli UTF-8.
  * **Extraction (`HtmlJobOfferParser`, `JobOfferExtractionService`) :** suppression des blocs `script/style/noscript/svg/nav/footer/header/aside/form/template/iframe/button/select`, préférence `main`/`article` puis `body`, conversion des balises bloc en lignes, décodage des entités HTML, normalisation des espaces ; détection du titre via JSON-LD `JobPosting` (`title`, `hiringOrganization.name`, `jobLocation.address`, `description` échappée HTML), puis `og:title`, `h1`, `title` ; entreprise via JSON-LD ou `og:site_name`, localisation via `addressLocality`/`addressRegion`/`addressCountry`.
  * **Erreurs JSON uniformes (`JobOfferExtractionException` + `GlobalExceptionHandler`) :** `400 {"error": ...}` (URL invalide ou cible interdite), `415` (contenu non supporté / aucune description exploitable), `502` (timeout, échec réseau, DNS, redirections excessives, page trop volumineuse), `429` (rate-limit).
  * **Front-end :** `apiService.extractJobOffer(url)` réutilise `apiFetch` (credentials, retry/refresh 401 existant) ; helpers purs `normalizeJobOfferUrl`, `mapExtractedJobOffer`, `formatImportedJobDescription`, `applyJobOfferImport`, `resolveJobOfferImportErrorMessage` dans `frontend/src/utils/jobOfferImport.ts` ; bloc d'import dans `OptimizationDashboard.tsx` avec toast succès réversible (« Annuler » restaure `targetJobDescription` et `targetJobTitle`), `ErrorState` invitant à coller le texte manuellement, message dédié en mode local/hors-ligne (import Cloud requis), textes FR/EN dans `translations.ts`.
* **Faiblesses & Compromis :** L'extraction HTML heuristique sans moteur DOM (pas de dépendance Jsoup) peut manquer certains contenus rendus uniquement côté client (SPA) ou derrière un mur anti-bot ; dans ce cas l'utilisateur est invité à coller le texte manuellement. La résolution DNS est contrôlée avant connexion mais le client HTTP standard ne fige pas l'IP résolue (fenêtre résiduelle de DNS rebinding) ; un pinning IP complet nécessiterait un client HTTP à bas niveau. Le rate-limiting reste en mémoire (mono-instance, cf. ADR-10).
* **Condition de révision :** Ajouter un pinning IP de la connexion ou un proxy sortant filtrant si l'exposition publique augmente ; enrichir les heuristiques (sites SPA) ou ajouter un fallback optionnel par rendu headless.

### ADR-16 — Journal d'usage IA par utilisateur côté Admin (Lot 16)

* **Besoin fonctionnel :** L'espace Admin suit la consommation IA quotidienne globale (`/api/admin/usage/summary`) mais n'offre aucun détail par utilisateur ; l'admin doit pouvoir identifier les comptes les plus consommateurs et vérifier leur quota (`US-F45`).
* **Décision :**
  * **Endpoint admin `GET /api/admin/usage/users`** (`AdminController`) protégé par la règle existante `requestMatchers("/api/admin/**").hasRole("ADMIN")`, avec paramètres optionnels `q` (recherche email insensible à la casse) et `limit` (défaut et plafond 100), réponse en tableau JSON de `AdminUserUsageRow` comme `/api/admin/users`.
  * **Agrégats en base via JPQL `GROUP BY`** (`TokenUsageLogRepository`) : `aggregateUsageByUsersSince` (somme des tokens, nombre de requêtes et max createdAt par utilisateur sur une période), `sumTokensByUsersSince` (tokens du jour), `findLastActivityByUsers` (dernière activité toutes périodes). Les quotas sont chargés en une requête (`UserTokensQuotaRepository.findByUserIdIn`). Les utilisateurs sont regroupés par date de début de période de quota (`quotaResetAt - 1 mois` si définie et à venir, sinon premier jour du mois UTC), ce qui limite à une requête GROUP BY par date distincte (généralement une seule) : aucun N+1 et aucun log chargé en mémoire.
  * **Service dédié (`AdminUsageService`)** : calcul du plan effectif (`isEffectivePro`), des valeurs par défaut pour un utilisateur sans quota (allocation Free, solde = allocation), tri par `tokensUsedMonth` décroissant puis email, troncature au plafond. Les utilisateurs sans usage retournent des zéros et `lastActivity = null`.
  * **Front-end :** `apiService.fetchAdminUserUsage(query, limit)` réutilise `apiFetch` authentifié ; `AdminUsersSection.tsx` ajoute une section « Consommation IA par utilisateur » (tableau desktop + cartes mobile, états chargement / vide / erreur, dark mode appairé, icônes `AppIcon`), avec helpers de formatage purs `adminUsageFormat.ts` (`formatTokenCount`, `formatLastActivity`, `usagePercent`) et clés bilingues `adminUsage.*`.
* **Faiblesses & Compromis :** Le résumé parcourt les utilisateurs correspondant au filtre avant de trier et tronquer à 100 lignes ; à très grande échelle il faudrait un tri SQL paginé sur les agrégats. Le calcul de la période de quota reste dérivé de `quotaResetAt` (pas d'historique de cycles), cohérent avec le modèle de quota actuel. Aucune migration Flyway nécessaire (les tables `token_usage_logs` et `user_tokens_quota` existantes suffisent).
* **Condition de révision :** Paginer/trier les agrégats côté SQL (fenêtre ou vue matérialisée) si le nombre de comptes dépasse quelques milliers ; exposer un export CSV si le besoin de reporting augmente.
### Découpage des composants monolithiques (Lot 7)

* **`ApplicationDetail.tsx`** est conservé comme point d'entrée (même `Props` et export par défaut) et compose des sous-composants dédiés dans `frontend/src/components/Tracker/detail/` (barre d'action, bannière d'erreur IA, synthèse, onglets candidature/carrière, CV associé, suivi/relance, timeline d'entretiens, dossier de compétences, détail d'étape, lettre de motivation, simulateur salarial/TJM, JD/notes, export OneNote) ainsi que des hooks locaux (`useApplicationPersistence`, `useApplicationAiActions`, `useOneNoteExport`, `useCvVersions`, `useCoverLetterCopy`).
* **`ResumeForm.tsx`** conserve sa signature et son export par défaut et délègue les sections du formulaire à `frontend/src/components/Form/sections/` (`PersonalInfoSection`, `SummarySection`, `ExperienceSection`, `EducationSection`, `SkillsSection`, `ProjectsSection`) ; les classes partagées sont centralisées dans `frontend/src/components/Form/formStyles.ts`.
* **Séparation Vue / Logique :** les états, handlers, appels IA, persistance et rendu DOM restent strictement identiques ; ce découpage est purement structurel et facilite la relecture sans modifier le contrat de données ni la logique métier.

### Découpage des composants monolithiques (Lot 8)

* **`aiContextBuilder.ts`** reste le point d'entrée public unique (mêmes 37 symboles exportés, chaînes de prompt inchangées) et ré-exporte les modules par domaine de `frontend/src/utils/aiContext/` : `types.ts` (constantes et contrats d'options), `dateHelpers.ts` (parsing de dates et estimation d'expérience), `profileContext.ts` (profil candidat, diagnostic ATS, timeline d'entretiens), `applicationMatchContext.ts` (résolution Cloud/Local d'une candidature), `jobPrompts.ts` (lettre de motivation, prépa entretien, estimation salariale, conseiller ATS, extraction de mots-clés), `careerContext.ts` (suivi de carrière, portefeuille) et `careerPrompts.ts` (négociation, valeur du profil, bilan de carrière, relance).
* **`AIChatWidget.tsx`** conserve sa signature et son export par défaut et délègue le rendu à `frontend/src/components/Chat/widget/` (`ChatToolbar`, `ChatMessageList`, `ChatInputArea`) ainsi que la logique de pièces jointes (`useChatAttachments`) et la construction des suggestions/contexte (`chatSuggestions.ts`).
* **`App.tsx`** conserve son export par défaut, l'ordre et les dépendances de ses effets ainsi que le chargement paresseux de `PdfStudio` (`PdfStudioPane.tsx` avec `React.lazy`) ; la coquille, la navigation desktop/mobile et le câblage des modales sont délégués à `frontend/src/components/AppShell/` (`AppHeader`, `AppMobileNav`, `AppModals`, `navItems.ts`) et les données de synchronisation/auto-sauvegarde à `frontend/src/hooks/useResumeSync.ts` (+ `useAppTheme.ts` pour le thème).
* **Séparation Vue / Logique :** découpage purement structurel, sans modification de comportement, de texte de prompt, de rendu DOM, de contrat de données ni d'API publique.

### Centralisation i18n des composants (Lot 9a)

* **Dictionnaire unique :** les chaînes FR/EN des composants `Form/**`, `Auth/**`, `AppShell/**` et `Common/**` vivent exclusivement dans `frontend/src/i18n/translations.ts` (sous-espaces `form.resumeForm`, `form.versionManager`, `form.settings`, `form.importModal`, `form.aiRewrite`, `form.aiGlobalOptimize`, `form.sections`, `appShell`, `auth`, `common`), accédées via `getTranslation(language)`.
* **Parité FR/EN garantie à la compilation :** le bloc `en` est déclaré `as const`, élargi en `TranslationShape` via `DeepWiden`, et le bloc `fr` est typé `TranslationShape` ; toute clé manquante ou excédente d'un côté fait échouer `tsc`.
* **Portée :** les utils de prompts IA (`aiContext/`, `aiChatService`, `dossierMarkdownParser`) conservent leur sélection de langue de prompt, et les lots 9b/9c couvrent Tracker/Billing puis Preview/Chat.

### Centralisation i18n des composants (Lot 9b)

* **Dictionnaire unique :** les chaînes FR/EN des composants `Tracker/**` et `Billing/**` vivent exclusivement dans `frontend/src/i18n/translations.ts` (sous-espaces `tracker`, `trackerDetail`, `billing`, `admin`), accédées via `getTranslation(language)` (ou dérivé de `isFrench` pour les composants dont la prop publique reste un booléen).
* **Parité FR/EN garantie à la compilation :** le bloc `fr` est typé `TranslationShape` (élargi depuis `enTranslations` `as const` via `DeepWiden`), y compris pour les sous-objets `billing.featureReasons`, `billing.proBenefits` et `admin.featureLabels` ; toute clé manquante d'un côté fait échouer `tsc`.
* **Portée :** les signatures publiques, classes CSS, rôles/labels ARIA et textes rendus restent strictement identiques ; le lot 9c couvre Preview/Chat.

### Centralisation i18n des composants (Lot 9c)

* **Dictionnaire unique :** les chaînes FR/EN des composants `Preview/**` et `Chat/**` vivent exclusivement dans `frontend/src/i18n/translations.ts` (sous-espaces `preview.optimization`, `preview.pdfTemplate`, `preview.dossier`, `preview.coverLetter`, `preview.profileValue`, `pdfStudio.studio`, `pdfStudio.styleControls`, `chat.root`, `chat.toolbar`, `chat.messageList`, `chat.inputArea`, `chat.attachments`, `chat.suggestions`), accédées via `getTranslation(language)` ; le libellé générique `Total` du compteur Tracker vit dans `tracker.total`.
* **Parité FR/EN garantie à la compilation :** le bloc `fr` est typé `TranslationShape` (élargi depuis `enTranslations` `as const` via `DeepWiden`) ; toute clé manquante ou excédente d'un côté fait échouer `tsc`.
* **Templates PDF :** les libellés `@react-pdf/renderer` (`PDFTemplate`, `DossierCompetencesPDFTemplate`, `CoverLetterPDFTemplate`) consomment le même dictionnaire ; les textes rendus restent strictement identiques (accents, ponctuation, espaces et variables interpolées via `replace('{token}', valeur)`).
* **Portée :** les sélecteurs de langue résiduels (`'fr-FR' : 'en-US'` pour le formatage de date et `'fr' : 'en'` pour les prompts IA) restent inchangés car ils ne portent pas de chaîne d'interface ; les utils de prompts IA (`aiContext/`, `aiChat*`, `dossierMarkdownParser`) conservent leur sélection de langue.

### Export DOCX et TXT côté client (Lot 11)

* **Zéro dépendance ajoutée :** `frontend/src/utils/docxExport.ts` assemble une archive ZIP OpenXML minimale (`[Content_Types].xml`, `_rels/.rels`, `word/_rels/document.xml.rels`, `word/styles.xml`, `word/document.xml`) avec `fflate` (`zipSync`), déjà utilisé pour lire les `.docx` importés ; `plainTextExport.ts` produit le TXT UTF-8 structuré.
* **Fonctions pures et testables :** `escapeXml`, `parseInlineRuns`, `buildDocxDocumentXml`, `buildDocxEntries`, `buildDocxBytes`, `buildResumeExportFileName`, `buildResumePlainText`, `buildResumeTxtFileName` — aucun accès DOM, testables en environnement Node (`docxTxtExport.test.ts`).
* **Alignement sur le Studio PDF :** le contenu réutilise `filterResumeDataForPdf` (`pdfFilter.ts`) et le filtre `showInCv !== false` ; les libellés de sections proviennent de `getTranslation(language)` (`preview.pdfTemplate`, `preview.dossier`) et les libellés d'UI de `exportDoc.*`, préservant la parité FR/EN stricte.
* **UI :** `PdfStudio.tsx` déclenche le téléchargement via `Blob` + `URL.createObjectURL` avec état de chargement, toast succès/erreur et icônes `lucide` en `strokeWidth` 1.75 (`AppIcon`), visibles uniquement sur la vue CV.
