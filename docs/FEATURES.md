# Catalogue des Fonctionnalités — ResumeBuilder

Ce document recense l'ensemble des fonctionnalités livrées dans **ResumeBuilder** ainsi que leurs points d'entrée techniques dans le code source.

---

## 1. Modes de Travail Unifiés (Desktop & Mobile)
* **Point d'entrée :** [`frontend/src/App.tsx`](../frontend/src/App.tsx)
* **Fonctionnalités :**
  * Navigation unifiée en **4 modes** (barre supérieure sur desktop, barre inférieure ergonomique sur mobile) :
    1. **Éditeur CV (`editor`)** : saisie structurée avec bascule optionnelle *"Aperçu côte-à-côte / Pleine largeur"* sur grand écran (`>= xl`).
    2. **Matching ATS (`ats`)** : atelier d'analyse offre vs CV avec score temps réel et aperçu PDF latéral.
    3. **Aperçu & Export (`preview`)** : studio PDF plein écran (CV & Lettre de motivation) avec panneau `StyleControls` repliable (`🎨 Style & Design ▾`).
    4. **Candidatures (`tracker`)** : gestion complète du pipeline de candidatures et d'entretiens.
  * Support bilingue **Français / Anglais** (`frontend/src/i18n/translations.ts`) + traduction automatique complète du CV via IA.
  * **Sélecteur Mode Simplifié / Mode Avancé (`US-F26`, `frontend/src/utils/uiMode.ts`) :** état unique `uiMode: 'simple' | 'advanced'` persisté dans `localStorage` (`ats_ui_mode`) et accessible dans l'en-tête et les paramètres ; le Mode Simplifié recentre l'interface sur les parcours courants (actions CV essentielles, matching rapide ATS, export et suivi de base des candidatures) en masquant de manière non destructive les filtres complexes, métadonnées fines et réglages avancés (diagnostic ATS détaillé, simulateur salarial/OneNote/dossier, sélecteur de modèle/Mode Éco dans le chat), tandis que le Mode Avancé préserve l'intégralité des écrans avec bascule à chaud sans perte d'état.
  * Bascule **Thème Clair / Sombre** persistée (`localStorage`).

---

## 2. Éditeur de CV & Gestionnaire de Versions
* **Points d'entrée :** [`frontend/src/components/Form/ResumeForm.tsx`](../frontend/src/components/Form/ResumeForm.tsx), [`frontend/src/components/Form/VersionManager.tsx`](../frontend/src/components/Form/VersionManager.tsx), [`frontend/src/components/Form/ImportModal.tsx`](../frontend/src/components/Form/ImportModal.tsx)
* **Fonctionnalités :**
  * Édition contrôlée : informations personnelles, photo compressée (`imageCompressor.ts`), résumé professionnel, expériences, formations, compétences, langues, certifications et projets.
  * **Gestionnaire de Versions (Modal + Bannière compacte)** :
    * Sauvegarde, chargement, renommage, duplication et suppression de versions (local ou synchronisées PostgreSQL).
    * **Version par défaut** au démarrage (`ats_default_cv_version_id`).
    * **Verrouillage de version (`isLocked`)** : toute modification sur un CV verrouillé crée automatiquement une branche suffixée sans écraser l'original (et sans doublons à la charge).
  * Import / Export complet JSON (CV individuel ou sauvegarde globale de l'application).

---

## 3. Optimisation ATS & Moteur IA Multi-Fournisseurs (Gemini, OpenAI-compatible, Groq, Anthropic)
* **Points d'entrée :** [`frontend/src/utils/atsOptimizer.ts`](../frontend/src/utils/atsOptimizer.ts), [`frontend/src/utils/aiContextBuilder.ts`](../frontend/src/utils/aiContextBuilder.ts), [`frontend/src/utils/llmApiService.ts`](../frontend/src/utils/llmApiService.ts), [`frontend/src/utils/geminiApiService.ts`](../frontend/src/utils/geminiApiService.ts), [`frontend/src/components/Preview/OptimizationDashboard.tsx`](../frontend/src/components/Preview/OptimizationDashboard.tsx), [`frontend/src/components/Form/AIRewriteModal.tsx`](../frontend/src/components/Form/AIRewriteModal.tsx), [`frontend/src/components/Form/AIGlobalOptimizeModal.tsx`](../frontend/src/components/Form/AIGlobalOptimizeModal.tsx)
* **Fonctionnalités :**
  * **Import d'une offre d'emploi par URL (`US-F43`, Lot 10) :** dans l'onglet Matching ATS (`OptimizationDashboard.tsx`), un champ « Importer depuis une URL » + bouton appelle `POST /api/jobs/extract` (authentifié, mode Cloud) ; le serveur récupère la page sans CORS avec garde-fous SSRF (http/https uniquement, hôtes locaux/privés et metadata cloud refusés, résolution DNS contrôlée, redirections revalidées et limitées à 3, timeout 10 s, taille max 2 Mo, `text/html`/`text/plain` uniquement, rate-limit 10/min par utilisateur), extrait le texte lisible (retrait script/style/nav/footer/header/aside/form, préférence `main`/`article`, entités décodées, espaces normalisés) et détecte titre/entreprise/localisation (JSON-LD `JobPosting`, `og:title`, `h1`, `title`). La réponse `{ title, company?, location?, description, sourceUrl }` remplit `targetJobDescription` (et `targetJobTitle` si vide) via `onChange`, avec toast succès « Annuler » restaurant les valeurs précédentes ; en cas d'échec, `ErrorState` invite à coller le texte manuellement ; en mode local/hors-ligne, un message explique que l'import nécessite le mode Cloud. Erreurs JSON uniformes : 400 (URL invalide/cible interdite), 415 (contenu non supporté), 502 (échec/timeout), 429 (débit dépassé).
  * **Extraction IA des compétences clés** de l'offre d'emploi (filtrage des compétences cœur de haut niveau, déduplication par synonymes via `itSkillsDictionary.ts`, prompts unifiés Cloud/Direct).
  * **Score de matching ATS pondéré (`US-ATS-01`)** piloté par les mots-clés IA (*must-have* poids 2 / *nice-to-have* poids 1), avec normalisation des accents, tolérance aux pluriels/formes verbales et mise en évidence des compétences présentes / manquantes.
  * **Audit ATS IA enrichi (`US-F29`) :** exploite le diagnostic ATS déjà calculé (score, mots-clés trouvés/manquants, analyse du titre, verbes d'action, contacts), les années d'expérience estimées et la candidature associée résolue en mode Cloud (cache + hydratation détail) comme en mode Local (dossier de compétences, notes générales et notes d'étapes d'entretien), tout en retirant les données image `photoUrl` des payloads JSON envoyés au LLM.
  * **Réécriture IA ciblée & Optimisation globale contextualisées (`US-F29`) :** transmettent l'intitulé cible, la description de poste, le rôle/entreprise de l'expérience sélectionnée, les compétences actuelles et les mots-clés ATS manquants pour intégrer naturellement les mots-clés ciblés.
  * **Sélection multi-fournisseurs & modèles IA** ([`SettingsModal.tsx`](../frontend/src/components/Form/SettingsModal.tsx), `llmApiService.ts`) :
    * **Google Gemini** *(défaut)* : `gemini-4-hydrogen` *(Recommandé)*, `gemini-3.5-flash-lite` *(Ultra rapide)*, `gemini-4-argon` *(Avancé)*.
    * **OpenAI / Compatible** : `gpt-4o-mini`, `gpt-4o`, URL de base configurable (`openai_base_url`) pour tout endpoint Chat Completions.
    * **Groq** : `llama-3.3-70b-versatile`, `llama-3.1-8b-instant` (palier gratuit, adapté au fournisseur serveur des comptes Free).
    * **Anthropic Claude** : `claude-sonnet-4-5`, `claude-haiku-4-5`.
    * Support d'un identifiant de modèle personnalisé par fournisseur ; clés API et modèles stockés séparément en `localStorage` (rétrocompatible `gemini_api_key`/`gemini_model`) et synchronisés chiffrés côté Cloud.
    * Tous les outils IA (réécriture, optimisation globale, traduction, ATS, lettre, prépa entretien, chat, import de document) utilisent automatiquement le fournisseur sélectionné en appel direct BYOK comme via le proxy Cloud (`/api/llm/proxy`).

---

## 4. Studio PDF (CV, Dossier de Compétences & Lettre de Motivation)
* **Points d'entrée :** [`frontend/src/components/Preview/PdfStudio.tsx`](../frontend/src/components/Preview/PdfStudio.tsx), [`frontend/src/components/Preview/PDFTemplate.tsx`](../frontend/src/components/Preview/PDFTemplate.tsx), [`frontend/src/components/Preview/DossierCompetencesPDFTemplate.tsx`](../frontend/src/components/Preview/DossierCompetencesPDFTemplate.tsx), [`frontend/src/components/Preview/CoverLetterPDFTemplate.tsx`](../frontend/src/components/Preview/CoverLetterPDFTemplate.tsx), [`frontend/src/components/Preview/StyleControls.tsx`](../frontend/src/components/Preview/StyleControls.tsx), [`frontend/src/utils/pdfFilter.ts`](../frontend/src/utils/pdfFilter.ts)
* **Fonctionnalités :**
  * **3 types de documents (`US-F32`, `US-F33`) :** CV, **Dossier de compétences (DC, réservé Pro via `skills_dossier`)** — exploitant `detailedDescription || description` pour garder le CV concis et le DC détaillé — et **Lettre de motivation**, tous en export PDF vectoriel 100 % sélectionnable via `@react-pdf/renderer`.
  * **Sélection du contenu à la génération (`US-F33`) :** panneau repliable permettant de cocher/décocher individuellement les expériences, projets et formations à inclure dans le PDF généré sans modifier le profil de base.
  * Plusieurs templates, palettes de couleurs, typographies et réglages d'espacement via le panneau repliable `StyleControls`.
  * **Générateur de Lettre de Motivation IA (`US-F31`)** : déplacé dans le module ATS (`OptimizationDashboard.tsx`) pour être rédigé en contexte d'offre ; template classique épuré, en-têtes candidat et date générés dynamiquement (zéro placeholder `[...]`), prompt unifié Cloud/Direct body-only optimisé pour rester naturel et strictement pertinent par rapport à l'offre.

---

## 5. Suivi des Candidatures (Job Tracker) & Simulateur Salarial
* **Points d'entrée :** [`frontend/src/components/Tracker/ApplicationTracker.tsx`](../frontend/src/components/Tracker/ApplicationTracker.tsx), [`frontend/src/components/Tracker/ApplicationDetail.tsx`](../frontend/src/components/Tracker/ApplicationDetail.tsx), [`frontend/src/utils/aiContextBuilder.ts`](../frontend/src/utils/aiContextBuilder.ts)
* **Fonctionnalités :**
  * Création, suivi de statut, association/dissociation d'une version de CV dédiée et stockage de la lettre de motivation par candidature.
  * **Suivi des étapes d'entretien (`InterviewStep`)** : gestion des dates, statuts et notes avec édition stable sans désélection intempestive, et préparation IA structurée en 4 sections (avec exercices techniques adaptatifs) exploitant la chronologie complète des étapes et leurs notes.
  * **Simulateur & Estimateur Salarial / TJM IA (`US-F28`)** : support CDI (brut/net annuel) et Freelance (TJM journalier) selon type d'entreprise et localisation, intégrant les années d'expérience estimées, les langues, les notes générales, le dossier de compétences et l'historique complet des notes d'étapes d'entretien (y compris les notes en cours de saisie avant autosauvegarde via `mergeLiveStepNotes`).
  * **Lettre de motivation ciblée par candidature (`US-F28`)** : prompts unifiés Cloud/Direct strictement *body-only* (sans doublon d'en-tête PDF), nourris par les métadonnées entreprise/contrat/lieu, le dossier, les notes générales et les notes d'étapes d'entretien.
  * **Export formaté OneNote** : conversion Markdown → HTML propre pour copier-coller directement dans OneNote.

---

## 6. Assistant & Coach Carrière IA (Chat Flottant)
* **Points d'entrée :** [`frontend/src/components/Chat/AIChatWidget.tsx`](../frontend/src/components/Chat/AIChatWidget.tsx), [`frontend/src/utils/aiChatService.ts`](../frontend/src/utils/aiChatService.ts), [`frontend/src/utils/aiChatActionService.ts`](../frontend/src/utils/aiChatActionService.ts), [`frontend/src/utils/aiContextBuilder.ts`](../frontend/src/utils/aiContextBuilder.ts), [`frontend/src/utils/chatAttachmentService.ts`](../frontend/src/utils/chatAttachmentService.ts), [`frontend/src/components/Common/MarkdownRenderer.tsx`](../frontend/src/components/Common/MarkdownRenderer.tsx)
* **Fonctionnalités :**
  * Bulle flottante en bas à droite contextualisée automatiquement sur le **CV actif** (ou le snapshot `resumeDataUsed` en mode Candidature) avec profil enrichi (`US-F27` : années d'expérience estimées, langues et niveaux, centres d'intérêt, lieux d'expérience, spécialisations de formation), le **diagnostic ATS courant** en mode CV, et l'**offre ciblée** ou la **candidature ouverte** (incluant la chronologie complète des étapes d'entretien et leurs notes).
  * Suggestions rapides (compétences à ajouter, estimation salaire/TJM, forces & faiblesses, arguments d'entretien).
  * Sélecteur de fournisseur et de modèle IA intégré en pied de fenêtre, historique de session (`sessionStorage`), copie en 1 clic et rendu Markdown contrasté clair/sombre.
  * **Mode Éco IA (`US-F24`) :** activé par défaut et persisté dans `localStorage` (`ats_ai_eco_mode`) via un interrupteur dédié dans le widget de chat ; tronque l'historique envoyé à l'API aux 6 derniers messages tout en conservant le contexte système du CV et de l'offre ciblée (avec compactage borné des notes d'étapes), et remplace les anciens blocs JSON ou textes bruts verbeux par des résumés textuels courts.
  * **Historique multi-conversations persisté par utilisateur (`US-F28`) :** en mode Cloud, les sessions de chat et leurs messages sont enregistrés côté serveur (`ai_chat_sessions`, `ai_chat_messages`, `/api/chat/sessions`), rechargés automatiquement à la connexion et sélectionnables via un sélecteur de conversation + bouton « + Nouveau » dans `AIChatWidget.tsx` (avec repli `sessionStorage` hors-ligne).
  * **Pièces jointes optimisées (`US-F25`) :** ajout de documents (`PDF`, `DOCX`, `TXT`, `MD`) et d'images d'offres (`JPG`, `PNG`, `WebP`) depuis la barre de saisie (ou collage d'image), avec aperçu du nom, du poids et retrait possible ; extraction locale (`pdfjs-dist` lazy-loaded, `fflate` pour DOCX), nettoyage des espaces/répétitions et troncature à un plafond configurable, redimensionnement d'images (~1200 px) + compression JPEG/WebP, envoi multimodal direct et via proxy Cloud (`/api/llm/proxy`), et purge/résumé automatique des pièces jointes dans l'historique glissant du Mode Éco.
  * **Mode Action IA (`US-F40`) :** sélecteur **Conseil / Action** (`ats_ai_chat_mode`) permettant à l'assistant de modifier directement les champs du **CV**, du **Dossier de Compétences (DC)** (compétences CV/DC/fonctionnelles, résumé, expériences, contexte, outils, missions, formations, projets, langues, intérêts) et de la **Candidature ouverte** (statut, prétentions/TJM, notes, dossier, lettre, étapes d'entretien, suivi de carrière, dates de relance et dernier contact, objectifs de carrière), avec carte récapitulative des modifications appliquées et bouton **Annuler / Réappliquer** en 1 clic (+ toast Annuler).
  * **Pilotage de la recherche & suivi de carrière (`US-F41`) :**
    * **Portefeuille de candidatures injecté dans le prompt** (`buildPortfolioContext` dans `aiContextBuilder.ts`) : toutes les candidatures suivies (statut, date, prochaine relance, dernier contact, avancement des étapes), triées actives d'abord et tronquées, pour répondre aux questions globales (« où j'en suis », « quelles relances »).
    * **Suivi de carrière général injecté** (`ats_standalone_career_tracking`) en plus du suivi du poste accepté, avec objectifs de carrière, dernier bilan et synthèse IA.
    * **Relances & échéances dans le Tracker** : champs `nextFollowUpDate` / `lastContactDate` (front + back, migration `V8__add_follow_up_dates.sql`), badges de retard/imminence sur les cartes, section **« Relances à faire »** et pastilles dans le détail de candidature.
    * **Suggestions rapides contextuelles** (`aiChatSuggestions.ts`) adaptées au mode et au statut de la candidature ouverte (relance, entretien, négociation d'offre, débrief de refus, bilan de carrière).
    * **Suivi de carrière enrichi** (`CareerTrackingCard.tsx`) : objectifs de carrière, alerte d'échéance de bilan, planification à 6 mois, bouton **« Bilan de carrière IA »** (`buildCareerReviewPrompt`) avec date de dernier bilan et synthèse persistée (`aiReviewSummary`), et prompt de rédaction de **message de relance** (`buildFollowUpMessagePrompt`).
    * **UX carrière simplifiée (`US-F42`) :**
      * Le tracker propose deux vues explicites `Candidatures | Carrière` (au lieu d'un bouton qui dépliait les cartes sous la liste).
      * Une candidature `accepted` s'ouvre directement sur l'onglet **Suivi de carrière** de sa fiche (le reste de la fiche est dans l'onglet `Candidature`) ; plus aucune carte de suivi n'est dupliquée dans la liste.
      * La vue `Carrière` liste les postes acceptés avec un lien vers leur fiche et ne contient que le **suivi général** (compétences, objectifs, bilan), désormais synchronisé dans le cloud (`career_tracking_profiles`, endpoints `/api/career-tracking`, migration `V9__career_tracking_profiles.sql`) en plus du cache local.
      * `CareerTrackingCard` est repliée par défaut (résumé : compétences acquises, objectifs, prochain bilan + CTA unique « Bilan de carrière IA ») ; l'édition est regroupée en 3 blocs (**Où j'en suis**, **Où je vais**, **Bilan & négociation**).

---

## 7. Authentification Cloud & Synchronisation Back-end
* **Points d'entrée :** [`frontend/src/components/Auth/CloudLoginPage.tsx`](../frontend/src/components/Auth/CloudLoginPage.tsx), [`frontend/src/utils/apiService.ts`](../frontend/src/utils/apiService.ts), [`backend/`](../backend/)
* **Fonctionnalités :**
  * Détection automatique du serveur back-end au démarrage (`/api/health`) avec écran de connexion / inscription JWT et option hors-ligne.
  * **Réinitialisation de mot de passe (« Mot de passe oublié » — `US-F23`) :** demande par e-mail sans fuite d'existence de compte, génération d'un jeton temporaire à usage unique (30 min par défaut, stocké sous forme de hash SHA-256 dans `password_reset_tokens` via Flyway `V2`), envoi optionnel par SMTP (`MAIL_HOST`) ou journalisation serveur en mode auto-hébergé sans SMTP, validation et formulaire de nouveau mot de passe (lien `?resetToken=...` ou saisie manuelle du jeton).
  * Persistance PostgreSQL 17 des versions de CV, candidatures, étapes d'entretien et clés API chiffrées (AES-256-GCM).
  * Proxy LLM back-end multi-fournisseurs (`POST /api/llm/proxy`, beans `LlmClient` `GEMINI` / `OPENAI` / `GROQ` / `ANTHROPIC`) avec suivi d'utilisation de jetons (`TokenUsageLog` / `UserTokensQuota`) et pièces jointes image normalisées par fournisseur.
  * **Configuration de déploiement sécurisée :** mots de passe PostgreSQL, secret JWT et clé AES obligatoirement injectés depuis l'environnement ; PostgreSQL n'est publié que sur l'interface locale de l'hôte.
  * **Durcissement sécurité & validation (Lot 1 — `US-T10`, `ADR-11`) :**
    * **CORS configurable** via `APP_CORS_ALLOWED_ORIGINS` (défaut dev local `http://localhost:5173,http://localhost:3081`) au lieu de `*`.
    * **En-têtes de sécurité** Nginx/Vercel : `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` et CSP compatible `@react-pdf`/`pdfjs` (`blob:`, `'wasm-unsafe-eval'`) et appels BYOK `https:`.
    * **Validation des entrées d'auth** (`@NotBlank`, `@Email`, `@Size(min=8,max=200)` sur inscription/connexion/mot de passe oublié/réinitialisation) avec réponse d'erreur uniforme `{"error": "..."}` (`GlobalExceptionHandler`).
    * **Inscription :** un email déjà utilisé renvoie `400` (« Cet email est déjà utilisé. ») sans auto-connexion ; l'utilisateur doit se connecter via `/login`. Indication et contrainte de 8 caractères minimum affichées dans les formulaires d'inscription et de nouveau mot de passe (FR/EN, dark mode).
  * **Session robuste & renouvellement silencieux (Lot 2 — `US-T11`, `ADR-12`) :**
    * **Access token courte durée** (15 min par défaut, `APP_JWT_EXPIRATION_MS`) et **refresh token opaque haché SHA-256** en base (`refresh_tokens`, Flyway `V10`, TTL 30 jours `APP_REFRESH_TOKEN_EXPIRATION_DAYS`), délivré dans un cookie **`ats_refresh_token` HttpOnly, SameSite=Lax, Path=/api/auth** (`Secure` via `APP_REFRESH_COOKIE_SECURE`) au signup et au login, en plus du token JSON existant.
    * **Rotation & révocation :** `POST /api/auth/refresh` fait tourner le refresh token et renvoie un nouvel access token + utilisateur ; la réutilisation d'un token déjà révoqué révoque toute la famille de tokens de l'utilisateur ; `POST /api/auth/logout` révoque le token courant et efface le cookie ; la réinitialisation de mot de passe révoque tous les refresh tokens.
    * **Front-end :** toutes les requêtes API en `credentials: 'include'`, retry unique via `/api/auth/refresh` sur 401 (hors `/auth/*`) avec single-flight, purge de session et retour à l'écran de connexion en cas d'échec ; `apiService.restoreSession()` tente un refresh silencieux au démarrage cloud tout en préservant `offlineBypass` et le mode hors-ligne ; `logout()` appelle `/api/auth/logout` puis nettoie le `localStorage`.
    * **CORS :** `allowCredentials(true)` activé lorsque des origines explicites (sans `*`) sont configurées via `APP_CORS_ALLOWED_ORIGINS`.
  * **Gestion de compte & conformité RGPD (Lot 3 — `US-T12`, `ADR-13`) :**
    * **Export des données personnelles :** `GET /api/account/export` (authentifié) renvoie un fichier JSON `resumebuilder-export-<AAAA-MM-JJ>.json` (`Content-Disposition: attachment`) contenant le profil (email/rôle/dates/plan), les CV et versions, les candidatures avec leurs étapes d'entretien, le suivi de carrière, les sessions et messages du chat IA, le quota et l'historique d'usage de jetons, et les **métadonnées** des clés API enregistrées (fournisseur, dates) **sans** valeurs chiffrées ni IV. Aucun hash de mot de passe ni jeton de réinitialisation/refresh n'est exporté ; seules les données de l'utilisateur authentifié sont lues.
    * **Suppression définitive du compte :** `DELETE /api/account` exige le mot de passe courant (`{"password":"..."}`) vérifié via `PasswordEncoder` (mot de passe invalide → `400 {"error": "..."}`). En cas de succès, toutes les données liées sont supprimées (versions CV, candidatures et étapes, clés API, quota, usage de jetons, sessions/messages chat, suivi carrière, jetons reset, refresh tokens), la migration Flyway `V11__account_cascade_deletes.sql` ajoute `ON DELETE CASCADE` sur les FK utilisateur manquantes, les refresh tokens sont révoqués et le cookie `ats_refresh_token` effacé. Le dernier compte `ROLE_ADMIN` restant ne peut pas être supprimé (message explicite) afin d'éviter le verrouillage de l'instance.
    * **Front-end :** section « Compte & données personnelles (RGPD) » dans `SettingsModal.tsx` avec bouton **Exporter mes données** (téléchargement Blob via `apiService.exportAccount()`) et bouton **Supprimer mon compte** ouvrant une modale de confirmation par mot de passe avec rappel des conséquences ; appel `apiService.deleteAccount(password)`, purge de session et retour à l'écran de connexion, toasts bilingues FR/EN, dark mode. En mode local/hors-ligne, ces actions sont remplacées par une explication renvoyant vers l'export/import de sauvegarde JSON local.

---

## 8. Refonte Visuelle & Expérience Utilisateur Premium *(En cours — `EPIC-F7` / `EPIC-T6`)*
* **Points d'entrée :** [`frontend/src/index.css`](../frontend/src/index.css), [`frontend/src/components/Common/`](../frontend/src/components/Common/), [`frontend/src/App.tsx`](../frontend/src/App.tsx) et l'ensemble des vues applicatives (`Form/`, `Preview/`, `Tracker/`, `Chat/`, `Auth/`).
* **Direction & Objectif :** Donner à ResumeBuilder une identité visuelle **épurée, originale et Premium** (en sortant d'un style générique généré par IA) tout en garantissant zéro régression sur les fonctionnalités métier, la conformité PDF ATS et les tests existants.

### Phase 1 — Fondations UI, Direction Artistique & Design Tokens
* **Direction artistique épurée :** palette sobre et structurée (neutres hiérarchisés en clair et sombre, accent principal unique et maîtrisé), suppression du bruit visuel sur les écrans denses (dégradés décoratifs superflus, surcharge de badges et bordures redondantes).
* **Tokens & cohérence typographique :** formalisation dans Tailwind CSS v4 (`frontend/src/index.css`) d'une échelle typographique claire, d'espacements réguliers et de surfaces harmonisées pour les cartes, formulaires et modales.
* **Système d'icônes unifié (`lucide-react`) :** un seul style de trait fin et épuré (`strokeWidth={1.75}`) sur l'ensemble de l'application, avec **uniquement l'icône de l'onglet de navigation actif en version pleine**.
* **Primitives UI transverses (`frontend/src/components/Common/`) :** composants réutilisables `Toast` (avec action **« Annuler »**), `EmptyState` et `ErrorState`, compatibles bilingue FR/EN et Dark Mode.

### Phase 2 — Harmonisation Écran par Écran
* **Shell applicatif & Navigation (`App.tsx`) :** en-tête épuré, barre de navigation desktop et mobile alignée sur la règle d'icône active pleine, et hiérarchie claire des actions secondaires.
* **Éditeur CV & Modales (`ResumeForm.tsx`, `VersionManager.tsx`, `SettingsModal.tsx`, `ImportModal.tsx`, `AIRewriteModal.tsx`, `AIGlobalOptimizeModal.tsx`) :** homogénéisation des grilles de formulaires, cartes de sections, en-têtes/pieds de modales et contrastes clair/sombre.
* **Matching ATS & Studio PDF (`OptimizationDashboard.tsx`, `PdfStudio.tsx`, `StyleControls.tsx`) :** lecture simplifiée des scores et mots-clés manquants, panneau `StyleControls` structuré et zone PDF aérée sans altérer `@react-pdf/renderer`.
* **Job Tracker & Détail Candidature (`ApplicationTracker.tsx`, `ApplicationDetail.tsx`) :** cartes de candidatures sobres, statuts lisibles, timeline d'entretiens harmonisée et présentation clarifiée du simulateur salarial/TJM et de l'export OneNote.
* **Assistant Carrière IA & Connexion Cloud (`AIChatWidget.tsx`, `MarkdownRenderer.tsx`, `CloudLoginPage.tsx`) :** fenêtre de chat épurée, suggestions rapides cohérentes et écran de connexion Cloud rassurant.

### Phase 3 — Micro-interactions, Feedback Réversible, États Vides & Gestion d'Erreurs
* **Feedback immédiat & réversibilité :** confirmations claires après chaque action (sauvegarde, export, copie, duplication), **toasts avec bouton « Annuler »** sur les actions sensibles (suppression de version CV, candidature, étape d'entretien, réinitialisation du chat) et **guidage sur l'étape suivante** (ex. après optimisation ATS ou création de candidature).
* **Micro-interactions fluides :** transitions douces (modales, popovers, changements d'onglets) et états de validation animés (boutons d'action, retours de sauvegarde/copie), découpés composant par composant et respectueux de `prefers-reduced-motion`.
* **États vides (Empty States) & cas d'erreur soignés :** remplacement des messages secs, alertes navigateur brutes (`alert`, `window.confirm`, `window.prompt`) et erreurs techniques par des états vides utiles (`EmptyState` avec icône fine, explication courte, CTA clair) et des états d'erreur rassurants (`ErrorState` + `errorHelpers.ts` avec piste de résolution : clé API absente, quota, perte réseau, authentification).

---

## 9. Modèle Freemium (Free / Pro), Administration & Protection IA
* **Points d'entrée :** [`backend/src/main/java/com/resumebuilder/service/PlanEntitlementsService.java`](../backend/src/main/java/com/resumebuilder/service/PlanEntitlementsService.java), [`backend/src/main/java/com/resumebuilder/controller/BillingController.java`](../backend/src/main/java/com/resumebuilder/controller/BillingController.java), [`backend/src/main/java/com/resumebuilder/controller/AdminController.java`](../backend/src/main/java/com/resumebuilder/controller/AdminController.java), [`frontend/src/components/Billing/`](../frontend/src/components/Billing/)
* **Fonctionnalités :**
  * **Plans Free vs Pro (activable via `APP_FREEMIUM_ENABLED`) :**
    * **Free :** export PDF ATS `Classic` illimité sans filigrane, 2 couleurs (`slate`, `navy`), 2 versions Cloud max, 5 candidatures max, 30 000 tokens découverte, extraction ATS & réécriture ciblée, chat texte basique. Option A BYOK : une clé personnelle supprime la limite de tokens sur le périmètre Free.
    * **Pro (9,99 €/mois · 24,99 €/3 mois · 79 €/an · ou Offert par Admin) :** templates `Modern` & `Executive`, 5 couleurs, versions & candidatures Cloud illimitées, 500 000 tokens/mois renouvelés automatiquement, Optimisation globale, Traduction FR ↔ EN, Lettre de motivation IA/PDF, Prépa entretien IA, Simulateur salarial/TJM, Conseiller ATS IA, pièces jointes multimodales dans le Chat, modèle `gemini-4-argon`.
  * **Espace Admin (`ROLE_ADMIN` via `APP_ADMIN_EMAILS`) :** promotion automatique du propriétaire en `ROLE_ADMIN` + `PRO` offert, panneau dans `SettingsModal` permettant de passer n'importe quel compte en Pro gratuitement en 1 clic et de suivre la consommation IA quotidienne globale.
  * **Protection de la clé serveur (`RateLimitService` + `AiGatewayService`) :** plafond global journalier (`APP_GLOBAL_DAILY_TOKEN_CAP`), rate-limiting inscription/LLM, interrupteur `APP_FREE_GLOBAL_AI_ENABLED`, et appels HTTP LLM exécutés hors transaction BDD. La clé serveur (utilisée par les comptes sans clé personnelle, notamment Free dans la limite de leur quota) cible le fournisseur configuré par `APP_SERVER_LLM_PROVIDER` (`GEMINI` par défaut ; alternative `GROQ` + `GROQ_API_KEY`) avec clés `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY` et repli automatique sur la première clé présente. **Pour un compte Free sur clé serveur Gemini, le modèle est forcé à `gemini-3.5-flash-lite` (`GEMINI_FREE_SERVER_MODEL`)** ; les comptes Pro et clés personnelles gardent le modèle choisi.
  * **Intégration Stripe progressive :** Checkout, Customer Portal et Webhooks HMAC idempotents (`stripe_webhook_events`), totalement optionnels si `STRIPE_SECRET_KEY` n'est pas encore renseignée.
  * **Suivi de Carrière Post-Embauche (Pro — `US-F29`) :** pour toute candidature marquée `accepted` dans le Job Tracker, un espace dédié permet de suivre les compétences développées, les compétences à développer, les réalisations clés, la prochaine échéance et de préparer une renégociation salariale via l'IA, avec injection automatique de ce contexte dans le Coach Carrière IA (`aiContextBuilder.ts`).
  * **Estimation de Valeur Profil dans le Studio PDF (Pro — `US-F30`) :** encart dédié dans la vue CV (`PdfStudio.tsx`) permettant d'estimer la valeur marché du profil (salaire annuel brut CDI et TJM Freelance) via un bouton **« Estimer avec IA »**, avec affinage automatique lorsqu'une offre d'emploi cible est renseignée dans l'onglet Matching ATS.
  * **Dossier de Compétences (DC) enrichi (`US-F32`, `US-F34`, `US-F35`) :**
    * **Import Markdown non destructif (`ImportDossierModal.tsx` & `dossierMarkdownParser.ts`) :** import d'un DC Markdown depuis les candidatures du Tracker (`skillsDossierText`) ou par collage/fichier `.md` directement dans le profil, avec aperçu des ajouts/enrichissements et toast « Annuler ».
    * **Badges « Outils & Environnement » (`parseTechnicalEnvironmentTags`) :** affichage en pilules/badges dans le PDF DC (`DossierCompetencesPDFTemplate.tsx`) et aperçu en direct dans l'éditeur (`ResumeForm.tsx`), avec vocabulaire universel non limité aux profils développeurs.
    * **Sous-missions multi-clients (`Experience.missions`) :** gestion de plusieurs missions détaillées au sein d'une même expérience (ESN / conseil), avec rendu dédié dans le PDF DC.
  * **Section Projets (Pro) & Génération DC depuis CV (`US-F36`, `US-F37`) :**
    * **Éditeur Projets (`ResumeForm.tsx`) :** ajout de la section Projets (verrouillée Pro `skills_dossier`) avec nom, période, lien, description, **Outils & Environnement** en badges et **Contexte fonctionnel**.
    * **Génération DC depuis le CV (`ApplicationDetail.tsx` & `resumeToDossierMarkdown`) :** bouton « Générer depuis le CV » permettant de générer le Markdown du DC d'une candidature directement depuis `resumeDataUsed` ou `activeResumeData`.
  * **Isolation CV vs DC (`US-F38`) :** champ `showInCv?: boolean` sur `Experience` et `Education` permettant d'importer de nouvelles expériences/formations depuis un DC dans l'éditeur et le PDF DC tout en les masquant par défaut du CV PDF personnalisé (`PDFTemplate.tsx`), avec toggle « Dans le CV / DC uniquement » dans `ResumeForm.tsx`.
  * **Missions & Activités universelles avec Tâches/Sous-tâches (`US-F39`) :** structuration des missions pour tout métier (pas uniquement ESN) via `Mission.tasks` (`MissionTask[]` avec `subtasks`), éditeur `+ Ajouter une tâche` / `+ Sous-tâche` et aperçu en badges « Outils & Environnement » dans `ResumeForm.tsx`, rendu PDF dans `DossierCompetencesPDFTemplate.tsx`, et reconnaissance automatique des titres d'activités + puces imbriquées dans `dossierMarkdownParser.ts`.

---

## 10. Mode Hybride : Synchronisation Local ↔ Cloud (Lot 4)

* **Points d'entrée :** [`frontend/src/utils/syncHelpers.ts`](../frontend/src/utils/syncHelpers.ts), [`frontend/src/components/Common/SyncConflictBanner.tsx`](../frontend/src/components/Common/SyncConflictBanner.tsx), [`frontend/src/App.tsx`](../frontend/src/App.tsx), [`backend/src/main/java/com/resumebuilder/controller/ResumeController.java`](../backend/src/main/java/com/resumebuilder/controller/ResumeController.java), [`backend/src/main/resources/db/migration/V12__resume_version_revision.sql`](../backend/src/main/resources/db/migration/V12__resume_version_revision.sql)
* **Concurrence optimiste :** chaque version de CV porte une `revision` monotone et un `updatedAt` ISO fiables (lignes existantes initialisées à `revision = 1`). `POST /api/resumes/versions` accepte `baseRevision` optionnel (rétrocompatible si absent) et répond `409 { error, code: "VERSION_CONFLICT", server }` si la version a changé entre-temps ; l'autosave envoie systématiquement la révision connue.
* **Fusion sans perte au démarrage / à la connexion :** les versions locales absentes du cloud sont poussées, les versions cloud absentes du local sont conservées, les versions identiques sont réalignées et les versions divergentes ne sont jamais écrasées silencieusement (ouverture d'une résolution de conflit). Les candidatures locales absentes du cloud sont poussées via `/api/applications/sync` sans doublon ni suppression des candidatures cloud.
* **Hors-ligne & reconnexion :** l'autosave continue en `localStorage` quand le backend est indisponible ou en erreur ; un état « modifications locales en attente » est persisté (`ats_pending_sync`, rétrocompatible) puis rejoué automatiquement sur `window.addEventListener('online')` et lorsque le health-check redevient OK. Les créations/mises à jour de candidatures échouées hors-ligne restent en file d'attente.
* **UI de synchro :** indicateur discret dans l'en-tête (à jour / hors-ligne avec X modification(s) en attente / conflit) et bannière non bloquante bilingue FR/EN (dark mode, icônes `strokeWidth={1.75}`, accessible) comparant « Version locale » et « Version cloud » (dates, révisions, résumé lisible des différences : nom, titre, nombre d'expériences/formations/compétences…) avec deux actions : **Garder la version locale (envoyer vers le cloud)** ou **Garder la version cloud (ignorer le local)**.
