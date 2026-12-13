import React from 'react';
import {
  AlertCircle,
  Gauge,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { Language } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';
import { AppIcon } from './AppIcon';

export type ErrorStatePreset = 'generic' | 'missingApiKey' | 'quota' | 'network' | 'auth';

export interface ErrorStateAction {
  /** Libellé du bouton d'action (ex. ouvrir les paramètres). */
  label: string;
  /** Callback exécuté au clic. */
  onClick: () => void;
  /** Icône optionnelle affichée au trait fin unifié. */
  icon?: LucideIcon;
}

export interface ErrorStateProps {
  /** Préréglage pédagogique bilingue (clé API manquante, quota, réseau, générique). */
  preset?: ErrorStatePreset;
  /** Icône personnalisée (remplace l'icône du préréglage). */
  icon?: LucideIcon;
  /** Titre de l'erreur (remplace le titre du préréglage). */
  title?: string;
  /** Explication rassurante et piste de résolution (remplace celle du préréglage). */
  description?: string;
  /** Callback pour réessayer l'opération ayant échoué. */
  onRetry?: () => void;
  /** Libellé personnalisé du bouton « Réessayer ». */
  retryLabel?: string;
  /** Action complémentaire (ex. « Ouvrir les paramètres »). */
  action?: ErrorStateAction;
  /** Callback de fermeture (affiche un bouton fermer si fourni). */
  onDismiss?: () => void;
  /** Libellé accessible du bouton de fermeture. */
  dismissLabel?: string;
  /** Variante compacte en bannière horizontale. */
  compact?: boolean;
  /** Langue utilisée pour les messages par défaut. */
  lang?: Language;
  /** Classes Tailwind additionnelles. */
  className?: string;
}

interface PresetResolution {
  icon: LucideIcon;
  title: string;
  description: string;
}

/**
 * Résout l'icône et les textes FR/EN d'un `ErrorState` à partir de son préréglage.
 */
function resolveErrorPreset(
  preset: ErrorStatePreset = 'generic',
  lang: Language = 'fr'
): PresetResolution {
  const t = getTranslation(lang).errorState;

  switch (preset) {
    case 'missingApiKey':
      return {
        icon: KeyRound,
        title: t.missingApiKeyTitle,
        description: t.missingApiKeyDescription,
      };
    case 'quota':
      return {
        icon: Gauge,
        title: t.quotaTitle,
        description: t.quotaDescription,
      };
    case 'network':
      return {
        icon: WifiOff,
        title: t.networkTitle,
        description: t.networkDescription,
      };
    case 'auth':
      return {
        icon: ShieldAlert,
        title: t.authTitle,
        description: t.authDescription,
      };
    case 'generic':
    default:
      return {
        icon: AlertCircle,
        title: t.defaultTitle,
        description: t.defaultDescription,
      };
  }
}

/**
 * Primitive UI `ErrorState` pour afficher des erreurs pédagogiques et rassurantes.
 * Purement présentationnelle, accessible (`role="alert"`) et appairée Clair/Sombre.
 */
export const ErrorState: React.FC<ErrorStateProps> = ({
  preset = 'generic',
  icon,
  title,
  description,
  onRetry,
  retryLabel,
  action,
  onDismiss,
  dismissLabel,
  compact = false,
  lang = 'fr',
  className = '',
}) => {
  const t = getTranslation(lang).errorState;
  const resolved = resolveErrorPreset(preset, lang);
  const ResolvedIcon = icon ?? resolved.icon;
  const resolvedTitle = title ?? resolved.title;
  const resolvedDescription = description ?? resolved.description;

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-component="error-state"
      data-error-preset={preset}
      className={`relative rounded-card border border-status-danger/25 bg-status-danger-subtle/70 text-ink-primary shadow-card dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-gray-100 ${
        compact ? 'flex items-start gap-3 p-3.5' : 'p-5'
      } ${className}`.trim()}
    >
      <div className={compact ? 'flex min-w-0 flex-1 items-start gap-3' : 'flex items-start gap-3.5'}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-status-danger-subtle text-status-danger dark:bg-rose-900/60 dark:text-rose-300">
          <AppIcon icon={ResolvedIcon} size={18} />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100">
            {resolvedTitle}
          </h3>
          {resolvedDescription && (
            <p className="mt-1 text-body text-ink-secondary dark:text-gray-300">
              {resolvedDescription}
            </p>
          )}

          {(onRetry || action) && (
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 rounded-control border border-border-default bg-surface-card px-3 py-1.5 text-caption font-medium text-ink-primary transition-colors duration-fast hover:bg-surface-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-750"
                >
                  <AppIcon icon={RefreshCw} size={14} />
                  <span>{retryLabel ?? t.retry}</span>
                </button>
              )}

              {action && (
                <button
                  type="button"
                  onClick={action.onClick}
                  className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-caption font-medium text-accent-foreground transition-colors duration-fast hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {action.icon && <AppIcon icon={action.icon} size={14} />}
                  <span>{action.label}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel ?? t.dismiss}
          className="shrink-0 rounded-control p-1 text-ink-muted transition-colors duration-fast hover:bg-surface-card/70 hover:text-ink-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
        >
          <AppIcon icon={X} size={15} />
        </button>
      )}
    </div>
  );
};

export default ErrorState;
