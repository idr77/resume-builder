import { describe, expect, it, vi } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import {
  buildComparableOffers,
  buildComparableSalary,
  computeOfferAts,
  formatComparableSalary,
  getBestAtsOfferId,
  toggleOfferSelection,
  type ComparableOffer,
  type WishlistOfferLike,
} from '../offerComparator';

const reactOnlyResume: ResumeData = {
  ...initialResumeState,
  language: 'fr',
  summary: '',
  experience: [],
  education: [],
  skills: [{ id: 'sk-react', name: 'React' }],
  resumeLanguages: [],
  interests: [],
  targetJobDescription: '',
};

const baseOffer = (overrides: Partial<ComparableOffer> = {}): ComparableOffer => ({
  id: 'offer-1',
  source: 'wishlist',
  companyName: 'Acme',
  roleTitle: 'Frontend Engineer',
  jobDescription: '',
  ...overrides,
});

const baseApplication = (overrides: Partial<JobApplication> = {}): JobApplication => ({
  id: 'app-1',
  companyName: 'Doctolib',
  roleTitle: 'Lead React',
  jobDescription: '',
  appliedDate: '2026-12-01',
  status: 'applied',
  interviewSteps: [],
  ...overrides,
});

describe('utils/offerComparator — computeOfferAts', () => {
  it('calcule le score ATS local avec les mots-clés trouvés et manquants', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const offer = baseOffer({
      jobDescription: 'We are looking for a React and TypeScript developer.',
    });

    const result = computeOfferAts(offer, reactOnlyResume);

    expect(result.score).toBe(50);
    expect(result.foundKeywords).toContain('react');
    expect(result.foundKeywords).not.toContain('typescript');
    expect(result.missingKeywords).toContain('typescript');
    expect(result.missingKeywords).not.toContain('react');
    expect(fetchSpy).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it('retourne un score nul et des listes vides sans description', () => {
    expect(computeOfferAts(baseOffer({ jobDescription: '' }), reactOnlyResume)).toEqual({
      score: 0,
      foundKeywords: [],
      missingKeywords: [],
    });
    expect(
      computeOfferAts(baseOffer({ jobDescription: '   ' }), reactOnlyResume)
    ).toEqual({
      score: 0,
      foundKeywords: [],
      missingKeywords: [],
    });
    expect(computeOfferAts(baseOffer({ jobDescription: undefined }), reactOnlyResume)).toEqual({
      score: 0,
      foundKeywords: [],
      missingKeywords: [],
    });
  });

  it('donne 100 % quand tous les mots-clés sont présents dans le CV', () => {
    const resumeWithBoth: ResumeData = {
      ...reactOnlyResume,
      skills: [
        { id: 'sk-react', name: 'React' },
        { id: 'sk-ts', name: 'TypeScript' },
      ],
    };
    const result = computeOfferAts(
      baseOffer({ jobDescription: 'React TypeScript' }),
      resumeWithBoth
    );

    expect(result.score).toBe(100);
    expect(result.missingKeywords).toEqual([]);
  });
});

describe('utils/offerComparator — buildComparableOffers', () => {
  it('mappe la wishlist sans statut et les candidatures avec salaire lisible et statut', () => {
    const wishlist: WishlistOfferLike[] = [
      {
        id: 'w-1',
        companyName: 'Acme',
        roleTitle: 'Frontend Engineer',
        jobDescription: 'React TypeScript',
        location: 'Paris',
        contractType: 'cdi',
        remote: 'hybrid',
        salary: '50 000 € / an',
        sourceUrl: 'https://example.com/offer',
        notes: 'Top team',
      },
      {
        id: 'w-2',
        companyName: 'Beta',
        roleTitle: 'Fullstack',
      },
    ];

    const applications: JobApplication[] = [
      baseApplication({
        id: 'a-1',
        companyName: 'Doctolib',
        roleTitle: 'Lead React',
        jobDescription: 'React TypeScript Docker',
        location: 'Lyon',
        contractType: 'cdi',
        salaryOffer: 55000,
        salaryExpectation: 50000,
        status: 'interviewing',
        notes: 'Entretien prévu',
      }),
      baseApplication({
        id: 'a-2',
        companyName: 'Alan',
        roleTitle: 'Freelance React',
        contractType: 'freelance',
        salaryOffer: 70000,
        tjmOffer: 600,
        tjmExpectation: 550,
        status: 'applied',
      }),
      baseApplication({
        id: 'a-3',
        companyName: 'Qonto',
        roleTitle: 'Frontend',
        contractType: 'cdi',
        salaryExpectation: 48000,
        status: 'draft',
      }),
    ];

    const offers = buildComparableOffers(wishlist, applications);

    expect(offers).toHaveLength(5);

    expect(offers[0]).toMatchObject({
      id: 'w-1',
      source: 'wishlist',
      companyName: 'Acme',
      roleTitle: 'Frontend Engineer',
      jobDescription: 'React TypeScript',
      location: 'Paris',
      contractType: 'cdi',
      remote: 'hybrid',
      salary: '50 000 € / an',
      sourceUrl: 'https://example.com/offer',
      notes: 'Top team',
    });
    expect(offers[0].status).toBeUndefined();

    expect(offers[1]).toMatchObject({
      id: 'w-2',
      source: 'wishlist',
      companyName: 'Beta',
      contractType: '',
      remote: '',
      salary: '',
      location: '',
    });

    expect(offers[2]).toMatchObject({
      id: 'a-1',
      source: 'application',
      companyName: 'Doctolib',
      roleTitle: 'Lead React',
      jobDescription: 'React TypeScript Docker',
      location: 'Lyon',
      contractType: 'cdi',
      remote: '',
      salary: '55 000 € / an',
      status: 'interviewing',
      notes: 'Entretien prévu',
    });

    expect(offers[3]).toMatchObject({
      id: 'a-2',
      source: 'application',
      salary: '600 € / j',
      contractType: 'freelance',
      status: 'applied',
    });

    expect(offers[4]).toMatchObject({
      id: 'a-3',
      source: 'application',
      salary: '48 000 € / an',
      status: 'draft',
    });
  });

  it('construit un salaire vide quand aucune rémunération exploitable n’est renseignée', () => {
    expect(buildComparableSalary({ contractType: 'cdi' })).toBe('');
    expect(
      buildComparableSalary({
        contractType: 'cdi',
        salaryOffer: 0,
        salaryExpectation: undefined,
        tjmOffer: undefined,
        tjmExpectation: undefined,
      })
    ).toBe('');
  });
});

describe('utils/offerComparator — formatComparableSalary', () => {
  it('formate les montants annuels et TJM', () => {
    expect(formatComparableSalary(55000, 'annual')).toBe('55 000 € / an');
    expect(formatComparableSalary(600, 'daily')).toBe('600 € / j');
    expect(formatComparableSalary(0, 'annual')).toBe('');
    expect(formatComparableSalary(undefined, 'daily')).toBe('');
  });
});

describe('utils/offerComparator — toggleOfferSelection', () => {
  it('ajoute puis retire une offre de la sélection', () => {
    expect(toggleOfferSelection([], 'a')).toEqual({ ids: ['a'] });
    expect(toggleOfferSelection(['a', 'b'], 'a')).toEqual({ ids: ['b'] });
    expect(toggleOfferSelection(['a', 'b'], 'c')).toEqual({ ids: ['a', 'b', 'c'] });
  });

  it('refuse le 4e ajout avec le plafond par défaut de 3', () => {
    expect(toggleOfferSelection(['a', 'b', 'c'], 'd')).toEqual({
      ids: ['a', 'b', 'c'],
      rejected: 'max',
    });
  });

  it('permet de retirer une offre même quand le plafond est atteint', () => {
    expect(toggleOfferSelection(['a', 'b', 'c'], 'b')).toEqual({ ids: ['a', 'c'] });
  });

  it('respecte un plafond personnalisé', () => {
    expect(toggleOfferSelection(['a', 'b'], 'c', 2)).toEqual({
      ids: ['a', 'b'],
      rejected: 'max',
    });
  });
});

describe('utils/offerComparator — getBestAtsOfferId', () => {
  it('retourne l’offre au meilleur score ATS', () => {
    const offers = [
      baseOffer({ id: 'partial', jobDescription: 'React TypeScript' }),
      baseOffer({ id: 'full', jobDescription: 'React' }),
      baseOffer({ id: 'none', jobDescription: '' }),
    ];

    expect(getBestAtsOfferId(offers, reactOnlyResume)).toBe('full');
  });

  it('retourne null quand aucune offre n’est fournie', () => {
    expect(getBestAtsOfferId([], reactOnlyResume)).toBeNull();
  });
});
