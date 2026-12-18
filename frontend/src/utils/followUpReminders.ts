import type { JobApplication } from '../types/tracker';
import type { Language } from '../types/resume';
import { getTranslation } from '../i18n/translations';
import { getDaysUntilIsoDate, parseIsoDateToUtcDay } from './trackerHelpers';

/** Préférence utilisateur : rappels navigateur activés (rétrocompatible : absent = désactivés). */
export const REMINDER_PREF_STORAGE_KEY = 'ats_follow_up_notifications_enabled';
/** Déduplication persistée des notifications émises, indexées par `applicationId::dateRelance`. */
export const REMINDER_SENT_STORAGE_KEY = 'ats_follow_up_notifications_sent';

/** Statuts non terminaux pour lesquels une relance active a du sens. */
const ACTIVE_REMINDER_STATUSES: ReadonlySet<JobApplication['status']> = new Set([
  'applied',
  'interviewing',
  'offer',
]);

/** Plafond de clés conservées dans l'historique de déduplication. */
const MAX_SENT_KEYS = 500;

export type NotificationPermissionState = NotificationPermission | 'unsupported';

export interface DueReminder {
  application: JobApplication;
  /** Date normalisée `YYYY-MM-DD` de la relance. */
  date: string;
  /** Jours de retard (0 = relance prévue aujourd'hui). */
  daysOverdue: number;
}

export interface ReminderNotificationContent {
  title: string;
  body: string;
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/** Indique si l'API Notification est disponible dans l'environnement courant. */
export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.Notification !== 'undefined';
}

/** Retourne l'état de permission courant (ou `'unsupported'`). */
export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

/** Préférence persistée : true uniquement si explicitement activée par l'utilisateur. */
export function isReminderPreferenceEnabled(): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    return storage.getItem(REMINDER_PREF_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setReminderPreferenceEnabled(enabled: boolean): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(REMINDER_PREF_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // stockage indisponible (navigation privée, quota) : la préférence reste en mémoire
  }
}

/** Clé de déduplication stable pour une candidature et sa date de relance. */
export function buildReminderDedupKey(app: Pick<JobApplication, 'id' | 'nextFollowUpDate'>): string {
  return `${app.id}::${(app.nextFollowUpDate ?? '').trim()}`;
}

export function getNotifiedReminderKeys(): Set<string> {
  const storage = getStorage();
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(REMINDER_SENT_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function markReminderNotified(key: string): void {
  const storage = getStorage();
  if (!storage) return;
  const keys = Array.from(getNotifiedReminderKeys());
  if (keys.includes(key)) return;
  keys.push(key);
  const trimmed = keys.slice(-MAX_SENT_KEYS);
  try {
    storage.setItem(REMINDER_SENT_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // best-effort : en cas d'échec, la dédup retombe sur la mémoire de la session
  }
}

/**
 * Retourne les candidatures actives dont la relance est due (aujourd'hui ou en retard),
 * triées de la plus en retard à la plus récente, sans déduplication.
 */
export function getDueReminderApplications(
  applications: JobApplication[],
  now: Date = new Date()
): DueReminder[] {
  const due: DueReminder[] = [];
  for (const application of applications) {
    if (!ACTIVE_REMINDER_STATUSES.has(application.status)) continue;
    const rawDate = application.nextFollowUpDate?.trim();
    if (!rawDate || parseIsoDateToUtcDay(rawDate) === null) continue;
    const daysUntil = getDaysUntilIsoDate(rawDate, now);
    if (daysUntil === null || daysUntil > 0) continue;
    due.push({ application, date: rawDate, daysOverdue: Math.abs(daysUntil) });
  }
  return due.sort(
    (a, b) => b.daysOverdue - a.daysOverdue || a.application.id.localeCompare(b.application.id)
  );
}

/** Filtre les relances dues en retirant celles déjà notifiées pour cette date. */
export function filterUnnotifiedReminders(
  due: DueReminder[],
  notifiedKeys: Set<string> = getNotifiedReminderKeys()
): DueReminder[] {
  return due.filter((item) => !notifiedKeys.has(buildReminderDedupKey(item.application)));
}

/** Construit le titre et le corps bilingues d'une notification de relance. */
export function buildReminderNotificationContent(
  item: DueReminder,
  language: Language
): ReminderNotificationContent {
  const t = getTranslation(language).followUpReminders;
  const company = item.application.companyName || '—';
  const role = item.application.roleTitle || '—';
  const title =
    item.daysOverdue === 0
      ? t.notificationTitleToday.replace('{company}', company)
      : t.notificationTitleOverdue.replace('{company}', company);
  const body =
    item.daysOverdue === 0
      ? t.notificationBodyToday.replace('{role}', role).replace('{company}', company)
      : t.notificationBodyOverdue
          .replace('{role}', role)
          .replace('{company}', company)
          .replace('{days}', String(item.daysOverdue));
  return { title, body };
}

/**
 * Émet au plus une notification navigateur par candidature et par date de relance.
 * Retourne le nombre de notifications effectivement émises.
 */
export function emitDueReminderNotifications(
  applications: JobApplication[],
  language: Language,
  now: Date = new Date()
): number {
  if (!isReminderPreferenceEnabled()) return 0;
  if (getNotificationPermission() !== 'granted') return 0;

  const pending = filterUnnotifiedReminders(getDueReminderApplications(applications, now));
  let emitted = 0;

  for (const item of pending) {
    const { title, body } = buildReminderNotificationContent(item, language);
    try {
      const notification = new window.Notification(title, {
        body,
        tag: buildReminderDedupKey(item.application),
      });
      notification.onclick = () => {
        if (typeof window.focus === 'function') window.focus();
        if (typeof notification.close === 'function') notification.close();
      };
      markReminderNotified(buildReminderDedupKey(item.application));
      emitted += 1;
    } catch {
      // notification refusée par le navigateur : on n'empêche pas les suivantes
    }
  }

  return emitted;
}
