# Catalogue des Fonctionnalités — ResumeBuilder

Ce document recense l'ensemble des fonctionnalités livrées dans **ResumeBuilder** ainsi que leurs points d'entrée techniques dans le code source.

---

## 1. Modes de Travail Unifiés (Desktop & Mobile)
* **Point d'entrée :** [`src/App.tsx`](../src/App.tsx)
* **Fonctionnalités :**
  * Navigation unifiée en **4 modes** (barre supérieure sur desktop, barre inférieure ergonomique sur mobile) :
    1. **Éditeur CV (`editor`)** : saisie structurée avec bascule optionnelle *"Aperçu côte-à-côte / Pleine largeur"* sur grand écran (`>= xl`).
    2. **Matching ATS (`ats`)** : atelier d'analyse offre vs CV avec score temps réel et aperçu PDF latéral.
    3. **Aperçu & Export (`preview`)** : studio PDF plein écran (CV & Lettre de motivation) avec panneau `StyleControls` repliable (`🎨 Style & Design ▾`).
    4. **Candidatures (`tracker`)** : gestion complète du pipeline de candidatures et d'entretiens.
  * Support bilingue **Français / Anglais** (`src/i18n/translations.ts`) + traduction automatique complète du CV via IA.
  * Bascule **Thème Clair / Sombre** persistée (`localStorage`).

---

## 2. Éditeur de CV & Gestionnaire de Versions
* **Points d'entrée :** [`src/components/Form/ResumeForm.tsx`](../src/components/Form/ResumeForm.tsx), [`src/components/Form/VersionManager.tsx`](../src/components/Form/VersionManager.tsx), [`src/components/Form/ImportModal.tsx`](../src/components/Form/ImportModal.tsx)
* **Fonctionnalités :**
  * Édition contrôlée : informations personnelles, photo compressée (`imageCompressor.ts`), résumé professionnel, expériences, formations, compétences, langues, certifications et projets.
  * **Gestionnaire de Versions (Modal + Bannière compacte)** :
    * Sauvegarde, chargement, renommage, duplication et suppression de versions (local ou synchronisées PostgreSQL).
    * **Version par défaut** au démarrage (`ats_default_cv_version_id`).
    * **Verrouillage de version (`isLocked`)** : toute modification sur un CV verrouillé crée automatiquement une branche suffixée sans écraser l'original (et sans doublons à la charge).
  * Import / Export complet JSON (CV individuel ou sauvegarde globale de l'application).

---

## 3. Optimisation ATS & Moteur IA (Google Gemini)
* **Points d'entrée :** [`src/utils/atsOptimizer.ts`](../src/utils/atsOptimizer.ts), [`src/utils/geminiApiService.ts`](../src/utils/geminiApiService.ts), [`src/components/Preview/OptimizationDashboard.tsx`](../src/components/Preview/OptimizationDashboard.tsx), [`src/components/Form/AIRewriteModal.tsx`](../src/components/Form/AIRewriteModal.tsx), [`src/components/Form/AIGlobalOptimizeModal.tsx`](../src/components/Form/AIGlobalOptimizeModal.tsx)
* **Fonctionnalités :**
  * **Extraction IA des compétences clés** de l'offre d'emploi (filtrage des compétences cœur de haut niveau, déduplication par synonymes via `itSkillsDictionary.ts`).
  * **Score de matching ATS** piloté par les mots-clés IA avec mise en évidence des compétences présentes / manquantes.
  * **Réécriture IA ciblée** d'une expérience ou optimisation globale du CV pour intégrer naturellement les mots-clés manquants.
  * **Sélection dynamique du modèle Gemini** ([`SettingsModal.tsx`](../src/components/Form/SettingsModal.tsx)) :
    * `gemini-4-hydrogen` *(Recommandé / Par défaut)*
    * `gemini-3.5-flash-lite` *(Ultra rapide)*
    * `gemini-4-argon` *(Avancé)*
    * Support d'un identifiant de modèle personnalisé.

---

## 4. Studio PDF (CV & Lettre de Motivation)
* **Points d'entrée :** [`src/components/Preview/PDFTemplate.tsx`](../src/components/Preview/PDFTemplate.tsx), [`src/components/Preview/CoverLetterPDFTemplate.tsx`](../src/components/Preview/CoverLetterPDFTemplate.tsx), [`src/components/Preview/StyleControls.tsx`](../src/components/Preview/StyleControls.tsx)
* **Fonctionnalités :**
  * Export PDF vectoriel 100 % sélectionnable via `@react-pdf/renderer`.
  * Plusieurs templates, palettes de couleurs, typographies et réglages d'espacement via le panneau repliable `StyleControls`.
  * **Générateur de Lettre de Motivation IA** : template classique épuré, en-têtes candidat et date générés dynamiquement (zéro placeholder `[...]`), prompt optimisé pour rester naturel et strictement pertinent par rapport à l'offre.

---

## 5. Suivi des Candidatures (Job Tracker) & Simulateur Salarial
* **Points d'entrée :** [`src/components/Tracker/ApplicationTracker.tsx`](../src/components/Tracker/ApplicationTracker.tsx), [`src/components/Tracker/ApplicationDetail.tsx`](../src/components/Tracker/ApplicationDetail.tsx)
* **Fonctionnalités :**
  * Création, suivi de statut, association/dissociation d'une version de CV dédiée et stockage de la lettre de motivation par candidature.
  * **Suivi des étapes d'entretien (`InterviewStep`)** : gestion des dates, statuts et notes avec édition stable sans désélection intempestive.
  * **Simulateur & Estimateur Salarial / TJM IA** : support CDI (brut/net annuel) et Freelance (TJM journalier) selon type d'entreprise et localisation.
  * **Export formaté OneNote** : conversion Markdown → HTML propre pour copier-coller directement dans OneNote.

---

## 6. Assistant & Coach Carrière IA (Chat Flottant)
* **Points d'entrée :** [`src/components/Chat/AIChatWidget.tsx`](../src/components/Chat/AIChatWidget.tsx), [`src/utils/aiChatService.ts`](../src/utils/aiChatService.ts), [`src/components/Common/MarkdownRenderer.tsx`](../src/components/Common/MarkdownRenderer.tsx)
* **Fonctionnalités :**
  * Bulle flottante en bas à droite contextualisée automatiquement sur le **CV actif** + l'**offre ciblée** ou la **candidature ouverte**.
  * Suggestions rapides (compétences à ajouter, estimation salaire/TJM, forces & faiblesses, arguments d'entretien).
  * Sélecteur de modèle Gemini intégré en pied de fenêtre, historique de session (`sessionStorage`), copie en 1 clic et rendu Markdown contrasté clair/sombre.

---

## 7. Authentification Cloud & Synchronisation Back-end
* **Points d'entrée :** [`src/components/Auth/CloudLoginPage.tsx`](../src/components/Auth/CloudLoginPage.tsx), [`src/utils/apiService.ts`](../src/utils/apiService.ts), [`backend/`](../backend/)
* **Fonctionnalités :**
  * Détection automatique du serveur back-end au démarrage (`/api/health`) avec écran de connexion / inscription JWT et option hors-ligne.
  * Persistance PostgreSQL 17 des versions de CV, candidatures, étapes d'entretien et clés API chiffrées (AES-256-GCM).
  * Proxy LLM back-end (`POST /api/llm/proxy`) avec suivi d'utilisation de jetons (`TokenUsageLog` / `UserTokensQuota`).
