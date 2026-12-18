import { describe, expect, it } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import {
  mergeDossierIntoResume,
  parseDossierMarkdown,
  parseTechnicalEnvironmentTags,
} from '../dossierMarkdownParser';

const SAMPLE_DC_MARKDOWN = `# Dossier de Compétences — Jean Dupont - Architecte Java / React
**Expérience :** 9 ans
**Localisation :** Paris

## Synthèse
Architecte logiciel senior avec 9 ans d'expérience dans la conception de systèmes distribués et d'applications web.

## Compétences Techniques
- **Langages :** Java 25, TypeScript, SQL
- **Frameworks :** Spring Boot, React 19, Tailwind CSS
- **Cloud & DevOps :** Docker, Kubernetes, PostgreSQL

## Compétences Fonctionnelles
- Architecture microservices
- Pilotage technique d'équipe

## Expériences Professionnelles
### Senior Full Stack Engineer — Tech Solutions Inc. (2020 - Présent)
- Conception et migration d'une plateforme vers une architecture microservices.
- **Environnement technique :** Java 25, Spring Boot, React 19, PostgreSQL
- **Environnement fonctionnel :** Paiement en ligne, conformité DSP2

### Développeur Backend — FinTech Corp (2017 - 2020)
- Développement d'APIs REST haute disponibilité.
- **Environnement technique :** Java 17, Kafka, Docker

## Projets
### OpenATS (2024)
Outil open-source d'analyse de CV.
- **Environnement technique :** TypeScript, Vite, Vitest

## Formation
- Master Informatique — Université Paris-Saclay — 2016

## Langues
- Français : Natif
- Anglais : Courant (C1)
`;

describe('dossierMarkdownParser', () => {
  it('parses a complete Markdown Dossier de Compétences', () => {
    const parsed = parseDossierMarkdown(SAMPLE_DC_MARKDOWN);

    expect(parsed.fullName).toBe('Jean Dupont');
    expect(parsed.jobTitle).toBe('Architecte Java / React');
    expect(parsed.yearsOfExperience).toBe('9 ans');
    expect(parsed.location).toBe('Paris');
    expect(parsed.summary).toContain('Architecte logiciel senior');

    expect(parsed.skills).toEqual(
      expect.arrayContaining(['Java 25', 'TypeScript', 'Spring Boot', 'React 19', 'Docker'])
    );
    expect(parsed.functionalSkills).toEqual([
      'Architecture microservices',
      "Pilotage technique d'équipe",
    ]);

    expect(parsed.experiences).toHaveLength(2);
    expect(parsed.experiences[0].company).toBe('Tech Solutions Inc.');
    expect(parsed.experiences[0].role).toBe('Senior Full Stack Engineer');
    expect(parsed.experiences[0].current).toBe(true);
    expect(parsed.experiences[0].technicalEnvironment).toBe(
      'Java 25, Spring Boot, React 19, PostgreSQL'
    );
    expect(parsed.experiences[0].functionalEnvironment).toBe('Paiement en ligne, conformité DSP2');

    expect(parsed.projects).toHaveLength(1);
    expect(parsed.projects[0].name).toBe('OpenATS');
    expect(parsed.projects[0].period).toBe('2024');

    expect(parsed.education).toHaveLength(1);
    expect(parsed.education[0].degree).toBe('Master Informatique');
    expect(parsed.education[0].school).toBe('Université Paris-Saclay');

    expect(parsed.languages).toEqual([
      { name: 'Français', level: 3 },
      { name: 'Anglais', level: 3 },
    ]);
  });

  it('merges parsed DC into existing ResumeData without duplicates and enriches matching experience', () => {
    const base: ResumeData = {
      ...initialResumeState,
      skills: [{ id: 's-1', name: 'React 19' }],
      functionalSkills: ['Architecture microservices'],
    };

    const parsed = parseDossierMarkdown(SAMPLE_DC_MARKDOWN);
    const { next, stats } = mergeDossierIntoResume(base, parsed);

    // Existing Tech Solutions Inc. experience should be enriched, FinTech Corp added
    expect(stats.experiencesUpdated).toBe(1);
    expect(stats.experiencesAdded).toBe(1);
    expect(next.experience).toHaveLength(2);
    expect(next.experience[0].technicalEnvironment).toBe(
      'Java 25, Spring Boot, React 19, PostgreSQL'
    );
    expect(next.experience[1].company).toBe('FinTech Corp');

    // CV skills remain untouched; DC skills go into dossierSkills
    expect(next.skills).toHaveLength(1);
    expect(next.dossierSkills?.length).toBeGreaterThan(0);
    expect(stats.skillsAdded).toBeGreaterThan(0);

    // Architecture microservices was already present
    expect(stats.functionalSkillsAdded).toBe(1);
    expect(next.functionalSkills).toHaveLength(2);

    expect(stats.yearsUpdated).toBe(true);
    expect(next.personalInfo.yearsOfExperience).toBe('9 ans');
    expect(stats.projectsAdded).toBe(1);
    expect(stats.educationAdded).toBe(1);
    expect(stats.languagesAdded).toBe(2);
  });

  it('handles empty or unstructured markdown gracefully', () => {
    const parsed = parseDossierMarkdown('   ');
    expect(parsed.experiences).toEqual([]);
    expect(parsed.skills).toEqual([]);
    expect(parsed.projects).toEqual([]);
  });

  it('extracts deduplicated badge tags from categorized technical environment strings', () => {
    const raw =
      'Langages : Java 21, Python 3.13 | Frameworks : Quarkus, Spring Boot | Outils : Git, GitHub, Java 21';
    expect(parseTechnicalEnvironmentTags(raw)).toEqual([
      'Java 21',
      'Python 3.13',
      'Quarkus',
      'Spring Boot',
      'Git',
      'GitHub',
    ]);
    expect(parseTechnicalEnvironmentTags('')).toEqual([]);
  });

  it('parses bold Mission sub-headings inside an experience and preserves existing CV description on merge', () => {
    const md = `## Expériences Professionnelles
### Senior Full Stack Engineer — Tech Solutions Inc. (02/2025 - 03/2026)
**Mission à la Direction de l'innovation (Janv 2026 - Mar 2026)**
- Refonte backend Python FastAPI
- **Environnement technique :** Python 3.13, FastAPI
**Mission chez Airbus Defence (Fév 2025 - Déc 2025)**
- Développement Java Card
- **Environnement technique :** Java 17, Eclipse
`;
    const parsed = parseDossierMarkdown(md);
    expect(parsed.experiences).toHaveLength(1);
    expect(parsed.experiences[0].missions).toHaveLength(2);
    expect(parsed.experiences[0].missions?.[0].title).toBe("Mission à la Direction de l'innovation");
    expect(parsed.experiences[0].missions?.[0].period).toBe('Janv 2026 - Mar 2026');
    expect(parsed.experiences[0].missions?.[0].technicalEnvironment).toBe('Python 3.13, FastAPI');
    expect(parsed.experiences[0].missions?.[1].title).toBe('Mission chez Airbus Defence');

    const { next } = mergeDossierIntoResume(initialResumeState, parsed);
    // Existing CV description must NOT be overwritten
    expect(next.experience[0].description).toBe(initialResumeState.experience[0].description);
    expect(next.experience[0].missions).toHaveLength(2);
  });

  it('parses real-world DC without duplicating existing experiences or breaking on Formation inside a mission', () => {
    const plainDc = `# Dossier de compétences

Profil
Nom / Prénom : MARTIN Alex
Titre : Chef de projet digital
Expérience : 6 ans
Compétences techniques
Outils : Notion, Figma, Jira
Formations
2023 : Certification Agile
2019 : Master Management de Projets – Université de Lyon
Expériences Professionnelles
ENTREPRISE-A — Consultant (03/2022 à 05/2024)
Mission chez Client Un (Janv 2023 – Mai 2024)
Pilotage de la refonte du portail client.
Environnement technique : Outils : Figma, Jira | Méthodes : Kanban
Environnement fonctionnel : Travail hybride.
Mission chez Client Deux (Mar 2022 – Déc 2022)
Formation interne outils.
Coordination des ateliers utilisateurs.
Environnement technique : Outils : Notion, Miro
ENTREPRISE-B — Chargé de projet (01/2020 à 02/2022)
Suivi des livrables et animation des comités.
Environnement technique : Outils : Excel, PowerBI
ENTREPRISE-C — Analyste junior (09/2018 à 12/2019)
Rédaction des spécifications fonctionnelles.
Environnement technique : Outils : Confluence, SQL
`;
    const parsed = parseDossierMarkdown(plainDc);
    expect(parsed.yearsOfExperience).toBe('6 ans');
    expect(parsed.education).toHaveLength(2);
    expect(parsed.education[1].degree).toBe('Master Management de Projets');
    expect(parsed.education[1].endDate).toBe('2019');

    // Must have exactly 3 experiences, NOT broken by "Formation interne outils."
    expect(parsed.experiences).toHaveLength(3);
    expect(parsed.experiences[0].company).toBe('ENTREPRISE-A');
    expect(parsed.experiences[0].role).toBe('Consultant');
    expect(parsed.experiences[0].missions).toHaveLength(2);
    expect(parsed.experiences[0].missions?.[1].description).toContain('Formation interne outils.');
    expect(parsed.experiences[1].company).toBe('ENTREPRISE-B');
    expect(parsed.experiences[2].company).toBe('ENTREPRISE-C');

    // Merge against an existing CV that already has those 3 companies and Master
    const existingCv: ResumeData = {
      ...initialResumeState,
      experience: [
        {
          id: 'e1',
          company: 'ENTREPRISE-A',
          role: 'Consultant',
          startDate: '2022',
          endDate: '2024',
          current: false,
          description: 'Short CV summary A',
        },
        {
          id: 'e2',
          company: 'ENTREPRISE-B',
          role: 'Chargé de projet',
          startDate: '2020',
          endDate: '2022',
          current: false,
          description: 'Short CV summary B',
        },
        {
          id: 'e3',
          company: 'ENTREPRISE-C',
          role: 'Analyste',
          startDate: '2018',
          endDate: '2019',
          current: false,
          description: 'Short CV summary C',
        },
      ],
      education: [
        {
          id: 'ed1',
          school: 'Université de Lyon',
          degree: 'Master Management de Projets',
          startDate: '2017',
          endDate: '2019',
          description: '',
        },
      ],
    };

    const { next, stats } = mergeDossierIntoResume(existingCv, parsed);
    expect(stats.experiencesAdded).toBe(0);
    expect(stats.experiencesUpdated).toBe(3);
    expect(next.experience).toHaveLength(3);
    expect(next.experience[0].description).toBe('Short CV summary A');
    expect(next.experience[0].missions).toHaveLength(2);
    // Master is deduplicated, only Certification Agile is added with showInCv: false
    expect(stats.educationAdded).toBe(1);
    expect(next.education).toHaveLength(2);
    expect(next.education[1].showInCv).toBe(false);
  });

  it('parses generic non-ESN activity/mission headings with tasks and indented subtasks', () => {
    const md = `## Expériences Professionnelles
### Responsable Produit — Entreprise Demo (2021 - 2024)
**Pilotage de la feuille de route**
- Définition des objectifs trimestriels
  - Ateliers avec les parties prenantes
  - Priorisation du backlog
- Suivi des indicateurs de performance
- **Outils & Environnement :** Notion, Jira, Figma
**Coordination des lancements :**
- Planification des mises en production
  - Rédaction des notes de version
`;
    const parsed = parseDossierMarkdown(md);
    expect(parsed.experiences).toHaveLength(1);
    const missions = parsed.experiences[0].missions || [];
    expect(missions).toHaveLength(2);

    expect(missions[0].title).toBe('Pilotage de la feuille de route');
    expect(missions[0].tasks).toHaveLength(2);
    expect(missions[0].tasks?.[0].title).toBe('Définition des objectifs trimestriels');
    expect(missions[0].tasks?.[0].subtasks).toEqual([
      'Ateliers avec les parties prenantes',
      'Priorisation du backlog',
    ]);
    expect(missions[0].tasks?.[1].title).toBe('Suivi des indicateurs de performance');
    expect(missions[0].technicalEnvironment).toBe('Notion, Jira, Figma');

    expect(missions[1].title).toBe('Coordination des lancements');
    expect(missions[1].tasks?.[0].title).toBe('Planification des mises en production');
    expect(missions[1].tasks?.[0].subtasks).toEqual(['Rédaction des notes de version']);
  });

  it('splits initial context bullets from inline bold bullet missions (* **Title** (tools) : task 1, task 2)', () => {
    const md = `## Expériences Professionnelles
### Responsable Logistique — Société Alpha (2020 - 2023)
* Supervision d'une équipe de 5 coordinateurs sur le site nord.
* Gestion des flux entrants et sortants pour un entrepôt régional.
* **Optimisation des tournées** (SAP, Excel, PowerBI) : Analyse des retards, refonte des créneaux (matin, après-midi), suivi des KPI.
* **Gestion des fournisseurs** : Négociation des contrats, audit qualité.
* Mise en place du reporting hebdomadaire.
* **Points clés** : Environnement exigeant, délais serrés.
`;
    const parsed = parseDossierMarkdown(md);
    expect(parsed.experiences).toHaveLength(1);
    const exp = parsed.experiences[0];

    expect(exp.detailedDescription).toContain("Supervision d'une équipe de 5 coordinateurs");
    expect(exp.detailedDescription).toContain('Points clés');
    expect(exp.detailedDescription).not.toContain('Optimisation des tournées');

    expect(exp.missions).toHaveLength(2);
    expect(exp.missions?.[0].title).toBe('Optimisation des tournées');
    expect(exp.missions?.[0].technicalEnvironment).toBe('SAP, Excel, PowerBI');
    expect(exp.missions?.[0].tasks?.map((t) => t.title)).toEqual([
      'Analyse des retards',
      'refonte des créneaux (matin, après-midi)',
      'suivi des KPI',
    ]);

    expect(exp.missions?.[1].title).toBe('Gestion des fournisseurs');
    expect(exp.missions?.[1].tasks?.map((t) => t.title)).toEqual([
      'Négociation des contrats',
      'audit qualité',
      'Mise en place du reporting hebdomadaire.',
    ]);
  });
});
