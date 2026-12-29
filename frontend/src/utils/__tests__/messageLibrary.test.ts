// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoResumeState as initialResumeState } from '../../types/resume';
import type { InterviewStep, JobApplication } from '../../types/tracker';
import {
  buildMessageContextFromApplication,
  buildMessageFromTemplate,
  createCustomMessageTemplate,
  deleteMessageTemplate,
  findLinkedContactForApplication,
  formatMessageForClipboard,
  getDefaultMessageTemplates,
  getDefaultTemplateByCategory,
  getMessageCategoryLabel,
  getMessageLibraryStorageKey,
  loadMessageTemplates,
  resetMessageTemplates,
  saveMessageTemplates,
  selectRelevantInterviewStep,
  upsertMessageTemplate,
  type MessageBuildContext,
  type MessageContactOption,
  type MessageTemplateCategory,
} from '../messageLibrary';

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

const CATEGORY_LABELS = {
  categoryThankYou: 'Thank you',
  categoryFollowUp: 'Follow-up',
  categoryAcceptance: 'Acceptance',
  categoryRefusal: 'Refusal',
  categoryNegotiation: 'Negotiation',
  categoryCustom: 'Custom custom',
};

function expectNoPlaceholders(text: string) {
  expect(text).not.toContain('[');
  expect(text).not.toContain(']');
  expect(text).not.toContain('{{');
  expect(text).not.toContain('}}');
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('messageLibrary — modèles par défaut bilingues', () => {
  it.each(['fr', 'en'] as const)(
    'fournit les 5 modèles par défaut %s prêts à l’emploi',
    (language) => {
      const templates = getDefaultMessageTemplates(language);

      expect(templates).toHaveLength(5);
      expect(templates.every((template) => template.isDefault)).toBe(true);
      expect(new Set(templates.map((template) => template.category))).toEqual(
        new Set(['thank_you', 'follow_up', 'acceptance', 'refusal', 'negotiation'])
      );

      const context: MessageBuildContext = {
        candidateName: 'Alice Martin',
        companyName: 'Doctolib',
        roleTitle: 'Lead React',
        contactName: 'Marie Dupont',
        interviewDate: '2026-12-10',
        startDate: '2027-01-05',
        salary: '70000',
        language,
      };

      for (const template of templates) {
        const built = buildMessageFromTemplate(template, context);
        expect(built.subject.trim().length).toBeGreaterThan(0);
        expect(built.body.trim().length).toBeGreaterThan(0);
        expectNoPlaceholders(built.subject);
        expectNoPlaceholders(built.body);
        expect(built.body).toContain('Alice Martin');
        expect(built.body).toContain('Doctolib');
        expect(built.body).toContain('Lead React');
        expect(built.body).toContain('Marie Dupont');
      }
    }
  );

  it.each(['fr', 'en'] as const)(
    'utilise des libellés naturels sans placeholder quand le contexte est incomplet (%s)',
    (language) => {
      for (const template of getDefaultMessageTemplates(language)) {
        const built = buildMessageFromTemplate(template, { language });
        expectNoPlaceholders(built.subject);
        expectNoPlaceholders(built.body);
        expect(built.subject.trim().length).toBeGreaterThan(0);
        expect(built.body.trim().length).toBeGreaterThan(0);
      }
    }
  );

  it('getDefaultTemplateByCategory retrouve un modèle par catégorie et ignore custom', () => {
    const thankYou = getDefaultTemplateByCategory('thank_you', 'fr');
    expect(thankYou).toBeDefined();
    expect(thankYou?.category).toBe('thank_you');
    expect(getDefaultTemplateByCategory('thank_you', 'en')?.name).toBe(
      'Post-interview thank you'
    );
    expect(getDefaultTemplateByCategory('custom', 'fr')).toBeUndefined();
  });
});

describe('messageLibrary — construction des messages', () => {
  it('buildMessageFromTemplate remplace tous les jetons connus', () => {
    const built = buildMessageFromTemplate(
      {
        subject: '{{roleTitle}} — {{companyName}}',
        body:
          'Bonjour {{contactName}},\n\nJe suis {{candidateName}}. Entretien le {{interviewDate}}, début le {{startDate}}, salaire {{salary}}.',
      },
      {
        candidateName: 'Alice Martin',
        companyName: 'Doctolib',
        roleTitle: 'Lead React',
        contactName: 'Marie Dupont',
        interviewDate: '2026-12-10',
        startDate: '2027-01-05',
        salary: '70 000 €',
        language: 'fr',
      }
    );

    expect(built.subject).toBe('Lead React — Doctolib');
    expect(built.body).toBe(
      'Bonjour Marie Dupont,\n\nJe suis Alice Martin. Entretien le 2026-12-10, début le 2027-01-05, salaire 70 000 €.'
    );
  });

  it('utilise des fallbacks naturels et supprime les jetons inconnus', () => {
    const built = buildMessageFromTemplate(
      {
        subject: 'Candidature {{roleTitle}}',
        body: 'Bonjour {{contactName}}, je suis {{candidateName}} chez {{companyName}}. {{jetonInconnu}}',
      },
      { language: 'fr' }
    );

    expect(built.subject).toBe('Candidature ce poste');
    expect(built.body).toContain('Bonjour Madame, Monsieur');
    expect(built.body).toContain('Candidat');
    expect(built.body).toContain('votre entreprise');
    expectNoPlaceholders(built.subject);
    expectNoPlaceholders(built.body);
  });

  it('buildMessageContextFromApplication reprend les données réelles de la candidature et du CV', () => {
    const application: JobApplication = {
      id: 'app-1',
      companyName: 'Alan',
      roleTitle: 'Frontend Engineer',
      jobDescription: '',
      appliedDate: '2026-11-20',
      lastContactDate: '2026-12-01',
      status: 'interviewing',
      salaryOffer: 55000,
      interviewSteps: [],
    };
    const resume = {
      ...initialResumeState,
      personalInfo: { ...initialResumeState.personalInfo, fullName: 'Alice Martin' },
      targetJobTitle: 'Senior Frontend',
    };

    const context = buildMessageContextFromApplication(application, resume, 'fr', {
      contactName: 'Marie Dupont',
    });

    expect(context).toMatchObject({
      candidateName: 'Alice Martin',
      companyName: 'Alan',
      roleTitle: 'Frontend Engineer',
      interviewDate: '2026-12-01',
      salary: '55000',
      contactName: 'Marie Dupont',
      language: 'fr',
    });
  });

  it('buildMessageContextFromApplication gère les fallbacks poste, date, TJM et absence de candidature', () => {
    const application: JobApplication = {
      id: 'app-2',
      companyName: 'Doctolib',
      roleTitle: '',
      jobDescription: '',
      appliedDate: '2026-11-20',
      status: 'applied',
      tjmOffer: 650,
      interviewSteps: [],
    };
    const resume = {
      ...initialResumeState,
      personalInfo: { ...initialResumeState.personalInfo, fullName: 'Alice Martin' },
      targetJobTitle: 'Architecte logiciel',
    };

    const context = buildMessageContextFromApplication(application, resume, 'en');
    expect(context.roleTitle).toBe('Architecte logiciel');
    expect(context.interviewDate).toBe('2026-11-20');
    expect(context.salary).toBe('650');
    expect(context.contactName).toBeUndefined();

    const emptyContext = buildMessageContextFromApplication(null, resume, 'en');
    expect(emptyContext.companyName).toBeUndefined();
    expect(emptyContext.candidateName).toBe('Alice Martin');
  });

  it('formatMessageForClipboard assemble objet et corps sans espaces superflus', () => {
    expect(
      formatMessageForClipboard({ subject: '  Objet  ', body: '  Corps du message  ' })
    ).toBe('Objet\n\nCorps du message');
    expect(formatMessageForClipboard({ subject: '   ', body: ' Corps seul ' })).toBe(
      'Corps seul'
    );
  });

  it('getMessageCategoryLabel retourne le libellé de chaque catégorie', () => {
    const expected: Record<MessageTemplateCategory, string> = {
      thank_you: 'Thank you',
      follow_up: 'Follow-up',
      acceptance: 'Acceptance',
      refusal: 'Refusal',
      negotiation: 'Negotiation',
      custom: 'Custom custom',
    };

    for (const [category, label] of Object.entries(expected)) {
      expect(
        getMessageCategoryLabel(category as MessageTemplateCategory, CATEGORY_LABELS)
      ).toBe(label);
    }
  });
});

describe('messageLibrary — persistance localStorage', () => {
  it('charge les modèles par défaut sans données stockées', () => {
    const templates = loadMessageTemplates('fr');
    expect(templates).toHaveLength(5);
    expect(templates[0].isDefault).toBe(true);
  });

  it('persiste un modèle personnalisé via upsert puis le supprime via delete', () => {
    const custom = createCustomMessageTemplate();
    custom.name = 'Mon suivi';
    custom.subject = 'Suivi de candidature';
    custom.body = 'Bonjour {{contactName}}, une relance.';

    const afterUpsert = upsertMessageTemplate('fr', custom);
    expect(afterUpsert).toHaveLength(6);

    const stored = localStorage.getItem(getMessageLibraryStorageKey('fr'));
    expect(stored).toContain('Mon suivi');

    const loaded = loadMessageTemplates('fr');
    expect(loaded.find((template) => template.id === custom.id)).toMatchObject({
      name: 'Mon suivi',
      category: 'custom',
      isDefault: false,
      subject: 'Suivi de candidature',
    });

    const afterDelete = deleteMessageTemplate('fr', custom.id);
    expect(afterDelete.find((template) => template.id === custom.id)).toBeUndefined();
    expect(loadMessageTemplates('fr')).toHaveLength(5);
  });

  it('conserve l’override d’un modèle par défaut et restaure le défaut à la suppression', () => {
    const defaultTemplate = getDefaultTemplateByCategory('thank_you', 'fr');
    expect(defaultTemplate).toBeDefined();

    const override = {
      ...defaultTemplate!,
      subject: 'Objet personnalisé',
      body: 'Corps personnalisé',
    };
    upsertMessageTemplate('fr', override);

    const loaded = loadMessageTemplates('fr').find(
      (template) => template.id === defaultTemplate!.id
    );
    expect(loaded).toMatchObject({
      subject: 'Objet personnalisé',
      body: 'Corps personnalisé',
      isDefault: true,
    });

    const afterDelete = deleteMessageTemplate('fr', defaultTemplate!.id);
    const restored = afterDelete.find(
      (template) => template.id === defaultTemplate!.id
    );
    expect(restored).toMatchObject({
      subject: defaultTemplate!.subject,
      body: defaultTemplate!.body,
      isDefault: true,
    });
  });

  it('saveMessageTemplates enregistre la liste fournie et resetMessageTemplates la purge', () => {
    const custom = createCustomMessageTemplate();
    custom.name = 'Persisté';
    custom.body = 'Corps';

    expect(saveMessageTemplates('en', [custom])).toBe(true);
    expect(localStorage.getItem(getMessageLibraryStorageKey('en'))).toContain('Persisté');
    expect(loadMessageTemplates('en').find((template) => template.id === custom.id)).toBeDefined();

    resetMessageTemplates('en');
    expect(localStorage.getItem(getMessageLibraryStorageKey('en'))).toBeNull();
    const reloaded = loadMessageTemplates('en');
    expect(reloaded).toHaveLength(5);
    expect(reloaded.find((template) => template.id === custom.id)).toBeUndefined();
  });

  it('resetMessageTemplates supprime aussi les overrides de modèles par défaut', () => {
    const defaultTemplate = getDefaultTemplateByCategory('follow_up', 'fr');
    expect(defaultTemplate).toBeDefined();
    upsertMessageTemplate('fr', {
      ...defaultTemplate!,
      body: 'Corps modifié',
    });

    resetMessageTemplates('fr');

    const restored = loadMessageTemplates('fr').find(
      (template) => template.id === defaultTemplate!.id
    );
    expect(restored?.body).toBe(defaultTemplate!.body);
    expect(loadMessageTemplates('fr')).toHaveLength(5);
  });

  it('tolère un localStorage corrompu et revient aux modèles par défaut', () => {
    localStorage.setItem(getMessageLibraryStorageKey('fr'), '{not-json');
    const templates = loadMessageTemplates('fr');
    expect(templates).toHaveLength(5);
  });
});

function makeApp(overrides: Partial<JobApplication> = {}): JobApplication {
  return {
    id: 'app-1',
    companyName: 'Doctolib',
    roleTitle: 'Lead React',
    jobDescription: '',
    appliedDate: '2026-11-01',
    status: 'interviewing',
    interviewSteps: [],
    ...overrides,
  };
}

function makeStep(overrides: Partial<InterviewStep> = {}): InterviewStep {
  return {
    id: 'step-1',
    title: 'Entretien RH',
    status: 'pending',
    notes: '',
    ...overrides,
  };
}

describe('messageLibrary — US-F67 préremplissage CRM & entretiens', () => {
  it('selectRelevantInterviewStep applique les priorités pending à venir, pending passée, sans date, completed et repli', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00'));

    expect(selectRelevantInterviewStep(null)).toBeNull();
    expect(selectRelevantInterviewStep(undefined)).toBeNull();
    expect(selectRelevantInterviewStep(makeApp({ interviewSteps: [] }))).toBeNull();

    // 1a. Prochaine étape pending à venir (la plus proche)
    const upcomingApp = makeApp({
      interviewSteps: [
        makeStep({ id: 'past', status: 'pending', date: '2026-12-01' }),
        makeStep({ id: 'later', status: 'pending', date: '2026-12-20' }),
        makeStep({ id: 'soonest', status: 'pending', date: '2026-12-12' }),
        makeStep({ id: 'undated', status: 'pending', date: undefined }),
        makeStep({ id: 'done', status: 'completed', date: '2026-11-28' }),
      ],
    });
    expect(selectRelevantInterviewStep(upcomingApp)?.id).toBe('soonest');

    // 1b. Toutes les étapes pending datées sont passées -> la plus récente
    const pastPendingApp = makeApp({
      interviewSteps: [
        makeStep({ id: 'old', status: 'pending', date: '2026-11-15' }),
        makeStep({ id: 'recent', status: 'pending', date: '2026-12-05' }),
        makeStep({ id: 'undated', status: 'pending' }),
      ],
    });
    expect(selectRelevantInterviewStep(pastPendingApp)?.id).toBe('recent');

    // 2. Pending sans date -> la dernière
    const undatedPendingApp = makeApp({
      interviewSteps: [
        makeStep({ id: 'p1', status: 'pending' }),
        makeStep({ id: 'p2', status: 'pending' }),
        makeStep({ id: 'c1', status: 'completed', date: '2026-12-01' }),
      ],
    });
    expect(selectRelevantInterviewStep(undatedPendingApp)?.id).toBe('p2');

    // 3a. Completed datée -> la plus récente avec date
    const completedDatedApp = makeApp({
      interviewSteps: [
        makeStep({ id: 'c1', status: 'completed', date: '2026-12-08' }),
        makeStep({ id: 'c2', status: 'completed', date: '2026-11-25' }),
        makeStep({ id: 'c3', status: 'completed' }),
      ],
    });
    expect(selectRelevantInterviewStep(completedDatedApp)?.id).toBe('c1');

    // 3b. Completed sans date -> la dernière completed
    const completedUndatedApp = makeApp({
      interviewSteps: [
        makeStep({ id: 'c1', status: 'completed' }),
        makeStep({ id: 'c2', status: 'completed' }),
        makeStep({ id: 'f1', status: 'failed' }),
      ],
    });
    expect(selectRelevantInterviewStep(completedUndatedApp)?.id).toBe('c2');

    // 4. Aucune étape pending/completed -> première étape
    const fallbackApp = makeApp({
      interviewSteps: [
        makeStep({ id: 'f1', status: 'failed' }),
        makeStep({ id: 'f2', status: 'failed' }),
      ],
    });
    expect(selectRelevantInterviewStep(fallbackApp)?.id).toBe('f1');
  });

  it('findLinkedContactForApplication priorise linkedApplicationId puis le nom d’entreprise insensible à la casse', () => {
    const contacts: MessageContactOption[] = [
      { id: 'c-company', name: 'Claire Martin', company: '  doctolib  ', role: 'HR' },
      { id: 'c-linked', name: 'Jean Dupont', company: 'Autre', linkedApplicationId: 'app-1', role: 'Tech Lead' },
      { id: 'c-empty', name: 'Sans entreprise', company: '   ' },
    ];

    expect(findLinkedContactForApplication(null, contacts)).toBeNull();
    expect(findLinkedContactForApplication(makeApp(), undefined)).toBeNull();
    expect(findLinkedContactForApplication(makeApp(), [])).toBeNull();

    // Priorité 1: linkedApplicationId
    expect(findLinkedContactForApplication(makeApp({ id: 'app-1' }), contacts)?.id).toBe(
      'c-linked'
    );

    // Priorité 2: entreprise insensible à la casse + trim
    expect(
      findLinkedContactForApplication(
        makeApp({ id: 'app-2', companyName: 'Doctolib' }),
        contacts
      )?.id
    ).toBe('c-company');

    // Entreprise vide -> aucun faux match
    expect(
      findLinkedContactForApplication(
        makeApp({ id: 'app-3', companyName: '   ' }),
        contacts
      )
    ).toBeNull();

    // Aucune correspondance
    expect(
      findLinkedContactForApplication(
        makeApp({ id: 'app-4', companyName: 'Qonto' }),
        contacts
      )
    ).toBeNull();
  });

  it('buildMessageContextFromApplication injecte interviewDate/interviewStepTitle depuis l’étape et respecte interviewStep: null', () => {
    const resume = {
      ...initialResumeState,
      personalInfo: { ...initialResumeState.personalInfo, fullName: 'Alice Martin' },
    };
    const app = makeApp({
      appliedDate: '2026-11-01',
      lastContactDate: '2026-11-10',
      interviewSteps: [
        makeStep({ id: 's1', title: 'Entretien technique', status: 'completed', date: '2026-12-02' }),
        makeStep({ id: 's2', title: 'Entretien final', status: 'pending', date: '2026-12-20' }),
      ],
    });

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00'));

    const autoContext = buildMessageContextFromApplication(app, resume, 'fr');
    expect(autoContext.interviewDate).toBe('2026-12-20');
    expect(autoContext.interviewStepTitle).toBe('Entretien final');

    const explicitStepContext = buildMessageContextFromApplication(app, resume, 'fr', {
      interviewStep: app.interviewSteps[0],
      contactRole: 'Engineering Manager',
    });
    expect(explicitStepContext.interviewDate).toBe('2026-12-02');
    expect(explicitStepContext.interviewStepTitle).toBe('Entretien technique');
    expect(explicitStepContext.contactRole).toBe('Engineering Manager');

    const clearedStepContext = buildMessageContextFromApplication(app, resume, 'fr', {
      interviewStep: null,
    });
    expect(clearedStepContext.interviewDate).toBe('2026-11-10');
    expect(clearedStepContext.interviewStepTitle).toBeUndefined();
  });

  it('buildMessageFromTemplate remplace {{interviewStepTitle}} et {{contactRole}} sans placeholder entre crochets', () => {
    const template = {
      subject: 'Merci suite à {{interviewStepTitle}}',
      body: 'Bonjour {{contactName}} {{contactRole}}, merci pour {{interviewStepTitle}} le {{interviewDate}}.',
    };

    const filled = buildMessageFromTemplate(template, {
      contactName: 'Marie Dupont',
      contactRole: 'Talent Acquisition',
      interviewStepTitle: 'Entretien technique',
      interviewDate: '2026-12-15',
      language: 'fr',
    });
    expect(filled.subject).toBe('Merci suite à Entretien technique');
    expect(filled.body).toBe(
      'Bonjour Marie Dupont Talent Acquisition, merci pour Entretien technique le 2026-12-15.'
    );
    expectNoPlaceholders(filled.subject);
    expectNoPlaceholders(filled.body);

    const sparseFr = buildMessageFromTemplate(template, { language: 'fr' });
    expect(sparseFr.subject).toBe('Merci suite à notre entretien');
    expect(sparseFr.body).toContain('notre entretien');
    expectNoPlaceholders(sparseFr.subject);
    expectNoPlaceholders(sparseFr.body);

    const sparseEn = buildMessageFromTemplate(template, { language: 'en' });
    expect(sparseEn.subject).toBe('Merci suite à our interview');
    expect(sparseEn.body).toContain('our interview');
    expectNoPlaceholders(sparseEn.subject);
    expectNoPlaceholders(sparseEn.body);
  });
});
