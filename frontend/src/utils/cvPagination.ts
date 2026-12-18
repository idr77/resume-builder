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
 * (utilisée tant que le comptage exact du PDF rendu n'est pas disponible).
 */
export function estimateCvPageCount(
  data: ResumeData,
  settings?: Pick<ResumeStyleSettings, 'fontSize'> | null
): number {
  let chars = 0;
  chars += data.personalInfo?.fullName?.length ?? 0;
  chars += data.personalInfo?.jobTitle?.length ?? 0;
  chars += 300; // contact / en-tête
  chars += data.summary?.length ?? 0;

  for (const exp of data.experience || []) {
    if (exp.showInCv === false) continue;
    chars += (exp.role?.length ?? 0) + (exp.company?.length ?? 0) + 60;
    chars += exp.description?.length ?? 0;
    for (const mission of exp.missions || []) {
      chars += (mission.title?.length ?? 0) + (mission.description?.length ?? 0);
      for (const task of mission.tasks || []) {
        chars += (task.title?.length ?? 0) + 20;
        for (const sub of task.subtasks || []) chars += sub.length + 10;
      }
    }
  }
  for (const edu of data.education || []) {
    if (edu.showInCv === false) continue;
    chars += (edu.degree?.length ?? 0) + (edu.school?.length ?? 0) + (edu.description?.length ?? 0) + 40;
  }
  for (const skill of data.skills || []) chars += (skill.name?.length ?? 0) + 8;
  for (const lang of data.resumeLanguages || []) chars += (lang.name?.length ?? 0) + 12;
  for (const interest of data.interests || []) chars += (interest.name?.length ?? 0) + 6;

  const charsPerPage =
    CHARS_PER_PAGE_BY_FONT_SIZE[settings?.fontSize ?? 'medium'] || CHARS_PER_PAGE_BY_FONT_SIZE.medium;

  return Math.max(1, Math.min(6, Math.ceil(chars / charsPerPage)));
}

interface PdfJsLike {
  GlobalWorkerOptions?: { workerSrc?: string };
  getDocument: (params: Record<string, unknown>) => {
    promise: Promise<{ numPages: number; destroy?: () => Promise<void> }>;
    destroy?: () => Promise<void>;
  };
}

/**
 * Compte le nombre de pages réel d'un PDF généré en lisant le blob avec
 * `pdfjs-dist` chargé en lazy (même mécanisme que `chatAttachmentService.ts`).
 */
export async function countPdfPagesInBlob(blob: Blob): Promise<number> {
  const buffer = await blob.arrayBuffer();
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
    data: new Uint8Array(buffer),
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
