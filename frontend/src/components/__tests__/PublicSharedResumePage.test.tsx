// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PublicSharedResumePage from '../PublicShare/PublicSharedResumePage';
import { apiService } from '../../utils/apiService';
import { PublicShareError } from '../../utils/publicShare';
import type { ResumeData } from '../../types/resume';

const VALID_TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';

const sharedResumeData = {
  language: 'en',
  personalInfo: {
    fullName: 'Ada Lovelace',
    jobTitle: 'Principal Engineer',
    email: 'ada@example.com',
    phone: '+33 1 23 45 67 89',
    location: 'Paris, France',
    linkedin: 'linkedin.com/in/ada',
  },
  summary: 'Analytical engine enthusiast.',
  experience: [
    {
      id: 'exp-1',
      company: 'Analytical Engines Ltd',
      role: 'Lead Architect',
      location: 'London',
      startDate: '2020',
      endDate: '',
      current: true,
      description: '• Designed the first algorithm.\n• Mentored the team.',
    },
  ],
  education: [
    {
      id: 'edu-1',
      school: 'University of London',
      degree: 'B.S. Mathematics',
      startDate: '2012',
      endDate: '2016',
      description: 'Graduated with honors.',
    },
  ],
  skills: [
    { id: 's1', name: 'Algorithms' },
    { id: 's2', name: 'Calculus' },
  ],
  resumeLanguages: [
    { id: 'l1', name: 'English', level: 3 },
    { id: 'l2', name: 'French', level: 2 },
  ],
  interests: [{ id: 'i1', name: 'Music' }],
  certifications: [
    { id: 'c1', name: 'Cloud Architect', issuer: 'ACME', date: '2021' },
  ],
  projects: [
    { id: 'p1', name: 'Difference Engine', period: '2019', description: 'Mechanical computation.' },
  ],
} as unknown as ResumeData;

describe('PublicSharedResumePage — read-only public render', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads the token and renders every resume section without any auth UI', async () => {
    vi.spyOn(apiService, 'fetchPublicResume').mockResolvedValue({
      name: 'CV Public',
      language: 'en',
      resumeData: sharedResumeData,
      expiresAt: null,
      updatedAt: '2026-12-18T10:00:00Z',
    });

    render(<PublicSharedResumePage token={VALID_TOKEN} />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByText('Principal Engineer')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Professional Summary' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Experience' })).toBeInTheDocument();
    expect(screen.getByText('Lead Architect')).toBeInTheDocument();
    expect(screen.getByText('Analytical Engines Ltd · London')).toBeInTheDocument();
    expect(screen.getByText('2020 – Present')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Education' })).toBeInTheDocument();
    expect(screen.getByText('B.S. Mathematics')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument();
    expect(screen.getByText('Algorithms')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Languages' })).toBeInTheDocument();
    expect(screen.getByText('Fluent')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Certifications' })).toBeInTheDocument();
    expect(screen.getByText('Cloud Architect')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Projects' })).toBeInTheDocument();
    expect(screen.getByText('Difference Engine')).toBeInTheDocument();
    expect(screen.getByText('Shared via ResumeBuilder')).toBeInTheDocument();

    // No edit / login navigation controls on the public page.
    expect(screen.queryByRole('button', { name: /^(sign in|log in|edit|save)$/i })).not.toBeInTheDocument();
    expect(apiService.fetchPublicResume).toHaveBeenCalledWith(VALID_TOKEN);
  });

  it('calls window.print when the Print / PDF button is clicked', async () => {
    vi.spyOn(apiService, 'fetchPublicResume').mockResolvedValue({
      name: 'CV Public',
      language: 'en',
      resumeData: sharedResumeData,
      expiresAt: null,
      updatedAt: '2026-12-18T10:00:00Z',
    });
    const printSpy = vi.fn();
    vi.stubGlobal('print', printSpy);

    render(<PublicSharedResumePage token={VALID_TOKEN} />);
    const printButton = await screen.findByRole('button', { name: 'Print this resume or save it as PDF' });
    fireEvent.click(printButton);

    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('shows a generic unavailable state for unknown/expired/revoked links', async () => {
    vi.spyOn(apiService, 'fetchPublicResume').mockRejectedValue(
      new PublicShareError('Ce lien de partage est introuvable ou n’est plus actif.', 404, 'SHARE_NOT_FOUND')
    );

    render(<PublicSharedResumePage token={VALID_TOKEN} />);

    expect(await screen.findByText('Link unavailable')).toBeInTheDocument();
    expect(
      screen.getByText('This share link is unknown, expired or has been revoked by its owner.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Print/ })).not.toBeInTheDocument();
  });

  it('rejects a malformed token without calling the API', async () => {
    const spy = vi.spyOn(apiService, 'fetchPublicResume');

    render(<PublicSharedResumePage token="not-a-valid-token" />);

    expect(await screen.findByText('Link unavailable')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });
});
