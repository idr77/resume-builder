import { useEffect, useState } from 'react';
import type { ApplicationStatus, JobApplication } from '../../../types/tracker';

interface Args {
  application: JobApplication;
  onUpdate: (app: JobApplication) => void;
  fileName: string;
  notesText: string;
  activeStepId: string | null;
  activeStepIdRef: { current: string | null };
  dossierText: string;
  jdText: string;
  appStatus: ApplicationStatus;
  appNotes: string;
  coverLetterText: string;
  compCompanyType: 'startup' | 'scaleup' | 'pme' | 'esn' | 'grand_groupe' | '';
  compLocation: string;
  compContractType: 'cdi' | 'freelance' | '';
  compSalaryExpectation: number | undefined;
  compSalaryOffer: number | undefined;
  compTjmExpectation: number | undefined;
  compTjmOffer: number | undefined;
  compSalaryEstimateAiResult: string;
}

export function useApplicationPersistence({
  application,
  onUpdate,
  fileName,
  notesText,
  activeStepId,
  activeStepIdRef,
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
  compSalaryEstimateAiResult,
}: Args) {
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const saveAllPendingChanges = async (
    nextNotes = notesText,
    nextDossier = dossierText,
    nextJd = jdText,
    nextStatus = appStatus,
    nextAppNotes = appNotes,
    nextCoverLetter = coverLetterText,
    nextCompanyType = compCompanyType,
    nextLocation = compLocation,
    nextContractType = compContractType,
    nextSalaryExpectation = compSalaryExpectation,
    nextSalaryOffer = compSalaryOffer,
    nextTjmExpectation = compTjmExpectation,
    nextTjmOffer = compTjmOffer,
    nextSalaryEstimateAiResult = compSalaryEstimateAiResult
  ) => {
    setSaveStatus('saving');
    try {
      const targetStepId = activeStepIdRef.current;
      const updatedSteps = (application.interviewSteps || []).map((s) => {
        if (s.id === targetStepId) {
          return { ...s, notes: nextNotes };
        }
        return s;
      });

      const updatedApp: JobApplication = {
        ...application,
        status: nextStatus,
        jobDescription: nextJd,
        skillsDossierText: nextDossier,
        skillsDossierFileName: fileName,
        interviewSteps: updatedSteps,
        notes: nextAppNotes,
        coverLetterText: nextCoverLetter,
        companyType: nextCompanyType,
        location: nextLocation,
        contractType: nextContractType,
        salaryExpectation: nextSalaryExpectation,
        salaryOffer: nextSalaryOffer,
        tjmExpectation: nextTjmExpectation,
        tjmOffer: nextTjmOffer,
        salaryEstimateAiResult: nextSalaryEstimateAiResult,
      };

      onUpdate(updatedApp);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 3000);
      return true;
    } catch (err) {
      console.error('Failed to save application changes', err);
      setSaveStatus('error');
      return false;
    }
  };

  // Debounced Auto-save effect
  useEffect(() => {
    const step = (application.interviewSteps || []).find((s) => s.id === activeStepId);
    const currentNotes = step ? step.notes || '' : '';

    const hasNotesChanged = notesText !== currentNotes;
    const hasDossierChanged = dossierText !== (application.skillsDossierText || '');
    const hasJdChanged = jdText !== application.jobDescription;
    const hasAppNotesChanged = appNotes !== (application.notes || '');
    const hasCoverLetterChanged = coverLetterText !== (application.coverLetterText || '');
    const hasCompanyTypeChanged = compCompanyType !== (application.companyType || '');
    const hasLocationChanged = compLocation !== (application.location || '');
    const hasContractTypeChanged = compContractType !== (application.contractType || '');
    const hasSalaryExpectationChanged = compSalaryExpectation !== application.salaryExpectation;
    const hasSalaryOfferChanged = compSalaryOffer !== application.salaryOffer;
    const hasTjmExpectationChanged = compTjmExpectation !== application.tjmExpectation;
    const hasTjmOfferChanged = compTjmOffer !== application.tjmOffer;
    const hasSalaryEstimateAiResultChanged =
      compSalaryEstimateAiResult !== (application.salaryEstimateAiResult || '');

    if (
      !hasNotesChanged &&
      !hasDossierChanged &&
      !hasJdChanged &&
      !hasAppNotesChanged &&
      !hasCoverLetterChanged &&
      !hasCompanyTypeChanged &&
      !hasLocationChanged &&
      !hasContractTypeChanged &&
      !hasSalaryExpectationChanged &&
      !hasSalaryOfferChanged &&
      !hasTjmExpectationChanged &&
      !hasTjmOfferChanged &&
      !hasSalaryEstimateAiResultChanged
    ) {
      return;
    }

    const timer = setTimeout(() => {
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
        compSalaryEstimateAiResult
      );
    }, 1500);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    notesText,
    dossierText,
    jdText,
    appNotes,
    coverLetterText,
    compCompanyType,
    compLocation,
    compContractType,
    compSalaryExpectation,
    compSalaryOffer,
    compTjmExpectation,
    compTjmOffer,
    compSalaryEstimateAiResult,
  ]);

  const updateApplication = (fields: Partial<JobApplication>) => {
    const updatedSteps = (application.interviewSteps || []).map((s) => {
      if (s.id === activeStepId) {
        return { ...s, notes: notesText };
      }
      return s;
    });

    const updated: JobApplication = {
      ...application,
      status: appStatus,
      jobDescription: jdText,
      skillsDossierText: dossierText,
      skillsDossierFileName: fileName,
      interviewSteps: updatedSteps,
      notes: appNotes,
      coverLetterText: coverLetterText,
      companyType: compCompanyType,
      location: compLocation,
      contractType: compContractType,
      salaryExpectation: compSalaryExpectation,
      salaryOffer: compSalaryOffer,
      tjmExpectation: compTjmExpectation,
      tjmOffer: compTjmOffer,
      salaryEstimateAiResult: compSalaryEstimateAiResult,
      ...fields,
    };
    onUpdate(updated);
  };

  return { saveStatus, saveAllPendingChanges, updateApplication };
}
