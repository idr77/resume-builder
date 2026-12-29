import type { ResumeData } from '../types/resume';
import type { ApplicationStatus, JobApplication } from '../types/tracker';
import type { WishlistOffer } from './wishlist';
import {
  analyzeResumeMatch,
  deduplicateSynonyms,
  extractJDKeywords,
  normalizeText,
} from './atsOptimizer';

export type SkillGapScope = 'all' | 'active' | 'wishlist';

export interface AggregatedSkillGapItem {
  keyword: string;
  count: number;
  totalOffers: number;
  frequencyPct: number;
  sources: string[];
}

export interface AggregatedSkillGapReport {
  analyzedOffersCount: number;
  activeOffersCount: number;
  wishlistOffersCount: number;
  items: AggregatedSkillGapItem[];
}

export interface ComputeAggregatedSkillGapOptions {
  scope?: SkillGapScope;
  limit?: number;
}

/** Statuts de candidature actifs inclus dans l'analyse Skill Gap (exclut brouillons, refus et acceptations). */
const ACTIVE_SKILL_GAP_STATUSES: ReadonlySet<ApplicationStatus> = new Set<ApplicationStatus>([
  'applied',
  'interviewing',
  'offer',
]);

const DEFAULT_SKILL_GAP_LIMIT = 12;

interface NormalizedOfferInput {
  jobDescription: string;
  sourceLabel: string;
}

const EMPTY_REPORT: AggregatedSkillGapReport = {
  analyzedOffersCount: 0,
  activeOffersCount: 0,
  wishlistOffersCount: 0,
  items: [],
};

const getSourceLabel = (companyName?: string, roleTitle?: string): string => {
  const company = typeof companyName === 'string' ? companyName.trim() : '';
  if (company) return company;
  const role = typeof roleTitle === 'string' ? roleTitle.trim() : '';
  return role;
};

const pickCanonicalLabel = (current: string, candidate: string): string => {
  const currentHasUpper = current !== current.toLowerCase();
  const candidateHasUpper = candidate !== candidate.toLowerCase();
  if (!currentHasUpper && candidateHasUpper) {
    return candidate;
  }
  return current;
};

/**
 * Agrège les compétences (mots-clés) manquantes du CV actif sur l'ensemble des offres
 * ciblées : candidatures actives (`applied`, `interviewing`, `offer`) et offres en veille.
 *
 * Réutilise intégralement le moteur ATS local (`extractJDKeywords`, `deduplicateSynonyms`,
 * `analyzeResumeMatch`, `normalizeText`) sans appel réseau ni duplication de dictionnaire.
 * Chaque mot-clé manquant est dédupliqué au sein d'une même offre (il compte au plus une fois
 * par offre), agrégé insensiblement à la casse/aux accents, puis trié par fréquence décroissante
 * et ordre alphabétique.
 */
export const computeAggregatedSkillGap = (
  resumeData: ResumeData,
  applications: JobApplication[],
  wishlistOffers: WishlistOffer[],
  options?: ComputeAggregatedSkillGapOptions
): AggregatedSkillGapReport => {
  if (!resumeData || typeof resumeData !== 'object') {
    return { ...EMPTY_REPORT, items: [] };
  }

  const scope: SkillGapScope = options?.scope ?? 'all';
  const rawLimit = options?.limit ?? DEFAULT_SKILL_GAP_LIMIT;
  const limit = Number.isFinite(rawLimit) ? Math.max(0, Math.floor(rawLimit)) : DEFAULT_SKILL_GAP_LIMIT;

  const safeApplications = Array.isArray(applications) ? applications : [];
  const safeWishlist = Array.isArray(wishlistOffers) ? wishlistOffers : [];

  const activeOffers: NormalizedOfferInput[] = [];
  for (const app of safeApplications) {
    if (!app || typeof app !== 'object') continue;
    if (!ACTIVE_SKILL_GAP_STATUSES.has(app.status)) continue;
    const description = typeof app.jobDescription === 'string' ? app.jobDescription.trim() : '';
    if (!description) continue;
    activeOffers.push({
      jobDescription: description,
      sourceLabel: getSourceLabel(app.companyName, app.roleTitle),
    });
  }

  const eligibleWishlistOffers: NormalizedOfferInput[] = [];
  for (const offer of safeWishlist) {
    if (!offer || typeof offer !== 'object') continue;
    const description = typeof offer.jobDescription === 'string' ? offer.jobDescription.trim() : '';
    if (!description) continue;
    eligibleWishlistOffers.push({
      jobDescription: description,
      sourceLabel: getSourceLabel(offer.companyName, offer.roleTitle),
    });
  }

  const activeOffersCount = activeOffers.length;
  const wishlistOffersCount = eligibleWishlistOffers.length;

  let targetOffers: NormalizedOfferInput[];
  if (scope === 'active') {
    targetOffers = activeOffers;
  } else if (scope === 'wishlist') {
    targetOffers = eligibleWishlistOffers;
  } else {
    targetOffers = [...activeOffers, ...eligibleWishlistOffers];
  }

  const analyzedOffersCount = targetOffers.length;
  if (analyzedOffersCount === 0) {
    return {
      analyzedOffersCount: 0,
      activeOffersCount,
      wishlistOffersCount,
      items: [],
    };
  }

  const aggregation = new Map<
    string,
    { keyword: string; count: number; sources: string[]; sourceKeys: Set<string> }
  >();

  for (const offer of targetOffers) {
    const keywords = deduplicateSynonyms(extractJDKeywords(offer.jobDescription));
    if (keywords.length === 0) continue;

    const analysis = analyzeResumeMatch(
      { ...resumeData, targetJobDescription: offer.jobDescription },
      keywords
    );

    // Déduplication par offre : un même mot-clé manquant ne compte qu'une fois par offre.
    const seenInOffer = new Set<string>();
    for (const rawKeyword of analysis.missingKeywords) {
      const trimmed = rawKeyword.trim();
      if (!trimmed) continue;
      const key = normalizeText(trimmed).trim();
      if (!key || seenInOffer.has(key)) continue;
      seenInOffer.add(key);

      const existing = aggregation.get(key);
      if (existing) {
        existing.count += 1;
        existing.keyword = pickCanonicalLabel(existing.keyword, trimmed);
        if (offer.sourceLabel) {
          const sourceKey = normalizeText(offer.sourceLabel);
          if (!existing.sourceKeys.has(sourceKey)) {
            existing.sourceKeys.add(sourceKey);
            existing.sources.push(offer.sourceLabel);
          }
        }
      } else {
        const sourceKeys = new Set<string>();
        const sources: string[] = [];
        if (offer.sourceLabel) {
          sourceKeys.add(normalizeText(offer.sourceLabel));
          sources.push(offer.sourceLabel);
        }
        aggregation.set(key, {
          keyword: trimmed,
          count: 1,
          sources,
          sourceKeys,
        });
      }
    }
  }

  const items: AggregatedSkillGapItem[] = Array.from(aggregation.values())
    .sort((a, b) => b.count - a.count || a.keyword.localeCompare(b.keyword))
    .slice(0, limit)
    .map((entry) => ({
      keyword: entry.keyword,
      count: entry.count,
      totalOffers: analyzedOffersCount,
      frequencyPct: Math.round((entry.count / analyzedOffersCount) * 100),
      sources: entry.sources,
    }));

  return {
    analyzedOffersCount,
    activeOffersCount,
    wishlistOffersCount,
    items,
  };
};
