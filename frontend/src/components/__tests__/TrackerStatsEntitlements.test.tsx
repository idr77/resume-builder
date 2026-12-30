// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JobApplication } from '../../types/tracker';
import { demoResumeState, type ResumeData } from '../../types/resume';

const mocks = vi.hoisted(() => ({
  openUpgradeModal: vi.fn(),
  canUseFeature: vi.fn((feature: string) => feature !== 'skill_gap_analysis'),
}));

vi.mock('../Billing/EntitlementsContext', () => ({
  useEntitlements: () => ({
    canUseFeature: mocks.canUseFeature,
    openUpgradeModal: mocks.openUpgradeModal,
    freemiumEnabled: true,
    isPro: false,
  }),
}));

import { TrackerStats } from '../Tracker/TrackerStats';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const NOW = new Date(2026, 11, 18, 10, 0, 0);

const applications: JobApplication[] = [
  {
    id: 'app-1',
    companyName: 'Doctolib',
    roleTitle: 'Lead React',
    jobDescription: 'Nous recherchons React, Docker et Kubernetes.',
    appliedDate: '2026-12-01',
    status: 'interviewing',
    contractType: 'cdi',
    companyType: 'scaleup',
    resumeVersionId: 'v1',
    nextFollowUpDate: '2026-12-20',
    interviewSteps: [],
  },
];

const activeResume: ResumeData = {
  ...demoResumeState,
  language: 'fr',
  summary: 'Développeur frontend.',
  experience: [],
  education: [],
  skills: [{ id: 'sk-1', name: 'React' }],
  resumeLanguages: [],
};

describe('Tracker/TrackerStats — gating Pro Skill Gap (US-F66)', () => {
  it('affiche la carte teaser Pro au lieu de la liste Skill Gap pour un compte Free', () => {
    render(
      <TrackerStats
        applications={applications}
        language="fr"
        now={NOW}
        activeResumeData={activeResume}
        wishlistOffers={[]}
      />
    );

    // Les statistiques principales restent visibles en Free
    expect(screen.getByTestId('tracker-stats-kpi-total')).toHaveTextContent('1');
    expect(screen.getByTestId('tracker-stats-funnel')).toBeInTheDocument();

    // La carte Skill Gap affiche un teaser Pro sans révéler la liste détaillée
    const lockedCard = screen.getByTestId('tracker-stats-skill-gap-locked');
    expect(lockedCard).toHaveTextContent('Skill Gap sur vos offres ciblées');
    expect(lockedCard).toHaveTextContent('Pro');
    expect(lockedCard).toHaveTextContent('1 offre(s) prête(s) à analyser');
    expect(screen.queryByTestId('skill-gap-list')).toBeNull();

    // Le CTA ouvre la modale d'upgrade sur la bonne feature key
    fireEvent.click(screen.getByTestId('skill-gap-unlock-pro'));
    expect(mocks.openUpgradeModal).toHaveBeenCalledTimes(1);
    expect(mocks.openUpgradeModal).toHaveBeenCalledWith('skill_gap_analysis');
  });
});
