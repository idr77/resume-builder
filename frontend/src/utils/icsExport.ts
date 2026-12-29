import type { JobApplication } from '../types/tracker';
import type { Language } from '../types/resume';
import { getTranslation } from '../i18n/translations';
import { loadContacts, type ContactRecord } from './contactCrm';
import { parseIsoDateToUtcDay } from './trackerHelpers';

/** Statuts pour lesquels une relance est exportée dans l'agenda. */
const CALENDAR_FOLLOW_UP_STATUSES: ReadonlySet<JobApplication['status']> = new Set([
  'applied',
  'interviewing',
  'offer',
]);

const CRLF = '\r\n';
const MAX_LINE_LENGTH = 73;

export interface CalendarEventInput {
  uid: string;
  /** Date locale `YYYY-MM-DD` (journée entière). */
  date: string;
  summary: string;
  description?: string;
}

/** Échappe une valeur texte iCalendar (RFC 5545 §3.3.11). */
export function escapeIcsText(value: string): string {
  return (value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n/g, '\\n')
    .replace(/\r/g, '\\n')
    .replace(/\n/g, '\\n');
}

/** Convertit une date `YYYY-MM-DD` en date iCalendar `YYYYMMDD` ; `null` si invalide. */
export function formatIcsDate(raw?: string | null): string | null {
  const normalized = raw?.trim();
  if (!normalized) return null;
  if (parseIsoDateToUtcDay(normalized) === null) return null;
  return normalized.replace(/-/g, '');
}

/** Calcule le lendemain (DTEND exclusif) d'une date `YYYY-MM-DD`. */
function nextIcsDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const y = String(next.getUTCFullYear()).padStart(4, '0');
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/** Replie une ligne iCalendar à 75 octets (RFC 5545 §3.1), sans couper un caractère UTF-8. */
export function foldIcsLine(line: string): string {
  if (line.length <= MAX_LINE_LENGTH) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (currentBytes + bytes > MAX_LINE_LENGTH) {
      parts.push(current);
      current = ' ' + char;
      currentBytes = 1 + bytes;
      continue;
    }
    current += char;
    currentBytes += bytes;
  }
  if (current) parts.push(current);
  return parts.join(CRLF);
}

/** Sérialise un VEVENT journée entière. */
export function buildVEvent(event: CalendarEventInput): string[] {
  const start = formatIcsDate(event.date);
  if (!start) return [];
  const lines = [
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    'DTSTAMP:19700101T000000Z',
  ];
  lines.push(`DTSTART;VALUE=DATE:${start}`);
  lines.push(`DTEND;VALUE=DATE:${nextIcsDate(event.date)}`);
  lines.push(`SUMMARY:${escapeIcsText(event.summary)}`);
  if (event.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  }
  lines.push('TRANSP:TRANSPARENT');
  lines.push('END:VEVENT');
  return lines;
}

/**
 * Construit les événements d'agenda à partir des candidatures et des contacts CRM :
 * relances à venir (aujourd'hui inclus) des candidatures actives, étapes d'entretien datées
 * et relances CRM à venir.
 */
export function buildCalendarEvents(
  applications: JobApplication[],
  language: Language,
  now: Date = new Date(),
  contacts: ContactRecord[] = loadContacts()
): CalendarEventInput[] {
  const t = getTranslation(language).followUpReminders;
  const todayDay = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000
  );
  const events: CalendarEventInput[] = [];

  for (const app of applications) {
    const company = app.companyName || '—';
    const role = app.roleTitle || '—';

    if (CALENDAR_FOLLOW_UP_STATUSES.has(app.status)) {
      const rawDate = app.nextFollowUpDate?.trim();
      const day = parseIsoDateToUtcDay(rawDate);
      if (rawDate && day !== null && day >= todayDay) {
        events.push({
          uid: `follow-up-${app.id}@resumebuilder`,
          date: rawDate,
          summary: t.icsFollowUpSummary.replace('{company}', company).replace('{role}', role),
          description: t.icsFollowUpDescription
            .replace('{company}', company)
            .replace('{role}', role),
        });
      }
    }

    for (const step of app.interviewSteps ?? []) {
      const stepDate = step.date?.trim();
      if (!stepDate || formatIcsDate(stepDate) === null) continue;
      events.push({
        uid: `interview-${app.id}-${step.id}@resumebuilder`,
        date: stepDate,
        summary: t.icsInterviewSummary
          .replace('{title}', step.title || '—')
          .replace('{company}', company),
        description: t.icsInterviewDescription
          .replace('{title}', step.title || '—')
          .replace('{company}', company)
          .replace('{role}', role),
      });
    }
  }

  for (const contact of contacts) {
    const rawDate = contact.nextFollowUpDate?.trim();
    const day = parseIsoDateToUtcDay(rawDate);
    if (!rawDate || day === null || day < todayDay) continue;
    const name = contact.name?.trim() || '—';
    const company = contact.company?.trim() || '—';
    const role = contact.role?.trim() || '—';
    events.push({
      uid: `contact-follow-up-${contact.id}@resumebuilder`,
      date: rawDate,
      summary: t.icsContactFollowUpSummary
        .replace('{name}', name)
        .replace('{company}', company),
      description: t.icsContactFollowUpDescription
        .replace('{name}', name)
        .replace('{role}', role)
        .replace('{company}', company),
    });
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

/** Génère le contenu complet d'un fichier iCalendar valide (VCALENDAR). */
export function buildIcsFromApplications(
  applications: JobApplication[],
  language: Language,
  now: Date = new Date(),
  contacts: ContactRecord[] = loadContacts()
): string {
  const t = getTranslation(language).followUpReminders;
  const events = buildCalendarEvents(applications, language, now, contacts);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ResumeBuilder//ActiveFollowUps//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(t.icsCalendarName)}`,
  ];
  for (const event of events) {
    lines.push(...buildVEvent(event));
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}

/** Déclenche le téléchargement d'un contenu iCalendar via Blob (no-op hors navigateur). */
export function downloadIcsFile(filename: string, content: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}
