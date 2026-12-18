import type { FeatureKey } from '../../../types/billing';
import type { ResumeData } from '../../../types/resume';
import type { ApplicationStatus, InterviewStep, JobApplication } from '../../../types/tracker';
import type { ToastInput } from '../../../utils/toastQueue';
import { useState } from 'react';
import {
  generateAtsAdviceWithGemini,
  generateCoverLetterWithGemini,
  generateInterviewPrepWithGemini,
} from '../../../utils/geminiApiService';
import {
  buildCoverLetterPrompt,
  buildInterviewPrepPrompt,
  buildSalaryEstimatePrompt,
  cleanResumeForAiPrompt,
} from '../../../utils/aiContextBuilder';
import { apiService } from '../../../utils/apiService';
import { getActiveApiKey, getSelectedLlmProvider } from '../../../utils/llmApiService';
import { BillingApiError } from '../../../types/billing';

interface Args {
  application: JobApplication;
  activeResumeData: ResumeData;
  language: 'en' | 'fr';
  isFrench: boolean;
  jdText: string;
  dossierText: string;
  appNotes: string;
  appStatus: ApplicationStatus;
  notesText: string;
  coverLetterText: string;
  compCompanyType: 'startup' | 'scaleup' | 'pme' | 'esn' | 'grand_groupe' | '';
  compLocation: string;
  compContractType: 'cdi' | 'freelance' | '';
  compSalaryExpectation: number | undefined;
  compSalaryOffer: number | undefined;
  compTjmExpectation: number | undefined;
  compTjmOffer: number | undefined;
  getEffectiveInterviewSteps: () => InterviewStep[];
  saveAllPendingChanges: (
    nextNotes?: string,
    nextDossier?: string,
    nextJd?: string,
    nextStatus?: ApplicationStatus,
    nextAppNotes?: string,
    nextCoverLetter?: string,
    nextCompanyType?: 'startup' | 'scaleup' | 'pme' | 'esn' | 'grand_groupe' | '',
    nextLocation?: string,
    nextContractType?: 'cdi' | 'freelance' | '',
    nextSalaryExpectation?: number,
    nextSalaryOffer?: number,
    nextTjmExpectation?: number,
    nextTjmOffer?: number,
    nextSalaryEstimateAiResult?: string
  ) => Promise<boolean>;
  handleUpdateStepField: <K extends keyof InterviewStep>(
    stepId: string,
    key: K,
    value: InterviewStep[K]
  ) => void;
  setCoverLetterText: (value: string) => void;
  setCoverLetterMode: (mode: 'edit' | 'preview') => void;
  setCopiedCoverLetter: (value: boolean) => void;
  setCompSalaryEstimateAiResult: (value: string) => void;
  canUseFeature: (feature: FeatureKey) => boolean;
  openUpgradeModal: (feature?: FeatureKey | null, customMessage?: string | null) => void;
  pushToast: (input: ToastInput) => string;
}

export function useApplicationAiActions({
  application,
  activeResumeData,
  language,
  isFrench,
  jdText,
  dossierText,
  appNotes,
  appStatus,
  notesText,
  coverLetterText,
  compCompanyType,
  compLocation,
  compContractType,
  compSalaryExpectation,
  compSalaryOffer,
  compTjmExpectation,
  compTjmOffer,
  getEffectiveInterviewSteps,
  saveAllPendingChanges,
  handleUpdateStepField,
  setCoverLetterText,
  setCoverLetterMode,
  setCopiedCoverLetter,
  setCompSalaryEstimateAiResult,
  canUseFeature,
  openUpgradeModal,
  pushToast,
}: Args) {
  const [loadingStepId, setLoadingStepId] = useState<string | null>(null);
  const [aiError, setAiError] = useState('');
  const [isGeneratingLetter, setIsGeneratingLetter] = useState(false);
  const [isEstimatingSalary, setIsEstimatingSalary] = useState(false);

  // Query Gemini or proxy through Backend AI Gateway to generate a custom Cover Letter
  const handleGenerateCoverLetter = async () => {
    if (!canUseFeature('cover_letter')) {
      openUpgradeModal('cover_letter');
      return;
    }
    setAiError('');
    setIsGeneratingLetter(true);

    try {
      const online = await apiService.checkHealth();
      const isCloudConnected = online && apiService.isLoggedIn();
      const apiKey = getActiveApiKey();

      if (!apiKey && !isCloudConnected) {
        throw new Error(
          isFrench
            ? 'Clé API IA manquante. Configurez votre clé ou connectez-vous au Cloud.'
            : 'Missing AI API Key. Configure a key or connect to Cloud.'
        );
      }

      const resumeDataRaw =
        application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
          ? application.resumeDataUsed
          : activeResumeData;
      const effectiveSteps = getEffectiveInterviewSteps();

      let letter = '';

      if (isCloudConnected) {
        const { systemPrompt, userPrompt } = buildCoverLetterPrompt({
          resumeData: resumeDataRaw,
          jobDescription: jdText || '',
          language,
          companyName: application.companyName,
          roleTitle: application.roleTitle,
          companyType: compCompanyType,
          contractType: compContractType,
          location: compLocation,
          skillsDossierText: dossierText,
          applicationNotes: appNotes,
          interviewSteps: effectiveSteps,
        });
        letter = await apiService.proxyLlm(
          systemPrompt,
          userPrompt,
          getSelectedLlmProvider(),
          undefined,
          undefined,
          'COVER_LETTER'
        );
      } else {
        letter = await generateCoverLetterWithGemini(
          apiKey!,
          JSON.stringify(cleanResumeForAiPrompt(resumeDataRaw)),
          jdText || '',
          language,
          application.companyName,
          application.roleTitle,
          dossierText,
          {
            companyType: compCompanyType,
            contractType: compContractType,
            location: compLocation,
            applicationNotes: appNotes,
            interviewSteps: effectiveSteps,
          }
        );
      }

      setCoverLetterText(letter);
      setCoverLetterMode('preview');
      saveAllPendingChanges(notesText, dossierText, jdText, appStatus, appNotes, letter);
      pushToast({
        variant: 'success',
        message: isFrench ? 'Lettre de motivation générée' : 'Cover letter generated',
        action: {
          label: isFrench ? 'Copier' : 'Copy',
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(letter);
              setCopiedCoverLetter(true);
              setTimeout(() => setCopiedCoverLetter(false), 2000);
              pushToast({
                variant: 'success',
                message: isFrench ? 'Lettre de motivation copiée' : 'Cover letter copied',
              });
            } catch {
              pushToast({
                variant: 'error',
                message: isFrench
                  ? 'Impossible de copier la lettre dans le presse-papiers.'
                  : 'Could not copy cover letter to clipboard.',
              });
            }
          },
        },
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('cover_letter', err.message);
      } else {
        const error = err as { message?: string };
        setAiError(error?.message || 'An error occurred.');
      }
    } finally {
      setIsGeneratingLetter(false);
    }
  };

  // Query Gemini or proxy through Backend AI Gateway for Interview Preparation Guide
  const handleGeneratePrep = async (stepId: string, stepTitle: string) => {
    if (!canUseFeature('interview_prep')) {
      openUpgradeModal('interview_prep');
      return;
    }
    setAiError('');
    setLoadingStepId(stepId);

    try {
      const online = await apiService.checkHealth();
      const isCloudConnected = online && apiService.isLoggedIn();
      const apiKey = getActiveApiKey();

      if (!apiKey && !isCloudConnected) {
        throw new Error(
          isFrench
            ? 'Clé API IA manquante. Configurez votre clé ou connectez-vous au Cloud.'
            : 'Missing AI API Key. Configure a key or connect to Cloud.'
        );
      }

      const resumeDataRaw =
        application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
          ? application.resumeDataUsed
          : activeResumeData;
      const effectiveSteps = getEffectiveInterviewSteps();

      let prepGuide = '';

      if (isCloudConnected) {
        const { systemPrompt, userPrompt } = buildInterviewPrepPrompt({
          resumeData: resumeDataRaw,
          jobDescription: jdText || '',
          stepTitle,
          focusStepId: stepId,
          language,
          companyName: application.companyName,
          roleTitle: application.roleTitle,
          companyType: compCompanyType,
          contractType: compContractType,
          location: compLocation,
          status: appStatus,
          skillsDossierText: dossierText,
          applicationNotes: appNotes,
          interviewSteps: effectiveSteps,
        });
        prepGuide = await apiService.proxyLlm(
          systemPrompt,
          userPrompt,
          getSelectedLlmProvider(),
          undefined,
          undefined,
          'INTERVIEW_PREP'
        );
      } else {
        prepGuide = await generateInterviewPrepWithGemini(
          apiKey!,
          JSON.stringify(cleanResumeForAiPrompt(resumeDataRaw)),
          jdText || '',
          stepTitle,
          dossierText,
          appNotes,
          application.companyName,
          application.roleTitle,
          {
            stepId,
            language,
            companyType: compCompanyType,
            contractType: compContractType,
            location: compLocation,
            status: appStatus,
            interviewSteps: effectiveSteps,
          }
        );
      }

      handleUpdateStepField(stepId, 'aiPrep', prepGuide);
      pushToast({
        variant: 'success',
        message: isFrench
          ? `Préparation générée pour « ${stepTitle} »`
          : `Prep guide generated for "${stepTitle}"`,
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('interview_prep', err.message);
      } else {
        const error = err as { message?: string };
        setAiError(error?.message || 'An error occurred.');
      }
    } finally {
      setLoadingStepId(null);
    }
  };

  const handleGenerateSalaryEstimate = async () => {
    if (!canUseFeature('salary_estimate')) {
      openUpgradeModal('salary_estimate');
      return;
    }
    setAiError('');
    setIsEstimatingSalary(true);

    try {
      const online = await apiService.checkHealth();
      const isCloudConnected = online && apiService.isLoggedIn();
      const apiKey = getActiveApiKey();

      if (!apiKey && !isCloudConnected) {
        throw new Error(
          isFrench
            ? 'Clé API IA manquante. Configurez votre clé ou connectez-vous au Cloud.'
            : 'Missing AI API Key. Configure a key or connect to Cloud.'
        );
      }

      const resumeDataRaw =
        application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
          ? application.resumeDataUsed
          : activeResumeData;
      const effectiveSteps = getEffectiveInterviewSteps();

      const { systemPrompt, userPrompt } = buildSalaryEstimatePrompt({
        resumeData: resumeDataRaw,
        language,
        companyName: application.companyName,
        roleTitle: application.roleTitle,
        companyType: compCompanyType,
        location: compLocation,
        contractType: compContractType,
        salaryExpectation: compSalaryExpectation,
        salaryOffer: compSalaryOffer,
        tjmExpectation: compTjmExpectation,
        tjmOffer: compTjmOffer,
        jobDescription: jdText || '',
        skillsDossierText: dossierText,
        applicationNotes: appNotes,
        interviewSteps: effectiveSteps,
      });

      let resultText = '';
      if (isCloudConnected) {
        resultText = await apiService.proxyLlm(
          systemPrompt,
          userPrompt,
          getSelectedLlmProvider(),
          undefined,
          undefined,
          'SALARY_ESTIMATE'
        );
      } else {
        resultText = await generateAtsAdviceWithGemini(apiKey!, systemPrompt, userPrompt);
      }

      setCompSalaryEstimateAiResult(resultText);
      saveAllPendingChanges(
        notesText,
        dossierText,
        jdText,
        appStatus,
        appNotes,
        coverLetterText,
        compCompanyType,
        compLocation,
        compContractType,
        compSalaryExpectation,
        compSalaryOffer,
        compTjmExpectation,
        compTjmOffer,
        resultText
      );
      pushToast({
        variant: 'success',
        message: isFrench ? 'Estimation salariale générée' : 'Salary estimate generated',
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('salary_estimate', err.message);
      } else {
        const error = err as { message?: string };
        setAiError(error?.message || 'An error occurred.');
      }
    } finally {
      setIsEstimatingSalary(false);
    }
  };

  return {
    aiError,
    setAiError,
    loadingStepId,
    isGeneratingLetter,
    isEstimatingSalary,
    handleGenerateCoverLetter,
    handleGeneratePrep,
    handleGenerateSalaryEstimate,
  };
}
