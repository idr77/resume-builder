import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoResumeState, type ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import * as atsOptimizer from '../atsOptimizer';
import { computeAggregatedSkillGap } from '../skillGap';
import { createWishlistOffer, type WishlistOffer } from '../wishlist';

afterEach(() => {
  vi.restoreAllMocks();
});

const baseResume: ResumeData = {
  ...demoResumeState,
  language: 'en',
  summary: 'Senior frontend engineer focused on UI architecture.',
  experience: [],
  education: [],
  skills: [
    { id: 'sk-1', name: 'React' },
    { id: 'sk-2', name: 'TypeScript' },
  ],
  resumeLanguages: [],
  personalInfo: {
    ...demoResumeState.personalInfo,
    jobTitle: 'Frontend Engineer',
  },
};

const makeApp = (partial: Partial<JobApplication>): JobApplication => ({
  id: 'app-default',
  companyName: 'Default Co',
  roleTitle: 'Software Engineer',
  jobDescription: '',
  appliedDate: '2026-12-01',
  status: 'applied',
  interviewSteps: [],
  ...partial,
});

const makeWishlist = (partial: Partial<WishlistOffer>): WishlistOffer =>
  createWishlistOffer({
    id: 'wish-default',
    companyName: 'Wishlist Co',
    roleTitle: 'Engineer',
    jobDescription: '',
    ...partial,
  });

describe('skillGap — computeAggregatedSkillGap', () => {
  it('retourne un rapport vide de façon sûre sur des entrées vides ou nulles', () => {
    expect(computeAggregatedSkillGap(baseResume, [], [])).toEqual({
      analyzedOffersCount: 0,
      activeOffersCount: 0,
      wishlistOffersCount: 0,
      items: [],
    });

    expect(
      computeAggregatedSkillGap(
        null as unknown as ResumeData,
        null as unknown as JobApplication[],
        undefined as unknown as WishlistOffer[]
      )
    ).toEqual({
      analyzedOffersCount: 0,
      activeOffersCount: 0,
      wishlistOffersCount: 0,
      items: [],
    });

    // Offres avec descriptions vides ignorées
    expect(
      computeAggregatedSkillGap(
        baseResume,
        [makeApp({ status: 'applied', jobDescription: '   ' })],
        [makeWishlist({ jobDescription: '' })]
      )
    ).toEqual({
      analyzedOffersCount: 0,
      activeOffersCount: 0,
      wishlistOffersCount: 0,
      items: [],
    });
  });

  it('exclut les statuts terminaux et brouillons (draft, rejected, accepted)', () => {
    const apps: JobApplication[] = [
      makeApp({ id: '1', status: 'draft', companyName: 'DraftCo', jobDescription: 'Need Docker and Kubernetes' }),
      makeApp({ id: '2', status: 'rejected', companyName: 'RejectedCo', jobDescription: 'Need AWS and Terraform' }),
      makeApp({ id: '3', status: 'accepted', companyName: 'AcceptedCo', jobDescription: 'Need GraphQL and Redis' }),
      makeApp({ id: '4', status: 'applied', companyName: 'AppliedCo', jobDescription: 'Need Docker and React' }),
      makeApp({ id: '5', status: 'interviewing', companyName: 'InterviewCo', jobDescription: 'Need Docker and Python' }),
      makeApp({ id: '6', status: 'offer', companyName: 'OfferCo', jobDescription: 'Need Kubernetes and React' }),
    ];

    const report = computeAggregatedSkillGap(baseResume, apps, []);
    expect(report.activeOffersCount).toBe(3);
    expect(report.wishlistOffersCount).toBe(0);
    expect(report.analyzedOffersCount).toBe(3);

    const keywords = report.items.map((item) => item.keyword);
    expect(keywords).toContain('docker');
    expect(keywords).toContain('kubernetes');
    expect(keywords).toContain('python');
    expect(keywords).not.toContain('aws');
    expect(keywords).not.toContain('terraform');
    expect(keywords).not.toContain('graphql');
    expect(keywords).not.toContain('redis');
    // React est déjà sur le CV actif
    expect(keywords).not.toContain('react');
  });

  it('filtre correctement selon scope (all, active, wishlist)', () => {
    const apps: JobApplication[] = [
      makeApp({ id: 'a1', status: 'applied', companyName: 'Alpha', jobDescription: 'Docker, Kubernetes, React' }),
    ];
    const wishlist: WishlistOffer[] = [
      makeWishlist({ id: 'w1', companyName: 'Beta', jobDescription: 'Docker, Terraform, TypeScript' }),
      makeWishlist({ id: 'w2', companyName: 'Gamma', jobDescription: 'Terraform, GraphQL' }),
    ];

    const allReport = computeAggregatedSkillGap(baseResume, apps, wishlist, { scope: 'all' });
    expect(allReport.activeOffersCount).toBe(1);
    expect(allReport.wishlistOffersCount).toBe(2);
    expect(allReport.analyzedOffersCount).toBe(3);
    expect(allReport.items.find((i) => i.keyword === 'docker')).toMatchObject({
      count: 2,
      totalOffers: 3,
      frequencyPct: 67,
      sources: ['Alpha', 'Beta'],
    });
    expect(allReport.items.find((i) => i.keyword === 'terraform')).toMatchObject({
      count: 2,
      totalOffers: 3,
      frequencyPct: 67,
      sources: ['Beta', 'Gamma'],
    });

    const activeReport = computeAggregatedSkillGap(baseResume, apps, wishlist, { scope: 'active' });
    expect(activeReport.activeOffersCount).toBe(1);
    expect(activeReport.wishlistOffersCount).toBe(2);
    expect(activeReport.analyzedOffersCount).toBe(1);
    expect(activeReport.items.map((i) => i.keyword)).toEqual(['docker', 'kubernetes']);

    const wishlistReport = computeAggregatedSkillGap(baseResume, apps, wishlist, { scope: 'wishlist' });
    expect(wishlistReport.activeOffersCount).toBe(1);
    expect(wishlistReport.wishlistOffersCount).toBe(2);
    expect(wishlistReport.analyzedOffersCount).toBe(2);
    expect(wishlistReport.items[0]).toMatchObject({
      keyword: 'terraform',
      count: 2,
      totalOffers: 2,
      frequencyPct: 100,
      sources: ['Beta', 'Gamma'],
    });
  });

  it('déduplique un mot-clé répété et ses synonymes au sein d’une même offre', () => {
    const apps: JobApplication[] = [
      makeApp({
        id: 'a1',
        companyName: 'DupCo',
        status: 'applied',
        jobDescription: 'We use Docker, docker, Docker, Kubernetes, k8s and containers every day.',
      }),
    ];

    const report = computeAggregatedSkillGap(baseResume, apps, []);
    const dockerItem = report.items.find((i) => i.keyword === 'docker');
    const k8sItem = report.items.find((i) => i.keyword === 'kubernetes');

    expect(dockerItem).toMatchObject({ count: 1, totalOffers: 1, frequencyPct: 100, sources: ['DupCo'] });
    expect(k8sItem).toMatchObject({ count: 1, totalOffers: 1, frequencyPct: 100, sources: ['DupCo'] });
    expect(report.items.find((i) => i.keyword === 'k8s')).toBeUndefined();
  });

  it('trie par fréquence décroissante puis ordre alphabétique et applique limit', () => {
    const apps: JobApplication[] = [
      makeApp({ id: 'a1', companyName: 'C1', jobDescription: 'Python Docker AWS Terraform Redis' }),
      makeApp({ id: 'a2', companyName: 'C2', jobDescription: 'Python Docker AWS' }),
      makeApp({ id: 'a3', companyName: 'C3', jobDescription: 'Docker Redis' }),
    ];

    const defaultReport = computeAggregatedSkillGap(baseResume, apps, []);
    expect(defaultReport.items.map((i) => [i.keyword, i.count, i.frequencyPct])).toEqual([
      ['docker', 3, 100],
      ['aws', 2, 67],
      ['python', 2, 67],
      ['redis', 2, 67],
      ['terraform', 1, 33],
    ]);

    const limitedReport = computeAggregatedSkillGap(baseResume, apps, [], { limit: 2 });
    expect(limitedReport.items).toHaveLength(2);
    expect(limitedReport.items.map((i) => i.keyword)).toEqual(['docker', 'aws']);

    // Vérifie la limite par défaut à 12
    const manySkillsApp = makeApp({
      id: 'a-many',
      companyName: 'MegaCo',
      jobDescription:
        'Python Java Go Rust Ruby PHP Kotlin Swift Docker Kubernetes Terraform Ansible AWS Azure GCP Redis Kafka Spark MongoDB PostgreSQL',
    });
    const cappedReport = computeAggregatedSkillGap(baseResume, [manySkillsApp], []);
    expect(cappedReport.items).toHaveLength(12);
  });

  it('préserve le libellé canonique le plus propre lors de l’agrégation insensible à la casse', () => {
    const apps: JobApplication[] = [
      makeApp({ id: 'a1', companyName: 'FirstCo', jobDescription: 'Need graphql experience' }),
      makeApp({ id: 'a2', companyName: '', roleTitle: 'Platform Lead', jobDescription: 'Need GraphQL experience' }),
    ];

    const spy = vi.spyOn(atsOptimizer, 'extractJDKeywords');
    spy.mockReturnValueOnce(['graphql']).mockReturnValueOnce(['GraphQL']);

    const report = computeAggregatedSkillGap(baseResume, apps, []);
    expect(report.items).toHaveLength(1);
    expect(report.items[0]).toMatchObject({
      keyword: 'GraphQL',
      count: 2,
      totalOffers: 2,
      frequencyPct: 100,
      sources: ['FirstCo', 'Platform Lead'],
    });
  });

  it('n’ajoute pas de doublons de source pour un même mot-clé', () => {
    const apps: JobApplication[] = [
      makeApp({ id: 'a1', companyName: 'Doctolib', jobDescription: 'Docker Kubernetes' }),
      makeApp({ id: 'a2', companyName: 'doctolib', jobDescription: 'Docker Terraform' }),
    ];

    const report = computeAggregatedSkillGap(baseResume, apps, []);
    const dockerItem = report.items.find((i) => i.keyword === 'docker');
    expect(dockerItem).toMatchObject({
      count: 2,
      totalOffers: 2,
      frequencyPct: 100,
      sources: ['Doctolib'],
    });
  });
});
