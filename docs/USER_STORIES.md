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

---

### EPIC-F3 — Job Tracker, Lettres de Motivation & Simulateur Salarial *(P1 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F06** | **En tant que** candidat, **je veux** suivre mes candidatures, associer un CV dédié, gérer les étapes d'entretien avec notes et exporter vers OneNote, **afin de** centraliser ma recherche d'emploi. | `P1` | `L` | ✅ Livré |
| **US-F07** | **En tant que** candidat, **je veux** générer et stocker une lettre de motivation PDF épurée par candidature (sans placeholders génériques), **afin de** candidater rapidement avec un ton naturel. | `P1` | `M` | ✅ Livré |
| **US-F08** | **En tant que** candidat, **je veux** simuler et estimer mon salaire CDI ou TJM Freelance via l'IA selon le poste et l'entreprise, **afin de** préparer ma négociation. | `P1` | `M` | ✅ Livré |

---

### EPIC-F4 — Assistant Carrière IA & Modèles Gemini Modernes *(P1 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F09** | **En tant que** candidat, **je veux** une bulle de chat IA en bas à droite contextualisée sur mon CV et l'offre/candidature active, **afin de** poser des questions sur mes compétences, mon salaire et mes entretiens. | `P1` | `M` | ✅ Livré |
| **US-F10** | **En tant qu'** utilisateur, **je veux** choisir dynamiquement un modèle Gemini récent (`Gemini 4 Hydrogen` par défaut, `3.5 Flash Lite`, `4 Argon` ou libre), **afin d'** adapter qualité et rapidité. | `P1` | `S` | ✅ Livré |

---

### EPIC-F5 — Cloud Hybride & Responsive Mobile *(P0 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F11** | **En tant qu'** utilisateur auto-hébergé, **je veux** une page de connexion/inscription lorsque le serveur Cloud est détecté avec synchronisation PostgreSQL, **afin de** retrouver mes CVs et candidatures sur tous mes appareils. | `P0` | `L` | ✅ Livré |
| **US-F12** | **En tant qu'** utilisateur mobile, **je veux** une interface responsive claire et lisible sur smartphone et petite fenêtre, **afin de** consulter et éditer mes candidatures partout. | `P0` | `M` | ✅ Livré |

---

### EPIC-F6 — Refonte Ergonomique Desktop *(P1 — ✅ Livré)*

| ID | User Story fonctionnelle | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-F13** | **En tant qu'** utilisateur desktop, **je veux** naviguer par modes de travail ciblés (`Éditeur CV`, `Matching ATS`, `Aperçu & Export`, `Candidatures`) avec un gestionnaire de versions en modale et des contrôles de style repliables, **afin d'** éliminer la surcharge visuelle. | `P1` | `M` | ✅ Livré |

---

## 4. EPICs Techniques

| EPIC Tech | Sert | Objectif technique | Priorité | Charge | Statut |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **EPIC-T1** | Socle | Front-end React 19 / Vite 8 / Tailwind v4 / Vitest + Back-end Spring Boot / PostgreSQL / JWT / AES-256-GCM | `P0` | `L` | ✅ Livré |
| **EPIC-T2** | `EPIC-F4` | Proxy LLM multi-modèles (`LlmController`, `AiGatewayService`, `GeminiLlmClient`) + migration `gemini-4-hydrogen` | `P1` | `M` | ✅ Livré |
| **EPIC-T3** | Infra VM | Déploiement Docker Compose, reverse proxy Nginx indépendant (`~/reverse-proxy/`, port 80), isolation réseau et auto-restart au boot | `P0` | `M` | ✅ Livré |
| **EPIC-T4** | Maintenabilité | Migration Back-end **Java 25 (LTS) + Spring Boot 4.1.2 + Hibernate ORM 7** (`open-in-view: false`) + mise à jour dépendances npm | `P1` | `M` | ✅ Livré |
| **EPIC-T5** | Qualité & Traçabilité | Gouvernance dépôt (`AGENTS.md`, `docs/*`, `.env.example`, hygiène Git), **Flyway** (`ddl-auto: validate`), tests back-end JUnit/MockMvc, CI GitHub Actions et code-splitting Vite | `P1` | `M` | ✅ Livré |

### Détail de `EPIC-T5` (Qualité, Traçabilité & Industrialisation)

| ID | User Story technique | Priorité | Charge | Statut |
| :--- | :--- | :---: | :---: | :--- |
| **US-T01** | Structurer la gouvernance du dépôt (`AGENTS.md`, `README.md`, `docs/README.md`, `ARCHITECTURE.md`, `FEATURES.md`, `USER_STORIES.md`, `BUGFIXES.md`, `COMMIT_LOG.md`, `.env.example`) et nettoyer les artefacts trackés (`backend/target/`) | `P0` | `S` | ✅ Livré |
| **US-T02** | Ajouter des migrations SQL **Flyway** sur le back-end (`V1__init_schema.sql`, `baseline-on-migrate: true`, `ddl-auto: validate`) pour remplacer `ddl-auto: update` | `P1` | `M` | ✅ Livré |
| **US-T03** | Ajouter une suite de tests back-end JUnit 5 / Mockito / `@WebMvcTest` / `@SpringBootTest` Flyway (`backend/src/test/`) | `P1` | `M` | ✅ Livré |
| **US-T04** | Mettre en place une CI GitHub Actions (`.github/workflows/ci.yml`) : `npm test`, `npm run build`, `mvn test`, validation `docker-compose.yml` | `P1` | `S` | ✅ Livré |
| **US-T05** | Optimiser la taille du bundle front-end via *code-splitting* (`React.lazy` sur `PdfStudio` / `@react-pdf/renderer`) | `P2` | `S` | ✅ Livré |
