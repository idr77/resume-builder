import type { ResumeData } from '../../types/resume';
import type { InterviewStep } from '../../types/tracker';
import type { OptimizationResult } from '../atsOptimizer';
import { estimateYearsOfExperience, normalizeWhitespace } from './dateHelpers';
import type {
  FormatCandidateProfileOptions,
  FormatInterviewStepsTimelineOptions,
} from './types';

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
