// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Toast, { ToastContainer } from '../Common/Toast';
import { ToastProvider, useScopedToast } from '../Common/ToastContext';
import type { ToastItem } from '../../utils/toastQueue';

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('Common/Toast — affichage, annulation et auto-fermeture', () => {
  it('affiche le message et déclenche onUndo puis onDismiss au clic sur « Annuler »', () => {
    const onUndo = vi.fn();
    const onDismiss = vi.fn();
    const toast: ToastItem = {
      id: 'toast-undo',
      message: 'Expérience supprimée',
      description: 'Vous pouvez annuler cette action.',
      variant: 'success',
      onUndo,
    };

    render(<Toast toast={toast} onDismiss={onDismiss} lang="fr" />);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Expérience supprimée');
    expect(status).toHaveTextContent('Vous pouvez annuler cette action.');

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledWith('toast-undo');
  });

  it('expose un rôle alert pour les variantes erreur et avertissement', () => {
    const { rerender } = render(
      <Toast
        toast={{ id: 'toast-error', message: 'Échec de la synchronisation', variant: 'error', durationMs: 0 }}
        onDismiss={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Échec de la synchronisation');

    rerender(
      <Toast
        toast={{ id: 'toast-warning', message: 'Clé API manquante', variant: 'warning', durationMs: 0 }}
        onDismiss={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Clé API manquante');
  });

  it("s'auto-ferme après la durée configurée et exécute onCommit", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const onCommit = vi.fn();

    render(
      <Toast
        toast={{ id: 'toast-auto', message: 'Sauvegarde en cours', durationMs: 1200, onCommit }}
        onDismiss={onDismiss}
      />
    );

    act(() => {
      vi.advanceTimersByTime(1199);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledWith('toast-auto');
  });

  it("déclenche l'action secondaire puis ferme le toast", () => {
    const onAction = vi.fn();
    const onDismiss = vi.fn();

    render(
      <Toast
        toast={{
          id: 'toast-action',
          message: 'CV importé',
          durationMs: 0,
          action: { label: 'Matching ATS', onClick: onAction },
        }}
        onDismiss={onDismiss}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Matching ATS' }));

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledWith('toast-action');
  });

  it('ferme le toast au clic sur la croix sans annuler', () => {
    const onUndo = vi.fn();
    const onDismiss = vi.fn();

    render(
      <Toast
        toast={{ id: 'toast-close', message: 'Notification', onUndo }}
        onDismiss={onDismiss}
        lang="fr"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Fermer la notification' }));

    expect(onDismiss).toHaveBeenCalledWith('toast-close');
    expect(onUndo).not.toHaveBeenCalled();
  });
});

describe('ToastContainer et ToastProvider', () => {
  it('ToastContainer ne rend rien quand la file est vide', () => {
    const { container } = render(<ToastContainer toasts={[]} onDismiss={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('ToastProvider pousse un toast réversible et le retire après « Annuler »', () => {
    const onUndo = vi.fn();

    function Consumer() {
      const { pushToast } = useScopedToast();
      return (
        <button
          type="button"
          onClick={() => pushToast({ message: 'CV importé avec succès', onUndo })}
        >
          Déclencher un toast
        </button>
      );
    }

    render(
      <ToastProvider language="fr">
        <Consumer />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Déclencher un toast' }));
    expect(screen.getByRole('status')).toHaveTextContent('CV importé avec succès');

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
