import type { ResumeData } from '../types/resume';
import type { JobApplication } from '../types/tracker';
import { analyzeResumeMatch, deduplicateSynonyms, extractJDKeywords } from './atsOptimizer';

/** Maximum number of offers that can be compared side by side. */
export const MAX_COMPARABLE_OFFERS = 3;

export type OfferSource = 'wishlist' | 'application';
export type OfferContractType = 'cdi' | 'freelance' | '';
export type OfferRemote = 'onsite' | 'hybrid' | 'remote' | '';

/**
 * Offre normalisée utilisable par le comparateur, qu'elle provienne de la
 * wishlist (veille) ou d'une candidature du tracker.
 */
export interface ComparableOffer {
  id: string;
  source: OfferSource;
  companyName: string;
  roleTitle: string;
  jobDescription?: string;
  location?: string;
  contractType?: OfferContractType;
  remote?: OfferRemote;
  salary?: string;
  status?: string;
  sourceUrl?: string;
  notes?: string;
}

/**
 * Contrat structurel minimal d'une offre de veille (wishlist) pour éviter un
 * couplage fort avec le module wishlist.
 */
export interface WishlistOfferLike {
  id: string;
  companyName: string;
  roleTitle: string;
  jobDescription?: string;
  location?: string;
  contractType?: OfferContractType;
  remote?: OfferRemote;
  salary?: string;
  sourceUrl?: string;
  notes?: string;
}

export interface OfferAtsResult {
  score: number;
  foundKeywords: string[];
  missingKeywords: string[];
}

export interface OfferSelectionResult {
  ids: string[];
  rejected?: 'max';
}

const normalizeContractType = (value?: string): OfferContractType =>
  value === 'cdi' || value === 'freelance' ? value : '';

const normalizeRemote = (value?: string): OfferRemote =>
  value === 'onsite' || value === 'hybrid' || value === 'remote' ? value : '';

const formatAmount = (value: number): string =>
  String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/**
 * Formate un montant lisible pour le comparateur.
 * Exemples : `55 000 € / an`, `600 € / j`.
 */
export const formatComparableSalary = (
  value: number | null | undefined,
  unit: 'annual' | 'daily'
): string => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
  return unit === 'annual' ? `${formatAmount(value)} € / an` : `${formatAmount(value)} € / j`;
};

const firstPositiveAmount = (values: Array<number | undefined>): number | undefined =>
  values.find(
    (value): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value > 0
  );

/**
 * Construit un libellé de rémunération lisible depuis les champs structurés
 * d'une candidature (salaire annuel ou TJM, offre prioritaire sur estimation).
 */
export const buildComparableSalary = (
  application: Pick<
    JobApplication,
    'contractType' | 'salaryOffer' | 'salaryExpectation' | 'tjmOffer' | 'tjmExpectation'
  >
): string => {
  const annual = firstPositiveAmount([
    application.salaryOffer,
    application.salaryExpectation,
  ]);
  const daily = firstPositiveAmount([application.tjmOffer, application.tjmExpectation]);

  if (application.contractType === 'freelance') {
    if (daily !== undefined) return formatComparableSalary(daily, 'daily');
    if (annual !== undefined) return formatComparableSalary(annual, 'annual');
    return '';
  }

  if (annual !== undefined) return formatComparableSalary(annual, 'annual');
  if (daily !== undefined) return formatComparableSalary(daily, 'daily');
  return '';
};

/**
 * Calcule le score ATS d'une offre face au CV actif, localement et sans appel réseau.
 * La description de l'offre alimente l'extraction des mots-clés (dédupliqués par
 * synonymes) puis `analyzeResumeMatch` évalue la correspondance avec le CV.
 */
export const computeOfferAts = (
  offer: ComparableOffer,
  resumeData: ResumeData
): OfferAtsResult => {
  const jobDescription = offer.jobDescription || '';
  if (!jobDescription.trim()) {
    return { score: 0, foundKeywords: [], missingKeywords: [] };
  }

  const keywords = deduplicateSynonyms(extractJDKeywords(jobDescription));
  const analysis = analyzeResumeMatch(
    { ...resumeData, targetJobDescription: jobDescription },
    keywords
  );

  return {
    score: analysis.matchScore,
    foundKeywords: analysis.foundKeywords,
    missingKeywords: analysis.missingKeywords,
  };
};

/**
 * Fusionne les offres de la wishlist et les candidatures du tracker en une liste
 * unique d'offres comparables (aucune écriture, aucune duplication de données).
 */
export const buildComparableOffers = (
  wishlistOffers: WishlistOfferLike[],
  applications: JobApplication[]
): ComparableOffer[] => [
  ...wishlistOffers.map(
    (offer): ComparableOffer => ({
      id: offer.id,
      source: 'wishlist',
      companyName: offer.companyName,
      roleTitle: offer.roleTitle,
      jobDescription: offer.jobDescription ?? '',
      location: offer.location ?? '',
      contractType: normalizeContractType(offer.contractType),
      remote: normalizeRemote(offer.remote),
      salary: offer.salary ?? '',
      sourceUrl: offer.sourceUrl,
      notes: offer.notes,
    })
  ),
  ...applications.map(
    (application): ComparableOffer => ({
      id: application.id,
      source: 'application',
      companyName: application.companyName,
      roleTitle: application.roleTitle,
      jobDescription: application.jobDescription ?? '',
      location: application.location ?? '',
      contractType: normalizeContractType(application.contractType),
      remote: '',
      salary: buildComparableSalary(application),
      status: application.status,
      notes: application.notes,
    })
  ),
];

/**
 * Ajoute ou retire une offre de la sélection courante sans jamais dépasser `max`.
 * Retourne `rejected: 'max'` lorsque l'ajout dépasse le plafond.
 */
export const toggleOfferSelection = (
  currentIds: string[],
  offerId: string,
  max: number = MAX_COMPARABLE_OFFERS
): OfferSelectionResult => {
  if (currentIds.includes(offerId)) {
    return { ids: currentIds.filter((id) => id !== offerId) };
  }
  if (currentIds.length >= max) {
    return { ids: [...currentIds], rejected: 'max' };
  }
  return { ids: [...currentIds, offerId] };
};

/**
 * Retourne l'identifiant de l'offre au meilleur score ATS pour le CV actif,
 * ou `null` si aucune offre n'est fournie.
 */
export const getBestAtsOfferId = (
  offers: ComparableOffer[],
  resumeData: ResumeData
): string | null => {
  if (offers.length === 0) return null;

  let bestId: string | null = null;
  let bestScore = -1;

  for (const offer of offers) {
    const { score } = computeOfferAts(offer, resumeData);
    if (score > bestScore) {
      bestScore = score;
      bestId = offer.id;
    }
  }

  return bestId;
};
