import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobApplication } from '../../types/tracker';
import type { ContactRecord } from '../contactCrm';
import { CONTACTS_STORAGE_KEY } from '../contactCrm';
import {
  REMINDER_PREF_STORAGE_KEY,
  REMINDER_SENT_STORAGE_KEY,
  buildContactReminderDedupKey,
  buildContactReminderNotificationContent,
  buildReminderDedupKey,
  buildReminderNotificationContent,
  emitDueReminderNotifications,
  filterUnnotifiedContactReminders,
  filterUnnotifiedReminders,
  getDueReminderApplications,
  getDueReminderContacts,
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

const makeContact = (overrides: Partial<ContactRecord> = {}): ContactRecord => ({
  id: 'contact-1',
  name: 'Alice Martin',
  role: 'Tech Recruiter',
  company: 'Acme',
  email: 'alice@acme.com',
  phone: '',
  linkedin: '',
  relationship: 'recruiter',
  notes: '',
  interactions: [],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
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

  it('detects, sorts, deduplicates and formats due CRM contact reminders', () => {
    const contacts: ContactRecord[] = [
      makeContact({ id: 'c-today', name: 'Today Contact', nextFollowUpDate: '2026-12-17' }),
      makeContact({ id: 'c-late-b', name: 'Late B', company: 'Beta', nextFollowUpDate: '2026-12-14' }),
      makeContact({ id: 'c-late-a', name: 'Late A', company: 'Alpha', nextFollowUpDate: '2026-12-14' }),
      makeContact({ id: 'c-future', nextFollowUpDate: '2026-12-20' }),
      makeContact({ id: 'c-invalid', nextFollowUpDate: '2026-02-30' }),
      makeContact({ id: 'c-none' }),
    ];

    const due = getDueReminderContacts(contacts, now);
    expect(due.map((item) => item.contact.id)).toEqual(['c-late-a', 'c-late-b', 'c-today']);
    expect(due[0].daysOverdue).toBe(3);
    expect(due[2].daysOverdue).toBe(0);

    const key = buildContactReminderDedupKey(due[0].contact);
    expect(key).toBe('contact::c-late-a::2026-12-14');
    expect(key).not.toBe(buildReminderDedupKey({ id: 'c-late-a', nextFollowUpDate: '2026-12-14' }));

    expect(filterUnnotifiedContactReminders(due, new Set([key]))).toHaveLength(2);

    const todayFr = buildContactReminderNotificationContent(due[2], 'fr');
    expect(todayFr.title).toContain('Today Contact');
    expect(todayFr.title).toContain('aujourd’hui');
    expect(todayFr.body).toContain('Acme');

    const lateEn = buildContactReminderNotificationContent(due[0], 'en');
    expect(lateEn.title).toContain('Late A');
    expect(lateEn.title).toContain('overdue');
    expect(lateEn.body).toContain('Alpha');
    expect(lateEn.body).toContain('3d');
  });

  it('emits deduplicated notifications for both applications and CRM contacts', () => {
    const created: Array<{ title: string; body?: string; tag?: string }> = [];
    class FakeNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      onclick: (() => void) | null = null;
      constructor(title: string, options?: NotificationOptions) {
        created.push({ title, body: options?.body ?? undefined, tag: options?.tag });
      }
      close() {}
    }
    vi.stubGlobal('window', { Notification: FakeNotification, focus: vi.fn() });
    setReminderPreferenceEnabled(true);

    const apps = [makeApp({ id: 'shared-id', companyName: 'AppCorp', nextFollowUpDate: '2026-12-16' })];
    const contacts = [
      makeContact({ id: 'shared-id', name: 'Bob', company: 'CrmCorp', nextFollowUpDate: '2026-12-16' }),
      makeContact({ id: 'future-c', name: 'Later', nextFollowUpDate: '2026-12-25' }),
    ];

    expect(emitDueReminderNotifications(apps, 'en', now, contacts)).toBe(2);
    expect(created).toHaveLength(2);
    expect(created.map((item) => item.tag)).toEqual([
      'shared-id::2026-12-16',
      'contact::shared-id::2026-12-16',
    ]);

    // Second run is fully deduplicated.
    expect(emitDueReminderNotifications(apps, 'en', now, contacts)).toBe(0);
    expect(created).toHaveLength(2);

    // Default contacts parameter reads from localStorage safely.
    const storedContact = makeContact({ id: 'stored-c', name: 'Stored', nextFollowUpDate: '2026-12-17' });
    localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify([storedContact]));
    expect(emitDueReminderNotifications([], 'fr', now)).toBe(1);
    expect(created[2].tag).toBe('contact::stored-c::2026-12-17');
  });

  it('safely handles missing localStorage when emitting with default contacts', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(isReminderPreferenceEnabled()).toBe(false);
    expect(emitDueReminderNotifications([], 'fr', now)).toBe(0);
  });
});
