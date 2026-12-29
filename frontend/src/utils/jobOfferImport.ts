import type { ResumeData } from '../types/resume';

/** Résultat de l'import serveur d'une offre d'emploi depuis une URL publique. */
export interface ExtractedJobOffer {
  title?: string;
  company?: string;
  location?: string;
  description: string;
  sourceUrl: string;
}

/**
 * Valide et normalise une URL d'offre côté client (http/https uniquement, sans identifiants).
 * Retourne `null` si l'URL est vide ou invalide.
 */
export function normalizeJobOfferUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!url.hostname) return null;
  if (url.username || url.password) return null;
  return url.toString();
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/**
 * Normalise la réponse JSON du back-end `/api/jobs/extract` en `ExtractedJobOffer`.
 * Lève une erreur `EMPTY_JOB_OFFER_EXTRACTION` si aucune description exploitable n'est présente.
 */
export function mapExtractedJobOffer(payload: unknown, fallbackUrl: string): ExtractedJobOffer {
  const record =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const description = readString(record.description) || '';
  if (!description) {
    throw new Error('EMPTY_JOB_OFFER_EXTRACTION');
  }
  return {
    title: readString(record.title),
    company: readString(record.company),
    location: readString(record.location),
    description,
    sourceUrl: readString(record.sourceUrl) || fallbackUrl,
  };
}

/**
 * Construit le texte inséré dans `targetJobDescription` : en-tête titre/entreprise/localisation
 * (si détectés) suivi de la description extraite.
 */
export function formatImportedJobDescription(offer: ExtractedJobOffer): string {
  const header = [offer.title, offer.company, offer.location].filter(
    (part): part is string => Boolean(part && part.trim())
  );
  const prefix = header.length > 0 ? `${header.join(' — ')}\n\n` : '';
  return `${prefix}${offer.description}`.trim();
}

/**
 * Applique une offre importée au CV courant : remplit `targetJobDescription` et,
 * si vide et qu'un titre est détecté, `targetJobTitle`.
 */
export function applyJobOfferImport(data: ResumeData, offer: ExtractedJobOffer): ResumeData {
  const next: ResumeData = {
    ...data,
    targetJobDescription: formatImportedJobDescription(offer),
  };
  if (!data.targetJobTitle?.trim() && offer.title) {
    next.targetJobTitle = offer.title;
  }
  return next;
}

export interface WishlistOfferDraftFields {
  companyName: string;
  roleTitle: string;
  location: string;
  sourceUrl: string;
  jobDescription: string;
}

/**
 * Applique une offre importée depuis une URL à un brouillon d'offre en veille.
 * Préserve les champs existants lorsque la valeur extraite correspondante est absente ou vide,
 * ainsi que toutes les autres propriétés du brouillon.
 */
export function applyJobOfferToWishlistDraft<T extends WishlistOfferDraftFields>(
  draft: T,
  offer: ExtractedJobOffer
): T {
  const companyName = offer.company?.trim();
  const roleTitle = offer.title?.trim();
  const location = offer.location?.trim();
  const sourceUrl = offer.sourceUrl?.trim();

  return {
    ...draft,
    companyName: companyName || draft.companyName,
    roleTitle: roleTitle || draft.roleTitle,
    location: location || draft.location,
    sourceUrl: sourceUrl || draft.sourceUrl,
    jobDescription: offer.description.trim(),
  };
}

export interface JobOfferImportErrorMessages {
  generic: string;
  emptyResult: string;
  manualFallback: string;
}

/**
 * Transforme une erreur d'import en message clair invitant à coller le texte de l'offre
 * manuellement (jamais de message technique brut).
 */
export function resolveJobOfferImportErrorMessage(
  rawError: unknown,
  messages: JobOfferImportErrorMessages
): string {
  const raw =
    rawError instanceof Error
      ? rawError.message
      : typeof rawError === 'string'
        ? rawError
        : '';
  const trimmed = raw.trim();
  if (!trimmed) {
    return `${messages.generic} ${messages.manualFallback}`;
  }
  if (trimmed === 'EMPTY_JOB_OFFER_EXTRACTION') {
    return `${messages.emptyResult} ${messages.manualFallback}`;
  }
  if (
    /failed to fetch|networkerror|load failed|econnrefused|unexpected end of json|unexpected token|syntaxerror|typeerror|\(http \d{3}\)|status code \d{3}/i.test(
      trimmed
    )
  ) {
    return `${messages.generic} ${messages.manualFallback}`;
  }
  return `${trimmed} ${messages.manualFallback}`;
}
