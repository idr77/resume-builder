// @vitest-environment jsdom
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Modal from '../Common/Modal';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('Common/Modal — comportement accessible', () => {
  it('expose un dialogue modal nommé par son titre', () => {
    render(
      <Modal isOpen onClose={vi.fn()} title="Paramètres du CV">
        <p>Contenu de la modale</p>
      </Modal>
    );

    const dialog = screen.getByRole('dialog', { name: 'Paramètres du CV' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('heading', { name: 'Paramètres du CV' })).toBeInTheDocument();
    expect(screen.getByText('Contenu de la modale')).toBeInTheDocument();
  });

  it("ne rend rien lorsque la modale est fermée", () => {
    render(
      <Modal isOpen={false} onClose={vi.fn()} title="Masquée">
        <p>Invisible</p>
      </Modal>
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Invisible')).not.toBeInTheDocument();
  });

  it('ferme la modale sur la touche Échap', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose} title="Fermeture clavier">
        <p>Corps</p>
      </Modal>
    );

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("respecte closeDisabled pour Échap et le clic sur le backdrop", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Modal isOpen onClose={onClose} title="Verrouillée" closeDisabled>
        <p>Corps</p>
      </Modal>
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    const backdrop = container.querySelector('[data-modal-backdrop="true"]') as HTMLElement;
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer la fenêtre' }));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('ferme la modale au clic sur le backdrop mais pas au clic dans le panneau', () => {
    const onClose = vi.fn();
    const { container } = render(
      <Modal isOpen onClose={onClose} title="Backdrop">
        <p>Corps</p>
      </Modal>
    );

    const dialog = screen.getByRole('dialog', { name: 'Backdrop' });
    fireEvent.mouseDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = container.querySelector('[data-modal-backdrop="true"]') as HTMLElement;
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ferme la modale via le bouton de fermeture accessible", () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen onClose={onClose} title="Croix">
        <p>Corps</p>
      </Modal>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Fermer la fenêtre' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("déplace le focus dans le dialogue puis le restaure sur le déclencheur à la fermeture", () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Ouvrir la modale
          </button>
          <Modal
            isOpen={open}
            onClose={() => setOpen(false)}
            title="Gestion du focus"
          >
            <button type="button">Action interne</button>
          </Modal>
        </div>
      );
    }

    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Ouvrir la modale' });
    trigger.focus();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    act(() => {
      vi.runAllTimers();
    });

    const dialog = screen.getByRole('dialog', { name: 'Gestion du focus' });
    expect(dialog).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveFocus();
  });

  it('affiche le contenu du pied de page fourni', () => {
    render(
      <Modal
        isOpen
        onClose={vi.fn()}
        title="Pied"
        footer={<button type="button">Enregistrer</button>}
      >
        <p>Corps</p>
      </Modal>
    );

    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeInTheDocument();
  });
});
