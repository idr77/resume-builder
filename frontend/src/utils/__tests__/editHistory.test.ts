import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COALESCE_WINDOW_MS,
  DEFAULT_HISTORY_LIMIT,
  canRedoEdit,
  canUndoEdit,
  createEditHistory,
  isEditableShortcutTarget,
  recordEdit,
  redoEdit,
  resetEditHistory,
  resolveHistoryShortcut,
  undoEdit,
} from '../editHistory';

describe('editHistory — historique passé/présent/futur', () => {
  it('initialise un historique vide sans undo ni redo', () => {
    const history = createEditHistory('a');
    expect(history.present).toBe('a');
    expect(history.past).toEqual([]);
    expect(history.future).toEqual([]);
    expect(history.lastEditAt).toBeNull();
    expect(canUndoEdit(history)).toBe(false);
    expect(canRedoEdit(history)).toBe(false);
  });

  it('empile les modifications espacées et permet undo/redo', () => {
    let history = createEditHistory('a');
    history = recordEdit(history, 'b', 0);
    history = recordEdit(history, 'c', 10_000);
    expect(history.past).toEqual(['a', 'b']);
    expect(history.present).toBe('c');

    history = undoEdit(history);
    expect(history.present).toBe('b');
    expect(history.future).toEqual(['c']);
    history = undoEdit(history);
    expect(history.present).toBe('a');
    expect(canUndoEdit(history)).toBe(false);

    history = redoEdit(history);
    expect(history.present).toBe('b');
    expect(history.past).toEqual(['a']);
    history = redoEdit(history);
    expect(history.present).toBe('c');
    expect(canRedoEdit(history)).toBe(false);
  });

  it('ignore une modification identique', () => {
    const history = createEditHistory({ value: 1 });
    const next = recordEdit(history, { value: 1 }, 0);
    expect(next).toBe(history);
  });

  it('coalesce les saisies rapprochées dans la fenêtre configurée', () => {
    let history = createEditHistory('a');
    history = recordEdit(history, 'ab', 1000);
    history = recordEdit(history, 'abc', 1000 + DEFAULT_COALESCE_WINDOW_MS - 1);
    history = recordEdit(history, 'abcd', 1000 + DEFAULT_COALESCE_WINDOW_MS + 200);
    expect(history.past).toEqual(['a']);
    expect(history.present).toBe('abcd');

    history = undoEdit(history);
    expect(history.present).toBe('a');
  });

  it('démarre un nouveau groupe après la fenêtre de coalescence', () => {
    let history = createEditHistory('a');
    history = recordEdit(history, 'b', 0);
    history = recordEdit(history, 'c', 5000);
    expect(history.past).toEqual(['a', 'b']);
    expect(history.present).toBe('c');
  });

  it('ne coalesce pas après un undo (nouvelle branche d’historique)', () => {
    let history = createEditHistory('a');
    history = recordEdit(history, 'b', 0);
    history = undoEdit(history);
    history = recordEdit(history, 'x', 100);
    expect(history.past).toEqual(['a']);
    expect(history.present).toBe('x');
    expect(history.future).toEqual([]);
  });

  it('vide le futur lorsqu’une nouvelle modification est enregistrée après un undo', () => {
    let history = createEditHistory('a');
    history = recordEdit(history, 'b', 0);
    history = recordEdit(history, 'c', 5000);
    history = undoEdit(history);
    expect(history.future).toEqual(['c']);
    history = recordEdit(history, 'd', 9000);
    expect(history.future).toEqual([]);
    expect(history.past).toEqual(['a', 'b']);
  });

  it('borne l’historique à la limite configurée (50 par défaut)', () => {
    let history = createEditHistory(0);
    for (let i = 1; i <= DEFAULT_HISTORY_LIMIT + 10; i += 1) {
      history = recordEdit(history, i, i * 5000);
    }
    expect(history.past).toHaveLength(DEFAULT_HISTORY_LIMIT);
    expect(history.past[0]).toBe(10);
    expect(history.present).toBe(DEFAULT_HISTORY_LIMIT + 10);
  });

  it('respecte une limite personnalisée', () => {
    let history = createEditHistory('a');
    history = recordEdit(history, 'b', 0, { limit: 2 });
    history = recordEdit(history, 'c', 5000, { limit: 2 });
    history = recordEdit(history, 'd', 10_000, { limit: 2 });
    expect(history.past).toEqual(['b', 'c']);
    history = undoEdit(history);
    history = redoEdit(history, { limit: 2 });
    expect(history.present).toBe('d');
  });

  it('reset efface passé, présent et futur', () => {
    let history = createEditHistory('a');
    history = recordEdit(history, 'b', 0);
    history = recordEdit(history, 'c', 5000);
    history = undoEdit(history);
    expect(history.future).toEqual(['c']);
    const reset = resetEditHistory('z');
    expect(reset.present).toBe('z');
    expect(reset.past).toEqual([]);
    expect(reset.future).toEqual([]);
    expect(reset.lastEditAt).toBeNull();
  });

  it('undo/redo sans entrée disponible sont sans effet', () => {
    const history = createEditHistory('a');
    expect(undoEdit(history)).toBe(history);
    expect(redoEdit(history)).toBe(history);
  });
});

describe('editHistory — raccourcis clavier', () => {
  it('détecte les champs éditables', () => {
    expect(isEditableShortcutTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableShortcutTarget({ tagName: 'textarea' })).toBe(true);
    expect(isEditableShortcutTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isEditableShortcutTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditableShortcutTarget({ tagName: 'DIV' })).toBe(false);
    expect(isEditableShortcutTarget(null)).toBe(false);
  });

  it('résout Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z et Ctrl+Y hors champ éditable', () => {
    expect(resolveHistoryShortcut({ key: 'z', ctrlKey: true })).toBe('undo');
    expect(resolveHistoryShortcut({ key: 'z', metaKey: true })).toBe('undo');
    expect(resolveHistoryShortcut({ key: 'z', ctrlKey: true, shiftKey: true })).toBe('redo');
    expect(resolveHistoryShortcut({ key: 'Z', metaKey: true, shiftKey: true })).toBe('redo');
    expect(resolveHistoryShortcut({ key: 'y', ctrlKey: true })).toBe('redo');
  });

  it('ignore les champs éditables et les combinaisons non concernées', () => {
    expect(
      resolveHistoryShortcut({ key: 'z', ctrlKey: true, target: { tagName: 'INPUT' } })
    ).toBeNull();
    expect(
      resolveHistoryShortcut({
        key: 'z',
        metaKey: true,
        target: { tagName: 'DIV', isContentEditable: true },
      })
    ).toBeNull();
    expect(resolveHistoryShortcut({ key: 'z' })).toBeNull();
    expect(resolveHistoryShortcut({ key: 'z', ctrlKey: true, altKey: true })).toBeNull();
    expect(resolveHistoryShortcut({ key: 'a', ctrlKey: true })).toBeNull();
    expect(resolveHistoryShortcut({ key: 'y', ctrlKey: true, shiftKey: true })).toBeNull();
  });
});
