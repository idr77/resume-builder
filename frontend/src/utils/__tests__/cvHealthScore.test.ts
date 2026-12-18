import { describe, expect, it } from 'vitest';
import type { ResumeData } from '../../types/resume';
import { analyzeResumeMatch } from '../atsOptimizer';
import { computeCvHealthScore } from '../cvHealthScore';

const buildCompleteResume = (): ResumeData => ({
  language: 'en',
  personalInfo: {
    fullName: 'Alex Martin',
    jobTitle: 'Senior Software Engineer',
    email: 'alex.martin@example.com',
    phone: '+33 6 12 34 56 78',
    location: 'Paris, France',
    linkedin: 'linkedin.com/in/alexmartin',
    portfolio: 'alexmartin.dev',
  },
  summary:
    'Results-driven software engineer with eight years of experience designing, building, and operating scalable web platforms for international product teams. I lead cross-functional delivery, improve reliability and performance, mentor engineers, and align technical decisions with measurable business outcomes across cloud environments every single quarter.',
  experience: [
    {
      id: 'exp-1',
      company: 'Tech Corp',
      role: 'Senior Software Engineer',
      startDate: '2020',
      endDate: 'Present',
      current: true,
      description:
        '• Developed and deployed a resilient microservices platform that improved checkout performance by 40% for millions of customers.\n• Led a team of 6 engineers and coordinated architecture reviews across three product squads to deliver quarterly roadmap milestones.\n• Optimized cloud infrastructure costs and reduced monthly spending by 25% while maintaining high availability targets.',
      detailedDescription:
        'Owned platform reliability, observability, incident response, and technical documentation for the shared engineering organization.',
    },
    {
      id: 'exp-2',
      company: 'Cloud Studio',
      role: 'Software Engineer',
      startDate: '2017',
      endDate: '2020',
      current: false,
      description:
        '• Built internal developer tooling adopted by 120 engineers across five teams to standardize release workflows.\n• Managed the migration of legacy services to Kubernetes with zero downtime and improved deployment frequency by 60%.',
    },
    {
      id: 'exp-3',
      company: 'Data Works',
      role: 'Backend Developer',
      startDate: '2014',
      endDate: '2017',
      current: false,
      description:
        '• Spearheaded the design of a public API gateway serving 2000 requests per second with predictable latency.\n• Established automated testing practices that reduced production incidents by 35% within six months.\n• Negotiated vendor contracts and facilitated weekly planning sessions with stakeholders and designers.',
    },
  ],
  education: [
    {
      id: 'edu-1',
      school: 'University of Paris',
      degree: 'M.Sc. Computer Science',
      startDate: '2012',
      endDate: '2014',
      description:
        'Graduated with honors and focused on distributed systems, algorithms, software architecture, and database engineering through several research projects.',
    },
  ],
  skills: ['React', 'TypeScript', 'Node.js', 'Kubernetes', 'Docker', 'PostgreSQL'].map(
    (name, index) => ({ id: `skill-${index}`, name })
  ),
  dossierSkills: ['AWS', 'Terraform'],
  projects: [
    {
      id: 'project-1',
      name: 'Open Source Metrics',
      description:
        'Built an open source analytics toolkit that helps small teams visualize hiring pipelines and candidate progress.',
      technicalEnvironment: 'TypeScript, Node.js, PostgreSQL',
    },
    {
      id: 'project-2',
      name: 'Finance Dashboard',
      description:
        'Designed a personal finance dashboard using TypeScript and PostgreSQL with automated monthly reporting and budget alerts.',
      technicalEnvironment: 'React, TypeScript',
    },
  ],
  resumeLanguages: [
    { id: 'lang-1', name: 'English', level: 3 },
    { id: 'lang-2', name: 'French', level: 2 },
  ],
  interests: [
    { id: 'int-1', name: 'Open Source' },
    { id: 'int-2', name: 'Running' },
  ],
});

const buildEmptyResume = (): ResumeData => ({
  language: 'en',
  personalInfo: {
    fullName: '',
    jobTitle: '',
    email: '',
    phone: '',
    location: '',
  },
  summary: '',
  experience: [],
  education: [],
  skills: [],
  resumeLanguages: [],
  interests: [],
});

describe('computeCvHealthScore', () => {
  it('donne un score élevé et toutes les vérifications pass pour un CV complet', () => {
    const result = computeCvHealthScore(buildCompleteResume());

    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.level).toBe('excellent');
    expect(result.checks).toHaveLength(16);
    expect(result.checks.every((check) => check.status === 'pass')).toBe(true);
    expect(result.strengths).toHaveLength(16);
    expect(result.improvements).toEqual([]);
  });

  it('reste défensif sur un CV vide ou partiel sans planter', () => {
    const emptyResult = computeCvHealthScore(buildEmptyResume());
    const emptyIds = emptyResult.improvements.map((check) => check.id);

    expect(emptyResult.score).toBeGreaterThanOrEqual(0);
    expect(emptyResult.score).toBeLessThan(40);
    expect(emptyResult.level).toBe('low');
    expect(emptyIds).toContain('contactEmail');
    expect(emptyIds).toContain('experience');

    expect(() => computeCvHealthScore({} as ResumeData)).not.toThrow();
    const bareResult = computeCvHealthScore({} as ResumeData);
    expect(bareResult.score).toBeGreaterThanOrEqual(0);
    expect(bareResult.score).toBeLessThanOrEqual(100);
  });

  it('trie les améliorations par poids décroissant', () => {
    const result = computeCvHealthScore(buildEmptyResume());
    const weights = result.improvements.map((check) => check.weight);

    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  });

  it('met un avertissement (jamais un échec) quand les projets sont absents', () => {
    const resumeWithoutProjects: ResumeData = { ...buildCompleteResume(), projects: [] };
    const result = computeCvHealthScore(resumeWithoutProjects);
    const projectsCheck = result.checks.find((check) => check.id === 'projects');

    expect(projectsCheck).toBeDefined();
    expect(projectsCheck?.status).toBe('warn');
    expect(projectsCheck?.points).toBe(projectsCheck!.weight / 2);
    expect(result.improvements.map((check) => check.id)).toContain('projects');
  });

  it('réutilise les analyses contacts et verbes d’action de analyzeResumeMatch', () => {
    const resume = buildCompleteResume();
    const analysis = analyzeResumeMatch(resume, []);
    const result = computeCvHealthScore(resume);

    expect(analysis.actionVerbsAnalysis.count).toBeGreaterThanOrEqual(3);
    expect(result.checks.find((check) => check.id === 'contactEmail')?.status).toBe('pass');
    expect(result.checks.find((check) => check.id === 'contactPhone')?.status).toBe('pass');
    expect(result.checks.find((check) => check.id === 'actionVerbs')?.status).toBe('pass');

    const resumeWithoutContacts: ResumeData = {
      ...resume,
      personalInfo: { ...resume.personalInfo, email: '', phone: '' },
    };
    const withoutContacts = computeCvHealthScore(resumeWithoutContacts);
    const contactAnalysis = analyzeResumeMatch(resumeWithoutContacts, []).contactAnalysis;

    expect(contactAnalysis.hasEmail).toBe(false);
    expect(contactAnalysis.hasPhone).toBe(false);
    expect(withoutContacts.checks.find((check) => check.id === 'contactEmail')?.status).toBe('fail');
    expect(withoutContacts.checks.find((check) => check.id === 'contactPhone')?.status).toBe('fail');
    expect(withoutContacts.improvements.map((check) => check.id)).toEqual(
      expect.arrayContaining(['contactEmail', 'contactPhone'])
    );
  });

  it('propose des mots-clés manquants uniquement quand une offre est fournie', () => {
    const resume = buildCompleteResume();
    const withoutOffer = computeCvHealthScore(resume);
    expect(withoutOffer.suggestedKeywords).toEqual([]);

    const jobDescription =
      'We are looking for a platform engineer with Kubernetes, Docker, Terraform, AWS and Ansible experience.';
    const withOption = computeCvHealthScore(resume, { jobDescription });

    expect(withOption.suggestedKeywords).toContain('ansible');
    expect(withOption.suggestedKeywords).not.toContain('kubernetes');
    expect(withOption.suggestedKeywords).not.toContain('docker');
    // Le score intrinsèque ne dépend pas de l'offre.
    expect(withOption.score).toBe(withoutOffer.score);

    const withTargetDescription = computeCvHealthScore({
      ...resume,
      targetJobDescription: jobDescription,
    });
    expect(withTargetDescription.suggestedKeywords).toContain('ansible');
  });

  it('évalue la longueur du résumé et la longueur globale dans les bornes', () => {
    const base = buildCompleteResume();

    const mediumSummary = base.summary
      .split(/\s+/)
      .slice(0, 25)
      .join(' ');
    const warnResult = computeCvHealthScore({ ...base, summary: mediumSummary });
    expect(warnResult.checks.find((check) => check.id === 'summaryLength')?.status).toBe('warn');

    const shortResult = computeCvHealthScore({
      ...base,
      summary: 'Software engineer with eight years of experience.',
    });
    expect(shortResult.checks.find((check) => check.id === 'summaryLength')?.status).toBe('fail');

    const fullLength = computeCvHealthScore(base).checks.find((check) => check.id === 'length');
    expect(fullLength?.status).toBe('pass');

    const hugeResume: ResumeData = {
      ...base,
      summary: Array.from({ length: 1000 }, () => 'word').join(' '),
    };
    const hugeResult = computeCvHealthScore(hugeResume);
    expect(hugeResult.checks.find((check) => check.id === 'length')?.status).toBe('fail');
    expect(hugeResult.score).toBeGreaterThanOrEqual(0);
    expect(hugeResult.score).toBeLessThanOrEqual(100);
  });

  it('est déterministe et borne toujours le score entre 0 et 100', () => {
    const resume = buildCompleteResume();
    const first = computeCvHealthScore(resume);
    const second = computeCvHealthScore(resume);

    expect(second).toEqual(first);
    expect(first.score).toBeGreaterThanOrEqual(0);
    expect(first.score).toBeLessThanOrEqual(100);

    for (const check of first.checks) {
      expect(check.points).toBeGreaterThanOrEqual(0);
      expect(check.points).toBeLessThanOrEqual(check.weight);
    }
  });
});
