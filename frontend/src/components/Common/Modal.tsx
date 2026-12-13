import React, { useEffect, useId, useRef } from 'react';
import { X, type LucideIcon } from 'lucide-react';
import type { Language } from '../../types/resume';
import { useAnimatedPresence } from '../../utils/useAnimatedPresence';
import { AppIcon } from './AppIcon';

export type ModalSize = 'md' | 'lg' | '2xl' | '3xl' | '4xl';

const MODAL_MAX_WIDTH: Record<ModalSize, string> = {
  md: 'max-w-md',
  lg: 'max-w-lg',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
};

export const MODAL_LABEL_CLASS =
  'block text-xs font-medium text-ink-secondary dark:text-gray-300 mb-1.5';

export const MODAL_INPUT_CLASS =
  'w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]';

export const MODAL_TEXTAREA_CLASS =
  'w-full px-3 py-2.5 text-sm leading-relaxed bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]';

export const MODAL_PRIMARY_BTN_CLASS =
  'btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] bg-accent hover:bg-accent-hover text-accent-foreground shadow-[var(--shadow-card)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-950';

export const MODAL_SECONDARY_BTN_CLASS =
  'btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-900 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';

export const MODAL_ACCENT_SUBTLE_BTN_CLASS =
  'btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border border-accent-border dark:border-indigo-800/80 bg-accent-subtle hover:bg-accent-subtle/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-accent dark:text-indigo-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';

/**
 * Détermine si une touche clavier doit fermer la modale active.
 */
export function shouldCloseModalOnKeyDown(
  key: string,
  options: { closeDisabled?: boolean; defaultPrevented?: boolean } = {}
): boolean {
  if (options.closeDisabled || options.defaultPrevented) {
    return false;
  }
  return key === 'Escape';
}

export interface ModalProps {
  /** Contrôle l'affichage de la modale. */
  isOpen: boolean;
  /** Callback de fermeture (bouton croix, touche Échap, clic backdrop). */
  onClose: () => void;
  /** Titre affiché dans l'en-tête unifié. */
  title: React.ReactNode;
  /** Icône optionnelle d'en-tête rendue via `AppIcon` (`strokeWidth={1.75}`). */
  icon?: LucideIcon;
  /** Classes de couleur/espacement personnalisées pour l'icône d'en-tête. */
  iconClassName?: string;
  /** Largeur maximale du panneau modal. */
  size?: ModalSize;
  /** Langue utilisée pour les libellés accessibles par défaut. */
  language?: Language;
  /** Libellé accessible du bouton de fermeture. */
  closeLabel?: string;
  /** Empêche la fermeture (pendant un traitement bloquant par exemple). */
  closeDisabled?: boolean;
  /** Contenu du pied d'actions unifié. */
  footer?: React.ReactNode;
  /** Alignement du pied d'actions (`end` par défaut, `between` pour deux groupes). */
  footerAlign?: 'end' | 'between';
  /** Classes additionnelles pour le corps scrollable. */
  bodyClassName?: string;
  /** Contenu principal scrollable de la modale. */
  children?: React.ReactNode;
}

/**
 * Gabarit de modale unifié (US-F16 / ADR-08) :
 * backdrop, panneau borné avec en-tête fixe, corps scrollable, pied d'actions,
 * gestion clavier `Escape`, restauration du focus et contraste Clair/Sombre.
 */
export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  icon,
  iconClassName = 'text-accent shrink-0',
  size = 'lg',
  language = 'fr',
  closeLabel,
  closeDisabled = false,
  footer,
  footerAlign = 'end',
  bodyClassName = '',
  children,
}) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const backdropMouseDownRef = useRef(false);
  const { shouldRender, isClosing } = useAnimatedPresence(isOpen, 140);

  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const previousFocused =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const panel = panelRef.current;
    if (panel && typeof document !== 'undefined' && !panel.contains(document.activeElement)) {
      panel.focus({ preventScroll: true });
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        shouldCloseModalOnKeyDown(event.key, {
          closeDisabled,
          defaultPrevented: event.defaultPrevented,
        })
      ) {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (
        previousFocused &&
        typeof previousFocused.focus === 'function' &&
        previousFocused.isConnected
      ) {
        previousFocused.focus({ preventScroll: true });
      }
    };
  }, [isOpen, closeDisabled]);

  if (!shouldRender) return null;

  const resolvedCloseLabel =
    closeLabel ?? (language === 'fr' ? 'Fermer la fenêtre' : 'Close dialog');

  return (
    <div
      data-modal-backdrop="true"
      data-modal-state={isClosing ? 'closing' : 'open'}
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget && !closeDisabled && !isClosing) {
          onCloseRef.current();
        }
        backdropMouseDownRef.current = false;
      }}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs ${
        isClosing ? 'anim-backdrop-out pointer-events-none' : 'anim-backdrop-in'
      }`}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-modal)] shadow-[var(--shadow-modal)] w-full ${MODAL_MAX_WIDTH[size]} flex flex-col max-h-[90vh] overflow-hidden text-ink-primary dark:text-gray-100 outline-none ${
          isClosing ? 'anim-modal-out' : 'anim-modal-in'
        }`}
      >
        <div className="px-6 py-4 border-b border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-950 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <AppIcon icon={icon} size={18} className={iconClassName} />}
            <h3
              id={titleId}
              className="text-section-title font-semibold text-ink-primary dark:text-gray-100 truncate"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => !closeDisabled && onCloseRef.current()}
            disabled={closeDisabled}
            aria-label={resolvedCloseLabel}
            className="p-1.5 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-muted/70 dark:hover:bg-gray-800 transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <AppIcon icon={X} size={18} />
          </button>
        </div>

        <div
          data-modal-body="true"
          className={`px-6 py-5 flex-1 overflow-y-auto bg-surface-card dark:bg-gray-900 ${bodyClassName}`.trim()}
        >
          {children}
        </div>

        {footer && (
          <div
            data-modal-footer="true"
            className={`px-6 py-4 border-t border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-950 flex flex-wrap items-center gap-3 shrink-0 ${
              footerAlign === 'between' ? 'justify-between' : 'justify-end'
            }`}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default Modal;
