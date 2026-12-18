import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import AIChatWidget from '../../components/Chat/AIChatWidget';
import MarkdownRenderer from '../../components/Common/MarkdownRenderer';
import CloudLoginPage from '../../components/Auth/CloudLoginPage';
import { extractResetTokenFromSearch } from '../../utils/appHelpers';
import { apiService } from '../apiService';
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

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  vi.stubGlobal('sessionStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AIChatWidget, MarkdownRenderer & CloudLoginPage (US-F19)', () => {
  const sampleResume: ResumeData = {
    ...initialResumeState,
    language: 'fr',
    personalInfo: {
      fullName: 'Camille Martin',
      jobTitle: 'Ingénieure DevOps',
      email: 'camille@example.com',
      phone: '',
      location: 'Lyon',
    },
    targetJobDescription: 'Poste Kubernetes & Terraform',
  };

  const sampleApplication: JobApplication = {
    id: 'app-1',
    companyName: 'CloudScale',
    roleTitle: 'Staff SRE',
    jobDescription: 'Kubernetes, Terraform, AWS',
    appliedDate: '2026-12-10',
    status: 'interviewing',
    interviewSteps: [],
  };

  it('renders MarkdownRenderer with sober light/dark contrast and readable code/quote blocks', () => {
    const md = [
      '## Synthèse',
      '### Points forts',
      '- Maîtrise de `Kubernetes` et **Terraform**',
      '1. Expérience production',
      '> Conseil : chiffrez vos gains de latence.',
      '```yaml',
      'replicas: 3',
      '```',
    ].join('\n');

    const html = renderToStaticMarkup(React.createElement(MarkdownRenderer, { content: md }));

    expect(html).toContain('data-component="markdown-renderer"');
    expect(html).toContain('Synthèse');
    expect(html).toContain('Points forts');
    expect(html).toContain('Kubernetes');
    expect(html).toContain('Terraform');
    expect(html).toContain('replicas: 3');
    expect(html).toContain('dark:text-gray-100');
    expect(html).toContain('dark:text-gray-200');
    expect(html).not.toContain('text-pink-600');
  });

  it('renders AIChatWidget FAB cleanly with unified thin icons and no decorative gradients', () => {
    const html = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        selectedApplication: sampleApplication,
      })
    );

    expect(html).toContain('data-testid="ai-chat-fab"');
    expect(html).toContain('Assistant IA');
    expect(html).toContain('Candidature');
    expect(html).toContain('stroke-width="1.75"');
    expect(html).toContain('data-icon-variant="outline"');
    expect(html).not.toContain('data-icon-variant="filled"');
    expect(html).not.toContain('bg-gradient-to-r');
    expect(html).not.toContain('animate-pulse');
  });

  it('renders open AIChatWidget with context, quick suggestions, Gemini selector, and dark mode contrast', () => {
    sessionStorage.setItem(
      'ats_ai_chat_session_history',
      JSON.stringify([
        {
          id: 'u1',
          role: 'user',
          content: 'Quels points mettre en avant ?',
          timestamp: '2026-12-13T01:00:00Z',
        },
        {
          id: 'a1',
          role: 'assistant',
          content: '### Recommandation\nMettez en avant **Kubernetes** et `Terraform`.',
          timestamp: '2026-12-13T01:00:05Z',
        },
      ])
    );

    const html = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        selectedApplication: sampleApplication,
        defaultOpen: true,
      })
    );

    expect(html).toContain('data-testid="ai-chat-window"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Candidature : CloudScale');
    expect(html).toContain('Compétences à ajouter');
    expect(html).toContain('Estimer salaire / TJM');
    expect(html).toContain('gemini-4-hydrogen');
    expect(html).toContain('Quels points mettre en avant ?');
    expect(html).toContain('data-component="markdown-renderer"');
    expect(html).toContain('dark:bg-gray-900');
    expect(html).toContain('dark:bg-gray-850');
    expect(html).toContain('stroke-width="1.75"');
    expect(html).not.toContain('bg-gradient-to-r');
  });

  it('renders CloudLoginPage with sober Premium styling, offline option, and FR/EN support', () => {
    const frHtml = renderToStaticMarkup(
      React.createElement(CloudLoginPage, {
        language: 'fr',
        onLanguageChange: () => {},
        theme: 'dark',
        onToggleTheme: () => {},
        onLoginSuccess: () => {},
        onContinueOffline: () => {},
      })
    );

    expect(frHtml).toContain('data-testid="cloud-login-page"');
    expect(frHtml).toContain('ResumeBuilder');
    expect(frHtml).toContain('Serveur Cloud PostgreSQL détecté');
    expect(frHtml).toContain('Connexion à votre espace');
    expect(frHtml).toContain('Continuer hors-ligne (Stockage navigateur uniquement)');
    expect(frHtml).toContain('dark:bg-gray-950');
    expect(frHtml).toContain('dark:bg-gray-900');
    expect(frHtml).toContain('stroke-width="1.75"');
    expect(frHtml).toContain('data-icon-variant="outline"');
    expect(frHtml).not.toContain('data-icon-variant="filled"');
    expect(frHtml).not.toContain('animate-pulse');

    const enHtml = renderToStaticMarkup(
      React.createElement(CloudLoginPage, {
        language: 'en',
        onLanguageChange: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        onLoginSuccess: () => {},
        onContinueOffline: () => {},
      })
    );

    expect(enHtml).toContain('Sign in to your workspace');
    expect(enHtml).toContain('Continue offline (Browser storage only)');
    expect(enHtml).toContain('Forgot password?');
    expect(frHtml).toContain('Mot de passe oublié ?');
  });

  it('renders CloudLoginPage signup mode with min 8 characters hint/constraint in FR/EN (lot 1 sécurité)', () => {
    const signupFrHtml = renderToStaticMarkup(
      React.createElement(CloudLoginPage, {
        language: 'fr',
        onLanguageChange: () => {},
        theme: 'dark',
        onToggleTheme: () => {},
        onLoginSuccess: () => {},
        onContinueOffline: () => {},
        initialMode: 'signup',
      })
    );

    expect(signupFrHtml).toContain('Créer votre compte Cloud');
    expect(signupFrHtml).toContain('8 caractères minimum');
    expect(signupFrHtml.toLowerCase()).toContain('minlength="8"');
    expect(signupFrHtml).toContain('dark:bg-gray-950');

    const signupEnHtml = renderToStaticMarkup(
      React.createElement(CloudLoginPage, {
        language: 'en',
        onLanguageChange: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        onLoginSuccess: () => {},
        onContinueOffline: () => {},
        initialMode: 'signup',
      })
    );

    expect(signupEnHtml).toContain('Create your Cloud account');
    expect(signupEnHtml).toContain('Minimum 8 characters');
    expect(signupEnHtml.toLowerCase()).toContain('minlength="8"');
  });

  it('surfaces the backend "Cet email est déjà utilisé." error on signup without auto-login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => JSON.stringify({ error: 'Cet email est déjà utilisé.' }),
      })
    );

    await expect(apiService.signup('existing@example.com', 'RightPass123!')).rejects.toThrow(
      'Cet email est déjà utilisé.'
    );
    expect(localStorage.getItem('ats_backend_jwt')).toBeNull();
  });

  it('renders CloudLoginPage forgot-password and reset-password workflows cleanly in FR/EN and dark mode (US-F23)', () => {
    const forgotFrHtml = renderToStaticMarkup(
      React.createElement(CloudLoginPage, {
        language: 'fr',
        onLanguageChange: () => {},
        theme: 'dark',
        onToggleTheme: () => {},
        onLoginSuccess: () => {},
        onContinueOffline: () => {},
        initialMode: 'forgot',
      })
    );

    expect(forgotFrHtml).toContain('Mot de passe oublié ?');
    expect(forgotFrHtml).toContain('Envoyer le lien de réinitialisation');
    expect(forgotFrHtml).toContain('Retour à la connexion');
    expect(forgotFrHtml).toContain('Déjà un jeton de réinitialisation ?');
    expect(forgotFrHtml).toContain('dark:bg-gray-950');
    expect(forgotFrHtml).toContain('stroke-width="1.75"');
    expect(forgotFrHtml).not.toContain('data-icon-variant="filled"');

    const resetEnHtml = renderToStaticMarkup(
      React.createElement(CloudLoginPage, {
        language: 'en',
        onLanguageChange: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        onLoginSuccess: () => {},
        onContinueOffline: () => {},
        initialResetToken: 'tok-abc-123',
      })
    );

    expect(resetEnHtml).toContain('Set a new password');
    expect(resetEnHtml).toContain('data-testid="reset-token-input"');
    expect(resetEnHtml).toContain('value="tok-abc-123"');
    expect(resetEnHtml).toContain('New password');
    expect(resetEnHtml).toContain('Confirm new password');
    expect(resetEnHtml).toContain('Reset password');
    expect(resetEnHtml).toContain('Back to sign in');
  });

  it('extracts resetToken from URL search params and calls password-reset API endpoints (US-F23)', async () => {
    expect(extractResetTokenFromSearch('')).toBe('');
    expect(extractResetTokenFromSearch('?tab=editor')).toBe('');
    expect(extractResetTokenFromSearch('?resetToken=abc_123-xyz')).toBe('abc_123-xyz');
    expect(extractResetTokenFromSearch('?foo=1&resetToken=%20tok99%20')).toBe('tok99');

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ message: 'Envoyé' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ valid: true }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ message: 'Réinitialisé' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => JSON.stringify({ error: 'Jeton expiré' }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const forgotRes = await apiService.requestPasswordReset('jane@example.com', 'fr');
    expect(forgotRes.message).toBe('Envoyé');

    const validateRes = await apiService.validateResetToken('tok-valid');
    expect(validateRes.valid).toBe(true);

    const resetOk = await apiService.resetPassword('tok-valid', 'StrongPass123!');
    expect(resetOk.message).toBe('Réinitialisé');

    await expect(apiService.resetPassword('tok-expired', 'StrongPass123!')).rejects.toThrow('Jeton expiré');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('renders persistent AI Eco Mode toggle in AIChatWidget defaulting to active and honoring localStorage (US-F24)', () => {
    // Default state (nothing in localStorage) -> active
    const defaultHtml = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        defaultOpen: true,
      })
    );
    expect(defaultHtml).toContain('data-testid="ai-eco-mode-toggle"');
    expect(defaultHtml).toContain('role="switch"');
    expect(defaultHtml).toContain('aria-checked="true"');
    expect(defaultHtml).toContain('Mode Éco');
    expect(defaultHtml).toContain('Actif');
    expect(defaultHtml).toContain('dark:bg-emerald-950/50');
    expect(defaultHtml).toContain('stroke-width="1.75"');

    // Persisted disabled state in localStorage -> inactive (in EN)
    localStorage.setItem('ats_ai_eco_mode', 'false');
    const disabledEnHtml = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: { ...sampleResume, language: 'en' },
        defaultOpen: true,
      })
    );
    expect(disabledEnHtml).toContain('data-testid="ai-eco-mode-toggle"');
    expect(disabledEnHtml).toContain('aria-checked="false"');
    expect(disabledEnHtml).toContain('Eco Mode');
    expect(disabledEnHtml).toContain('Off');
  });

  it('renders attachment picker button, accepted formats, and message attachment chips in AIChatWidget (US-F25)', () => {
    sessionStorage.setItem(
      'ats_ai_chat_session_history',
      JSON.stringify([
        {
          id: 'u-att',
          role: 'user',
          content: 'Analyse cette offre jointe.',
          timestamp: '2026-12-13T03:10:00Z',
          attachments: [
            {
              id: 'att-1',
              name: 'offre-lead.pdf',
              kind: 'document',
              extension: 'pdf',
              mimeType: 'application/pdf',
              originalBytes: 120_000,
              processedBytes: 2400,
              extractedChars: 2400,
              summary: '[Document joint : offre-lead.pdf]',
            },
          ],
        },
      ])
    );

    const html = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        defaultOpen: true,
      })
    );

    expect(html).toContain('data-testid="chat-attach-button"');
    expect(html).toContain('data-testid="chat-file-input"');
    expect(html).toContain('accept=".pdf,.docx,.txt,.md,image/jpeg,image/png,image/webp"');
    expect(html).toContain('data-testid="chat-message-attachments"');
    expect(html).toContain('offre-lead.pdf');
    expect(html).toContain('stroke-width="1.75"');
  });

  it('renders Action Mode toggle, action suggestions, and applied changes card with Undo in AIChatWidget', () => {
    localStorage.setItem('ats_ai_chat_mode', 'action');
    sessionStorage.setItem(
      'ats_ai_chat_session_history',
      JSON.stringify([
        {
          id: 'a-act',
          role: 'assistant',
          content: 'Résumé et candidature mis à jour.',
          timestamp: '2026-12-15T10:00:00Z',
          actionMeta: {
            applied: true,
            undone: false,
            changes: [
              { scope: 'cv', label: 'Résumé professionnel mis à jour' },
              { scope: 'application', label: 'Statut → interviewing' },
            ],
            resumeSnapshotBefore: sampleResume,
          },
        },
      ])
    );

    const html = renderToStaticMarkup(
      React.createElement(AIChatWidget, {
        resumeData: sampleResume,
        selectedApplication: sampleApplication,
        defaultOpen: true,
      })
    );

    expect(html).toContain('data-testid="ai-chat-mode-bar"');
    expect(html).toContain('data-testid="ai-chat-mode-coach"');
    expect(html).toContain('data-testid="ai-chat-mode-action"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Améliorer le résumé');
    expect(html).toContain('Demandez une modification (CV, Dossier ou Candidature)...');
    expect(html).toContain('data-testid="chat-action-summary"');
    expect(html).toContain('data-testid="chat-action-undo-btn"');
    expect(html).toContain('2 modification(s) appliquée(s)');
    expect(html).toContain('Statut → interviewing');
    expect(html).toContain('stroke-width="1.75"');
  });
});
