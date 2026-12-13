import React from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';
import type { Language } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';
import { AppIcon } from './AppIcon';

export interface EmptyStateAction {
  /** Libellé du bouton d'action. */
  label: string;
  /** Callback déclenché au clic. */
  onClick: () => void;
  /** Icône optionnelle affichée au trait fin unifié. */
  icon?: LucideIcon;
}

export interface EmptyStateProps {
  /** Icône illustrant l'état vide (par défaut `Inbox`). */
  icon?: LucideIcon;
  /** Titre principal (fallback i18n si omis). */
  title?: string;
  /** Explication courte et rassurante (fallback i18n si omis). */
  description?: string;
  /** Action principale (CTA) pour guider l'utilisateur. */
  action?: EmptyStateAction;
  /** Action secondaire optionnelle. */
  secondaryAction?: EmptyStateAction;
  /** Variante compacte adaptée aux cartes, modales ou panneaux latéraux. */
  compact?: boolean;
  /** Langue utilisée pour les textes par défaut. */
  lang?: Language;
  /** Classes Tailwind additionnelles. */
  className?: string;
}

/**
 * Primitive UI `EmptyState` pour remplacer les états vides secs par un guidage clair.
 * Purement présentationnelle, accessible (`role="status"`) et appairée Clair/Sombre.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon = Inbox,
  title,
  description,
  action,
  secondaryAction,
  compact = false,
  lang = 'fr',
  className = '',
}) => {
  const t = getTranslation(lang).emptyState;
  const resolvedTitle = title ?? t.defaultTitle;
  const resolvedDescription = description ?? t.defaultDescription;

  return (
    <div
      role="status"
      aria-live="polite"
      data-component="empty-state"
      className={`flex flex-col items-center justify-center rounded-card border border-dashed border-border-default bg-surface-card text-center text-ink-primary shadow-card dark:border-gray-700 dark:bg-gray-850 dark:text-gray-100 ${
        compact ? 'px-5 py-6' : 'px-6 py-10'
      } ${className}`.trim()}
    >
      <div
        className={`flex items-center justify-center rounded-full bg-surface-subtle text-ink-muted dark:bg-gray-800 dark:text-gray-400 ${
          compact ? 'mb-3 h-10 w-10' : 'mb-4 h-12 w-12'
        }`}
      >
        <AppIcon icon={icon} size={compact ? 20 : 24} />
      </div>

      <h3
        className={`font-semibold text-ink-primary dark:text-gray-100 ${
          compact ? 'text-card-title' : 'text-section-title'
        }`}
      >
        {resolvedTitle}
      </h3>

      {resolvedDescription && (
        <p className="mt-1.5 max-w-md text-body text-ink-secondary dark:text-gray-300">
          {resolvedDescription}
        </p>
      )}

      {(action || secondaryAction) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="inline-flex items-center gap-2 rounded-control bg-accent px-4 py-2 text-body font-medium text-accent-foreground transition-colors duration-fast hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
            >
              {action.icon && <AppIcon icon={action.icon} size={16} />}
              <span>{action.label}</span>
            </button>
          )}

          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="inline-flex items-center gap-2 rounded-control border border-border-default bg-surface-subtle px-4 py-2 text-body font-medium text-ink-primary transition-colors duration-fast hover:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-750"
            >
              {secondaryAction.icon && <AppIcon icon={secondaryAction.icon} size={16} />}
              <span>{secondaryAction.label}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default EmptyState;
