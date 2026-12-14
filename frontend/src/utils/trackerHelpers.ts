import type { ApplicationStatus, InterviewStep, JobApplication } from '../types/tracker';
import type { Language } from '../types/resume';
import type { ErrorStatePreset } from '../components/Common/ErrorState';
import { classifyErrorPreset } from './errorHelpers';
import type { UiMode } from './uiMode';

export type TrackerFilter = 'all' | 'in_progress' | ApplicationStatus;

export interface TrackerStatusCounts {
  total: number;
  inProgress: number;
  offers: number;
  rejected: number;
}

export interface ApplicationStatusMeta {
  label: { fr: string; en: string };
  badgeClass: string;
  dotClass: string;
  stripeClass: string;
}

export interface InterviewStepSummary {
  total: number;
  completed: number;
  pending: number;
  failed: number;
  progressPercent: number;
}

/**
 * Référentiel visuel et sémantique des statuts de candidature aligné sur les tokens du design system.
 */
export const APPLICATION_STATUS_META: Record<ApplicationStatus, ApplicationStatusMeta> = {
  draft: {
    label: { fr: 'Brouillon', en: 'Draft' },
    badgeClass:
      'bg-surface-subtle text-ink-secondary border-border-default dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
    dotClass: 'bg-ink-muted dark:bg-gray-400',
    stripeClass: 'border-l-border-strong dark:border-l-gray-600',
  },
  applied: {
    label: { fr: 'Candidaté', en: 'Applied' },
    badgeClass:
      'bg-status-info-subtle text-status-info border-sky-200 dark:border-sky-900/60',
    dotClass: 'bg-status-info',
    stripeClass: 'border-l-status-info',
  },
  interviewing: {
    label: { fr: 'Entretien', en: 'Interviewing' },
    badgeClass:
      'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60',
    dotClass: 'bg-status-warning',
    stripeClass: 'border-l-status-warning',
  },
  offer: {
    label: { fr: 'Offre reçue', en: 'Offer' },
    badgeClass:
      'bg-status-success-subtle text-status-success border-emerald-200 dark:border-emerald-900/60',
    dotClass: 'bg-status-success',
    stripeClass: 'border-l-status-success',
  },
  accepted: {
    label: { fr: 'Acceptée', en: 'Accepted' },
    badgeClass:
      'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    stripeClass: 'border-l-emerald-600 dark:border-l-emerald-400',
  },
  rejected: {
    label: { fr: 'Refusé', en: 'Rejected' },
    badgeClass:
      'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60',
    dotClass: 'bg-status-danger',
    stripeClass: 'border-l-status-danger',
  },
};

/**
 * Retourne les métadonnées visuelles et le libellé localisé d'un statut de candidature.
 */
export function getApplicationStatusMeta(
  status: ApplicationStatus,
  language: Language
): ApplicationStatusMeta & { localizedLabel: string } {
  const meta = APPLICATION_STATUS_META[status] ?? APPLICATION_STATUS_META.draft;
  return {
    ...meta,
    localizedLabel: meta.label[language] ?? meta.label.en,
  };
}

/**
 * Calcule les compteurs de la barre de statuts cliquables :
 * - `total` : toutes les candidatures
 * - `inProgress` : candidatures actives (`draft`, `applied`, `interviewing`)
 * - `offers` : candidatures avec statut `offer`
 * - `rejected` : candidatures avec statut `rejected`
 */
export function computeTrackerStatusCounts(applications: JobApplication[]): TrackerStatusCounts {
  let inProgress = 0;
  let offers = 0;
  let rejected = 0;

  for (const app of applications) {
    if (app.status === 'offer' || app.status === 'accepted') {
      offers += 1;
    } else if (app.status === 'rejected') {
      rejected += 1;
    } else {
      inProgress += 1;
    }
  }

  return {
    total: applications.length,
    inProgress,
    offers,
    rejected,
  };
}

/**
 * Filtre les candidatures par statut (ou groupe `in_progress`) et recherche texte sur entreprise / poste.
 */
export function filterApplications(
  applications: JobApplication[],
  filter: TrackerFilter,
  searchQuery: string
): JobApplication[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return applications.filter((app) => {
    const matchesFilter =
      filter === 'all'
        ? true
        : filter === 'in_progress'
        ? app.status === 'draft' || app.status === 'applied' || app.status === 'interviewing'
        : app.status === filter;

    if (!matchesFilter) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    return (
      app.companyName.toLowerCase().includes(normalizedQuery) ||
      app.roleTitle.toLowerCase().includes(normalizedQuery)
    );
  });
}

/**
 * Résume l'avancement des étapes d'entretien d'une candidature.
 */
export function getInterviewStepSummary(steps: InterviewStep[] = []): InterviewStepSummary {
  const total = steps.length;
  let completed = 0;
  let failed = 0;
  let pending = 0;

  for (const step of steps) {
    if (step.status === 'completed') {
      completed += 1;
    } else if (step.status === 'failed') {
      failed += 1;
    } else {
      pending += 1;
    }
  }

  const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    pending,
    failed,
    progressPercent,
  };
}

/**
 * Associe un message d'erreur technique à un préréglage pédagogique `ErrorState`.
 */
export function resolveTrackerErrorPreset(message: string): ErrorStatePreset {
  return classifyErrorPreset(message);
}

/**
 * En Mode Simplifié, les filtres avancés de statut sont ignorés de façon non destructive
 * (la valeur sélectionnée en Mode Avancé est conservée pour un retour à chaud).
 */
export function resolveEffectiveTrackerFilter(
  uiMode: UiMode,
  selectedFilter: TrackerFilter
): TrackerFilter {
  return uiMode === 'simple' ? 'all' : selectedFilter;
}
