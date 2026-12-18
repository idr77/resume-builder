// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoResumeState as initialResumeState, type ResumeData } from '../../types/resume';
import {
  WISHLIST_STORAGE_KEY,
  buildApplicationSeedFromWishlist,
  computeWishlistAtsGap,
  createWishlistOffer,
  deleteWishlistOffer,
  filterWishlistOffers,
  loadWishlistOffers,
  saveWishlistOffers,
  sortWishlistOffers,
  upsertWishlistOffer,
  type WishlistOffer,
} from '../wishlist';

const resumeData: ResumeData = {
  ...initialResumeState,
  language: 'en',
  personalInfo: {
    ...initialResumeState.personalInfo,
    jobTitle: 'Frontend Engineer',
  },
  skills: [
    { id: 'sk-react', name: 'React' },
    { id: 'sk-ts', name: 'TypeScript' },
  ],
};

const makeOffer = (partial: Partial<WishlistOffer> = {}): WishlistOffer =>
  createWishlistOffer({
    id: 'offer-1',
    companyName: 'Acme',
    roleTitle: 'Frontend Engineer',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...partial,
  });

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('wishlist — CRUD et persistance', () => {
  it('crée une offre avec des valeurs par défaut sûres', () => {
    const offer = createWishlistOffer({
      companyName: '  Acme  ',
      roleTitle: '  React Developer ',
    });

    expect(offer.id).toMatch(/^wishlist-/);
    expect(offer.companyName).toBe('Acme');
    expect(offer.roleTitle).toBe('React Developer');
    expect(offer.location).toBe('');
    expect(offer.contractType).toBe('');
    expect(offer.remote).toBe('');
    expect(offer.salary).toBe('');
    expect(offer.sourceUrl).toBe('');
    expect(offer.notes).toBe('');
    expect(offer.jobDescription).toBe('');
    expect(offer.createdAt).toBeTruthy();
    expect(offer.updatedAt).toBe(offer.createdAt);
  });

  it('sauvegarde puis recharge les offres depuis localStorage', () => {
    const offers = [
      makeOffer({ id: 'offer-1', companyName: 'Acme' }),
      makeOffer({
        id: 'offer-2',
        companyName: 'Beta',
        roleTitle: 'Lead Dev',
        location: 'Lyon',
        contractType: 'freelance',
        remote: 'hybrid',
        salary: '600 €/j',
        sourceUrl: 'https://example.com/job',
        notes: 'Contact recruteur',
        jobDescription: 'React TypeScript',
      }),
    ];

    expect(saveWishlistOffers(offers)).toBe(true);
    expect(localStorage.getItem(WISHLIST_STORAGE_KEY)).toBeTruthy();
    expect(loadWishlistOffers()).toEqual(offers);
  });

  it('tolère un JSON corrompu ou un format inattendu', () => {
    localStorage.setItem(WISHLIST_STORAGE_KEY, '{not-valid-json');
    expect(loadWishlistOffers()).toEqual([]);

    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify({ foo: 'bar' }));
    expect(loadWishlistOffers()).toEqual([]);

    localStorage.setItem(
      WISHLIST_STORAGE_KEY,
      JSON.stringify([
        { companyName: 'Acme', roleTitle: 'Dev', createdAt: '2026-12-01T10:00:00.000Z' },
        null,
        'invalid',
        { companyName: '', roleTitle: '' },
      ])
    );
    const loaded = loadWishlistOffers();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].companyName).toBe('Acme');
    expect(loaded[0].roleTitle).toBe('Dev');
    expect(loaded[0].updatedAt).toBe('2026-12-01T10:00:00.000Z');
    expect(loaded[0].id).toBeTruthy();
  });

  it('retourne un tableau vide si localStorage est vide', () => {
    expect(loadWishlistOffers()).toEqual([]);
  });

  it('upsert ajoute une nouvelle offre en tête et remplace une offre existante', () => {
    const first = makeOffer({ id: 'offer-1', companyName: 'Acme' });
    const second = makeOffer({ id: 'offer-2', companyName: 'Beta' });

    let offers = upsertWishlistOffer([], first);
    offers = upsertWishlistOffer(offers, second);
    expect(offers.map((o) => o.id)).toEqual(['offer-2', 'offer-1']);

    const updated = { ...second, roleTitle: 'Staff Engineer' };
    offers = upsertWishlistOffer(offers, updated);
    expect(offers).toHaveLength(2);
    expect(offers.find((o) => o.id === 'offer-2')?.roleTitle).toBe('Staff Engineer');
  });

  it('supprime une offre par identifiant', () => {
    const offers = [
      makeOffer({ id: 'offer-1' }),
      makeOffer({ id: 'offer-2', companyName: 'Beta' }),
    ];

    const next = deleteWishlistOffer(offers, 'offer-1');
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe('offer-2');
    expect(deleteWishlistOffer(next, 'unknown')).toEqual(next);
  });

  it('trie les offres par updatedAt décroissant sans muter le tableau', () => {
    const offers = [
      makeOffer({ id: 'old', updatedAt: '2026-11-01T10:00:00.000Z' }),
      makeOffer({ id: 'recent', updatedAt: '2026-12-15T10:00:00.000Z' }),
      makeOffer({ id: 'mid', updatedAt: '2026-12-01T10:00:00.000Z' }),
    ];

    const sorted = sortWishlistOffers(offers);
    expect(sorted.map((o) => o.id)).toEqual(['recent', 'mid', 'old']);
    expect(offers.map((o) => o.id)).toEqual(['old', 'recent', 'mid']);
  });
});

describe('wishlist — filtre et écart ATS', () => {
  const offers = [
    makeOffer({
      id: 'offer-1',
      companyName: 'Société Générale',
      roleTitle: 'Développeur React',
      location: 'Paris',
      notes: 'Équipe produit',
    }),
    makeOffer({
      id: 'offer-2',
      companyName: 'Beta Corp',
      roleTitle: 'Lead Angular',
      location: 'Lyon',
      notes: 'Full remote possible',
    }),
  ];

  it('filtre sur entreprise, poste, lieu et notes sans tenir compte casse ni accents', () => {
    expect(filterWishlistOffers(offers, 'societe generale').map((o) => o.id)).toEqual([
      'offer-1',
    ]);
    expect(filterWishlistOffers(offers, 'DEVELOPPEUR').map((o) => o.id)).toEqual(['offer-1']);
    expect(filterWishlistOffers(offers, 'lyon').map((o) => o.id)).toEqual(['offer-2']);
    expect(filterWishlistOffers(offers, 'full remote').map((o) => o.id)).toEqual(['offer-2']);
    expect(filterWishlistOffers(offers, 'inexistant')).toEqual([]);
  });

  it('retourne toutes les offres pour une recherche vide', () => {
    expect(filterWishlistOffers(offers, '')).toHaveLength(2);
    expect(filterWishlistOffers(offers, '   ')).toHaveLength(2);
  });

  it('calcule l’écart ATS à partir de la description de l’offre et du CV actif', () => {
    const offer = makeOffer({
      jobDescription: 'We are looking for React and TypeScript skills. Docker is a plus.',
    });

    const gap = computeWishlistAtsGap(offer, resumeData);
    expect(gap.score).toBe(67);
    expect(gap.foundKeywords).toEqual(expect.arrayContaining(['react', 'typescript']));
    expect(gap.missingKeywords).toContain('docker');
    expect(gap.missingKeywords).not.toContain('react');
  });

  it('retourne un score 0 et des listes vides sans description', () => {
    const offer = makeOffer({ jobDescription: '' });
    expect(computeWishlistAtsGap(offer, resumeData)).toEqual({
      score: 0,
      foundKeywords: [],
      missingKeywords: [],
    });

    const whitespaceOffer = makeOffer({ jobDescription: '   ' });
    expect(computeWishlistAtsGap(whitespaceOffer, resumeData)).toEqual({
      score: 0,
      foundKeywords: [],
      missingKeywords: [],
    });
  });

  it('retourne un score 0 et des listes vides si aucun mot-clé technique n’est détecté', () => {
    const offer = makeOffer({ jobDescription: 'Lorem ipsum dolor sit amet.' });
    expect(computeWishlistAtsGap(offer, resumeData)).toEqual({
      score: 0,
      foundKeywords: [],
      missingKeywords: [],
    });
  });
});

describe('wishlist — buildApplicationSeedFromWishlist', () => {
  it('construit un brouillon de candidature avec les champs attendus', () => {
    const offer = makeOffer({
      companyName: '  Acme  ',
      roleTitle: '  Lead React  ',
      location: 'Paris',
      contractType: 'cdi',
      notes: 'À relancer',
      jobDescription: 'React TypeScript Docker',
      salary: '70k',
      sourceUrl: 'https://example.com/job',
      remote: 'remote',
    });

    expect(buildApplicationSeedFromWishlist(offer)).toEqual({
      companyName: 'Acme',
      roleTitle: 'Lead React',
      jobDescription: 'React TypeScript Docker',
      location: 'Paris',
      contractType: 'cdi',
      notes: 'À relancer',
    });
  });

  it('renseigne des chaînes vides pour les champs optionnels absents', () => {
    const offer = makeOffer({
      companyName: 'Acme',
      roleTitle: 'Dev',
      jobDescription: undefined,
      location: undefined,
      contractType: undefined,
      notes: undefined,
    });

    expect(buildApplicationSeedFromWishlist(offer)).toEqual({
      companyName: 'Acme',
      roleTitle: 'Dev',
      jobDescription: '',
      location: '',
      contractType: '',
      notes: '',
    });
  });
});
