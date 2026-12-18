// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmptyState } from '../Common/EmptyState';
import { ErrorState } from '../Common/ErrorState';

afterEach(() => {
  cleanup();
});

describe('Common/EmptyState', () => {
  it('rend le titre, la description et déclenche le CTA au clic', () => {
    const onAction = vi.fn();
    const onSecondary = vi.fn();

    render(
      <EmptyState
        title="Aucune candidature enregistrée"
        description="Centralisez vos candidatures pour suivre chaque étape."
        action={{ label: 'Nouvelle Candidature', onClick: onAction }}
        secondaryAction={{ label: 'Importer', onClick: onSecondary }}
      />
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aucune candidature enregistrée' })).toBeInTheDocument();
    expect(
      screen.getByText('Centralisez vos candidatures pour suivre chaque étape.')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle Candidature' }));
    fireEvent.click(screen.getByRole('button', { name: 'Importer' }));

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onSecondary).toHaveBeenCalledTimes(1);
  });

  it('utilise les libellés i18n par défaut en anglais', () => {
    render(<EmptyState lang="en" />);

    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeInTheDocument();
    expect(screen.getByText('Get started by adding your first item.')).toBeInTheDocument();
  });

  it("n'affiche aucun bouton lorsqu'aucune action n'est fournie", () => {
    render(<EmptyState title="Vide" description="Rien à afficher" />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Common/ErrorState', () => {
  it('rend le préréglage réseau et déclenche réessayer, action et fermeture', () => {
    const onRetry = vi.fn();
    const onAction = vi.fn();
    const onDismiss = vi.fn();

    render(
      <ErrorState
        preset="network"
        lang="fr"
        onRetry={onRetry}
        action={{ label: 'Ouvrir les paramètres', onClick: onAction }}
        onDismiss={onDismiss}
      />
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Connexion indisponible');
    expect(alert).toHaveTextContent('Impossible de joindre le serveur');

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir les paramètres' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('priorise un titre et une description personnalisés sur le préréglage', () => {
    render(
      <ErrorState
        preset="quota"
        lang="fr"
        title="Limite atteinte"
        description="Réessayez dans quelques minutes."
      />
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Limite atteinte');
    expect(alert).toHaveTextContent('Réessayez dans quelques minutes.');
    expect(alert).not.toHaveTextContent('Quota API atteint');
  });

  it('affiche le préréglage par défaut en anglais sans actions optionnelles', () => {
    render(<ErrorState lang="en" />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
