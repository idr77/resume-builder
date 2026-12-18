import type { ResumeData } from '../../types/resume';
import type { ApplicationStatus, InterviewStep, JobApplication } from '../../types/tracker';
import type { OptimizationResult } from '../atsOptimizer';

export const TRACKER_LOCAL_STORAGE_KEY = 'ats_applications_tracker';
export const STANDALONE_CAREER_TRACKING_STORAGE_KEY = 'ats_standalone_career_tracking';
export const STANDALONE_CAREER_TRACKING_ID = 'standalone-career-tracking';
export const PORTFOLIO_MAX_APPLICATIONS = 30;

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
