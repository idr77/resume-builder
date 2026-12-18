import { useCallback, useState } from 'react';
import type { SetStateAction } from 'react';
import {
  createEditHistory,
  recordEdit,
  redoEdit,
  undoEdit,
  type EditHistory,
} from '../utils/editHistory';

export interface UseUndoRedoOptions {
  /** Nombre maximum d'états annulables (50 par défaut). */
  limit?: number;
  /** Fenêtre de coalescence des saisies rapprochées en ms (600 par défaut). */
  coalesceWindowMs?: number;
}

export interface UndoRedoController<T> {
  present: T;
  canUndo: boolean;
  canRedo: boolean;
  /** Enregistre une modification utilisateur dans l'historique (avec coalescence). */
  update: (next: SetStateAction<T>) => void;
  /** Remplace la valeur et efface l'historique (chargement de version, import, traduction, reset). */
  reset: (next: T) => void;
  undo: () => void;
  redo: () => void;
}

/**
 * Contrôleur d'historique passé/présent/futur pour un état React.
 * L'état `present` reste la source de vérité (autosave, aperçu et sync continuent de le lire).
 */
export function useUndoRedo<T>(initial: T, options: UseUndoRedoOptions = {}): UndoRedoController<T> {
  const { limit, coalesceWindowMs } = options;
  const [history, setHistory] = useState<EditHistory<T>>(() => createEditHistory(initial));

  const update = useCallback(
    (next: SetStateAction<T>) => {
      setHistory((current) => {
        const value =
          typeof next === 'function' ? (next as (prev: T) => T)(current.present) : next;
        return recordEdit(current, value, Date.now(), { limit, coalesceWindowMs });
      });
    },
    [limit, coalesceWindowMs]
  );

  const reset = useCallback((next: T) => {
    setHistory(createEditHistory(next));
  }, []);

  const undo = useCallback(() => {
    setHistory((current) => undoEdit(current));
  }, []);

  const redo = useCallback(() => {
    setHistory((current) => redoEdit(current, { limit }));
  }, [limit]);

  return {
    present: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    update,
    reset,
    undo,
    redo,
  };
}
