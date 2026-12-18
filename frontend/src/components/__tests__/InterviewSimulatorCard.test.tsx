// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InterviewSimulatorCard from '../Tracker/detail/InterviewSimulatorCard';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import {
  buildSimulatorSessionKey,
  loadSimulatorSession,
} from '../../utils/interviewSimulator';

vi.mock('../../utils/aiFeatureClient', () => ({
  callFeatureLlm: vi.fn(() => Promise.reject(new Error('AI unavailable in tests'))),
}));

const createMemoryStorage = (): Storage => {
  let store: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(store).length;
    },
    clear() {
      store = {};
    },
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    key(index: number) {
      return Object.keys(store)[index] ?? null;
    },
    removeItem(key: string) {
      delete store[key];
    },
    setItem(key: string, value: string) {
      store[key] = String(value);
    },
  };
};

const testStorage = createMemoryStorage();
try {
  Object.defineProperty(globalThis, 'localStorage', {
    value: testStorage,
    configurable: true,
    writable: true,
  });
} catch {
  // Ignore environments where localStorage is not configurable.
}
try {
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', {
      value: testStorage,
      configurable: true,
      writable: true,
    });
  }
} catch {
  // Ignore environments where window.localStorage is not configurable.
}

const resumeData: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  personalInfo: {
    ...initialResumeState.personalInfo,
    fullName: 'Camille Martin',
    jobTitle: 'Développeuse Full Stack',
  },
  skills: [
    { id: 'sk-1', name: 'React' },
    { id: 'sk-2', name: 'TypeScript' },
  ],
  experience: [
    {
      id: 'exp-1',
      company: 'Acme Tech',
      role: 'Développeuse Full Stack',
      startDate: '2021',
      endDate: 'Present',
      current: true,
      description: 'Développement d’une plateforme React et TypeScript.',
    },
  ],
};

const baseProps = {
  applicationId: 'app-simulator',
  stepId: 'step-technique',
  stepTitle: 'Entretien technique',
  companyName: 'NovaTech',
  roleTitle: 'Développeuse Full Stack',
  jobDescription:
    'Nous recherchons un profil React et TypeScript maîtrisant Docker et PostgreSQL.',
  resumeData,
  language: 'fr' as const,
};

const completeAnswer =
  "Lorsque j'étais développeuse chez Acme Tech, mon objectif était de réduire les délais de livraison. J'ai conçu une nouvelle architecture React, coordonné l'équipe et mis en place des tests. Résultat : nous avons réduit les délais de 30%.";

beforeEach(() => {
  testStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

const generateLocalQuestions = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Générer les questions' }));
  await screen.findByText(/Question 1\/\d+/);
};

describe('InterviewSimulatorCard', () => {
  it('renders the empty state and generates local questions after clicking the CTA', async () => {
    render(<InterviewSimulatorCard {...baseProps} />);

    expect(screen.getByText("Simulateur d'entretien interactif")).toBeInTheDocument();
    expect(screen.getByText('Aucune question pour le moment')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Générer les questions' })
    ).toBeInTheDocument();

    await generateLocalQuestions();

    expect(screen.getByText('Questions locales')).toBeInTheDocument();
    expect(
      screen.getByText(
        "IA indisponible : les questions ont été générées localement depuis les mots-clés de l'offre."
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/Pourquoi souhaitez-vous rejoindre NovaTech/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText(/0 réponse\(s\) sur \d+/)).toBeInTheDocument();
  });

  it('requires a non-empty answer, then evaluates it and displays STAR feedback', async () => {
    const pushToast = vi.fn(() => 'toast-1');
    render(<InterviewSimulatorCard {...baseProps} pushToast={pushToast} />);
    await generateLocalQuestions();

    fireEvent.click(screen.getByRole('button', { name: 'Évaluer ma réponse' }));
    expect(
      await screen.findByText('Saisissez ou dictez une réponse avant de valider.')
    ).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText(/Rédigez votre réponse avec la méthode STAR/);
    fireEvent.change(textarea, { target: { value: completeAnswer } });
    fireEvent.click(screen.getByRole('button', { name: 'Évaluer ma réponse' }));

    expect(await screen.findByText('Feedback STAR')).toBeInTheDocument();
    expect(screen.getByText('Score : 4/4')).toBeInTheDocument();
    expect(screen.getByText('Points forts')).toBeInTheDocument();
    expect(screen.getByText('Suggestions')).toBeInTheDocument();
    expect(screen.getByText('Situation')).toBeInTheDocument();
    expect(screen.getByText('Tâche')).toBeInTheDocument();
    expect(screen.getByText('Action')).toBeInTheDocument();
    expect(screen.getByText('Résultat')).toBeInTheDocument();
    expect(screen.getByText(/1 réponse\(s\) sur \d+/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');

    expect(pushToast).toHaveBeenCalledWith({
      message: 'Progression du simulateur enregistrée localement.',
      variant: 'success',
    });

    const key = buildSimulatorSessionKey(baseProps.applicationId, baseProps.stepId);
    const stored = loadSimulatorSession(key);
    expect(stored?.answers['sim-q-1']).toBe(completeAnswer);
    expect(stored?.feedbacks['sim-q-1']?.score).toBe(4);
  });

  it('restores the persisted session, answer and feedback on remount', async () => {
    const firstRender = render(<InterviewSimulatorCard {...baseProps} />);
    await generateLocalQuestions();

    fireEvent.change(screen.getByPlaceholderText(/Rédigez votre réponse avec la méthode STAR/), {
      target: { value: completeAnswer },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Évaluer ma réponse' }));
    await screen.findByText('Score : 4/4');

    firstRender.unmount();

    render(<InterviewSimulatorCard {...baseProps} />);

    expect(screen.queryByText('Aucune question pour le moment')).not.toBeInTheDocument();
    expect(screen.getByText(/Question 1\/\d+/)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Rédigez votre réponse avec la méthode STAR/)).toHaveValue(
      completeAnswer
    );
    expect(screen.getByText('Feedback STAR')).toBeInTheDocument();
    expect(screen.getByText('Score : 4/4')).toBeInTheDocument();
  });

  it('clears the session and returns to the empty state', async () => {
    render(<InterviewSimulatorCard {...baseProps} />);
    await generateLocalQuestions();

    fireEvent.click(screen.getByRole('button', { name: 'Effacer la session' }));

    expect(await screen.findByText('Aucune question pour le moment')).toBeInTheDocument();
    const key = buildSimulatorSessionKey(baseProps.applicationId, baseProps.stepId);
    expect(loadSimulatorSession(key)).toBeNull();
  });

  it('restarts the session by resetting answers and progress while keeping questions', async () => {
    render(<InterviewSimulatorCard {...baseProps} />);
    await generateLocalQuestions();

    fireEvent.change(screen.getByPlaceholderText(/Rédigez votre réponse avec la méthode STAR/), {
      target: { value: completeAnswer },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Évaluer ma réponse' }));
    await screen.findByText('Score : 4/4');

    fireEvent.click(screen.getByRole('button', { name: 'Recommencer la session' }));

    await waitFor(() => {
      expect(screen.getByText(/0 réponse\(s\) sur \d+/)).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText(/Rédigez votre réponse avec la méthode STAR/)).toHaveValue(
      ''
    );
    expect(screen.queryByText('Feedback STAR')).not.toBeInTheDocument();
  });

  it('disables voice dictation with an explicit message when SpeechRecognition is unsupported', async () => {
    render(<InterviewSimulatorCard {...baseProps} />);
    await generateLocalQuestions();

    const dictationButton = screen.getByRole('button', { name: 'Dicter la réponse' });
    expect(dictationButton).toBeDisabled();
    expect(
      screen.getByText(
        "La dictée vocale n'est pas prise en charge par ce navigateur. Vous pouvez saisir votre réponse."
      )
    ).toBeInTheDocument();
  });
});
