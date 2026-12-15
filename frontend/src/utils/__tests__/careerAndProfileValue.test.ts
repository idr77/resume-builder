import { describe, expect, it } from 'vitest';
import {
  buildCareerNegotiationPrompt,
  buildCareerTrackingContext,
  buildProfileValueEstimatePrompt,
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
