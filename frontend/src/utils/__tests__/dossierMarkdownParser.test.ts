import { describe, expect, it } from 'vitest';
import { initialResumeState, type ResumeData } from '../../types/resume';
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

    // React 19 was already present, so it shouldn't be duplicated
    const reactCount = next.skills.filter((s) => s.name.toLowerCase() === 'react 19').length;
    expect(reactCount).toBe(1);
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
});
