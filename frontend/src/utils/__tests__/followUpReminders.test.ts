import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobApplication } from '../../types/tracker';
import {
  REMINDER_PREF_STORAGE_KEY,
  REMINDER_SENT_STORAGE_KEY,
  buildReminderDedupKey,
  buildReminderNotificationContent,
  emitDueReminderNotifications,
  filterUnnotifiedReminders,
  getDueReminderApplications,
  isReminderPreferenceEnabled,
  markReminderNotified,
  setReminderPreferenceEnabled,
} from '../followUpReminders';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const makeApp = (overrides: Partial<JobApplication> = {}): JobApplication => ({
  id: 'app-1',
  companyName: 'Acme',
  roleTitle: 'Engineer',
  jobDescription: '',
  appliedDate: '2026-12-01',
  status: 'applied',
  interviewSteps: [],
  ...overrides,
});

describe('followUpReminders helpers', () => {
  const now = new Date(2026, 11, 17, 10, 30); // 2026-12-17 local

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persists preference in localStorage and defaults to disabled when absent', () => {
    expect(isReminderPreferenceEnabled()).toBe(false);
    expect(localStorage.getItem(REMINDER_PREF_STORAGE_KEY)).toBeNull();
    setReminderPreferenceEnabled(true);
    expect(isReminderPreferenceEnabled()).toBe(true);
    setReminderPreferenceEnabled(false);
    expect(isReminderPreferenceEnabled()).toBe(false);
  });

  it('detects overdue and due-today follow-ups for active statuses only', () => {
    const apps: JobApplication[] = [
      makeApp({ id: 'overdue', nextFollowUpDate: '2026-12-15' }),
      makeApp({ id: 'today', status: 'interviewing', nextFollowUpDate: '2026-12-17' }),
      makeApp({ id: 'future', nextFollowUpDate: '2026-12-20' }),
      makeApp({ id: 'rejected', status: 'rejected', nextFollowUpDate: '2026-12-10' }),
      makeApp({ id: 'accepted', status: 'accepted', nextFollowUpDate: '2026-12-10' }),
      makeApp({ id: 'draft', status: 'draft', nextFollowUpDate: '2026-12-10' }),
      makeApp({ id: 'invalid', nextFollowUpDate: 'not-a-date' }),
      makeApp({ id: 'none' }),
    ];

    const due = getDueReminderApplications(apps, now);
    expect(due.map((item) => item.application.id)).toEqual(['overdue', 'today']);
    expect(due[0].daysOverdue).toBe(2);
    expect(due[1].daysOverdue).toBe(0);
  });

  it('deduplicates notifications per application and follow-up date', () => {
    const due = getDueReminderApplications(
      [makeApp({ id: 'a1', nextFollowUpDate: '2026-12-16' })],
      now
    );
    const key = buildReminderDedupKey(due[0].application);
    expect(key).toBe('a1::2026-12-16');

    expect(filterUnnotifiedReminders(due, new Set())).toHaveLength(1);
    expect(filterUnnotifiedReminders(due, new Set([key]))).toHaveLength(0);

    markReminderNotified(key);
    expect(filterUnnotifiedReminders(due)).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(REMINDER_SENT_STORAGE_KEY) ?? '[]')).toEqual([key]);
  });

  it('builds bilingual notification content for today and overdue reminders', () => {
    const due = getDueReminderApplications(
      [
        makeApp({ id: 'today', nextFollowUpDate: '2026-12-17' }),
        makeApp({ id: 'late', companyName: 'Beta', roleTitle: 'Lead', nextFollowUpDate: '2026-12-14' }),
      ],
      now
    );

    expect(due.map((item) => item.application.id)).toEqual(['late', 'today']);

    const todayFr = buildReminderNotificationContent(due[1], 'fr');
    expect(todayFr.title).toContain('aujourd’hui');
    expect(todayFr.title).toContain('Acme');
    expect(todayFr.body).toContain('Engineer');

    const lateEn = buildReminderNotificationContent(due[0], 'en');
    expect(lateEn.title).toContain('overdue');
    expect(lateEn.body).toContain('3d');
  });

  it('emits at most one notification per application and date, and respects permission', () => {
    const created: Array<{ title: string; body?: string }> = [];
    class FakeNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      onclick: (() => void) | null = null;
      constructor(title: string, options?: NotificationOptions) {
        created.push({ title, body: options?.body ?? undefined });
      }
      close() {}
    }
    vi.stubGlobal('window', { Notification: FakeNotification, focus: vi.fn() });

    const apps = [makeApp({ id: 'a1', nextFollowUpDate: '2026-12-16' })];

    // Pref disabled: nothing emitted.
    expect(emitDueReminderNotifications(apps, 'fr', now)).toBe(0);
    expect(created).toHaveLength(0);

    setReminderPreferenceEnabled(true);
    expect(emitDueReminderNotifications(apps, 'fr', now)).toBe(1);
    expect(created).toHaveLength(1);
    expect(created[0].title).toContain('Acme');

    // Same application & date: deduplicated on second run.
    expect(emitDueReminderNotifications(apps, 'fr', now)).toBe(0);
    expect(created).toHaveLength(1);

    // A new follow-up date triggers a new notification.
    const moved = [makeApp({ id: 'a1', nextFollowUpDate: '2026-12-17' })];
    expect(emitDueReminderNotifications(moved, 'fr', now)).toBe(1);
    expect(created).toHaveLength(2);

    // Permission denied: no emission even if preference enabled.
    FakeNotification.permission = 'denied';
    const other = [makeApp({ id: 'a2', nextFollowUpDate: '2026-12-15' })];
    expect(emitDueReminderNotifications(other, 'fr', now)).toBe(0);
    expect(created).toHaveLength(2);
  });
});
