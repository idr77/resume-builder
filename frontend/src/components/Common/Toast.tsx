import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  RotateCcw,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { Language } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';
import {
  resolveToastDuration,
  resolveToastRole,
  scheduleToastDismissal,
  type ToastItem,
  type ToastVariant,
} from '../../utils/toastQueue';
import { AppIcon } from './AppIcon';

interface VariantVisualConfig {
  icon: LucideIcon;
  iconContainerClass: string;
  accentBarClass: string;
}

const VARIANT_CONFIG: Record<ToastVariant, VariantVisualConfig> = {
  info: {
    icon: Info,
    iconContainerClass: 'bg-status-info-subtle text-status-info',
    accentBarClass: 'bg-status-info',
  },
  success: {
    icon: CheckCircle2,
    iconContainerClass: 'bg-status-success-subtle text-status-success',
    accentBarClass: 'bg-status-success',
  },
  warning: {
    icon: AlertTriangle,
    iconContainerClass: 'bg-status-warning-subtle text-status-warning',
    accentBarClass: 'bg-status-warning',
  },
  error: {
    icon: AlertCircle,
    iconContainerClass: 'bg-status-danger-subtle text-status-danger',
    accentBarClass: 'bg-status-danger',
  },
};

export interface ToastProps {
  /** Données de la notification à afficher. */
  toast: ToastItem;
  /** Callback de fermeture (auto-fermeture, clic croix ou après annulation). */
  onDismiss: (id: string) => void;
  /** Langue utilisée pour les libellés par défaut (« Annuler », « Fermer »). */
  lang?: Language;
  /** Active l'auto-fermeture intégrée au composant (true par défaut). */
  autoDismiss?: boolean;
  /** Classes Tailwind additionnelles. */
  className?: string;
}

/**
 * Primitive UI de notification `Toast` avec support du bouton « Annuler » et auto-fermeture.
 * Accessible (`role="status"` / `role="alert"`) et appairée Clair/Sombre.
 */
export const Toast: React.FC<ToastProps> = ({
  toast,
  onDismiss,
  lang = 'fr',
  autoDismiss = true,
  className = '',
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const undoExecutedRef = useRef(false);
  const commitExecutedRef = useRef(false);
  const onDismissRef = useRef(onDismiss);
  const onCommitRef = useRef(toast.onCommit);
  const t = getTranslation(lang).toast;

  useEffect(() => {
    onDismissRef.current = onDismiss;
    onCommitRef.current = toast.onCommit;
  }, [onDismiss, toast.onCommit]);

  const variant: ToastVariant = toast.variant ?? 'info';
  const role = resolveToastRole(variant);
  const ariaLive = role === 'alert' ? 'assertive' : 'polite';
  const durationMs = resolveToastDuration(toast);
  const visual = VARIANT_CONFIG[variant];

  const dismissWithoutUndo = () => {
    if (!undoExecutedRef.current && !commitExecutedRef.current) {
      commitExecutedRef.current = true;
      onCommitRef.current?.();
    }
    onDismissRef.current(toast.id);
  };

  useEffect(() => {
    if (!autoDismiss || isPaused || durationMs <= 0) {
      return;
    }
    return scheduleToastDismissal(durationMs, () => {
      if (!undoExecutedRef.current && !commitExecutedRef.current) {
        commitExecutedRef.current = true;
        onCommitRef.current?.();
      }
      onDismissRef.current(toast.id);
    });
  }, [autoDismiss, durationMs, isPaused, toast.id]);

  const handleUndo = () => {
    if (undoExecutedRef.current) {
      return;
    }
    undoExecutedRef.current = true;
    commitExecutedRef.current = true;
    toast.onUndo?.();
    onDismiss(toast.id);
  };

  const handleAction = () => {
    toast.action?.onClick();
    dismissWithoutUndo();
  };

  return (
    <div
      role={role}
      aria-live={ariaLive}
      aria-atomic="true"
      data-toast-id={toast.id}
      data-toast-variant={variant}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className={`anim-toast-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-card border border-border-subtle bg-surface-elevated p-3.5 text-ink-primary shadow-popover transition-all duration-base ease-premium dark:border-gray-700 dark:bg-gray-850 dark:text-gray-100 ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${visual.accentBarClass}`}
      />

      <div
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${visual.iconContainerClass}`}
      >
        <AppIcon
          icon={visual.icon}
          size={16}
          className={variant === 'success' ? 'anim-check-pop' : undefined}
        />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-ink-primary dark:text-gray-100">
          {toast.message}
        </p>
        {toast.description && (
          <p className="mt-0.5 text-caption text-ink-secondary dark:text-gray-300">
            {toast.description}
          </p>
        )}

        {(toast.onUndo || toast.action) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {toast.onUndo && (
              <button
                type="button"
                onClick={handleUndo}
                className="btn-press inline-flex items-center gap-1.5 rounded-control border border-border-default bg-surface-subtle px-2.5 py-1 text-caption font-medium text-ink-primary hover:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-750 cursor-pointer"
              >
                <AppIcon icon={RotateCcw} size={13} />
                <span>{toast.undoLabel ?? t.undo}</span>
              </button>
            )}

            {toast.action && (
              <button
                type="button"
                onClick={handleAction}
                className="btn-press inline-flex items-center rounded-control px-2.5 py-1 text-caption font-medium text-accent hover:bg-accent-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={dismissWithoutUndo}
        aria-label={t.close}
        className="shrink-0 rounded-control p-1 text-ink-muted transition-colors duration-fast hover:bg-surface-subtle hover:text-ink-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
      >
        <AppIcon icon={X} size={15} />
      </button>
    </div>
  );
};

export interface ToastContainerProps {
  /** Liste ordonnée des toasts visibles. */
  toasts: ToastItem[];
  /** Callback de fermeture d'un toast par son identifiant. */
  onDismiss: (id: string) => void;
  /** Langue utilisée pour les libellés accessibles. */
  lang?: Language;
  /** Classes Tailwind complémentaires pour ajuster le positionnement. */
  className?: string;
}

/**
 * Conteneur empilé affichant la file de notifications `Toast`.
 */
export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
  lang = 'fr',
  className = '',
}) => {
  if (toasts.length === 0) {
    return null;
  }

  const t = getTranslation(lang).toast;

  return (
    <section
      aria-label={t.regionLabel}
      className={`pointer-events-none fixed right-4 bottom-20 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 md:right-6 md:bottom-20 ${className}`.trim()}
    >
      {toasts.map((item) => (
        <Toast key={item.id} toast={item} onDismiss={onDismiss} lang={lang} />
      ))}
    </section>
  );
};

export default Toast;
