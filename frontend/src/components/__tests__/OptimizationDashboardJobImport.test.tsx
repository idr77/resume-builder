// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OptimizationDashboard from '../Preview/OptimizationDashboard';
import { apiService } from '../../utils/apiService';
import { analyzeResumeMatch } from '../../utils/atsOptimizer';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';

vi.mock('../../utils/apiService', () => ({
  apiService: {
    checkHealth: vi.fn(),
    isLoggedIn: vi.fn(),
    extractJobOffer: vi.fn(),
    invalidateApplicationCaches: vi.fn(),
  },
}));

const initialData: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  targetJobDescription: 'Ancienne description',
  targetJobTitle: '',
};

const result = analyzeResumeMatch(initialData, ['React']);

function Harness({ onChangeSpy }: { onChangeSpy: (data: ResumeData) => void }) {
  const [data, setData] = useState<ResumeData>(initialData);
  return (
    <OptimizationDashboard
      data={data}
      onChange={(next) => {
        setData(next);
        onChangeSpy(next);
      }}
      result={result}
      setAiKeywords={() => {}}
    />
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('OptimizationDashboard — import d’offre par URL (Lot 10)', () => {
  it('affiche le champ URL, le bouton et un état désactivé tant que l’URL est vide', () => {
    render(<Harness onChangeSpy={() => {}} />);

    const input = screen.getByLabelText('Importer depuis une URL');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('type', 'url');
    expect(input).toHaveAttribute('aria-describedby', 'ats-job-offer-url-hint');

    const button = screen.getByRole('button', { name: 'Importer l’offre' });
    expect(button).toBeDisabled();
  });

  it('importe l’offre en mode Cloud, remplit la description et le titre cible', async () => {
    vi.mocked(apiService.checkHealth).mockResolvedValue(true);
    vi.mocked(apiService.isLoggedIn).mockReturnValue(true);
    vi.mocked(apiService.extractJobOffer).mockResolvedValue({
      title: 'Développeur React',
      company: 'Acme',
      location: 'Paris',
      description: 'Missions React et TypeScript',
      sourceUrl: 'https://jobs.example.com/offer',
    });
    const onChangeSpy = vi.fn();

    render(<Harness onChangeSpy={onChangeSpy} />);

    fireEvent.change(screen.getByLabelText('Importer depuis une URL'), {
      target: { value: 'https://jobs.example.com/offer' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Importer l’offre' }));

    await waitFor(() => expect(apiService.extractJobOffer).toHaveBeenCalledWith(
      'https://jobs.example.com/offer'
    ));
    await waitFor(() => expect(onChangeSpy).toHaveBeenCalled());
    const last = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as ResumeData;
    expect(last.targetJobDescription).toBe(
      'Développeur React — Acme — Paris\n\nMissions React et TypeScript'
    );
    expect(last.targetJobTitle).toBe('Développeur React');

    const undoButton = await screen.findByRole('button', { name: 'Annuler' });
    fireEvent.click(undoButton);
    await waitFor(() => {
      const calls = onChangeSpy.mock.calls;
      const restored = calls[calls.length - 1][0] as ResumeData;
      expect(restored.targetJobDescription).toBe('Ancienne description');
      expect(restored.targetJobTitle).toBeUndefined();
    });
  });

  it('explique que l’import nécessite le mode Cloud hors connexion', async () => {
    vi.mocked(apiService.checkHealth).mockResolvedValue(false);
    vi.mocked(apiService.isLoggedIn).mockReturnValue(false);

    render(<Harness onChangeSpy={() => {}} />);

    fireEvent.change(screen.getByLabelText('Importer depuis une URL'), {
      target: { value: 'https://jobs.example.com/offer' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Importer l’offre' }));

    expect(await screen.findByText(/nécessite le mode Cloud/i)).toBeInTheDocument();
    expect(apiService.extractJobOffer).not.toHaveBeenCalled();
  });

  it('affiche une erreur claire invitant à coller le texte si l’import échoue', async () => {
    vi.mocked(apiService.checkHealth).mockResolvedValue(true);
    vi.mocked(apiService.isLoggedIn).mockReturnValue(true);
    vi.mocked(apiService.extractJobOffer).mockRejectedValue(
      new Error('Le site distant a répondu avec le code HTTP 403.')
    );

    render(<Harness onChangeSpy={() => {}} />);

    fireEvent.change(screen.getByLabelText('Importer depuis une URL'), {
      target: { value: 'https://jobs.example.com/offer' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Importer l’offre' }));

    expect(
      await screen.findByText(/Le site distant a répondu avec le code HTTP 403\./)
    ).toBeInTheDocument();
    expect(screen.getByText(/coller manuellement/i)).toBeInTheDocument();
  });

  it('signale une URL invalide sans appeler le backend', async () => {
    render(<Harness onChangeSpy={() => {}} />);

    fireEvent.change(screen.getByLabelText('Importer depuis une URL'), {
      target: { value: 'pas-une-url' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Importer l’offre' }));

    expect(
      await screen.findByText(/Saisissez une URL http\(s\) valide/i)
    ).toBeInTheDocument();
    expect(apiService.checkHealth).not.toHaveBeenCalled();
  });
});
