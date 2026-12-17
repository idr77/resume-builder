import { describe, expect, it } from 'vitest';
import type { JobApplication } from '../../types/tracker';
import { getChatSuggestions } from '../aiChatSuggestions';

const makeApp = (status: JobApplication['status']): JobApplication => ({
  id: 'app-1',
  companyName: 'Acme',
  roleTitle: 'Engineer',
  jobDescription: '',
  appliedDate: '2026-12-01',
  status,
  interviewSteps: [],
});

describe('getChatSuggestions', () => {
  it('returns global portfolio suggestions when no application is open', () => {
    const specs = getChatSuggestions('coach', true, null);
    expect(specs.length).toBeGreaterThanOrEqual(2);
    expect(specs[0].id).toBe('portfolio-review');
    expect(specs[0].prompt).toContain('portefeuille');
  });

  it('adapts coach suggestions to the open application status', () => {
    expect(getChatSuggestions('coach', false, makeApp('applied'))[0].id).toBe('follow-up-message');
    expect(getChatSuggestions('coach', false, makeApp('interviewing'))[0].id).toBe('interview-pitch');
    expect(getChatSuggestions('coach', false, makeApp('offer'))[0].id).toBe('negotiate-offer');
    expect(getChatSuggestions('coach', false, makeApp('rejected'))[0].id).toBe('rejection-debrief');
    expect(getChatSuggestions('coach', false, makeApp('accepted'))[0].id).toBe('career-review');
  });

  it('keeps action-mode suggestions editable and adds career goals when accepted', () => {
    const appliedSpecs = getChatSuggestions('action', true, makeApp('applied'));
    expect(appliedSpecs.map((s) => s.id)).toContain('improve-summary');
    expect(appliedSpecs.map((s) => s.id)).toContain('application-notes');

    const acceptedSpecs = getChatSuggestions('action', true, makeApp('accepted'));
    expect(acceptedSpecs.map((s) => s.id)).toContain('career-tracking-goals');
    expect(acceptedSpecs.map((s) => s.id)).not.toContain('application-notes');
  });
});
