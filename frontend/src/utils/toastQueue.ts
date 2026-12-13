import { useCallback, useRef, useState } from 'react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
  /** Libellé du bouton d'action complémentaire (ex. étape suivante). */
  label: string;
  /** Callback exécuté au clic sur le bouton. */
  onClick: () => void;
}

export interface ToastItem {
  /** Identifiant unique du toast dans la file. */
  id: string;
  /** Message principal affiché à l'utilisateur. */
  message: string;
  /** Texte secondaire optionnel (précision ou guidage). */
  description?: string;
  /** Variante sémantique contrôlant l'icône, la couleur et le rôle ARIA. */
  variant?: ToastVariant;
  /**
   * Durée avant auto-fermeture en millisecondes.
   * Mettre `0` pour désactiver l'auto-fermeture.
   */
  durationMs?: number;
  /** Callback d'annulation réversible (affiche le bouton « Annuler » / « Undo »). */
  onUndo?: () => void;
  /** Callback exécuté lorsque le toast se ferme définitivement sans annulation (ex. suppression Cloud différée). */
  onCommit?: () => void;
  /** Libellé personnalisé du bouton d'annulation. */
  undoLabel?: string;
  /** Action secondaire optionnelle (ex. lien vers l'aperçu PDF). */
  action?: ToastAction;
}

export type ToastInput = Omit<ToastItem, 'id'> & { id?: string };

/** Durée par défaut d'un toast standard (ms). */
export const DEFAULT_TOAST_DURATION_MS = 4500;

/** Durée par défaut étendue pour un toast proposant une annulation (ms). */
export const UNDO_TOAST_DURATION_MS = 6000;

/** Nombre maximal de toasts affichés simultanément dans la pile. */
export const MAX_VISIBLE_TOASTS = 4;

let toastIdSequence = 0;

/**
 * Crée un élément `ToastItem` normalisé avec identifiant unique et variante par défaut.
 */
export function createToastItem(input: ToastInput): ToastItem {
  toastIdSequence += 1;
  return {
    ...input,
    id: input.id ?? `toast-${Date.now()}-${toastIdSequence}`,
    variant: input.variant ?? 'info',
  };
}

/**
 * Calcule la durée d'auto-fermeture effective d'un toast.
 * Un toast réversible (`onUndo`) reste affiché plus longtemps par défaut.
 */
export function resolveToastDuration(item: Pick<ToastItem, 'durationMs' | 'onUndo'>): number {
  if (typeof item.durationMs === 'number') {
    return Math.max(0, item.durationMs);
  }
  return item.onUndo ? UNDO_TOAST_DURATION_MS : DEFAULT_TOAST_DURATION_MS;
}

/**
 * Détermine le rôle ARIA approprié selon la criticité de la notification.
 */
export function resolveToastRole(variant: ToastVariant = 'info'): 'alert' | 'status' {
  return variant === 'error' || variant === 'warning' ? 'alert' : 'status';
}

/**
 * Ajoute un toast en fin de file en remplaçant un éventuel doublon d'identifiant
 * et en bornant la taille maximale de la pile.
 */
export function enqueueToast(
  queue: ToastItem[],
  item: ToastItem,
  maxItems: number = MAX_VISIBLE_TOASTS
): ToastItem[] {
  const deduped = queue.filter((existing) => existing.id !== item.id);
  const next = [...deduped, item];
  if (maxItems <= 0) {
    return [];
  }
  return next.length > maxItems ? next.slice(next.length - maxItems) : next;
}

/**
 * Retire un toast de la file par son identifiant.
 */
export function dismissToastFromQueue(queue: ToastItem[], id: string): ToastItem[] {
  return queue.filter((item) => item.id !== id);
}

/**
 * Restaure un élément supprimé à son index d'origine dans une liste sans créer de doublon.
 */
export function restoreItemAtIndex<T>(
  items: T[],
  item: T,
  originalIndex: number,
  getId: (entry: T) => string
): T[] {
  const targetId = getId(item);
  if (items.some((existing) => getId(existing) === targetId)) {
    return items;
  }
  const restored = [...items];
  const clampedIndex = Math.min(Math.max(0, originalIndex), restored.length);
  restored.splice(clampedIndex, 0, item);
  return restored;
}

/**
 * Planifie l'auto-fermeture d'un toast et retourne une fonction de nettoyage.
 * Si `durationMs <= 0`, aucun timer n'est créé.
 */
export function scheduleToastDismissal(
  durationMs: number,
  onExpire: () => void
): () => void {
  if (durationMs <= 0) {
    return () => {};
  }
  const timerId = setTimeout(onExpire, durationMs);
  return () => clearTimeout(timerId);
}

/**
 * Hook léger de gestion de la file de toasts (ajout, fermeture, vidage).
 * Les timers d'auto-fermeture sont gérés par chaque composant `Toast`.
 */
export function useToastQueue(maxItems: number = MAX_VISIBLE_TOASTS) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const queueRef = useRef<ToastItem[]>([]);

  const pushToast = useCallback(
    (input: ToastInput): string => {
      const item = createToastItem(input);
      const deduped = queueRef.current.filter((existing) => existing.id !== item.id);
      const combined = [...deduped, item];
      const evicted =
        maxItems <= 0
          ? combined
          : combined.length > maxItems
          ? combined.slice(0, combined.length - maxItems)
          : [];
      const next = enqueueToast(queueRef.current, item, maxItems);
      queueRef.current = next;
      setToasts(next);
      evicted.forEach((evictedItem) => {
        evictedItem.onCommit?.();
      });
      return item.id;
    },
    [maxItems]
  );

  const dismissToast = useCallback((id: string) => {
    const next = dismissToastFromQueue(queueRef.current, id);
    queueRef.current = next;
    setToasts(next);
  }, []);

  const clearToasts = useCallback(() => {
    queueRef.current = [];
    setToasts([]);
  }, []);

  return {
    toasts,
    pushToast,
    dismissToast,
    clearToasts,
  };
}
