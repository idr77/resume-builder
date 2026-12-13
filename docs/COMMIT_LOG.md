# Journal des Commits — ResumeBuilder

Ce fichier trace chronologiquement les commits significatifs du dépôt et leur rattachement aux **EPICs**, **User Stories** ([USER_STORIES.md](USER_STORIES.md)) et **Bugfixes** ([BUGFIXES.md](BUGFIXES.md)).

Conformément à [AGENTS.md](../AGENTS.md), ce journal est mis à jour **à chaque commit significatif**.

---

| Date | Commit | EPIC / US / Bug | Résumé |
| :--- | :--- | :---: | :--- |
| 2026-10-25 | `e9c4d15` | `EPIC-F3` / `US-F07` | Génération et stockage de lettres de motivation ciblées par candidature dans le Tracker |
| 2026-10-25 | `247f2e9` | `EPIC-F3` / `US-F06` | Ajout de l'export formaté OneNote dans le Tracker de candidatures |
| 2026-10-25 | `73c7307` | `EPIC-F1` / `US-F02` | Sélection d'une version de CV par défaut chargée au démarrage |
| 2026-10-25 | `6ee34bf` | `EPIC-F3` / `US-F06` | Conversion Markdown → HTML des notes pour compatibilité OneNote |
| 2026-10-25 | `069304c` | `EPIC-F1` / `US-F02` | Verrouillage de versions de CV (`isLocked`) et branchement automatique avec suffixe entreprise |
| 2026-10-26 | `1497ff1` | `EPIC-F3` / `US-F08` | Simulateur et estimateur salarial CDI & Freelance TJM IA + correction types `SavedVersion` |
| 2026-10-26 | `211a20c` | `EPIC-F3` / `US-F06` | Liaison du sélecteur de CV associé à une candidature + support de dissociation |
| 2026-10-26 | `747b058` | `BUG-05` | Correction du contraste Dark Mode dans le simulateur et ajout de la règle dans `GEMINI.md` |
| 2026-10-26 | `6aa4561` | `EPIC-F3` / `US-F08` | Utilisation de `generateAtsAdviceWithGemini` en fallback direct pour l'estimation salariale |
| 2026-10-26 | `5ad118a` | `EPIC-F3` / `US-F07` | Rendu dynamique des en-têtes candidat et de la date sur la lettre de motivation (interdiction des placeholders `[...]`) |
| 2026-10-26 | `84efd29` | `BUG-04` / `US-F02` | Correction du score ATS sur les compétences + renommage des versions sauvegardées |
| 2026-10-26 | `cf739fa` | `BUG-03` | Suppression de la création de branches doublons en auto-save au chargement d'un CV verrouillé |
| 2026-10-26 | `4f3651e` | `BUG-04` | Fiabilisation de l'extraction de mots-clés IA (compétences cœur) comme référence principale du matching |
| 2026-10-26 | `708a59a` | `BUG-04` | Raffinement de l'extraction de compétences depuis les expériences et consolidation des listes |
| 2026-10-26 | `ead6d5b` | `EPIC-F2` / `US-F04` | Matching ATS sensible aux synonymes (`itSkillsDictionary`) et score exclusivement piloté par l'IA |
| 2026-10-26 | `c265bb3` | `EPIC-F3` / `US-F07` | Raffinement du prompt de lettre de motivation (style naturel, pertinence stricte vis-à-vis de l'offre) |
| 2026-10-26 | `28da1f8` | `EPIC-F3` / `US-F07` | Template PDF classique épuré pour la lettre de motivation + génération body-only |
| 2026-10-27 | `ec89e12` | `EPIC-F5` / `BUG-01` | Page de connexion Cloud (`CloudLoginPage`), UI responsive mobile et déploiement Docker complet |
| 2026-10-27 | `69a4ba7` | `BUG-02` | Correction de la désélection d'étape d'entretien et de l'auto-save prématuré pendant l'édition de notes |
| 2026-10-27 | `3da0863` | `EPIC-F4` / `US-F09` | Ajout de la bulle de chat IA Carrière & Salaire (`AIChatWidget`, `aiChatService` + tests Vitest) |
| 2026-10-28 | `2148ccb` | `EPIC-F4` / `EPIC-T2` | Intégration des modèles Gemini récents (`3.5 Flash Lite`, `3.8 Flash`, `4 Argon`) avec sélecteur dynamique front & back |
| 2026-10-28 | `1fb4d6f` | `EPIC-F6` / `US-F13` | Refonte ergonomique desktop en 4 modes de travail, `VersionManager` en modale et `StyleControls` repliable |
| 2026-10-28 | `3e5d4cd` | `BUG-06` | Correction du contraste Dark Mode des bulles de chat IA et du rendu Markdown (`@theme` dans `src/index.css`) |
| 2026-10-29 | `8958ae0` | `EPIC-T4` | Migration du back-end vers **Spring Boot 4.1.2**, **Java 25** et **Hibernate ORM 7** (`open-in-view: false`) + mise à jour npm |
| 2026-11-12 | `e6913b0` | `EPIC-F4` / `US-F10` | Remplacement de `Gemini 3.8 Flash` par **`Gemini 4 Hydrogen`** comme modèle par défaut (front & back) |
| 2026-12-08 | *(Infra VM)* | `EPIC-T3` / `BUG-07` | Mise en place du reverse proxy Nginx indépendant (`~/reverse-proxy/`, port 80), découplage total des applications et vérification `unless-stopped` + auto-boot |
| 2026-12-09 | `70e2442` | `EPIC-T5` / `US-T01` | Structuration documentaire (`AGENTS.md`, `README.md`, `docs/*`, `.env.example`, `.gitignore`) et suppression de `backend/target/` de l'index Git |
| 2026-12-10 | `c137cfa` | `EPIC-T5` / `US-T02`→`US-T05` | Migrations Flyway (`V1__init_schema.sql`, `ddl-auto: validate`), 10 tests back-end (JUnit 5 / `@WebMvcTest` / Flyway H2), CI GitHub Actions (`.github/workflows/ci.yml`) et code-splitting `React.lazy` sur `PdfStudio` |
| 2026-12-10 | `0ee96eb` | `EPIC-T5` / Refactor Monorepo | Séparation claire `frontend/` et `backend/` à la racine (`git mv`), mise à jour `docker-compose.yml`, CI GitHub Actions, scripts de lancement et documentation |
| 2026-12-10 | `52ccf65` | `EPIC-T3` / CD Auto | Test job `deploy` self-hosted (retiré ensuite pour garder le dépôt public sans runner exposé) |
| 2026-12-10 | `c583bc4` | `BUG-08` / Vercel & CI | Vérification JSON stricte dans `apiService.checkHealth()`, `vercel.json` racine pour `frontend/` et retour à une CI publique propre sans runner self-hosted |
| 2026-12-11 | `7b82766` | `EPIC-F7` / `EPIC-T6` | Cadrage documentaire de la refonte visuelle & UX Premium en 3 phases (`FEATURES.md`, 12 stories atomiques dans `USER_STORIES.md`, `ADR-08` dans `ARCHITECTURE.md` et conventions UI/UX dans `AGENTS.md`) |
| 2026-12-11 | `765dc62` | `EPIC-F4` / `US-F09` | Édition multi-lignes auto-redimensionnable dans le chat IA (`AIChatWidget`, `Maj+Entrée` pour nouvelle ligne, garde IME) |
| 2026-12-13 | `4355ef8` | `EPIC-T6` / `US-T06` | Définition des design tokens Premium Tailwind CSS v4 dans `frontend/src/index.css` (surfaces clair/sombre, neutres contrastés, accent unique, typographie, rayons, espacements, transitions, `prefers-reduced-motion`) et nettoyage du CSS résiduel Vite dans `frontend/src/App.css` |
| 2026-12-13 | `abb9a28` | `EPIC-T6` / `US-T07` | Mise en place du système d'icônes unifié (`AppIcon` + `NavIcon` dans `frontend/src/components/Common/AppIcon.tsx`) imposant `strokeWidth={1.75}` par défaut, variante pleine réservée à l'onglet actif de navigation (`App.tsx` desktop & mobile) et 12 tests unitaires Vitest |
| 2026-12-13 | `3c936ca` | `EPIC-T6` / `US-T08` | Création des primitives UI transverses `Toast` (bouton « Annuler », file bornée et auto-fermeture), `EmptyState` et `ErrorState` dans `frontend/src/components/Common/`, ajout des clés i18n FR/EN (`translations.ts`) et 14 tests unitaires Vitest (`uiPrimitives.test.ts`) |
| 2026-12-13 | `7a26181` | `EPIC-F7` / `US-F14` | Refonte visuelle du shell applicatif et des barres de navigation desktop & mobile dans `frontend/src/App.tsx` (palette sobre adaptative clair/sombre, hiérarchie allégée, icônes unifiées `strokeWidth={1.75}` avec variante pleine réservée à l'onglet actif, préservation thème/langue/split preview) |
| 2026-12-13 | `cfe39ec` | `EPIC-F7` / `US-F15` | Harmonisation visuelle de l'éditeur de CV (`frontend/src/components/Form/ResumeForm.tsx`) : cartes de sections, champs, espacements, rayons et typographie alignés sur les tokens Phase 1, contraste explicite clair/sombre sur tous les inputs/textareas/boutons/aperçus et unification des icônes via `AppIcon` (`strokeWidth={1.75}`) |
| 2026-12-13 | `37afc25` | `EPIC-F7` / `US-F16` | Unification structurelle et visuelle des 5 modales (`Modal` dans `frontend/src/components/Common/Modal.tsx`, `VersionManager.tsx`, `SettingsModal.tsx`, `ImportModal.tsx`, `AIRewriteModal.tsx`, `AIGlobalOptimizeModal.tsx`) : en-tête fixe, corps scrollable, pied d'actions, backdrop, gestion clavier `Escape`/focus, contraste clair/sombre, icônes `AppIcon` (`strokeWidth={1.75}`) et 8 tests unitaires Vitest (`modalSystem.test.ts`) |
| 2026-12-13 | `5c3dc21` | `EPIC-F7` / `US-F17` | Épuration visuelle du Matching ATS et du Studio PDF (`OptimizationDashboard.tsx`, `PdfStudio.tsx`, `StyleControls.tsx`, `ResumeForm.tsx`, `App.tsx`) : zone Description de poste pleine largeur au-dessus du diagnostic, badges/score ATS sobres sans dégradés, aperçu droit par défaut sur Mon CV à l'ouverture de l'onglet ATS, lien direct vers la section Lettre de Motivation si aperçu vide, popover `StyleControls` aligné sur les tokens, préservation `@react-pdf/renderer` + lazy-loading et 5 tests Vitest (`atsAndPdfStudio.test.ts`) |
| 2026-12-13 | `a2deb6d` | `EPIC-F7` / `US-F18` | Harmonisation visuelle et ergonomique du Job Tracker et de la fiche Détail Candidature (`ApplicationTracker.tsx`, `ApplicationDetail.tsx`, `trackerHelpers.ts`) : grille responsive 2-3 colonnes, pastilles et liseré latéral par statut, barre de compteurs cliquables (*Total*, *En cours*, *Offres*, *Refusées*), menu d'action + suppression réversible par toast « Annuler » (avec suppression Cloud différée), modal de confirmation d'import JSON, timeline `InterviewStep`, lettre de motivation, export OneNote et simulateur salarial/TJM clarifiés en clair/sombre avec icônes `AppIcon` (`strokeWidth={1.75}`) et 8 tests Vitest (`tracker.test.ts`) |
| 2026-12-13 | `1919123` | `EPIC-F7` / `US-F19` | Alignement visuel Premium de l'Assistant Carrière IA (`AIChatWidget.tsx`), du rendu Markdown (`MarkdownRenderer.tsx`) et de la page de connexion Cloud (`CloudLoginPage.tsx`) : suppression des dégradés décoratifs, surfaces et contrastes clair/sombre unifiés, icônes `AppIcon` (`strokeWidth={1.75}`), confirmation inline sans `window.confirm`, préservation du contexte CV/offre, du sélecteur Gemini et du flux JWT/hors-ligne, plus 4 tests Vitest (`chatAndAuthUi.test.ts`) |
| 2026-12-13 | *(en cours)* | `EPIC-F7` / `US-F20` | Feedback immédiat, notifications globales réversibles (`ToastProvider` / `useScopedToast` avec bouton « Annuler » et `onCommit` différé Cloud/Local) et guidage vers l'étape suivante à travers `App.tsx`, `VersionManager.tsx`, `ApplicationTracker.tsx`, `ApplicationDetail.tsx`, `AIChatWidget.tsx`, `PdfStudio.tsx`, `OptimizationDashboard.tsx`, `ResumeForm.tsx` et `SettingsModal.tsx` (confirmations sauvegarde/duplication/copie/export/import/traduction, annulation restaurable des suppressions de version CV, candidature, étape d'entretien et vidage du chat, plus 4 nouveaux tests Vitest dans `uiPrimitives.test.ts`, `tracker.test.ts` et `aiChatService.test.ts`) |
