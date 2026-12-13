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
