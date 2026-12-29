/**
 * Point d'entrée public de la construction du contexte IA (prompts unifiés Cloud/Direct,
 * formatage du profil candidat, résolution de candidature et suivi de carrière).
 *
 * Le code est réparti par domaine dans `./aiContext/` ; ce fichier ré-exporte exactement
 * les mêmes symboles publics (contrats, constantes et chaînes de prompt inchangés).
 */
export {
  TRACKER_LOCAL_STORAGE_KEY,
  STANDALONE_CAREER_TRACKING_STORAGE_KEY,
  STANDALONE_CAREER_TRACKING_ID,
  PORTFOLIO_MAX_APPLICATIONS,
} from './aiContext/types';
export type {
  AiPromptPair,
  FormatCandidateProfileOptions,
  FormatInterviewStepsTimelineOptions,
  ResolveMatchingApplicationOptions,
  BuildCoverLetterPromptOptions,
  BuildInterviewPrepPromptOptions,
  BuildSalaryEstimatePromptOptions,
  BuildAtsAdvisorPromptOptions,
} from './aiContext/types';

export { estimateYearsOfExperience } from './aiContext/dateHelpers';

export {
  formatLanguageLevel,
  formatCompanyTypeLabel,
  formatContractTypeLabel,
  formatStepStatusLabel,
  cleanResumeForAiPrompt,
  formatCandidateProfileBlock,
  formatAtsDiagnosticSummary,
  formatInterviewStepsTimeline,
  mergeLiveStepNotes,
} from './aiContext/profileContext';

export {
  matchJobDescriptionToApplication,
  findCachedMatchingApplication,
  resolveMatchingApplicationForJob,
} from './aiContext/applicationMatchContext';

export {
  buildCoverLetterPrompt,
  buildInterviewPrepPrompt,
  buildSalaryEstimatePrompt,
  buildAtsAdvisorPrompt,
  buildExtractKeywordsPrompt,
} from './aiContext/jobPrompts';

export {
  buildCareerTrackingContext,
  readStandaloneCareerTrackingApplication,
  buildWishlistSummaryContext,
  buildContactsFollowUpContext,
  buildPortfolioContext,
} from './aiContext/careerContext';

export {
  buildCareerNegotiationPrompt,
  buildProfileValueEstimatePrompt,
  buildCareerReviewPrompt,
  buildFollowUpMessagePrompt,
} from './aiContext/careerPrompts';
