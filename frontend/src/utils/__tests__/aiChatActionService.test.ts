import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_CHAT_MODE_STORAGE_KEY,
  applyApplicationActionPatch,
  applyResumeActionPatch,
  buildActionModeSystemInstructions,
  getAiChatMode,
  parseChatActionResponse,
  setAiChatMode,
} from '../aiChatActionService';
import { buildAiChatSystemPrompt } from '../aiChatService';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';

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

describe('aiChatActionService', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const sampleResume: ResumeData = {
    ...initialResumeState,
    language: 'fr',
    personalInfo: {
      fullName: 'Claire Martin',
      jobTitle: 'Product Manager',
      email: 'claire@example.com',
      phone: '0601020304',
      location: 'Lyon, France',
      photoUrl: 'data:image/png;base64,AAA',
    },
    summary: 'PM avec 5 ans d’expérience SaaS.',
    skills: [
      { id: 'sk-1', name: 'Product Discovery' },
      { id: 'sk-2', name: 'SQL' },
    ],
    dossierSkills: ['Jira', 'Figma'],
    functionalSkills: ['Roadmapping'],
    experience: [
      {
        id: 'exp-1',
        company: 'ScaleUp Lyon',
        role: 'Senior PM',
        startDate: '2022',
        endDate: 'Présent',
        current: true,
        description: 'Pilotage de la roadmap B2B.',
        detailedDescription: 'Contexte initial.',
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'Analytics Hub',
        description: 'Tableau de bord KPIs.',
      },
    ],
  };

  const sampleApp: JobApplication = {
    id: 'app-1',
    companyName: 'NovaTech',
    roleTitle: 'Lead Product Manager',
    jobDescription: 'Recherche Lead PM SaaS B2B.',
    appliedDate: '2026-12-01',
    status: 'applied',
    notes: 'Premier contact positif.',
    interviewSteps: [
      {
        id: 'step-1',
        title: 'Entretien RH',
        status: 'pending',
        notes: 'Prévu mardi.',
      },
    ],
  };

  it('persists and reads AI chat mode in localStorage defaulting to coach', () => {
    expect(getAiChatMode()).toBe('coach');
    setAiChatMode('action');
    expect(localStorage.getItem(AI_CHAT_MODE_STORAGE_KEY)).toBe('action');
    expect(getAiChatMode()).toBe('action');
    setAiChatMode('coach');
    expect(getAiChatMode()).toBe('coach');
  });

  it('injects Action Mode instructions into buildAiChatSystemPrompt when actionMode is true', () => {
    const prompt = buildAiChatSystemPrompt(sampleResume, sampleApp, { actionMode: true });
    expect(prompt).toContain('MODE ACTION ACTIVÉ');
    expect(prompt).toContain('resumePatch');
    expect(prompt).toContain('applicationPatch');
    expect(prompt).toContain('ScaleUp Lyon');
    expect(prompt).toContain('Entretien RH');

    const directInstructions = buildActionModeSystemInstructions(sampleResume, null);
    expect(directInstructions).toContain('AUCUNE candidature ouverte');
  });

  it('parses pure JSON, fenced JSON blocks, and falls back gracefully on plain text', () => {
    const pure = parseChatActionResponse(
      JSON.stringify({
        reply: 'Titre mis à jour.',
        resumePatch: { personalInfo: { jobTitle: 'Lead PM' } },
      })
    );
    expect(pure.reply).toBe('Titre mis à jour.');
    expect(pure.resumePatch?.personalInfo?.jobTitle).toBe('Lead PM');

    const fenced = parseChatActionResponse(
      'Voici les changements :\n```json\n{"reply":"OK","applicationPatch":{"status":"interviewing"}}\n```'
    );
    expect(fenced.reply).toBe('OK');
    expect(fenced.applicationPatch?.status).toBe('interviewing');

    const plain = parseChatActionResponse('Pouvez-vous préciser le poste visé ?');
    expect(plain.reply).toBe('Pouvez-vous préciser le poste visé ?');
    expect(plain.resumePatch).toBeUndefined();
    expect(plain.applicationPatch).toBeUndefined();
  });

  it('applies ResumeData CV and Dossier de Compétences patches immutably without touching photoUrl', () => {
    const { nextResume, changes } = applyResumeActionPatch(
      sampleResume,
      {
        personalInfo: {
          jobTitle: 'Lead Product Manager',
          yearsOfExperience: '6 ans',
          // @ts-expect-error verifying runtime guard against photoUrl tampering
          photoUrl: 'https://evil.example/x.png',
        },
        summary: 'Lead PM orienté impact et croissance B2B (+35% ARR).',
        addSkills: ['SQL', 'Amplitude', 'OKR'],
        removeSkills: ['Product Discovery'],
        addDossierSkills: ['Mixpanel'],
        addFunctionalSkills: ['Discovery'],
        updateExperiences: [
          {
            matchCompany: 'ScaleUp',
            detailedDescription: 'Contexte enrichi pour le DC.',
            technicalEnvironment: 'Amplitude, Jira, SQL',
            addMissions: [
              {
                title: 'Refonte Onboarding',
                description: 'Réduction du time-to-value de 40%.',
                tasks: [{ title: 'Ateliers utilisateurs', subtasks: ['15 interviews clients'] }],
              },
            ],
          },
        ],
        addProjects: [
          {
            name: 'Design System',
            description: 'Harmonisation UI.',
            technicalEnvironment: 'Figma, Storybook',
          },
        ],
      },
      'fr'
    );

    // Immutability & photoUrl protection
    expect(sampleResume.personalInfo.jobTitle).toBe('Product Manager');
    expect(nextResume.personalInfo.photoUrl).toBe('data:image/png;base64,AAA');

    expect(nextResume.personalInfo.jobTitle).toBe('Lead Product Manager');
    expect(nextResume.personalInfo.yearsOfExperience).toBe('6 ans');
    expect(nextResume.summary).toContain('+35% ARR');
    expect(nextResume.skills.map((s) => s.name)).toEqual(['SQL', 'Amplitude', 'OKR']);
    expect(nextResume.dossierSkills).toEqual(['Jira', 'Figma', 'Mixpanel']);
    expect(nextResume.functionalSkills).toEqual(['Roadmapping', 'Discovery']);
    expect(nextResume.experience[0].detailedDescription).toBe('Contexte enrichi pour le DC.');
    expect(nextResume.experience[0].missions).toHaveLength(1);
    expect(nextResume.experience[0].missions?.[0].tasks?.[0].subtasks).toEqual([
      '15 interviews clients',
    ]);
    expect(nextResume.projects).toHaveLength(2);
    expect(changes.length).toBeGreaterThanOrEqual(6);
  });

  it('applies JobApplication patches immutably (fields, notes, interview steps, career tracking)', () => {
    const { nextApplication, changes } = applyApplicationActionPatch(
      sampleApp,
      {
        status: 'interviewing',
        location: 'Paris (Hybride)',
        contractType: 'cdi',
        salaryExpectation: 75000,
        appendNotes: 'Relance effectuée le 15/12.',
        skillsDossierText: '# Dossier NovaTech\nFocus SaaS B2B.',
        updateInterviewSteps: [
          {
            matchTitle: 'Entretien RH',
            status: 'completed',
            appendNotes: 'Très bon feeling.',
          },
        ],
        addInterviewSteps: [
          {
            title: 'Étude de cas Produit',
            date: '2026-12-20',
            status: 'pending',
            notes: 'Préparer deck 10 slides.',
          },
        ],
        careerTracking: {
          addDevelopedSkills: ['Leadership'],
          achievements: 'Lancement v2.',
        },
      },
      'fr'
    );

    expect(sampleApp.status).toBe('applied');
    expect(nextApplication.status).toBe('interviewing');
    expect(nextApplication.location).toBe('Paris (Hybride)');
    expect(nextApplication.salaryExpectation).toBe(75000);
    expect(nextApplication.notes).toBe('Premier contact positif.\n\nRelance effectuée le 15/12.');
    expect(nextApplication.skillsDossierText).toContain('Dossier NovaTech');
    expect(nextApplication.interviewSteps).toHaveLength(2);
    expect(nextApplication.interviewSteps[0].status).toBe('completed');
    expect(nextApplication.interviewSteps[0].notes).toBe('Prévu mardi.\n\nTrès bon feeling.');
    expect(nextApplication.interviewSteps[1].title).toBe('Étude de cas Produit');
    expect(nextApplication.careerTracking?.developedSkills).toEqual(['Leadership']);
    expect(changes.length).toBeGreaterThanOrEqual(6);
  });
});

describe('aiChatActionService — follow-up dates & career goals', () => {
  const baseApp: JobApplication = {
    id: 'app-followup',
    companyName: 'NovaTech',
    roleTitle: 'Product Manager',
    jobDescription: 'SaaS',
    appliedDate: '2026-12-01',
    status: 'applied',
    interviewSteps: [],
    careerTracking: {
      developedSkills: [],
      skillsToDevelop: [],
      goals: ['Ancien objectif'],
    },
  };

  it('applies valid follow-up dates and clears them with an empty string', () => {
    const { nextApplication, changes } = applyApplicationActionPatch(
      baseApp,
      { nextFollowUpDate: '2026-12-20', lastContactDate: '2026-12-15' },
      'fr'
    );
    expect(nextApplication.nextFollowUpDate).toBe('2026-12-20');
    expect(nextApplication.lastContactDate).toBe('2026-12-15');
    expect(changes.some((c) => c.label.includes('relance'))).toBe(true);

    const cleared = applyApplicationActionPatch(nextApplication, { nextFollowUpDate: '' }, 'en');
    expect(cleared.nextApplication.nextFollowUpDate).toBe('');
  });

  it('rejects malformed date values', () => {
    const { nextApplication, changes } = applyApplicationActionPatch(
      baseApp,
      { nextFollowUpDate: '20/12/2026', lastContactDate: 'tomorrow' },
      'fr'
    );
    expect(nextApplication.nextFollowUpDate).toBeUndefined();
    expect(nextApplication.lastContactDate).toBeUndefined();
    expect(changes).toHaveLength(0);
  });

  it('adds, replaces and removes career goals immutably', () => {
    const added = applyApplicationActionPatch(
      baseApp,
      { careerTracking: { addGoals: ['Devenir Tech Lead', 'Ancien objectif'] } },
      'fr'
    );
    expect(added.nextApplication.careerTracking?.goals).toEqual([
      'Ancien objectif',
      'Devenir Tech Lead',
    ]);

    const replaced = applyApplicationActionPatch(
      baseApp,
      { careerTracking: { goals: ['Nouvel objectif'], removeGoals: ['Ancien objectif'] } },
      'en'
    );
    expect(replaced.nextApplication.careerTracking?.goals).toEqual(['Nouvel objectif']);
    expect(baseApp.careerTracking?.goals).toEqual(['Ancien objectif']);
  });
});
