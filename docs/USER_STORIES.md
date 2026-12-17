# Backlog & Suivi des EPICs / User Stories — ResumeBuilder

Ce document pilote le backlog produit et technique de **ResumeBuilder**. Le journal chronologique des commits est suivi dans [COMMIT_LOG.md](COMMIT_LOG.md) et les post-mortems de bugs dans [BUGFIXES.md](BUGFIXES.md).

---

## 1. Processus Produit → Technique (Règle de travail)

Chaque nouvelle évolution suit cet enchaînement :

```text
1. EPIC Fonctionnelle       (Valeur métier & parcours utilisateur)
        │
        ▼
2. User Stories Fonctionnelles  (Priorité P0/P1/P2, charge S/M/L, critères d'acceptation)
        │
        ▼
3. EPIC / US Technique      (Back-end, Front-end, BDD, Infra, Tests)
        │
        ▼
4. Implémentation + Tests   (Vitest / Build / Vérification non-régression)
        │
        ▼
5. Traçabilité              (COMMIT_LOG.md, FEATURES.md, ARCHITECTURE.md, BUGFIXES.md)
```

> **Légende :**
> * **Priorité :** `P0` Critique · `P1` Important · `P2` Évolution
> * **Charge :** `S` (< 0,5 j) · `M` (0,5–1,5 j) · `L` (2–3 j)

---

## 2. Personas

* **Candidat Tech / Consultant :** adapte son CV et sa lettre de motivation pour chaque offre ciblée, veut maximiser son score ATS, estimer son salaire/TJM et suivre ses entretiens sans tableur complexe.
* **Utilisateur Auto-Hébergé (VM / Docker) :** déploie le front-end, le back-end Spring Boot 4 et PostgreSQL en Docker, et accède à ses données sur desktop et smartphone de façon sécurisée et résiliente aux redémarrages.

---

## 3. EPICs Fonctionnels

### Vue synthétique

| EPIC | Objectif métier | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **EPIC-F1** | Édition de CV, export PDF ATS-compliant & gestion des versions | `P0` | `L` | ✅ Livré (`main`) |
| **EPIC-F2** | Optimisation ATS & réécriture IA ciblée sur une offre d'emploi | `P0` | `L` | ✅ Livré (`main`) |
| **EPIC-F3** | Suivi des candidatures (Tracker), lettres de motivation & simulateur salarial/TJM | `P1` | `L` | ✅ Livré (`main`) |
| **EPIC-F4** | Assistant & Coach Carrière IA contextuel (Chat flottant + modèles Gemini récents) | `P1` | `M` | ✅ Livré (`main`) |
| **EPIC-F5** | Mode hybride Cloud (Auth JWT, synchro PostgreSQL) & interface Responsive Mobile | `P0` | `L` | ✅ Livré (`main`) |
| **EPIC-F6** | Refonte ergonomique Desktop (4 modes de travail, VersionManager modal, Preview allégée) | `P1` | `M` | ✅ Livré (`main`) |
| **EPIC-F7** | Refonte visuelle & UX Premium (direction artistique épurée, cohérence des écrans, feedback réversible, micro-interactions, états vides & erreurs) | `P1` | `L` | 🟡 En cours |

---

### EPIC-F1 — Édition de CV, Export PDF ATS & Versions *(P0 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F01** | **En tant que** candidat, **je veux** saisir et organiser mon CV en français ou anglais et exporter un PDF au texte sélectionnable, **afin de** passer les filtres ATS sans perte de mise en forme. | `P0` | `L` | ✅ Livré |
| **US-F02** | **En tant que** candidat, **je veux** sauvegarder, renommer, définir par défaut et verrouiller des versions de CV (avec branchement automatique), **afin de** décliner mon CV par entreprise sans écraser mon CV maître. | `P0` | `M` | ✅ Livré |
| **US-F03** | **En tant que** candidat, **je veux** traduire automatiquement mon CV EN/FR et importer/exporter mes données en JSON, **afin de** postuler à l'international et sauvegarder mon historique. | `P1` | `M` | ✅ Livré |

---

### EPIC-F2 — Optimisation ATS & Réécriture IA *(P0 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F04** | **En tant que** candidat, **je veux** coller une offre d'emploi pour extraire les compétences clés via IA et calculer un score de matching avec synonymes, **afin d'** identifier immédiatement les mots-clés manquants. | `P0` | `M` | ✅ Livré |
| **US-F05** | **En tant que** candidat, **je veux** réécrire une expérience ou optimiser globalement mon CV avec l'IA, **afin d'** intégrer naturellement les mots-clés ciblés. | `P1` | `M` | ✅ Livré |
| **US-F29** | **En tant que** candidat en mode CV / Matching ATS, **je veux** que l'Audit ATS IA exploite le diagnostic ATS déjà calculé (score, mots-clés trouvés/manquants, analyse titre/verbes/contacts) ainsi que le dossier de compétences et les notes d'une candidature correspondante en mode Cloud comme en mode Local, et que les outils IA de l'éditeur (Réécriture ciblée, Optimisation globale, Lettre CV avec support Cloud) bénéficient du contexte cible complet, **afin d'** obtenir des recommandations cohérentes et précises. | `P1` | `M` | ✅ Livré |

---

### EPIC-F3 — Job Tracker, Lettres de Motivation & Simulateur Salarial *(P1 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F06** | **En tant que** candidat, **je veux** suivre mes candidatures, associer un CV dédié, gérer les étapes d'entretien avec notes et exporter vers OneNote, **afin de** centraliser ma recherche d'emploi. | `P1` | `L` | ✅ Livré |
| **US-F07** | **En tant que** candidat, **je veux** générer et stocker une lettre de motivation PDF épurée par candidature (sans placeholders génériques), **afin de** candidater rapidement avec un ton naturel. | `P1` | `M` | ✅ Livré |
| **US-F08** | **En tant que** candidat, **je veux** simuler et estimer mon salaire CDI ou TJM Freelance via l'IA selon le poste et l'entreprise, **afin de** préparer ma négociation. | `P1` | `M` | ✅ Livré |
| **US-F28** | **En tant que** candidat dans la fiche Détail d'une candidature, **je veux** que tous les boutons IA (Estimation salariale/TJM, Préparation d'entretien, Lettre de motivation) reçoivent automatiquement les notes générales, l'historique complet des notes d'étapes d'entretien (y compris les notes en cours de saisie avant autosauvegarde) et le contexte entreprise/contrat/localisation, avec des prompts unifiés Cloud/Direct (body-only sans doublon d'en-tête pour la lettre, 4 sections structurées pour la prépa), **afin d'** exploiter tout l'historique de mes échanges dans chaque analyse. | `P1` | `M` | ✅ Livré |

---

### EPIC-F4 — Assistant Carrière IA & Modèles Gemini Modernes *(P1 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F09** | **En tant que** candidat, **je veux** une bulle de chat IA en bas à droite contextualisée sur mon CV et l'offre/candidature active, **afin de** poser des questions sur mes compétences, mon salaire et mes entretiens. | `P1` | `M` | ✅ Livré |
| **US-F10** | **En tant qu'** utilisateur, **je veux** choisir dynamiquement un modèle Gemini récent (`Gemini 4 Hydrogen` par défaut, `3.5 Flash Lite`, `4 Argon` ou libre), **afin d'** adapter qualité et rapidité. | `P1` | `S` | ✅ Livré |
| **US-F41** | **En tant qu'** utilisateur, **je veux** choisir mon fournisseur et modèle IA parmi Google Gemini, un modèle OpenAI-compatible (URL de base optionnelle), Groq ou Anthropic Claude, avec une clé API et un modèle par fournisseur, et que l'IA financée par le serveur (utilisée par les comptes Free sans clé personnelle) puisse s'appuyer sur un fournisseur à clé gratuite comme Groq, **afin d'** adapter coût, vitesse et qualité sans être limité à Gemini. | Critères d'acceptation : clés/modèles isolés par fournisseur en `localStorage` (`gemini_api_key`/`gemini_model` rétrocompatibles) et synchronisés chiffrés côté Cloud ; appels directs et proxy `/api/llm/proxy` routés vers le bon `LlmClient` (`GEMINI`/`OPENAI`/`GROQ`/`ANTHROPIC`) avec pièces jointes image au format natif ; `APP_SERVER_LLM_PROVIDER=GROQ` + `GROQ_API_KEY` utilise Groq pour la clé serveur avec repli automatique ; pour Gemini Free, le modèle serveur est forcé à `gemini-3.5-flash-lite` (`GEMINI_FREE_SERVER_MODEL`) alors que Pro/BYOK conservent le modèle demandé ; tests Vitest (`llmApiService.test.ts`) et JUnit (`OpenAiCompatibleLlmClientTest`, `AnthropicLlmClientTest`, `AiGatewayServerProviderTest`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F42** | En tant que candidat, je veux que le suivi de carrière soit au bon endroit et simple à utiliser (vue Carrière dédiée dans le tracker, suivi d'un poste accepté directement dans sa fiche, carte repliée avec un seul bouton IA), afin de ne pas avoir deux formulaires redondants ni une usine à gaz | `frontend/src/components/Tracker/ApplicationTracker.tsx`, `frontend/src/components/Tracker/ApplicationDetail.tsx`, `frontend/src/components/Tracker/CareerTrackingCard.tsx`, `frontend/src/utils/apiService.ts`, `backend/.../CareerTrackingController.java`, `backend/.../V9__career_tracking_profiles.sql` | • Segmented control `Candidatures \| Carrière`<br>• Fiche acceptée ouverte sur l'onglet `Suivi de carrière`<br>• Suivi général synchronisé cloud<br>• Carte repliée par défaut, 3 blocs, CTA IA unique | `cd frontend && npm test -- --run` (`careerUxSimplification.test.ts`) ; `cd frontend && npm run build` | `P0` | `M` | ✅ Livré |
| **US-F24** | **En tant qu'** utilisateur de l'assistant IA, **je veux** activer par défaut un Mode Éco persistant dans `localStorage`, limiter l'historique API aux 6 derniers messages tout en conservant le contexte système du CV et de l'offre ciblée, et remplacer les anciens blocs JSON ou textes bruts par des résumés textuels courts, **afin de** réduire la consommation de tokens sans dégrader le contexte utile. Critères d'acceptation : troncature vérifiée à 6 messages, persistance du toggle vérifiée, non-régression sur l'analyse et la génération de CV. | `P1` | `M` | ✅ Livré |
| **US-F25** | **En tant qu'** utilisateur de l'assistant IA, **je veux** joindre un document PDF, DOCX, TXT, MD ou une image de l'offre depuis la barre de saisie, avec aperçu du nom et du poids puis retrait possible, et bénéficier d'une extraction/compression adaptée avant envoi, **afin de** enrichir le contexte utile sans exploser le volume du payload. Critères d'acceptation : les textes sont nettoyés, les répétitions supprimées et tronqués à un plafond configurable ; les images sont redimensionnées à environ 1024-1280 px puis compressées en JPEG/WebP ; le contenu joint est disponible sur le tour courant puis résumé ou purgé dans l'historique glissant du Mode Éco ; les tests unitaires couvrent la réduction de taille, le plafond, les formats invalides et les fichiers trop lourds, avec le build validé. | `P1` | `M` | ✅ Livré |
| **US-F27** | **En tant que** candidat utilisant le Chat IA flottant en mode CV ou Candidature, **je veux** que l'assistant reçoive mon profil complet (langues, centres d'intérêt, lieux, formations détaillées, années d'expérience), le diagnostic ATS courant en mode CV, le CV réellement associé à la candidature (`resumeDataUsed`) ainsi que toutes les étapes d'entretien et leurs notes en mode Candidature, tout en respectant le Mode Éco, **afin de** recevoir des conseils parfaitement contextualisés sans surcoût excessif de tokens. | `P1` | `M` | ✅ Livré |
| **US-F28** | **En tant qu'** utilisateur connecté, **je veux** que mon historique de chat IA soit sauvegardé par utilisateur sur le serveur et que je puisse gérer plusieurs conversations, **afin de** retrouver mes échanges à la reconnexion et séparer mes discussions par sujet. | `P1` | `M` | ✅ Livré |

---

### EPIC-F5 — Cloud Hybride & Responsive Mobile *(P0 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F11** | **En tant qu'** utilisateur auto-hébergé, **je veux** une page de connexion/inscription lorsque le serveur Cloud est détecté avec synchronisation PostgreSQL, **afin de** retrouver mes CVs et candidatures sur tous mes appareils. | `P0` | `L` | ✅ Livré |
| **US-F12** | **En tant qu'** utilisateur mobile, **je veux** une interface responsive claire et lisible sur smartphone et petite fenêtre, **afin de** consulter et éditer mes candidatures partout. | `P0` | `M` | ✅ Livré |
| **US-F23** | **En tant qu'** utilisateur Cloud, **je veux** disposer d'un workflow « Mot de passe oublié » (demande de réinitialisation par e-mail, jeton temporaire à usage unique avec expiration et formulaire de nouveau mot de passe), **afin de** retrouver l'accès à mon compte en toute sécurité. | `P1` | `M` | ✅ Livré |

---

### EPIC-F6 — Refonte Ergonomique Desktop *(P1 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F13** | **En tant qu'** utilisateur desktop, **je veux** naviguer par modes de travail ciblés (`Éditeur CV`, `Matching ATS`, `Aperçu & Export`, `Candidatures`) avec un gestionnaire de versions en modale et des contrôles de style repliables, **afin d'** éliminer la surcharge visuelle. | `P1` | `M` | ✅ Livré |

---

### EPIC-F7 — Refonte Visuelle & UX Premium *(P1 — 🟡 En cours)*

> **Règle d'exécution atomique :** Chaque User Story ci-dessous (`US-T06`–`US-T08` en Phase 1, `US-F14`–`US-F19` en Phase 2, `US-F20`–`US-F22` en Phase 3) correspond à **1 tâche isolée exécutable en un prompt**, sans altération de la logique métier existante ni de la génération PDF `@react-pdf/renderer`.

#### Phase 2 — Harmonisation Écran par Écran

| ID | User Story fonctionnelle | Composants cibles | Critères d'acceptation | Tests existants à vérifier | Priorité | Charge | Statut |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| **US-F14** | **En tant qu'** utilisateur desktop ou mobile, **je veux** un shell applicatif et une barre de navigation épurés avec uniquement l'icône de l'onglet actif en version pleine, **afin de** me repérer instantanément sans bruit visuel. | `frontend/src/App.tsx` | • Palette sobre & hiérarchie visuelle allégée dans l'en-tête et la navigation (desktop + mobile)<br>• Toutes les icônes en trait fin (`strokeWidth={1.75}`), **seule** l'icône de `workflowTab` actif est pleine<br>• Bascule thème Clair/Sombre, langue FR/EN et mode `showLivePreviewInEditor` 100 % préservés | `cd frontend && npm test -- --run` ; `cd frontend && npm run build` | `P1` | `S` | ✅ Livré |
| **US-F15** | **En tant que** candidat, **je veux** un éditeur de CV aux espacements, cartes de sections et champs harmonisés, **afin de** rédiger longtemps avec confort en mode clair comme en mode sombre. | `frontend/src/components/Form/ResumeForm.tsx` | • Espacements, rayons, bordures et typographie alignés sur les tokens Phase 1<br>• Contraste explicite clair/sombre sur tous les inputs, textareas, boutons et cartes<br>• Compression photo, édition de toutes les sections et autosauvegarde inchangées | `cd frontend && npm test -- --run` (`imageCompressor.test.ts`) ; `cd frontend && npm run build` | `P1` | `S` | ✅ Livré |
| **US-F16** | **En tant qu'** utilisateur, **je veux** que toutes les modales partagent exactement la même structure visuelle (en-tête, contenu scrollable, pied d'actions, backdrop), **afin d'** avoir une expérience homogène sur chaque action avancée. | `frontend/src/components/Form/VersionManager.tsx`, `SettingsModal.tsx`, `ImportModal.tsx`, `AIRewriteModal.tsx`, `AIGlobalOptimizeModal.tsx` | • Gabarit visuel unifié (padding, en-tête, bouton fermer, pied d'actions, focus clavier `Escape`)<br>• Icônes unifiées en trait fin et contraste clair/sombre vérifié<br>• Verrouillage/branchement de versions, sélection modèle Gemini, import/export JSON et réécritures IA strictement préservés | `cd frontend && npm test -- --run` (`atsOptimizer.test.ts`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F17** | **En tant que** candidat, **je veux** un espace Matching ATS et un Studio PDF visuellement épurés, **afin de** lire mon score, mes mots-clés manquants et mon aperçu PDF sans surcharge chromatique. | `frontend/src/components/Preview/OptimizationDashboard.tsx`, `PdfStudio.tsx`, `StyleControls.tsx` | • Hiérarchie claire du score ATS et des badges de compétences (présentes/manquantes) sans couleurs criardes<br>• Zone de saisie **« Description de poste (Cible) »** agrandie en pleine largeur au-dessus du diagnostic (pour éviter le champ étriqué de 3 lignes)<br>• Aperçu de droite positionné par défaut sur **Mon CV** à l'ouverture de l'onglet Matching ATS<br>• Lien direct vers la section **Lettre de Motivation** de l'éditeur proposé lorsque l'aperçu Lettre est vide<br>• Popover `StyleControls` structuré et cohérent avec les tokens<br>• Lazy-loading `PdfStudio` et export vectoriel `@react-pdf/renderer` (CV + Lettre) strictement intacts | `cd frontend && npm test -- --run` (`atsOptimizer.test.ts`) ; `cd frontend && npm run build` | `P1` | `S` | ✅ Livré |
| **US-F18** | **En tant que** candidat, **je veux** un Job Tracker et une fiche Détail Candidature harmonisés, **afin de** suivre mes entretiens, lettres et estimations salariales dans une interface sobre et lisible. | `frontend/src/components/Tracker/ApplicationTracker.tsx`, `ApplicationDetail.tsx` | • Liste des candidatures en **grille responsive** (2 à 3 colonnes sur desktop au lieu d'une colonne unique étirée), avec cartes, pastilles de statut, liseré latéral discret selon le statut et timeline `InterviewStep` alignés sur le design system<br>• Barre de **compteurs cliquables par statut** (*Total*, *En cours*, *Offres*, *Refusées*) affichée sous la barre de recherche<br>• Action de suppression protégée (menu d'action ou confirmation / toast **« Annuler »**)<br>• Simulateur salarial/TJM et actions OneNote/Lettre de motivation clarifiés en clair et sombre<br>• Aucune régression sur l'édition des étapes d'entretien, l'association CV ou la persistance Cloud/Locale | `cd frontend && npm test -- --run` (`tracker.test.ts`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F19** | **En tant qu'** utilisateur, **je veux** un Assistant Carrière IA flottant et une page de connexion Cloud alignés sur la direction artistique Premium, **afin que** toute l'application forme un ensemble cohérent. | `frontend/src/components/Chat/AIChatWidget.tsx`, `frontend/src/components/Common/MarkdownRenderer.tsx`, `frontend/src/components/Auth/CloudLoginPage.tsx` | • Fenêtre de chat, bulles Markdown et suggestions rapides épurées avec contraste irréprochable clair/sombre<br>• Page `CloudLoginPage` sobre, rassurante, conservant l'option *« Continuer hors-ligne »*<br>• Contexte CV/offre, sélecteur de modèle Gemini et flux JWT strictement préservés | `cd frontend && npm test -- --run` (`aiChatService.test.ts`) ; `cd frontend && npm run build` | `P1` | `S` | ✅ Livré |

#### Phase 3 — Micro-interactions, Feedback Réversible, États Vides & Gestion d'Erreurs

| ID | User Story fonctionnelle | Composants cibles | Critères d'acceptation | Tests existants à vérifier | Priorité | Charge | Statut |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| **US-F20** | **En tant qu'** utilisateur, **je veux** recevoir un feedback immédiat après mes actions, disposer d'un toast avec bouton **« Annuler »** sur les suppressions sensibles et être guidé vers l'étape suivante, **afin d'** agir en toute confiance. | `frontend/src/App.tsx`, `VersionManager.tsx`, `ApplicationTracker.tsx`, `ApplicationDetail.tsx`, `AIChatWidget.tsx` | • Confirmation visuelle claire après sauvegarde, duplication, copie ou export<br>• Toast avec bouton **« Annuler »** restaurable sur les actions sensibles (suppression version CV, candidature, étape d'entretien, vidage du chat)<br>• Suggestion discrète de l'étape suivante après une action clé (ex. aller vers l'aperçu PDF ou le matching ATS)<br>• Compatibilité complète mode local (`localStorage`) et synchronisation Cloud | `cd frontend && npm test -- --run` (`tracker.test.ts`, `aiChatService.test.ts`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F21** | **En tant qu'** utilisateur, **je veux** des micro-interactions fluides et des états de validation animés (boutons, transitions de modales/onglets, retours IA), **afin de** ressentir une interface réactive et soignée. | `frontend/src/index.css`, `App.tsx`, `ResumeForm.tsx`, `OptimizationDashboard.tsx`, `PdfStudio.tsx`, `AIChatWidget.tsx` | • Transitions douces sur l'ouverture/fermeture des modales, popovers et changements de vue<br>• États de validation animés (ex. icône *check* temporaire sur copie/sauvegarde, état de chargement IA élégant)<br>• Respect strict de `@media (prefers-reduced-motion: reduce)` et aucune latence perceptible lors de la saisie | `cd frontend && npm test -- --run` ; `cd frontend && npm run build` | `P2` | `S` | ✅ Livré |
| **US-F22** | **En tant qu'** utilisateur, **je veux** des états vides utiles et des messages d'erreur rassurants à la place des messages secs ou techniques, **afin de** toujours savoir quoi faire ensuite. | `frontend/src/components/Tracker/ApplicationTracker.tsx`, `ApplicationDetail.tsx`, `Preview/OptimizationDashboard.tsx`, `Form/VersionManager.tsx`, `Chat/AIChatWidget.tsx`, `Auth/CloudLoginPage.tsx` | • Remplacement de tous les états vides secs (aucune candidature, aucun entretien, aucune offre collée, aucune version sauvegardée) par `EmptyState` avec CTA clair<br>• Remplacement des erreurs techniques brutes (clé API manquante, quota atteint, erreur réseau/auth) par `ErrorState` pédagogique en FR/EN<br>• Cohérence complète clair/sombre et suppression des `window.alert` résiduels | `cd frontend && npm test -- --run` (`atsOptimizer.test.ts`, `tracker.test.ts`, `aiChatService.test.ts`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F26** | **En tant qu'** utilisateur, **je veux** choisir entre un Mode Simplifié centré sur les parcours courants (sélection/édition rapide du CV, adaptation à une offre, export et suivi de base des candidatures en cours) et un Mode Avancé conservant tous les écrans et réglages actuels, **afin de** réduire la complexité de l'interface sans perdre les fonctions détaillées. | `frontend/src/App.tsx`, `frontend/src/utils/uiMode.ts`, `frontend/src/components/Tracker/ApplicationTracker.tsx`, `frontend/src/components/Tracker/ApplicationDetail.tsx`, `frontend/src/components/Chat/AIChatWidget.tsx`, `frontend/src/components/Preview/OptimizationDashboard.tsx`, `frontend/src/components/Form/SettingsModal.tsx` | • Sélecteur « Mode Simplifié / Mode Avancé » piloté par un état unique `uiMode: 'simple' \| 'advanced'`, persisté dans `localStorage` et restauré après rechargement<br>• Mode Simplifié : accès aux actions CV essentielles, adaptation rapide à une offre, export et suivi basique des candidatures (statut, entreprise, poste, date) ; paramètres secondaires, métadonnées fines, filtres complexes et réglages avancés du tracker et de l'assistant sont masqués<br>• Mode Avancé : intégralité des écrans, options d'analyse ATS et réglages détaillés actuels préservés<br>• Affichage conditionnel non destructif, sans duplication de composants ni altération de la logique métier ou des données ; bascule à chaud sans perte de données ni d'état en cours<br>• Persistance au rechargement, bascule à chaud et non-régression des parcours principaux couvertes par les tests | `cd frontend && npm test -- --run` (`uiMode.test.ts`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F29** | **En tant qu'** utilisateur Pro dont une candidature est marquée **Acceptée**, **je veux** accéder à un **mode Suivi de Carrière** (compétences développées, compétences à développer, réalisations clés, prochaine échéance et aide à la renégociation salariale par IA) avec **injection automatique de ce contexte dans les conversations IA**, **afin de** piloter mon évolution en poste et préparer mes entretiens annuels ou renégociations. | `frontend/src/types/tracker.ts`, `frontend/src/components/Tracker/ApplicationDetail.tsx`, `frontend/src/utils/aiContextBuilder.ts`, `frontend/src/utils/geminiApiService.ts` | • Section **Suivi de carrière (Pro)** affichée dans `ApplicationDetail` lorsque `status === 'accepted'` (avec `ProBadge` / `openUpgradeModal` si non Pro)<br>• Saisie et persistance des compétences développées, compétences à développer, réalisations clés, prochaine échéance et notes de renégociation<br>• Bouton IA **« Préparer la renégociation avec l'IA »** générant un argumentaire chiffré et une stratégie de négociation<br>• Injection automatique du bloc `[SUIVI DE CARRIÈRE - POSTE ACCEPTÉ]` dans `aiContextBuilder.ts` lors des conversations avec le Coach Carrière IA | `cd frontend && npm test -- --run` (`aiContextBuilder.test.ts`, `tracker.test.ts`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F30** | **En tant qu'** utilisateur Pro consultant mon CV dans le **Studio PDF / Vue CV**, **je veux** disposer d'un encart **Estimation de valeur du profil (Salaire annuel CDI / TJM Freelance)** activable via un bouton **« Estimer avec IA »**, automatiquement affiné lorsqu'une **offre d'emploi est présente dans l'onglet ATS**, **afin de** connaître ma valeur marché à tout moment. | `frontend/src/components/Preview/PdfStudio.tsx`, `frontend/src/App.tsx`, `frontend/src/utils/geminiApiService.ts` | • Encart **Estimation de valeur (Pro)** intégré dans `PdfStudio.tsx` avec sélecteur/affichage Salaire annuel (CDI) et TJM (Freelance)<br>• Badge visuel indiquant si l'estimation est **ajustée selon l'offre ATS** (`jobDescription` non vide) ou basée uniquement sur le profil CV<br>• Bouton **« Estimer avec IA »** protégé par `canUseFeature('salary_estimate')` et affichant l'estimation structurée en Markdown | `cd frontend && npm test -- --run` ; `cd frontend && npm run build` | `P1` | `S` | ✅ Livré |
| **US-F31** | **En tant qu'** utilisateur, **je veux** que l'encart **Lettre de motivation** soit déplacé de l'éditeur de profil (`ResumeForm`) vers le **module ATS (`OptimizationDashboard`)** où je colle l'offre d'emploi, tout en conservant le suivi par candidature dans le Tracker, **afin de** rédiger et générer mes lettres uniquement en contexte d'offre. | `frontend/src/components/Form/ResumeForm.tsx`, `frontend/src/components/Preview/OptimizationDashboard.tsx`, `frontend/src/App.tsx` | • Suppression de la section Lettre de motivation de `ResumeForm.tsx`<br>• Intégration de l'encart Lettre de motivation (génération IA ciblée sur l'offre collée, édition, aperçu Markdown) dans `OptimizationDashboard.tsx`<br>• Conservation de `coverLetterText` dans `ApplicationDetail.tsx` et de l'export PDF dans `PdfStudio.tsx` | `cd frontend && npm test -- --run` ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F32** | **En tant qu'** utilisateur, **je veux** enrichir mon profil dans l'éditeur avec les champs propres au **Dossier de compétences** (années d'expérience, compétences fonctionnelles, description détaillée `detailedDescription` distincte de la description concise CV, environnement technique & fonctionnel par expérience, période & environnement technique par projet), **afin de** maintenir une source de vérité unique sans alourdir mon CV. | `frontend/src/types/resume.ts`, `frontend/src/components/Form/ResumeForm.tsx`, `frontend/src/components/Preview/DossierCompetencesPDFTemplate.tsx` | • Ajout des champs `yearsOfExperience`, `functionalSkills`, `detailedDescription`, `technicalEnvironment`, `functionalEnvironment`, `period` dans `ResumeData` avec valeurs par défaut sûres<br>• `DossierCompetencesPDFTemplate.tsx` utilise `detailedDescription \|\| description` tandis que le CV reste concis sur `description`<br>• Template PDF `@react-pdf/renderer` dédié au **Dossier de compétences** avec texte sélectionnable | `cd frontend && npm test -- --run` ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
| **US-F33** | **En tant qu'** utilisateur générant un PDF dans le **Studio PDF**, **je veux** choisir le type de document (**CV**, **Dossier de compétences (Pro)** ou **Lettre de motivation**) et **sélectionner/filtrer individuellement les expériences, projets et formations à inclure**, **afin d'** adapter précisément le contenu exporté sans modifier mon profil de base. | `frontend/src/components/Preview/PdfStudio.tsx`, `frontend/src/utils/pdfFilter.ts` | • Sélecteur de document `CV` / `Dossier (DC)` (protégé par `canUseFeature('skills_dossier')` + `ProBadge`) / `Lettre de motivation` dans `PdfStudio.tsx`<br>• Panneau repliable **« Sélection du contenu »** permettant de cocher/décocher chaque expérience, projet et formation (avec « Tout sélectionner / Tout désélectionner »)<br>• Filtrage non destructif appliqué uniquement à la prévisualisation et à l'export PDF | `cd frontend && npm test -- --run` (`pdfFilter.test.ts`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |

---

## 4. EPICs Techniques

| EPIC Tech | Sert | Objectif technique | Priorité | Charge | Statut |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **EPIC-T1** | Socle | Front-end React 19 / Vite 8 / Tailwind v4 / Vitest + Back-end Spring Boot / PostgreSQL / JWT / AES-256-GCM | `P0` | `L` | ✅ Livré |
| **EPIC-T2** | `EPIC-F4` | Proxy LLM multi-modèles (`LlmController`, `AiGatewayService`, `GeminiLlmClient`) + migration `gemini-4-hydrogen` | `P1` | `M` | ✅ Livré |
| **EPIC-T3** | Infra VM | Déploiement Docker Compose, reverse proxy Nginx indépendant (`~/reverse-proxy/`, port 80), isolation réseau et auto-restart au boot | `P0` | `M` | ✅ Livré |
| **EPIC-T4** | Maintenabilité | Migration Back-end **Java 25 (LTS) + Spring Boot 4.1.2 + Hibernate ORM 7** (`open-in-view: false`) + mise à jour dépendances npm | `P1` | `M` | ✅ Livré |
| **EPIC-T5** | Qualité & Traçabilité | Gouvernance dépôt (`AGENTS.md`, `docs/*`, `.env.example`, hygiène Git), **Flyway** (`ddl-auto: validate`), tests back-end JUnit/MockMvc, CI GitHub Actions et code-splitting Vite | `P1` | `M` | ✅ Livré |
| **EPIC-T6** | `EPIC-F7` | Fondations Design System Tailwind v4, système d'icônes unifié, primitives `Toast`/`Undo`, `EmptyState`/`ErrorState` & non-régression UI | `P1` | `M` | ✅ Livré |

### Détail de `EPIC-T2` (Enrichissement & Unification du Contexte IA)

| ID | User Story technique | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-T09** | Centraliser la construction du contexte candidat enrichi (années d'expérience estimées, langues, centres d'intérêt, lieux d'expérience, spécialisations de formation), du résumé ATS, de la chronologie des étapes d'entretien (notes incluses), de la résolution Cloud + Local d'une candidature associée et des builders de prompts unifiés Cloud/Direct dans `frontend/src/utils/aiContextBuilder.ts` | `P1` | `M` | ✅ Livré |

### Détail de `EPIC-T5` (Qualité, Traçabilité & Industrialisation)

| ID | User Story technique | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-T01** | Structurer la gouvernance du dépôt (`AGENTS.md`, `README.md`, `docs/README.md`, `ARCHITECTURE.md`, `FEATURES.md`, `USER_STORIES.md`, `BUGFIXES.md`, `COMMIT_LOG.md`, `.env.example`) et nettoyer les artefacts trackés (`backend/target/`) | `P0` | `S` | ✅ Livré |
| **US-T02** | Ajouter des migrations SQL **Flyway** sur le back-end (`V1__init_schema.sql`, `baseline-on-migrate: true`, `ddl-auto: validate`) pour remplacer `ddl-auto: update` | `P1` | `M` | ✅ Livré |
| **US-T03** | Ajouter une suite de tests back-end JUnit 5 / Mockito / `@WebMvcTest` / `@SpringBootTest` Flyway (`backend/src/test/`) | `P1` | `M` | ✅ Livré |
| **US-T04** | Mettre en place une CI GitHub Actions (`.github/workflows/ci.yml`) : `npm test`, `npm run build`, `mvn test`, validation `docker-compose.yml` | `P1` | `S` | ✅ Livré |
| **US-T05** | Optimiser la taille du bundle front-end via *code-splitting* (`React.lazy` sur `PdfStudio` / `@react-pdf/renderer`) | `P2` | `S` | ✅ Livré |

### Détail de `EPIC-T6` (Phase 1 — Fondations UI, Design Tokens & Primitives Transverses)

| ID | User Story technique | Composants cibles | Critères d'acceptation | Tests existants à vérifier | Priorité | Charge | Statut |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| **US-T06** | Définir les design tokens Premium dans Tailwind CSS v4 (palette sobre, surfaces clair/sombre, échelle typographique, rayons, espacements et durées de transition) sans casser les tokens existants (`gray-750`, `gray-850`, `gray-950`) | `frontend/src/index.css`, `frontend/src/App.css` | • Tokens déclarés dans `@theme` (`frontend/src/index.css`), rétrocompatibles avec les classes existantes<br>• Palette sobre (1 accent principal, neutres contrastés) vérifiée en thèmes Clair et Sombre<br>• Zéro erreur de compilation Tailwind v4 / Vite | `cd frontend && npm test -- --run` ; `cd frontend && npm run build` | `P1` | `S` | ✅ Livré |
| **US-T07** | Mettre en place le système d'icônes unifié (`lucide-react`) imposant un trait fin constant (`strokeWidth={1.75}`) partout et une variante pleine réservée exclusivement à l'icône de navigation active | `frontend/src/components/Common/` (helper/wrapper d'icône si nécessaire), `frontend/src/App.tsx` | • Convention et/ou composant utilitaire garantissant `strokeWidth={1.75}` par défaut<br>• Support propre de l'état plein uniquement pour l'onglet actif de navigation<br>• Aucun changement de comportement de routage/onglet | `cd frontend && npm test -- --run` ; `cd frontend && npm run build` | `P1` | `S` | ✅ Livré |
| **US-T08** | Créer les primitives UI transverses `Toast` (avec support du bouton **« Annuler »** et auto-fermeture), `EmptyState` et `ErrorState`, plus leurs clés i18n FR/EN | `frontend/src/components/Common/` (`Toast.tsx`, `EmptyState.tsx`, `ErrorState.tsx`), `frontend/src/i18n/translations.ts` | • Composants purement présentationnels, réutilisables, accessibles (`role="status"` / `role="alert"`), appairés Clair/Sombre<br>• Traductions FR et EN complètes dans `translations.ts`<br>• Tests unitaires Vitest ajoutés si logique de file de toasts / timer d'annulation | `cd frontend && npm test -- --run` ; `cd frontend && npm run build` | `P1` | `S` | ✅ Livré |

### Évolution ATS Optimizer (IA-First, Pondération & Matching Tolérant)

| ID | User Story | Critères d'acceptation | Priorité | Charge | Statut |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **US-ATS-01** | En tant que candidat, je veux que l'ATS Optimizer s'appuie sur une extraction IA pondérée (*must-have* / *nice-to-have*) et un matching local tolérant (accents, pluriels, formes verbales) sans dépendre d'un dictionnaire IT statique, afin d'obtenir un score réaliste quel que soit mon secteur | • Suppression de la dépendance au dictionnaire IT statique dans le moteur ATS<br>• Extraction IA enrichie avec distinction `mustHave` (poids 2) / `niceToHave` (poids 1) et rétrocompatibilité `string[]`<br>• Normalisation des accents/diacritiques et tolérance aux pluriels/racines pour les mots-clés et verbes d'action<br>• Score pondéré réaliste mis à jour en temps réel lors de l'édition du CV | `P1` | `M` | ✅ Livré |

### Évolution Dossier de Compétences (DC) — Badges, Multi-missions & Vocabulaire Universel

| ID | User Story | Critères d'acceptation | Priorité | Charge | Statut |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **US-F34** | En tant que candidat (ESN, freelance ou hors-tech), je veux pouvoir gérer des sous-missions (`missions`) au sein d'une même expérience et disposer d'un vocabulaire générique (« Outils & Environnement », « Contexte fonctionnel »), afin de structurer un Dossier de compétences clair sans qu'il soit réservé aux développeurs | • Type `Mission` ajouté sur `Experience.missions?: Mission[]` (rétrocompatible)<br>• Éditeur de sous-missions intégré dans `ResumeForm.tsx` (ajout, édition, suppression)<br>• Libellés génériques dans l'éditeur et le PDF DC | `P1` | `M` | ✅ Livré |
| **US-F35** | En tant que candidat, je veux que la section « Outils & Environnement » de mon Dossier de compétences s'affiche sous forme de badges lisibles (dans l'éditeur et dans le PDF DC) et que je puisse importer un DC Markdown depuis mes candidatures en un clic | • Helper `parseTechnicalEnvironmentTags` extrayant et dédupliquant les tags depuis des chaînes catégorisées (`Catégorie : A, B \| ...`)<br>• Rendu en badges dans `DossierCompetencesPDFTemplate.tsx` et aperçu en direct dans `ResumeForm.tsx`<br>• Modale `ImportDossierModal.tsx` + `parseDossierMarkdown` avec fusion non destructive et toast « Annuler » | `P1` | `M` | ✅ Livré |
| **US-F36** | En tant que candidat Pro, je veux pouvoir gérer mes **Projets** dans l'éditeur (avec aperçu en badges pour « Outils & Environnement ») et voir ces badges dans le PDF Dossier de compétences | • Section Projets (Pro — `skills_dossier`) ajoutée dans `ResumeForm.tsx`<br>• Rendu en badges (`tagBadge`) sur les projets dans `DossierCompetencesPDFTemplate.tsx` | `P1` | `S` | ✅ Livré |
| **US-F37** | En tant que candidat, je veux pouvoir générer le Dossier de compétences Markdown d'une candidature directement depuis le CV associé (`resumeDataUsed` / `activeResumeData`) | • Helper `resumeToDossierMarkdown` dans `dossierMarkdownParser.ts`<br>• Bouton « Générer depuis le CV » dans `ApplicationDetail.tsx` | `P1` | `S` | ✅ Livré |
| **US-F38** | En tant que candidat, je veux pouvoir choisir quelles expériences et formations apparaissent dans mon CV (et que les nouveaux éléments importés d'un DC soient masqués du CV par défaut si le CV est déjà personnalisé), afin de garder un CV ciblé sans perdre l'exhaustivité du DC | • Champ `showInCv?: boolean` (défaut `true`) sur `Experience` et `Education`<br>• Nouveaux éléments importés via DC marqués `showInCv: false` si le CV n'est pas vide<br>• Filtrage `showInCv !== false` dans `PDFTemplate.tsx` (CV uniquement) et toggle « Dans le CV / DC uniquement » dans `ResumeForm.tsx` | `P1` | `S` | ✅ Livré |
| **US-F39** | En tant que candidat (tout secteur), je veux structurer mes missions/activités avec des tâches et sous-tâches (via des boutons `+`), voir les outils en badges sur chaque mission, et que l'import Markdown reconnaisse tout titre d'activité avec ses puces imbriquées | • Type `MissionTask` (`id`, `title`, `subtasks?: string[]`) sur `Mission.tasks`<br>• Éditeur hiérarchique `+ Ajouter une tâche` / `+ Sous-tâche` et aperçu en badges sur chaque mission dans `ResumeForm.tsx`<br>• Détection générique des titres d'activités (`**Titre**`, `Titre :`, `#### Titre`) et des puces/sous-puces dans `dossierMarkdownParser.ts`<br>• Rendu des tâches et sous-tâches dans `DossierCompetencesPDFTemplate.tsx` | `P1` | `M` | ✅ Livré |
| **US-F40** | En tant que candidat, je veux activer un **Mode Action** dans le chat IA pour modifier directement les champs de mon CV, de mon Dossier de Compétences (DC) et de ma Candidature ouverte depuis un prompt, avec possibilité d'annuler en 1 clic | • Sélecteur **Conseil / Action** (`aiChatActionService.ts`, `AIChatWidget.tsx`) persisté dans `localStorage` (`ats_ai_chat_mode`)<br>• Schéma structuré `resumePatch` (infos personnelles hors `photoUrl`, résumé, compétences CV/DC/fonctionnelles, expériences, contexte, missions, formations, projets, langues, intérêts) et `applicationPatch` (statut, salaire/TJM, notes, dossier, lettre, étapes d'entretien, suivi de carrière)<br>• Carte récapitulative des champs modifiés avec bouton **Annuler / Réappliquer** et toast réversible | `P1` | `M` | ✅ Livré |
| **US-F41** | En tant que candidat, je veux que l'assistant IA et le suivi de carrière pilotent l'ensemble de ma recherche (portefeuille de candidatures, relances, suivi de carrière général ou poste accepté, bilan de carrière et objectifs), afin de savoir où concentrer mon énergie et préparer mes échanges | `frontend/src/utils/aiContextBuilder.ts`, `frontend/src/utils/aiChatService.ts`, `frontend/src/utils/aiChatSuggestions.ts`, `frontend/src/utils/trackerHelpers.ts`, `frontend/src/components/Tracker/CareerTrackingCard.tsx`, `frontend/src/components/Tracker/ApplicationTracker.tsx`, `frontend/src/components/Tracker/ApplicationDetail.tsx`, `backend/.../V8__add_follow_up_dates.sql` | • Bloc `PORTEFEUILLE DE CANDIDATURES` et suivi de carrière général injectés dans le prompt système<br>• Dates de relance / dernier contact persistées (local + cloud) avec badges, section « Relances à faire » et champs dans le détail<br>• Suggestions rapides contextuelles par statut de candidature<br>• Suivi de carrière enrichi : objectifs, alerte d'échéance, bouton « Bilan de carrière IA » et prompt de relance | `cd frontend && npm test -- --run` (`followUpAndCareer.test.ts`, `aiChatSuggestions.test.ts`, `careerAndProfileValue.test.ts`) ; `cd frontend && npm run build` | `P1` | `M` | ✅ Livré |
