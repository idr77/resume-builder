import { describe, expect, it } from 'vitest';
import type { JobApplication } from '../../types/tracker';
import type { ContactRecord } from '../contactCrm';
import {
  buildCalendarEvents,
  buildIcsFromApplications,
  escapeIcsText,
  foldIcsLine,
  formatIcsDate,
} from '../icsExport';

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
  role: 'Hiring Manager',
  company: 'Acme',
  email: 'alice@acme.com',
  phone: '',
  linkedin: '',
  relationship: 'hiring_manager',
  notes: '',
  interactions: [],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

describe('icsExport helpers', () => {
  const now = new Date(2026, 11, 17, 10, 30); // 2026-12-17 local

  it('escapes special iCalendar characters', () => {
    expect(escapeIcsText('Acme; Inc, "Lab"\\x\nLine')).toBe('Acme\\; Inc\\, "Lab"\\\\x\\nLine');
  });

  it('formats and validates ISO dates', () => {
    expect(formatIcsDate('2026-12-20')).toBe('20261220');
    expect(formatIcsDate('2026-02-30')).toBeNull();
    expect(formatIcsDate('')).toBeNull();
    expect(formatIcsDate(undefined)).toBeNull();
  });

  it('folds long lines at 75 octets with a leading space', () => {
    const line = `DESCRIPTION:${'a'.repeat(120)}`;
    const folded = foldIcsLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.slice(1).every((part) => part.startsWith(' '))).toBe(true);
    const unfolded = parts.map((part, index) => (index === 0 ? part : part.slice(1))).join('');
    expect(unfolded).toBe(line);
  });

  it('builds upcoming follow-up and interview events with stable UIDs', () => {
    const apps = [
      makeApp({
        id: 'a1',
        nextFollowUpDate: '2026-12-20',
        interviewSteps: [
          { id: 's1', title: 'Entretien RH', date: '2026-12-18', status: 'pending', notes: '' },
          { id: 's2', title: 'Sans date', status: 'pending', notes: '' },
        ],
      }),
      makeApp({ id: 'past', nextFollowUpDate: '2026-12-10' }),
      makeApp({ id: 'rejected', status: 'rejected', nextFollowUpDate: '2026-12-25' }),
    ];

    const events = buildCalendarEvents(apps, 'fr', now);
    expect(events.map((e) => e.uid)).toEqual([
      'interview-a1-s1@resumebuilder',
      'follow-up-a1@resumebuilder',
    ]);
    expect(events[1].date).toBe('2026-12-20');
    expect(events[1].summary).toContain('Acme');
    expect(events[1].summary).toContain('Engineer');
    expect(events[1].description).toContain('Engineer');

    const again = buildCalendarEvents(apps, 'fr', now);
    expect(again.map((e) => e.uid)).toEqual(events.map((e) => e.uid));
  });

  it('produces a valid VCALENDAR with CRLF and VEVENT blocks', () => {
    const ics = buildIcsFromApplications(
      [
        makeApp({
          id: 'a1',
          companyName: 'Acme; Inc',
          nextFollowUpDate: '2026-12-20',
          interviewSteps: [
            { id: 's1', title: 'Entretien RH', date: '2026-12-18', status: 'pending', notes: '' },
          ],
        }),
      ],
      'en',
      now
    );

    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('PRODID:');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('UID:follow-up-a1@resumebuilder');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220');
    expect(ics).toContain('DTEND;VALUE=DATE:20261221');
    expect(ics).toContain('UID:interview-a1-s1@resumebuilder');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261218');
    expect(ics).toContain('SUMMARY:Follow-up — Acme\\; Inc (Engineer)');
    expect(ics).toContain('SUMMARY:Interview — Entretien RH (Acme\\; Inc)');
    expect(ics).not.toContain('\n\n');
  });

  it('includes upcoming CRM contact follow-ups with stable UID and excludes past ones', () => {
    const contacts: ContactRecord[] = [
      makeContact({
        id: 'c-upcoming',
        name: 'Alice; Martin',
        role: 'VP, Engineering',
        company: 'Acme\\Lab',
        nextFollowUpDate: '2026-12-19',
      }),
      makeContact({
        id: 'c-today',
        name: 'Bob',
        role: 'Recruiter',
        company: 'Beta',
        nextFollowUpDate: '2026-12-17',
      }),
      makeContact({ id: 'c-past', nextFollowUpDate: '2026-12-10' }),
      makeContact({ id: 'c-invalid', nextFollowUpDate: 'not-a-date' }),
      makeContact({ id: 'c-none' }),
    ];

    const events = buildCalendarEvents([], 'fr', now, contacts);
    expect(events.map((e) => e.uid)).toEqual([
      'contact-follow-up-c-today@resumebuilder',
      'contact-follow-up-c-upcoming@resumebuilder',
    ]);
    expect(events[1].summary).toContain('Alice; Martin');
    expect(events[1].description).toContain('VP, Engineering');
    expect(events[1].description).toContain('Acme\\Lab');

    const ics = buildIcsFromApplications([], 'en', now, contacts);
    const unfoldedIcs = ics.replace(/\r\n /g, '');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('UID:contact-follow-up-c-upcoming@resumebuilder');
    expect(unfoldedIcs).toContain('SUMMARY:CRM Follow-up — Alice\\; Martin (Acme\\\\Lab)');
    expect(unfoldedIcs).toContain(
      'DESCRIPTION:Follow up with Alice\\; Martin (VP\\, Engineering) at Acme\\\\Lab.'
    );
  });
});
