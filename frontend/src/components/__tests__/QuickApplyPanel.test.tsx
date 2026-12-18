// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import QuickApplyPanel from '../Preview/QuickApplyPanel';
import { apiService, type SavedVersion } from '../../utils/apiService';
import { callFeatureLlm } from '../../utils/aiFeatureClient';
import { BillingApiError } from '../../types/billing';
import type { ResumeData } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';

vi.mock('../../utils/apiService', () => ({
  apiService: {
    isLoggedIn: vi.fn(),
    saveVersion: vi.fn(),
    saveApplication: vi.fn(),
  },
}));

vi.mock('../../utils/aiFeatureClient', () => ({
  callFeatureLlm: vi.fn(),
}));

function makeResume(overrides: Partial<ResumeData> = {}): ResumeData {
  return {
    language: 'fr',
    personalInfo: {
      fullName: 'Alice Martin',
      jobTitle: 'Développeuse Full Stack',
      email: 'alice@example.com',
      phone: '0612345678',
      location: 'Lyon',
    },
    summary: 'Développeuse avec 6 ans d’expérience.',
    experience: [
      {
        id: 'exp-1',
        company: 'Beta Tech',
        role: 'Développeuse Front-end',
        startDate: '2021',
        endDate: 'Présent',
        current: true,
        description: 'Applications React et TypeScript.',
      },
    ],
    education: [],
    skills: [
      { id: 'sk-1', name: 'React' },
      { id: 'sk-2', name: 'TypeScript' },
    ],
    resumeLanguages: [],
    interests: [],
    targetJobDescription:
      'Entreprise : Acme\nPoste : Développeuse React\nNous recherchons React et TypeScript.',
    targetJobTitle: 'Développeuse React',
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.mocked(apiService.isLoggedIn).mockReturnValue(false);
  vi.mocked(callFeatureLlm).mockRejectedValue(new Error('AI unavailable'));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('QuickApplyPanel', () => {
  it('disables the trigger button without a target job description or when disabled', () => {
    const t = getTranslation('fr').quickApply;
    const { rerender } = render(
      <QuickApplyPanel
        resumeData={makeResume({ targetJobDescription: '' })}
        language="fr"
      />
    );
    const button = screen.getByRole('button', { name: t.buttonLabel });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', t.noJobDescription);

    rerender(<QuickApplyPanel resumeData={makeResume()} language="fr" disabled />);
    expect(screen.getByRole('button', { name: t.buttonLabel })).toBeDisabled();
  });

  it('opens a prefilled modal with local cover letter and follow-up message', () => {
    render(<QuickApplyPanel resumeData={makeResume()} language="fr" />);

    fireEvent.click(screen.getByRole('button', { name: 'Candidature en 1 clic' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Entreprise')).toHaveValue('Acme');
    expect(screen.getByLabelText('Poste')).toHaveValue('Développeuse React');
    expect(screen.getByLabelText('Nom de la version')).toHaveValue(
      'Développeuse React — Acme (Candidature)'
    );
    const letterTextarea = screen.getByLabelText('Lettre de motivation') as HTMLTextAreaElement;
    expect(letterTextarea.value).toContain('Madame, Monsieur,');
    expect(letterTextarea.value).toContain('Acme');
    expect(screen.getByText('Relance — candidature Développeuse React')).toBeInTheDocument();
    expect(screen.getByText('Relance planifiée dans 7 jours.')).toBeInTheDocument();

    // Editing the company updates the auto-generated version name.
    fireEvent.change(screen.getByLabelText('Entreprise'), {
      target: { value: 'Nouvelle Société' },
    });
    expect(screen.getByLabelText('Nom de la version')).toHaveValue(
      'Développeuse React — Nouvelle Société (Candidature)'
    );

    // Regenerating the follow-up message uses the updated fields.
    fireEvent.click(screen.getByRole('button', { name: 'Régénérer le message' }));
    expect(screen.getByText(/Nouvelle Société/)).toBeInTheDocument();
  });

  it('validates required company and role fields', () => {
    render(<QuickApplyPanel resumeData={makeResume()} language="fr" />);
    fireEvent.click(screen.getByRole('button', { name: 'Candidature en 1 clic' }));

    fireEvent.change(screen.getByLabelText('Entreprise'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Poste'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer la candidature' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      "L'entreprise et le poste sont obligatoires."
    );
    expect(localStorage.getItem('ats_applications_tracker')).toBeNull();
  });

  it('creates the application locally, shows success and opens the tracker', async () => {
    const onNavigateWorkflow = vi.fn();
    const pushToast = vi.fn().mockReturnValue('toast-1');

    render(
      <QuickApplyPanel
        resumeData={makeResume()}
        language="fr"
        onNavigateWorkflow={onNavigateWorkflow}
        pushToast={pushToast}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Candidature en 1 clic' }));
    fireEvent.click(screen.getByRole('button', { name: 'Créer la candidature' }));

    expect(await screen.findByText('Candidature créée')).toBeInTheDocument();
    expect(
      screen.getByText(
        'La version de CV, la lettre de motivation et le message de relance sont prêts.'
      )
    ).toBeInTheDocument();

    const versions = JSON.parse(localStorage.getItem('ats_resumes_history') || '[]');
    const applications = JSON.parse(localStorage.getItem('ats_applications_tracker') || '[]');
    expect(versions).toHaveLength(1);
    expect(applications).toHaveLength(1);
    expect(applications[0].status).toBe('applied');
    expect(applications[0].companyName).toBe('Acme');

    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'success',
        message: 'Candidature créée',
        action: expect.objectContaining({ label: 'Ouvrir le suivi' }),
      })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le suivi' }));
    await waitFor(() => expect(onNavigateWorkflow).toHaveBeenCalledWith('tracker'));
  });

  it('shows the quota error and notifies the upgrade callback on BillingApiError', async () => {
    const onUpgradeRequested = vi.fn();
    const resume = makeResume();
    const savedVersion: SavedVersion = {
      id: 'srv-version-1',
      name: 'Développeuse React — Acme (Candidature)',
      updatedAt: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
      data: resume,
    };
    vi.mocked(apiService.isLoggedIn).mockReturnValue(true);
    vi.mocked(apiService.saveVersion).mockResolvedValue(savedVersion);
    vi.mocked(apiService.saveApplication).mockRejectedValue(
      new BillingApiError('Limite atteinte', 402, 'APPLICATION_LIMIT_REACHED')
    );

    render(
      <QuickApplyPanel
        resumeData={resume}
        language="fr"
        onUpgradeRequested={onUpgradeRequested}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Candidature en 1 clic' }));
    fireEvent.click(screen.getByRole('button', { name: 'Créer la candidature' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La limite de votre plan est atteinte. Passez en Pro pour continuer.'
    );
    expect(onUpgradeRequested).toHaveBeenCalledTimes(1);
  });

  it('renders in English', () => {
    render(<QuickApplyPanel resumeData={makeResume({ language: 'en' })} language="en" />);

    fireEvent.click(screen.getByRole('button', { name: 'One-click application' }));
    expect(screen.getByRole('heading', { name: 'One-click application' })).toBeInTheDocument();
    expect(screen.getByLabelText('Company')).toHaveValue('Acme');
    expect(screen.getByLabelText('Role')).toHaveValue('Développeuse React');
    expect(screen.getByRole('button', { name: 'Create application' })).toBeInTheDocument();
    const letterTextarea = screen.getByLabelText('Cover letter') as HTMLTextAreaElement;
    expect(letterTextarea.value).toContain('Dear Hiring Team,');
  });

  it('shows the local fallback notice after an unavailable AI regeneration', async () => {
    const onOpenSettings = vi.fn();
    render(
      <QuickApplyPanel
        resumeData={makeResume()}
        language="fr"
        onOpenSettings={onOpenSettings}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Candidature en 1 clic' }));
    fireEvent.click(screen.getByRole('button', { name: 'Régénérer la lettre' }));

    expect(
      await screen.findByText(
        'IA indisponible : un modèle local de lettre de motivation a été utilisé.'
      )
    ).toBeInTheDocument();
    expect(callFeatureLlm).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
