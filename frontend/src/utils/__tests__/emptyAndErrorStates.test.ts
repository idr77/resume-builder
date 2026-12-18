import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import settingsModalSource from '../../components/Form/SettingsModal.tsx?raw';
import versionManagerSource from '../../components/Form/VersionManager.tsx?raw';
import aiChatWidgetSource from '../../components/Chat/AIChatWidget.tsx?raw';
import applicationTrackerSource from '../../components/Tracker/ApplicationTracker.tsx?raw';
import applicationDetailSource from '../../components/Tracker/ApplicationDetail.tsx?raw';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import { analyzeResumeMatch } from '../atsOptimizer';
import { classifyErrorPreset, formatPedagogicalError } from '../errorHelpers';
import { resolveTrackerErrorPreset } from '../trackerHelpers';
import VersionManager from '../../components/Form/VersionManager';
import OptimizationDashboard from '../../components/Preview/OptimizationDashboard';
import ApplicationDetail from '../../components/Tracker/ApplicationDetail';
import AIChatWidget from '../../components/Chat/AIChatWidget';
import CloudLoginPage from '../../components/Auth/CloudLoginPage';
import SettingsModal from '../../components/Form/SettingsModal';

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
    phone: '',
    location: 'Paris',
  },
  targetJobDescription: '',
};

const emptyStepsApp: JobApplication = {
  id: 'app-empty-steps',
  companyName: 'Alan',
  roleTitle: 'Frontend Engineer',
  jobDescription: 'React, TypeScript',
  appliedDate: '2026-12-12',
  status: 'applied',
  interviewSteps: [],
};

describe('Pedagogical error classifier & formatter (US-F22)', () => {
  it('classifies API key, quota, auth, network and generic errors consistently', () => {
    expect(classifyErrorPreset('Missing Gemini API Key. Please add it in Settings.')).toBe(
      'missingApiKey'
    );
    expect(classifyErrorPreset('Clé API Gemini introuvable')).toBe('missingApiKey');
    expect(classifyErrorPreset('HTTP 429 Too Many Requests / Quota exceeded')).toBe('quota');
    expect(classifyErrorPreset('Identifiants invalides (HTTP 401)')).toBe('auth');
    expect(classifyErrorPreset('Email already exists')).toBe('auth');
    expect(classifyErrorPreset('Ce jeton de réinitialisation est invalide ou expiré.')).toBe('auth');
    expect(classifyErrorPreset('Failed to fetch')).toBe('network');
    expect(classifyErrorPreset('Unexpected end of JSON input')).toBe('network');
    expect(resolveTrackerErrorPreset('401 Unauthorized')).toBe('auth');
  });

  it('sanitizes raw technical error messages into reassuring FR/EN copy', () => {
    const netFr = formatPedagogicalError(new Error('Failed to fetch'), 'fr', 'sync');
    expect(netFr.preset).toBe('network');
    expect(netFr.description).not.toContain('Failed to fetch');
    expect(netFr.description).toContain('Cloud');

    const jsonEn = formatPedagogicalError(new Error('Unexpected end of JSON input'), 'en', 'auth');
    expect(jsonEn.preset).toBe('network');
    expect(jsonEn.description).not.toContain('Unexpected end of JSON');

    const quotaFr = formatPedagogicalError(new Error('429 RESOURCE_EXHAUSTED'), 'fr', 'ai');
    expect(quotaFr.preset).toBe('quota');
    expect(quotaFr.title).toContain('Quota');

    const apiKeyEn = formatPedagogicalError(new Error('Missing Gemini API Key'), 'en', 'ai');
    expect(apiKeyEn.preset).toBe('missingApiKey');
    expect(apiKeyEn.description).toContain('Settings');
  });
});

describe('Helpful EmptyStates & Pedagogical ErrorStates across views (US-F22)', () => {
  it('renders EmptyState with CTA in VersionManager when no saved versions exist', () => {
    const html = renderToStaticMarkup(
      React.createElement(VersionManager, {
        data: sampleResume,
        onLoad: () => {},
        language: 'fr',
        activeVersion: null,
        setActiveVersion: () => {},
        isOpenModal: true,
        onCloseModal: () => {},
        initialVersions: [],
      })
    );

    expect(html).toContain('data-component="empty-state"');
    expect(html).toContain('Aucune version sauvegardée');
    expect(html).toContain('Créer une version');
  });

  it('renders EmptyState with clear CTAs in OptimizationDashboard for keywords and AI audit', () => {
    const result = analyzeResumeMatch(sampleResume, []);
    const html = renderToStaticMarkup(
      React.createElement(OptimizationDashboard, {
        data: sampleResume,
        onChange: () => {},
        result,
        setAiKeywords: () => {},
        defaultDiagnosticOpen: true,
      })
    );

    expect(html).toContain('Aucune offre analysée');
    expect(html).toContain('Aucun audit d’adéquation généré');
    expect(html).toContain('Coller une offre');
  });

  it('renders EmptyState with CTA in ApplicationDetail when no interview steps exist', () => {
    const html = renderToStaticMarkup(
      React.createElement(ApplicationDetail, {
        application: emptyStepsApp,
        activeResumeData: sampleResume,
        onBack: () => {},
        onUpdate: () => {},
        language: 'fr',
      })
    );

    expect(html).toContain('Aucune étape définie');
    expect(html).toContain('Ajouter une étape');
  });

  it('renders EmptyState and pedagogical ErrorState in AIChatWidget', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        defaultOpen: true,
      })
    );

    expect(emptyHtml).toContain('data-component="empty-state"');
    expect(emptyHtml).toContain('Posez vos questions à l&#x27;IA');
    expect(emptyHtml).toContain('Configurer la clé API');

    const errorHtml = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        defaultOpen: true,
        initialError: '429 Too Many Requests',
      })
    );

    expect(errorHtml).toContain('data-component="error-state"');
    expect(errorHtml).toContain('data-error-preset="quota"');
    expect(errorHtml).toContain('Quota API atteint');
  });

  it('renders pedagogical ErrorState with offline fallback CTA in CloudLoginPage', () => {
    const authErrHtml = renderToStaticMarkup(
      React.createElement(CloudLoginPage, {
        language: 'fr',
        onLanguageChange: () => {},
        theme: 'dark',
        onToggleTheme: () => {},
        onLoginSuccess: () => {},
        onContinueOffline: () => {},
        initialError: 'Identifiants invalides (HTTP 401)',
      })
    );

    expect(authErrHtml).toContain('data-component="error-state"');
    expect(authErrHtml).toContain('data-error-preset="auth"');
    expect(authErrHtml).toContain('Continuer hors-ligne');
    expect(authErrHtml).toContain('dark:bg-rose-950/40');

    const netErrHtml = renderToStaticMarkup(
      React.createElement(CloudLoginPage, {
        language: 'en',
        onLanguageChange: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        onLoginSuccess: () => {},
        onContinueOffline: () => {},
        initialError: 'Failed to fetch',
      })
    );

    expect(netErrHtml).toContain('data-error-preset="network"');
    expect(netErrHtml).not.toContain('Failed to fetch');
    expect(netErrHtml).toContain('Continue offline');
  });

  it('renders SettingsModal cleanly without blocking browser dialogs', () => {
    const html = renderToStaticMarkup(
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        language: 'fr',
      })
    );
    expect(html).toContain('Effacer toutes les données');

    const sources = [
      settingsModalSource,
      versionManagerSource,
      aiChatWidgetSource,
      applicationTrackerSource,
      applicationDetailSource,
    ];

    for (const source of sources) {
      expect(source).not.toMatch(/\bwindow\.(alert|confirm|prompt)\s*\(/);
      expect(source).not.toMatch(/(?<![.\w])alert\s*\(/);
    }
  });
});
