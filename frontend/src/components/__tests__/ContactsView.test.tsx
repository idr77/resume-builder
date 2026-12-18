// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ContactsView from '../Tracker/ContactsView';
import {
  CONTACTS_STORAGE_KEY,
  createContact,
  getTodayLocalDateString,
  saveContacts,
} from '../../utils/contactCrm';
import type { JobApplication } from '../../types/tracker';
import type { ToastInput } from '../../utils/toastQueue';

const applications: JobApplication[] = [
  {
    id: 'app-1',
    companyName: 'Doctolib',
    roleTitle: 'Lead React',
    jobDescription: '',
    appliedDate: '2026-12-01',
    status: 'interviewing',
    interviewSteps: [],
  },
];

function createPushToastMock() {
  return vi.fn((input: ToastInput) => {
    void input;
    return 'toast-1';
  });
}

function localDateOffset(days: number): string {
  const today = new Date();
  const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  return getTodayLocalDateString(target);
}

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

describe('Tracker/ContactsView', () => {
  it('affiche l’état vide avec CTA et ouvre le formulaire d’ajout', () => {
    render(<ContactsView applications={[]} language="fr" />);

    expect(screen.getByRole('heading', { name: 'CRM de contacts' })).toBeInTheDocument();
    expect(screen.getByText('Aucun contact')).toBeInTheDocument();
    const addButtons = screen.getAllByRole('button', { name: 'Ajouter un contact' });
    expect(addButtons.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(addButtons[0]);
    expect(screen.getByLabelText('Nom complet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer le contact' })).toBeInTheDocument();
  });

  it('valide le nom requis, enregistre le contact et le persiste', () => {
    const pushToast = createPushToastMock();
    const { unmount } = render(
      <ContactsView applications={applications} language="fr" pushToast={pushToast} />
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Ajouter un contact' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le contact' }));
    expect(screen.getByText('Le nom est obligatoire.')).toBeInTheDocument();
    expect(localStorage.getItem(CONTACTS_STORAGE_KEY)).toBeNull();

    fireEvent.change(screen.getByLabelText('Nom complet'), {
      target: { value: 'Claire Dupont' },
    });
    fireEvent.change(screen.getByLabelText('Rôle'), { target: { value: 'Recruteuse' } });
    fireEvent.change(screen.getByLabelText('Entreprise'), { target: { value: 'Doctolib' } });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'claire@doctolib.fr' },
    });
    fireEvent.change(screen.getByLabelText('Relation'), { target: { value: 'referral' } });
    fireEvent.change(screen.getByLabelText('Candidature liée'), {
      target: { value: 'app-1' },
    });
    fireEvent.change(screen.getByLabelText('Prochaine relance'), {
      target: { value: '2026-12-20' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le contact' }));

    expect(screen.queryByTestId('contact-form')).toBeNull();
    expect(screen.getByText('Claire Dupont')).toBeInTheDocument();
    expect(screen.getByText('Référent')).toBeInTheDocument();
    expect(screen.getByText(/Doctolib — Lead React/)).toBeInTheDocument();
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Contact enregistré.' })
    );

    const stored = JSON.parse(localStorage.getItem(CONTACTS_STORAGE_KEY) ?? '[]') as Array<{
      name: string;
      relationship: string;
      linkedApplicationId?: string;
    }>;
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      name: 'Claire Dupont',
      relationship: 'referral',
      linkedApplicationId: 'app-1',
    });

    // Persistance au remontage
    unmount();
    render(<ContactsView applications={applications} language="fr" />);
    expect(screen.getByText('Claire Dupont')).toBeInTheDocument();
  });

  it('filtre les contacts via la recherche et affiche l’état sans résultat', () => {
    saveContacts([
      createContact({ id: 'c1', name: 'Alice Martin', company: 'Doctolib' }),
      createContact({ id: 'c2', name: 'Bruno Leroy', company: 'Alan' }),
    ]);
    render(<ContactsView applications={[]} language="fr" />);

    const search = screen.getByTestId('contacts-search');
    fireEvent.change(search, { target: { value: 'doctolib' } });
    expect(screen.getByText('Alice Martin')).toBeInTheDocument();
    expect(screen.queryByText('Bruno Leroy')).toBeNull();

    fireEvent.change(search, { target: { value: 'introuvable' } });
    expect(screen.getByText('Aucun contact ne correspond à votre recherche.')).toBeInTheDocument();
    expect(screen.queryByText('Alice Martin')).toBeNull();
  });

  it('ajoute un échange daté et met à jour le compteur et la persistance', () => {
    saveContacts([
      createContact({
        id: 'c1',
        name: 'Claire Dupont',
        lastContactDate: '2020-01-01',
      }),
    ]);
    const pushToast = createPushToastMock();
    render(<ContactsView applications={[]} language="fr" pushToast={pushToast} />);

    fireEvent.click(screen.getByRole('button', { name: 'Historique des échanges' }));
    expect(screen.getByText('Aucun échange enregistré pour le moment.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'call' } });
    fireEvent.change(screen.getByLabelText('Résumé'), {
      target: { value: 'Appel de suivi avec le recruteur' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un échange' }));

    expect(screen.getByText('Appel de suivi avec le recruteur')).toBeInTheDocument();
    expect(screen.getByText('1 échange(s)')).toBeInTheDocument();
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Échange ajouté.' })
    );

    const stored = JSON.parse(localStorage.getItem(CONTACTS_STORAGE_KEY) ?? '[]') as Array<{
      lastContactDate?: string;
      interactions: Array<{ type: string; summary: string }>;
    }>;
    expect(stored[0].interactions).toHaveLength(1);
    expect(stored[0].interactions[0]).toMatchObject({
      type: 'call',
      summary: 'Appel de suivi avec le recruteur',
    });
    expect(stored[0].lastContactDate).toBe(getTodayLocalDateString());
  });

  it('supprime un contact avec un toast annulable restaurant le contact', () => {
    saveContacts([createContact({ id: 'c1', name: 'Claire Dupont' })]);
    const pushToast = createPushToastMock();
    render(<ContactsView applications={[]} language="fr" pushToast={pushToast} />);

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));

    expect(screen.queryByText('Claire Dupont')).toBeNull();
    expect(JSON.parse(localStorage.getItem(CONTACTS_STORAGE_KEY) ?? '[]')).toEqual([]);
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Contact supprimé.',
        undoLabel: 'Annuler',
      })
    );

    const toastInput = pushToast.mock.calls[0][0];
    expect(typeof toastInput.onUndo).toBe('function');
    act(() => {
      toastInput.onUndo?.();
    });

    expect(screen.getByText('Claire Dupont')).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem(CONTACTS_STORAGE_KEY) ?? '[]') as Array<{
      id: string;
    }>;
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe('c1');
  });

  it('affiche une relance en retard avec le nombre de jours', () => {
    saveContacts([
      createContact({
        id: 'c1',
        name: 'Paul Bernard',
        nextFollowUpDate: localDateOffset(-3),
      }),
    ]);
    render(<ContactsView applications={[]} language="fr" />);

    expect(screen.getByTestId('contact-followup-badge')).toHaveTextContent(
      'Relance en retard (3 j)'
    );
  });

  it('rend les libellés en anglais', () => {
    saveContacts([
      createContact({
        id: 'c1',
        name: 'John Smith',
        relationship: 'referral',
      }),
    ]);
    render(<ContactsView applications={[]} language="en" />);

    expect(screen.getByRole('heading', { name: 'Contacts CRM' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add contact' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.getByText('Referral')).toBeInTheDocument();
    expect(screen.getByText('No follow-up planned')).toBeInTheDocument();
    expect(screen.getByText('0 exchange(s)')).toBeInTheDocument();
  });
});
