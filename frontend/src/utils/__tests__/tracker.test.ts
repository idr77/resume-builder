import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { JobApplication, InterviewStep } from '../../types/tracker';
import type { ResumeData } from '../../types/resume';
import {
  computeTrackerStatusCounts,
  filterApplications,
  getApplicationStatusMeta,
  getInterviewStepSummary,
  resolveTrackerErrorPreset,
} from '../trackerHelpers';
import ApplicationTracker from '../../components/Tracker/ApplicationTracker';
import ApplicationDetail from '../../components/Tracker/ApplicationDetail';
import { ToastProvider } from '../../components/Common/ToastContext';
import { restoreItemAtIndex } from '../toastQueue';
import {
  buildInterviewPrepPrompt,
  buildSalaryEstimatePrompt,
  mergeLiveStepNotes,
} from '../aiContextBuilder';
import {
  generateCoverLetterWithGemini,
  generateInterviewPrepWithGemini,
} from '../geminiApiService';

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

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Job Application Tracker state logic', () => {
  const mockResume: ResumeData = {
    language: 'en',
    personalInfo: {
      fullName: 'Jane Doe',
      jobTitle: 'Developer',
      email: 'jane@example.com',
      phone: '111-222',
      location: 'SF',
    },
    summary: 'Developer summary',
    experience: [],
    education: [],
    skills: [],
    resumeLanguages: [],
    interests: [],
    targetJobDescription: '',
  };

  it('should create a valid JobApplication object with initial draft status', () => {
    const newApp: JobApplication = {
      id: 'app-1',
      companyName: 'Google',
      roleTitle: 'Frontend Lead',
      jobDescription: 'React and TS needed...',
      appliedDate: '24/05/2026',
      status: 'draft',
      interviewSteps: [],
      resumeDataUsed: mockResume,
    };

    expect(newApp.companyName).toBe('Google');
    expect(newApp.status).toBe('draft');
    expect(newApp.interviewSteps).toHaveLength(0);
    expect(newApp.resumeDataUsed?.personalInfo.fullName).toBe('Jane Doe');
  });

  it('should support adding interview steps and toggling status', () => {
    const application: JobApplication = {
      id: 'app-1',
      companyName: 'Stripe',
      roleTitle: 'Developer',
      jobDescription: 'Backend work',
      appliedDate: '24/05/2026',
      status: 'interviewing',
      interviewSteps: [],
      resumeDataUsed: mockResume,
    };

    const newStep: InterviewStep = {
      id: 'step-1',
      title: 'Technical Interview',
      status: 'pending',
      notes: '- Prep STAR stories',
      aiPrep: '',
    };

    const updatedSteps = [...application.interviewSteps, newStep];
    const updatedApp = { ...application, interviewSteps: updatedSteps };

    expect(updatedApp.interviewSteps).toHaveLength(1);
    expect(updatedApp.interviewSteps[0].title).toBe('Technical Interview');
    expect(updatedApp.interviewSteps[0].status).toBe('pending');

    // Toggle status to completed
    updatedApp.interviewSteps[0].status = 'completed';
    expect(updatedApp.interviewSteps[0].status).toBe('completed');
  });

  it('should successfully parse valid JSON export for data imports', () => {
    const rawExportJson = `
      [
        {
          "id": "app-1",
          "companyName": "Netflix",
          "roleTitle": "Systems Engineer",
          "jobDescription": "Java, Cloud",
          "appliedDate": "2026-05-24",
          "status": "applied",
          "interviewSteps": []
        }
      ]
    `;

    const parsed = JSON.parse(rawExportJson);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].companyName).toBe('Netflix');
    expect(parsed[0].status).toBe('applied');
  });
});

describe('Job Tracker & Application Detail UI (US-F18)', () => {
  const baseResume: ResumeData = {
    language: 'fr',
    personalInfo: {
      fullName: 'Alex Martin',
      jobTitle: 'Staff Engineer',
      email: 'alex@example.com',
      phone: '0600000000',
      location: 'Paris',
    },
    summary: 'Fullstack & Cloud',
    experience: [],
    education: [],
    skills: [],
    resumeLanguages: [],
    interests: [],
    targetJobDescription: '',
  };

  const sampleApps: JobApplication[] = [
    {
      id: 'app-draft',
      companyName: 'Alan',
      roleTitle: 'Staff Frontend',
      jobDescription: 'TypeScript',
      appliedDate: '01/12/2026',
      status: 'draft',
      interviewSteps: [],
      resumeDataUsed: baseResume,
    },
    {
      id: 'app-interview',
      companyName: 'Doctolib',
      roleTitle: 'Lead React',
      jobDescription: 'React, Node',
      appliedDate: '05/12/2026',
      status: 'interviewing',
      interviewSteps: [
        { id: 's1', title: 'RH', status: 'completed', notes: 'OK' },
        { id: 's2', title: 'Tech', status: 'pending', notes: '' },
      ],
    },
    {
      id: 'app-offer',
      companyName: 'Mistral',
      roleTitle: 'Senior UI Engineer',
      jobDescription: 'Design systems',
      appliedDate: '10/12/2026',
      status: 'offer',
      interviewSteps: [{ id: 's3', title: 'Final', status: 'completed', notes: 'Offer' }],
      contractType: 'cdi',
      salaryExpectation: 70000,
      salaryOffer: 75000,
    },
    {
      id: 'app-rejected',
      companyName: 'Qonto',
      roleTitle: 'Frontend Engineer',
      jobDescription: 'Web',
      appliedDate: '11/12/2026',
      status: 'rejected',
      interviewSteps: [{ id: 's4', title: 'Screen', status: 'failed', notes: '' }],
    },
  ];

  it('computes status counters and filters applications by status group and search query', () => {
    const counts = computeTrackerStatusCounts(sampleApps);
    expect(counts).toEqual({
      total: 4,
      inProgress: 2,
      offers: 1,
      rejected: 1,
    });

    expect(filterApplications(sampleApps, 'all', '')).toHaveLength(4);
    expect(filterApplications(sampleApps, 'in_progress', '').map((a) => a.id)).toEqual([
      'app-draft',
      'app-interview',
    ]);
    expect(filterApplications(sampleApps, 'offer', '').map((a) => a.id)).toEqual(['app-offer']);
    expect(filterApplications(sampleApps, 'rejected', '').map((a) => a.id)).toEqual([
      'app-rejected',
    ]);
    expect(filterApplications(sampleApps, 'all', 'react').map((a) => a.id)).toEqual([
      'app-interview',
    ]);
  });

  it('summarizes interview steps and resolves localized status metadata & error presets', () => {
    const summary = getInterviewStepSummary(sampleApps[1].interviewSteps);
    expect(summary).toEqual({
      total: 2,
      completed: 1,
      pending: 1,
      failed: 0,
      progressPercent: 50,
    });

    const offerMetaFr = getApplicationStatusMeta('offer', 'fr');
    expect(offerMetaFr.localizedLabel).toBe('Offre reçue');
    expect(offerMetaFr.stripeClass).toContain('border-l-status-success');

    const acceptedMetaFr = getApplicationStatusMeta('accepted', 'fr');
    expect(acceptedMetaFr.localizedLabel).toBe('Acceptée');
    expect(acceptedMetaFr.dotClass).toContain('bg-emerald-600');
    const acceptedMetaEn = getApplicationStatusMeta('accepted', 'en');
    expect(acceptedMetaEn.localizedLabel).toBe('Accepted');

    expect(resolveTrackerErrorPreset('Clé API Gemini manquante')).toBe('missingApiKey');
    expect(resolveTrackerErrorPreset('Quota 429 exceeded')).toBe('quota');
    expect(resolveTrackerErrorPreset('Cloud network error')).toBe('network');
    expect(resolveTrackerErrorPreset('Unexpected failure')).toBe('generic');
  });

  it('renders ApplicationTracker responsive grid, clickable status counters, status stripe and protected action menu', () => {
    const html = renderToStaticMarkup(
      React.createElement(ApplicationTracker, {
        activeResumeData: baseResume,
        onSelectApplication: () => {},
        language: 'fr',
        initialApplications: sampleApps,
      })
    );

    expect(html).toContain('data-testid="tracker-status-counters"');
    expect(html).toContain('Total');
    expect(html).toContain('En cours');
    expect(html).toContain('Offres');
    expect(html).toContain('Refusées');

    // Status counters appear after search input
    expect(html.indexOf('tracker-status-counters')).toBeGreaterThan(
      html.indexOf('Rechercher une entreprise')
    );

    // Responsive 2-3 column grid and cards with lateral stripes & protected action menu
    expect(html).toContain('data-testid="tracker-applications-grid"');
    expect(html).toContain('md:grid-cols-2 xl:grid-cols-3');
    expect(html).toContain('border-l-[3px] border-l-status-success');
    expect(html).toContain('border-l-[3px] border-l-status-warning');
    expect(html).toContain('1/2');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('stroke-width="1.75"');
  });

  it('renders EmptyState in ApplicationTracker when no applications exist', () => {
    const html = renderToStaticMarkup(
      React.createElement(ApplicationTracker, {
        activeResumeData: baseResume,
        onSelectApplication: () => {},
        language: 'fr',
        initialApplications: [],
      })
    );

    expect(html).toContain('data-component="empty-state"');
    expect(html).toContain('Aucune candidature enregistrée');
  });

  it('renders harmonized ApplicationDetail with timeline, cover letter, salary simulator and dark mode contrast', () => {
    const html = renderToStaticMarkup(
      React.createElement(ApplicationDetail, {
        application: sampleApps[2],
        activeResumeData: baseResume,
        onBack: () => {},
        onUpdate: () => {},
        language: 'fr',
      })
    );

    expect(html).toContain('Mistral');
    expect(html).toContain('Senior UI Engineer');
    expect(html).toContain('data-testid="detail-interview-timeline"');
    expect(html).toContain('data-testid="detail-cover-letter-section"');
    expect(html).toContain('data-testid="detail-salary-simulator"');
    expect(html).toContain('Export OneNote');
    expect(html).toContain('+5000 € / an');
    expect(html).toContain('dark:bg-gray-900');
    expect(html).toContain('dark:text-gray-100');
    expect(html).toContain('stroke-width="1.75"');
  });

  it('supports reversible undo restoration for deleted applications and interview steps inside ToastProvider (US-F20)', () => {
    const remainingApps = sampleApps.filter((a) => a.id !== 'app-interview');
    const restoredApps = restoreItemAtIndex(remainingApps, sampleApps[1], 1, (a) => a.id);
    expect(restoredApps.map((a) => a.id)).toEqual([
      'app-draft',
      'app-interview',
      'app-offer',
      'app-rejected',
    ]);

    const steps = sampleApps[1].interviewSteps;
    const remainingSteps = steps.filter((s) => s.id !== 's1');
    const restoredSteps = restoreItemAtIndex(remainingSteps, steps[0], 0, (s) => s.id);
    expect(restoredSteps.map((s) => s.id)).toEqual(['s1', 's2']);

    const hostedTrackerHtml = renderToStaticMarkup(
      React.createElement(
        ToastProvider,
        { language: 'fr' },
        React.createElement(ApplicationTracker, {
          activeResumeData: baseResume,
          onSelectApplication: () => {},
          language: 'fr',
          initialApplications: sampleApps,
        })
      )
    );
    expect(hostedTrackerHtml).toContain('data-testid="tracker-applications-grid"');
  });
});

describe('Tracker AI Context Enrichment (US-F28)', () => {
  const enrichedResume: ResumeData = {
    language: 'fr',
    personalInfo: {
      fullName: 'Camille Laurent',
      jobTitle: 'Staff Full Stack Engineer',
      email: 'camille@example.com',
      phone: '0611223344',
      location: 'Paris, France',
      photoUrl: 'data:image/png;base64,FAKE_PHOTO_PAYLOAD',
    },
    summary: 'Architecte React, TypeScript et Java Spring Boot.',
    experience: [
      {
        id: 'exp-1',
        company: 'CloudTech',
        role: 'Lead Engineer',
        location: 'Paris',
        startDate: '01/2020',
        endDate: '12/2024',
        current: false,
        description: 'Migration microservices Java & React, latence réduite de 40%.',
      },
    ],
    education: [
      {
        id: 'edu-1',
        school: 'INSA',
        degree: 'Ingénieur Informatique',
        startDate: '2014',
        endDate: '2019',
        description: 'Systèmes distribués',
      },
    ],
    skills: [
      { id: 'sk-1', name: 'React' },
      { id: 'sk-2', name: 'TypeScript' },
      { id: 'sk-3', name: 'Java' },
    ],
    resumeLanguages: [
      { id: 'lang-1', name: 'Français', level: 3 },
      { id: 'lang-2', name: 'Anglais', level: 2 },
    ],
    interests: [{ id: 'int-1', name: 'Open Source' }],
    targetJobDescription: 'Poste Staff Engineer React / Java sur Paris.',
    coverLetter: 'Ancien brouillon à ne pas réinjecter.',
  };

  const baseSteps: InterviewStep[] = [
    {
      id: 'step-rh',
      title: 'Échange RH',
      date: '2026-12-02',
      status: 'completed',
      notes: 'Package évoqué 70k € fixe, télétravail 3j/semaine.',
      aiPrep: 'INTERNAL_AIPREP_MARKER_DO_NOT_ECHO',
    },
    {
      id: 'step-tech',
      title: 'Entretien Technique React & Java',
      date: '2026-12-12',
      status: 'pending',
      notes: 'Ancienne note sauvegardée.',
      aiPrep: 'ANOTHER_AIPREP_MARKER',
    },
  ];

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mergeLiveStepNotes injects unsaved live notes into the active step without mutating existing steps', () => {
    const liveNote = 'Budget validé 75k € + 8k variable + BSPCE (non sauvegardé)';
    const merged = mergeLiveStepNotes(baseSteps, 'step-tech', liveNote);

    expect(merged).toHaveLength(2);
    expect(merged).not.toBe(baseSteps);
    expect(merged[0]).not.toBe(baseSteps[0]);
    expect(merged[1]).not.toBe(baseSteps[1]);

    expect(merged[0].notes).toBe('Package évoqué 70k € fixe, télétravail 3j/semaine.');
    expect(merged[1].notes).toBe(liveNote);
    expect(baseSteps[1].notes).toBe('Ancienne note sauvegardée.');

    // Handles null activeStepId and undefined steps safely
    const unchanged = mergeLiveStepNotes(baseSteps, null, 'ignored');
    expect(unchanged[1].notes).toBe('Ancienne note sauvegardée.');
    expect(mergeLiveStepNotes(undefined, 'step-tech', liveNote)).toEqual([]);
  });

  it('buildSalaryEstimatePrompt includes live merged interview step notes, applicationNotes, skillsDossierText, company/contract/location metadata, and estimated years of experience', () => {
    const liveStepNote = 'Fourchette confirmée 72k-78k € + 10% variable + 3j remote par semaine';
    const mergedSteps = mergeLiveStepNotes(baseSteps, 'step-tech', liveStepNote);

    const { systemPrompt, userPrompt } = buildSalaryEstimatePrompt({
      resumeData: enrichedResume,
      language: 'fr',
      companyName: 'Mistral AI',
      roleTitle: 'Staff Full Stack Engineer',
      companyType: 'scaleup',
      location: 'Paris (Hybride)',
      contractType: 'cdi',
      salaryExpectation: 75000,
      salaryOffer: 72000,
      jobDescription: 'React, TypeScript, Java 25, architecture haute disponibilité.',
      skillsDossierText: 'Dossier : pilotage équipe 6 personnes et refonte paiement.',
      applicationNotes: 'Note générale : équipe produit stratégique, forte croissance.',
      interviewSteps: mergedSteps,
    });

    expect(systemPrompt).toBeTruthy();
    expect(userPrompt).toContain(liveStepNote);
    expect(userPrompt).toContain('Package évoqué 70k € fixe, télétravail 3j/semaine.');
    expect(userPrompt).toContain('Note générale : équipe produit stratégique, forte croissance.');
    expect(userPrompt).toContain('Dossier : pilotage équipe 6 personnes et refonte paiement.');
    expect(userPrompt).toContain('Mistral AI');
    expect(userPrompt).toContain('Scale-up');
    expect(userPrompt).toContain('CDI (Salarié)');
    expect(userPrompt).toContain('Paris (Hybride)');
    expect(userPrompt).toContain('5 ans');
    expect(userPrompt).toContain('### 📊 Estimation et Référence du Marché');
    expect(userPrompt).toContain('### 🔍 Positionnement du Candidat (Forces & Faiblesses)');
    expect(userPrompt).toContain('### ⚖️ Comparatif & Analyse Financière');
    expect(userPrompt).toContain('### 💡 Stratégie de Négociation & Arguments');
    expect(userPrompt).not.toContain('INTERNAL_AIPREP_MARKER_DO_NOT_ECHO');
    expect(userPrompt).not.toContain('FAKE_PHOTO_PAYLOAD');
  });

  it('buildInterviewPrepPrompt includes all interview steps & notes (marking focusStepId) and the 4 structured sections', () => {
    const liveTechNote = 'Focus live coding sur React hooks et concurrence Java';
    const mergedSteps = mergeLiveStepNotes(baseSteps, 'step-tech', liveTechNote);

    const { systemPrompt, userPrompt } = buildInterviewPrepPrompt({
      resumeData: enrichedResume,
      jobDescription: 'React, TypeScript, Java 25',
      stepTitle: 'Entretien Technique React & Java',
      focusStepId: 'step-tech',
      language: 'fr',
      companyName: 'Mistral AI',
      roleTitle: 'Staff Full Stack Engineer',
      companyType: 'scaleup',
      contractType: 'cdi',
      location: 'Paris (Hybride)',
      status: 'interviewing',
      skillsDossierText: 'Dossier technique microservices',
      applicationNotes: 'Priorité qualité logicielle et tests.',
      interviewSteps: mergedSteps,
    });

    expect(systemPrompt).toBeTruthy();
    expect(userPrompt).toContain('1. [Complété] Échange RH (2026-12-02)');
    expect(userPrompt).toContain('Package évoqué 70k € fixe, télétravail 3j/semaine.');
    expect(userPrompt).toContain(
      '2. [À venir] Entretien Technique React & Java (2026-12-12) [ÉTAPE CIBLÉE]'
    );
    expect(userPrompt).toContain(liveTechNote);
    expect(userPrompt).toContain('Priorité qualité logicielle et tests.');
    expect(userPrompt).toContain('Dossier technique microservices');
    expect(userPrompt).toContain('### 🎯 Objectifs de l\'étape');
    expect(userPrompt).toContain('### ❓ Top 5 Questions & Réponses sur-mesure');
    expect(userPrompt).toContain('### 💻 Sujets techniques & Méthodes à réviser');
    expect(userPrompt).toContain('#### 🧠 Exercices de Coding / Debugging Pratique');
    expect(userPrompt).toContain('### 💬 Questions intelligentes à poser');
    expect(userPrompt).not.toContain('INTERNAL_AIPREP_MARKER_DO_NOT_ECHO');
    expect(userPrompt).not.toContain('ANOTHER_AIPREP_MARKER');
  });

  it('generateCoverLetterWithGemini and generateInterviewPrepWithGemini transmit full application context with body-only formatting and zero bracket placeholders', async () => {
    const liveStepNote = 'Directrice technique sensible à la performance et au mentorat';
    const mergedSteps = mergeLiveStepNotes(baseSteps, 'step-tech', liveStepNote);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: 'Madame, Monsieur,\n\nLettre ciblée.\n\nCordialement,\nCamille Laurent',
                  },
                ],
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: '### 🎯 Objectifs de l\'étape\nPréparation ciblée.' }],
              },
            },
          ],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const letter = await generateCoverLetterWithGemini(
      'test-gemini-key',
      JSON.stringify(enrichedResume),
      'Staff Full Stack Engineer React Java',
      'fr',
      'Mistral AI',
      'Staff Full Stack Engineer',
      'Dossier : migration Java 25 & React 19',
      {
        companyType: 'scaleup',
        contractType: 'cdi',
        location: 'Paris (Hybride)',
        applicationNotes: 'Note générale : insister sur la latence réduite de 40%.',
        interviewSteps: mergedSteps,
      }
    );

    expect(letter).toContain('Camille Laurent');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const coverLetterPayload = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    const coverLetterPromptText: string = coverLetterPayload.contents[0].parts[0].text;
    expect(coverLetterPayload.generationConfig.temperature).toBe(0.7);
    expect(coverLetterPromptText).toContain(liveStepNote);
    expect(coverLetterPromptText).toContain('Package évoqué 70k € fixe');
    expect(coverLetterPromptText).toContain('Note générale : insister sur la latence réduite de 40%.');
    expect(coverLetterPromptText).toContain('Dossier : migration Java 25 & React 19');
    expect(coverLetterPromptText).toContain('Mistral AI');
    expect(coverLetterPromptText).toContain('Scale-up');
    expect(coverLetterPromptText).toContain('CDI (Salarié)');
    expect(coverLetterPromptText).toContain('Paris (Hybride)');
    expect(coverLetterPromptText).toContain('CoverLetterPDFTemplate.tsx');
    expect(coverLetterPromptText).toContain('STRICT BODY-ONLY FORMATTING');
    expect(coverLetterPromptText).not.toContain('FAKE_PHOTO_PAYLOAD');
    expect(coverLetterPromptText).not.toContain('Ancien brouillon à ne pas réinjecter');
    expect(coverLetterPromptText).not.toMatch(
      /\[(?:Date|Nom|Name|Company|Entreprise|Adresse|Téléphone|Email|Nom du recruteur)\]/i
    );

    const prep = await generateInterviewPrepWithGemini(
      'test-gemini-key',
      JSON.stringify(enrichedResume),
      'Staff Full Stack Engineer React Java',
      'Entretien Technique React & Java',
      'Dossier : migration Java 25 & React 19',
      'Note générale : insister sur la latence réduite de 40%.',
      'Mistral AI',
      'Staff Full Stack Engineer',
      {
        stepId: 'step-tech',
        language: 'fr',
        companyType: 'scaleup',
        contractType: 'cdi',
        location: 'Paris (Hybride)',
        status: 'interviewing',
        interviewSteps: mergedSteps,
      }
    );

    expect(prep).toContain('Objectifs');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const prepPayload = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    const prepPromptText: string = prepPayload.contents[0].parts[0].text;
    expect(prepPayload.generationConfig.temperature).toBe(0.7);
    expect(prepPromptText).toContain(liveStepNote);
    expect(prepPromptText).toContain('[ÉTAPE CIBLÉE]');
    expect(prepPromptText).toContain('Note générale : insister sur la latence réduite de 40%.');
    expect(prepPromptText).toContain('Dossier : migration Java 25 & React 19');
    expect(prepPromptText).toContain('Mistral AI');
    expect(prepPromptText).toContain('Scale-up');
    expect(prepPromptText).toContain('CDI (Salarié)');
    expect(prepPromptText).toContain('Paris (Hybride)');
    expect(prepPromptText).toContain('interviewing');
    expect(prepPromptText).toContain('### 🎯 Objectifs de l\'étape');
    expect(prepPromptText).toContain('### ❓ Top 5 Questions & Réponses sur-mesure');
    expect(prepPromptText).toContain('### 💻 Sujets techniques & Méthodes à réviser');
    expect(prepPromptText).toContain('### 💬 Questions intelligentes à poser');
    expect(prepPromptText).not.toContain('FAKE_PHOTO_PAYLOAD');
    expect(prepPromptText).not.toMatch(
      /\[(?:Date|Nom|Name|Company|Entreprise|Adresse|Téléphone|Email|Nom du recruteur)\]/i
    );
  });
});

