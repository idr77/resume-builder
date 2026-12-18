import {
  demoResumeState,
  emptyResumeState,
  type Language,
  type ResumeData,
} from '../types/resume';

const cloneResumeData = (data: ResumeData): ResumeData => {
  if (typeof structuredClone === 'function') {
    return structuredClone(data);
  }
  return JSON.parse(JSON.stringify(data)) as ResumeData;
};

/** Creates a fresh empty resume state (deep clone) optionally localized to the UI language. */
export function createEmptyResumeState(language: Language = 'en'): ResumeData {
  const empty = cloneResumeData(emptyResumeState);
  empty.language = language;
  return empty;
}

/** Creates a fresh demo resume state (deep clone) preserving the current UI language. */
export function createDemoResumeState(language: Language = 'en'): ResumeData {
  const demo = cloneResumeData(demoResumeState);
  demo.language = language;
  return demo;
}

/**
 * Detects the historical hardcoded placeholder/demo profile ("Jane Doe").
 * Used to avoid syncing or restoring legacy demo data as if it were user data.
 */
export function isDemoResumeData(data: ResumeData | undefined | null): boolean {
  const info = data?.personalInfo;
  if (!info) return false;
  const fullName = (info.fullName ?? '').trim().toLowerCase();
  const email = (info.email ?? '').trim().toLowerCase();
  return fullName === 'jane doe' && email === 'jane.doe@example.com';
}

const hasText = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0;

/** Returns true when the resume contains no user-entered content. */
export function isEmptyResumeData(data: ResumeData | undefined | null): boolean {
  if (!data) return true;
  const info = data.personalInfo;
  if (info) {
    const personalValues = [
      info.fullName,
      info.jobTitle,
      info.email,
      info.phone,
      info.location,
      info.linkedin,
      info.portfolio,
      info.photoUrl,
      info.yearsOfExperience,
    ];
    if (personalValues.some(hasText)) return false;
  }
  if (
    hasText(data.summary) ||
    hasText(data.coverLetter) ||
    hasText(data.targetJobDescription) ||
    hasText(data.targetJobTitle)
  ) {
    return false;
  }
  const collections = [
    data.experience,
    data.education,
    data.skills,
    data.resumeLanguages,
    data.interests,
    data.projects,
    data.dossierSkills,
    data.functionalSkills,
  ];
  return collections.every((items) => !Array.isArray(items) || items.length === 0);
}
