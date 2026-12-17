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


/** Nombre de jours avant l'échéance à partir duquel une relance est signalée « à faire ». */
export const FOLLOW_UP_DUE_SOON_DAYS = 3;
/** Nombre de jours avant l'échéance à partir duquel un bilan de carrière est signalé « à prévoir ». */
export const CAREER_REVIEW_DUE_SOON_DAYS = 30;

export type DueDateState = 'none' | 'scheduled' | 'due_soon' | 'overdue';

export interface DueDateStatus {
  state: DueDateState;
  /** Jours restants (négatif si en retard), `null` si aucune date valide. */
  daysUntil: number | null;
  /** Date normalisée `YYYY-MM-DD`, `null` si absente ou invalide. */
  date: string | null;
  label: string;
}

/** Statuts pour lesquels une relance a du sens (les statuts terminaux sont exclus). */
const FOLLOW_UP_ELIGIBLE_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  'applied',
  'interviewing',
  'offer',
]);

/**
 * Parse une date ISO `YYYY-MM-DD` en numéro de jour UTC (minuit), ou `null` si invalide.
 */
export function parseIsoDateToUtcDay(raw?: string | null): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(ms / 86_400_000);
}

/**
 * Retourne le nombre de jours (négatif = en retard) entre `now` et une date ISO `YYYY-MM-DD`.
 */
export function getDaysUntilIsoDate(raw: string | undefined | null, now: Date = new Date()): number | null {
  const targetDay = parseIsoDateToUtcDay(raw);
  if (targetDay === null) return null;
  const todayDay = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  return targetDay - todayDay;
}

const buildDueDateStatus = (
  date: string | null,
  daysUntil: number | null,
  dueSoonDays: number,
  language: Language,
  labels: {
    overdue: (days: number) => string;
    dueSoon: (days: number) => string;
    scheduled: (date: string) => string;
  }
): DueDateStatus => {
  if (!date || daysUntil === null) {
    return {
      state: 'none',
      daysUntil: null,
      date: null,
      label: language === 'fr' ? 'Aucune échéance' : 'No due date',
    };
  }
  if (daysUntil < 0) {
    return { state: 'overdue', daysUntil, date, label: labels.overdue(Math.abs(daysUntil)) };
  }
  if (daysUntil <= dueSoonDays) {
    return { state: 'due_soon', daysUntil, date, label: labels.dueSoon(daysUntil) };
  }
  return { state: 'scheduled', daysUntil, date, label: labels.scheduled(date) };
};

/**
 * Évalue l'état de la prochaine relance d'une candidature à partir de `nextFollowUpDate`.
 * Les candidatures en statut terminal (`accepted`, `rejected`) ou `draft` n'ont jamais de relance due.
 */
export function getFollowUpStatus(
  app: Pick<JobApplication, 'status' | 'nextFollowUpDate'>,
  now: Date = new Date(),
  language: Language = 'fr'
): DueDateStatus {
  if (!FOLLOW_UP_ELIGIBLE_STATUSES.has(app.status)) {
    return {
      state: 'none',
      daysUntil: null,
      date: null,
      label: language === 'fr' ? 'Aucune échéance' : 'No due date',
    };
  }
  const rawDate = app.nextFollowUpDate?.trim() || null;
  const daysUntil = getDaysUntilIsoDate(rawDate, now);
  return buildDueDateStatus(rawDate, daysUntil, FOLLOW_UP_DUE_SOON_DAYS, language, {
    overdue: (days) =>
      language === 'fr' ? `Relance en retard de ${days} j` : `Follow-up ${days}d overdue`,
    dueSoon: (days) =>
      language === 'fr'
        ? days === 0
          ? 'Relance à faire aujourd’hui'
          : `Relance dans ${days} j`
        : days === 0
        ? 'Follow-up due today'
        : `Follow-up in ${days}d`,
    scheduled: (date) => (language === 'fr' ? `Relance prévue le ${date}` : `Follow-up on ${date}`),
  });
}

/**
 * Évalue l'état du prochain bilan de carrière à partir de `nextReviewDate`.
 */
export function getCareerReviewStatus(
  nextReviewDate: string | undefined | null,
  now: Date = new Date(),
  language: Language = 'fr'
): DueDateStatus {
  const rawDate = nextReviewDate?.trim() || null;
  const daysUntil = getDaysUntilIsoDate(rawDate, now);
  return buildDueDateStatus(rawDate, daysUntil, CAREER_REVIEW_DUE_SOON_DAYS, language, {
    overdue: (days) =>
      language === 'fr' ? `Bilan en retard de ${days} j` : `Review ${days}d overdue`,
    dueSoon: (days) =>
      language === 'fr' ? `Bilan à prévoir dans ${days} j` : `Review due in ${days}d`,
    scheduled: (date) => (language === 'fr' ? `Bilan prévu le ${date}` : `Review on ${date}`),
  });
}

/**
 * Retourne les candidatures dont la relance est en retard ou imminente, triées par urgence
 * (les plus en retard d'abord), puis par date d'échéance.
 */
export function getDueFollowUpApplications(
  applications: JobApplication[],
  now: Date = new Date(),
  language: Language = 'fr'
): { application: JobApplication; status: DueDateStatus }[] {
  return applications
    .map((application) => ({ application, status: getFollowUpStatus(application, now, language) }))
    .filter(({ status }) => status.state === 'overdue' || status.state === 'due_soon')
    .sort((a, b) => (a.status.daysUntil ?? 0) - (b.status.daysUntil ?? 0));
}
