import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { JobApplication } from '../../types/tracker';
import { demoResumeState as initialResumeState } from '../../types/resume';
import ApplicationTracker from '../../components/Tracker/ApplicationTracker';
import ApplicationDetail from '../../components/Tracker/ApplicationDetail';
import { CareerTrackingCard } from '../../components/Tracker/CareerTrackingCard';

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

const resume = {
  ...initialResumeState,
  language: 'fr' as const,
  personalInfo: {
    ...initialResumeState.personalInfo,
    fullName: 'Claire Martin',
    jobTitle: 'Product Manager',
  },
};

const acceptedApp: JobApplication = {
  id: 'app-accepted',
  companyName: 'ScaleUpX',
  roleTitle: 'Staff Engineer',
  jobDescription: 'Kubernetes, Terraform',
  appliedDate: '2026-11-01',
  status: 'accepted',
  interviewSteps: [],
  careerTracking: {
    developedSkills: ['Kubernetes'],
    skillsToDevelop: ['Anglais financier'],
    goals: ['Devenir Tech Lead'],
    achievements: 'Migration plateforme.',
    nextReviewDate: '2026-06-01',
  },
};

const appliedApp: JobApplication = {
  ...acceptedApp,
  id: 'app-applied',
  status: 'applied',
  careerTracking: undefined,
};

describe('Career tracking UX simplification', () => {
  it('renders a Candidatures / Carrière switcher in the tracker, defaulting to applications', () => {
    const html = renderToStaticMarkup(
      React.createElement(ApplicationTracker, {
        activeResumeData: resume,
        onSelectApplication: () => {},
        language: 'fr',
        initialApplications: [acceptedApp, appliedApp],
      })
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('Candidatures');
    expect(html).toContain('Carrière');
    expect(html).toContain('data-testid="tracker-status-counters"');
    // The career tracking form is no longer duplicated in the applications view
    expect(html).not.toContain('data-testid="career-tracking-card"');
  });

  it('opens accepted applications directly on the career tracking tab', () => {
    const html = renderToStaticMarkup(
      React.createElement(ApplicationDetail, {
        application: acceptedApp,
        activeResumeData: resume,
        onBack: () => {},
        onUpdate: () => {},
        language: 'fr',
      })
    );
    expect(html).toContain('data-testid="detail-career-view"');
    expect(html).toContain('data-testid="career-tracking-card"');
    expect(html).not.toContain('data-testid="detail-salary-simulator"');
  });

  it('keeps the application view for non-accepted applications (no career tab)', () => {
    const html = renderToStaticMarkup(
      React.createElement(ApplicationDetail, {
        application: appliedApp,
        activeResumeData: resume,
        onBack: () => {},
        onUpdate: () => {},
        language: 'fr',
      })
    );
    expect(html).not.toContain('data-testid="detail-career-view"');
    expect(html).toContain('data-testid="detail-follow-up"');
  });

  it('renders the career tracking card collapsed by default with a single primary AI action', () => {
    const html = renderToStaticMarkup(
      React.createElement(CareerTrackingCard, {
        application: acceptedApp,
        resumeData: resume,
        isFrench: true,
        onUpdateCareerTracking: () => {},
      })
    );
    expect(html).toContain('data-testid="career-tracking-card"');
    expect(html).toContain('Modifier');
    expect(html).toContain('Bilan de carrière IA');
    // Collapsed: edit inputs are not rendered until the user expands the card
    expect(html).not.toContain('Ajouter compétence développée');
    expect(html).not.toContain('Planifier dans 6 mois');
  });
});
