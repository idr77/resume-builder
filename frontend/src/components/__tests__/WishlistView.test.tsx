// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import type { ToastInput } from '../../utils/toastQueue';
import { apiService } from '../../utils/apiService';
import {
  createWishlistOffer,
  loadWishlistOffers,
  saveWishlistOffers,
  type WishlistOffer,
} from '../../utils/wishlist';
import WishlistView from '../Tracker/WishlistView';

const resumeData: ResumeData = {
  language: 'fr',
  personalInfo: {
    fullName: 'Jane Doe',
    jobTitle: 'Frontend Engineer',
    email: 'jane@example.com',
    phone: '0600000000',
    location: 'Paris',
  },
  summary: 'Frontend engineer.',
  experience: [],
  education: [],
  skills: [
    { id: 'sk-1', name: 'React' },
    { id: 'sk-2', name: 'TypeScript' },
  ],
  resumeLanguages: [],
  interests: [],
};

const makeOffer = (partial: Partial<WishlistOffer> = {}): WishlistOffer =>
  createWishlistOffer({
    id: 'offer-1',
    companyName: 'Acme',
    roleTitle: 'Frontend Engineer',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...partial,
  });

const makeApplication = (partial: Partial<JobApplication> = {}): JobApplication => ({
  id: 'app-1',
  companyName: 'Acme',
  roleTitle: 'Frontend Engineer',
  jobDescription: '',
  appliedDate: '2026-12-01',
  status: 'applied',
  interviewSteps: [],
  ...partial,
});

const renderView = (overrides: Partial<Parameters<typeof WishlistView>[0]> = {}) => {
  const props = {
    activeResumeData: resumeData,
    applications: [] as JobApplication[],
    language: 'fr' as const,
    onConvertToApplication: vi.fn(),
    ...overrides,
  };
  return { ...render(<WishlistView {...props} />), props };
};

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
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Tracker/WishlistView', () => {
  it('affiche l’état vide et ajoute une offre via le formulaire avec validation', () => {
    const pushToast = vi.fn(() => 'toast-1');
    renderView({ pushToast });

    expect(screen.getByRole('heading', { name: "Veille d'offres" })).toBeInTheDocument();
    expect(screen.getByText('Aucune offre en veille')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Ajouter une offre' })[0]);
    expect(screen.getByText('Ajouter une offre à la veille')).toBeInTheDocument();

    // Validation : entreprise et poste requis.
    fireEvent.click(screen.getByRole('button', { name: "Enregistrer l'offre" }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      "L'entreprise et le poste sont obligatoires."
    );
    expect(loadWishlistOffers()).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Entreprise'), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Poste'), {
      target: { value: 'Frontend Engineer' },
    });
    fireEvent.change(screen.getByLabelText('Lieu'), { target: { value: 'Paris' } });
    fireEvent.change(screen.getByLabelText('Contrat'), { target: { value: 'cdi' } });
    fireEvent.change(screen.getByLabelText('Télétravail'), { target: { value: 'hybrid' } });
    fireEvent.change(screen.getByLabelText('Salaire / TJM'), { target: { value: '65 k€' } });
    fireEvent.change(screen.getByLabelText("URL de l'offre"), {
      target: { value: 'https://example.com/job' },
    });
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Top équipe' } });
    fireEvent.change(screen.getByLabelText('Description du poste'), {
      target: { value: 'React TypeScript Docker' },
    });
    fireEvent.click(screen.getByRole('button', { name: "Enregistrer l'offre" }));

    expect(screen.getByText('Frontend Engineer')).toBeInTheDocument();
    expect(screen.getByText('Paris')).toBeInTheDocument();
    expect(screen.getByText('CDI')).toBeInTheDocument();
    expect(screen.getByText('Hybride')).toBeInTheDocument();
    expect(screen.getByText('65 k€')).toBeInTheDocument();
    expect(screen.getByText('Top équipe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /example\.com/i })).toHaveAttribute(
      'rel',
      'noopener noreferrer'
    );

    const stored = loadWishlistOffers();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      companyName: 'Acme',
      roleTitle: 'Frontend Engineer',
      location: 'Paris',
      contractType: 'cdi',
      remote: 'hybrid',
      salary: '65 k€',
      sourceUrl: 'https://example.com/job',
      notes: 'Top équipe',
      jobDescription: 'React TypeScript Docker',
    });

    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Offre ajoutée à la veille.', variant: 'success' })
    );
  });

  it('préremplit le formulaire en édition et met à jour l’offre', () => {
    saveWishlistOffers([makeOffer()]);
    const pushToast = vi.fn(() => 'toast-1');
    renderView({ pushToast });

    fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));
    expect(screen.getByText("Modifier l'offre en veille")).toBeInTheDocument();
    expect(screen.getByLabelText('Entreprise')).toHaveValue('Acme');
    expect(screen.getByLabelText('Poste')).toHaveValue('Frontend Engineer');

    fireEvent.change(screen.getByLabelText('Entreprise'), { target: { value: 'Acme Corp' } });
    fireEvent.click(screen.getByRole('button', { name: "Enregistrer l'offre" }));

    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
    expect(loadWishlistOffers()[0].companyName).toBe('Acme Corp');
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Offre mise à jour.' })
    );
  });

  it('affiche l’écart ATS, les mots-clés manquants et l’état sans description', () => {
    saveWishlistOffers([
      makeOffer({
        id: 'offer-gap',
        companyName: 'Acme',
        jobDescription: 'We need React, TypeScript and Docker.',
        updatedAt: '2026-12-03T10:00:00.000Z',
      }),
      makeOffer({
        id: 'offer-full',
        companyName: 'Beta',
        roleTitle: 'React Dev',
        jobDescription: 'React and TypeScript',
        updatedAt: '2026-12-02T10:00:00.000Z',
      }),
      makeOffer({
        id: 'offer-nodesc',
        companyName: 'Gamma',
        roleTitle: 'Angular Dev',
        jobDescription: '',
        updatedAt: '2026-12-01T10:00:00.000Z',
      }),
    ]);
    renderView();

    const gapCard = screen.getByTestId('wishlist-offer-offer-gap');
    expect(within(gapCard).getByText('Écart ATS')).toBeInTheDocument();
    expect(within(gapCard).getByText('Correspondance : 67 %')).toBeInTheDocument();
    expect(within(gapCard).getByText('Mots-clés manquants :')).toBeInTheDocument();
    expect(within(gapCard).getByText('docker')).toBeInTheDocument();
    expect(within(gapCard).queryByText('react')).not.toBeInTheDocument();

    const fullCard = screen.getByTestId('wishlist-offer-offer-full');
    expect(within(fullCard).getByText('Correspondance : 100 %')).toBeInTheDocument();
    expect(within(fullCard).getByText('Aucun mot-clé manquant détecté.')).toBeInTheDocument();

    const noDescCard = screen.getByTestId('wishlist-offer-offer-nodesc');
    expect(
      within(noDescCard).getByText(
        "Ajoutez une description de poste pour calculer l'écart ATS."
      )
    ).toBeInTheDocument();
  });

  it('affiche un badge lorsqu’une candidature existe déjà pour la même entreprise et le même poste', () => {
    saveWishlistOffers([makeOffer()]);
    renderView({
      applications: [
        makeApplication({ companyName: 'ACME', roleTitle: 'frontend engineer' }),
      ],
    });

    const card = screen.getByTestId('wishlist-offer-offer-1');
    expect(within(card).getByText('Candidature')).toBeInTheDocument();
  });

  it('convertit une offre en candidature puis la retire de la liste et du stockage', async () => {
    const offer = makeOffer();
    saveWishlistOffers([offer]);
    const onConvertToApplication = vi.fn().mockResolvedValue(undefined);
    const pushToast = vi.fn(() => 'toast-1');
    renderView({ onConvertToApplication, pushToast });

    fireEvent.click(screen.getByRole('button', { name: 'Convertir en candidature' }));

    await waitFor(() =>
      expect(onConvertToApplication).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'offer-1', companyName: 'Acme' })
      )
    );
    await waitFor(() =>
      expect(screen.queryByTestId('wishlist-offer-offer-1')).not.toBeInTheDocument()
    );
    expect(loadWishlistOffers()).toHaveLength(0);
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Candidature créée depuis l'offre en veille.",
        action: expect.objectContaining({ label: 'Ouvrir les candidatures' }),
      })
    );
  });

  it('conserve l’offre si la conversion échoue', async () => {
    const offer = makeOffer();
    saveWishlistOffers([offer]);
    const onConvertToApplication = vi.fn().mockRejectedValue(new Error('boom'));
    const pushToast = vi.fn(() => 'toast-1');
    renderView({ onConvertToApplication, pushToast });

    fireEvent.click(screen.getByRole('button', { name: 'Convertir en candidature' }));

    await waitFor(() => expect(onConvertToApplication).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId('wishlist-offer-offer-1')).toBeInTheDocument()
    );
    expect(loadWishlistOffers()).toHaveLength(1);
    expect(pushToast).not.toHaveBeenCalled();
  });

  it('supprime une offre avec un toast Annuler qui restaure l’offre', () => {
    const offer = makeOffer();
    saveWishlistOffers([offer]);
    const pushToast = vi.fn((input: ToastInput) => {
      void input;
      return 'toast-1';
    });
    renderView({ pushToast });

    fireEvent.click(screen.getByRole('button', { name: 'Retirer' }));
    expect(screen.queryByTestId('wishlist-offer-offer-1')).not.toBeInTheDocument();
    expect(loadWishlistOffers()).toHaveLength(0);

    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Offre retirée de la veille.',
        undoLabel: 'Annuler',
        onUndo: expect.any(Function),
      })
    );

    const toastInput = pushToast.mock.calls[0][0];
    act(() => {
      toastInput.onUndo?.();
    });

    expect(screen.getByTestId('wishlist-offer-offer-1')).toBeInTheDocument();
    expect(loadWishlistOffers()).toHaveLength(1);
  });

  it('supprime immédiatement l’offre sans pushToast', () => {
    saveWishlistOffers([makeOffer()]);
    renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Retirer' }));
    expect(screen.queryByTestId('wishlist-offer-offer-1')).not.toBeInTheDocument();
    expect(loadWishlistOffers()).toHaveLength(0);
  });

  it('filtre les offres par recherche et affiche un état vide compact sans résultat', () => {
    saveWishlistOffers([
      makeOffer({
        id: 'offer-acme',
        companyName: 'Acme',
        roleTitle: 'React Dev',
        updatedAt: '2026-12-02T10:00:00.000Z',
      }),
      makeOffer({
        id: 'offer-beta',
        companyName: 'Beta',
        roleTitle: 'Angular Dev',
        updatedAt: '2026-12-01T10:00:00.000Z',
      }),
    ]);
    renderView();

    const search = screen.getByPlaceholderText('Rechercher entreprise ou poste...');
    fireEvent.change(search, { target: { value: 'beta' } });

    expect(screen.getByTestId('wishlist-offer-offer-beta')).toBeInTheDocument();
    expect(screen.queryByTestId('wishlist-offer-offer-acme')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'introuvable' } });
    expect(screen.queryByTestId('wishlist-offer-offer-beta')).not.toBeInTheDocument();
    expect(
      screen.getByText('Aucune offre ne correspond à votre recherche.')
    ).toBeInTheDocument();
  });

  it('rend les libellés en anglais', () => {
    renderView({ language: 'en' });

    expect(screen.getByRole('heading', { name: 'Job watchlist' })).toBeInTheDocument();
    expect(screen.getByText('No saved offers yet')).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Add offer' }).length
    ).toBeGreaterThan(0);
  });

  describe("Import d'offre par URL (US-F63)", () => {
    it('préremplit les champs depuis une URL valide en mode Cloud et permet Annuler', async () => {
      vi.spyOn(apiService, 'checkHealth').mockResolvedValue(true);
      vi.spyOn(apiService, 'isLoggedIn').mockReturnValue(true);
      const extractSpy = vi.spyOn(apiService, 'extractJobOffer').mockResolvedValue({
        company: 'CloudCorp',
        title: 'Senior React Engineer',
        location: 'Lyon',
        sourceUrl: 'https://jobs.example.com/senior-react',
        description: 'Build reliable React & TypeScript interfaces.',
      });
      const pushToast = vi.fn((input: ToastInput) => {
        void input;
        return 'toast-import-1';
      });
      renderView({ pushToast });

      fireEvent.click(screen.getAllByRole('button', { name: 'Ajouter une offre' })[0]);
      fireEvent.change(screen.getByLabelText('Entreprise'), {
        target: { value: 'Ancienne entreprise' },
      });

      const urlInput = screen.getByLabelText('Importer depuis une URL');
      fireEvent.change(urlInput, {
        target: { value: '  https://jobs.example.com/senior-react  ' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Importer l’offre' }));

      await waitFor(() =>
        expect(extractSpy).toHaveBeenCalledWith('https://jobs.example.com/senior-react')
      );
      await waitFor(() => {
        expect(screen.getByLabelText('Entreprise')).toHaveValue('CloudCorp');
        expect(screen.getByLabelText('Poste')).toHaveValue('Senior React Engineer');
        expect(screen.getByLabelText('Lieu')).toHaveValue('Lyon');
        expect(screen.getByLabelText("URL de l'offre")).toHaveValue(
          'https://jobs.example.com/senior-react'
        );
        expect(screen.getByLabelText('Description du poste')).toHaveValue(
          'Build reliable React & TypeScript interfaces.'
        );
      });

      expect(pushToast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: 'success',
          message: 'Offre importée depuis l’URL',
          description: 'Senior React Engineer — CloudCorp',
          onUndo: expect.any(Function),
        })
      );

      act(() => {
        pushToast.mock.calls[0][0].onUndo?.();
      });

      expect(screen.getByLabelText('Entreprise')).toHaveValue('Ancienne entreprise');
      expect(screen.getByLabelText('Poste')).toHaveValue('');
      expect(screen.getByLabelText('Lieu')).toHaveValue('');
      expect(screen.getByLabelText("URL de l'offre")).toHaveValue('');
      expect(screen.getByLabelText('Description du poste')).toHaveValue('');
    });

    it('affiche une erreur sans appeler le serveur lorsque l’URL est invalide', async () => {
      const healthSpy = vi.spyOn(apiService, 'checkHealth').mockResolvedValue(true);
      const extractSpy = vi.spyOn(apiService, 'extractJobOffer');
      renderView();

      fireEvent.click(screen.getAllByRole('button', { name: 'Ajouter une offre' })[0]);
      const urlInput = screen.getByLabelText('Importer depuis une URL');
      fireEvent.change(urlInput, { target: { value: 'not-a-valid-url' } });
      fireEvent.keyDown(urlInput, { key: 'Enter' });

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Saisissez une URL http(s) valide pour importer une offre.'
      );
      expect(healthSpy).not.toHaveBeenCalled();
      expect(extractSpy).not.toHaveBeenCalled();
    });

    it('affiche le message Cloud uniquement lorsque hors ligne ou non connecté', async () => {
      const healthSpy = vi.spyOn(apiService, 'checkHealth').mockResolvedValue(false);
      const loginSpy = vi.spyOn(apiService, 'isLoggedIn').mockReturnValue(true);
      const extractSpy = vi.spyOn(apiService, 'extractJobOffer');
      renderView();

      fireEvent.click(screen.getAllByRole('button', { name: 'Ajouter une offre' })[0]);
      fireEvent.change(screen.getByLabelText('Importer depuis une URL'), {
        target: { value: 'https://jobs.example.com/offer' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Importer l’offre' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'L’import par URL nécessite le mode Cloud.'
      );
      expect(extractSpy).not.toHaveBeenCalled();

      healthSpy.mockResolvedValue(true);
      loginSpy.mockReturnValue(false);
      fireEvent.click(screen.getByRole('button', { name: 'Importer l’offre' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'L’import par URL nécessite le mode Cloud.'
      );
      expect(extractSpy).not.toHaveBeenCalled();
    });

    it('affiche un ErrorState avec repli manuel lorsque l’API échoue', async () => {
      vi.spyOn(apiService, 'checkHealth').mockResolvedValue(true);
      vi.spyOn(apiService, 'isLoggedIn').mockReturnValue(true);
      vi.spyOn(apiService, 'extractJobOffer').mockRejectedValue(
        new Error('Le site distant a refusé la requête.')
      );
      renderView();

      fireEvent.click(screen.getAllByRole('button', { name: 'Ajouter une offre' })[0]);
      fireEvent.change(screen.getByLabelText('Importer depuis une URL'), {
        target: { value: 'https://jobs.example.com/blocked' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Importer l’offre' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveAttribute('data-component', 'error-state');
      expect(alert).toHaveTextContent('Échec de l’import');
      expect(alert).toHaveTextContent('Le site distant a refusé la requête.');
      expect(alert).toHaveTextContent(
        'Vous pouvez copier le texte de l’offre et le coller manuellement ci-dessus.'
      );
    });
  });
});
