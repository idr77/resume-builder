// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CloudLoginPage from '../Auth/CloudLoginPage';
import { apiService } from '../../utils/apiService';

vi.mock('../../utils/apiService', () => ({
  apiService: {
    login: vi.fn(),
    signup: vi.fn(),
    validateResetToken: vi.fn(),
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
  },
}));

type LoginPageProps = React.ComponentProps<typeof CloudLoginPage>;

function renderLoginPage(overrides: Partial<LoginPageProps> = {}) {
  const props: LoginPageProps = {
    language: 'fr',
    onLanguageChange: vi.fn(),
    theme: 'light',
    onToggleTheme: vi.fn(),
    onLoginSuccess: vi.fn(),
    onContinueOffline: vi.fn(),
    ...overrides,
  };
  render(<CloudLoginPage {...props} />);
  return props;
}

function getSubmitButton(label: string): HTMLButtonElement {
  const button = screen
    .getAllByRole('button', { name: label })
    .find((candidate) => candidate.getAttribute('type') === 'submit');
  if (!button) {
    throw new Error(`Bouton de soumission introuvable : ${label}`);
  }
  return button as HTMLButtonElement;
}

beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.mocked(apiService.validateResetToken).mockResolvedValue({ valid: true });
  vi.mocked(apiService.login).mockResolvedValue({ token: 't', email: 'user@example.com', response: '' });
  vi.mocked(apiService.signup).mockResolvedValue({ token: 't', email: 'user@example.com', response: '' });
});

afterEach(() => {
  cleanup();
});

describe('Auth/CloudLoginPage — parcours de connexion Cloud', () => {
  it('affiche le mode connexion par défaut avec le titre et les onglets', () => {
    renderLoginPage();

    expect(screen.getByTestId('cloud-login-page')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Connexion à votre espace' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer un compte' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByLabelText('Adresse e-mail')).toBeInTheDocument();
    expect(screen.getByLabelText('Mot de passe')).toBeInTheDocument();
  });

  it('bascule entre connexion et inscription', () => {
    renderLoginPage();

    fireEvent.click(screen.getByRole('button', { name: 'Créer un compte' }));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Créer votre compte Cloud' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer un compte' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Se connecter' })[0]);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Connexion à votre espace' })
    ).toBeInTheDocument();
  });

  it('impose 8 caractères minimum à l’inscription sans appeler l’API', async () => {
    renderLoginPage();

    fireEvent.click(screen.getByRole('button', { name: 'Créer un compte' }));
    fireEvent.change(screen.getByLabelText('Adresse e-mail'), {
      target: { value: 'nouveau@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'court' },
    });
    fireEvent.submit(getSubmitButton('Créer mon compte').closest('form') as HTMLFormElement);

    expect(
      await screen.findByText('Le mot de passe doit contenir au moins 8 caractères.')
    ).toBeInTheDocument();
    expect(apiService.signup).not.toHaveBeenCalled();
  });

  it('affiche une erreur API pédagogique et propose de continuer hors-ligne', async () => {
    vi.mocked(apiService.login).mockRejectedValue(new Error('Identifiants invalides'));
    const props = renderLoginPage();

    fireEvent.change(screen.getByLabelText('Adresse e-mail'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'secret123' },
    });
    fireEvent.submit(getSubmitButton('Se connecter').closest('form') as HTMLFormElement);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Authentification requise');
    expect(alert).toHaveTextContent('Identifiants invalides');
    expect(props.onLoginSuccess).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continuer hors-ligne' }));
    expect(props.onContinueOffline).toHaveBeenCalledTimes(1);
  });

  it('appelle apiService.login et notifie le succès de connexion', async () => {
    const props = renderLoginPage();

    fireEvent.change(screen.getByLabelText('Adresse e-mail'), {
      target: { value: ' user@example.com ' },
    });
    fireEvent.change(screen.getByLabelText('Mot de passe'), {
      target: { value: 'secret123' },
    });
    fireEvent.submit(getSubmitButton('Se connecter').closest('form') as HTMLFormElement);

    await waitFor(() => expect(props.onLoginSuccess).toHaveBeenCalledTimes(1));
    expect(apiService.login).toHaveBeenCalledWith('user@example.com', 'secret123');
  });

  it('permet de continuer hors-ligne depuis le pied de page', () => {
    const props = renderLoginPage();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Continuer hors-ligne (Stockage navigateur uniquement)',
      })
    );

    expect(props.onContinueOffline).toHaveBeenCalledTimes(1);
    expect(props.onLoginSuccess).not.toHaveBeenCalled();
  });
});
