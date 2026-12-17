import { describe, expect, it } from 'vitest';
import {
  buildCareerNegotiationPrompt,
  buildCareerReviewPrompt,
  buildCareerTrackingContext,
  buildFollowUpMessagePrompt,
  buildPortfolioContext,
  buildProfileValueEstimatePrompt,
  STANDALONE_CAREER_TRACKING_ID,
} from '../aiContextBuilder';
import type { ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';

const sampleResume = {
  personalInfo: {
    fullName: 'Alice Martin',
    title: 'Senior Full-Stack Engineer',
    email: 'alice@example.com',
    phone: '0600000000',
    location: 'Paris',
    linkedin: '',
    website: '',
  },
  summary: '8 ans d’expérience en React, TypeScript et Java.',
  experiences: [
    {
      id: 'exp-1',
      company: 'TechCorp',
      position: 'Lead Developer',
      startDate: '2021-01',
      endDate: 'Present',
      description: 'Architecture microservices et mentorat.',
    },
  ],
  education: [],
  skills: [],
  languages: [],
  certifications: [],
  targetJobDescription: '',
  language: 'fr',
} as unknown as ResumeData;

const acceptedApplication: JobApplication = {
  id: 'app-1',
  companyName: 'ScaleUpX',
  roleTitle: 'Staff Engineer',
  jobDescription: 'Lead architecture',
  appliedDate: '2026-01-10',
  status: 'accepted',
  interviewSteps: [],
  contractType: 'cdi',
  salaryOffer: 78000,
  careerTracking: {
    developedSkills: ['Kubernetes', 'FinOps'],
    skillsToDevelop: ['Rust'],
    achievements: 'Réduction des coûts cloud de 25%',
    salaryNegotiationNotes: 'Objectif 85k€ au bilan annuel',
    nextReviewDate: '2026-12-01',
  },
};

describe('US-F29: Career Tracking Context & Prompts', () => {
  it('returns empty string when application is not accepted or has no careerTracking', () => {
    expect(buildCareerTrackingContext(null, 'fr')).toBe('');
    expect(
      buildCareerTrackingContext({ ...acceptedApplication, status: 'interviewing' }, 'fr')
    ).toBe('');
    expect(
      buildCareerTrackingContext({ ...acceptedApplication, careerTracking: undefined }, 'fr')
    ).toBe('');
  });

  it('builds structured career tracking context for accepted applications', () => {
    const ctx = buildCareerTrackingContext(acceptedApplication, 'fr');
    expect(ctx).toContain('[SUIVI DE CARRIÈRE - POSTE ACCEPTÉ : Staff Engineer chez ScaleUpX]');
    expect(ctx).toContain('78000 € brut/an');
    expect(ctx).toContain('Kubernetes, FinOps');
    expect(ctx).toContain('Rust');
    expect(ctx).toContain('Réduction des coûts cloud de 25%');
    expect(ctx).toContain('Objectif 85k€ au bilan annuel');
  });

  it('builds negotiation prompt grounded in career tracking data', () => {
    const { systemPrompt, userPrompt } = buildCareerNegotiationPrompt(
      acceptedApplication,
      sampleResume,
      'fr'
    );
    expect(systemPrompt).toContain('négociation salariale');
    expect(userPrompt).toContain('ScaleUpX');
    expect(userPrompt).toContain('Kubernetes, FinOps');
  });

  it('includes career goals, last review and AI review summary in the context', () => {
    const enriched: JobApplication = {
      ...acceptedApplication,
      careerTracking: {
        ...acceptedApplication.careerTracking!,
        goals: ['Devenir Tech Lead', 'Prendre la parole en conférence'],
        lastReviewDate: '2026-06-15',
        aiReviewSummary: 'Progression solide sur Kubernetes.',
      },
    };
    const ctx = buildCareerTrackingContext(enriched, 'fr');
    expect(ctx).toContain('Objectifs de carrière : Devenir Tech Lead, Prendre la parole en conférence');
    expect(ctx).toContain('Dernier bilan effectué : 2026-06-15');
    expect(ctx).toContain('Progression solide sur Kubernetes.');
  });

  it('formats standalone career tracking with a dedicated header', () => {
    const standalone: JobApplication = {
      ...acceptedApplication,
      id: STANDALONE_CAREER_TRACKING_ID,
      companyName: '',
      roleTitle: '',
      careerTracking: {
        developedSkills: ['Négociation'],
        skillsToDevelop: ['Anglais financier'],
        goals: ['Évoluer vers un rôle de manager'],
      },
    };
    const ctx = buildCareerTrackingContext(standalone, 'fr');
    expect(ctx).toContain('[SUIVI DE CARRIÈRE GÉNÉRAL - SANS CANDIDATURE LIÉE]');
    expect(ctx).toContain('Évoluer vers un rôle de manager');
  });

  it('builds a career review prompt grounded in tracking data', () => {
    const { systemPrompt, userPrompt } = buildCareerReviewPrompt(
      acceptedApplication,
      sampleResume,
      'fr'
    );
    expect(systemPrompt).toContain('bilan');
    expect(userPrompt).toContain('ScaleUpX');
    expect(userPrompt).toContain('Kubernetes, FinOps');
    expect(userPrompt).toContain('Réalisations');
    expect(userPrompt).not.toContain('[Nom]');
  });

  it('builds a follow-up message prompt with application context', () => {
    const app: JobApplication = {
      ...acceptedApplication,
      status: 'applied',
      appliedDate: '2026-11-20',
      lastContactDate: '2026-11-25',
      nextFollowUpDate: '2026-12-05',
      notes: 'Échange avec la RH, retours positifs.',
    };
    const { systemPrompt, userPrompt } = buildFollowUpMessagePrompt(app, sampleResume, 'fr');
    expect(systemPrompt).toContain('relance');
    expect(userPrompt).toContain('2026-11-20');
    expect(userPrompt).toContain('2026-11-25');
    expect(userPrompt).toContain('Échange avec la RH');
    expect(userPrompt).toContain('Objet');
  });
});

describe('Portfolio context', () => {
  const apps: JobApplication[] = [
    {
      ...acceptedApplication,
      id: 'app-1',
      status: 'interviewing',
      companyName: 'ScaleUpX',
      roleTitle: 'Staff Engineer',
      nextFollowUpDate: '2026-12-15',
      lastContactDate: '2026-12-10',
      interviewSteps: [
        { id: 's1', title: 'RH', status: 'completed', notes: '' },
        { id: 's2', title: 'Tech', status: 'pending', notes: '' },
      ],
    },
    {
      ...acceptedApplication,
      id: 'app-2',
      status: 'rejected',
      companyName: 'OldCo',
      roleTitle: 'Developer',
      nextFollowUpDate: '2026-12-01',
    },
  ];
  const now = new Date(2026, 11, 17);

  it('returns an empty string without applications', () => {
    expect(buildPortfolioContext([], 'fr', now)).toBe('');
  });

  it('summarizes status, dates, follow-ups and step progress', () => {
    const ctx = buildPortfolioContext(apps, 'fr', now);
    expect(ctx).toContain('PORTEFEUILLE DE CANDIDATURES (2)');
    expect(ctx).toContain('ScaleUpX — Staff Engineer');
    expect(ctx).toContain('statut : Entretien');
    expect(ctx).toContain('prochaine relance : 2026-12-15');
    expect(ctx).toContain('dernier contact : 2026-12-10');
    expect(ctx).toContain('étapes : 1/2 terminées');
    // Rejected apps never surface a due follow-up
    expect(ctx).toContain('OldCo — Developer');
    expect(ctx).not.toContain('prochaine relance : 2026-12-01');
  });

  it('orders active applications before terminal ones and truncates', () => {
    const ctx = buildPortfolioContext(apps, 'en', now, { maxApplications: 1 });
    expect(ctx).toContain('ScaleUpX');
    expect(ctx).not.toContain('OldCo');
    expect(ctx).toContain('1 more application(s) not listed');
  });
});

describe('US-F30: Profile Value Estimate Prompt', () => {
  it('indicates profile-only estimation when no ATS job description is present', () => {
    const { userPrompt } = buildProfileValueEstimatePrompt(sampleResume, { language: 'fr' });
    expect(userPrompt).toContain('NON (estimation basée uniquement sur le profil CV)');
    expect(userPrompt).toContain('Salaire Annuel Brut (CDI)');
    expect(userPrompt).toContain('TJM Freelance');
  });

  it('adjusts estimation prompt when an ATS job description is present', () => {
    const { userPrompt } = buildProfileValueEstimatePrompt(sampleResume, {
      language: 'fr',
      jobDescription: 'Staff Engineer React/Java - Paris - 90k€',
    });
    expect(userPrompt).toContain("OUI (affine l'estimation par rapport à cette offre)");
    expect(userPrompt).toContain('Ajustement Offre ATS');
    expect(userPrompt).toContain('Staff Engineer React/Java - Paris - 90k€');
  });
});
