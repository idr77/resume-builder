import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildAtsAdvisorPrompt,
  buildContactsFollowUpContext,
  buildCoverLetterPrompt,
  buildExtractKeywordsPrompt,
  buildInterviewPrepPrompt,
  buildPortfolioContext,
  buildSalaryEstimatePrompt,
  buildWishlistSummaryContext,
  cleanResumeForAiPrompt,
  estimateYearsOfExperience,
  findCachedMatchingApplication,
  formatAtsDiagnosticSummary,
  formatCandidateProfileBlock,
  formatCompanyTypeLabel,
  formatContractTypeLabel,
  formatInterviewStepsTimeline,
  formatLanguageLevel,
  formatStepStatusLabel,
  matchJobDescriptionToApplication,
  mergeLiveStepNotes,
  resolveMatchingApplicationForJob,
  TRACKER_LOCAL_STORAGE_KEY,
} from '../aiContextBuilder';
import { apiService } from '../apiService';
import type { OptimizationResult } from '../atsOptimizer';
import { CONTACTS_STORAGE_KEY, type ContactRecord } from '../contactCrm';
import { WISHLIST_STORAGE_KEY, type WishlistOffer } from '../wishlist';
import type { Experience, ResumeData } from '../../types/resume';
import type { InterviewStep, JobApplication } from '../../types/tracker';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const makeExp = (overrides: Partial<Experience>): Experience => ({
  id: 'exp-1',
  company: 'Acme',
  role: 'Engineer',
  startDate: '2020',
  endDate: '2022',
  current: false,
  description: 'Built web apps.',
  ...overrides,
});

const baseResume: ResumeData = {
  language: 'fr',
  personalInfo: {
    fullName: 'Camille Laurent',
    jobTitle: 'Senior Full Stack Engineer',
    email: 'camille@example.com',
    phone: '+33 6 12 34 56 78',
    location: 'Lyon, France',
    linkedin: 'linkedin.com/in/camille-laurent',
    portfolio: 'camille.dev',
    photoUrl: 'data:image/jpeg;base64,' + 'A'.repeat(200),
  },
  summary: 'Ingénieure Full Stack spécialisée en React, TypeScript et Java Spring Boot.',
  experience: [
    {
      id: 'exp-1',
      company: 'FinTech Lyon',
      role: 'Lead Frontend Engineer',
      location: 'Lyon, France',
      startDate: '01/2022',
      endDate: 'Present',
      current: true,
      description: 'Pilotage de l’architecture React / TypeScript et CI/CD.\nRéduction de 35% des temps de build.',
    },
    {
      id: 'exp-2',
      company: 'CloudCorp',
      role: 'Full Stack Developer',
      location: 'Paris, France',
      startDate: '01/2020',
      endDate: '12/2021',
      current: false,
      description: 'Développement d’APIs Java Spring Boot et déploiement Docker.',
    },
  ],
  education: [
    {
      id: 'edu-1',
      school: 'INSA Lyon',
      degree: 'Diplôme d’Ingénieur Informatique',
      startDate: '2015',
      endDate: '2019',
      description: 'Spécialisation systèmes distribués et génie logiciel.',
    },
  ],
  skills: [
    { id: 'sk-1', name: 'React' },
    { id: 'sk-2', name: 'TypeScript' },
    { id: 'sk-3', name: 'Java' },
  ],
  resumeLanguages: [
    { id: 'l-1', name: 'Français', level: 3 },
    { id: 'l-2', name: 'Anglais', level: 2 },
    { id: 'l-3', name: 'Espagnol', level: 1 },
  ],
  interests: [
    { id: 'int-1', name: 'Open Source' },
    { id: 'int-2', name: 'Escalade' },
  ],
  targetJobDescription:
    'Nous recherchons un Senior Full Stack Engineer maîtrisant React, TypeScript, Java, Spring Boot et Kubernetes sur Lyon.',
  coverLetter: 'Ancienne lettre de motivation à ne pas injecter dans le JSON.',
};

const sampleAtsResult: OptimizationResult = {
  matchScore: 75,
  foundKeywords: ['React', 'TypeScript', 'Java'],
  missingKeywords: ['Kubernetes'],
  targetKeywords: ['React', 'TypeScript', 'Java', 'Kubernetes'],
  titleAnalysis: {
    match: 'exact',
    resumeTitle: 'Senior Full Stack Engineer',
    targetTitle: 'Senior Full Stack Engineer',
    recommendation: 'Parfait.',
  },
  contactAnalysis: {
    hasEmail: true,
    hasPhone: false,
    hasLinkedIn: true,
    hasPortfolio: false,
    missingCrucial: ['Téléphone'],
    score: 50,
  },
  actionVerbsAnalysis: {
    foundVerbs: ['piloté', 'développé'],
    count: 2,
    score: 40,
    recommendations: ['Ajoutez plus de verbes d’action.'],
  },
};

const sampleSteps: InterviewStep[] = [
  {
    id: 'step-1',
    title: 'Échange RH',
    date: '2026-12-01',
    status: 'completed',
    notes: 'Fourchette annoncée 62k-68k € brut + variable 5k. Culture remote-friendly.',
    aiPrep: 'SECRET_AIPREP_SHOULD_NOT_APPEAR_IN_TIMELINE',
  },
  {
    id: 'step-2',
    title: 'Entretien Technique React & Java',
    date: '2026-12-10',
    status: 'pending',
    notes: 'Live coding prévu sur TypeScript et architecture API REST.',
    aiPrep: 'ANOTHER_AIPREP_TO_IGNORE',
  },
];

const sampleApplication: JobApplication = {
  id: 'app-1',
  companyName: 'Mistral Systems',
  roleTitle: 'Senior Full Stack Engineer',
  jobDescription: baseResume.targetJobDescription!,
  appliedDate: '2026-12-01',
  status: 'interviewing',
  companyType: 'scaleup',
  contractType: 'cdi',
  location: 'Lyon (Hybride)',
  salaryExpectation: 65000,
  salaryOffer: 63000,
  skillsDossierText: 'Projet critique : migration vers microservices Java 25 et React 19 (100k req/min).',
  notes: 'Équipe de 8 devs, forte attente sur la qualité logicielle et CI/CD.',
  interviewSteps: sampleSteps,
};

describe('aiContextBuilder', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    apiService.invalidateApplicationCaches();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    apiService.invalidateApplicationCaches();
  });

  describe('estimateYearsOfExperience', () => {
    it('returns null when experiences list is empty or has no valid intervals', () => {
      expect(estimateYearsOfExperience([])).toBeNull();
      expect(
        estimateYearsOfExperience([
          makeExp({ startDate: 'invalid', endDate: '2023' }),
          makeExp({ startDate: '2024', endDate: '' }),
          makeExp({ startDate: '2025', endDate: '2020' }),
        ])
      ).toBeNull();
    });

    it('parses YYYY, MM/YYYY, YYYY-MM, DD/MM/YYYY, and FR/EN month names accurately', () => {
      expect(
        estimateYearsOfExperience([makeExp({ startDate: '2020', endDate: '2022' })])
      ).toBe(2);

      expect(
        estimateYearsOfExperience([makeExp({ startDate: '01/2020', endDate: '06/2021' })])
      ).toBe(1.5);

      expect(
        estimateYearsOfExperience([makeExp({ startDate: '2021-03', endDate: '2022-09' })])
      ).toBe(1.5);

      expect(
        estimateYearsOfExperience([makeExp({ startDate: '15/06/2020', endDate: '15/06/2022' })])
      ).toBe(2);

      expect(
        estimateYearsOfExperience([makeExp({ startDate: 'Jan 2020', endDate: 'Jun 2020' })])
      ).toBe(0.5);

      expect(
        estimateYearsOfExperience([makeExp({ startDate: 'mars 2021', endDate: 'févr. 2022' })])
      ).toBe(1);

      expect(
        estimateYearsOfExperience([makeExp({ startDate: 'Sept 2023', endDate: 'Déc. 2023' })])
      ).toBe(0.5);
    });

    it('resolves current=true and multilingual Present keywords using referenceYear', () => {
      const keywords = ['Present', 'Présent', 'Actuel', 'En cours', "Aujourd'hui", 'Now', 'Today'];
      for (const kw of keywords) {
        expect(
          estimateYearsOfExperience(
            [makeExp({ startDate: '2021', endDate: kw, current: false })],
            2026
          )
        ).toBe(5);
      }

      expect(
        estimateYearsOfExperience(
          [makeExp({ startDate: '07/2023', endDate: '', current: true })],
          2026
        )
      ).toBe(2.5);

      // Role starting within referenceYear should still yield a positive interval
      expect(
        estimateYearsOfExperience(
          [makeExp({ startDate: '06/2026', endDate: 'Present', current: true })],
          2026
        )
      ).toBe(0.5);
    });

    it('merges overlapping intervals so concurrent roles are not double-counted', () => {
      const overlapping: Experience[] = [
        makeExp({ id: '1', startDate: '01/2020', endDate: '12/2022' }), // 3 yrs
        makeExp({ id: '2', startDate: '06/2021', endDate: '06/2022' }), // completely inside role 1
      ];
      expect(estimateYearsOfExperience(overlapping)).toBe(3);

      const partialOverlap: Experience[] = [
        makeExp({ id: '1', startDate: '01/2020', endDate: '12/2021' }), // 24m
        makeExp({ id: '2', startDate: '07/2021', endDate: '06/2023' }), // extends 18m -> total 42m = 3.5 yrs
      ];
      expect(estimateYearsOfExperience(partialOverlap)).toBe(3.5);

      const disjointWithGap: Experience[] = [
        makeExp({ id: '1', startDate: '01/2018', endDate: '12/2019' }), // 24m
        makeExp({ id: '2', startDate: '01/2022', endDate: '12/2023' }), // 24m -> total 4 yrs
      ];
      expect(estimateYearsOfExperience(disjointWithGap)).toBe(4);
    });
  });

  describe('human-readable label helpers', () => {
    it('formats language levels in FR and EN', () => {
      expect(formatLanguageLevel(1, 'fr')).toBe('Notions');
      expect(formatLanguageLevel(1, 'en')).toBe('Basic');
      expect(formatLanguageLevel(2, 'fr')).toBe('Professionnel');
      expect(formatLanguageLevel(2, 'en')).toBe('Working proficiency');
      expect(formatLanguageLevel(3, 'fr')).toBe('Courant / Natif');
      expect(formatLanguageLevel(3, 'en')).toBe('Fluent / Native');
    });

    it('formats company types, contract types, and step statuses in FR and EN', () => {
      expect(formatCompanyTypeLabel('startup', 'fr')).toBe('Startup');
      expect(formatCompanyTypeLabel('scaleup', 'en')).toBe('Scale-up');
      expect(formatCompanyTypeLabel('pme', 'fr')).toBe('PME');
      expect(formatCompanyTypeLabel('esn', 'fr')).toContain('ESN');
      expect(formatCompanyTypeLabel('grand_groupe', 'fr')).toBe('Grand Groupe');
      expect(formatCompanyTypeLabel('', 'en')).toBe('Not specified');

      expect(formatContractTypeLabel('cdi', 'fr')).toContain('CDI');
      expect(formatContractTypeLabel('freelance', 'en')).toContain('Freelance');
      expect(formatContractTypeLabel('', 'fr')).toBe('Non spécifié');

      expect(formatStepStatusLabel('pending', 'fr')).toBe('À venir');
      expect(formatStepStatusLabel('completed', 'fr')).toBe('Complété');
      expect(formatStepStatusLabel('failed', 'fr')).toBe('Échoué');
      expect(formatStepStatusLabel('pending', 'en')).toBe('Pending');
      expect(formatStepStatusLabel('completed', 'en')).toBe('Completed');
      expect(formatStepStatusLabel('failed', 'en')).toBe('Failed');
    });
  });

  describe('cleanResumeForAiPrompt', () => {
    it('strips targetJobDescription, coverLetter, and personalInfo.photoUrl without mutating input', () => {
      const originalPhoto = baseResume.personalInfo.photoUrl;
      const cleaned = cleanResumeForAiPrompt(baseResume);

      expect('targetJobDescription' in cleaned).toBe(false);
      expect('coverLetter' in cleaned).toBe(false);
      expect('photoUrl' in cleaned.personalInfo).toBe(false);
      expect(cleaned.personalInfo.fullName).toBe('Camille Laurent');
      expect(cleaned.skills).toHaveLength(3);

      // Original input must remain intact
      expect(baseResume.targetJobDescription).toBeTruthy();
      expect(baseResume.coverLetter).toBeTruthy();
      expect(baseResume.personalInfo.photoUrl).toBe(originalPhoto);
    });
  });

  describe('formatCandidateProfileBlock', () => {
    it('formats full candidate profile in French including experience years, languages, interests, locations and education details', () => {
      const block = formatCandidateProfileBlock(baseResume, { language: 'fr' });

      expect(block).toContain('Nom : Camille Laurent');
      expect(block).toContain('Titre professionnel : Senior Full Stack Engineer');
      expect(block).toContain('Localisation : Lyon, France');
      expect(block).toContain('Expérience totale estimée :');
      expect(block).toContain('Résumé / Pitch :');
      expect(block).toContain('Compétences actuelles : React, TypeScript, Java');
      expect(block).toContain('Langues : Français (Courant / Natif), Anglais (Professionnel), Espagnol (Notions)');
      expect(block).toContain("Centres d'intérêt : Open Source, Escalade");
      expect(block).toContain('Lead Frontend Engineer chez FinTech Lyon, Lyon, France');
      expect(block).toContain('INSA Lyon');
      expect(block).toContain('Spécialisation systèmes distribués et génie logiciel.');
    });

    it('formats in English, omits empty optional sections, and delegates to compact callback', () => {
      const minimalResume: ResumeData = {
        ...baseResume,
        language: 'en',
        experience: [],
        resumeLanguages: [],
        interests: [],
      };

      const compactSpy = vi.fn((val: string, max: number) => `${val.slice(0, max)}[compacted]`);
      const block = formatCandidateProfileBlock(minimalResume, {
        language: 'en',
        compact: compactSpy,
        summaryMaxChars: 20,
        expDescMaxChars: 15,
      });

      expect(block).toContain('Name: Camille Laurent');
      expect(block).toContain('Job Title: Senior Full Stack Engineer');
      expect(block).not.toContain('Estimated Total Experience:');
      expect(block).not.toContain('Languages:');
      expect(block).not.toContain('Interests:');
      expect(compactSpy).toHaveBeenCalledWith(minimalResume.summary, 20);
      expect(block).toContain('[compacted]');
    });
  });

  describe('formatAtsDiagnosticSummary', () => {
    it('returns empty string when result is null or has neither targetKeywords nor targetTitle', () => {
      expect(formatAtsDiagnosticSummary(null)).toBe('');
      expect(formatAtsDiagnosticSummary(undefined)).toBe('');
      expect(
        formatAtsDiagnosticSummary({
          ...sampleAtsResult,
          targetKeywords: [],
          titleAnalysis: { ...sampleAtsResult.titleAnalysis, targetTitle: '' },
        })
      ).toBe('');
    });

    it('formats concise ATS diagnostic summary in FR and EN', () => {
      const frSummary = formatAtsDiagnosticSummary(sampleAtsResult, 'fr');
      expect(frSummary).toContain('75%');
      expect(frSummary).toContain('React, TypeScript, Java');
      expect(frSummary).toContain('Kubernetes');
      expect(frSummary).toContain('Senior Full Stack Engineer');
      expect(frSummary).toContain('2 détecté(s) (40/100)');
      expect(frSummary).toContain('Contacts essentiels manquants : Téléphone');

      const enSummary = formatAtsDiagnosticSummary(sampleAtsResult, 'en');
      expect(enSummary).toContain('ATS Match Score: 75%');
      expect(enSummary).toContain('Missing crucial contacts: Téléphone');
    });
  });

  describe('formatInterviewStepsTimeline & mergeLiveStepNotes', () => {
    it('returns empty string for empty steps and omits aiPrep', () => {
      expect(formatInterviewStepsTimeline([])).toBe('');
      expect(formatInterviewStepsTimeline(null)).toBe('');

      const timeline = formatInterviewStepsTimeline(sampleSteps, {
        language: 'fr',
        focusStepId: 'step-2',
      });

      expect(timeline).toContain('1. [Complété] Échange RH (2026-12-01)');
      expect(timeline).toContain('Fourchette annoncée 62k-68k €');
      expect(timeline).toContain('2. [À venir] Entretien Technique React & Java (2026-12-10) [ÉTAPE CIBLÉE]');
      expect(timeline).toContain('Live coding prévu');
      expect(timeline).not.toContain('SECRET_AIPREP_SHOULD_NOT_APPEAR_IN_TIMELINE');
      expect(timeline).not.toContain('ANOTHER_AIPREP_TO_IGNORE');
    });

    it('applies per-step compact callback and respects totalMaxChars', () => {
      const compact = vi.fn((val: string, max: number) => val.slice(0, max));
      const timeline = formatInterviewStepsTimeline(sampleSteps, {
        language: 'en',
        focusStepId: 'step-2',
        compact,
        perStepNotesMaxChars: 12,
        totalMaxChars: 90,
      });

      expect(compact).toHaveBeenCalledTimes(2);
      expect(compact).toHaveBeenCalledWith(sampleSteps[0].notes, 12);
      expect(timeline.length).toBeLessThanOrEqual(90);
      expect(timeline.endsWith('…')).toBe(true);
    });

    it('mergeLiveStepNotes injects liveNotesText without mutating input array or objects', () => {
      const originalSnapshot = JSON.stringify(sampleSteps);
      const merged = mergeLiveStepNotes(sampleSteps, 'step-2', 'Nouvelle note en cours de frappe');

      expect(merged).not.toBe(sampleSteps);
      expect(merged[0]).not.toBe(sampleSteps[0]);
      expect(merged[1].notes).toBe('Nouvelle note en cours de frappe');
      expect(merged[0].notes).toBe(sampleSteps[0].notes);
      expect(JSON.stringify(sampleSteps)).toBe(originalSnapshot);
      expect(mergeLiveStepNotes(undefined, 'step-1', 'abc')).toEqual([]);
    });
  });

  describe('application matching & resolution', () => {
    it('matchJobDescriptionToApplication normalizes whitespace, matches >=40 char substrings, and prioritizes rich entries', () => {
      const emptyDuplicate: JobApplication = {
        id: 'app-empty',
        companyName: 'Mistral Systems',
        roleTitle: 'Dev',
        jobDescription: baseResume.targetJobDescription!,
        appliedDate: '2026-12-01',
        status: 'draft',
        interviewSteps: [],
      };
      const richMatch: JobApplication = {
        ...sampleApplication,
        id: 'app-rich',
        jobDescription:
          '  Nous   recherchons un Senior Full Stack Engineer maîtrisant React, TypeScript, Java, Spring Boot et Kubernetes sur Lyon.  ',
      };

      const matched = matchJobDescriptionToApplication(baseResume.targetJobDescription!, [
        emptyDuplicate,
        richMatch,
      ]);
      expect(matched?.id).toBe('app-rich');

      // Substring >= 40 chars matches
      const prefixJd = baseResume.targetJobDescription!.slice(0, 48);
      expect(matchJobDescriptionToApplication(prefixJd, [richMatch])?.id).toBe('app-rich');

      // Short < 40 char non-exact string must not false-match
      expect(matchJobDescriptionToApplication('React TypeScript Java', [richMatch])).toBeNull();

      // Short exact string DOES match
      const shortApp: JobApplication = {
        ...emptyDuplicate,
        id: 'app-short',
        jobDescription: 'React TypeScript Java',
      };
      expect(matchJobDescriptionToApplication('  react typescript java  ', [shortApp])?.id).toBe(
        'app-short'
      );
    });

    it('findCachedMatchingApplication checks selectedApplication, apiService caches, then localStorage', () => {
      // 1. Selected application wins when matching
      const fromSelected = findCachedMatchingApplication(
        baseResume.targetJobDescription!,
        sampleApplication
      );
      expect(fromSelected?.id).toBe('app-1');

      // 2. Non-matching selectedApplication falls back to apiService cache + detail cache
      const otherApp: JobApplication = {
        ...sampleApplication,
        id: 'app-other',
        jobDescription: 'Completely unrelated role in COBOL mainframes for banking operations.',
      };
      const summaryEntry: JobApplication = {
        ...sampleApplication,
        id: 'app-cached',
        skillsDossierText: undefined,
        notes: undefined,
        interviewSteps: [],
      };
      apiService.setCachedApplicationsSummary([summaryEntry]);
      apiService.setCachedApplicationDetail({
        ...summaryEntry,
        skillsDossierText: 'Cached detail dossier',
      });

      const fromCache = findCachedMatchingApplication(baseResume.targetJobDescription!, otherApp);
      expect(fromCache?.id).toBe('app-cached');
      expect(fromCache?.skillsDossierText).toBe('Cached detail dossier');

      // 3. Falls back to localStorage when caches are empty
      apiService.invalidateApplicationCaches();
      localStorage.setItem(
        TRACKER_LOCAL_STORAGE_KEY,
        JSON.stringify([{ ...sampleApplication, id: 'app-local' }])
      );
      const fromLocal = findCachedMatchingApplication(baseResume.targetJobDescription!, otherApp);
      expect(fromLocal?.id).toBe('app-local');
    });

    it('resolveMatchingApplicationForJob fetches summary and hydrates missing detail when Cloud connected', async () => {
      const summaryOnly: JobApplication = {
        id: 'app-cloud-1',
        companyName: 'Mistral Systems',
        roleTitle: 'Senior Full Stack Engineer',
        jobDescription: baseResume.targetJobDescription!,
        appliedDate: '2026-12-01',
        status: 'interviewing',
        interviewSteps: [],
      };
      const hydratedFull: JobApplication = {
        ...summaryOnly,
        skillsDossierText: 'Hydrated cloud dossier',
        notes: 'Hydrated notes',
        interviewSteps: sampleSteps,
      };

      const fetchSummarySpy = vi
        .spyOn(apiService, 'fetchApplicationsSummary')
        .mockResolvedValue([summaryOnly]);
      const fetchDetailSpy = vi
        .spyOn(apiService, 'fetchApplicationById')
        .mockResolvedValue(hydratedFull);

      const resolved = await resolveMatchingApplicationForJob(baseResume.targetJobDescription!, {
        isCloudConnected: true,
      });

      expect(fetchSummarySpy).toHaveBeenCalledTimes(1);
      expect(fetchDetailSpy).toHaveBeenCalledWith('app-cloud-1');
      expect(resolved?.skillsDossierText).toBe('Hydrated cloud dossier');
      expect(resolved?.interviewSteps).toHaveLength(2);
    });

    it('resolveMatchingApplicationForJob probes company/role when backend summary omits jobDescription and handles errors via localStorage fallback', async () => {
      const bareSummary = {
        id: 'app-bare',
        companyName: 'Mistral Systems',
        roleTitle: 'Senior Full Stack Engineer',
        appliedDate: '2026-12-01',
        status: 'interviewing' as const,
        interviewSteps: [],
      } as unknown as JobApplication;

      vi.spyOn(apiService, 'fetchApplicationsSummary').mockResolvedValue([bareSummary]);
      const fetchByIdSpy = vi
        .spyOn(apiService, 'fetchApplicationById')
        .mockResolvedValue({ ...sampleApplication, id: 'app-bare' });

      const resolved = await resolveMatchingApplicationForJob(
        `Mistral Systems — ${baseResume.targetJobDescription!}`,
        { isCloudConnected: true }
      );
      expect(fetchByIdSpy).toHaveBeenCalledWith('app-bare');
      expect(resolved?.id).toBe('app-bare');
      expect(resolved?.skillsDossierText).toContain('microservices Java 25');

      // Hydrates selectedApplication when Cloud connected and details are missing
      apiService.invalidateApplicationCaches();
      const unhydratedSelected: JobApplication = {
        id: 'app-selected-summary',
        companyName: 'Mistral Systems',
        roleTitle: 'Senior Full Stack Engineer',
        jobDescription: baseResume.targetJobDescription!,
        appliedDate: '2026-12-01',
        status: 'interviewing',
        interviewSteps: [{ id: 's1', title: 'RH', status: 'completed' } as InterviewStep],
      };
      const hydrateSelectedSpy = vi
        .spyOn(apiService, 'fetchApplicationById')
        .mockResolvedValue({
          ...sampleApplication,
          id: 'app-selected-summary',
        });

      const resolvedSelected = await resolveMatchingApplicationForJob(
        baseResume.targetJobDescription!,
        {
          selectedApplication: unhydratedSelected,
          isCloudConnected: true,
        }
      );
      expect(hydrateSelectedSpy).toHaveBeenCalledWith('app-selected-summary');
      expect(resolvedSelected?.interviewSteps[0].notes).toContain('62k-68k');

      // Error resilience fallback to localStorage
      apiService.invalidateApplicationCaches();
      vi.spyOn(apiService, 'fetchApplicationsSummary').mockRejectedValue(new Error('Network down'));
      localStorage.setItem(
        TRACKER_LOCAL_STORAGE_KEY,
        JSON.stringify([{ ...sampleApplication, id: 'app-fallback' }])
      );

      const fallback = await resolveMatchingApplicationForJob(baseResume.targetJobDescription!, {
        isCloudConnected: true,
      });
      expect(fallback?.id).toBe('app-fallback');
    });
  });

  describe('unified prompt builders', () => {
    it('buildCoverLetterPrompt produces strict body-only instructions without photoUrl or placeholders', () => {
      const pair = buildCoverLetterPrompt({
        resumeData: baseResume,
        jobDescription: baseResume.targetJobDescription,
        language: 'fr',
        companyName: sampleApplication.companyName,
        roleTitle: sampleApplication.roleTitle,
        companyType: sampleApplication.companyType,
        contractType: sampleApplication.contractType,
        location: sampleApplication.location,
        skillsDossierText: sampleApplication.skillsDossierText,
        applicationNotes: sampleApplication.notes,
        interviewSteps: sampleSteps,
        atsResult: sampleAtsResult,
      });

      expect(pair.systemPrompt).toBeTruthy();
      expect(pair.userPrompt).toContain('CoverLetterPDFTemplate.tsx');
      expect(pair.userPrompt).toContain('Mistral Systems');
      expect(pair.userPrompt).toContain('Scale-up');
      expect(pair.userPrompt).toContain('CDI (Salarié)');
      expect(pair.userPrompt).toContain('Lyon (Hybride)');
      expect(pair.userPrompt).toContain('C\'est avec un grand enthousiasme');
      expect(pair.userPrompt).toContain('It is with great enthusiasm');
      expect(pair.userPrompt).toContain('migration vers microservices Java 25');
      expect(pair.userPrompt).toContain('Fourchette annoncée 62k-68k');
      expect(pair.userPrompt).toContain('75%');
      expect(pair.userPrompt).not.toContain('data:image/jpeg;base64');
      expect(pair.userPrompt).not.toContain('Ancienne lettre de motivation');
      expect(pair.userPrompt).not.toContain('SECRET_AIPREP_SHOULD_NOT_APPEAR_IN_TIMELINE');
      expect(pair.userPrompt).not.toMatch(/\[(?:Date|Nom|Name|Company|Entreprise)\]/i);
    });

    it('buildInterviewPrepPrompt includes all 4 required headings, adaptive tech block, metadata, and full steps timeline', () => {
      const pair = buildInterviewPrepPrompt({
        resumeData: baseResume,
        stepTitle: 'Entretien Technique React & Java',
        focusStepId: 'step-2',
        application: sampleApplication,
      });

      expect(pair.userPrompt).toContain('### 🎯 Objectifs de l\'étape');
      expect(pair.userPrompt).toContain('### ❓ Top 5 Questions & Réponses sur-mesure');
      expect(pair.userPrompt).toContain('### 💻 Sujets techniques & Méthodes à réviser');
      expect(pair.userPrompt).toContain('#### 🧠 Exercices de Coding / Debugging Pratique');
      expect(pair.userPrompt).toContain('### 💬 Questions intelligentes à poser');
      expect(pair.userPrompt).toContain('[ÉTAPE CIBLÉE]');
      expect(pair.userPrompt).toContain('Mistral Systems');
      expect(pair.userPrompt).toContain('Scale-up');
      expect(pair.userPrompt).toContain('Estimated Candidate Experience:');
      expect(pair.userPrompt).toContain('Fourchette annoncée 62k-68k');
      expect(pair.userPrompt).not.toContain('data:image/jpeg;base64');
      expect(pair.userPrompt).not.toContain('SECRET_AIPREP_SHOULD_NOT_APPEAR_IN_TIMELINE');
    });

    it('buildSalaryEstimatePrompt keeps exact 4 headings and supports both CDI and Freelance simulations', () => {
      const cdiPair = buildSalaryEstimatePrompt({
        resumeData: baseResume,
        application: sampleApplication,
        language: 'fr',
      });

      expect(cdiPair.userPrompt).toContain('### 📊 Estimation et Référence du Marché');
      expect(cdiPair.userPrompt).toContain('### 🔍 Positionnement du Candidat (Forces & Faiblesses)');
      expect(cdiPair.userPrompt).toContain('### ⚖️ Comparatif & Analyse Financière');
      expect(cdiPair.userPrompt).toContain('### 💡 Stratégie de Négociation & Arguments');
      expect(cdiPair.userPrompt).toContain('65000 € brut annuel');
      expect(cdiPair.userPrompt).toContain('63000 € brut annuel');
      expect(cdiPair.userPrompt).toContain('Français (Courant / Natif)');
      expect(cdiPair.userPrompt).toContain('Fourchette annoncée 62k-68k');
      expect(cdiPair.userPrompt).not.toContain('data:image/jpeg;base64');

      const freelancePair = buildSalaryEstimatePrompt({
        resumeData: baseResume,
        contractType: 'freelance',
        tjmExpectation: 700,
        tjmOffer: 650,
        companyName: 'CloudScale',
        roleTitle: 'Staff Architect',
        companyType: 'grand_groupe',
        location: 'Paris',
        language: 'en',
      });

      expect(freelancePair.userPrompt).toContain('700 €/jour TJM');
      expect(freelancePair.userPrompt).toContain('650 €/jour TJM');
      expect(freelancePair.userPrompt).toContain('Portage Salarial');
      expect(freelancePair.userPrompt).toContain('18 jours');
      expect(freelancePair.userPrompt).toContain('English');
    });

    it('buildAtsAdvisorPrompt keeps exact 4 headings, injects ATS diagnostic summary, and enriches with matchedApplication', () => {
      const pair = buildAtsAdvisorPrompt({
        resumeData: baseResume,
        atsResult: sampleAtsResult,
        matchedApplication: sampleApplication,
        language: 'fr',
      });

      expect(pair.userPrompt).toContain("### 📊 Analyse d'adéquation globale");
      expect(pair.userPrompt).toContain('### ➕ Éléments clés à AJOUTER au CV');
      expect(pair.userPrompt).toContain('### ➖ Éléments à SUPPRIMER ou reformuler');
      expect(pair.userPrompt).toContain('### 💡 Conseils de formulation et mise en valeur');
      expect(pair.userPrompt).toContain('75%');
      expect(pair.userPrompt).toContain('Kubernetes');
      expect(pair.userPrompt).toContain('Mistral Systems');
      expect(pair.userPrompt).toContain('migration vers microservices Java 25');
      expect(pair.userPrompt).toContain('Live coding prévu');
      expect(pair.userPrompt).not.toContain('data:image/jpeg;base64');
      expect(pair.userPrompt).not.toContain('SECRET_AIPREP_SHOULD_NOT_APPEAR_IN_TIMELINE');
    });

    it('buildExtractKeywordsPrompt builds unified extraction prompt for FR and EN', () => {
      const frPair = buildExtractKeywordsPrompt('Recherche Dev React TypeScript Docker', 'fr');
      expect(frPair.systemPrompt).toContain('ATS');
      expect(frPair.userPrompt).toContain('8 and 15 core keywords');
      expect(frPair.userPrompt).toContain('raw valid JSON array');
      expect(frPair.userPrompt).toContain('French');
      expect(frPair.userPrompt).toContain('Recherche Dev React TypeScript Docker');

      const enPair = buildExtractKeywordsPrompt('Looking for Java Kubernetes Engineer', 'en');
      expect(enPair.userPrompt).toContain('English');
      expect(enPair.userPrompt).toContain('Software Quality');
      expect(enPair.userPrompt).toContain('Looking for Java Kubernetes Engineer');
    });
  });

  describe('portfolio, wishlist and CRM contacts AI Coach context', () => {
    const now = new Date(2026, 11, 17, 10, 30); // 2026-12-17 local

    const makeOffer = (overrides: Partial<WishlistOffer> = {}): WishlistOffer => ({
      id: 'wl-1',
      companyName: 'CloudScale',
      roleTitle: 'Staff Engineer',
      contractType: 'cdi',
      salary: '75k-85k €',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
      ...overrides,
    });

    const makeContact = (overrides: Partial<ContactRecord> = {}): ContactRecord => ({
      id: 'c-1',
      name: 'Alice Martin',
      role: 'Tech Recruiter',
      company: 'Acme',
      email: 'alice@acme.com',
      phone: '',
      linkedin: '',
      relationship: 'recruiter',
      notes: '',
      interactions: [],
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      ...overrides,
    });

    it('buildWishlistSummaryContext returns compact summary, caps offers, and truncates long values', () => {
      expect(buildWishlistSummaryContext([], 'fr')).toBe('');

      const offers: WishlistOffer[] = [
        makeOffer({ id: '1', roleTitle: 'Lead Dev', companyName: 'Alpha', updatedAt: '2026-12-16T00:00:00.000Z' }),
        makeOffer({
          id: '2',
          roleTitle: 'Senior Backend Engineer',
          companyName: 'Beta',
          contractType: 'freelance',
          salary: '700 €/j ' + 'avec bonus tres long pour tester la troncature eco',
          updatedAt: '2026-12-15T00:00:00.000Z',
        }),
        makeOffer({ id: '3', roleTitle: 'Architect', companyName: 'Gamma', updatedAt: '2026-12-14T00:00:00.000Z' }),
      ];

      const fr = buildWishlistSummaryContext(offers, 'fr', 2);
      expect(fr).toContain("[VEILLE D'OFFRES]");
      expect(fr).toContain('Lead Dev @ Alpha | CDI | 75k-85k €');
      expect(fr).toContain('Senior Backend Engineer @ Beta | Freelance | 700 €/j');
      expect(fr).toContain('…');
      expect(fr).not.toContain('Architect @ Gamma');
      expect(fr).toContain('+1 offre(s)');

      const en = buildWishlistSummaryContext(offers, 'en', 2);
      expect(en).toContain('[WISHLIST]');
      expect(en).toContain('+1 more');
    });

    it('buildContactsFollowUpContext filters due/upcoming within 7 days, sorts by urgency and caps', () => {
      expect(buildContactsFollowUpContext([], 'fr', now)).toBe('');

      const contacts: ContactRecord[] = [
        makeContact({ id: 'c-far', name: 'Far', nextFollowUpDate: '2026-12-25' }), // +8d -> excluded
        makeContact({ id: 'c-edge', name: 'Edge', nextFollowUpDate: '2026-12-24' }), // +7d -> included
        makeContact({ id: 'c-soon', name: 'Soon', nextFollowUpDate: '2026-12-19' }), // +2d
        makeContact({ id: 'c-today', name: 'Today', nextFollowUpDate: '2026-12-17' }), // 0d
        makeContact({ id: 'c-late', name: 'Late', nextFollowUpDate: '2026-12-15' }), // -2d
        makeContact({ id: 'c-none', name: 'None' }),
      ];

      const fr = buildContactsFollowUpContext(contacts, 'fr', now, 3);
      expect(fr).toContain('[CONTACTS CRM À RELANCER]');
      expect(fr.indexOf('Late')).toBeLessThan(fr.indexOf('Today'));
      expect(fr.indexOf('Today')).toBeLessThan(fr.indexOf('Soon'));
      expect(fr).toContain('en retard de 2 j');
      expect(fr).toContain("aujourd'hui");
      expect(fr).toContain('dans 2 j');
      expect(fr).not.toContain('Edge');
      expect(fr).not.toContain('Far');
      expect(fr).not.toContain('None');
      expect(fr).toContain('+1 contact(s)');

      const en = buildContactsFollowUpContext(contacts, 'en', now, 5);
      expect(en).toContain('[CRM CONTACTS DUE]');
      expect(en).toContain('2d overdue');
      expect(en).toContain('today');
      expect(en).toContain('in 7d');
      expect(en).not.toContain('Far');
    });

    it('buildPortfolioContext combines applications, wishlist and CRM contacts and works when applications are empty', () => {
      // All empty -> empty string
      expect(
        buildPortfolioContext([], 'fr', now, { wishlistOffers: [], contacts: [] })
      ).toBe('');

      // Empty applications but non-empty wishlist & due contact
      const onlyExtras = buildPortfolioContext([], 'fr', now, {
        wishlistOffers: [makeOffer()],
        contacts: [makeContact({ nextFollowUpDate: '2026-12-17' })],
      });
      expect(onlyExtras).not.toContain('PORTEFEUILLE DE CANDIDATURES');
      expect(onlyExtras).toContain("[VEILLE D'OFFRES]");
      expect(onlyExtras).toContain('Staff Engineer @ CloudScale');
      expect(onlyExtras).toContain('[CONTACTS CRM À RELANCER]');
      expect(onlyExtras).toContain('Alice Martin');

      // Combined with applications and opt-out flag
      const combined = buildPortfolioContext([sampleApplication], 'en', now, {
        wishlistOffers: [makeOffer()],
        contacts: [makeContact({ nextFollowUpDate: '2026-12-16' })],
      });
      expect(combined).toContain('APPLICATIONS PORTFOLIO (1)');
      expect(combined).toContain('[WISHLIST]');
      expect(combined).toContain('[CRM CONTACTS DUE]');

      const excluded = buildPortfolioContext([sampleApplication], 'en', now, {
        wishlistOffers: [makeOffer()],
        contacts: [makeContact({ nextFollowUpDate: '2026-12-16' })],
        includeWishlistAndContacts: false,
      });
      expect(excluded).toContain('APPLICATIONS PORTFOLIO (1)');
      expect(excluded).not.toContain('[WISHLIST]');
      expect(excluded).not.toContain('[CRM CONTACTS DUE]');
    });

    it('buildPortfolioContext loads from localStorage safely and does not crash when localStorage is absent', () => {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify([makeOffer()]));
      localStorage.setItem(
        CONTACTS_STORAGE_KEY,
        JSON.stringify([makeContact({ nextFollowUpDate: '2026-12-17' })])
      );

      const fromStorage = buildPortfolioContext([], 'fr', now);
      expect(fromStorage).toContain("[VEILLE D'OFFRES]");
      expect(fromStorage).toContain('[CONTACTS CRM À RELANCER]');

      // Node/SSR safety without localStorage
      vi.stubGlobal('localStorage', undefined);
      expect(buildPortfolioContext([], 'fr', now)).toBe('');
      expect(buildPortfolioContext([sampleApplication], 'en', now)).toContain(
        'APPLICATIONS PORTFOLIO (1)'
      );
    });
  });
});
