import type { ResumeData } from '../types/resume';
import type { JobApplication } from '../types/tracker';
import {
  analyzeResumeMatch,
  deduplicateSynonyms,
  extractJDKeywords,
  normalizeText,
} from './atsOptimizer';
import { createRandomId } from './idHelpers';

export type WishlistRemote = 'onsite' | 'hybrid' | 'remote' | '';

export interface WishlistOffer {
  id: string;
  companyName: string;
  roleTitle: string;
  location?: string;
  contractType?: 'cdi' | 'freelance' | '';
  remote?: WishlistRemote;
  salary?: string;
  sourceUrl?: string;
  notes?: string;
  jobDescription?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WishlistAtsGap {
  score: number;
  foundKeywords: string[];
  missingKeywords: string[];
}

/** Clé `localStorage` dédiée à la veille d'offres (US-F54). */
export const WISHLIST_STORAGE_KEY = 'ats_wishlist_offers_v1';

export type WishlistApplicationSeed = Pick<
  JobApplication,
  'companyName' | 'roleTitle' | 'jobDescription' | 'location' | 'contractType' | 'notes'
>;

const toStringValue = (value: unknown): string => (typeof value === 'string' ? value : '');

const toRemoteValue = (value: unknown): WishlistRemote =>
  value === 'onsite' || value === 'hybrid' || value === 'remote' ? value : '';

const toContractValue = (value: unknown): '' | 'cdi' | 'freelance' =>
  value === 'cdi' || value === 'freelance' ? value : '';

const normalizeStoredOffer = (raw: unknown): WishlistOffer | null => {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const companyName = toStringValue(record.companyName);
  const roleTitle = toStringValue(record.roleTitle);
  if (!companyName && !roleTitle) return null;

  const createdAt = toStringValue(record.createdAt) || new Date().toISOString();
  const updatedAt = toStringValue(record.updatedAt) || createdAt;

  return {
    id: toStringValue(record.id) || createRandomId('wishlist'),
    companyName,
    roleTitle,
    location: toStringValue(record.location),
    contractType: toContractValue(record.contractType),
    remote: toRemoteValue(record.remote),
    salary: toStringValue(record.salary),
    sourceUrl: toStringValue(record.sourceUrl),
    notes: toStringValue(record.notes),
    jobDescription: toStringValue(record.jobDescription),
    createdAt,
    updatedAt,
  };
};

/**
 * Charge les offres en veille depuis `localStorage`.
 * Tolère un stockage absent, corrompu ou non conforme (retourne `[]`).
 */
export const loadWishlistOffers = (): WishlistOffer[] => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeStoredOffer)
      .filter((offer): offer is WishlistOffer => offer !== null);
  } catch {
    return [];
  }
};

/** Persiste les offres en veille dans `localStorage`. Retourne `false` en cas d'échec. */
export const saveWishlistOffers = (offers: WishlistOffer[]): boolean => {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(offers));
    return true;
  } catch {
    return false;
  }
};

/** Crée une offre de veille complète avec identifiant et horodatages sûrs. */
export const createWishlistOffer = (partial: Partial<WishlistOffer> = {}): WishlistOffer => {
  const now = new Date().toISOString();
  return {
    id: partial.id ?? createRandomId('wishlist'),
    companyName: partial.companyName?.trim() ?? '',
    roleTitle: partial.roleTitle?.trim() ?? '',
    location: partial.location?.trim() ?? '',
    contractType: partial.contractType ?? '',
    remote: partial.remote ?? '',
    salary: partial.salary?.trim() ?? '',
    sourceUrl: partial.sourceUrl?.trim() ?? '',
    notes: partial.notes?.trim() ?? '',
    jobDescription: partial.jobDescription ?? '',
    createdAt: partial.createdAt ?? now,
    updatedAt: partial.updatedAt ?? now,
  };
};

/** Insère ou remplace une offre par son identifiant. */
export const upsertWishlistOffer = (
  offers: WishlistOffer[],
  offer: WishlistOffer
): WishlistOffer[] => {
  const index = offers.findIndex((item) => item.id === offer.id);
  if (index === -1) return [offer, ...offers];
  const next = [...offers];
  next[index] = offer;
  return next;
};

/** Retire une offre de la liste par son identifiant. */
export const deleteWishlistOffer = (offers: WishlistOffer[], id: string): WishlistOffer[] =>
  offers.filter((offer) => offer.id !== id);

/**
 * Filtre les offres sur entreprise, poste, lieu et notes.
 * Insensible à la casse, aux accents et à l'ordre des mots de la recherche.
 */
export const filterWishlistOffers = (offers: WishlistOffer[], query: string): WishlistOffer[] => {
  const normalizedQuery = normalizeText(query ?? '').trim();
  if (!normalizedQuery) return offers;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return offers.filter((offer) => {
    const haystack = normalizeText(
      [offer.companyName, offer.roleTitle, offer.location ?? '', offer.notes ?? ''].join(' ')
    );
    return tokens.every((token) => haystack.includes(token));
  });
};

/** Trie les offres par date de mise à jour décroissante. */
export const sortWishlistOffers = (offers: WishlistOffer[]): WishlistOffer[] =>
  [...offers].sort((a, b) => {
    const timeA = Date.parse(a.updatedAt) || 0;
    const timeB = Date.parse(b.updatedAt) || 0;
    return timeB - timeA;
  });

/**
 * Calcule l'écart ATS entre une offre et le CV actif, sans appel réseau.
 * Réutilise l'extraction de mots-clés et l'analyse de correspondance du moteur ATS.
 */
export const computeWishlistAtsGap = (
  offer: WishlistOffer,
  resumeData: ResumeData
): WishlistAtsGap => {
  const description = offer.jobDescription?.trim() ?? '';
  if (!description) {
    return { score: 0, foundKeywords: [], missingKeywords: [] };
  }

  const keywords = deduplicateSynonyms(extractJDKeywords(description));
  if (keywords.length === 0) {
    return { score: 0, foundKeywords: [], missingKeywords: [] };
  }

  const analysis = analyzeResumeMatch(
    { ...resumeData, targetJobDescription: description },
    keywords
  );

  return {
    score: analysis.matchScore,
    foundKeywords: analysis.foundKeywords,
    missingKeywords: analysis.missingKeywords,
  };
};

/**
 * Construit le brouillon de candidature à partir d'une offre en veille
 * (entreprise, poste, description, lieu, contrat, notes).
 */
export const buildApplicationSeedFromWishlist = (
  offer: WishlistOffer
): WishlistApplicationSeed => ({
  companyName: offer.companyName.trim(),
  roleTitle: offer.roleTitle.trim(),
  jobDescription: offer.jobDescription ?? '',
  location: offer.location ?? '',
  contractType: offer.contractType ?? '',
  notes: offer.notes ?? '',
});
