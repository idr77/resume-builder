import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobApplication } from '../../types/tracker';
import {
  CAREER_REVIEW_DUE_SOON_DAYS,
  FOLLOW_UP_DUE_SOON_DAYS,
  getCareerReviewStatus,
  getDaysUntilIsoDate,
  getDueFollowUpApplications,
  getFollowUpStatus,
  parseIsoDateToUtcDay,
} from '../trackerHelpers';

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

describe('Follow-up date helpers', () => {
  const now = new Date(2026, 11, 17, 10, 30); // 2026-12-17 local

  it('parses valid ISO dates and rejects invalid ones', () => {
    expect(parseIsoDateToUtcDay('2026-12-17')).not.toBeNull();
    expect(parseIsoDateToUtcDay('2026-02-30')).toBeNull();
    expect(parseIsoDateToUtcDay('17/12/2026')).toBeNull();
    expect(parseIsoDateToUtcDay('')).toBeNull();
    expect(getDaysUntilIsoDate('2026-12-20', now)).toBe(3);
    expect(getDaysUntilIsoDate('2026-12-15', now)).toBe(-2);
  });

  it('flags overdue and due-soon follow-ups for active applications', () => {
    const overdue = getFollowUpStatus(
      { status: 'applied', nextFollowUpDate: '2026-12-15' },
      now,
      'fr'
    );
    expect(overdue.state).toBe('overdue');
    expect(overdue.daysUntil).toBe(-2);
    expect(overdue.label).toContain('retard');

    const dueSoon = getFollowUpStatus(
      { status: 'interviewing', nextFollowUpDate: '2026-12-18' },
      now,
      'en'
    );
    expect(dueSoon.state).toBe('due_soon');
    expect(dueSoon.daysUntil).toBe(1);

    const scheduled = getFollowUpStatus(
      { status: 'offer', nextFollowUpDate: '2026-12-30' },
      now,
      'fr'
    );
    expect(scheduled.state).toBe('scheduled');
    expect(scheduled.daysUntil).toBe(13);
    expect(FOLLOW_UP_DUE_SOON_DAYS).toBe(3);
  });

  it('ignores terminal or draft statuses and missing dates', () => {
    expect(
      getFollowUpStatus({ status: 'rejected', nextFollowUpDate: '2026-12-01' }, now).state
    ).toBe('none');
    expect(
      getFollowUpStatus({ status: 'accepted', nextFollowUpDate: '2026-12-01' }, now).state
    ).toBe('none');
    expect(getFollowUpStatus({ status: 'applied', nextFollowUpDate: undefined }, now).state).toBe(
      'none'
    );
  });

  it('returns due follow-ups sorted by urgency', () => {
    const apps = [
      makeApp({ id: 'a', nextFollowUpDate: '2026-12-30' }),
      makeApp({ id: 'b', nextFollowUpDate: '2026-12-12' }),
      makeApp({ id: 'c', nextFollowUpDate: '2026-12-17' }),
      makeApp({ id: 'd', status: 'rejected', nextFollowUpDate: '2026-12-01' }),
    ];
    const due = getDueFollowUpApplications(apps, now, 'fr');
    expect(due.map((d) => d.application.id)).toEqual(['b', 'c']);
  });
});

describe('Career review status helpers', () => {
  const now = new Date(2026, 11, 17);

  it('detects missing, upcoming, due-soon and overdue review dates', () => {
    expect(getCareerReviewStatus(undefined, now).state).toBe('none');
    const overdue = getCareerReviewStatus('2026-11-01', now, 'fr');
    expect(overdue.state).toBe('overdue');
    expect(overdue.label).toContain('Bilan');
    const dueSoon = getCareerReviewStatus('2027-01-05', now, 'en');
    expect(dueSoon.state).toBe('due_soon');
    const scheduled = getCareerReviewStatus('2027-03-01', now, 'fr');
    expect(scheduled.state).toBe('scheduled');
    expect(CAREER_REVIEW_DUE_SOON_DAYS).toBe(30);
  });
});
