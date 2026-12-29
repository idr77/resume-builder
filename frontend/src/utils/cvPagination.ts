import type { MarketProfile, ResumeData, ResumeStyleSettings } from '../types/resume';

export type { MarketProfile };

export const DEFAULT_MARKET_PROFILE: MarketProfile = 'fr';

/** Nombre de pages au-delà duquel une alerte discrète est affichée. */
export const RECOMMENDED_MAX_PAGES: Record<MarketProfile, number> = {
  fr: 2,
  international: 1,
};

/**
 * Résout le profil marché des réglages de style (défaut rétrocompatible : 'fr').
 */
export function resolveMarketProfile(
  settings?: Pick<ResumeStyleSettings, 'marketProfile'> | null
): MarketProfile {
  return settings?.marketProfile === 'international' ? 'international' : DEFAULT_MARKET_PROFILE;
}

/**
 * Résout l'affichage de la photo :
 * - `showPhoto === false` masque toujours la photo ;
 * - `showPhoto === true` l'affiche toujours (choix explicite, même en international) ;
 * - absent : affichée par défaut, sauf en profil international où elle est masquée.
 */
export function resolveShowPhoto(
  settings?: Pick<ResumeStyleSettings, 'showPhoto' | 'marketProfile'> | null
): boolean {
  if (typeof settings?.showPhoto === 'boolean') {
    return settings.showPhoto;
  }
  return resolveMarketProfile(settings) !== 'international';
}

/**
 * Objectif de pages recommandé selon le profil marché (2 en France, 1 à l'international).
 */
export function getRecommendedMaxPages(
  settings?: Pick<ResumeStyleSettings, 'marketProfile'> | null
): number {
  return RECOMMENDED_MAX_PAGES[resolveMarketProfile(settings)];
}

export interface CvPaginationStatus {
  pageCount: number;
  recommendedMaxPages: number;
  /** true dès que le CV dépasse l'objectif de pages du profil marché. */
  isOverLimit: boolean;
  severity: 'ok' | 'warning';
  /** 'exact' = compté dans le PDF rendu ; 'estimated' = repli par longueur du contenu. */
  source: 'exact' | 'estimated';
}

/**
 * Évalue le nombre de pages d'un CV par rapport aux seuils du profil marché.
 */
export function evaluateCvPagination(
  pageCount: number,
  settings?: Pick<ResumeStyleSettings, 'marketProfile'> | null,
  source: CvPaginationStatus['source'] = 'exact'
): CvPaginationStatus {
  const safeCount = Math.max(1, Math.round(Number.isFinite(pageCount) ? pageCount : 1));
  const recommendedMaxPages = getRecommendedMaxPages(settings);
  const isOverLimit = safeCount > recommendedMaxPages;
  return {
    pageCount: safeCount,
    recommendedMaxPages,
    isOverLimit,
    severity: isOverLimit ? 'warning' : 'ok',
    source,
  };
}

const CHARS_PER_PAGE_BY_FONT_SIZE: Record<NonNullable<ResumeStyleSettings['fontSize']>, number> = {
  small: 3600,
  medium: 3100,
  large: 2600,
};

/**
 * Estimation de repli du nombre de pages à partir de la longueur du contenu
 * réellement affiché dans le CV (`PDFTemplate.tsx`), en excluant les champs
 * réservés au Dossier de compétences (`missions`, `tasks`, `subtasks`, `detailedDescription`, `projects`).
 */
export function estimateCvPageCount(
  data: ResumeData,
  settings?: Pick<ResumeStyleSettings, 'fontSize'> | null
): number {
  let chars = 0;
  chars += data.personalInfo?.fullName?.length ?? 0;
  chars += data.personalInfo?.jobTitle?.length ?? 0;
  chars += data.personalInfo?.email?.length ?? 0;
  chars += data.personalInfo?.phone?.length ?? 0;
  chars += data.personalInfo?.location?.length ?? 0;
  chars += data.personalInfo?.linkedin?.length ?? 0;
  chars += data.personalInfo?.portfolio?.length ?? 0;
  chars += 120; // espacements d'en-tête
  chars += data.summary?.length ?? 0;

  for (const exp of data.experience || []) {
    if (exp.showInCv === false) continue;
    chars += (exp.role?.length ?? 0) + (exp.company?.length ?? 0) + (exp.location?.length ?? 0);
    chars += (exp.startDate?.length ?? 0) + (exp.endDate?.length ?? 0) + 60;
    chars += exp.description?.length ?? 0;
  }
  for (const edu of data.education || []) {
    if (edu.showInCv === false) continue;
    chars += (edu.degree?.length ?? 0) + (edu.school?.length ?? 0) + (edu.description?.length ?? 0) + 40;
  }
  for (const skill of data.skills || []) {
    if (!skill.name?.trim()) continue;
    chars += skill.name.length + 8;
  }
  for (const lang of data.resumeLanguages || []) {
    if (!lang.name?.trim()) continue;
    chars += lang.name.length + 12;
  }
  for (const interest of data.interests || []) {
    if (!interest.name?.trim()) continue;
    chars += interest.name.length + 6;
  }

  const charsPerPage =
    CHARS_PER_PAGE_BY_FONT_SIZE[settings?.fontSize ?? 'medium'] || CHARS_PER_PAGE_BY_FONT_SIZE.medium;

  return Math.max(1, Math.min(6, Math.ceil(chars / charsPerPage)));
}

/**
 * Compte le nombre de pages réel directement depuis la structure binaire PDF
 * (synchrone, sans Web Worker, sans dépendance externe) afin d'éviter tout repli
 * sur une estimation si `pdfjs-dist` échoue (CSP, sous-chemin, worker bloqué).
 *
 * Les flux `stream ... endstream` sont neutralisés avant analyse pour éviter
 * tout faux positif provenant du texte ou des images du CV.
 */
export function countPdfPagesInBytes(bytes: Uint8Array): number | null {
  if (!bytes || bytes.length === 0) return null;
  const raw = new TextDecoder('latin1').decode(bytes);
  const sanitized = raw.replace(/stream[\r\n]+[\s\S]*?endstream/g, 'stream endstream');

  let maxPagesCount = 0;
  const pagesCountPatterns = [
    /\/Type\s*\/Pages\b(?:(?!>>|endobj)[\s\S])*?\/Count\s+(\d+)/g,
    /\/Count\s+(\d+)(?:(?!>>|endobj)[\s\S])*?\/Type\s*\/Pages\b/g,
  ];
  for (const pattern of pagesCountPatterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(sanitized)) !== null) {
      const value = Number.parseInt(match[1], 10);
      if (Number.isFinite(value) && value > maxPagesCount) {
        maxPagesCount = value;
      }
    }
  }
  if (maxPagesCount >= 1) {
    return maxPagesCount;
  }

  // Repli si aucun nœud `/Type /Pages` avec `/Count` n'est détecté :
  // compter les objets feuilles `/Type /Page` (sans correspondre à `/Pages`).
  const leafMatches = sanitized.match(/\/Type\s*\/Page\b(?!s)/g);
  if (leafMatches && leafMatches.length >= 1) {
    return leafMatches.length;
  }

  return null;
}

interface PdfJsLike {
  GlobalWorkerOptions?: { workerSrc?: string };
  getDocument: (params: Record<string, unknown>) => {
    promise: Promise<{ numPages: number; destroy?: () => Promise<void> }>;
    destroy?: () => Promise<void>;
  };
}

/**
 * Compte le nombre de pages réel d'un PDF généré : parse d'abord la structure
 * binaire du PDF (instantané, fiable même sans worker), puis se replie sur
 * `pdfjs-dist` chargé en lazy uniquement si nécessaire.
 */
export async function countPdfPagesInBlob(blob: Blob): Promise<number> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const fastCount = countPdfPagesInBytes(bytes);
  if (fastCount !== null) {
    return fastCount;
  }

  const nodeProcess = (globalThis as { process?: { versions?: { node?: string } } }).process;
  const isNodeEnv =
    typeof window === 'undefined' ||
    (Boolean(nodeProcess?.versions?.node) && typeof document === 'undefined');

  const pdfjsLib = (
    isNodeEnv
      ? await import('pdfjs-dist/legacy/build/pdf.mjs')
      : await import('pdfjs-dist')
  ) as unknown as PdfJsLike;

  if (!isNodeEnv && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }

  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    useWorkerFetch: false,
    isEvalSupported: false,
    verbosity: 0,
  });

  const pdf = await loadingTask.promise;
  try {
    return pdf.numPages;
  } finally {
    if (typeof pdf?.destroy === 'function') {
      await pdf.destroy();
    } else if (typeof loadingTask?.destroy === 'function') {
      await loadingTask.destroy();
    }
  }
}
