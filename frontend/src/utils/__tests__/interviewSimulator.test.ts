// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import { callFeatureLlm } from '../aiFeatureClient';
import {
  INTERVIEW_SIMULATOR_STORAGE_KEY,
  buildSimulatorSessionKey,
  clearSimulatorSession,
  evaluateStarAnswer,
  generateInterviewQuestions,
  generateLocalInterviewQuestions,
  loadSimulatorSession,
  saveSimulatorSession,
  type SimulatorInput,
  type SimulatorSession,
} from '../interviewSimulator';

vi.mock('../aiFeatureClient', () => ({
  callFeatureLlm: vi.fn(),
}));

const createMemoryStorage = (): Storage => {
  let store: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(store).length;
    },
    clear() {
      store = {};
    },
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    key(index: number) {
      return Object.keys(store)[index] ?? null;
    },
    removeItem(key: string) {
      delete store[key];
    },
    setItem(key: string, value: string) {
      store[key] = String(value);
    },
  };
};

const testStorage = createMemoryStorage();
try {
  Object.defineProperty(globalThis, 'localStorage', {
    value: testStorage,
    configurable: true,
    writable: true,
  });
} catch {
  // Ignore environments where localStorage is not configurable.
}

const resumeData: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  personalInfo: {
    ...initialResumeState.personalInfo,
    fullName: 'Camille Martin',
    jobTitle: 'Développeuse Full Stack',
  },
  skills: [
    { id: 'sk-1', name: 'React' },
    { id: 'sk-2', name: 'TypeScript' },
    { id: 'sk-3', name: 'Docker' },
  ],
  experience: [
    {
      id: 'exp-1',
      company: 'Acme Tech',
      role: 'Développeuse Full Stack',
      startDate: '2021',
      endDate: 'Present',
      current: true,
      description: 'Développement d’une plateforme React et TypeScript.',
    },
  ],
};

const baseInput: SimulatorInput = {
  companyName: 'NovaTech',
  roleTitle: 'Développeuse Full Stack',
  jobDescription:
    'Nous recherchons un profil React et TypeScript maîtrisant Docker, PostgreSQL et la CI/CD pour rejoindre une équipe produit.',
  resumeData,
  stepTitle: 'Entretien technique',
  language: 'fr',
};

const makeSession = (overrides: Partial<SimulatorSession> = {}): SimulatorSession => ({
  questions: [
    {
      id: 'sim-q-1',
      question: 'Pourquoi ce poste ?',
      category: 'motivation',
    },
  ],
  answers: { 'sim-q-1': 'Ma réponse' },
  feedbacks: {},
  source: 'local',
  updatedAt: '2026-12-18T09:00:00.000Z',
  ...overrides,
});

beforeEach(() => {
  testStorage.clear();
  vi.clearAllMocks();
});

describe('generateLocalInterviewQuestions', () => {
  it('generates 5 to 7 deterministic questions grounded in the job keywords', () => {
    const first = generateLocalInterviewQuestions(baseInput);
    const second = generateLocalInterviewQuestions(baseInput);

    expect(first).toEqual(second);
    expect(first.length).toBeGreaterThanOrEqual(5);
    expect(first.length).toBeLessThanOrEqual(7);
    expect(first.map((q) => q.id)).toEqual(first.map((_, index) => `sim-q-${index + 1}`));

    const joinedFr = first.map((q) => q.question).join(' ');
    expect(joinedFr).toMatch(/React/i);
    expect(joinedFr).toMatch(/TypeScript/i);
    expect(joinedFr).toContain('NovaTech');
    expect(joinedFr).toContain('Acme Tech');
    expect(joinedFr).not.toMatch(/\[[^\]]+\]/);

    // No invented company or experience names
    expect(joinedFr).not.toContain('Google');
  });

  it('generates English questions when language is en', () => {
    const questions = generateLocalInterviewQuestions({
      ...baseInput,
      language: 'en',
      stepTitle: 'HR interview',
    });

    expect(questions.length).toBeGreaterThanOrEqual(5);
    expect(questions.length).toBeLessThanOrEqual(7);
    const joined = questions.map((q) => q.question).join(' ');
    expect(joined).toContain('Why do you want to join');
    expect(joined).toContain('NovaTech');
    expect(joined).toMatch(/React|TypeScript/);
  });

  it('respects a requested count within the 5-7 range and handles empty inputs safely', () => {
    const sparse = generateLocalInterviewQuestions({
      companyName: '',
      roleTitle: '',
      jobDescription: '',
      resumeData: {
        ...initialResumeState,
        skills: [],
        experience: [],
      },
      language: 'fr',
      count: 5,
    });

    expect(sparse.length).toBe(5);
    for (const q of sparse) {
      expect(q.question.length).toBeGreaterThan(10);
      expect(q.question).not.toMatch(/\[[^\]]+\]/);
    }

    const seven = generateLocalInterviewQuestions({ ...baseInput, count: 7 });
    expect(seven.length).toBe(7);
  });

  it('adapts question categories to technical versus HR steps', () => {
    const technical = generateLocalInterviewQuestions({
      ...baseInput,
      stepTitle: 'Entretien technique',
    });
    expect(technical.some((q) => q.category === 'technical')).toBe(true);

    const hr = generateLocalInterviewQuestions({
      ...baseInput,
      stepTitle: 'Entretien RH',
      jobDescription: 'Poste polyvalent au sein d’une équipe.',
    });
    expect(hr.some((q) => q.category === 'technical')).toBe(false);
    expect(hr.some((q) => q.category === 'behavioral')).toBe(true);
  });
});

describe('generateInterviewQuestions', () => {
  it('returns AI questions when the LLM responds with a valid JSON array', async () => {
    vi.mocked(callFeatureLlm).mockResolvedValue(
      '```json\n[{"question":"Parlez-nous de votre expérience React.","category":"technical","hint":"Utilisez STAR."},{"question":"Comment gérez-vous les priorités ?","category":"behavioral"}]\n```'
    );

    const result = await generateInterviewQuestions(baseInput);

    expect(result.source).toBe('ai');
    expect(result.questions).toHaveLength(2);
    expect(result.questions[0].question).toBe('Parlez-nous de votre expérience React.');
    expect(result.questions[0].category).toBe('technical');
    expect(result.questions[1].category).toBe('behavioral');
    expect(callFeatureLlm).toHaveBeenCalledTimes(1);

    const [systemPrompt, userPrompt, options] = vi.mocked(callFeatureLlm).mock.calls[0];
    expect(systemPrompt.length).toBeGreaterThan(10);
    expect(userPrompt).toContain('NovaTech');
    expect(options?.feature).toBe('INTERVIEW_SIMULATOR');
  });

  it('accepts plain string arrays and filters placeholder questions', async () => {
    vi.mocked(callFeatureLlm).mockResolvedValue(
      '["Pourquoi NovaTech ?","[Nom du recruteur] question interdite","Quelle est votre expérience Docker ?"]'
    );

    const result = await generateInterviewQuestions(baseInput);

    expect(result.source).toBe('ai');
    expect(result.questions.map((q) => q.question)).toEqual([
      'Pourquoi NovaTech ?',
      'Quelle est votre expérience Docker ?',
    ]);
  });

  it('falls back to local questions when the AI returns invalid JSON', async () => {
    vi.mocked(callFeatureLlm).mockResolvedValue('This is not JSON at all');

    const result = await generateInterviewQuestions(baseInput);

    expect(result.source).toBe('local');
    expect(result.questions.length).toBeGreaterThanOrEqual(5);
    expect(result.questions).toEqual(generateLocalInterviewQuestions(baseInput));
  });

  it('falls back to local questions when the LLM call rejects and never throws', async () => {
    vi.mocked(callFeatureLlm).mockRejectedValue(new Error('AI API key missing'));

    await expect(generateInterviewQuestions(baseInput)).resolves.toMatchObject({
      source: 'local',
    });
    const result = await generateInterviewQuestions(baseInput);
    expect(result.questions.length).toBeGreaterThanOrEqual(5);
  });
});

describe('evaluateStarAnswer', () => {
  it('returns zero score and suggestions for an empty answer (FR and EN)', () => {
    for (const language of ['fr', 'en'] as const) {
      const feedback = evaluateStarAnswer('   ', language);
      expect(feedback.score).toBe(0);
      expect(feedback.maxScore).toBe(4);
      expect(feedback.dimensions).toHaveLength(4);
      expect(feedback.dimensions.every((d) => d.satisfied === false && d.score === 0)).toBe(true);
      expect(feedback.strengths).toEqual([]);
      expect(feedback.suggestions.length).toBeGreaterThanOrEqual(4);
      expect(feedback.dimensions.map((d) => d.key)).toEqual([
        'situation',
        'task',
        'action',
        'result',
      ]);
    }
  });

  it('scores a complete French STAR answer 4/4 with localized feedback', () => {
    const answer =
      "Lorsque j'étais développeuse chez Acme Tech, mon objectif était de réduire les délais de livraison de l'équipe. J'ai conçu une nouvelle architecture React, coordonné les développeurs et mis en place des tests automatisés. Résultat : nous avons réduit les délais de 30% et gagné 5 jours par mois.";
    const feedback = evaluateStarAnswer(answer, 'fr');

    expect(feedback.score).toBe(4);
    expect(feedback.maxScore).toBe(4);
    expect(feedback.dimensions.every((d) => d.satisfied && d.score === 1)).toBe(true);
    expect(feedback.dimensions.map((d) => d.label)).toEqual([
      'Situation',
      'Tâche',
      'Action',
      'Résultat',
    ]);
    expect(feedback.strengths).toHaveLength(4);
    expect(feedback.strengths.join(' ')).toMatch(/contexte/i);
    expect(feedback.suggestions.length).toBeGreaterThan(0);
    expect(feedback.suggestions.join(' ')).toMatch(/réponse STAR complète/i);
  });

  it('scores a complete English STAR answer 4/4 with English labels', () => {
    const answer =
      'When I worked as a software engineer at Acme, my task was to reduce release delays. I designed a new deployment pipeline, coordinated the team and implemented automated tests. As a result, we reduced delivery time by 40% and saved 3 days per week.';
    const feedback = evaluateStarAnswer(answer, 'en');

    expect(feedback.score).toBe(4);
    expect(feedback.dimensions.map((d) => d.label)).toEqual([
      'Situation',
      'Task',
      'Action',
      'Result',
    ]);
    expect(feedback.strengths.join(' ')).toContain('context');
    expect(feedback.suggestions.join(' ')).toMatch(/STAR answer/i);
  });

  it('scores a partial answer between 1 and 3 and flags missing result', () => {
    const feedback = evaluateStarAnswer("J'ai travaillé sur un projet React.", 'fr');

    expect(feedback.score).toBeGreaterThanOrEqual(1);
    expect(feedback.score).toBeLessThan(4);
    const resultDim = feedback.dimensions.find((d) => d.key === 'result');
    expect(resultDim?.satisfied).toBe(false);
    expect(resultDim?.feedback).toMatch(/résultat/i);
    expect(feedback.suggestions.join(' ')).toMatch(/Quantifiez le résultat/i);
    expect(feedback.strengths.length).toBeGreaterThan(0);
  });

  it('detects result keywords without metrics', () => {
    const feedback = evaluateStarAnswer(
      "Dans le cadre de mon projet d'équipe, ma mission était de refondre le module de paiement. J'ai développé la nouvelle version et livré le résultat dans les délais.",
      'fr'
    );
    expect(feedback.dimensions.find((d) => d.key === 'result')?.satisfied).toBe(true);
    expect(feedback.score).toBe(4);
  });
});

describe('localStorage session persistence', () => {
  it('builds application/step keys with a general fallback', () => {
    expect(buildSimulatorSessionKey('app-1', 'step-2')).toBe('app-1::step-2');
    expect(buildSimulatorSessionKey('app-1')).toBe('app-1::general');
    expect(buildSimulatorSessionKey('app-1', '')).toBe('app-1::general');
    expect(buildSimulatorSessionKey('app-1', null)).toBe('app-1::general');
  });

  it('saves, loads and clears sessions per key', () => {
    const keyA = buildSimulatorSessionKey('app-1', 'step-1');
    const keyB = buildSimulatorSessionKey('app-1', 'step-2');
    const sessionA = makeSession();
    const sessionB = makeSession({
      questions: [{ id: 'q-b', question: 'Autre question', category: 'behavioral' }],
      answers: { 'q-b': 'Autre réponse' },
      source: 'ai',
    });

    saveSimulatorSession(keyA, sessionA);
    saveSimulatorSession(keyB, sessionB);

    expect(loadSimulatorSession(keyA)).toMatchObject({
      source: 'local',
      answers: { 'sim-q-1': 'Ma réponse' },
    });
    expect(loadSimulatorSession(keyB)).toMatchObject({
      source: 'ai',
      answers: { 'q-b': 'Autre réponse' },
    });

    clearSimulatorSession(keyA);
    expect(loadSimulatorSession(keyA)).toBeNull();
    expect(loadSimulatorSession(keyB)).not.toBeNull();
    expect(loadSimulatorSession('unknown::key')).toBeNull();
  });

  it('tolerates corrupted JSON and invalid stored shapes', () => {
    testStorage.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, '{not valid json');
    expect(loadSimulatorSession('app-1::general')).toBeNull();

    // Saving over a corrupted store should recover cleanly.
    const key = buildSimulatorSessionKey('app-2');
    saveSimulatorSession(key, makeSession());
    expect(loadSimulatorSession(key)).not.toBeNull();

    testStorage.setItem(
      INTERVIEW_SIMULATOR_STORAGE_KEY,
      JSON.stringify({ 'app-3::general': { questions: 'broken' } })
    );
    expect(loadSimulatorSession('app-3::general')).toBeNull();

    testStorage.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, '[]');
    expect(loadSimulatorSession('app-1::general')).toBeNull();
  });

  it('preserves feedback and answers across save/load and tolerates invalid feedback entries', () => {
    const key = buildSimulatorSessionKey('app-9', 'step-3');
    const feedback = evaluateStarAnswer(
      "Contexte : projet interne. Objectif : livrer vite. J'ai conçu l'outil. Résultat : 20% de gain.",
      'fr'
    );
    saveSimulatorSession(
      key,
      makeSession({
        answers: { 'sim-q-1': 'Réponse complète' },
        feedbacks: { 'sim-q-1': feedback, broken: { score: 'nope' } as never },
      })
    );

    const loaded = loadSimulatorSession(key);
    expect(loaded?.feedbacks['sim-q-1']).toEqual(feedback);
    expect(loaded?.feedbacks.broken).toBeUndefined();
  });
});
