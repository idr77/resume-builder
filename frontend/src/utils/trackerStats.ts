import type { ApplicationStatus, JobApplication } from '../types/tracker';
import { parseIsoDateToUtcDay } from './trackerHelpers';

/**
 * Statistiques pures du tracker de candidatures.
 *
 * Toutes les fonctions de ce module sont défensives vis-à-vis de données locales / cloud
 * potentiellement incomplètes ou anciennes (statut inconnu, dates `DD/MM/YYYY` héritées,
 * `appliedDate` absente ou invalide, `interviewSteps` manquant, entrées nulles).
 */

/** Nombre de mois affichés dans le volume mensuel (mois courant inclus). */
export const TRACKER_STATS_MONTH_COUNT = 6;

/** Statuts canoniques connus du tracker, dans l'ordre du cycle de vie. */
export const KNOWN_APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'draft',
  'applied',
  'interviewing',
  'offer',
  'accepted',
  'rejected',
];

/** Types de contrat connus (alignés sur `JobApplication.contractType`). */
export const KNOWN_CONTRACT_TYPES = ['cdi', 'freelance'] as const;

/** Types d'entreprise connus (alignés sur `JobApplication.companyType`). */
export const KNOWN_COMPANY_TYPES = ['startup', 'scaleup', 'pme', 'esn', 'grand_groupe'] as const;

/** Statuts « envoyés » (candidature réellement transmise) : tout sauf `draft`. */
export const SENT_STATUSES: readonly ApplicationStatus[] = [
  'applied',
  'interviewing',
  'offer',
  'accepted',
  'rejected',
];

/**
 * Statuts comptant comme une **réponse** de l'employeur pour le taux de réponse :
 * `interviewing`, `offer`, `accepted` et `rejected`.
 * Un refus est une réponse (même sans entretien) ; un brouillon n'est jamais envoyé.
 */
export const RESPONDED_STATUSES: readonly ApplicationStatus[] = [
  'interviewing',
  'offer',
  'accepted',
  'rejected',
];

/** Statuts « en attente » (envoyés et non terminaux) utilisés pour l'ancienneté moyenne. */
const PENDING_STATUSES: readonly ApplicationStatus[] = ['applied', 'interviewing', 'offer'];

/** Statuts pour lesquels une relance a du sens (aligné sur `trackerHelpers`). */
const FOLLOW_UP_STATUSES: readonly ApplicationStatus[] = ['applied', 'interviewing', 'offer'];

const KNOWN_STATUS_SET: ReadonlySet<string> = new Set<string>(KNOWN_APPLICATION_STATUSES);

export type FunnelStageKey = 'draft' | 'applied' | 'interviewing' | 'offer' | 'accepted';

export interface TrackerStatusBreakdownItem {
  status: ApplicationStatus;
  count: number;
  /** Part du total des candidatures (entier arrondi, 0 si total nul). */
  percent: number;
}

export interface TrackerFunnelStage {
  key: FunnelStageKey;
  /**
   * Nombre de candidatures ayant atteint au moins cette étape (le statut courant est supposé
   * refléter le parcours : une offre implique d'être passé par `applied` et `interviewing`).
   */
  count: number;
  /**
   * Taux de conversion depuis l'étape précédente en pourcentage (entier arrondi),
   * `null` si non calculable (aucune candidature à l'étape précédente, ou étape `draft`/`applied`
   * qui ne font pas partie de la conversion : un brouillon n'est pas envoyé).
   */
  conversionPercent: number | null;
}

export interface TrackerBreakdownItem {
  key: string;
  count: number;
  /** Part du total des candidatures (entier arrondi, 0 si total nul). */
  percent: number;
}

export interface TrackerMonthlyVolumeItem {
  /** Clé `YYYY-MM`. */
  month: string;
  count: number;
}

export interface TrackerStats {
  total: number;
  /** Candidatures réellement envoyées (`status !== 'draft'`, statut connu). */
  sent: number;
  draft: number;
  /** Candidatures envoyées ayant reçu une réponse (entretien, offre, acceptation ou refus). */
  responded: number;
  /** Taux de réponse en % (entier arrondi), `null` si aucune candidature envoyée. */
  responseRate: number | null;
  rejected: number;
  /** Refus sans aucune étape d'entretien enregistrée. */
  rejectedWithoutInterview: number;
  statusBreakdown: TrackerStatusBreakdownItem[];
  funnel: TrackerFunnelStage[];
  /** Étapes d'entretien à venir (statut `pending` avec date valide aujourd'hui ou future). */
  upcomingInterviews: number;
  /** Étapes d'entretien passées (date valide antérieure à aujourd'hui, ou terminées/échouées sans date). */
  pastInterviews: number;
  totalInterviewSteps: number;
  /** Ancienneté moyenne (jours) des candidatures envoyées non terminées, `appliedDate` valide. */
  averagePendingAgeDays: number | null;
  /** Délai moyen (jours) jusqu'à la prochaine relance planifiée (date future ou aujourd'hui). */
  averageDaysToNextFollowUp: number | null;
  contractBreakdown: TrackerBreakdownItem[];
  companyTypeBreakdown: TrackerBreakdownItem[];
  resumeVersionBreakdown: TrackerBreakdownItem[];
  /** Volume de candidatures par mois sur les 6 derniers mois (mois courant inclus). */
  monthlyVolume: TrackerMonthlyVolumeItem[];
  /** Dates `appliedDate` non vides mais illisibles. */
  invalidDateCount: number;
  /** Candidatures dont le statut est absent ou hors référentiel. */
  unknownStatusCount: number;
}

/**
 * Convertit une date locale en numéro de jour UTC (minuit), cohérent avec `parseIsoDateToUtcDay`.
 */
function toUtcDay(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/**
 * Parse une date de candidature au format ISO `YYYY-MM-DD` ou hérité `DD/MM/YYYY`
 * en numéro de jour UTC, ou `null` si absente/invalide.
 */
export function parseApplicationDate(raw?: string | null): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isoDay = parseIsoDateToUtcDay(trimmed);
  if (isoDay !== null) return isoDay;

  const dmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!dmy) return null;

  const day = Number(dmy[1]);
  const month = Number(dmy[2]);
  const year = Number(dmy[3]);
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

/** Clé `YYYY-MM` d'un jour UTC. */
function toMonthKey(utcDay: number): string {
  const date = new Date(utcDay * 86_400_000);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function roundPercent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

function averageOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, value) => acc + value, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

function buildBreakdown(
  counts: Map<string, number>,
  order: readonly string[],
  total: number
): TrackerBreakdownItem[] {
  const items: TrackerBreakdownItem[] = [];
  for (const key of order) {
    const count = counts.get(key) ?? 0;
    if (count > 0) {
      items.push({ key, count, percent: roundPercent(count, total) });
    }
  }
  // Tri décroissant par volume, ordre de référence conservé à volume égal.
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => b.item.count - a.item.count || a.index - b.index)
    .map(({ item }) => item);
}

function isKnownStatus(status: unknown): status is ApplicationStatus {
  return typeof status === 'string' && KNOWN_STATUS_SET.has(status);
}

/**
 * Calcule toutes les statistiques du tracker à partir d'une liste de candidatures.
 *
 * @param applications Liste de candidatures (possiblement vide ou partiellement incomplète).
 * @param now Date de référence (par défaut maintenant) pour les délais et le volume mensuel.
 */
export function computeTrackerStats(
  applications: JobApplication[],
  now: Date = new Date()
): TrackerStats {
  const list = (Array.isArray(applications) ? applications : []).filter(
    (app): app is JobApplication => Boolean(app) && typeof app === 'object'
  );

  const todayDay = toUtcDay(now);
  const total = list.length;

  const statusCounts = new Map<ApplicationStatus, number>();
  let unknownStatusCount = 0;
  let invalidDateCount = 0;
  let rejectedWithoutInterview = 0;
  let totalInterviewSteps = 0;
  let upcomingInterviews = 0;
  let pastInterviews = 0;

  const pendingAges: number[] = [];
  const followUpDelays: number[] = [];

  const contractCounts = new Map<string, number>();
  const companyTypeCounts = new Map<string, number>();
  const resumeVersionCounts = new Map<string, number>();
  const monthlyCounts = new Map<string, number>();

  // Fenêtre glissante des N derniers mois (mois courant inclus).
  const monthKeys: string[] = [];
  for (let offset = TRACKER_STATS_MONTH_COUNT - 1; offset >= 0; offset -= 1) {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    monthKeys.push(
      `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`
    );
  }
  for (const key of monthKeys) monthlyCounts.set(key, 0);

  for (const app of list) {
    const status = app.status;
    if (isKnownStatus(status)) {
      statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
    } else {
      unknownStatusCount += 1;
    }

    // Date de candidature (ISO ou DD/MM/YYYY hérité).
    const rawAppliedDate = typeof app.appliedDate === 'string' ? app.appliedDate.trim() : '';
    const appliedDay = parseApplicationDate(rawAppliedDate);
    if (rawAppliedDate && appliedDay === null) {
      invalidDateCount += 1;
    }
    if (appliedDay !== null) {
      if (monthlyCounts.has(toMonthKey(appliedDay))) {
        const key = toMonthKey(appliedDay);
        monthlyCounts.set(key, (monthlyCounts.get(key) ?? 0) + 1);
      }
      if (isKnownStatus(status) && PENDING_STATUSES.includes(status) && appliedDay <= todayDay) {
        pendingAges.push(todayDay - appliedDay);
      }
    }

    // Délai jusqu'à la prochaine relance planifiée (candidatures actives uniquement).
    if (isKnownStatus(status) && FOLLOW_UP_STATUSES.includes(status)) {
      const followUpDay = parseApplicationDate(app.nextFollowUpDate);
      if (followUpDay !== null) {
        const delay = followUpDay - todayDay;
        if (delay >= 0) followUpDelays.push(delay);
      }
    }

    // Étapes d'entretien.
    const steps = Array.isArray(app.interviewSteps) ? app.interviewSteps : [];
    totalInterviewSteps += steps.length;
    for (const step of steps) {
      if (!step) continue;
      const stepDay = parseApplicationDate(step.date);
      if (stepDay !== null && stepDay < todayDay) {
        pastInterviews += 1;
      } else if (stepDay !== null) {
        if (step.status === 'pending') upcomingInterviews += 1;
      } else if (step.status === 'completed' || step.status === 'failed') {
        pastInterviews += 1;
      }
    }

    if (status === 'rejected' && steps.length === 0) {
      rejectedWithoutInterview += 1;
    }

    // Répartitions.
    if (typeof app.contractType === 'string' && app.contractType) {
      contractCounts.set(app.contractType, (contractCounts.get(app.contractType) ?? 0) + 1);
    }
    if (typeof app.companyType === 'string' && app.companyType) {
      companyTypeCounts.set(app.companyType, (companyTypeCounts.get(app.companyType) ?? 0) + 1);
    }
    if (typeof app.resumeVersionId === 'string' && app.resumeVersionId.trim()) {
      const versionId = app.resumeVersionId.trim();
      resumeVersionCounts.set(versionId, (resumeVersionCounts.get(versionId) ?? 0) + 1);
    }
  }

  const countOf = (status: ApplicationStatus): number => statusCounts.get(status) ?? 0;

  const draft = countOf('draft');
  let sent = 0;
  let responded = 0;
  for (const status of SENT_STATUSES) {
    const count = countOf(status);
    sent += count;
    if (RESPONDED_STATUSES.includes(status)) responded += count;
  }

  const interviewingReached =
    countOf('interviewing') + countOf('offer') + countOf('accepted');
  const offerReached = countOf('offer') + countOf('accepted');
  const acceptedReached = countOf('accepted');

  const funnel: TrackerFunnelStage[] = [
    { key: 'draft', count: draft, conversionPercent: null },
    { key: 'applied', count: sent, conversionPercent: null },
    {
      key: 'interviewing',
      count: interviewingReached,
      conversionPercent: sent > 0 ? roundPercent(interviewingReached, sent) : null,
    },
    {
      key: 'offer',
      count: offerReached,
      conversionPercent:
        interviewingReached > 0 ? roundPercent(offerReached, interviewingReached) : null,
    },
    {
      key: 'accepted',
      count: acceptedReached,
      conversionPercent: offerReached > 0 ? roundPercent(acceptedReached, offerReached) : null,
    },
  ];

  const statusBreakdown: TrackerStatusBreakdownItem[] = KNOWN_APPLICATION_STATUSES.filter(
    (status) => countOf(status) > 0
  ).map((status) => ({
    status,
    count: countOf(status),
    percent: roundPercent(countOf(status), total),
  }));

  const resumeVersionOrder = Array.from(resumeVersionCounts.keys()).sort();

  return {
    total,
    sent,
    draft,
    responded,
    responseRate: sent > 0 ? roundPercent(responded, sent) : null,
    rejected: countOf('rejected'),
    rejectedWithoutInterview,
    statusBreakdown,
    funnel,
    upcomingInterviews,
    pastInterviews,
    totalInterviewSteps,
    averagePendingAgeDays: averageOrNull(pendingAges),
    averageDaysToNextFollowUp: averageOrNull(followUpDelays),
    contractBreakdown: buildBreakdown(contractCounts, KNOWN_CONTRACT_TYPES, total),
    companyTypeBreakdown: buildBreakdown(companyTypeCounts, KNOWN_COMPANY_TYPES, total),
    resumeVersionBreakdown: buildBreakdown(resumeVersionCounts, resumeVersionOrder, total),
    monthlyVolume: monthKeys.map((month) => ({
      month,
      count: monthlyCounts.get(month) ?? 0,
    })),
    invalidDateCount,
    unknownStatusCount,
  };
}
