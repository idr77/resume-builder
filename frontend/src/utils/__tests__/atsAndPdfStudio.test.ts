import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import type { InterviewStep, JobApplication } from '../../types/tracker';
import { analyzeResumeMatch } from '../atsOptimizer';
import {
  buildAtsAdvisorPrompt,
  resolveMatchingApplicationForJob,
  TRACKER_LOCAL_STORAGE_KEY,
} from '../aiContextBuilder';
import { apiService } from '../apiService';
import {
  globalOptimizeResumeWithGemini,
  rewriteExperienceWithGemini,
  rewriteSkillsWithGemini,
} from '../geminiApiService';

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: { children: React.ReactNode }) => React.createElement('div', { 'data-pdf-doc': 'true' }, children),
  Page: ({ children }: { children: React.ReactNode }) => React.createElement('div', { 'data-pdf-page': 'true' }, children),
  Text: ({ children }: { children: React.ReactNode }) => React.createElement('span', null, children),
  View: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  Image: () => React.createElement('img'),
  Link: ({ children }: { children: React.ReactNode }) => React.createElement('a', null, children),
  Font: { registerHyphenationCallback: vi.fn() },
  StyleSheet: { create: (styles: Record<string, unknown>) => styles },
  PDFViewer: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-mock-pdf-viewer': 'true' }, children),
  PDFDownloadLink: ({
    children,
    fileName,
  }: {
    children: React.ReactNode | ((state: { loading: boolean }) => React.ReactNode);
    fileName?: string;
  }) =>
    React.createElement(
      'a',
      { 'data-mock-pdf-download': fileName || 'document.pdf' },
      typeof children === 'function' ? children({ loading: false }) : children
    ),
}));

import OptimizationDashboard from '../../components/Preview/OptimizationDashboard';
import StyleControls from '../../components/Preview/StyleControls';
import PdfStudio from '../../components/Preview/PdfStudio';
import { isCoverLetterEmpty } from '../../utils/pdfFilter';
import { resolvePreviewTabOnWorkflowChange } from '../../utils/appHelpers';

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
  apiService.invalidateApplicationCaches();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  apiService.invalidateApplicationCaches();
});

describe('ATS Matching & PDF Studio (US-F17)', () => {
  it('renders full-width target job description above ATS score and clean skill badges', () => {
    const resume: ResumeData = {
      ...initialResumeState,
      language: 'fr',
      targetJobDescription: 'Développeur React TypeScript Docker',
    };
    const result = analyzeResumeMatch(resume, ['React', 'TypeScript', 'Docker']);

    const html = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: resume,
        onChange: () => {},
        result,
        setAiKeywords: () => {},
      })
    );

    expect(html).toContain('Description de poste (Cible)');
    expect(html).toContain('rows="6"');
    expect(html).toContain('Score ATS');
    expect(html).toContain('67%');
    expect(html).toContain('Docker');
    expect(html).toContain('React');
    expect(html).not.toContain('bg-gradient-to-br');
    expect(html).toContain('stroke-width="1.75"');

    // Job description input section appears before score & diagnostic sections
    const jdIdx = html.indexOf('ats-target-job-description');
    const scoreIdx = html.indexOf('Score ATS');
    const diagIdx = html.indexOf('Diagnostic ATS détaillé');
    expect(jdIdx).toBeGreaterThan(-1);
    expect(scoreIdx).toBeGreaterThan(jdIdx);
    expect(diagIdx).toBeGreaterThan(scoreIdx);
  });

  it('renders empty state guidance in OptimizationDashboard when no keywords are extracted', () => {
    const resume: ResumeData = {
      ...initialResumeState,
      language: 'fr',
      targetJobDescription: '',
    };
    const result = analyzeResumeMatch(resume, []);

    const html = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: resume,
        onChange: () => {},
        result,
        setAiKeywords: () => {},
      })
    );

    expect(html).toContain('data-component="empty-state"');
    expect(html).toContain('Aucune offre analysée');
    expect(html).toContain('--%');
  });

  it('renders structured StyleControls popover aligned with design tokens and dark mode', () => {
    const html = renderToStaticMarkup(
      React.createElement(StyleControls, {
        settings: {
          template: 'modern',
          themeColor: 'indigo',
          fontFamily: 'Helvetica',
          fontSize: 'medium',
        },
        onChange: () => {},
        language: 'fr',
        onClose: () => {},
      })
    );

    expect(html).toContain('data-component="style-controls-popover"');
    expect(html).toContain('bg-surface-card');
    expect(html).toContain('dark:bg-gray-900');
    expect(html).toContain('Apparence du PDF');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Fermer les options de style');
    expect(html).toContain('stroke-width="1.75"');
  });

  it('defaults right-side preview to My CV when opening the ATS Matching tab', () => {
    expect(resolvePreviewTabOnWorkflowChange('editor', 'ats', 'cl')).toBe('cv');
    expect(resolvePreviewTabOnWorkflowChange('preview', 'ats', 'cl')).toBe('cv');
    expect(resolvePreviewTabOnWorkflowChange('tracker', 'ats', 'cv')).toBe('cv');
    // Keeps user choice if already on ATS or navigating elsewhere
    expect(resolvePreviewTabOnWorkflowChange('ats', 'ats', 'cl')).toBe('cl');
    expect(resolvePreviewTabOnWorkflowChange('ats', 'preview', 'cl')).toBe('cl');
  });

  it('detects empty cover letters and shows direct link to Cover Letter editor section in PdfStudio', () => {
    expect(isCoverLetterEmpty(undefined)).toBe(true);
    expect(isCoverLetterEmpty('')).toBe(true);
    expect(isCoverLetterEmpty('   \n  ')).toBe(true);
    expect(isCoverLetterEmpty('Madame, Monsieur,')).toBe(false);

    const emptyLetterHtml = renderToStaticMarkup(
      React.createElement(PdfStudio, {
        resumeData: { ...initialResumeState, language: 'fr', coverLetter: '' },
        debouncedResumeData: { ...initialResumeState, language: 'fr', coverLetter: '' },
        onUpdateResumeData: () => {},
        previewTab: 'cl',
        onPreviewTabChange: () => {},
        showStyleControls: false,
        onToggleStyleControls: () => {},
        isGeneratingPreview: false,
        cvSaveStatus: 'idle',
        generatingPdfLabel: 'Génération...',
        downloadPdfLabel: 'Télécharger le PDF',
        onGoToCoverLetterEditor: () => {},
      })
    );

    expect(emptyLetterHtml).toContain('data-component="empty-state"');
    expect(emptyLetterHtml).toContain('Aucune lettre de motivation rédigée');
    expect(emptyLetterHtml).toContain('Aller à la section Lettre de Motivation');
    expect(emptyLetterHtml).not.toContain('data-mock-pdf-viewer="true"');
    expect(emptyLetterHtml).toContain('data-mock-pdf-download="Jane_Doe_Cover_Letter.pdf"');

    const filledLetterHtml = renderToStaticMarkup(
      React.createElement(PdfStudio, {
        resumeData: { ...initialResumeState, language: 'fr', coverLetter: 'Bonjour,\nJe postule...' },
        debouncedResumeData: { ...initialResumeState, language: 'fr', coverLetter: 'Bonjour,\nJe postule...' },
        onUpdateResumeData: () => {},
        previewTab: 'cl',
        onPreviewTabChange: () => {},
        showStyleControls: false,
        onToggleStyleControls: () => {},
        isGeneratingPreview: false,
        cvSaveStatus: 'idle',
        generatingPdfLabel: 'Génération...',
        downloadPdfLabel: 'Télécharger le PDF',
        onGoToCoverLetterEditor: () => {},
      })
    );

    expect(filledLetterHtml).toContain('data-mock-pdf-viewer="true"');
    expect(filledLetterHtml).not.toContain('Aucune lettre de motivation rédigée');
  });
});

describe('US-F29: Enriched CV & ATS AI Tools', () => {
  const sampleSteps: InterviewStep[] = [
    {
      id: 'step-1',
      title: 'Échange RH',
      date: '2026-12-03',
      status: 'completed',
      notes: 'Focus sur architecture React 19 et migration Kubernetes en 2026.',
      aiPrep: 'INTERNAL_AIPREP_IGNORED',
    },
    {
      id: 'step-2',
      title: 'Entretien Technique',
      date: '2026-12-10',
      status: 'pending',
      notes: 'Questions prévues sur CI/CD, observabilité et Docker.',
    },
  ];

  const sampleApplication: JobApplication = {
    id: 'app-f29-1',
    companyName: 'Mistral Systems',
    roleTitle: 'Senior Full Stack Engineer',
    jobDescription:
      'Nous recherchons un Senior Full Stack Engineer maîtrisant React, TypeScript, Docker et Kubernetes pour concevoir notre plateforme cloud.',
    appliedDate: '2026-12-01',
    status: 'interviewing',
    companyType: 'scaleup',
    contractType: 'cdi',
    location: 'Lyon, France',
    skillsDossierText:
      'Dossier de compétences : refonte plateforme FinTech 100k req/min, pipelines GitLab CI/CD et clusters Kubernetes.',
    notes: 'Équipe produit de 10 ingénieurs, forte exigence qualité logicielle.',
    interviewSteps: sampleSteps,
  };

  it('buildAtsAdvisorPrompt injects matchScore, foundKeywords, missingKeywords, and matchedApplication dossier/notes/steps', () => {
    const resume: ResumeData = {
      ...initialResumeState,
      language: 'fr',
      personalInfo: {
        ...initialResumeState.personalInfo,
        fullName: 'Camille Laurent',
        jobTitle: 'Senior Full Stack Engineer',
        photoUrl: 'data:image/png;base64,' + 'Z'.repeat(80),
      },
      skills: [
        { id: 'sk-1', name: 'React' },
        { id: 'sk-2', name: 'TypeScript' },
      ],
      targetJobDescription: sampleApplication.jobDescription,
    };

    const atsResult = analyzeResumeMatch(resume, [
      'React',
      'TypeScript',
      'Docker',
      'Kubernetes',
    ]);

    const { systemPrompt, userPrompt } = buildAtsAdvisorPrompt({
      resumeData: resume,
      atsResult,
      matchedApplication: sampleApplication,
      language: 'fr',
    });

    expect(systemPrompt).toContain('ATS');
    expect(userPrompt).toContain(`${atsResult.matchScore}%`);
    expect(userPrompt).toContain(atsResult.foundKeywords.join(', '));
    expect(userPrompt).toContain(atsResult.missingKeywords.join(', '));
    expect(userPrompt).toContain('Mistral Systems');
    expect(userPrompt).toContain('refonte plateforme FinTech 100k req/min');
    expect(userPrompt).toContain('Équipe produit de 10 ingénieurs');
    expect(userPrompt).toContain('Focus sur architecture React 19');
    expect(userPrompt).toContain('Questions prévues sur CI/CD');
    expect(userPrompt).not.toContain('INTERNAL_AIPREP_IGNORED');
    expect(userPrompt).not.toContain('data:image/png;base64');

    const dashboardHtml = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: resume,
        onChange: () => {},
        result: atsResult,
        setAiKeywords: () => {},
        selectedApplication: sampleApplication,
      })
    );
    expect(dashboardHtml).toContain('Score ATS');
  });

  it('resolveMatchingApplicationForJob resolves via Cloud summary cache + fetchApplicationById hydration and falls back to localStorage', async () => {
    const summaryApp: JobApplication = {
      id: 'app-cache-1',
      companyName: 'Mistral Systems',
      roleTitle: 'Senior Full Stack Engineer',
      jobDescription: sampleApplication.jobDescription,
      appliedDate: '2026-12-01',
      status: 'interviewing',
      interviewSteps: [],
    };
    const hydratedApp: JobApplication = {
      ...summaryApp,
      skillsDossierText: sampleApplication.skillsDossierText,
      notes: sampleApplication.notes,
      interviewSteps: sampleSteps,
    };

    apiService.setCachedApplicationsSummary([summaryApp]);
    const fetchSummarySpy = vi.spyOn(apiService, 'fetchApplicationsSummary');
    const fetchDetailSpy = vi
      .spyOn(apiService, 'fetchApplicationById')
      .mockResolvedValue(hydratedApp);

    const resolvedFromCache = await resolveMatchingApplicationForJob(
      sampleApplication.jobDescription,
      { isCloudConnected: true }
    );

    expect(fetchSummarySpy).not.toHaveBeenCalled();
    expect(fetchDetailSpy).toHaveBeenCalledWith('app-cache-1');
    expect(resolvedFromCache?.skillsDossierText).toContain('refonte plateforme FinTech');
    expect(resolvedFromCache?.notes).toContain('Équipe produit de 10 ingénieurs');
    expect(resolvedFromCache?.interviewSteps).toHaveLength(2);

    // Falls back to localStorage when Cloud cache is empty and Cloud fetch fails
    apiService.invalidateApplicationCaches();
    fetchSummarySpy.mockRejectedValueOnce(new Error('Network unavailable'));
    localStorage.setItem(
      TRACKER_LOCAL_STORAGE_KEY,
      JSON.stringify([{ ...sampleApplication, id: 'app-local-fallback' }])
    );

    const resolvedFromLocal = await resolveMatchingApplicationForJob(
      sampleApplication.jobDescription,
      { isCloudConnected: true }
    );
    expect(resolvedFromLocal?.id).toBe('app-local-fallback');
    expect(resolvedFromLocal?.skillsDossierText).toContain('pipelines GitLab CI/CD');
  });

  it('rewriteExperienceWithGemini and rewriteSkillsWithGemini transmit Target Context with trimmed JD and preserve output constraints', async () => {
    const capturedPrompts: string[] = [];
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body || '{}')) as {
        contents?: Array<{ parts?: Array<{ text?: string }> }>;
      };
      capturedPrompts.push(payload.contents?.[0]?.parts?.[0]?.text || '');
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: '- Built scalable Kubernetes pipelines' }],
              },
            },
          ],
        }),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    const longJd = `Senior Cloud Role: ${'X'.repeat(1350)}`;

    const expResult = await rewriteExperienceWithGemini(
      'fake-gemini-key',
      '**Backend:**\n- Developed REST APIs',
      ['Kubernetes', 'CI/CD'],
      'Dynamic',
      'fr',
      'Mettre en avant les KPIs',
      {
        jobTitle: 'Staff Backend Engineer',
        role: 'Lead Engineer',
        company: 'CloudScale',
        targetJobDescription: longJd,
      }
    );

    expect(expResult).toBe('- Built scalable Kubernetes pipelines');
    expect(capturedPrompts).toHaveLength(1);
    const expPrompt = capturedPrompts[0];
    expect(expPrompt).toContain('Target Context:');
    expect(expPrompt).toContain('Staff Backend Engineer');
    expect(expPrompt).toContain('Lead Engineer');
    expect(expPrompt).toContain('CloudScale');
    expect(expPrompt).toContain('Senior Cloud Role:');
    expect(expPrompt).not.toContain('X'.repeat(1205));
    expect(expPrompt).toContain('Markdown bullet list using dashes (-)');
    expect(expPrompt).toContain('keep these titles exactly unmodified');
    expect(expPrompt).toContain('Do NOT add any invisible text');

    const skillsResult = await rewriteSkillsWithGemini(
      'fake-gemini-key',
      'React, JavaScript',
      ['TypeScript', 'Docker'],
      'en',
      undefined,
      {
        jobTitle: 'Principal Frontend Engineer',
        targetJobDescription: 'Seeking TypeScript and Docker specialist.',
      }
    );

    expect(skillsResult).toBe('- Built scalable Kubernetes pipelines');
    expect(capturedPrompts).toHaveLength(2);
    const skillsPrompt = capturedPrompts[1];
    expect(skillsPrompt).toContain('Target Context:');
    expect(skillsPrompt).toContain('Principal Frontend Engineer');
    expect(skillsPrompt).toContain('Seeking TypeScript and Docker specialist.');
    expect(skillsPrompt).toContain('STRICTLY as a single comma-separated list of skills');
  });

  it('globalOptimizeResumeWithGemini transmits Current Skills and Missing ATS Keywords while preserving strict JSON and ID constraints', async () => {
    let capturedPrompt = '';
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body || '{}')) as {
        contents?: Array<{ parts?: Array<{ text?: string }> }>;
      };
      capturedPrompt = payload.contents?.[0]?.parts?.[0]?.text || '';
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary: 'Optimized summary with Kubernetes.',
                      experience: [
                        {
                          id: 'exp-1',
                          company: 'CloudScale',
                          role: 'Lead Engineer',
                          startDate: '2022',
                          endDate: 'Present',
                          current: true,
                          description: '- Deployed Kubernetes services',
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    const resumeJson = JSON.stringify({
      summary: 'Old summary',
      experience: [
        {
          id: 'exp-1',
          company: 'CloudScale',
          role: 'Lead Engineer',
          startDate: '2022',
          endDate: 'Present',
          current: true,
          description: '- Built services',
        },
      ],
    });

    const output = await globalOptimizeResumeWithGemini(
      'fake-gemini-key',
      resumeJson,
      'Detailed master document mentioning Kubernetes migrations.',
      'Hiring Staff Engineer with Kubernetes and Terraform.',
      'fr',
      ['Kubernetes', 'Terraform'],
      ['React', 'TypeScript', 'Docker']
    );

    expect(JSON.parse(output)).toMatchObject({
      summary: 'Optimized summary with Kubernetes.',
      experience: [{ id: 'exp-1' }],
    });
    expect(capturedPrompt).toContain('Current Skills');
    expect(capturedPrompt).toContain('React, TypeScript, Docker');
    expect(capturedPrompt).toContain('Missing ATS Keywords to integrate naturally when relevant');
    expect(capturedPrompt).toContain('Kubernetes, Terraform');
    expect(capturedPrompt).toContain('ONLY return the raw valid JSON object');
    expect(capturedPrompt).toContain('DO NOT modify any structural keys or IDs');
  });
});

