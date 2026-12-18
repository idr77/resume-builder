import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-pdf-doc': 'true' }, children),
  Page: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-pdf-page': 'true' }, children),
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

import App from '../../App';
import OptimizationDashboard from '../../components/Preview/OptimizationDashboard';
import ApplicationTracker from '../../components/Tracker/ApplicationTracker';
import ApplicationDetail from '../../components/Tracker/ApplicationDetail';
import AIChatWidget from '../../components/Chat/AIChatWidget';
import SettingsModal from '../../components/Form/SettingsModal';
import { analyzeResumeMatch } from '../atsOptimizer';
import { filterApplications, resolveEffectiveTrackerFilter } from '../trackerHelpers';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import {
  DEFAULT_UI_MODE,
  UI_MODE_CHANGED_EVENT,
  UI_MODE_STORAGE_KEY,
  getUiMode,
  normalizeUiMode,
  setUiMode,
} from '../uiMode';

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
  vi.stubGlobal('sessionStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const sampleResume: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  personalInfo: {
    fullName: 'Camille Martin',
    jobTitle: 'Développeuse Full-Stack',
    email: 'camille@example.com',
    phone: '0600000000',
    location: 'Paris',
  },
  skills: [{ id: 's1', name: 'React' }],
  targetJobDescription: 'Développeur React TypeScript Docker',
};

const sampleApplications: JobApplication[] = [
  {
    id: 'app-1',
    companyName: 'Doctolib',
    roleTitle: 'Lead React',
    jobDescription: 'React, TypeScript',
    appliedDate: '05/12/2026',
    status: 'interviewing',
    interviewSteps: [
      { id: 'step-1', title: 'RH', status: 'completed', notes: 'OK' },
      { id: 'step-2', title: 'Tech', status: 'pending', notes: '' },
    ],
    resumeDataUsed: sampleResume,
  },
  {
    id: 'app-2',
    companyName: 'Alan',
    roleTitle: 'Frontend Engineer',
    jobDescription: 'React',
    appliedDate: '01/12/2026',
    status: 'offer',
    interviewSteps: [],
    contractType: 'cdi',
    salaryExpectation: 65000,
    salaryOffer: 70000,
  },
];

describe('Simple Mode / Advanced Mode (US-F26)', () => {
  it('persists uiMode in localStorage, restores it across reloads, and broadcasts change events', () => {
    expect(DEFAULT_UI_MODE).toBe('advanced');
    expect(getUiMode()).toBe('advanced');
    expect(normalizeUiMode('unknown')).toBe('advanced');
    expect(normalizeUiMode('simple')).toBe('simple');

    const dispatchSpy = vi.fn();
    vi.stubGlobal('window', { dispatchEvent: dispatchSpy });
    vi.stubGlobal(
      'CustomEvent',
      class MockCustomEvent<T> {
        type: string;
        detail?: T;
        constructor(type: string, init?: { detail?: T }) {
          this.type = type;
          this.detail = init?.detail;
        }
      }
    );

    expect(setUiMode('simple')).toBe('simple');
    expect(localStorage.getItem(UI_MODE_STORAGE_KEY)).toBe('simple');
    expect(getUiMode()).toBe('simple');
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy.mock.calls[0][0].type).toBe(UI_MODE_CHANGED_EVENT);
    expect(dispatchSpy.mock.calls[0][0].detail).toBe('simple');

    expect(setUiMode('advanced')).toBe('advanced');
    expect(localStorage.getItem(UI_MODE_STORAGE_KEY)).toBe('advanced');
    expect(getUiMode()).toBe('advanced');
  });

  it('renders App workspace with uiMode selector, restoring simple vs advanced from localStorage while keeping core workflows', () => {
    localStorage.setItem(UI_MODE_STORAGE_KEY, 'simple');
    const simpleAppHtml = renderToStaticMarkup(
      React.createElement(App, { initialCloudState: 'offline', initialWorkflowTab: 'editor' })
    );

    expect(simpleAppHtml).toContain('data-ui-mode="simple"');
    expect(simpleAppHtml).toContain('data-testid="ui-mode-selector"');
    expect(simpleAppHtml).toContain('data-testid="ui-mode-simple"');
    expect(simpleAppHtml).toContain('data-testid="ui-mode-advanced"');
    // Core workflows & CV actions remain available (initialResumeState.language === 'en')
    expect(simpleAppHtml).toContain('CV Editor');
    expect(simpleAppHtml).toContain('ATS Matching');
    expect(simpleAppHtml).toContain('Preview &amp; Export');
    expect(simpleAppHtml).toContain('Tracker');
    expect(simpleAppHtml).toContain('Import JSON');
    expect(simpleAppHtml).toContain('Export JSON');
    // Secondary header/editor shortcuts hidden in Simple Mode
    expect(simpleAppHtml).not.toContain('data-testid="header-ai-translate"');
    expect(simpleAppHtml).not.toContain('data-testid="editor-quick-import-btn"');

    localStorage.setItem(UI_MODE_STORAGE_KEY, 'advanced');
    const advancedAppHtml = renderToStaticMarkup(
      React.createElement(App, { initialCloudState: 'offline', initialWorkflowTab: 'editor' })
    );

    expect(advancedAppHtml).toContain('data-ui-mode="advanced"');
    expect(advancedAppHtml).toContain('data-testid="header-ai-translate"');
    expect(advancedAppHtml).toContain('data-testid="editor-quick-import-btn"');
  });

  it('hides detailed ATS diagnostic & AI advisor in Simple Mode while preserving quick job matching', () => {
    const result = analyzeResumeMatch(sampleResume, ['React', 'TypeScript', 'Docker']);

    const simpleHtml = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: sampleResume,
        onChange: () => {},
        result,
        setAiKeywords: () => {},
        uiMode: 'simple',
      })
    );

    expect(simpleHtml).toContain('ats-target-job-description');
    expect(simpleHtml).toContain('Extraire des mots-clés');
    expect(simpleHtml).toContain('Score ATS');
    expect(simpleHtml).toContain('33%');
    expect(simpleHtml).toContain('TypeScript');
    expect(simpleHtml).toContain('Docker');
    expect(simpleHtml).not.toContain('data-testid="ats-detailed-diagnostic"');
    expect(simpleHtml).not.toContain('Diagnostic ATS détaillé');

    const advancedHtml = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: sampleResume,
        onChange: () => {},
        result,
        setAiKeywords: () => {},
        uiMode: 'advanced',
      })
    );

    expect(advancedHtml).toContain('data-testid="ats-detailed-diagnostic"');
    expect(advancedHtml).toContain('Diagnostic ATS détaillé');
  });

  it('simplifies ApplicationTracker and ApplicationDetail in Simple Mode without losing core tracking data', () => {
    const simpleTrackerHtml = renderToStaticMarkup(
      React.createElement(ApplicationTracker, {
        activeResumeData: sampleResume,
        onSelectApplication: () => {},
        language: 'fr',
        initialApplications: sampleApplications,
        uiMode: 'simple',
      })
    );

    // Essential fields shown: company, role, status, date, new application & basic search
    expect(simpleTrackerHtml).toContain('Doctolib');
    expect(simpleTrackerHtml).toContain('Lead React');
    expect(simpleTrackerHtml).toContain('Entretien');
    expect(simpleTrackerHtml).toContain('05/12/2026');
    expect(simpleTrackerHtml).toContain('Alan');
    expect(simpleTrackerHtml).toContain('Offre reçue');
    expect(simpleTrackerHtml).toContain('Nouvelle Candidature');
    expect(simpleTrackerHtml).toContain('Rechercher une entreprise');
    // Complex filters, secondary export/import, cloud badge and fine metadata hidden
    expect(simpleTrackerHtml).not.toContain('data-testid="tracker-status-counters"');
    expect(simpleTrackerHtml).not.toContain('Tous les statuts');
    expect(simpleTrackerHtml).not.toContain('Exporter');
    expect(simpleTrackerHtml).not.toContain('tabular-nums">1/2');
    expect(simpleTrackerHtml).not.toContain('entretiens');

    const advancedTrackerHtml = renderToStaticMarkup(
      React.createElement(ApplicationTracker, {
        activeResumeData: sampleResume,
        onSelectApplication: () => {},
        language: 'fr',
        initialApplications: sampleApplications,
        uiMode: 'advanced',
      })
    );
    expect(advancedTrackerHtml).toContain('data-testid="tracker-status-counters"');
    expect(advancedTrackerHtml).toContain('Tous les statuts');
    expect(advancedTrackerHtml).toContain('Exporter');
    expect(advancedTrackerHtml).toContain('1/2');

    // ApplicationDetail simple vs advanced
    const simpleDetailHtml = renderToStaticMarkup(
      React.createElement(ApplicationDetail, {
        application: sampleApplications[1],
        activeResumeData: sampleResume,
        onBack: () => {},
        onUpdate: () => {},
        language: 'fr',
        uiMode: 'simple',
      })
    );
    expect(simpleDetailHtml).toContain('Alan');
    expect(simpleDetailHtml).toContain('Frontend Engineer');
    expect(simpleDetailHtml).toContain('detail-cover-letter-section');
    expect(simpleDetailHtml).not.toContain('Export OneNote');
    expect(simpleDetailHtml).not.toContain('CV associé à la candidature');
    expect(simpleDetailHtml).not.toContain('Dossier de compétences');
    expect(simpleDetailHtml).not.toContain('data-testid="detail-salary-simulator"');

    const advancedDetailHtml = renderToStaticMarkup(
      React.createElement(ApplicationDetail, {
        application: sampleApplications[1],
        activeResumeData: sampleResume,
        onBack: () => {},
        onUpdate: () => {},
        language: 'fr',
        uiMode: 'advanced',
      })
    );
    expect(advancedDetailHtml).toContain('Export OneNote');
    expect(advancedDetailHtml).toContain('CV associé à la candidature');
    expect(advancedDetailHtml).toContain('Dossier de compétences');
    expect(advancedDetailHtml).toContain('data-testid="detail-salary-simulator"');
  });

  it('hides advanced assistant settings in AIChatWidget Simple Mode while preserving chat, attachments & suggestions', () => {
    const simpleChatHtml = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        defaultOpen: true,
        uiMode: 'simple',
      })
    );

    expect(simpleChatHtml).toContain('data-testid="ai-chat-window"');
    expect(simpleChatHtml).toContain('data-testid="chat-attach-button"');
    expect(simpleChatHtml).toContain('Compétences à ajouter');
    expect(simpleChatHtml).not.toContain('data-testid="chat-advanced-settings"');
    expect(simpleChatHtml).not.toContain('data-testid="ai-eco-mode-toggle"');
    expect(simpleChatHtml).not.toContain('gemini-4-hydrogen');

    const advancedChatHtml = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        defaultOpen: true,
        uiMode: 'advanced',
      })
    );

    expect(advancedChatHtml).toContain('data-testid="chat-advanced-settings"');
    expect(advancedChatHtml).toContain('data-testid="ai-eco-mode-toggle"');
    expect(advancedChatHtml).toContain('gemini-4-hydrogen');
  });

  it('exposes the interface mode toggle inside SettingsModal with dark mode contrast', () => {
    localStorage.setItem(UI_MODE_STORAGE_KEY, 'simple');
    const html = renderToStaticMarkup(
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        language: 'fr',
      })
    );

    expect(html).toContain('Mode d’interface');
    expect(html).toContain('Mode Simplifié');
    expect(html).toContain('Mode Avancé');
    expect(html).toContain('dark:bg-gray-950');
  });

  it('preserves active tracker filter state non-destructively across hot-switching and propagates uiMode in App tabs', () => {
    // Switching to simple mode ignores complex status filter without mutating the stored filter value
    expect(resolveEffectiveTrackerFilter('simple', 'rejected')).toBe('all');
    expect(resolveEffectiveTrackerFilter('advanced', 'rejected')).toBe('rejected');
    expect(
      filterApplications(sampleApplications, resolveEffectiveTrackerFilter('simple', 'rejected'), '')
    ).toHaveLength(2);
    expect(
      filterApplications(sampleApplications, resolveEffectiveTrackerFilter('advanced', 'rejected'), '')
    ).toHaveLength(0);

    // App propagates uiMode into ATS and Tracker tabs seamlessly
    localStorage.setItem(UI_MODE_STORAGE_KEY, 'simple');
    const atsSimpleHtml = renderToStaticMarkup(
      React.createElement(App, { initialCloudState: 'offline', initialWorkflowTab: 'ats' })
    );
    expect(atsSimpleHtml).toContain('ats-target-job-description');
    expect(atsSimpleHtml).not.toContain('data-testid="ats-detailed-diagnostic"');

    const trackerSimpleHtml = renderToStaticMarkup(
      React.createElement(App, { initialCloudState: 'offline', initialWorkflowTab: 'tracker' })
    );
    expect(trackerSimpleHtml).toContain('New Application');
    expect(trackerSimpleHtml).not.toContain('data-testid="tracker-status-counters"');
  });
});
