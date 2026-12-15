import type { Experience, ResumeData } from '../types/resume';
import type { ApplicationStatus, InterviewStep, JobApplication } from '../types/tracker';
import type { OptimizationResult } from './atsOptimizer';
import { apiService } from './apiService';

export const TRACKER_LOCAL_STORAGE_KEY = 'ats_applications_tracker';
const MIN_SUBSTRING_MATCH_LENGTH = 40;

/**
 * Unified system/user prompt pair suitable for both Cloud proxy (`apiService.proxyLlm`)
 * and direct Gemini API calls.
 */
export interface AiPromptPair {
  systemPrompt: string;
  userPrompt: string;
}

export interface FormatCandidateProfileOptions {
  language?: 'fr' | 'en';
  compact?: (val: string, max: number) => string;
  expDescMaxChars?: number;
  summaryMaxChars?: number;
}

export interface FormatInterviewStepsTimelineOptions {
  language?: 'fr' | 'en';
  focusStepId?: string | null;
  compact?: (val: string, max: number) => string;
  perStepNotesMaxChars?: number;
  totalMaxChars?: number;
}

export interface ResolveMatchingApplicationOptions {
  selectedApplication?: JobApplication | null;
  isCloudConnected?: boolean;
}

export interface BuildCoverLetterPromptOptions {
  resumeData: ResumeData;
  jobDescription?: string;
  language?: 'fr' | 'en';
  companyName?: string;
  roleTitle?: string;
  companyType?: JobApplication['companyType'] | string;
  contractType?: JobApplication['contractType'] | string;
  location?: string;
  skillsDossierText?: string;
  applicationNotes?: string;
  interviewSteps?: InterviewStep[];
  atsResult?: OptimizationResult | null;
  application?: JobApplication | null;
}

export interface BuildInterviewPrepPromptOptions {
  resumeData: ResumeData;
  stepTitle: string;
  focusStepId?: string | null;
  jobDescription?: string;
  language?: 'fr' | 'en';
  companyName?: string;
  roleTitle?: string;
  companyType?: JobApplication['companyType'] | string;
  contractType?: JobApplication['contractType'] | string;
  location?: string;
  status?: ApplicationStatus | string;
  skillsDossierText?: string;
  applicationNotes?: string;
  interviewSteps?: InterviewStep[];
  application?: JobApplication | null;
}

export interface BuildSalaryEstimatePromptOptions {
  resumeData: ResumeData;
  language?: 'fr' | 'en';
  companyName?: string;
  roleTitle?: string;
  companyType?: JobApplication['companyType'] | string;
  location?: string;
  contractType?: JobApplication['contractType'] | string;
  salaryExpectation?: number;
  salaryOffer?: number;
  tjmExpectation?: number;
  tjmOffer?: number;
  jobDescription?: string;
  skillsDossierText?: string;
  applicationNotes?: string;
  interviewSteps?: InterviewStep[];
  application?: JobApplication | null;
}

export interface BuildAtsAdvisorPromptOptions {
  resumeData: ResumeData;
  atsResult?: OptimizationResult | null;
  matchedApplication?: JobApplication | null;
  jobDescription?: string;
  language?: 'fr' | 'en';
}

interface ParsedDateToken {
  year: number;
  month: number | null; // 1-12 when explicit, null when year-only
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  janv: 1,
  janvier: 1,
  january: 1,
  feb: 2,
  febr: 2,
  february: 2,
  fev: 2,
  fevr: 2,
  fevrier: 2,
  mar: 3,
  march: 3,
  mars: 3,
  apr: 4,
  april: 4,
  avr: 4,
  avril: 4,
  may: 5,
  mai: 5,
  jun: 6,
  june: 6,
  juin: 6,
  jul: 7,
  july: 7,
  juil: 7,
  juillet: 7,
  aug: 8,
  august: 8,
  aout: 8,
  sep: 9,
  sept: 9,
  september: 9,
  septembre: 9,
  oct: 10,
  october: 10,
  octobre: 10,
  nov: 11,
  november: 11,
  novembre: 11,
  dec: 12,
  december: 12,
  decembre: 12,
};

const PRESENT_TOKENS = new Set([
  'present',
  'actuel',
  'actuelle',
  'actuellement',
  'en cours',
  'encours',
  "aujourd'hui",
  'aujourdhui',
  'now',
  'today',
  'current',
  'currently',
  'maintenant',
  'a ce jour',
  'ce jour',
]);

const stripAccents = (value: string): string =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const normalizeWhitespace = (value?: string | null): string =>
  (value || '').replace(/\s+/g, ' ').trim();

const isPresentDateString = (raw?: string | null): boolean => {
  if (!raw) return false;
  const normalized = stripAccents(raw)
    .toLowerCase()
    .replace(/[.,;:!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return PRESENT_TOKENS.has(normalized);
};

const parseResumeDate = (raw?: string | null): ParsedDateToken | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Year only: YYYY
  const yearOnly = trimmed.match(/^(\d{4})$/);
  if (yearOnly) {
    const year = Number(yearOnly[1]);
    if (year >= 1950 && year <= 2100) {
      return { year, month: null };
    }
    return null;
  }

  // 2. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  // 3. YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = trimmed.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  // 4. MM/YYYY, MM-YYYY, MM.YYYY
  const myMatch = trimmed.match(/^(\d{1,2})[./-](\d{4})$/);
  if (myMatch) {
    const month = Number(myMatch[1]);
    const year = Number(myMatch[2]);
    if (month >= 1 && month <= 12 && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  // 5. YYYY-MM or YYYY/MM
  const ymMatch = trimmed.match(/^(\d{4})[./-](\d{1,2})$/);
  if (ymMatch) {
    const year = Number(ymMatch[1]);
    const month = Number(ymMatch[2]);
    if (month >= 1 && month <= 12 && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  // 6. Month name + Year (FR & EN, e.g. "Jan 2020", "mars 2021", "févr. 2022", "Sept 2023", "15 mars 2021")
  const tokens = stripAccents(trimmed)
    .toLowerCase()
    .replace(/[.,;/\-()]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let foundYear: number | null = null;
  let foundMonth: number | null = null;

  for (const token of tokens) {
    if (/^\d{4}$/.test(token)) {
      const y = Number(token);
      if (y >= 1950 && y <= 2100) {
        foundYear = y;
      }
    } else if (MONTH_NAME_MAP[token] !== undefined) {
      foundMonth = MONTH_NAME_MAP[token];
    }
  }

  if (foundYear !== null) {
    return { year: foundYear, month: foundMonth };
  }

  return null;
};

/**
 * Estimates total non-overlapping professional experience in years from a list of CV experiences.
 *
 * - Parses diverse date formats (`YYYY`, `MM/YYYY`, `YYYY-MM`, `DD/MM/YYYY`, FR & EN month names).
 * - Resolves `current === true` and present-date keywords (`Present`, `Présent`, `Actuel`, `En cours`,
 *   `Aujourd'hui`, `Now`, `Today`) against `referenceYear ?? new Date().getFullYear()`.
 * - Merges overlapping month intervals so concurrent roles are not double-counted.
 * - Returns years rounded to the nearest 0.5 (integer when exact), or `null` if no valid interval exists.
 */
export const estimateYearsOfExperience = (
  experiences: Experience[],
  referenceYear?: number
): number | null => {
  if (!Array.isArray(experiences) || experiences.length === 0) {
    return null;
  }

  const targetRefYear = referenceYear ?? new Date().getFullYear();
  const intervals: Array<[number, number]> = [];

  for (const exp of experiences) {
    if (!exp) continue;
    const startParsed = parseResumeDate(exp.startDate);
    if (!startParsed) continue;

    const startIdx = startParsed.year * 12 + (startParsed.month !== null ? startParsed.month - 1 : 0);
    const isPresent = exp.current === true || isPresentDateString(exp.endDate);

    let endIdx: number;
    if (isPresent) {
      const defaultPresentIdx = targetRefYear * 12;
      if (startIdx >= defaultPresentIdx && startParsed.year === targetRefYear) {
        // Role started within the reference year itself: count through end of referenceYear
        endIdx = targetRefYear * 12 + 12;
      } else {
        endIdx = defaultPresentIdx;
      }
    } else {
      const endParsed = parseResumeDate(exp.endDate);
      if (!endParsed) continue;

      if (endParsed.month !== null) {
        // Inclusive of the explicit end month
        endIdx = endParsed.year * 12 + endParsed.month;
      } else if (endParsed.year === startParsed.year) {
        // Same-year role without explicit end month
        endIdx = endParsed.year * 12 + 12;
      } else {
        endIdx = endParsed.year * 12;
      }
    }

    if (endIdx > startIdx) {
      intervals.push([startIdx, endIdx]);
    }
  }

  if (intervals.length === 0) {
    return null;
  }

  intervals.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));

  const merged: Array<[number, number]> = [];
  for (const [start, end] of intervals) {
    if (merged.length === 0) {
      merged.push([start, end]);
    } else {
      const last = merged[merged.length - 1];
      if (start <= last[1]) {
        last[1] = Math.max(last[1], end);
      } else {
        merged.push([start, end]);
      }
    }
  }

  const totalMonths = merged.reduce((sum, [start, end]) => sum + (end - start), 0);
  if (totalMonths <= 0) {
    return null;
  }

  return Math.round((totalMonths / 12) * 2) / 2;
};

/**
 * Formats a numeric language proficiency level (`1`..`3`) into a human-readable label.
 */
export const formatLanguageLevel = (
  level: number,
  language: 'fr' | 'en' = 'fr'
): string => {
  const isFr = language === 'fr';
  if (level >= 3) {
    return isFr ? 'Courant / Natif' : 'Fluent / Native';
  }
  if (level === 2) {
    return isFr ? 'Professionnel' : 'Working proficiency';
  }
  return isFr ? 'Notions' : 'Basic';
};

/**
 * Formats a company typology key (`startup`, `scaleup`, `pme`, `esn`, `grand_groupe`) into a readable label.
 */
export const formatCompanyTypeLabel = (
  type?: string,
  language: 'fr' | 'en' = 'fr'
): string => {
  const isFr = language === 'fr';
  const normalized = (type || '').trim().toLowerCase();
  if (!normalized) {
    return isFr ? 'Non spécifié' : 'Not specified';
  }
  switch (normalized) {
    case 'startup':
      return 'Startup';
    case 'scaleup':
      return 'Scale-up';
    case 'pme':
      return isFr ? 'PME' : 'SME / SMB';
    case 'esn':
      return isFr ? 'ESN / Société de conseil IT' : 'IT Consulting / Digital Services (ESN)';
    case 'grand_groupe':
      return isFr ? 'Grand Groupe' : 'Enterprise / Large Corporation';
    default:
      return (type || '').trim();
  }
};

/**
 * Formats a contract type key (`cdi`, `freelance`) into a readable label.
 */
export const formatContractTypeLabel = (
  type?: string,
  language: 'fr' | 'en' = 'fr'
): string => {
  const isFr = language === 'fr';
  const normalized = (type || '').trim().toLowerCase();
  if (!normalized) {
    return isFr ? 'Non spécifié' : 'Not specified';
  }
  switch (normalized) {
    case 'cdi':
      return isFr ? 'CDI (Salarié)' : 'Permanent (CDI / Full-time)';
    case 'freelance':
      return isFr ? 'Freelance (TJM)' : 'Freelance (Daily Rate / TJM)';
    default:
      return (type || '').trim();
  }
};

/**
 * Formats an `InterviewStep['status']` value into a localized human-readable label.
 */
export const formatStepStatusLabel = (
  status: InterviewStep['status'],
  language: 'fr' | 'en' = 'fr'
): string => {
  const isFr = language === 'fr';
  switch (status) {
    case 'completed':
      return isFr ? 'Complété' : 'Completed';
    case 'failed':
      return isFr ? 'Échoué' : 'Failed';
    case 'pending':
    default:
      return isFr ? 'À venir' : 'Pending';
  }
};

/**
 * Returns a pure sanitized copy of `resumeData` for LLM JSON prompts by removing
 * `targetJobDescription`, `coverLetter`, and `personalInfo.photoUrl` (preventing large base64 payloads
 * and prompt bleeding) without mutating the original object.
 */
export const cleanResumeForAiPrompt = (
  resumeData: ResumeData
): Omit<ResumeData, 'targetJobDescription' | 'coverLetter'> => {
  const cleanedPersonalInfo = { ...(resumeData.personalInfo || {}) };
  delete cleanedPersonalInfo.photoUrl;
  const cleaned: ResumeData = {
    ...resumeData,
    personalInfo: cleanedPersonalInfo,
  };
  delete cleaned.targetJobDescription;
  delete cleaned.coverLetter;
  return cleaned;
};

/**
 * Formats a rich textual candidate profile block from `resumeData` for system prompts,
 * including estimated years of experience, languages with levels, interests, experience locations,
 * and education specializations, with optional compaction hooks for Eco Mode.
 */
export const formatCandidateProfileBlock = (
  resumeData: ResumeData,
  options: FormatCandidateProfileOptions = {}
): string => {
  const lang: 'fr' | 'en' = options.language ?? (resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = lang === 'fr';
  const compact = options.compact ?? ((val: string) => val);
  const summaryMaxChars = options.summaryMaxChars ?? 800;
  const expDescMaxChars = options.expDescMaxChars ?? 600;

  const personal = resumeData.personalInfo || ({} as ResumeData['personalInfo']);
  const name = personal.fullName?.trim() || (isFr ? 'Candidat' : 'Candidate');
  const title = personal.jobTitle?.trim() || (isFr ? 'Non spécifié' : 'Not specified');
  const location = personal.location?.trim() || (isFr ? 'Non spécifiée' : 'Not specified');
  const yearsExp = estimateYearsOfExperience(resumeData.experience || []);

  const rawSummary = (resumeData.summary || '').trim();
  const summary = rawSummary
    ? compact(rawSummary, summaryMaxChars)
    : isFr
      ? 'Non renseigné'
      : 'Not provided';

  const skillNames = (resumeData.skills || []).map((s) => s.name?.trim()).filter(Boolean);
  const skillsList = skillNames.join(', ') || (isFr ? 'Aucune' : 'None');

  const languageEntries = (resumeData.resumeLanguages || [])
    .filter((l) => l.name?.trim())
    .map((l) => `${l.name.trim()} (${formatLanguageLevel(l.level, lang)})`);

  const interestNames = (resumeData.interests || [])
    .map((i) => i.name?.trim())
    .filter(Boolean);

  const experiencesList = (resumeData.experience || [])
    .map((exp) => {
      const normalizedDesc = normalizeWhitespace(exp.description);
      const desc = normalizedDesc ? compact(normalizedDesc, expDescMaxChars) : '';
      const period = `${exp.startDate || '?'} - ${
        exp.current ? (isFr ? 'Présent' : 'Present') : exp.endDate || '?'
      }`;
      const locPart = exp.location?.trim() ? `, ${exp.location.trim()}` : '';
      if (isFr) {
        return `- ${exp.role || 'Poste'} chez ${exp.company || 'Entreprise'}${locPart} (${period})${
          desc ? ` : ${desc}` : ''
        }`;
      }
      return `- ${exp.role || 'Role'} at ${exp.company || 'Company'}${locPart} (${period})${
        desc ? `: ${desc}` : ''
      }`;
    })
    .join('\n');

  const educationList = (resumeData.education || [])
    .map((edu) => {
      const period =
        edu.startDate || edu.endDate ? ` (${edu.startDate || '?'} - ${edu.endDate || '?'})` : '';
      const normalizedEduDesc = normalizeWhitespace(edu.description);
      const eduDesc = normalizedEduDesc ? compact(normalizedEduDesc, expDescMaxChars) : '';
      const sep = isFr ? ' : ' : ': ';
      return `- ${edu.degree || (isFr ? 'Diplôme' : 'Degree')} - ${
        edu.school || (isFr ? 'École' : 'School')
      }${period}${eduDesc ? `${sep}${eduDesc}` : ''}`;
    })
    .join('\n');

  const lines: string[] = isFr
    ? [
        `- Nom : ${name}`,
        `- Titre professionnel : ${title}`,
        `- Localisation : ${location}`,
        ...(yearsExp !== null
          ? [`- Expérience totale estimée : ${yearsExp} ${yearsExp >= 2 ? 'ans' : 'an'}`]
          : []),
        `- Résumé / Pitch : ${summary}`,
        `- Compétences actuelles : ${skillsList}`,
        ...(languageEntries.length > 0 ? [`- Langues : ${languageEntries.join(', ')}`] : []),
        ...(interestNames.length > 0 ? [`- Centres d'intérêt : ${interestNames.join(', ')}`] : []),
        `- Expériences professionnelles :\n${experiencesList || 'Aucune expérience renseignée.'}`,
        `- Formation :\n${educationList || 'Aucune formation renseignée.'}`,
      ]
    : [
        `- Name: ${name}`,
        `- Job Title: ${title}`,
        `- Location: ${location}`,
        ...(yearsExp !== null
          ? [`- Estimated Total Experience: ${yearsExp} ${yearsExp === 1 ? 'year' : 'years'}`]
          : []),
        `- Summary / Pitch: ${summary}`,
        `- Skills: ${skillsList}`,
        ...(languageEntries.length > 0 ? [`- Languages: ${languageEntries.join(', ')}`] : []),
        ...(interestNames.length > 0 ? [`- Interests: ${interestNames.join(', ')}`] : []),
        `- Work Experience:\n${experiencesList || 'No experience provided.'}`,
        `- Education:\n${educationList || 'No education provided.'}`,
      ];

  return lines.join('\n');
};

/**
 * Formats a concise textual ATS diagnostic summary from an `OptimizationResult`.
 * Returns an empty string when no target keywords or target title are available.
 */
export const formatAtsDiagnosticSummary = (
  result?: OptimizationResult | null,
  language: 'fr' | 'en' = 'fr'
): string => {
  if (!result) return '';
  const hasKeywords = (result.targetKeywords?.length ?? 0) > 0;
  const hasTargetTitle = Boolean(result.titleAnalysis?.targetTitle?.trim());
  if (!hasKeywords && !hasTargetTitle) {
    return '';
  }

  const isFr = language === 'fr';
  const foundStr =
    result.foundKeywords.length > 0
      ? result.foundKeywords.join(', ')
      : isFr
        ? 'Aucun'
        : 'None';
  const missingStr =
    result.missingKeywords.length > 0
      ? result.missingKeywords.join(', ')
      : isFr
        ? 'Aucun'
        : 'None';

  const matchStatusLabel = isFr
    ? result.titleAnalysis.match === 'exact'
      ? 'Exacte'
      : result.titleAnalysis.match === 'partial'
        ? 'Partielle'
        : 'Aucune'
    : result.titleAnalysis.match;

  const lines: string[] = isFr
    ? [
        `- Score de matching ATS : ${result.matchScore}%${
          hasKeywords
            ? ` (${result.foundKeywords.length}/${result.targetKeywords.length} mots-clés)`
            : ''
        }`,
        `- Mots-clés trouvés : ${foundStr}`,
        `- Mots-clés manquants : ${missingStr}`,
        `- Correspondance du titre : "${result.titleAnalysis.resumeTitle || 'Non renseigné'}" vs cible "${
          result.titleAnalysis.targetTitle || 'Non détectée'
        }" (${matchStatusLabel})`,
        `- Verbes d'action : ${result.actionVerbsAnalysis.count} détecté(s) (${result.actionVerbsAnalysis.score}/100)`,
      ]
    : [
        `- ATS Match Score: ${result.matchScore}%${
          hasKeywords
            ? ` (${result.foundKeywords.length}/${result.targetKeywords.length} keywords)`
            : ''
        }`,
        `- Found keywords: ${foundStr}`,
        `- Missing keywords: ${missingStr}`,
        `- Title match: "${result.titleAnalysis.resumeTitle || 'Not specified'}" vs target "${
          result.titleAnalysis.targetTitle || 'Not detected'
        }" (${matchStatusLabel})`,
        `- Action verbs: ${result.actionVerbsAnalysis.count} found (${result.actionVerbsAnalysis.score}/100)`,
      ];

  if (result.contactAnalysis?.missingCrucial?.length > 0) {
    lines.push(
      isFr
        ? `- Contacts essentiels manquants : ${result.contactAnalysis.missingCrucial.join(', ')}`
        : `- Missing crucial contacts: ${result.contactAnalysis.missingCrucial.join(', ')}`
    );
  }

  return lines.join('\n');
};

/**
 * Formats an interview steps timeline chronologically with step status, optional date, target marker,
 * and step notes (explicitly omitting `aiPrep` to prevent bloat and prompt echo).
 */
export const formatInterviewStepsTimeline = (
  steps?: InterviewStep[] | null,
  options: FormatInterviewStepsTimelineOptions = {}
): string => {
  if (!steps || steps.length === 0) {
    return '';
  }

  const lang: 'fr' | 'en' = options.language ?? 'fr';
  const isFr = lang === 'fr';
  const perStepLimit = options.perStepNotesMaxChars ?? 400;

  const lines = steps.map((step, index) => {
    const title = step.title?.trim() || (isFr ? `Étape ${index + 1}` : `Step ${index + 1}`);
    const statusLabel = formatStepStatusLabel(step.status, lang);
    const datePart = step.date?.trim() ? ` (${step.date.trim()})` : '';
    const focusMarker =
      options.focusStepId && step.id === options.focusStepId
        ? isFr
          ? ' [ÉTAPE CIBLÉE]'
          : ' [TARGET STEP]'
        : '';

    const rawNotes = (step.notes || '').trim();
    let notesText = '';
    if (rawNotes) {
      if (options.compact) {
        notesText = options.compact(rawNotes, perStepLimit);
      } else if (
        options.perStepNotesMaxChars !== undefined &&
        rawNotes.length > options.perStepNotesMaxChars
      ) {
        const sliceLen = Math.max(1, options.perStepNotesMaxChars - 1);
        notesText = `${rawNotes.slice(0, sliceLen).trimEnd()}…`;
      } else {
        notesText = rawNotes;
      }
    }

    const header = `${index + 1}. [${statusLabel}] ${title}${datePart}${focusMarker}`;
    if (!notesText) {
      return header;
    }
    return `${header}\n   ${isFr ? 'Notes' : 'Notes'}: ${notesText.replace(/\n+/g, ' ')}`;
  });

  const formatted = lines.join('\n');
  if (
    options.totalMaxChars !== undefined &&
    options.totalMaxChars > 0 &&
    formatted.length > options.totalMaxChars
  ) {
    if (options.totalMaxChars === 1) {
      return formatted.slice(0, 1);
    }
    return `${formatted.slice(0, options.totalMaxChars - 1).trimEnd()}…`;
  }

  return formatted;
};

/**
 * Pure helper that injects unsaved live notes from the active editor textarea into the matching
 * `InterviewStep` without mutating the input array or step objects.
 */
export const mergeLiveStepNotes = (
  steps: InterviewStep[] | undefined,
  activeStepId: string | null,
  liveNotesText: string
): InterviewStep[] => {
  if (!steps || steps.length === 0) {
    return [];
  }
  return steps.map((step) =>
    activeStepId && step.id === activeStepId
      ? { ...step, notes: liveNotesText }
      : { ...step }
  );
};

const normalizeMatchText = (value?: string | null): string =>
  (value || '').replace(/\s+/g, ' ').trim().toLowerCase();

const computeRichnessScore = (app: JobApplication): number => {
  let score = 0;
  if (app.skillsDossierText?.trim()) score += 4;
  if (app.notes?.trim()) score += 2;
  if (app.interviewSteps && app.interviewSteps.length > 0) {
    score += 2;
    if (app.interviewSteps.some((s) => s.notes?.trim())) {
      score += 1;
    }
  }
  return score;
};

/**
 * Matches a target job description against a list of `JobApplication` entries using whitespace-normalized
 * exact comparison or >= 40-character prefix/substring matching, prioritizing entries that carry
 * `skillsDossierText`, `notes`, or `interviewSteps`.
 */
export const matchJobDescriptionToApplication = (
  targetJobDescription: string,
  apps: JobApplication[]
): JobApplication | null => {
  const normTarget = normalizeMatchText(targetJobDescription);
  if (!normTarget || !Array.isArray(apps) || apps.length === 0) {
    return null;
  }

  interface CandidateMatch {
    app: JobApplication;
    isExact: boolean;
    hasRichContext: boolean;
    richnessScore: number;
    index: number;
  }

  const matches: CandidateMatch[] = [];

  apps.forEach((app, index) => {
    const normAppJd = normalizeMatchText(app?.jobDescription);
    if (!normAppJd) return;

    const isExact = normAppJd === normTarget;
    let isMatch = isExact;

    if (!isMatch) {
      const targetLongEnough = normTarget.length >= MIN_SUBSTRING_MATCH_LENGTH;
      const appLongEnough = normAppJd.length >= MIN_SUBSTRING_MATCH_LENGTH;

      if (targetLongEnough && normAppJd.includes(normTarget)) {
        isMatch = true;
      } else if (appLongEnough && normTarget.includes(normAppJd)) {
        isMatch = true;
      } else if (
        targetLongEnough &&
        appLongEnough &&
        (normTarget.includes(normAppJd.slice(0, MIN_SUBSTRING_MATCH_LENGTH)) ||
          normAppJd.includes(normTarget.slice(0, MIN_SUBSTRING_MATCH_LENGTH)))
      ) {
        isMatch = true;
      }
    }

    if (isMatch) {
      const richnessScore = computeRichnessScore(app);
      matches.push({
        app,
        isExact,
        hasRichContext: richnessScore > 0,
        richnessScore,
        index,
      });
    }
  });

  if (matches.length === 0) {
    return null;
  }

  matches.sort((a, b) => {
    if (a.hasRichContext !== b.hasRichContext) {
      return a.hasRichContext ? -1 : 1;
    }
    if (a.isExact !== b.isExact) {
      return a.isExact ? -1 : 1;
    }
    if (a.richnessScore !== b.richnessScore) {
      return b.richnessScore - a.richnessScore;
    }
    return a.index - b.index;
  });

  return matches[0].app;
};

const readLocalStorageApplications = (): JobApplication[] => {
  try {
    if (typeof localStorage === 'undefined') {
      return [];
    }
    const raw = localStorage.getItem(TRACKER_LOCAL_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as JobApplication[]) : [];
  } catch {
    return [];
  }
};

const mergeApplicationWithCachedDetail = (app: JobApplication): JobApplication => {
  if (!app?.id) return app;
  const cachedDetail = apiService.getCachedApplicationDetail(app.id);
  return cachedDetail ? { ...app, ...cachedDetail } : app;
};

const needsDetailHydration = (app: JobApplication): boolean => {
  if (app.id && apiService.getCachedApplicationDetail(app.id)) {
    return false;
  }
  const hasDossier = Boolean(app.skillsDossierText?.trim());
  const hasNotes = Boolean(app.notes?.trim());
  const hasStepsWithNotes = Boolean(
    app.interviewSteps &&
      app.interviewSteps.length > 0 &&
      app.interviewSteps.some((s) => typeof s.notes === 'string' && s.notes.trim().length > 0)
  );
  const hasIncompleteSteps = Boolean(
    app.interviewSteps && app.interviewSteps.some((s) => s.notes === undefined)
  );

  return (!hasDossier && !hasNotes && !hasStepsWithNotes) || hasIncompleteSteps;
};

/**
 * Synchronously resolves a matching `JobApplication` for `targetJobDescription` from in-memory caches
 * and local storage: checks `selectedApplication`, then `apiService` summary/detail caches, and finally
 * `localStorage.getItem('ats_applications_tracker')`.
 */
export const findCachedMatchingApplication = (
  targetJobDescription: string,
  selectedApplication?: JobApplication | null
): JobApplication | null => {
  if (!normalizeMatchText(targetJobDescription)) {
    return null;
  }

  if (selectedApplication) {
    const mergedSelected = mergeApplicationWithCachedDetail(selectedApplication);
    const matchedSelected = matchJobDescriptionToApplication(targetJobDescription, [mergedSelected]);
    if (matchedSelected) {
      return matchedSelected;
    }
  }

  const cachedSummaries = apiService.getCachedApplicationsSummary();
  if (cachedSummaries && cachedSummaries.length > 0) {
    const mergedCached = cachedSummaries.map(mergeApplicationWithCachedDetail);
    const matchedCached = matchJobDescriptionToApplication(targetJobDescription, mergedCached);
    if (matchedCached) {
      return matchedCached;
    }
  }

  const localApps = readLocalStorageApplications();
  if (localApps.length > 0) {
    return matchJobDescriptionToApplication(targetJobDescription, localApps);
  }

  return null;
};

/**
 * Asynchronously resolves the richest matching `JobApplication` for `targetJobDescription` across
 * `selectedApplication`, in-memory Cloud caches, Cloud summary/detail endpoints (`fetchApplicationsSummary`
 * and `fetchApplicationById` when `skillsDossierText` / `notes` / `interviewSteps` are missing), and
 * `localStorage` fallback. Never throws on network or storage failures.
 */
export const resolveMatchingApplicationForJob = async (
  targetJobDescription: string,
  options: ResolveMatchingApplicationOptions = {}
): Promise<JobApplication | null> => {
  const normTarget = normalizeMatchText(targetJobDescription);
  if (!normTarget) {
    return null;
  }

  const isCloudConnected = options.isCloudConnected ?? apiService.isLoggedIn();

  const hydrateIfNeeded = async (app: JobApplication): Promise<JobApplication> => {
    const merged = mergeApplicationWithCachedDetail(app);
    if (!isCloudConnected || !merged.id || !needsDetailHydration(merged)) {
      return merged;
    }
    try {
      const full = await apiService.fetchApplicationById(merged.id);
      return full ? { ...merged, ...full } : merged;
    } catch {
      return merged;
    }
  };

  const probeUnhydratedSummaries = async (
    summaries: JobApplication[]
  ): Promise<JobApplication | null> => {
    const unhydratedCandidates = summaries.filter((app) => {
      if (app.jobDescription) return false;
      const normCompany = normalizeMatchText(app.companyName);
      const normRole = normalizeMatchText(app.roleTitle);
      return Boolean(
        (normCompany && normTarget.includes(normCompany)) ||
          (normRole && normTarget.includes(normRole))
      );
    });
    if (unhydratedCandidates.length === 0) {
      return null;
    }
    const hydratedList: JobApplication[] = [];
    for (const candidate of unhydratedCandidates.slice(0, 5)) {
      if (!candidate.id) continue;
      try {
        const full = await apiService.fetchApplicationById(candidate.id);
        if (full) hydratedList.push(full);
      } catch {
        // Ignore individual fetch failure and continue
      }
    }
    return matchJobDescriptionToApplication(targetJobDescription, hydratedList);
  };

  try {
    // 1. Check selectedApplication if it matches the target JD
    if (options.selectedApplication) {
      const mergedSelected = mergeApplicationWithCachedDetail(options.selectedApplication);
      const matchedSelected = matchJobDescriptionToApplication(targetJobDescription, [mergedSelected]);
      if (matchedSelected) {
        return await hydrateIfNeeded(matchedSelected);
      }
    }

    // 2. Check existing in-memory Cloud summary + detail caches
    const cachedSummaries = apiService.getCachedApplicationsSummary();
    if (cachedSummaries && cachedSummaries.length > 0) {
      const mergedCached = cachedSummaries.map(mergeApplicationWithCachedDetail);
      const matchedCached = matchJobDescriptionToApplication(targetJobDescription, mergedCached);
      if (matchedCached) {
        return await hydrateIfNeeded(matchedCached);
      }
      if (isCloudConnected) {
        const probedCached = await probeUnhydratedSummaries(mergedCached);
        if (probedCached) {
          return probedCached;
        }
      }
    }

    // 3. If Cloud connected and summary cache is empty, fetch summaries and hydrate matched detail
    if (isCloudConnected && (!cachedSummaries || cachedSummaries.length === 0)) {
      const fetchedSummaries = await apiService.fetchApplicationsSummary();
      if (Array.isArray(fetchedSummaries) && fetchedSummaries.length > 0) {
        const mergedFetched = fetchedSummaries.map(mergeApplicationWithCachedDetail);
        const directMatch = matchJobDescriptionToApplication(targetJobDescription, mergedFetched);
        if (directMatch) {
          return await hydrateIfNeeded(directMatch);
        }
        const probedFetched = await probeUnhydratedSummaries(mergedFetched);
        if (probedFetched) {
          return probedFetched;
        }
      }
    }
  } catch {
    // Fall back gracefully to localStorage below
  }

  // 4. Fallback to localStorage tracker entries
  const localApps = readLocalStorageApplications();
  if (localApps.length > 0) {
    return matchJobDescriptionToApplication(targetJobDescription, localApps);
  }

  return null;
};

/**
 * Builds unified Cloud/Direct prompts for a tailored cover letter strictly following
 * body-only formatting compatible with `CoverLetterPDFTemplate.tsx` (zero duplicate sender/recipient/date/subject
 * headers, zero bracket placeholders, relevancy filtering, and anti-AI-cliché rules).
 */
export const buildCoverLetterPrompt = (
  options: BuildCoverLetterPromptOptions
): AiPromptPair => {
  const app = options.application;
  const language: 'fr' | 'en' =
    options.language ?? (options.resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = language === 'fr';
  const langLabel = isFr ? 'French' : 'English';

  const cleanedResume = cleanResumeForAiPrompt(options.resumeData);
  const candidateName =
    cleanedResume.personalInfo?.fullName?.trim() || (isFr ? 'Candidat' : 'Candidate');
  const yearsExp = estimateYearsOfExperience(options.resumeData.experience || []);

  const companyName = (options.companyName ?? app?.companyName ?? '').trim();
  const roleTitle = (options.roleTitle ?? app?.roleTitle ?? '').trim();
  const companyType = options.companyType ?? app?.companyType ?? '';
  const contractType = options.contractType ?? app?.contractType ?? '';
  const location = (options.location ?? app?.location ?? '').trim();
  const jobDescription = (
    options.jobDescription ??
    app?.jobDescription ??
    options.resumeData.targetJobDescription ??
    ''
  ).trim();
  const skillsDossierText = (options.skillsDossierText ?? app?.skillsDossierText ?? '').trim();
  const applicationNotes = (options.applicationNotes ?? app?.notes ?? '').trim();
  const stepsTimeline = formatInterviewStepsTimeline(
    options.interviewSteps ?? app?.interviewSteps,
    { language }
  );
  const atsSummary = formatAtsDiagnosticSummary(options.atsResult, language);

  const systemPrompt = isFr
    ? 'Vous êtes un rédacteur carrière senior et conseiller en recrutement expert. Vous rédigez des lettres de motivation authentiques, humaines, concises et ciblées, uniquement le corps de lettre sans en-têtes ni placeholders.'
    : 'You are a senior professional copywriter and career advisor. You write authentic, human-sounding, concise, and targeted cover letters as strict body-only text without duplicate headers or placeholders.';

  const contextLines: string[] = [];
  if (companyName) contextLines.push(`- Target Company: "${companyName}"`);
  if (roleTitle) contextLines.push(`- Target Role Title: "${roleTitle}"`);
  if (companyType) {
    contextLines.push(`- Company Type: ${formatCompanyTypeLabel(companyType, language)}`);
  }
  if (contractType) {
    contextLines.push(`- Contract Type: ${formatContractTypeLabel(contractType, language)}`);
  }
  if (location) contextLines.push(`- Job Location: ${location}`);
  if (yearsExp !== null) contextLines.push(`- Estimated Candidate Experience: ${yearsExp} years`);

  const extraSections: string[] = [];
  if (atsSummary) {
    extraSections.push(`ATS Diagnostic Context:\n${atsSummary}`);
  }
  if (skillsDossierText) {
    extraSections.push(
      `Candidate Master Background Document (Dossier de compétences):\n${skillsDossierText}`
    );
  }
  if (applicationNotes) {
    extraSections.push(`Application Notes:\n${applicationNotes}`);
  }
  if (stepsTimeline) {
    extraSections.push(`Interview Steps History & Notes:\n${stepsTimeline}`);
  }

  const userPrompt = `
Task: Write a highly personalized, custom cover letter for the candidate that feels 100% human-written, authentic, and naturally persuasive.
Language: Write the entire letter in ${langLabel}.
${contextLines.length > 0 ? `Context:\n${contextLines.join('\n')}` : ''}
${extraSections.length > 0 ? `\n${extraSections.join('\n\n')}` : ''}

CONSTRAINTS & RULES (CRITICAL):

1. **RELEVANCY FILTERING (MANDATORY)**:
   - First, read the Job Description and identify the core technologies, competencies, and primary theme.
   - Scan the Candidate's Resume, Dossier, and Application Context.
   - Only mention and detail experiences, projects, and skills that are DIRECTLY relevant to the Job Description theme.
   - Strictly exclude unrelated experiences. Do not list skills just for the sake of listing them; select 1 or 2 main professional achievements that demonstrate fit and elaborate on them simply.
   - If application notes or interview feedback mention specific priorities, weave them in naturally without fabricating facts.

2. **HUMAN-WRITTEN FEEL & AI DETECTOR EVASION (CRITICAL)**:
   - Avoid AI clichés and marketing hyperbole:
     - Forbidden terms in French: "C'est avec un grand enthousiasme", "C'est avec un réel enthousiasme", "Je suis ravi de", "Je suis particulièrement ravi", "En tant que passionné", "De plus", "En conclusion", "Mon profil correspond parfaitement", "En effet", "Je suis convaincu que", "Fort de mon expérience", "Relever ce défi", "Synergie", "Impact significatif", "Permettez-moi de", "A travers cette lettre", "Au sein de votre".
     - Forbidden terms in English: "It is with great enthusiasm", "I am thrilled to apply", "Furthermore", "In conclusion", "As a passionate", "My background aligns perfectly", "Indeed", "I am confident that", "Leverage", "Significantly impact", "Excited to join", "Testament to".
   - Vary sentence structure: mix short, punchy sentences with longer ones. Use active verbs and avoid repetitive sentence openings.
   - Humble, mature, and direct tone: write as a real professional talking to another professional.

3. **STRICT BODY-ONLY FORMATTING (COMPATIBLE WITH CoverLetterPDFTemplate.tsx)**:
   - Do NOT generate any sender contact headers at the top (no name, email, phone, address, LinkedIn, or portfolio block).
   - Do NOT generate a date line or location-date line.
   - Do NOT generate any recipient headers (e.g., "À l'attention de...", "To the Hiring Team").
   - Do NOT generate a Subject line (e.g., "Objet : ...", "Subject: ...").
   - The PDF renderer (CoverLetterPDFTemplate.tsx) places sender, recipient, date, and subject automatically; duplicating them is strictly forbidden.
   - Start directly with the professional greeting (e.g., "Madame, Monsieur," or "Dear Hiring Team,").
   - Write clean body paragraphs separated by newlines. Do NOT add markdown headers (#), bold titles, or intro/outro explanations.
   - End naturally with a formal closing salutation (e.g., "Cordialement," or "Sincerely,") followed by the candidate's name "${candidateName}" on a new line.
   - ZERO PLACEHOLDERS & ANTI-HACK POLICY: Never output bracket placeholders (such as square-bracketed tags for date, name, recruiter, or company) and never include artificial status labels.

Job Description:
${jobDescription || (isFr ? 'Candidature générale' : 'General application')}

Resume JSON:
${JSON.stringify(cleanedResume)}
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Builds unified Cloud/Direct prompts for a 4-section customized Interview Preparation Guide
 * incorporating company/contract metadata, estimated years of experience, skills dossier,
 * general application notes, and the full interview steps timeline with step notes.
 */
export const buildInterviewPrepPrompt = (
  options: BuildInterviewPrepPromptOptions
): AiPromptPair => {
  const app = options.application;
  const language: 'fr' | 'en' =
    options.language ?? (options.resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = language === 'fr';

  const cleanedResume = cleanResumeForAiPrompt(options.resumeData);
  const yearsExp = estimateYearsOfExperience(options.resumeData.experience || []);

  const companyName = (options.companyName ?? app?.companyName ?? '').trim();
  const roleTitle = (options.roleTitle ?? app?.roleTitle ?? '').trim();
  const companyType = options.companyType ?? app?.companyType ?? '';
  const contractType = options.contractType ?? app?.contractType ?? '';
  const location = (options.location ?? app?.location ?? '').trim();
  const status = options.status ?? app?.status ?? '';
  const jobDescription = (
    options.jobDescription ??
    app?.jobDescription ??
    options.resumeData.targetJobDescription ??
    ''
  ).trim();
  const skillsDossierText = (options.skillsDossierText ?? app?.skillsDossierText ?? '').trim();
  const applicationNotes = (options.applicationNotes ?? app?.notes ?? '').trim();
  const stepsTimeline = formatInterviewStepsTimeline(
    options.interviewSteps ?? app?.interviewSteps,
    {
      language,
      focusStepId: options.focusStepId ?? null,
    }
  );

  const systemPrompt = isFr
    ? "Vous êtes un coach en entretien et consultant carrière expert. Préparez un guide d'entraînement d'entretien structuré, réaliste et ultra-personnalisé à partir du CV, de l'entreprise, des notes d'échanges et de la chronologie des étapes."
    : 'You are an expert interview coach and career consultant. Create a structured, realistic, and deeply customized interview preparation guide based on the resume, company context, notes, and full interview timeline.';

  const userPrompt = `
Task: Create a highly customized, rigorous, and practical Interview Preparation Guide for the candidate based on the provided data.

Context:
- Target Company: "${companyName || (isFr ? 'Non spécifiée' : 'Not specified')}"
- Company Type: ${formatCompanyTypeLabel(companyType, language)}
- Contract Type: ${formatContractTypeLabel(contractType, language)}
- Job Location: ${location || (isFr ? 'Non spécifiée' : 'Not specified')}
- Application Status: ${status || (isFr ? 'Non spécifié' : 'Not specified')}
- Target Role Title: "${roleTitle || (isFr ? 'Non spécifié' : 'Not specified')}"
- Target Interview Step: "${options.stepTitle}"
${yearsExp !== null ? `- Estimated Candidate Experience: ${yearsExp} years` : ''}
- Target Job Description:
${jobDescription || (isFr ? 'Non spécifiée' : 'Not specified')}
${
  skillsDossierText
    ? `\nCandidate Master Background Document (Dossier de compétences):\n${skillsDossierText}`
    : ''
}
${
  applicationNotes
    ? `\nGeneral Application Notes (Notes générales de la candidature):\n${applicationNotes}`
    : ''
}
${
  stepsTimeline
    ? `\nFull Interview Steps Timeline (Chronologie complète des étapes & notes — exploitez les retours, questions et attentes issus de TOUTES les étapes, en ciblant l'étape marquée) :\n${stepsTimeline}`
    : ''
}

Candidate Resume (JSON):
${JSON.stringify(cleanedResume)}

Constraints:
1. Output format: Standard Markdown. Do not include markdown JSON wrappers or introductory chatter. Start directly with the first markdown heading.
2. Language: Match the target step title's language ("${options.stepTitle}") when explicit (French if French, English if English); otherwise write entirely in ${
    isFr ? 'French' : 'English'
  }.
3. Grounding & Anti-Hack Policy: Keep all examples strictly aligned with the candidate's actual projects, metrics, and skills from the resume, dossier, and notes. Never invent facts, never output bracket placeholders, and never add artificial status tags.
4. Leverage Step Notes & Feedback: Carefully incorporate feedback, recruiter remarks, stack hints, and context captured across ALL interview steps in the timeline above.

5. CRITICAL - Technical Interview Round Detection & Adaptability:
   - If the step title "${options.stepTitle}", the job description, or the step notes mention technical keywords like "technique", "technical", "coding", "quiz", "codingame", "test", "live coding", "architecture", "system design", or list specific technologies (e.g. Java, Angular, React, Python, TypeScript, SQL, Docker, Kubernetes):
     - Treat this as a highly technical round.
     - Under the section "### 💻 Sujets techniques & Méthodes à réviser", dynamically tailor the review topics to those exact technologies and architectures.
     - You MUST include the dedicated subsection "#### 🧠 Exercices de Coding / Debugging Pratique" inside the technical review section, generating 1 or 2 concrete coding/debugging exercises (e.g., algorithmic puzzles or buggy code snippets) along with optimal solutions and clear explanations.

6. Structure the guide strictly with these exact 4 Markdown sections:
   - ### 🎯 Objectifs de l'étape
     Define the focus of this step (HR, Technical, Manager, or Culture/Fit) and what the interviewer evaluates.
   - ### ❓ Top 5 Questions & Réponses sur-mesure
     Provide 5 highly probable questions tailored to this step and prior step feedback, with structured STAR or technical answers grounded in the candidate's real resume achievements.
   - ### 💻 Sujets techniques & Méthodes à réviser
     Focus on relevant tech stacks, architecture, and methods (including "#### 🧠 Exercices de Coding / Debugging Pratique" whenever technical evaluation is detected).
   - ### 💬 Questions intelligentes à poser
     Provide 3 sharp, non-obvious questions for the candidate to ask the interviewer, informed by company context and previous step notes.
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Builds unified Cloud/Direct prompts for the 4-section Compensation & TJM Market Analysis,
 * incorporating years of experience, languages, CDI vs Freelance simulation, application notes,
 * and full interview steps timeline (instructing the AI to extract budget/perk/feedback hints).
 */
export const buildSalaryEstimatePrompt = (
  options: BuildSalaryEstimatePromptOptions
): AiPromptPair => {
  const app = options.application;
  const language: 'fr' | 'en' =
    options.language ?? (options.resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = language === 'fr';

  const cleanedResume = cleanResumeForAiPrompt(options.resumeData);
  const yearsExp = estimateYearsOfExperience(options.resumeData.experience || []);
  const languagesList = (options.resumeData.resumeLanguages || [])
    .filter((l) => l.name?.trim())
    .map((l) => `${l.name.trim()} (${formatLanguageLevel(l.level, language)})`)
    .join(', ');

  const companyName = (options.companyName ?? app?.companyName ?? '').trim();
  const roleTitle = (options.roleTitle ?? app?.roleTitle ?? '').trim();
  const companyType = options.companyType ?? app?.companyType ?? '';
  const location = (options.location ?? app?.location ?? '').trim();
  const contractType = (options.contractType ?? app?.contractType ?? '').trim().toLowerCase();
  const salaryExpectation = options.salaryExpectation ?? app?.salaryExpectation;
  const salaryOffer = options.salaryOffer ?? app?.salaryOffer;
  const tjmExpectation = options.tjmExpectation ?? app?.tjmExpectation;
  const tjmOffer = options.tjmOffer ?? app?.tjmOffer;
  const jobDescription = (
    options.jobDescription ??
    app?.jobDescription ??
    options.resumeData.targetJobDescription ??
    ''
  ).trim();
  const skillsDossierText = (options.skillsDossierText ?? app?.skillsDossierText ?? '').trim();
  const applicationNotes = (options.applicationNotes ?? app?.notes ?? '').trim();
  const stepsTimeline = formatInterviewStepsTimeline(
    options.interviewSteps ?? app?.interviewSteps,
    { language }
  );

  const systemPrompt = isFr
    ? "Vous êtes un consultant expert en rémunération, recrutement et marché du travail. Votre but est d'estimer avec précision la fourchette de salaire ou de TJM d'un candidat face à une offre d'emploi et de lui donner des conseils de négociation."
    : "You are an expert compensation, recruitment, and labor market consultant. Your goal is to accurately estimate a candidate's salary or TJM range for a job offer and provide concrete negotiation advice.";

  const companyTypeLabel = formatCompanyTypeLabel(companyType, language);
  const contractTypeLabel = formatContractTypeLabel(contractType, language);

  const financialComparisonBlock =
    contractType === 'freelance'
      ? `
- Comparaison du TJM attendu (${tjmExpectation || 0} €) et proposé (${tjmOffer || 0} €) par rapport au marché.
- **Simulation Financière Détaillée (Freelance)** :
  - Chiffre d'affaires mensuel brut estimé (sur une base de 18 jours travaillés par mois).
  - Estimation des cotisations sociales et impôts sous statut de Micro-entreprise (Auto-entrepreneur) ou SASU en France.
  - Simulation alternative en Portage Salarial (salaire net estimé à environ 45-50% du chiffre d'affaires).
  - Revenu net disponible réel après toutes charges.
`
      : `
- Comparaison du salaire attendu (${salaryExpectation || 0} €) et proposé (${salaryOffer || 0} €) par rapport à la grille estimée.
- Estimation du salaire net mensuel avant impôt sur le revenu (et comparaison package variable/avantages si évoqués).
`;

  const userPrompt = `
Entreprise : "${companyName || (isFr ? 'Non spécifiée' : 'Not specified')}"
Type d'entreprise : "${companyTypeLabel}"
Localisation du poste : "${location || (isFr ? 'Non spécifiée' : 'Not specified')}"
Intitulé du poste : "${roleTitle || (isFr ? 'Non spécifié' : 'Not specified')}"
Type de contrat envisagé : "${contractTypeLabel}"
Attentes du candidat : ${
    contractType === 'freelance'
      ? `${tjmExpectation || 0} €/jour TJM`
      : `${salaryExpectation || 0} € brut annuel`
  }
Proposition de l'entreprise : ${
    contractType === 'freelance'
      ? `${tjmOffer || 0} €/jour TJM`
      : `${salaryOffer || 0} € brut annuel`
  }
${yearsExp !== null ? `Expérience totale estimée du candidat : ${yearsExp} ans\n` : ''}${
    languagesList ? `Langues maîtrisées : ${languagesList}\n` : ''
  }Description du poste :
${jobDescription || (isFr ? 'Non spécifiée' : 'Not specified')}
${skillsDossierText ? `\nDossier de compétences :\n${skillsDossierText}` : ''}
${applicationNotes ? `\nNotes générales de la candidature :\n${applicationNotes}` : ''}
${
  stepsTimeline
    ? `\nChronologie des étapes d'entretien & notes :\n${stepsTimeline}\nIMPORTANT : Exploitez impérativement tout indice présent dans les notes d'étapes et notes générales concernant la rémunération, la fourchette budgétaire évoquée, le variable, les avantages (BSPCE, RTT, télétravail, primes) ou les retours des recruteurs.`
    : ''
}

CV du Candidat (JSON) :
${JSON.stringify(cleanedResume)}

TÂCHE :
Fournissez une analyse ultra-complète et chiffrée structurée précisément avec les 4 sections suivantes :

### 📊 Estimation et Référence du Marché
- Fourchette de marché estimée pour ce poste à cet endroit géographique, selon la séniorité réelle (${
    yearsExp !== null ? `${yearsExp} ans d'expérience estimée` : 'profil du candidat'
  }).
- Impact du type d'entreprise (${companyTypeLabel}) et des exigences techniques/linguistiques sur la grille salariale.

### 🔍 Positionnement du Candidat (Forces & Faiblesses)
- Analyse de l'adéquation de ses compétences techniques, années d'expérience, langues et dossier de compétences avec la rémunération cible et les retours éventuels d'entretiens.

### ⚖️ Comparatif & Analyse Financière
${financialComparisonBlock.trim()}

### 💡 Stratégie de Négociation & Arguments
- Donnez 3 arguments clés concrets (faits chiffrés et réalisations issus du CV/dossier) pour justifier les attentes salariales ou négocier la tranche haute.
- Tactiques spécifiques pour répondre aux objections éventuelles de l'entreprise.

CONSIGNES STRICTES :
- Écrivez entièrement en ${isFr ? 'Français' : 'English'}.
- Pas d'introduction polie ni de blabla inutile : démarrez directement avec les titres markdown exacts ci-dessus.
- Donnez des estimations réalistes basées sur les salaires/TJM actuels du marché (2026) et zéro placeholder entre crochets.
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Builds unified Cloud/Direct prompts for the 4-section ATS Audit Advisor,
 * injecting the deterministic ATS diagnostic summary (`formatAtsDiagnosticSummary`) and
 * any matched tracker application details (`skillsDossierText`, `notes`, `interviewSteps`, company/role/contract).
 */
export const buildAtsAdvisorPrompt = (
  options: BuildAtsAdvisorPromptOptions
): AiPromptPair => {
  const language: 'fr' | 'en' =
    options.language ?? (options.resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = language === 'fr';

  const cleanedResume = cleanResumeForAiPrompt(options.resumeData);
  const yearsExp = estimateYearsOfExperience(options.resumeData.experience || []);
  const jobDescription = (
    options.jobDescription ??
    options.resumeData.targetJobDescription ??
    options.matchedApplication?.jobDescription ??
    ''
  ).trim();
  const atsSummary = formatAtsDiagnosticSummary(options.atsResult, language);
  const matchedApp = options.matchedApplication;

  const systemPrompt = isFr
    ? "Vous êtes un consultant en recrutement expert et un spécialiste de l'optimisation de CV pour les systèmes ATS. Votre but est de fournir un audit précis aligné sur le diagnostic ATS calculé et sur les données réelles du candidat."
    : 'You are an expert recruitment consultant and ATS resume optimization specialist. Your goal is to provide precise, actionable feedback aligned with the computed ATS diagnostic and the candidate’s real experience.';

  let matchedContextBlock = '';
  if (matchedApp) {
    const timeline = formatInterviewStepsTimeline(matchedApp.interviewSteps, { language });
    const metaParts: string[] = [];
    if (matchedApp.companyName) metaParts.push(`Entreprise : ${matchedApp.companyName}`);
    if (matchedApp.roleTitle) metaParts.push(`Poste : ${matchedApp.roleTitle}`);
    if (matchedApp.companyType) {
      metaParts.push(`Type : ${formatCompanyTypeLabel(matchedApp.companyType, language)}`);
    }
    if (matchedApp.contractType) {
      metaParts.push(`Contrat : ${formatContractTypeLabel(matchedApp.contractType, language)}`);
    }
    if (matchedApp.location) metaParts.push(`Lieu : ${matchedApp.location}`);

    const matchedLines: string[] = [];
    if (metaParts.length > 0) {
      matchedLines.push(`- ${metaParts.join(' | ')}`);
    }
    if (matchedApp.skillsDossierText?.trim()) {
      matchedLines.push(
        `- Dossier de compétences / Document d'antécédents :\n${matchedApp.skillsDossierText.trim()}`
      );
    }
    if (matchedApp.notes?.trim()) {
      matchedLines.push(`- Notes de candidature :\n${matchedApp.notes.trim()}`);
    }
    if (timeline) {
      matchedLines.push(`- Étapes d'entretien & notes :\n${timeline}`);
    }

    if (matchedLines.length > 0) {
      matchedContextBlock = `Contexte issu de la candidature associée (Job Tracker) :\n${matchedLines.join('\n')}`;
    }
  }

  const atsDiagnosticBlock = atsSummary
    ? `
Diagnostic ATS déjà calculé par le moteur :
${atsSummary}
IMPORTANT : Alignez votre analyse sur ce score ATS calculé et expliquez les écarts réels (mots-clés manquants, titre du poste, verbes d'action, contacts) sans inventer un score contradictoire.
`.trim()
    : '';

  const userPrompt = `
Offre d'emploi (Cible) :
${jobDescription || (isFr ? 'Non spécifiée' : 'Not specified')}

${yearsExp !== null ? `Expérience totale estimée du candidat : ${yearsExp} ans\n` : ''}${
    atsDiagnosticBlock ? `${atsDiagnosticBlock}\n\n` : ''
  }${matchedContextBlock ? `${matchedContextBlock}\n\n` : ''}CV Actuel (JSON) :
${JSON.stringify(cleanedResume)}

Tâche : Réalisez un audit ATS complet et donnez des recommandations ultra-actionnables structurées exactement ainsi :

### 📊 Analyse d'adéquation globale
(Expliquez l'adéquation globale en cohérence avec le score ATS calculé ci-dessus et le profil face au poste)

### ➕ Éléments clés à AJOUTER au CV
(Listez précisément les mots-clés, technologies, soft skills, certifications ou formulations de réalisations manquantes sur le CV mais exigées par l'offre — en exploitant aussi le dossier de compétences s'il est fourni — et indiquez où et comment les insérer naturellement sans suroptimisation artificielle)

### ➖ Éléments à SUPPRIMER ou reformuler
(Identifiez les technologies obsolètes, les expériences hors sujet par rapport à l'offre cible, les buzzwords inutiles ou les tournures passives à supprimer ou remplacer par des formulations dynamiques et chiffrées)

### 💡 Conseils de formulation et mise en valeur
(Donnez 3 exemples concrets de bullet points de vos expériences actuelles réécrits pour inclure des réalisations chiffrées/STAR adaptées à l'offre cible)

Contraintes strictes :
- Écrivez entièrement en ${isFr ? 'Français' : 'English'}.
- Pas d'introduction polie ni de blabla inutile, démarrez directement avec les titres markdown exacts ci-dessus.
- Zéro placeholder entre crochets, zéro texte caché et zéro étiquette artificielle (Anti-Hack Policy).
- Soyez extrêmement concret, précis et réaliste.
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Builds unified Cloud/Direct prompts for extracting 8 to 15 high-level core ATS keywords
 * with strict synonym consolidation/deduplication and raw JSON array output.
 */
export const buildExtractKeywordsPrompt = (
  jobDescription: string,
  language: 'en' | 'fr'
): AiPromptPair => {
  const isFr = language === 'fr';
  const targetLang = isFr ? 'French' : 'English';

  const systemPrompt = isFr
    ? 'Vous êtes un expert en recrutement ATS spécialisé dans l’extraction et le ciblage de compétences clés de haut niveau.'
    : 'You are an expert ATS recruitment specialist focused on extracting high-level core skills and keywords.';

  const userPrompt = `
Task: Analyze the following job description and extract a highly refined list of key technical stacks, methodologies, and core soft skills for ATS matching.

CONSTRAINTS & RULES (CRITICAL):
1. **Target Size**: Extract between 8 and 15 core keywords max. Never exceed 20 keywords.
2. **High-Level Core Skills Only**: List only the main technologies, frameworks, methodologies, or core concepts. Strictly avoid granular sub-features, sub-methods, or trivia.
   - YES: "Java", "React", "Node.js", "CI/CD", "Docker", "SQL", "Agile"
   - NO: "Java Streams", "Java Lambdas", "Java Multithreading", "React state", "React Hooks", "React Router", "Node.js cluster"
3. **Strict Consolidation & Deduplication**: Identify when multiple terms represent the same underlying competency or tool category, and MERGE them into a SINGLE high-level keyword. Do NOT output duplicates or near-duplicates:
   - Merge "CI", "CD", "CI/CD", "Intégration continue", "Déploiement continu" -> "CI/CD"
   - Merge "Qualité logicielle", "SonarQube", "Software quality" -> "${isFr ? 'Qualité logicielle' : 'Software Quality'}"
   - Merge "Agile", "Scrum", "Méthodologie agile" -> "Agile"
   - Merge "Docker", "Containers", "Conteneurs" -> "Docker"
   - Merge "Kubernetes", "K8s" -> "Kubernetes"
4. **Formatting**: Return ONLY a raw valid JSON array of strings, e.g. ["React", "TypeScript", "Node.js", "Java", "Docker", "Agile"]. No markdown code fences, no comments, no backticks, and no explanatory text.
5. **Language**: Return the keywords in the language of the job description (${targetLang}).

Job Description:
${jobDescription}
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Formats post-hire career tracking data for an accepted `JobApplication` into a structured
 * context block for AI chat conversations (career coaching, skill gaps, salary renegotiation).
 */
export const buildCareerTrackingContext = (
  application: JobApplication | null | undefined,
  language: 'en' | 'fr' = 'fr'
): string => {
  if (!application || application.status !== 'accepted' || !application.careerTracking) {
    return '';
  }

  const ct = application.careerTracking;
  const hasDeveloped = Array.isArray(ct.developedSkills) && ct.developedSkills.length > 0;
  const hasToDevelop = Array.isArray(ct.skillsToDevelop) && ct.skillsToDevelop.length > 0;
  const hasAchievements = Boolean(ct.achievements?.trim());
  const hasNegNotes = Boolean(ct.salaryNegotiationNotes?.trim());
  const hasReviewDate = Boolean(ct.nextReviewDate?.trim());

  if (!hasDeveloped && !hasToDevelop && !hasAchievements && !hasNegNotes && !hasReviewDate) {
    return '';
  }

  const isFr = language === 'fr';
  const lines: string[] = [
    isFr
      ? `[SUIVI DE CARRIÈRE - POSTE ACCEPTÉ : ${application.roleTitle || 'Poste'} chez ${application.companyName || 'Entreprise'}]`
      : `[CAREER TRACKING - ACCEPTED ROLE: ${application.roleTitle || 'Role'} at ${application.companyName || 'Company'}]`,
  ];

  if (application.contractType === 'freelance' && application.tjmOffer) {
    lines.push(isFr ? `- TJM actuel : ${application.tjmOffer} €/jour` : `- Current TJM: ${application.tjmOffer} €/day`);
  } else if (application.salaryOffer) {
    lines.push(isFr ? `- Salaire actuel : ${application.salaryOffer} € brut/an` : `- Current Salary: ${application.salaryOffer} € gross/year`);
  }

  if (hasReviewDate) {
    lines.push(isFr ? `- Prochaine échéance / bilan : ${ct.nextReviewDate}` : `- Next review date: ${ct.nextReviewDate}`);
  }
  if (hasDeveloped) {
    lines.push(
      isFr
        ? `- Compétences développées en poste : ${ct.developedSkills.join(', ')}`
        : `- Skills developed in role: ${ct.developedSkills.join(', ')}`
    );
  }
  if (hasToDevelop) {
    lines.push(
      isFr
        ? `- Compétences à développer / objectifs : ${ct.skillsToDevelop.join(', ')}`
        : `- Skills to develop / goals: ${ct.skillsToDevelop.join(', ')}`
    );
  }
  if (hasAchievements) {
    lines.push(
      isFr
        ? `- Réalisations clés & impact :\n${ct.achievements!.trim()}`
        : `- Key achievements & impact:\n${ct.achievements!.trim()}`
    );
  }
  if (hasNegNotes) {
    lines.push(
      isFr
        ? `- Notes & arguments de renégociation salariale :\n${ct.salaryNegotiationNotes!.trim()}`
        : `- Salary renegotiation notes & arguments:\n${ct.salaryNegotiationNotes!.trim()}`
    );
  }

  return lines.join('\n');
};

/**
 * Builds prompts for AI-assisted salary/TJM renegotiation preparation on an accepted application.
 */
export const buildCareerNegotiationPrompt = (
  application: JobApplication,
  resumeData: ResumeData,
  language: 'en' | 'fr' = 'fr'
): AiPromptPair => {
  const isFr = language === 'fr';
  const cleanedResume = cleanResumeForAiPrompt(resumeData);
  const careerCtx = buildCareerTrackingContext(application, language);

  const systemPrompt = isFr
    ? 'Vous êtes un coach carrière senior et expert en négociation salariale (CDI et Freelance/TJM) sur le marché tech & cadres.'
    : 'You are a senior career coach and salary/rate negotiation expert for tech and executive roles.';

  const userPrompt = isFr
    ? `Prépare un plan concret de renégociation salariale / bilan annuel pour le poste accepté suivant.

${careerCtx || `Poste : ${application.roleTitle} chez ${application.companyName}`}

Profil résumé (JSON) :
${JSON.stringify(cleanedResume)}

Structure attendue en Markdown :
1. **Positionnement & Fourchette Cible** (augmentation % ou nouveau TJM réaliste selon l'impact et le marché)
2. **Argumentaire Chiffré** (basé uniquement sur les réalisations et compétences développées fournies)
3. **Plan de Montée en Compétences** (comment valoriser les compétences à développer comme levier)
4. **Script d'Entretien & Réponses aux Objections** (phrases concrètes à utiliser en réunion)`
    : `Prepare a concrete salary/rate renegotiation and annual review plan for the following accepted role.

${careerCtx || `Role: ${application.roleTitle} at ${application.companyName}`}

Candidate Resume (JSON):
${JSON.stringify(cleanedResume)}

Expected Markdown structure:
1. **Positioning & Target Range** (realistic % raise or new daily rate based on impact and market)
2. **Quantified Business Case** (strictly grounded in provided achievements and developed skills)
3. **Skill Growth Leverage** (how to frame skills to develop as future ROI)
4. **Meeting Script & Objection Handling** (concrete phrases to use)`;

  return { systemPrompt, userPrompt };
};

/**
 * Builds prompts for estimating a candidate's market value (annual gross salary in CDI and daily rate / TJM in Freelance)
 * from their CV/profile, optionally refined when an ATS target job description is present.
 */
export const buildProfileValueEstimatePrompt = (
  resumeData: ResumeData,
  options: { language?: 'en' | 'fr'; jobDescription?: string } = {}
): AiPromptPair => {
  const language = options.language ?? 'fr';
  const isFr = language === 'fr';
  const cleanedResume = cleanResumeForAiPrompt(resumeData);
  const jobDesc = (options.jobDescription ?? resumeData.targetJobDescription ?? '').trim();

  const systemPrompt = isFr
    ? 'Vous êtes un cabinet de recrutement tech & executive et expert en rémunération (CDI brut annuel et Freelance TJM) sur le marché français et européen.'
    : 'You are a tech & executive compensation specialist estimating annual gross salary (CDI) and freelance daily rate (TJM) in the European/French market.';

  const userPrompt = isFr
    ? `Estime la valeur marché actuelle de ce profil (Salaire annuel brut CDI ET TJM Freelance).
- Offre d'emploi cible (ATS) : ${jobDesc ? 'OUI (affine l\'estimation par rapport à cette offre)' : 'NON (estimation basée uniquement sur le profil CV)'}
${jobDesc ? `\nDescription de l'offre cible :\n${jobDesc}\n` : ''}
CV du candidat (JSON) :
${JSON.stringify(cleanedResume)}

Format de réponse attendu en Markdown concis :
- **Niveau détecté** : (Junior / Confirmé / Senior / Lead / Staff...)
- **Salaire Annuel Brut (CDI)** : Fourchette Basse / Médiane / Haute (en k€)
- **TJM Freelance** : Fourchette Basse / Médiane / Haute (en €/jour)
${jobDesc ? '- **Ajustement Offre ATS** : Écart ou prime liée aux exigences spécifiques de l\'offre\n' : ''}- **3 Leviers pour augmenter cette valeur** : conseils concrets et actionnables`
    : `Estimate the current market value of this profile (Annual Gross Salary AND Freelance Daily Rate / TJM).
- Target ATS Job Description: ${jobDesc ? 'YES (refine the estimate against this job offer)' : 'NO (estimate based on CV profile only)'}
${jobDesc ? `\nTarget Job Description:\n${jobDesc}\n` : ''}
Candidate Resume (JSON):
${JSON.stringify(cleanedResume)}

Expected concise Markdown format:
- **Detected Seniority**: (Junior / Mid / Senior / Lead / Staff...)
- **Annual Gross Salary (CDI)**: Low / Median / High range (in k€)
- **Freelance Daily Rate (TJM)**: Low / Median / High range (in €/day)
${jobDesc ? '- **ATS Job Alignment**: Adjustment or premium based on the specific job requirements\n' : ''}- **3 Levers to Increase Value**: concrete actionable advice`;

  return { systemPrompt, userPrompt };
};
