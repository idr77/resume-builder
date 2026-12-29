# Registre des Bugfixes & Non-Régression — ResumeBuilder

Ce document capitalise les bugs majeurs rencontrés et corrigés sur **ResumeBuilder** afin d'en conserver la cause racine et d'éviter toute régression future (humains et agents IA).

---

## Index des Correctifs

| ID | Date | Commit / Infra | Périmètre | Résumé |
| :--- | :---: | :---: | :---: | :--- |
| **BUG-01** | 2026-10-27 | `ec89e12` | Auth / Cloud | Erreur `Unexpected end of JSON input` à la création de compte + CVs non sauvegardés sur le cloud |
| **BUG-02** | 2026-10-27 | `69a4ba7` | Tracker | Désélection intempestive d'une étape d'entretien et auto-save prématuré pendant l'édition des notes |
| **BUG-03** | 2026-10-26 | `cf739fa` | Versions | Création de branches doublons en auto-save au chargement d'un CV verrouillé |
| **BUG-04** | 2026-10-26 | `4f3651e` / `84efd29` | ATS / IA | Échecs d'extraction des mots-clés IA et incohérence de calcul du score de matching |
| **BUG-05** | 2026-10-26 | `747b058` | UI / Dark Mode | Champs illisibles en mode sombre dans le simulateur salarial |
| **BUG-06** | 2026-10-28 | `3e5d4cd` | UI / Chat IA | Bulles de l'assistant IA illisibles en mode sombre (texte clair sur fond blanc) |
| **BUG-07** | 2026-12-08 | Infra VM | Déploiement | `502 Bad Gateway` sur `/resume-builder/` après redéploiement d'une autre application partageant le port 80 |
| **BUG-08** | 2026-12-10 | Frontend / Vercel | Mode Hybride | Faux positif `checkHealth()` sur hébergement statique SPA (Vercel renvoyait `index.html` en `200 OK` sur `/api/health`) |
| **BUG-09** | 2026-12-13 | Perf / Tracker | Tracker | Temps de chargement élevé des candidatures (N+1 JPA, over-fetching JSON/TEXT, absence de cache et double appel `checkHealth()`) |
| **BUG-10** | 2026-12-13 | Sécurité / Déploiement | Backend / Docker Compose | Secrets de sécurité publics par défaut et port PostgreSQL exposé |
| **BUG-11** | 2026-12-13 | Sécurité / Frontend | Dépendances npm | Vulnérabilités connues dans des dépendances transitive du build, dont une critique |
| **BUG-12** | 2026-12-14 | IA / Contexte CV & Tracker | Frontend (`aiContextBuilder`, `ApplicationDetail`, `AIChatWidget`, `OptimizationDashboard`) | Notes d'étapes d'entretien (et brouillons en cours de saisie) absentes des analyses IA, diagnostic ATS ignoré, divergences Cloud/Direct |
| **BUG-13** | 2026-12-14 | UI / Markdown | Frontend (`MarkdownRenderer.tsx`) | Tableaux Markdown affichés en texte brut dans les réponses IA |
| **BUG-14** | 2026-12-15 | Frontend / PWA | Installation App | Impossible d'installer l'application en PWA (absence de manifeste, d'icônes PNG et de service worker) |
| **BUG-15** | 2026-12-15 | Frontend / UI | `App.tsx` (Header responsive) | Chevauchement du logo/sélecteur de version et débordement de la barre utilitaire au redimensionnement (`sm`/`md`) |
| **BUG-16** | 2026-12-15 | CI / Docker Compose | `.github/workflows/ci.yml` | Échec de `docker compose --env-file .env.example config --quiet` sur GitHub Actions (variables secrètes requises vides dans `.env.example`) |
| **BUG-17** | 2026-12-15 | UI / Markdown | Frontend (`MarkdownRenderer.tsx`) | Séparateurs horizontaux (`---`) et italique (`*text*`) affichés en texte brut dans les réponses IA |
| **BUG-18** | 2026-12-15 | Import DC | Frontend (`dossierMarkdownParser.ts`) | Sous-missions en gras non détectées et `Experience.description` écrasée lors de la fusion DC |
| **BUG-19** | 2026-12-15 | Import DC / CV | Frontend (`ResumeForm.tsx`, `types/resume.ts`) | Pollution de `skills` du CV par les compétences DC et absence de déduplication / annulation persistante |
| **BUG-20** | 2026-12-15 | Import DC | Frontend (`dossierMarkdownParser.ts`) | Duplication expériences/formations et inversion `Entreprise — Rôle` / `Rôle — Entreprise` |
| **BUG-21** | 2026-12-15 | Import DC | Frontend (`dossierMarkdownParser.ts`) | Missions en puces avec titre en gras en ligne non découpées en tâches |
| **BUG-22** | 2026-12-15 | Import IA / DC PDF | Frontend (`aiDocumentImportService.ts`, `ImportModal.tsx`, `ResumeForm.tsx`, `DossierCompetencesPDFTemplate.tsx`) | Remplacement de l'import MVP et du parsing DC regex par un import unifié CV/DC par IA, champ renommé en « Contexte », et pas de copie de `exp.description` dans le PDF DC si des missions existent |
| **BUG-23** | 2026-12-15 | `1c700a1` | UI / Chat IA (`AIChatWidget.tsx`) | Race condition lors du changement de conversation pendant une réponse IA |
| **BUG-24** | 2026-12-18 | `#7` | Sync Cloud / Local | Perte silencieuse des modifications locales (versions et candidatures) à la connexion et écrasement sans contrôle de révision |
| **BUG-25** | 2026-12-18 | Tests frontend | Environnement Node 26 / Vitest | `localStorage` expérimental non initialisé masquant celui de jsdom et faisant échouer les tests composants |
| **BUG-26** | 2026-12-18 | `db59dbf` | Déploiement / Auth (CORS + Nginx) | `Invalid CORS request` à la connexion derrière Nginx/reverse-proxy et en dev via `127.0.0.1` |
| **BUG-27** | 2026-12-18 | `f470099` / `fc31705` | Frontend / Données CV | Données de démo « Jane Doe » codées en dur comme état initial et injectées dans les nouveaux comptes ; remplacées par un état vide et un mode démo opt-in |
| **BUG-28** | 2026-12-18 | `814baaa` / [#32](https://github.com/idr77/resume-builder/issues/32) | UI / Dark Mode (`index.css`) | Champ e-mail (et autres champs) restant sur fond blanc en thème sombre lors de l'autofill navigateur |
| **BUG-29** | 2026-12-27 | `26d4bc5` / [#33](https://github.com/idr77/resume-builder/issues/33) | Sécurité / Studio PDF (`nginx.conf`, `vercel.json`) | Aperçu PDF bloqué dans Chrome (`Ce contenu est bloqué`) faute de directive CSP `frame-src 'self' blob:` pour l'iframe `<PDFViewer>` |
| **BUG-30** | 2026-12-29 | `(en cours)` | Studio PDF (`cvPagination.ts`, `PDFTemplate.tsx`, `PdfStudio.tsx`) | Compteur de pages affichant 3 pages pour un CV réel de 2 pages (estimation gonflée par les missions/tâches DC non affichées dans le CV + repli silencieux quand le worker `pdfjs-dist` échoue) |

---

## Détail des Post-Mortems

### BUG-30 — Compteur de pages du CV surévalué (3 pages au lieu de 2)
* **Symptôme :** dans le Studio PDF (`PdfStudio.tsx`), le badge indiquait `3 pages` alors que le CV PDF généré et affiché ne comportait que `2 pages`.
* **Causes racines :**
  1. `estimateCvPageCount` (`frontend/src/utils/cvPagination.ts`) comptabilisait les champs `exp.missions`, `mission.tasks` et `task.subtasks`, qui ne sont rendus **que** dans le Dossier de compétences (`DossierCompetencesPDFTemplate.tsx`) et jamais dans le CV (`PDFTemplate.tsx`).
  2. `countPdfPagesInBlob` dépendait exclusivement du Web Worker `pdfjs-dist` (`pdf.worker.min.mjs`) et d'un rendu concurrent `pdf(memoizedPdfDocument).toBlob()`. En cas d'échec ou de course avec `<PDFViewer>`, `PdfStudio.tsx` retombait silencieusement sur l'estimation gonflée.
* **Correctif :**
  1. Ajout d'un parseur binaire synchrone sans worker `countPdfPagesInBytes(bytes)` (neutralisation des flux `stream ... endstream`, lecture de `/Count` sur les dictionnaires `/Type /Pages` dans les deux ordres, repli sur le comptage des feuilles `/Type /Page`), utilisé en priorité dans `countPdfPagesInBlob` avant tout repli `pdfjs-dist`.
  2. Transmission d'un callback stable `onRender` de `PDFTemplate.tsx` vers `<Document>` afin que `PdfStudio.tsx` compte directement le `blob` réellement rendu par `<PDFViewer>` (sans double rendu dans le cas nominal, avec repli différé si `onRender` n'a pas encore compté ce document).
  3. Alignement de `estimateCvPageCount` sur les seuls champs effectivement affichés dans `PDFTemplate.tsx` (suppression de `missions` / `tasks` / `subtasks`).
* **Garde-fou de non-régression :** tests ajoutés dans `frontend/src/utils/__tests__/cvLayout.test.ts` (arbres `/Pages` imbriqués, ordre inversé, repli `/Type /Page`, immunité aux flux `stream`, exclusion des champs DC-only et `showInCv: false`, propagation `onRender`).

### BUG-01 — Échec de création de compte (`Unexpected end of JSON input`) & synchro Cloud
* **Symptôme :** Impossible de créer un compte sur la VM déployée ; les CVs n'étaient pas sauvegardés dans PostgreSQL.
* **Cause racine :** Réponses HTTP vides ou mal routées derrière le préfixe `/resume-builder/api/` et absence d'écran d'authentification prioritaire lorsque le backend était détecté.
* **Correctif (`ec89e12`) :** Ajout de `CloudLoginPage.tsx` déclenchée automatiquement sur détection `apiService.checkHealth()`, correction du routage Nginx `/resume-builder/api/` et sécurisation du parsing JSON côté `apiService.ts`.
* **Garde-fou :** Toujours vérifier `response.ok` et la présence d'un corps JSON avant `response.json()` ; tester `/resume-builder/api/health` après chaque déploiement.

### BUG-02 — Désélection d'étape d'entretien pendant l'édition des notes
* **Symptôme :** En saisissant des notes dans une étape d'entretien (`ApplicationDetail.tsx`), l'auto-save rafraîchissait l'état parent et désélectionnait l'étape active.
* **Cause racine :** L'enregistrement automatique déclenchait une mise à jour immédiate de l'objet `selectedApplication` réinitialisant la sélection locale de l'étape.
* **Correctif (`69a4ba7`) :** Stabilisation de l'état d'édition locale de l'étape sélectionnée et sauvegarde contrôlée sans perte de focus ni désélection.
* **Garde-fou :** Ne jamais réinitialiser l'ID d'étape active dans un `useEffect` dépendant de `application` lorsque l'ID existe toujours dans la liste mise à jour.

### BUG-03 — Doublons de branches au chargement d'un CV verrouillé
* **Symptôme :** Charger une version verrouillée (`isLocked: true`) déclenchait immédiatement la logique d'auto-branching et créait une copie inutile.
* **Cause racine :** Le chargement mettait à jour `resumeData`, ce qui était interprété comme une modification utilisateur sur une version verrouillée.
* **Correctif (`cf739fa`) :** Distinction explicite entre chargement de version et édition utilisateur avant déclenchement du branchement automatique.

### BUG-04 — Extraction de mots-clés IA trop bruitée & score ATS incohérent
* **Symptôme :** Le score ATS pénalisait le candidat sur des mots génériques ou ignorait des synonymes techniques évidents.
* **Cause racine :** Prompts IA trop larges + comparaison de chaînes exacte sans dictionnaire de synonymes.
* **Correctif (`4f3651e`, `708a59a`, `84efd29`, `ead6d5b`) :** Prompts recentrés sur les compétences cœur de haut niveau, score piloté exclusivement par les mots-clés IA, et déduplication par synonymes via `itSkillsDictionary.ts` + tests unitaires `atsOptimizer.test.ts`.

### BUG-05 & BUG-06 — Contraste Dark Mode cassé (Simulateur & Bulle Chat IA)
* **Symptôme :** En thème sombre, certains champs du simulateur salarial puis la bulle de réponse de l'assistant IA affichaient du texte clair sur fond blanc.
* **Cause racine :** Utilisation de classes Tailwind v4 non définies par défaut (`dark:bg-gray-850`, `dark:hover:bg-gray-750`) ignorées silencieusement à la compilation, laissant `bg-white` actif en mode sombre.
* **Correctif (`747b058`, `3e5d4cd`) :**
  * Remplacement par des classes standard contrastées (`bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100`).
  * Déclaration explicite des tokens `--color-gray-750`, `--color-gray-850`, `--color-gray-950` dans `@theme` (`frontend/src/index.css`).
  * Contraste renforcé dans `MarkdownRenderer.tsx`.
* **Garde-fou :** Règle obligatoire dans `GEMINI.md` et `AGENTS.md` : vérifier chaque nouveau composant en mode clair **et** sombre.

### BUG-07 — `502 Bad Gateway` sur `/resume-builder/` (couplage port 80)
* **Symptôme :** L'accès à `/resume-builder/` retournait `502 Bad Gateway` (`ats_frontend could not be resolved`).
* **Cause racine :** Un autre conteneur applicatif occupait le port 80 et faisait office de reverse proxy pour `/resume-builder/` ; sa mise à jour avait écrasé son `docker-compose.yml` et coupé le lien avec `ats_network`.
* **Correctif (Infra VM — 2026-12-08) :**
  * Mise en place d'un reverse proxy Nginx **indépendant** (`~/reverse-proxy/`, conteneur `reverse-proxy`, port 80, `restart: unless-stopped`, résolution DNS dynamique Docker).
  * Découplage total : chaque application métier reste isolée sur son propre réseau Docker et son propre port interne.
* **Garde-fou :** Ne jamais coupler deux applications métier via un même conteneur applicatif ; tout routage port 80 passe exclusivement par `~/reverse-proxy/`.

### BUG-08 — Faux positif `checkHealth()` sur déploiement statique SPA (Vercel)
* **Symptôme :** Sur Vercel (front-end statique sans back-end), l'application détectait le mode Cloud comme `online` et affichait la page de connexion.
* **Cause racine :** La règle de rewrite SPA (`/(.*) → /index.html`) renvoyait HTTP `200 OK` avec du HTML sur `GET /api/health`, et `apiService.checkHealth()` vérifiait uniquement `response.status === 200`.
* **Correctif (`frontend/src/utils/apiService.ts` + `vercel.json`) :** Vérification stricte de l'en-tête `content-type: application/json` et du champ JSON `status === 'UP'`, plus ajout d'un `vercel.json` racine pointant vers `frontend/`.
* **Garde-fou :** Ne jamais considérer un simple `200 OK` comme preuve d'un endpoint API sur une SPA avec fallback `index.html`.

### BUG-09 — Temps de chargement élevé lors de la sélection des candidatures (Tracker)
* **Symptôme :** Délai notable avant l'affichage de la liste des candidatures à chaque ouverture de l'onglet `Candidatures` ou retour depuis une fiche détail, accompagné d'un flash `EmptyState`.
* **Cause racine :**
  1. Démontage/remontage systématique de `ApplicationTracker.tsx` sans cache mémoire + appel bloquant à `apiService.checkHealth()` (jusqu'à 1,5 s de timeout hors ligne) avant `fetchApplications()`.
  2. Problème N+1 Hibernate sur `JobApplicationRepository.findByUserId` (`interviewSteps` en `FetchType.EAGER` sans `JOIN FETCH` / `@EntityGraph`) et absence d'index SQL sur `applications(user_id)` et `interview_steps(application_id)`.
  3. Over-fetching de colonnes lourdes (`resumeDataUsed`, `skillsDossierText`, `jobDescription`, `coverLetterText`, `salaryEstimateAiResult`) non compressées sur la vue liste.
* **Correctif :**
  * Back-end : `@EntityGraph(attributePaths = "interviewSteps")` + `findByUserIdOrderByCreatedAtDesc`, migration Flyway `V3__add_applications_indexes.sql`, activation de `server.compression.enabled: true`, mode léger `GET /api/applications?summary=true` et chargement détaillé à la demande via `GET /api/applications/{id}`.
  * Front-end : suppression des appels `checkHealth()` redondants avant les requêtes authentifiées, cache mémoire dans `apiService.ts` (liste + détails), skeleton de chargement au lieu du flash `EmptyState`.
* **Garde-fou :** Toujours charger la liste Tracker via `summary=true` et vérifier avec `ApplicationControllerWebMvcTest` que les champs lourds restent omis du résumé.

### BUG-10 — Secrets de sécurité prévisibles et PostgreSQL accessible depuis le réseau
* **Symptôme :** Le dépôt et Compose fournissaient des mots de passe PostgreSQL, une clé JWT et une clé AES connues ; PostgreSQL était publié sur toutes les interfaces de l'hôte.
* **Cause racine :** Valeurs de repli de développement incluses dans la configuration applicative et variables de secrets non exigées par Compose.
* **Correctif :** Suppression des valeurs de repli, validation au démarrage des clés JWT/AES, injection obligatoire des secrets depuis `.env` et liaison du port PostgreSQL à `127.0.0.1`.
* **Garde-fou :** Générer des secrets uniques par environnement ; ne pas changer `AES_MASTER_KEY` sans migrer ou re-saisir les clés API existantes. La rotation du mot de passe doit tenir compte des volumes PostgreSQL existants, et la rotation JWT invalide les sessions actives.

### BUG-11 — Vulnérabilités dans l'arbre de dépendances npm frontend
* **Symptôme :** `npm audit` signalait 10 vulnérabilités (1 critique, 9 modérées), toutes transitives, notamment dans `cross-spawn`, `minimatch` et les dépendances de Vitest/typescript-eslint.
* **Cause racine :** Le lockfile retenait des versions vulnérables de dépendances de développement.
* **Correctif :** `npm audit fix` a actualisé uniquement `frontend/package-lock.json` dans les plages déjà définies par `package.json`.
* **Garde-fou :** `npm audit` et `npm audit --omit=dev` ne signalent plus de vulnérabilité ; les tests frontend et le build de production passent.

### BUG-12 — Contexte IA incomplet sur les boutons d'analyse et divergences Cloud/Direct (`US-T09`, `US-F27`–`US-F29`)
* **Symptôme :** L'estimateur salarial/TJM, la préparation d'entretien, le générateur de lettre de motivation, le chat IA flottant et l'audit ATS IA manquaient d'informations pourtant présentes dans l'application (notes des étapes d'entretien, notes en cours de saisie avant le debounce de 1,5 s, diagnostic ATS calculé, snapshot `resumeDataUsed`, langues, centres d'intérêt, années d'expérience estimées) ; de plus, les prompts Cloud et Direct divergeaient sur la lettre de motivation (en-têtes dupliqués) et la préparation d'entretien.
* **Cause racine :**
  1. Les prompts étaient assemblés de manière isolée et dupliquée dans `ApplicationDetail.tsx`, `OptimizationDashboard.tsx`, `aiChatService.ts`, `ResumeForm.tsx` et `geminiApiService.ts`.
  2. `ApplicationDetail.tsx` lisait les étapes déjà enregistrées sans fusionner le brouillon `notesText` de l'étape active (`mergeLiveStepNotes`).
  3. `OptimizationDashboard.tsx` ne consultait que `localStorage` et n'injectait pas `OptimizationResult` (`matchScore`, mots-clés trouvés/manquants), tandis que `cleanResumeForAiPrompt` ne retirait pas `personalInfo.photoUrl` (base64).
* **Correctif :**
  * Centralisation dans `frontend/src/utils/aiContextBuilder.ts` (`estimateYearsOfExperience`, `cleanResumeForAiPrompt`, `formatCandidateProfileBlock`, `formatAtsDiagnosticSummary`, `formatInterviewStepsTimeline`, `mergeLiveStepNotes`, `resolveMatchingApplicationForJob` Cloud + Local, et builders unifiés `buildCoverLetterPrompt`, `buildInterviewPrepPrompt`, `buildSalaryEstimatePrompt`, `buildAtsAdvisorPrompt`, `buildExtractKeywordsPrompt`).
  * Branchement dans `aiChatService.ts`, `AIChatWidget.tsx`, `ApplicationDetail.tsx`, `OptimizationDashboard.tsx`, `ResumeForm.tsx`, `AIRewriteModal.tsx`, `AIGlobalOptimizeModal.tsx`, `geminiApiService.ts` et `App.tsx`.
* **Garde-fou :** 35 nouveaux tests Vitest ajoutés dans `aiContextBuilder.test.ts` (23), `aiChatService.test.ts` (+4), `tracker.test.ts` (+4) et `atsAndPdfStudio.test.ts` (+4) ; `BUG-02` (stabilité `activeStepId`) et `CoverLetterPDFTemplate.tsx` strictement préservés.

### BUG-13 — Tableaux Markdown affichés en texte brut dans `MarkdownRenderer.tsx`
* **Symptôme :** Les tableaux Markdown générés par l'assistant IA (`| Col 1 | Col 2 |` + ligne séparatrice `| :--- | :--- |`) étaient rendus ligne par ligne comme de simples paragraphes `<p>` en texte brut.
* **Cause racine :** `MarkdownRenderer.tsx` traitait le texte exclusivement ligne par ligne (`lines.map(...)`) sans regrouper les blocs multi-lignes de type tableau GFM.
* **Correctif :** Détection des en-têtes et lignes séparatrices Markdown dans `MarkdownRenderer.tsx` (`isTableRow`, `isTableSeparator`, `parseTableRow`, `parseTableAlignments`), rendu en `<table>` HTML responsive (`overflow-x-auto`) avec alignement des colonnes, styles clair/sombre contrastés et support du formatage inline (`**gras**`, `` `code` ``) dans les cellules.
* **Garde-fou :** Tests Vitest et build TypeScript/Vite vérifiés après modification.

### BUG-14 — Impossible d'installer l'application comme une PWA
* **Symptôme :** Le navigateur ne proposait pas l'installation de ResumeBuilder en tant qu'application (PWA) sur desktop ou mobile.
* **Cause racine :** Absence de fichier `manifest.webmanifest`, d'icônes PNG aux formats requis (`192x192` et `512x512`), de balises `<link rel="manifest">` / `<meta name="theme-color">` dans `frontend/index.html`, et de service worker enregistré.
* **Correctif :** Ajout de `frontend/public/manifest.webmanifest`, génération des icônes `pwa-192x192.png` et `pwa-512x512.png`, ajout d'un service worker network-first (`frontend/public/sw.js`) ignorant les routes `/api/`, référencement dans `frontend/index.html` et enregistrement au chargement dans `frontend/src/main.tsx`.
* **Garde-fou :** Vérifier la présence de `manifest.webmanifest`, `sw.js` et des icônes PNG dans `frontend/dist/` après `npm run build` ; tester l'installabilité PWA sous `/resume-builder/` et `/`.

### BUG-15 — Chevauchement et débordement du header responsive (`App.tsx`)
* **Symptôme :** Aux largeurs intermédiaires (`sm`/`md`), le logo, le sélecteur de version et la barre utilitaire pouvaient se chevaucher ou déborder.
* **Cause racine :** Contraintes de largeur et regroupement responsive insuffisants dans l'en-tête.
* **Correctif :** Réorganisation responsive du header (`App.tsx`, puis `AppHeader.tsx`) avec allègement de la barre mobile.
* **Garde-fou :** Vérifier le header sur mobile, `sm`, `md` et desktop après toute modification de navigation.

### BUG-16 — Échec de la validation Docker Compose sur GitHub Actions
* **Symptôme :** Le job `Docker Compose Validation` de `.github/workflows/ci.yml` échouait systématiquement avec `error while interpolating services.postgres.environment.POSTGRES_PASSWORD: required variable SPRING_DATASOURCE_PASSWORD is missing a value: Set SPRING_DATASOURCE_PASSWORD in .env`.
* **Cause racine :** `docker-compose.yml` impose la présence non vide (`:?`) de `SPRING_DATASOURCE_PASSWORD`, `APP_JWT_SECRET` et `AES_MASTER_KEY`, alors que `.env.example` les laisse volontairement vides pour ne pas contenir de secrets.
* **Correctif :** Ajout d'un bloc `env:` dans l'étape `Validate docker-compose.yml with .env.example` de `.github/workflows/ci.yml` fournissant des valeurs factices de CI (`ci-dummy-password`, `ci-dummy-jwt-secret`, `ci-dummy-aes-key`) afin de valider la syntaxe sans exposer de secrets dans `.env.example` ni relâcher la contrainte `:?` de `docker-compose.yml`.
* **Garde-fou :** Tester localement `SPRING_DATASOURCE_PASSWORD=ci-dummy-password APP_JWT_SECRET=ci-dummy-jwt-secret AES_MASTER_KEY=ci-dummy-aes-key docker compose --env-file .env.example config --quiet` avant de pousser toute modification sur `docker-compose.yml` ou `.env.example`.

### BUG-17 — Séparateurs horizontaux (`---`) et italique (`*text*`) non rendus dans `MarkdownRenderer.tsx`
* **Symptôme :** Les lignes `---` (et `***` / `___`) ainsi que les segments en italique `*text*` générés par l'assistant IA étaient affichés en texte brut.
* **Cause racine :** `MarkdownRenderer.tsx` ne gérait pas les règles horizontales dans le parseur de blocs et `parseInlineStyles` ne découpait que `**gras**` et `` `code` ``.
* **Correctif :** Ajout de la détection `/^(-{3,}|\*{3,}|_{3,})$/` rendue en `<hr />` avec bordure contrastée clair/sombre, et extension de `parseInlineStyles` pour prendre en charge `*text*` en `<em className="italic">` sans interférer avec `**gras**` ni les astérisques entourés d'espaces.
* **Garde-fou :** Exécution de `npm test -- --run` (152 tests) et `npm run build` après modification.

### BUG-18 — Sous-missions en gras non détectées et `Experience.description` écrasée à l'import DC
* **Symptôme :** Lors de l'import d'un Dossier de compétences Markdown, les sous-missions en gras (`**Mission ...**`) étaient ignorées et `Experience.description` (concis CV) risquait d'être écrasé.
* **Cause racine :** `parseDossierMarkdown` / `mergeDossierIntoResume` ne distinguaient pas suffisamment les sous-missions en gras et ne protégeaient pas la description CV existante.
* **Correctif :** Détection des sous-missions en gras et préservation de `Experience.description` lors de la fusion DC (puis remplacé par l'import IA unifié dans `BUG-22`).
* **Garde-fou :** Tests unitaires `dossierMarkdownParser.test.ts`.

### BUG-19 — Pollution de `skills` du CV par les compétences DC
* **Symptôme :** Importer un Dossier de compétences encombrait le tableau `skills` du CV et ne permettait pas de dédupliquer ni d'annuler facilement.
* **Cause racine :** Absence de champ dédié aux compétences DC dans `ResumeData`.
* **Correctif :** Ajout de `ResumeData.dossierSkills`, déduplication floue des expériences/formations et bannière persistante « Annuler l'import » dans `ResumeForm.tsx`.
* **Garde-fou :** Garder strictement séparés `skills` (CV) et `dossierSkills` (DC).

### BUG-20 — Duplication des expériences/formations et mélange des missions lors de l'import d'un DC Markdown
* **Symptôme :** À l'import d'un Dossier de Compétences, les expériences existantes étaient dupliquées, les formations préfixées par l'année (`YYYY : ...`) étaient dupliquées, et certaines lignes de mission contenant des mots-clés de section cassaient le découpage.
* **Cause racine :**
  1. `parseExperienceHeading` supposait toujours l'ordre `Rôle — Entreprise`, inversant `company` et `role` pour les titres `ENTREPRISE — Rôle`.
  2. `isPlainSectionHeading` utilisait `classifySection` (correspondance par sous-chaîne), faisant basculer le parseur de section dès qu'une ligne courte contenait un mot-clé.
  3. Le préfixe `YYYY : ` des formations restait collé dans `degree`, empêchant la déduplication floue.
* **Correctif :**
  1. Détection intelligente `Entreprise — Rôle` vs `Rôle — Entreprise` dans `parseExperienceHeading` (`dossierMarkdownParser.ts`).
  2. Remplacement par `classifyExactPlainHeading` (correspondance exacte sur les titres connus) pour les titres sans `##`.
  3. Extraction du préfixe `YYYY : ` dans `endDate` pour les formations.
* **Garde-fou :** Test de non-régression anonymisé dans `frontend/src/utils/__tests__/dossierMarkdownParser.test.ts`.

### BUG-21 — Missions en puces avec titre en gras en ligne (`* **Titre** (outils) : tâche 1, tâche 2`) non découpées
* **Symptôme :** Lorsque les missions d'une expérience sont écrites sous forme de puces commençant par un titre en gras suivi de tâches séparées par des virgules (`* **Titre** (outils) : tâche 1, tâche 2`), tout restait dans la description globale au lieu d'être découpé en missions et tâches.
* **Cause racine :** `isStandaloneBoldHeading` n'acceptait pas de texte après `:` sur la même ligne.
* **Correctif :** Ajout de `splitTopLevelTasks` (découpage sur `,` et `;` hors parenthèses), détection des lignes `* **Titre** (outils/période) : ...` dans `parseDossierMarkdown`, et bascule de `Points clés : ...` vers le contexte de l'expérience.
* **Garde-fou :** Test unitaire anonymisé dans `frontend/src/utils/__tests__/dossierMarkdownParser.test.ts`.

### BUG-22 — Remplacement du parsing code fragile (MVP & DC) par un import unifié CV/DC par IA + correction Contexte DC PDF
* **Symptôme :**
  1. Le parsing par expressions régulières des Dossiers de Compétences (`ImportDossierModal` / `dossierMarkdownParser`) et l'import rapide heuristique (`MVP`) échouaient sur des documents réels hétérogènes (PDF, Word, Markdown, texte libre).
  2. Dans le PDF du Dossier de Compétences (`DossierCompetencesPDFTemplate.tsx`), lorsque le champ `detailedDescription` était vide mais que des `missions` détaillées existaient, le PDF copiait inutilement la description concise du CV (`exp.description`). De plus, le libellé « Description détaillée » prêtait à confusion avec les missions.
* **Cause racine :**
  1. Impossibilité de couvrir tous les formats de CV et DC avec des heuristiques statiques.
  2. Fallback `exp.detailedDescription || exp.description` sans vérifier `exp.missions?.length`.
* **Correctif :**
  1. Création de `aiDocumentImportService.ts` (extraction texte `.pdf`, `.docx`, `.md`, `.txt`, `.json` + structuration JSON via LLM Cloud `proxyLlm` ou Gemini BYOK + fusion non destructive ou remplacement complet).
  2. Unification de `ImportModal.tsx` (remplaçant à la fois l'ancien import MVP et `ImportDossierModal.tsx`) dans `App.tsx` et `ResumeForm.tsx`.
  3. Renommage du champ `detailedDescription` en « Contexte (Dossier de compétences) » dans `ResumeForm.tsx`, et suppression de la copie de `exp.description` dans `DossierCompetencesPDFTemplate.tsx` dès lors que des `missions` détaillées sont renseignées.
* **Garde-fou :** Suite de tests Vitest (`aiDocumentImportService.test.ts`, `modalSystem.test.ts` — 171 tests) et build TypeScript + Vite vérifiés.

### BUG-23 — Perte et mélange de messages dans le Chat IA lors du changement de conversation
* **Symptôme :** Lorsqu'un utilisateur change de conversation (ou clique sur « Nouvelle conversation ») pendant que l'IA est en train de répondre, la réponse de l'ancienne conversation écrase les messages de la nouvelle conversation à l'écran, et les messages peuvent être sauvegardés dans la mauvaise session ou perdus.
* **Cause racine :** `handleSendMessage` dans `AIChatWidget.tsx` capturait `messages` et lisait `activeSessionId` depuis une closure React obsolète après `await sendAiChatMessage(...)`, puis appelait `setMessages([...newHistory, assistantMsg])` sans vérifier si l'utilisateur avait changé de session entre-temps. De plus, `handleSelectSession` ne vérifiait pas si une sélection plus récente avait eu lieu avant de résoudre `getChatMessages`, et l'état `loading` était global au widget plutôt que par session.
* **Correctif :**
  * Ajout de `activeSessionIdRef` synchronisé immédiatement lors de toute sélection/création de session.
  * Isolation des requêtes en vol par `targetSessionId` : création de la session cloud avant l'appel IA si nécessaire, persistance immédiate du message utilisateur, et mise à jour de `messages` / `error` uniquement si `activeSessionIdRef.current === targetSessionId`.
  * Remplacement de `loading` global par `loadingSessions` indexé par session (`sessionId ?? '__local__'`).
  * Garde sur `handleSelectSession` pour ignorer les réponses réseau obsolètes.
* **Garde-fou :** Toujours lier les opérations asynchrones d'une conversation à son `targetSessionId` capturé au départ et comparer à `activeSessionIdRef.current` avant toute mutation d'état UI.

### BUG-24 — Perte silencieuse des modifications locales à la connexion et écrasement sans contrôle de révision
* **Symptôme :** Après une session hors-ligne (CV modifié ou créé, candidature ajoutée), la reconnexion au cloud rechargeait les versions serveur et ignorait les versions/modifications locales non poussées. En parallèle, `POST /api/resumes/versions` et `/api/resumes/sync` écrasaient une version cloud par nom (dernier écrivain gagnant), sans comparer révision ni date.
* **Cause racine :** `initializeData` (App.tsx) ne chargeait `ats_resumes_history` que lorsque le cloud était vide ; aucun marqueur de modification en attente n'était persisté, aucun flush n'existait sur `window.online`/health-check, les candidatures locales absentes du cloud n'étaient pas fusionnées, et le back-end ne disposait d'aucune révision optimiste sur `resume_versions`.
* **Correctif :** Migration `V12__resume_version_revision.sql` (`revision` + `updated_at`, rétrocompatible), incrément de révision et contrôle `baseRevision` avec `409 VERSION_CONFLICT` + version serveur, `/sync` refusant d'écraser une version cloud plus récente, helpers purs `syncHelpers.ts` (décision de fusion, plan de merge, résumé de différences, file d'attente persistée), fusion au démarrage des versions et candidatures, flush automatique sur `online`/health-check, indicateur d'état et bannière bilingue de résolution de conflit (locale vs cloud).
* **Garde-fou :** Tests JUnit/MockMvc (`ResumeControllerWebMvcTest` : 409 révision périmée, succès révision courante, `/sync` ne remplace pas une version cloud plus récente) et Vitest (`syncConflict.test.ts` : décisions de fusion, résumé de différences, retry/409 avec fetch mocké).

### BUG-25 — `localStorage` indisponible sous Node 26 dans les tests jsdom
* **Symptôme :** avec Node 26, les tests Vitest en environnement `jsdom` échouaient sur `TypeError: Cannot read properties of undefined (reading 'clear')` ; Node expose un accesseur global expérimental `localStorage` qui retourne `undefined` sans `--localstorage-file` et masque l'implémentation jsdom.
* **Cause racine :** dépendance à l'implémentation `localStorage` fournie par jsdom, court-circuitée par le global Node 26.
* **Correctif :** ajout dans `frontend/src/test/setup.ts` d'un repli `Storage` en mémoire installé **uniquement** lorsque `localStorage` n'est pas utilisable (`getItem` absent), sans impact sur Node 22 (CI) ni sur les tests qui stubent déjà `localStorage`.
* **Garde-fou :** `cd frontend && npm test -- --run` passe sans variable d'environnement additionnelle (565 tests).

### BUG-26 — `Invalid CORS request` à la connexion derrière Nginx/reverse-proxy et via `127.0.0.1`
* **Symptôme :** Le healthcheck et l'affichage de l'écran de connexion fonctionnaient, mais `POST /api/auth/login` échouait avec HTTP 403 `Invalid CORS request`.
* **Cause racine :**
  1. `frontend/nginx.conf` transmettait `Host $host` (sans le port publié, ex. `:3081`) et réécrivait `X-Forwarded-Proto` avec `$scheme` (perdant le `https` d'un reverse-proxy amont terminant TLS). Spring Security voyait donc un `Origin` différent de l'URL de la requête et classait le POST same-origin comme une requête CORS vers une origine non autorisée (le GET `/api/health` n'envoyant pas d'en-tête `Origin`, il passait).
  2. Le back-end n'exploitait pas les en-têtes `X-Forwarded-*` (`server.forward-headers-strategy` absent).
  3. Les origines `http://127.0.0.1:5173` / `http://127.0.0.1:3081` n'étaient pas dans les origines par défaut et ne correspondaient pas lorsque l'application était ouverte via l'IP loopback.
* **Correctif :**
  * `frontend/nginx.conf` : `Host $http_host`, ajout de `X-Forwarded-Host $http_host`, et conservation du protocole amont via `map $http_x_forwarded_proto $forwarded_proto` (fallback `$scheme`).
  * `backend/.../application.yml` : `server.forward-headers-strategy: framework`.
  * `SecurityConfig.java` / `application.yml` / `docker-compose.yml` / `.env.example` : origines locales `localhost` et `127.0.0.1` (ports 5173 et 3081) + normalisation des slashs finaux dans `APP_CORS_ALLOWED_ORIGINS`.
* **Garde-fou :** Tests MockMvc dans `HealthAndAuthWebMvcTest` (preflight autorisé pour les 4 origines locales, origine inconnue refusée en 403, login same-origin HTTP→HTTPS derrière proxy accepté et non rejeté en CORS).

### BUG-27 — Données de démo « Jane Doe » injectées par défaut dans les CV (déploiement, nouveaux comptes, hors-ligne)
* **Symptôme :** À la création d'un compte, au redéploiement ou en mode hors-ligne sans données, le CV affichait le profil de démonstration codé en dur (`Jane Doe`, expériences, formations, compétences d'exemple) ; l'utilisateur devait supprimer chaque entrée manuellement avant de saisir son vrai CV. La première version cloud créée pour un compte vide enregistrait aussi ces données de démo.
* **Cause racine :** `initialResumeState` (`frontend/src/types/resume.ts`) contenait le jeu de données de démo et était utilisé comme état initial de l'application, comme fallback de traduction et comme contenu de la « Version Initiale » créée dans le cloud. Le mode hors-ligne et le gestionnaire de versions recréaient également une version initiale à partir de cet état, et seuls les profils correspondant exactement à `Jane Doe` + `jane.doe@example.com` étaient ignorés à la synchronisation.
* **Correctif :**
  * Séparation explicite dans `types/resume.ts` entre `emptyResumeState` (état initial vierge, alias `initialResumeState`) et `demoResumeState` (jeu d'exemple isolé), avec helpers purs dans `utils/demoData.ts` (`createEmptyResumeState`, `createDemoResumeState`, `isDemoResumeData`, `isEmptyResumeData`).
  * `initializeData` crée désormais une « Version Initiale » vide pour un nouveau compte, filtre les versions locales de démo/placeholder héritées pour ne jamais les restaurer ni les pousser vers le cloud, et supprime les versions cloud correspondant à l'ancien profil de démo même lorsqu'elles cohabitent avec de vraies versions ; `ats_default_cv_version_id` est purgé s'il pointait vers une démo. En cas de bascule hors-ligne pendant un déploiement, le fallback n'affiche que les vraies versions locales (ou un CV vide) et la reconnexion du backend recharge/fusionne automatiquement les versions cloud ; `autoSaveActive` n'écrit jamais de données vides ou de démo.
  * **Mode démo réversible :** bouton « Charger le CV de démonstration » dans `SettingsModal` et CTA sur un CV vide dans `ResumeForm`, bannière permanente « Mode démo actif » avec bouton « Quitter la démo ». Le CV/version réels sont mémorisés dans un snapshot et restaurés en un clic (ou l'état vide s'il n'y avait rien) ; l'auto-save est suspendu tant que la démo est active et un changement de compte/session abandonne proprement la démo.
* **Garde-fou :** Tests Vitest `utils/__tests__/demoData.test.ts` (état initial vide, clone/langue de la démo, détection placeholder/contenu, CTA et réglage démo) + suite frontend complète (`npm test -- --run`) et build TypeScript/Vite.

### BUG-28 — Champ e-mail blanc en thème sombre sur la page de Login
* **Symptôme :** En thème sombre, la saisie de l'adresse e-mail sur la page de Login laissait le champ avec un fond blanc, malgré les classes `bg-white dark:bg-gray-950` correctement appliquées.
* **Cause racine :** L'autofill du navigateur (Chrome/Edge/Safari) applique ses propres styles `:-webkit-autofill` (fond blanc/jaune et texte sombre) qui priment sur les classes Tailwind du champ, dès que le navigateur propose/remplit l'e-mail ou le mot de passe.
* **Correctif :** Ajout dans `frontend/src/index.css` (`@layer base`) de règles globales `input/textarea/select:-webkit-autofill` (et `:autofill` standard) utilisant un `box-shadow` interne et `-webkit-text-fill-color` avec les tokens dynamiques `--surface-subtle` et `--ink-primary`, respectant ainsi les thèmes clair et sombre.
* **Garde-fou :** Suite frontend (`npm test -- --run`, 570 tests) et build TypeScript/Vite validés.

### BUG-29 — Aperçu PDF bloqué (`Ce contenu est bloqué`) par la CSP
* **Symptôme :** Dans le Studio PDF, le panneau d'aperçu à droite affiche une icône cassée et le message Chrome *« Ce contenu est bloqué. Pour résoudre le problème, contactez le propriétaire du site. »* alors que le bouton « Télécharger le PDF » reste fonctionnel.
* **Cause racine :** La politique `Content-Security-Policy` ajoutée dans `frontend/nginx.conf` et `vercel.json` (Lot 1 sécurité / `US-T10`) autorisait `blob:` pour `script-src`, `img-src` et `worker-src`, mais omettait `frame-src` (et `child-src`). Les navigateurs retombaient donc sur `default-src 'self'`, bloquant l'`<iframe src="blob:...">` générée par `<PDFViewer>` de `@react-pdf/renderer`.
* **Correctif :** Ajout de `frame-src 'self' blob:; child-src 'self' blob:;` dans la directive `Content-Security-Policy` de `frontend/nginx.conf` et `vercel.json`.
* **Garde-fou :** Vérification manuelle de l'aperçu PDF (CV, Dossier de compétences, Lettre) après déploiement et validation CI `docker compose config --quiet`.
