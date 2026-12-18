// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResumeData } from '../../types/resume';
import { BillingApiError } from '../../types/billing';
import { apiService, type SavedVersion } from '../apiService';
import { callFeatureLlm } from '../aiFeatureClient';
import {
  addDaysIso,
  buildDedicatedResumeData,
  buildLocalCoverLetter,
  buildQuickApplyDefaults,
  buildQuickApplyFollowUpMessage,
  buildQuickApplyVersionName,
  createQuickApply,
  generateQuickApplyLetter,
  QuickApplyValidationError,
  todayIso,
  type QuickApplyInput,
} from '../quickApply';
import {
  LOCAL_APPLICATIONS_KEY,
  LOCAL_VERSIONS_KEY,
  readLocalApplications,
  readLocalVersions,
  readPendingSync,
} from '../syncHelpers';

vi.mock('../apiService', () => ({
  apiService: {
    isLoggedIn: vi.fn(),
    saveVersion: vi.fn(),
    saveApplication: vi.fn(),
  },
}));

vi.mock('../aiFeatureClient', () => ({
  callFeatureLlm: vi.fn(),
}));

function makeResume(overrides: Partial<ResumeData> = {}): ResumeData {
  return {
    language: 'fr',
    personalInfo: {
      fullName: 'Alice Martin',
      jobTitle: 'Développeuse Full Stack',
      email: 'alice@example.com',
      phone: '0612345678',
      location: 'Lyon',
    },
    summary: 'Développeuse avec 6 ans d’expérience.',
    experience: [
      {
        id: 'exp-1',
        company: 'Beta Tech',
        role: 'Développeuse Front-end',
        startDate: '2021',
        endDate: 'Présent',
        current: true,
        description: 'Applications React et TypeScript.',
      },
    ],
    education: [
      {
        id: 'edu-1',
        school: 'Université de Lyon',
        degree: 'Master Informatique',
        startDate: '2016',
        endDate: '2018',
        description: '',
      },
    ],
    skills: [
      { id: 'sk-1', name: 'React' },
      { id: 'sk-2', name: 'TypeScript' },
      { id: 'sk-3', name: 'Node.js' },
    ],
    resumeLanguages: [{ id: 'lang-1', name: 'Français', level: 3 }],
    interests: [{ id: 'int-1', name: 'Vélo' }],
    targetJobDescription:
      'Entreprise : Acme\nPoste : Développeuse React\nNous recherchons React et TypeScript.',
    targetJobTitle: 'Développeuse React',
    ...overrides,
  };
}

function makeInput(overrides: Partial<QuickApplyInput> = {}): QuickApplyInput {
  return {
    companyName: 'Acme',
    roleTitle: 'Développeuse React',
    location: 'Paris',
    contractType: 'cdi',
    salary: '55 000 €',
    createVersion: true,
    versionName: '',
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 18, 10, 0, 0));
  vi.resetAllMocks();
  vi.mocked(apiService.isLoggedIn).mockReturnValue(false);
  vi.mocked(callFeatureLlm).mockRejectedValue(new Error('AI unavailable'));
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe('quickApply — defaults & version name', () => {
  it('builds defaults from the target job description and target title', () => {
    const resume = makeResume();
    const defaults = buildQuickApplyDefaults(resume, 'fr');
    expect(defaults.companyName).toBe('Acme');
    expect(defaults.roleTitle).toBe('Développeuse React');
    expect(defaults.location).toBe('');
    expect(defaults.contractType).toBe('');
    expect(defaults.salary).toBe('');
    expect(defaults.createVersion).toBe(true);
    expect(defaults.versionName).toBe('');
  });

  it('handles missing target data defensively', () => {
    const resume = makeResume({ targetJobDescription: '', targetJobTitle: undefined });
    const defaults = buildQuickApplyDefaults(resume, 'en');
    expect(defaults.companyName).toBe('');
    expect(defaults.roleTitle).toBe('');
  });

  it('builds a localized and truncated version name with fallbacks', () => {
    const fr = buildQuickApplyVersionName({ roleTitle: 'Développeuse React', companyName: 'Acme' }, 'fr');
    expect(fr).toBe('Développeuse React — Acme (Candidature)');

    const en = buildQuickApplyVersionName({ roleTitle: 'React Developer', companyName: 'Acme' }, 'en');
    expect(en).toBe('React Developer — Acme (Application)');

    const fallback = buildQuickApplyVersionName({ roleTitle: '', companyName: '' }, 'fr');
    expect(fallback).toContain('(Candidature)');
    expect(fallback.length).toBeLessThanOrEqual(80);

    const longName = buildQuickApplyVersionName(
      {
        roleTitle: 'Développeuse Full Stack Senior spécialisée en architectures distribuées',
        companyName: 'Entreprise avec un très long nom international',
      },
      'fr'
    );
    expect(longName.length).toBeLessThanOrEqual(80);
    expect(longName.endsWith('(Candidature)')).toBe(true);
  });
});

describe('quickApply — dedicated resume data', () => {
  it('deep clones all sections and updates target fields without inventing jobTitle', () => {
    const resume = makeResume();
    const dedicated = buildDedicatedResumeData(
      resume,
      makeInput({ roleTitle: 'Lead Front-end' })
    );

    expect(dedicated).not.toBe(resume);
    expect(dedicated.personalInfo).not.toBe(resume.personalInfo);
    expect(dedicated.experience).not.toBe(resume.experience);
    expect(dedicated.targetJobTitle).toBe('Lead Front-end');
    expect(dedicated.targetJobDescription).toBe(resume.targetJobDescription);
    expect(dedicated.personalInfo.jobTitle).toBe(resume.personalInfo.jobTitle);
    expect(dedicated.education).toEqual(resume.education);
    expect(dedicated.skills).toEqual(resume.skills);
    expect(dedicated.resumeLanguages).toEqual(resume.resumeLanguages);
    expect(dedicated.interests).toEqual(resume.interests);

    dedicated.skills[0].name = 'Modifié';
    expect(resume.skills[0].name).toBe('React');
  });
});

describe('quickApply — local cover letter', () => {
  it('generates a French body-only letter without brackets or headers', () => {
    const resume = makeResume();
    const letter = buildLocalCoverLetter(resume, makeInput(), 'fr');

    expect(letter.startsWith('Madame, Monsieur,')).toBe(true);
    expect(letter).toContain('Acme');
    expect(letter).toContain('Développeuse React');
    expect(letter).toContain('Alice Martin');
    expect(letter).toContain('React');
    expect(letter).not.toContain('[');
    expect(letter).not.toContain(']');
    expect(letter).not.toMatch(/^Objet\s*:/m);
    expect(letter).not.toContain('**');
    expect(letter).not.toMatch(/^#/m);
    expect(letter).not.toContain('{{');
  });

  it('generates an English letter with the expected salutation and closing', () => {
    const resume = makeResume({ language: 'en' });
    const letter = buildLocalCoverLetter(resume, makeInput(), 'en');

    expect(letter.startsWith('Dear Hiring Team,')).toBe(true);
    expect(letter).toContain('Acme');
    expect(letter).toContain('Développeuse React');
    expect(letter).toContain('Alice Martin');
    expect(letter).toContain('Sincerely,');
    expect(letter).not.toContain('[');
    expect(letter).not.toContain(']');
    expect(letter).not.toMatch(/^Subject\s*:/m);
  });

  it('falls back naturally when resume or input fields are empty', () => {
    const emptyResume = makeResume({
      personalInfo: {
        fullName: '',
        jobTitle: '',
        email: '',
        phone: '',
        location: '',
      },
      experience: [],
      skills: [],
      education: [],
      resumeLanguages: [],
      interests: [],
    });
    const letter = buildLocalCoverLetter(
      emptyResume,
      makeInput({ companyName: '', roleTitle: '', location: '', contractType: '' }),
      'fr'
    );
    expect(letter.startsWith('Madame, Monsieur,')).toBe(true);
    expect(letter).not.toContain('[');
    expect(letter).not.toContain(']');
    expect(letter).not.toContain('{{');
    expect(letter.trim().length).toBeGreaterThan(40);
  });
});

describe('quickApply — AI letter with local fallback', () => {
  it('falls back to the local letter when the LLM call fails', async () => {
    const resume = makeResume();
    const result = await generateQuickApplyLetter(resume, makeInput(), 'fr');

    expect(result.usedAi).toBe(false);
    expect(result.letter.startsWith('Madame, Monsieur,')).toBe(true);
    expect(result.letter).toContain('Acme');
    expect(callFeatureLlm).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      { feature: 'COVER_LETTER' }
    );
  });

  it('cleans AI fences and reports usedAi on success', async () => {
    const resume = makeResume();
    vi.mocked(callFeatureLlm).mockResolvedValue(
      '```\nMadame, Monsieur,\n\nVoici une lettre générée pour Acme.\n\nCordialement,\n\nAlice Martin\n```'
    );
    const result = await generateQuickApplyLetter(resume, makeInput(), 'fr');

    expect(result.usedAi).toBe(true);
    expect(result.letter.startsWith('Madame, Monsieur,')).toBe(true);
    expect(result.letter).not.toContain('```');
    expect(result.letter).toContain('Acme');
  });
});

describe('quickApply — follow-up message', () => {
  it('builds the default follow-up template with real candidate data', () => {
    const resume = makeResume();
    const message = buildQuickApplyFollowUpMessage(
      resume,
      { companyName: 'Acme', roleTitle: 'Développeuse React' },
      'fr'
    );

    expect(message.subject).toContain('Développeuse React');
    expect(message.body).toContain('Acme');
    expect(message.body).toContain('Alice Martin');
    expect(message.body).not.toContain('{{');
    expect(message.body).not.toContain('[');
  });

  it('builds the English follow-up template', () => {
    const resume = makeResume({ language: 'en' });
    const message = buildQuickApplyFollowUpMessage(
      resume,
      { companyName: 'Acme', roleTitle: 'React Developer' },
      'en'
    );
    expect(message.subject).toContain('React Developer');
    expect(message.body).toContain('Acme');
    expect(message.body).toContain('Alice Martin');
  });
});

describe('quickApply — date helpers', () => {
  it('formats local dates and adds days', () => {
    expect(todayIso()).toBe('2026-12-18');
    expect(addDaysIso('2026-12-18', 7)).toBe('2026-12-25');
    expect(addDaysIso('2026-12-28', 7)).toBe('2027-01-04');
  });
});

describe('quickApply — createQuickApply', () => {
  it('rejects empty company or role', async () => {
    await expect(
      createQuickApply(makeInput({ companyName: '  ', roleTitle: 'Dev' }), makeResume(), 'fr')
    ).rejects.toBeInstanceOf(QuickApplyValidationError);
    await expect(
      createQuickApply(makeInput({ companyName: 'Acme', roleTitle: '' }), makeResume(), 'fr')
    ).rejects.toBeInstanceOf(QuickApplyValidationError);
  });

  it('creates a dedicated version and application locally', async () => {
    const resume = makeResume();
    const result = await createQuickApply(makeInput(), resume, 'fr', {
      coverLetterText: 'Ma lettre rédigée.',
    });

    expect(result.usedAi).toBe(false);
    expect(result.cloudSaved).toBe(false);
    expect(result.letter).toBe('Ma lettre rédigée.');
    expect(result.version).toBeDefined();
    expect(result.version!.id).toMatch(/^quick-apply-/);
    expect(result.version!.name).toBe('Développeuse React — Acme (Candidature)');

    const storedVersions = readLocalVersions();
    expect(storedVersions).toHaveLength(1);
    expect(storedVersions[0].name).toBe('Développeuse React — Acme (Candidature)');
    expect(storedVersions[0].data.targetJobTitle).toBe('Développeuse React');
    expect(storedVersions[0].isLocked).toBe(false);
    expect(storedVersions[0].pendingSync).toBe(false);
    expect(localStorage.getItem(LOCAL_VERSIONS_KEY)).not.toBeNull();

    const storedApps = readLocalApplications();
    expect(storedApps).toHaveLength(1);
    expect(localStorage.getItem(LOCAL_APPLICATIONS_KEY)).not.toBeNull();

    const app = result.application;
    expect(app.companyName).toBe('Acme');
    expect(app.roleTitle).toBe('Développeuse React');
    expect(app.status).toBe('applied');
    expect(app.appliedDate).toBe('2026-12-18');
    expect(app.lastContactDate).toBe('2026-12-18');
    expect(app.nextFollowUpDate).toBe('2026-12-25');
    expect(app.resumeVersionId).toBe(result.version!.id);
    expect(app.coverLetterText).toBe('Ma lettre rédigée.');
    expect(app.jobDescription).toBe(resume.targetJobDescription);
    expect(app.interviewSteps).toEqual([]);
    expect(app.resumeDataUsed?.targetJobTitle).toBe('Développeuse React');
    expect(app.location).toBe('Paris');
    expect(app.contractType).toBe('cdi');
    expect(app.salaryExpectation).toBe(55000);
    expect(app.tjmExpectation).toBeUndefined();
    expect(app.notes).toBeUndefined();

    expect(result.followUpMessage.body).toContain('Acme');
    expect(result.followUpMessage.body).toContain('Alice Martin');
    expect(apiService.saveVersion).not.toHaveBeenCalled();
    expect(apiService.saveApplication).not.toHaveBeenCalled();
  });

  it('uses the active resume and skips version creation when createVersion is false', async () => {
    const resume = makeResume();
    const result = await createQuickApply(
      makeInput({
        createVersion: false,
        contractType: 'freelance',
        salary: '650 €',
      }),
      resume,
      'en'
    );

    expect(result.version).toBeUndefined();
    expect(readLocalVersions()).toHaveLength(0);
    expect(result.application.resumeVersionId).toBe('active');
    expect(result.application.tjmExpectation).toBe(650);
    expect(result.application.salaryExpectation).toBeUndefined();
    expect(result.usedAi).toBe(false);
    expect(result.letter.startsWith('Dear Hiring Team,')).toBe(true);
  });

  it('keeps free-text compensation in notes when it is not numeric', async () => {
    const result = await createQuickApply(
      makeInput({ salary: 'Selon profil', contractType: 'cdi' }),
      makeResume(),
      'fr',
      { coverLetterText: 'Lettre.' }
    );
    expect(result.application.salaryExpectation).toBeUndefined();
    expect(result.application.notes).toBe('Rémunération visée : Selon profil');
  });

  it('rethrows BillingApiError from saveApplication', async () => {
    const resume = makeResume();
    vi.mocked(apiService.isLoggedIn).mockReturnValue(true);
    const savedVersion: SavedVersion = {
      id: 'srv-version-1',
      name: 'Développeuse React — Acme (Candidature)',
      updatedAt: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
      data: resume,
    };
    vi.mocked(apiService.saveVersion).mockResolvedValue(savedVersion);
    vi.mocked(apiService.saveApplication).mockRejectedValue(
      new BillingApiError('Limite de candidatures atteinte', 402, 'APPLICATION_LIMIT_REACHED')
    );

    await expect(
      createQuickApply(makeInput(), resume, 'fr', { coverLetterText: 'Lettre.' })
    ).rejects.toBeInstanceOf(BillingApiError);
  });

  it('rethrows BillingApiError from saveVersion', async () => {
    const resume = makeResume();
    vi.mocked(apiService.isLoggedIn).mockReturnValue(true);
    vi.mocked(apiService.saveVersion).mockRejectedValue(
      new BillingApiError('Limite de versions atteinte', 402, 'VERSION_LIMIT_REACHED')
    );

    await expect(
      createQuickApply(makeInput(), resume, 'fr', { coverLetterText: 'Lettre.' })
    ).rejects.toBeInstanceOf(BillingApiError);
  });

  it('saves in cloud when logged in and replaces local entries with server data', async () => {
    const resume = makeResume();
    vi.mocked(apiService.isLoggedIn).mockReturnValue(true);
    const input = makeInput();
    const dedicated = buildDedicatedResumeData(resume, input);
    const savedVersion: SavedVersion = {
      id: 'srv-version-1',
      name: 'Développeuse React — Acme (Candidature)',
      updatedAt: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
      data: dedicated,
    };
    vi.mocked(apiService.saveVersion).mockResolvedValue(savedVersion);
    vi.mocked(apiService.saveApplication).mockImplementation(async (app) => ({
      ...app,
      id: 'srv-app-1',
    }));

    const result = await createQuickApply(input, resume, 'fr', {
      coverLetterText: 'Lettre.',
    });

    expect(result.cloudSaved).toBe(true);
    expect(result.version?.id).toBe('srv-version-1');
    expect(result.application.id).toBe('srv-app-1');
    expect(result.application.resumeVersionId).toBe('srv-version-1');
    expect(readLocalVersions().map((v) => v.id)).toEqual(['srv-version-1']);
    expect(readLocalApplications().map((a) => a.id)).toEqual(['srv-app-1']);
  });

  it('marks local version and application as pending on network failure', async () => {
    const resume = makeResume();
    vi.mocked(apiService.isLoggedIn).mockReturnValue(true);
    vi.mocked(apiService.saveVersion).mockRejectedValue(new Error('Network down'));
    vi.mocked(apiService.saveApplication).mockRejectedValue(new Error('Network down'));

    const result = await createQuickApply(makeInput(), resume, 'fr', {
      coverLetterText: 'Lettre.',
    });

    expect(result.cloudSaved).toBe(false);
    expect(readLocalVersions()[0].pendingSync).toBe(true);
    expect(readPendingSync().versionIds).toContain(result.version!.id);
    expect(readPendingSync().applicationIds).toContain(result.application.id);
  });
});
