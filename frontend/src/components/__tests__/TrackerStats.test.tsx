// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JobApplication } from '../../types/tracker';
import { demoResumeState, type ResumeData } from '../../types/resume';
import { createWishlistOffer } from '../../utils/wishlist';
import { TrackerStats } from '../Tracker/TrackerStats';

afterEach(() => {
  cleanup();
});

const NOW = new Date(2026, 11, 18, 10, 0, 0);

const applications: JobApplication[] = [
  {
    id: 'app-1',
    companyName: 'Doctolib',
    roleTitle: 'Lead React',
    jobDescription: '',
    appliedDate: '2026-12-01',
    status: 'interviewing',
    contractType: 'cdi',
    companyType: 'scaleup',
    resumeVersionId: 'v1',
    nextFollowUpDate: '2026-12-20',
    interviewSteps: [
      { id: 's1', title: 'Tech', date: '2026-12-22', status: 'pending', notes: '' },
      { id: 's2', title: 'RH', date: '2026-12-05', status: 'completed', notes: '' },
    ],
  },
  {
    id: 'app-2',
    companyName: 'Alan',
    roleTitle: 'Frontend Engineer',
    jobDescription: '',
    appliedDate: '2026-11-20',
    status: 'applied',
    contractType: 'freelance',
    companyType: 'startup',
    interviewSteps: [],
  },
];

describe('Tracker/TrackerStats — rendu', () => {
  it('affiche un EmptyState avec CTA quand aucune candidature n’existe', () => {
    const onAdd = vi.fn();
    render(
      <TrackerStats
        applications={[]}
        language="fr"
        onAddApplication={onAdd}
        now={NOW}
      />
    );

    expect(screen.getByText('Aucune statistique pour le moment')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle Candidature' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('affiche les KPI, l’entonnoir, les répartitions et le volume mensuel en mode avancé', () => {
    render(<TrackerStats applications={applications} language="fr" now={NOW} />);

    const root = screen.getByTestId('tracker-stats');
    expect(root).toHaveAttribute('aria-label', 'Statistiques des candidatures');

    // KPI
    expect(screen.getByTestId('tracker-stats-kpi-total')).toHaveTextContent('2');
    expect(screen.getByTestId('tracker-stats-kpi-sent')).toHaveTextContent('2');
    expect(screen.getByTestId('tracker-stats-kpi-sent')).toHaveTextContent('Brouillons exclus');
    expect(screen.getByTestId('tracker-stats-kpi-response-rate')).toHaveTextContent('50 %');
    expect(screen.getByTestId('tracker-stats-kpi-response-rate')).toHaveTextContent(
      '1 sur 2 envoyées'
    );
    expect(screen.getByTestId('tracker-stats-kpi-upcoming-interviews')).toHaveTextContent('1');
    expect(screen.getByTestId('tracker-stats-kpi-offers')).toHaveTextContent('0');

    // Entonnoir et conversions
    const funnel = screen.getByTestId('tracker-stats-funnel');
    expect(funnel).toHaveTextContent('Entonnoir');
    expect(screen.getByTestId('tracker-stats-funnel-conversion-interviewing')).toHaveTextContent(
      '50 % de conversion'
    );
    // 0 offre pour 1 candidature en entretien → 0 % ; aucune offre → conversion « accepted » non calculable.
    expect(screen.getByTestId('tracker-stats-funnel-conversion-offer')).toHaveTextContent(
      '0 % de conversion'
    );
    expect(screen.queryByTestId('tracker-stats-funnel-conversion-accepted')).toBeNull();

    // Répartitions
    expect(screen.getByTestId('tracker-stats-contract-breakdown')).toHaveTextContent('CDI');
    expect(screen.getByTestId('tracker-stats-contract-breakdown')).toHaveTextContent(
      'Freelance'
    );
    expect(screen.getByTestId('tracker-stats-company-breakdown')).toHaveTextContent('Scale-up');
    expect(screen.getByTestId('tracker-stats-resume-breakdown')).toHaveTextContent('Version v1');
    expect(screen.getByTestId('tracker-stats-timing')).toHaveTextContent('Délais');

    // Volume mensuel : 6 barres accessibles
    const monthly = screen.getByTestId('tracker-stats-monthly');
    expect(monthly.querySelectorAll('[role="img"]')).toHaveLength(6);
    expect(monthly).toHaveTextContent('Candidatures par mois (6 derniers mois)');
  });

  it('masque les répartitions détaillées en Mode Simplifié tout en gardant les KPI', () => {
    render(
      <TrackerStats applications={applications} language="fr" uiMode="simple" now={NOW} />
    );

    expect(screen.getByTestId('tracker-stats-kpi-total')).toHaveTextContent('2');
    expect(screen.getByTestId('tracker-stats-simple-hint')).toHaveTextContent(
      'Mode Simplifié'
    );
    expect(screen.queryByTestId('tracker-stats-funnel')).toBeNull();
    expect(screen.queryByTestId('tracker-stats-monthly')).toBeNull();
    expect(screen.queryByTestId('tracker-stats-contract-breakdown')).toBeNull();
  });

  it('rend les libellés en anglais et des classes dark mode appairées', () => {
    render(<TrackerStats applications={applications} language="en" now={NOW} />);

    expect(screen.getByTestId('tracker-stats')).toHaveAttribute(
      'aria-label',
      'Application statistics'
    );
    expect(screen.getByTestId('tracker-stats-funnel')).toHaveTextContent('Funnel');
    expect(screen.getByTestId('tracker-stats-kpi-response-rate')).toHaveTextContent(
      'Response rate'
    );
    expect(screen.getByTestId('tracker-stats-kpi-total').className).toContain('dark:bg-gray-900');
  });

  it('affiche la carte Skill Gap en mode avancé, bascule le filtre de scope et déclenche la navigation', () => {
    const activeResume: ResumeData = {
      ...demoResumeState,
      language: 'fr',
      summary: 'Développeur frontend.',
      experience: [],
      education: [],
      skills: [{ id: 'sk-1', name: 'React' }],
      resumeLanguages: [],
    };
    const appsWithJd: JobApplication[] = [
      {
        ...applications[0],
        jobDescription: 'Nous recherchons React, Docker et Kubernetes.',
      },
      {
        ...applications[1],
        jobDescription: 'Stack : React, Docker, Terraform.',
      },
    ];
    const wishlist = [
      createWishlistOffer({
        id: 'w-1',
        companyName: 'Datadog',
        roleTitle: 'Frontend Engineer',
        jobDescription: 'Stack : GraphQL et Terraform.',
      }),
    ];
    const onEditor = vi.fn();
    const onAts = vi.fn();

    render(
      <TrackerStats
        applications={appsWithJd}
        language="fr"
        now={NOW}
        activeResumeData={activeResume}
        wishlistOffers={wishlist}
        onNavigateToEditor={onEditor}
        onNavigateToAts={onAts}
      />
    );

    const card = screen.getByTestId('tracker-stats-skill-gap');
    expect(card).toHaveTextContent('Skill Gap sur vos offres ciblées');
    expect(screen.getByTestId('skill-gap-analyzed-count')).toHaveTextContent('3 offres analysées');
    expect(screen.getByTestId('skill-gap-item-docker')).toHaveTextContent('2/3 offres');
    expect(screen.getByTestId('skill-gap-item-terraform')).toHaveTextContent('2/3 offres');
    expect(screen.getByTestId('skill-gap-item-graphql')).toHaveTextContent('Datadog');

    // Filtre Actives
    const activeBtn = screen.getByTestId('skill-gap-filter-active');
    fireEvent.click(activeBtn);
    expect(activeBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('skill-gap-analyzed-count')).toHaveTextContent('2 offres analysées');
    expect(screen.queryByTestId('skill-gap-item-graphql')).toBeNull();
    expect(screen.getByTestId('skill-gap-item-docker')).toHaveTextContent('100%');

    // Filtre Veille
    const wishlistBtn = screen.getByTestId('skill-gap-filter-wishlist');
    fireEvent.click(wishlistBtn);
    expect(wishlistBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('skill-gap-analyzed-count')).toHaveTextContent('1 offres analysées');
    expect(screen.getByTestId('skill-gap-item-graphql')).toBeInTheDocument();
    expect(screen.queryByTestId('skill-gap-item-docker')).toBeNull();

    // Boutons CTA navigation
    fireEvent.click(screen.getByTestId('skill-gap-go-editor'));
    expect(onEditor).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('skill-gap-go-ats'));
    expect(onAts).toHaveBeenCalledTimes(1);
  });

  it('affiche le message vide Skill Gap quand aucune offre ne contient de description', () => {
    const activeResume: ResumeData = {
      ...demoResumeState,
      language: 'fr',
      summary: '',
      experience: [],
      education: [],
      skills: [],
      resumeLanguages: [],
    };

    render(
      <TrackerStats
        applications={applications}
        language="fr"
        now={NOW}
        activeResumeData={activeResume}
        wishlistOffers={[]}
      />
    );

    expect(screen.getByTestId('tracker-stats-skill-gap')).toBeInTheDocument();
    expect(screen.getByTestId('skill-gap-empty')).toHaveTextContent(
      'Aucune compétence manquante détectée.'
    );
  });

  it('masque la carte Skill Gap en Mode Simplifié', () => {
    const activeResume: ResumeData = {
      ...demoResumeState,
      language: 'fr',
      skills: [],
    };

    render(
      <TrackerStats
        applications={[
          { ...applications[0], jobDescription: 'Docker Kubernetes' },
        ]}
        language="fr"
        uiMode="simple"
        now={NOW}
        activeResumeData={activeResume}
        wishlistOffers={[]}
      />
    );

    expect(screen.queryByTestId('tracker-stats-skill-gap')).toBeNull();
  });
});
