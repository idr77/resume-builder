import type { ResumeData } from '../types/resume';

export type PdfDocumentType = 'cv' | 'dc' | 'cl';

export interface PdfContentSelection {
  experienceIds: string[];
  projectIds: string[];
  educationIds: string[];
}

/**
 * Indique si le contenu de la lettre de motivation est vide (après trim).
 */
export function isCoverLetterEmpty(coverLetter?: string): boolean {
  return !coverLetter || coverLetter.trim().length === 0;
}

/**
 * Crée une sélection par défaut incluant tous les éléments du profil.
 */
export function createDefaultPdfSelection(data: ResumeData): PdfContentSelection {
  return {
    experienceIds: data.experience.map((e) => e.id),
    projectIds: (data.projects || []).map((p) => p.id),
    educationIds: data.education.map((ed) => ed.id),
  };
}

/**
 * Filtre de manière non destructive les expériences, projets et formations
 * d'un `ResumeData` selon la sélection utilisateur pour la génération PDF.
 */
export function filterResumeDataForPdf(
  data: ResumeData,
  selection: PdfContentSelection
): ResumeData {
  const expSet = new Set(selection.experienceIds);
  const projSet = new Set(selection.projectIds);
  const eduSet = new Set(selection.educationIds);

  return {
    ...data,
    experience: data.experience.filter((e) => expSet.has(e.id)),
    projects: (data.projects || []).filter((p) => projSet.has(p.id)),
    education: data.education.filter((ed) => eduSet.has(ed.id)),
  };
}
