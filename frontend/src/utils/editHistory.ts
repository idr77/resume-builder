/**
 * Historique d'édition pur (undo/redo) pour l'éditeur de CV.
 *
 * Modèle passé / présent / futur avec :
 * - limite du nombre d'entrées passées (`limit`, 50 par défaut) ;
 * - coalescence des saisies rapprochées (`coalesceWindowMs`, 600 ms par défaut)
 *   pour ne pas empiler une entrée par frappe clavier ;
 * - réinitialisation explicite lors d'un chargement de version, d'un import,
 *   d'une traduction ou d'un reset d'état (pas d'undo inter-versions).
 *
 * Toutes les fonctions sont pures et sans dépendance React afin d'être testées isolément.
 */

export interface EditHistory<T> {
  past: T[];
  present: T;
  future: T[];
  /** Horodatage (ms) de la dernière modification enregistrée ; `null` après undo/redo/reset. */
  lastEditAt: number | null;
}

export interface EditHistoryOptions {
  /** Nombre maximum d'états conservés dans `past`. */
  limit?: number;
  /** Fenêtre de coalescence (ms) des modifications successives. */
  coalesceWindowMs?: number;
}

export const DEFAULT_HISTORY_LIMIT = 50;
export const DEFAULT_COALESCE_WINDOW_MS = 600;

function resolveLimit(limit?: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return DEFAULT_HISTORY_LIMIT;
  return Math.max(1, Math.floor(limit));
}

function resolveWindow(windowMs?: number): number {
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs)) {
    return DEFAULT_COALESCE_WINDOW_MS;
  }
  return Math.max(0, windowMs);
}

/** Sérialisation stable utilisée pour détecter un changement réel de valeur. */
export function serializeHistoryValue(value: unknown): string {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value);
  }
}

export function createEditHistory<T>(present: T): EditHistory<T> {
  return { past: [], present, future: [], lastEditAt: null };
}

export function canUndoEdit<T>(history: EditHistory<T>): boolean {
  return history.past.length > 0;
}

export function canRedoEdit<T>(history: EditHistory<T>): boolean {
  return history.future.length > 0;
}

/**
 * Enregistre une modification utilisateur.
 * - Si `next` est identique à `present`, l'historique est renvoyé tel quel.
 * - Si la modification survient dans la fenêtre de coalescence de la précédente,
 *   elle remplace `present` sans empiler un nouvel état dans `past`.
 * - Sinon, `present` est poussé dans `past` (borné à `limit`) et `future` est vidé.
 */
export function recordEdit<T>(
  history: EditHistory<T>,
  next: T,
  now: number,
  options: EditHistoryOptions = {}
): EditHistory<T> {
  if (serializeHistoryValue(history.present) === serializeHistoryValue(next)) {
    return history;
  }
  const limit = resolveLimit(options.limit);
  const windowMs = resolveWindow(options.coalesceWindowMs);
  const withinWindow =
    history.lastEditAt !== null &&
    now >= history.lastEditAt &&
    now - history.lastEditAt <= windowMs;
  const canCoalesce = withinWindow && history.past.length > 0;

  if (canCoalesce) {
    return { past: history.past, present: next, future: [], lastEditAt: now };
  }

  const past = [...history.past, history.present].slice(-limit);
  return { past, present: next, future: [], lastEditAt: now };
}

export function undoEdit<T>(history: EditHistory<T>): EditHistory<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  const past = history.past.slice(0, -1);
  return {
    past,
    present: previous,
    future: [history.present, ...history.future],
    lastEditAt: null,
  };
}

export function redoEdit<T>(
  history: EditHistory<T>,
  options: EditHistoryOptions = {}
): EditHistory<T> {
  if (history.future.length === 0) return history;
  const limit = resolveLimit(options.limit);
  const next = history.future[0];
  const future = history.future.slice(1);
  const past = [...history.past, history.present].slice(-limit);
  return { past, present: next, future, lastEditAt: null };
}

/** Remplace l'état courant et efface tout l'historique (chargement, import, traduction, reset). */
export function resetEditHistory<T>(next: T): EditHistory<T> {
  return createEditHistory(next);
}

export type HistoryShortcut = 'undo' | 'redo';

export interface ShortcutTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
}

export interface ShortcutEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  target?: unknown;
}

/**
 * Indique si la cible est un champ de saisie éditable dont l'undo natif doit être préservé.
 */
export function isEditableShortcutTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const candidate = target as ShortcutTargetLike;
  if (candidate.isContentEditable) return true;
  const tag = (candidate.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Résout un événement clavier en action d'historique :
 * Ctrl/Cmd+Z → undo, Ctrl/Cmd+Shift+Z ou Ctrl+Y → redo, uniquement hors champ éditable.
 */
export function resolveHistoryShortcut(event: ShortcutEventLike): HistoryShortcut | null {
  if (event.altKey) return null;
  if (!event.ctrlKey && !event.metaKey) return null;
  if (isEditableShortcutTarget(event.target)) return null;
  const key = (event.key ?? '').toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (key === 'y' && !event.shiftKey) return 'redo';
  return null;
}
