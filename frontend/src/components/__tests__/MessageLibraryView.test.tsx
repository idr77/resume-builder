// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import type { ToastInput } from '../../utils/toastQueue';
import { demoResumeState as initialResumeState } from '../../types/resume';
import {
  createCustomMessageTemplate,
  getDefaultTemplateByCategory,
  getMessageLibraryStorageKey,
  loadMessageTemplates,
  upsertMessageTemplate,
} from '../../utils/messageLibrary';
import MessageLibraryView from '../Tracker/MessageLibraryView';

const writeTextMock = vi.fn(async (text: string) => {
  void text;
});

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
  {
    id: 'app-2',
    companyName: 'Alan',
    roleTitle: 'Frontend Engineer',
    jobDescription: '',
    appliedDate: '2026-11-20',
    status: 'applied',
    interviewSteps: [],
  },
];

const resumeData: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  personalInfo: { ...initialResumeState.personalInfo, fullName: 'Alice Martin' },
  targetJobTitle: 'Senior Frontend',
};

const contacts = [{ id: 'contact-1', name: 'Marie Dupont' }];

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  localStorage.clear();
  writeTextMock.mockReset();
  writeTextMock.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: writeTextMock },
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Tracker/MessageLibraryView — rendu et personnalisation', () => {
  it('affiche les modèles par défaut bilingues et l’aperçu prérempli avec la première candidature', () => {
    const pushToast = vi.fn((input: ToastInput) => input.id ?? 'toast-1');
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
        contacts={contacts}
        pushToast={pushToast}
      />
    );

    expect(
      screen.getByRole('heading', { name: 'Bibliothèque de messages' })
    ).toBeInTheDocument();
    expect(screen.getByText('5 modèle(s)')).toBeInTheDocument();
    expect(screen.getAllByText('Défaut')).toHaveLength(5);

    const firstTemplate = screen.getByTestId('message-template-default-thank-you');
    expect(firstTemplate).toHaveAttribute('aria-pressed', 'true');
    expect(firstTemplate).toHaveTextContent('Remerciement post-entretien');

    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Merci pour notre échange — Lead React'
    );
    const body = screen.getByTestId('message-preview-body');
    expect(body).toHaveTextContent('Alice Martin');
    expect(body).toHaveTextContent('Doctolib');
    expect(body).toHaveTextContent('Lead React');
    expect(body).toHaveTextContent('Madame, Monsieur');
    expect(screen.getByText(/aucun placeholder entre crochets/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Personnaliser pour une candidature')).toHaveValue(
      'app-1'
    );
    expect(screen.getByLabelText('Contact')).toHaveValue('');
  });

  it('sélectionne un autre modèle et met à jour l’aperçu au changement de candidature et de contact', () => {
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
        contacts={contacts}
      />
    );

    fireEvent.change(screen.getByLabelText('Personnaliser pour une candidature'), {
      target: { value: 'app-2' },
    });
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Merci pour notre échange — Frontend Engineer'
    );
    const updatedBody = screen.getByTestId('message-preview-body');
    expect(updatedBody).toHaveTextContent('Alan');
    expect(updatedBody).toHaveTextContent('Frontend Engineer');
    expect(updatedBody).toHaveTextContent('Alice Martin');

    fireEvent.change(screen.getByLabelText('Contact'), {
      target: { value: 'contact-1' },
    });
    expect(screen.getByTestId('message-preview-body')).toHaveTextContent(
      'Bonjour Marie Dupont'
    );

    fireEvent.click(screen.getByTestId('message-template-default-follow-up'));
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Relance — candidature Frontend Engineer'
    );
    expect(
      screen.getByTestId('message-template-default-follow-up')
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByTestId('message-template-default-thank-you')
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('copie le message dans le presse-papiers et confirme via toast', async () => {
    const pushToast = vi.fn((input: ToastInput) => input.id ?? 'toast-1');
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
        pushToast={pushToast}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copier le message' }));

    await waitFor(() => expect(writeTextMock).toHaveBeenCalledTimes(1));
    const copiedText = writeTextMock.mock.calls[0][0];
    expect(copiedText).toContain('Merci pour notre échange — Lead React');
    expect(copiedText).toContain('Alice Martin');
    expect(copiedText).toContain('Doctolib');
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Message copié.', variant: 'success' })
    );
  });

  it('affiche un état d’erreur local si la copie échoue sans pushToast', async () => {
    writeTextMock.mockRejectedValueOnce(new Error('Clipboard denied'));
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copier le message' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Impossible de copier le message.'
      )
    );
  });
});

describe('Tracker/MessageLibraryView — création, édition, suppression et reset', () => {
  it('valide les champs obligatoires du formulaire de création', () => {
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nouveau modèle' }));
    expect(screen.getByLabelText('Catégorie').querySelectorAll('option')).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le modèle' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Le nom du modèle et le corps sont obligatoires.'
    );
    expect(loadMessageTemplates('fr')).toHaveLength(5);
  });

  it('crée un modèle personnalisé, le persiste et l’affiche dans l’aperçu', () => {
    const pushToast = vi.fn((input: ToastInput) => input.id ?? 'toast-1');
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
        pushToast={pushToast}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nouveau modèle' }));
    fireEvent.change(screen.getByLabelText(/Nom du modèle/), {
      target: { value: 'Ma relance perso' },
    });
    fireEvent.change(screen.getByLabelText('Catégorie'), {
      target: { value: 'follow_up' },
    });
    fireEvent.change(screen.getByLabelText('Objet'), {
      target: { value: 'Suivi {{companyName}}' },
    });
    fireEvent.change(screen.getByLabelText(/Corps du message/), {
      target: {
        value:
          'Bonjour {{contactName}},\n\nJe relance pour {{roleTitle}} chez {{companyName}}.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le modèle' }));

    expect(screen.queryByRole('button', { name: 'Enregistrer le modèle' })).toBeNull();
    const stored = loadMessageTemplates('fr');
    const created = stored.find((template) => template.name === 'Ma relance perso');
    expect(created).toBeDefined();
    expect(created?.category).toBe('follow_up');
    expect(created?.isDefault).toBe(false);
    expect(localStorage.getItem(getMessageLibraryStorageKey('fr'))).toContain(
      'Ma relance perso'
    );
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Modèle enregistré.', variant: 'success' })
    );

    expect(screen.getByText('6 modèle(s)')).toBeInTheDocument();
    expect(screen.getByTestId(`message-template-${created!.id}`)).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Suivi Doctolib'
    );
    expect(screen.getByTestId('message-preview-body')).toHaveTextContent(
      'Je relance pour Lead React chez Doctolib.'
    );
  });

  it('édite un modèle par défaut en conservant son id et son badge Défaut', () => {
    const pushToast = vi.fn((input: ToastInput) => input.id ?? 'toast-1');
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
        pushToast={pushToast}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));
    expect(screen.getByLabelText(/Nom du modèle/)).toHaveValue(
      'Remerciement post-entretien'
    );
    fireEvent.change(screen.getByLabelText('Objet'), {
      target: { value: 'Merci {{companyName}}' },
    });
    fireEvent.change(screen.getByLabelText(/Corps du message/), {
      target: { value: 'Bonjour {{contactName}}, merci {{companyName}}.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le modèle' }));

    const stored = loadMessageTemplates('fr').find(
      (template) => template.id === 'default-thank-you'
    );
    expect(stored).toMatchObject({
      id: 'default-thank-you',
      subject: 'Merci {{companyName}}',
      body: 'Bonjour {{contactName}}, merci {{companyName}}.',
      isDefault: true,
    });
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Modèle enregistré.' })
    );
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Merci Doctolib'
    );
    expect(screen.getByTestId('message-preview-body')).toHaveTextContent(
      'Bonjour Madame, Monsieur, merci Doctolib.'
    );
  });

  it('supprime un modèle personnalisé et propose Annuler via le toast pour restaurer le snapshot', () => {
    const custom = createCustomMessageTemplate();
    custom.name = 'À supprimer';
    custom.subject = 'Objet à supprimer';
    custom.body = 'Corps de {{candidateName}}';
    upsertMessageTemplate('fr', custom);

    const pushToast = vi.fn((input: ToastInput) => input.id ?? 'toast-1');
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
        pushToast={pushToast}
      />
    );

    fireEvent.click(screen.getByTestId(`message-template-${custom.id}`));
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Objet à supprimer'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(
      loadMessageTemplates('fr').some((template) => template.id === custom.id)
    ).toBe(false);
    expect(pushToast).toHaveBeenCalledTimes(1);

    const toastInput = pushToast.mock.calls[0][0];
    expect(toastInput.message).toBe('Modèle supprimé.');
    expect(typeof toastInput.onUndo).toBe('function');

    act(() => {
      toastInput.onUndo?.();
    });
    expect(
      loadMessageTemplates('fr').some((template) => template.id === custom.id)
    ).toBe(true);
    expect(screen.getByTestId(`message-template-${custom.id}`)).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('restaure le modèle par défaut lors de la suppression de son override', () => {
    const defaultTemplate = getDefaultTemplateByCategory('thank_you', 'fr');
    expect(defaultTemplate).toBeDefined();
    upsertMessageTemplate('fr', {
      ...defaultTemplate!,
      subject: 'Objet modifié',
    });

    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
      />
    );

    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Objet modifié'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));

    const restored = loadMessageTemplates('fr').find(
      (template) => template.id === defaultTemplate!.id
    );
    expect(restored?.subject).toBe(defaultTemplate!.subject);
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Merci pour notre échange — Lead React'
    );
  });

  it('réinitialise les modèles par défaut, supprime personnalisés et overrides, et notifie', () => {
    const custom = createCustomMessageTemplate();
    custom.name = 'Temporaire';
    custom.body = 'Corps';
    upsertMessageTemplate('fr', custom);
    const defaultTemplate = getDefaultTemplateByCategory('thank_you', 'fr')!;
    upsertMessageTemplate('fr', { ...defaultTemplate, subject: 'Objet modifié' });

    const pushToast = vi.fn((input: ToastInput) => input.id ?? 'toast-1');
    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
        pushToast={pushToast}
      />
    );

    expect(screen.getByText('6 modèle(s)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser les modèles' }));

    expect(loadMessageTemplates('fr')).toHaveLength(5);
    expect(screen.getByText('5 modèle(s)')).toBeInTheDocument();
    expect(screen.queryByText('Temporaire')).toBeNull();
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Merci pour notre échange — Lead React'
    );
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Modèles par défaut restaurés.',
        variant: 'success',
      })
    );
  });
});

describe('Tracker/MessageLibraryView — anglais', () => {
  it('rend tous les libellés en anglais et masque le sélecteur de contact sans contacts', () => {
    const englishResume: ResumeData = {
      ...initialResumeState,
      language: 'en',
      personalInfo: { ...initialResumeState.personalInfo, fullName: 'Alice Martin' },
    };
    render(
      <MessageLibraryView
        applications={[]}
        activeResumeData={englishResume}
        language="en"
      />
    );

    expect(screen.getByRole('heading', { name: 'Message library' })).toBeInTheDocument();
    expect(screen.getByText('5 template(s)')).toBeInTheDocument();
    expect(screen.getAllByText('Default')).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'New template' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset defaults' })).toBeInTheDocument();
    expect(screen.getByLabelText('Personalize for application')).toBeInTheDocument();
    expect(screen.queryByLabelText('Contact')).toBeNull();
    expect(screen.getByTestId('message-template-default-thank-you')).toHaveTextContent(
      'Post-interview thank you'
    );
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Thank you for our conversation — this role'
    );
    const body = screen.getByTestId('message-preview-body');
    expect(body).toHaveTextContent('Alice Martin');
    expect(body).toHaveTextContent('your company');
    expect(body).not.toHaveTextContent('{{');
    expect(screen.getByRole('button', { name: 'Copy message' })).toBeInTheDocument();
  });
});

describe('Tracker/MessageLibraryView — US-F67 préremplissage CRM & entretiens', () => {
  it('auto-sélectionne le contact lié par linkedApplicationId, affiche le badge et le retire après modification manuelle', () => {
    const crmContacts = [
      {
        id: 'c-1',
        name: 'Claire Martin',
        role: 'Recruteuse',
        company: 'Doctolib',
        linkedApplicationId: 'app-1',
      },
      {
        id: 'c-2',
        name: 'Paul Bernard',
        role: 'CTO',
        company: 'alan',
      },
    ];

    render(
      <MessageLibraryView
        applications={applications}
        activeResumeData={resumeData}
        language="fr"
        contacts={crmContacts}
      />
    );

    expect(screen.getByLabelText('Contact')).toHaveValue('c-1');
    expect(screen.getByTestId('linked-contact-badge')).toHaveTextContent(
      'Lié depuis le CRM'
    );
    expect(screen.getByTestId('message-preview-body')).toHaveTextContent(
      'Bonjour Claire Martin'
    );

    // Changement vers app-2 : repli par nom d'entreprise insensible à la casse
    fireEvent.change(screen.getByLabelText('Personnaliser pour une candidature'), {
      target: { value: 'app-2' },
    });
    expect(screen.getByLabelText('Contact')).toHaveValue('c-2');
    expect(screen.getByTestId('linked-contact-badge')).toBeInTheDocument();
    expect(screen.getByTestId('message-preview-body')).toHaveTextContent(
      'Bonjour Paul Bernard'
    );

    // Modification manuelle du contact -> masque le badge auto-lié
    fireEvent.change(screen.getByLabelText('Contact'), {
      target: { value: 'c-1' },
    });
    expect(screen.getByLabelText('Contact')).toHaveValue('c-1');
    expect(screen.queryByTestId('linked-contact-badge')).toBeNull();
  });

  it('affiche le sélecteur d’étape d’entretien, met à jour l’aperçu et ne laisse aucun crochet', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00'));

    const appsWithSteps: JobApplication[] = [
      {
        id: 'app-steps',
        companyName: 'Doctolib',
        roleTitle: 'Staff Engineer',
        jobDescription: '',
        appliedDate: '2026-11-15',
        status: 'interviewing',
        interviewSteps: [
          {
            id: 'step-hr',
            title: 'Entretien RH',
            date: '2026-12-01',
            status: 'completed',
            notes: '',
          },
          {
            id: 'step-tech',
            title: 'Entretien technique',
            date: '2026-12-14',
            status: 'pending',
            notes: '',
          },
        ],
      },
      {
        id: 'app-empty',
        companyName: 'Qonto',
        roleTitle: 'Frontend Lead',
        jobDescription: '',
        appliedDate: '2026-12-02',
        status: 'applied',
        interviewSteps: [],
      },
    ];

    const custom = createCustomMessageTemplate();
    custom.name = 'Merci daté';
    custom.subject = 'Suite à {{interviewStepTitle}}';
    custom.body =
      'Bonjour {{contactName}} ({{contactRole}}), merci pour {{interviewStepTitle}} le {{interviewDate}}.';
    upsertMessageTemplate('fr', custom);

    render(
      <MessageLibraryView
        applications={appsWithSteps}
        activeResumeData={resumeData}
        language="fr"
        contacts={[
          {
            id: 'c-1',
            name: 'Claire Martin',
            role: 'Engineering Manager',
            linkedApplicationId: 'app-steps',
          },
        ]}
      />
    );

    // Étape pertinente pré-sélectionnée (pending à venir)
    expect(screen.getByLabelText("Étape d'entretien")).toHaveValue('step-tech');
    expect(screen.getByTestId('message-preview-body')).toHaveTextContent(
      'Entretien technique'
    );

    // Bascule sur le modèle personnalisé pour vérifier {{interviewDate}} + {{contactRole}}
    fireEvent.click(screen.getByTestId(`message-template-${custom.id}`));
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Suite à Entretien technique'
    );
    expect(screen.getByTestId('message-preview-body')).toHaveTextContent(
      'Bonjour Claire Martin (Engineering Manager), merci pour Entretien technique le 2026-12-14.'
    );

    // Sélection manuelle d'une autre étape
    fireEvent.change(screen.getByLabelText("Étape d'entretien"), {
      target: { value: 'step-hr' },
    });
    expect(screen.getByTestId('message-preview-subject')).toHaveTextContent(
      'Suite à Entretien RH'
    );
    expect(screen.getByTestId('message-preview-body')).toHaveTextContent('2026-12-01');

    // Aucune étape spécifique -> repli naturel sans crochets
    fireEvent.change(screen.getByLabelText("Étape d'entretien"), {
      target: { value: '' },
    });
    const subjectText = screen.getByTestId('message-preview-subject').textContent ?? '';
    const bodyText = screen.getByTestId('message-preview-body').textContent ?? '';
    expect(subjectText).toContain('notre entretien');
    expect(bodyText).not.toContain('[');
    expect(bodyText).not.toContain(']');
    expect(subjectText).not.toContain('[');
    expect(subjectText).not.toContain(']');

    // Changement vers une candidature sans étapes -> masque le sélecteur d'étape
    fireEvent.change(screen.getByLabelText('Personnaliser pour une candidature'), {
      target: { value: 'app-empty' },
    });
    expect(screen.queryByLabelText("Étape d'entretien")).toBeNull();

    vi.useRealTimers();
  });
});
