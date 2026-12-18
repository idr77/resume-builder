import { describe, expect, it } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import {
  countSummaryWords,
  diffResumeVersions,
  formatWordCountDelta,
} from '../versionDiff';

function makeResume(overrides: Partial<ResumeData> = {}): ResumeData {
  return JSON.parse(JSON.stringify({ ...initialResumeState, ...overrides })) as ResumeData;
}

function sectionIds(data: ResumeData, other: ResumeData): string[] {
  return diffResumeVersions(data, other).sections.map((s) => s.id);
}

function entriesOf(data: ResumeData, other: ResumeData, sectionId: string) {
  const diff = diffResumeVersions(data, other);
  return diff.sections.find((s) => s.id === sectionId)?.entries ?? [];
}

describe('versionDiff — versions identiques', () => {
  it('ne signale aucune différence pour deux CV identiques', () => {
    const a = makeResume();
    const b = makeResume();
    const diff = diffResumeVersions(a, b);
    expect(diff.hasChanges).toBe(false);
    expect(diff.totalChanges).toBe(0);
    expect(diff.sections).toEqual([]);
  });

  it('tolère des valeurs undefined et des tableaux absents', () => {
    const a = {
      language: 'en',
      personalInfo: { fullName: 'Ada', jobTitle: '', email: '', phone: '', location: '' },
      summary: '',
      experience: [],
      education: [],
      skills: [],
      resumeLanguages: [],
      interests: [],
    } as unknown as ResumeData;
    const b = { ...a, projects: undefined, targetJobDescription: undefined } as unknown as ResumeData;
    const diff = diffResumeVersions(a, b);
    expect(diff.hasChanges).toBe(false);
  });

  it('accepte des entrées null/undefined sans planter', () => {
    const diff = diffResumeVersions(null, undefined);
    expect(diff.hasChanges).toBe(false);
  });
});

describe('versionDiff — identité, résumé et offre cible', () => {
  it('détecte les champs d’identité modifiés dans un ordre stable', () => {
    const a = makeResume();
    const b = makeResume({
      personalInfo: {
        ...a.personalInfo,
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
      },
    });
    const entries = entriesOf(a, b, 'identity');
    expect(entries).toEqual([
      { kind: 'modified', label: 'Full name', detail: 'Jane Doe → Ada Lovelace' },
      {
        kind: 'modified',
        label: 'Email',
        detail: 'jane.doe@example.com → ada@example.com',
      },
    ]);
  });

  it('accepte des libellés de champs localisés', () => {
    const a = makeResume();
    const b = makeResume({ personalInfo: { ...a.personalInfo, fullName: 'Ada Lovelace' } });
    const diff = diffResumeVersions(a, b, {
      fieldLabels: { fullName: 'Nom complet' },
    });
    expect(diff.sections[0].entries[0].label).toBe('Nom complet');
  });

  it('signale la variation du nombre de mots du résumé', () => {
    const a = makeResume({ summary: 'Un deux trois' });
    const b = makeResume({ summary: 'Un deux trois quatre cinq' });
    const entries = entriesOf(a, b, 'summary');
    expect(entries).toHaveLength(1);
    expect(entries[0].kind).toBe('modified');
    expect(entries[0].detail).toBe('3 → 5 (+2)');
    expect(countSummaryWords(' a  b ')).toBe(2);
    expect(formatWordCountDelta('a b c', 'a')).toBe('3 → 1 (-2)');
  });

  it('compare l’offre cible (titre et description)', () => {
    const a = makeResume({ targetJobTitle: 'Dev', targetJobDescription: 'React TypeScript' });
    const b = makeResume({ targetJobTitle: 'Lead Dev', targetJobDescription: '' });
    const entries = entriesOf(a, b, 'targetJob');
    expect(entries).toEqual([
      {
        kind: 'modified',
        label: 'Target job title',
        detail: 'Dev → Lead Dev',
      },
      {
        kind: 'modified',
        label: 'Target job description',
        detail: '2 → 0 (-2)',
      },
    ]);
  });
});

describe('versionDiff — expériences', () => {
  it('détecte ajout, suppression et modification (appariement par id)', () => {
    const a = makeResume({
      experience: [
        {
          id: 'exp-1',
          company: 'Acme',
          role: 'Dev',
          startDate: '2020',
          endDate: '2022',
          current: false,
          description: 'Code',
        },
        {
          id: 'exp-2',
          company: 'Beta',
          role: 'Lead',
          startDate: '2018',
          endDate: '2020',
          current: false,
          description: 'Lead',
        },
      ],
    });
    const b = makeResume({
      experience: [
        {
          id: 'exp-1',
          company: 'Acme',
          role: 'Senior Dev',
          startDate: '2020',
          endDate: '2023',
          current: true,
          description: 'Code',
        },
        {
          id: 'exp-3',
          company: 'Gamma',
          role: 'Architect',
          startDate: '2023',
          endDate: 'Present',
          current: true,
          description: 'Arch',
        },
      ],
    });
    const entries = entriesOf(a, b, 'experience');
    expect(entries).toEqual([
      { kind: 'added', label: 'Architect — Gamma' },
      { kind: 'removed', label: 'Lead — Beta' },
      {
        kind: 'modified',
        label: 'Dev — Acme',
        detail: 'Role · End date · Current position',
      },
    ]);
  });

  it('apparie par poste + entreprise quand les ids changent', () => {
    const a = makeResume({
      experience: [
        {
          id: 'old-id',
          company: 'Acme',
          role: 'Dev',
          startDate: '2020',
          endDate: '2022',
          current: false,
          description: 'Code',
        },
      ],
    });
    const b = makeResume({
      experience: [
        {
          id: 'new-id',
          company: 'acme',
          role: 'Dev',
          startDate: '2020',
          endDate: '2022',
          current: false,
          description: 'Code revu',
        },
      ],
    });
    const entries = entriesOf(a, b, 'experience');
    expect(entries).toEqual([
      { kind: 'modified', label: 'Dev — Acme', detail: 'Company · Description' },
    ]);
  });

  it('détecte les missions modifiées', () => {
    const a = makeResume({
      experience: [
        {
          id: 'exp-1',
          company: 'Acme',
          role: 'Dev',
          startDate: '2020',
          endDate: '2022',
          current: false,
          description: 'Code',
          missions: [{ id: 'm1', title: 'API', description: 'REST' }],
        },
      ],
    });
    const b = makeResume({
      experience: [
        {
          id: 'exp-1',
          company: 'Acme',
          role: 'Dev',
          startDate: '2020',
          endDate: '2022',
          current: false,
          description: 'Code',
          missions: [{ id: 'm1', title: 'API', description: 'GraphQL' }],
        },
      ],
    });
    expect(entriesOf(a, b, 'experience')).toEqual([
      { kind: 'modified', label: 'Dev — Acme', detail: 'Missions' },
    ]);
  });

  it('ignore le réordonnancement des expériences inchangées', () => {
    const exp1 = {
      id: 'exp-1',
      company: 'Acme',
      role: 'Dev',
      startDate: '2020',
      endDate: '2022',
      current: false,
      description: 'Code',
    };
    const exp2 = {
      id: 'exp-2',
      company: 'Beta',
      role: 'Lead',
      startDate: '2018',
      endDate: '2020',
      current: false,
      description: 'Lead',
    };
    const a = makeResume({ experience: [exp1, exp2] });
    const b = makeResume({ experience: [exp2, exp1] });
    expect(diffResumeVersions(a, b).hasChanges).toBe(false);
  });
});

describe('versionDiff — autres sections', () => {
  it('compare formations (ajout, suppression, modification)', () => {
    const a = makeResume({
      education: [
        {
          id: 'edu-1',
          school: 'Uni',
          degree: 'BSc',
          startDate: '2012',
          endDate: '2016',
          description: 'Honors',
        },
      ],
    });
    const b = makeResume({
      education: [
        {
          id: 'edu-1',
          school: 'Uni',
          degree: 'MSc',
          startDate: '2012',
          endDate: '2018',
          description: 'Honors',
        },
      ],
    });
    expect(entriesOf(a, b, 'education')).toEqual([
      {
        kind: 'modified',
        label: 'BSc — Uni',
        detail: 'Degree · End date',
      },
    ]);
  });

  it('compare compétences par nom (ajout/retrait, insensible à la casse)', () => {
    const a = makeResume({
      skills: [
        { id: 's1', name: 'React' },
        { id: 's2', name: 'TypeScript' },
      ],
    });
    const b = makeResume({
      skills: [
        { id: 's9', name: 'react' },
        { id: 's3', name: 'Docker' },
      ],
    });
    expect(entriesOf(a, b, 'skills')).toEqual([
      { kind: 'added', label: 'Docker' },
      { kind: 'removed', label: 'TypeScript' },
    ]);
  });

  it('compare langues (niveau modifié, ajout, retrait)', () => {
    const a = makeResume({
      resumeLanguages: [
        { id: 'l1', name: 'English', level: 3 },
        { id: 'l2', name: 'French', level: 2 },
      ],
    });
    const b = makeResume({
      resumeLanguages: [
        { id: 'l1', name: 'English', level: 2 },
        { id: 'l3', name: 'Spanish', level: 1 },
      ],
    });
    expect(entriesOf(a, b, 'languages')).toEqual([
      { kind: 'added', label: 'Spanish' },
      { kind: 'removed', label: 'French' },
      { kind: 'modified', label: 'English', detail: 'Level: 3 → 2' },
    ]);
  });

  it('compare projets et centres d’intérêt', () => {
    const a = makeResume({
      projects: [
        {
          id: 'p1',
          name: 'Portfolio',
          description: 'Site perso',
          link: 'a.dev',
        },
      ],
      interests: [
        { id: 'i1', name: 'Photography' },
        { id: 'i2', name: 'Hiking' },
      ],
    });
    const b = makeResume({
      projects: [
        {
          id: 'p1',
          name: 'Portfolio',
          description: 'Site perso',
          link: 'b.dev',
        },
        { id: 'p2', name: 'CLI', description: 'Outil' },
      ],
      interests: [{ id: 'i1', name: 'Photography' }],
    });
    expect(entriesOf(a, b, 'projects')).toEqual([
      { kind: 'added', label: 'CLI' },
      { kind: 'modified', label: 'Portfolio', detail: 'Link' },
    ]);
    expect(entriesOf(a, b, 'interests')).toEqual([{ kind: 'removed', label: 'Hiking' }]);
  });

  it('produit des sections ordonnées avec compteurs cohérents', () => {
    const a = makeResume();
    const b = makeResume({
      personalInfo: { ...a.personalInfo, fullName: 'Ada Lovelace' },
      summary: 'Nouveau résumé plus long',
      skills: [...a.skills, { id: 'sk-4', name: 'Docker' }],
    });
    expect(sectionIds(a, b)).toEqual(['identity', 'summary', 'skills']);
    const diff = diffResumeVersions(a, b);
    expect(diff.totalChanges).toBe(3);
    for (const section of diff.sections) {
      expect(section.count).toBe(section.entries.length);
    }
  });
});
