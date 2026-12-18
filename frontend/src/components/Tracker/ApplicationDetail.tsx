import React, { useEffect, useRef, useState } from 'react';
import type { ApplicationStatus, InterviewStep, JobApplication } from '../../types/tracker';
import type { ResumeData } from '../../types/resume';
import { mergeLiveStepNotes } from '../../utils/aiContextBuilder';
import { UNDO_TOAST_DURATION_MS } from '../../utils/toastQueue';
import { getApplicationStatusMeta, getFollowUpStatus } from '../../utils/trackerHelpers';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import type { UiMode } from '../../utils/uiMode';
import { createTimestampValue } from '../../utils/idHelpers';
import ApplicationDetailTopBar from './detail/ApplicationDetailTopBar';
import AiErrorBanner from './detail/AiErrorBanner';
import OneNoteExportPanel from './detail/OneNoteExportPanel';
import AcceptedApplicationTabs from './detail/AcceptedApplicationTabs';
import AssociatedCvCard from './detail/AssociatedCvCard';
import FollowUpCard from './detail/FollowUpCard';
import RecruitmentTimelineCard from './detail/RecruitmentTimelineCard';
import SkillsDossierCard from './detail/SkillsDossierCard';
import StepDetailSection from './detail/StepDetailSection';
import InterviewSimulatorCard from './detail/InterviewSimulatorCard';
import CoverLetterSection from './detail/CoverLetterSection';
import SalarySimulatorSection from './detail/SalarySimulatorSection';
import JobDescriptionAndNotesSection from './detail/JobDescriptionAndNotesSection';
import ApplicationSummaryHeader from './detail/ApplicationSummaryHeader';
import AcceptedCareerPanel from './detail/AcceptedCareerPanel';
import { useOneNoteExport } from './detail/useOneNoteExport';
import { useApplicationAiActions } from './detail/useApplicationAiActions';
import { useCvVersions } from './detail/useCvVersions';
import { useApplicationPersistence } from './detail/useApplicationPersistence';
import { useCoverLetterCopy } from './detail/useCoverLetterCopy';
import { getTranslation } from '../../i18n/translations';

interface Props {
  application: JobApplication;
  activeResumeData: ResumeData;
  onBack: () => void;
  onUpdate: (app: JobApplication) => void;
  language: 'en' | 'fr';
  onOpenSettings?: () => void;
  uiMode?: UiMode;
}

export default function ApplicationDetail({
  application,
  activeResumeData,
  onBack,
  onUpdate,
  language,
  onOpenSettings,
  uiMode = 'advanced',
}: Props) {
  const t = getTranslation(language).trackerDetail;
  const isSimpleMode = uiMode === 'simple';
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const [appStatus, setAppStatus] = useState<ApplicationStatus>(application.status);
  const [acceptedTab, setAcceptedTab] = useState<'career' | 'application'>(
    application.status === 'accepted' ? 'career' : 'application'
  );
  const [jdText, setJdText] = useState(application.jobDescription);
  const [nextFollowUpDate, setNextFollowUpDate] = useState(application.nextFollowUpDate || '');
  const [lastContactDate, setLastContactDate] = useState(application.lastContactDate || '');

  // Timeline Step States
  const [activeStepId, setActiveStepId] = useState<string | null>(
    application.interviewSteps && application.interviewSteps.length > 0
      ? application.interviewSteps[0].id
      : null
  );
  const activeStepIdRef = useRef<string | null>(activeStepId);
  const activeStepIndexRef = useRef<number>(0);
  const stepInputRef = useRef<HTMLInputElement>(null);
  const [newStepTitle, setNewStepTitle] = useState('');

  // Latest application ref to protect undo callbacks against stale closures
  const latestApplicationRef = useRef<JobApplication>(application);
  useEffect(() => {
    latestApplicationRef.current = application;
  }, [application]);

  // Skills Dossier File State
  const [fileName, setFileName] = useState(application.skillsDossierFileName || '');
  const [dossierText, setDossierText] = useState(application.skillsDossierText || '');

  // Cover Letter States
  const [coverLetterText, setCoverLetterText] = useState(application.coverLetterText || '');
  const [coverLetterMode, setCoverLetterMode] = useState<'edit' | 'preview'>('preview');

  // Local notes state for typing and save status
  const [notesText, setNotesText] = useState('');
  const [appNotes, setAppNotes] = useState(application.notes || '');

  // Toggle modes for markdown fields
  const [dossierMode, setDossierMode] = useState<'edit' | 'preview'>('preview');
  const [notesMode, setNotesMode] = useState<'edit' | 'preview'>('edit');

  const isFrench = language === 'fr';
  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const currentSteps = application.interviewSteps || [];
  const { copiedCoverLetter, setCopiedCoverLetter, handleCopyCoverLetter } = useCoverLetterCopy({
    coverLetterText,
    isFrench,
    pushToast,
  });

  // CDI/Freelance Salary & TJM Estimation and Simulation States
  const [compCompanyType, setCompCompanyType] = useState<
    'startup' | 'scaleup' | 'pme' | 'esn' | 'grand_groupe' | ''
  >(application.companyType || '');
  const [compLocation, setCompLocation] = useState(application.location || '');
  const [compContractType, setCompContractType] = useState<'cdi' | 'freelance' | ''>(
    application.contractType || ''
  );
  const [compSalaryExpectation, setCompSalaryExpectation] = useState<number | undefined>(
    application.salaryExpectation
  );
  const [compSalaryOffer, setCompSalaryOffer] = useState<number | undefined>(
    application.salaryOffer
  );
  const [compTjmExpectation, setCompTjmExpectation] = useState<number | undefined>(
    application.tjmExpectation
  );
  const [compTjmOffer, setCompTjmOffer] = useState<number | undefined>(application.tjmOffer);
  const [compSalaryEstimateAiResult, setCompSalaryEstimateAiResult] = useState(
    application.salaryEstimateAiResult || ''
  );

  // Associated CV versions list
  const cvVersions = useCvVersions();

  const { saveStatus, saveAllPendingChanges, updateApplication } = useApplicationPersistence({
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
  });

  const handleAssociateSelection = (nextValue: string) => {
    const prevResumeDataUsed = application.resumeDataUsed;
    const prevResumeVersionId = application.resumeVersionId || '';

    if (nextValue === 'active') {
      updateApplication({
        resumeDataUsed: activeResumeData,
        resumeVersionId: 'active',
      });
      pushToast({
        variant: 'success',
        message: t.activeEditorCvAssociatedApplication,
        durationMs: UNDO_TOAST_DURATION_MS,
        onUndo: () => {
          onUpdate({
            ...latestApplicationRef.current,
            resumeDataUsed: prevResumeDataUsed,
            resumeVersionId: prevResumeVersionId,
          });
        },
      });
      return;
    }

    if (nextValue === '') {
      updateApplication({
        resumeDataUsed: undefined,
        resumeVersionId: '',
      });
      pushToast({
        variant: 'info',
        message: t.cvDissociatedApplication,
        durationMs: UNDO_TOAST_DURATION_MS,
        onUndo: () => {
          onUpdate({
            ...latestApplicationRef.current,
            resumeDataUsed: prevResumeDataUsed,
            resumeVersionId: prevResumeVersionId,
          });
        },
      });
      return;
    }

    const version = cvVersions.find((v) => v.id === nextValue);
    if (!version) return;

    updateApplication({
      resumeDataUsed: version.data,
      resumeVersionId: nextValue,
    });
    pushToast({
      variant: 'success',
      message: t.versionAssociated.replace('{name}', String(version.name)),
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: () => {
        onUpdate({
          ...latestApplicationRef.current,
          resumeDataUsed: prevResumeDataUsed,
          resumeVersionId: prevResumeVersionId,
        });
      },
    });
  };

  // OneNote Export States & Methods
  const {
    oneNotePrefix,
    setOneNotePrefix,
    oneNoteCustomPrefix,
    setOneNoteCustomPrefix,
    copiedTitle,
    copiedContent,
    showOneNotePanel,
    setShowOneNotePanel,
    getOneNotePageTitle,
    handleCopyTitle,
    handleCopyContent,
  } = useOneNoteExport({
    application,
    appStatus,
    appNotes,
    dossierText,
    coverLetterText,
    jdText,
    currentSteps,
    isFrench,
    pushToast,
  });

  // Sync state if application changes
  useEffect(() => {
    // Synchronisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setAppNotes(application.notes || '');
      setJdText(application.jobDescription);
      setDossierText(application.skillsDossierText || '');
      setFileName(application.skillsDossierFileName || '');
      setAppStatus(application.status);
      setAcceptedTab(application.status === 'accepted' ? 'career' : 'application');
      setCoverLetterText(application.coverLetterText || '');
      setNextFollowUpDate(application.nextFollowUpDate || '');
      setLastContactDate(application.lastContactDate || '');

      // Sync salary simulation states
      setCompCompanyType(application.companyType || '');
      setCompLocation(application.location || '');
      setCompContractType(application.contractType || '');
      setCompSalaryExpectation(application.salaryExpectation);
      setCompSalaryOffer(application.salaryOffer);
      setCompTjmExpectation(application.tjmExpectation);
      setCompTjmOffer(application.tjmOffer);
      setCompSalaryEstimateAiResult(application.salaryEstimateAiResult || '');

      // Reset activeStepId to the first step when opening a different application
      const steps = application.interviewSteps || [];
      const firstStepId = steps.length > 0 ? steps[0].id : null;
      setActiveStepId(firstStepId);
      activeStepIdRef.current = firstStepId;
      activeStepIndexRef.current = 0;

      const step = steps.find((s) => s.id === firstStepId);
      setNotesText(step ? step.notes || '' : '');

      // Reset Edit/Preview toggles
      setDossierMode('preview');
      setNotesMode('edit');
      setCoverLetterMode('preview');
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [application.id]);

  // Keep activeStepId and activeStepIndex synced and prevent accidental deselection (BUG-02)
  useEffect(() => {
    // Synchronisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      const steps = application.interviewSteps || [];
      if (steps.length === 0) {
        if (activeStepId !== null) {
          setActiveStepId(null);
          activeStepIdRef.current = null;
          activeStepIndexRef.current = 0;
          setNotesText('');
        }
        return;
      }

      const existingStep = steps.find((s) => s.id === activeStepId);
      if (existingStep) {
        const idx = steps.findIndex((s) => s.id === activeStepId);
        if (idx !== -1) activeStepIndexRef.current = idx;
      } else {
        const fallbackIdx = Math.min(Math.max(0, activeStepIndexRef.current), steps.length - 1);
        const recovered = steps[fallbackIdx];
        if (recovered) {
          setActiveStepId(recovered.id);
          activeStepIdRef.current = recovered.id;
          activeStepIndexRef.current = fallbackIdx;
          setNotesText(recovered.notes || '');
        }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [application.interviewSteps, activeStepId]);

  const handleSelectStep = (stepId: string) => {
    if (stepId === activeStepId) return;

    // 1. If user had modified notes on the previously active step, persist them before switching
    const currentStepId = activeStepIdRef.current;
    if (currentStepId) {
      const currentStep = (application.interviewSteps || []).find((s) => s.id === currentStepId);
      if (currentStep && notesText !== (currentStep.notes || '')) {
        const updatedSteps = (application.interviewSteps || []).map((s) =>
          s.id === currentStepId ? { ...s, notes: notesText } : s
        );
        updateApplication({ interviewSteps: updatedSteps });
      }
    }

    // 2. Select target step and initialize notesText in the same event
    const steps = application.interviewSteps || [];
    const targetIdx = steps.findIndex((s) => s.id === stepId);
    if (targetIdx !== -1) {
      activeStepIndexRef.current = targetIdx;
    }

    activeStepIdRef.current = stepId;
    setActiveStepId(stepId);
    const targetStep = steps.find((s) => s.id === stepId);
    setNotesText(targetStep ? targetStep.notes || '' : '');
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextStatus = e.target.value as ApplicationStatus;
    setAppStatus(nextStatus);
    setAcceptedTab(nextStatus === 'accepted' ? 'career' : 'application');
    saveAllPendingChanges(notesText, dossierText, jdText, nextStatus);
    const meta = getApplicationStatusMeta(nextStatus, language);
    pushToast({
      variant: 'info',
      message: t.status.replace('{localizedLabel}', String(meta.localizedLabel)),
    });
  };

  // Add Step to Recruitment Timeline
  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStepTitle.trim()) return;

    const createdTitle = newStepTitle.trim();
    const newStepId = createTimestampValue();
    const newStep: InterviewStep = {
      id: newStepId,
      title: createdTitle,
      status: 'pending',
      notes: '',
      aiPrep: '',
    };

    const currentSteps = application.interviewSteps || [];
    const updatedSteps = [...currentSteps, newStep];
    const newIdx = updatedSteps.length - 1;
    activeStepIndexRef.current = newIdx;
    activeStepIdRef.current = newStepId;
    setActiveStepId(newStepId);
    setNotesText('');
    updateApplication({ interviewSteps: updatedSteps });
    setNewStepTitle('');
    pushToast({
      variant: 'success',
      message: t.stepAdded.replace('{created}', String(createdTitle)),
    });
  };

  const handleDeleteStep = (stepId: string) => {
    const previousSteps = application.interviewSteps || [];
    const deletedStep = previousSteps.find((s) => s.id === stepId);
    if (!deletedStep) return;

    const previousActiveId = activeStepId;
    const previousNotes = notesText;
    const updatedSteps = previousSteps.filter((s) => s.id !== stepId);

    updateApplication({ interviewSteps: updatedSteps });

    if (activeStepId === stepId) {
      const nextActive = updatedSteps.length > 0 ? updatedSteps[0] : null;
      const nextActiveId = nextActive ? nextActive.id : null;
      activeStepIndexRef.current = 0;
      activeStepIdRef.current = nextActiveId;
      setActiveStepId(nextActiveId);
      setNotesText(nextActive ? nextActive.notes || '' : '');
    }

    pushToast({
      variant: 'warning',
      message: t.stepDeleted.replace('{title}', String(deletedStep.title)),
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: () => {
        activeStepIdRef.current = previousActiveId;
        const restoredIdx = previousSteps.findIndex((s) => s.id === previousActiveId);
        activeStepIndexRef.current = restoredIdx >= 0 ? restoredIdx : 0;
        setActiveStepId(previousActiveId);
        setNotesText(previousNotes);
        onUpdate({
          ...latestApplicationRef.current,
          interviewSteps: previousSteps,
        });
      },
    });
  };

  const handleUpdateStepField = <K extends keyof InterviewStep>(
    stepId: string,
    key: K,
    value: InterviewStep[K]
  ) => {
    const currentSteps = application.interviewSteps || [];
    const updatedSteps = currentSteps.map((s) => {
      if (s.id === stepId) {
        return { ...s, [key]: value };
      }
      return s;
    });

    if (key === 'notes' && stepId === activeStepId) {
      setNotesText(value as string);
    }

    updateApplication({ interviewSteps: updatedSteps });
  };

  const getEffectiveInterviewSteps = (): InterviewStep[] =>
    mergeLiveStepNotes(
      application.interviewSteps,
      activeStepIdRef.current ?? activeStepId,
      notesText
    );

  const {
    aiError,
    setAiError,
    loadingStepId,
    isGeneratingLetter,
    isEstimatingSalary,
    handleGenerateCoverLetter,
    handleGeneratePrep,
    handleGenerateSalaryEstimate,
  } = useApplicationAiActions({
    application,
    activeResumeData,
    language,
    isFrench,
    jdText,
    dossierText,
    appNotes,
    appStatus,
    notesText,
    compCompanyType,
    compLocation,
    compContractType,
    compSalaryExpectation,
    compSalaryOffer,
    compTjmExpectation,
    compTjmOffer,
    coverLetterText,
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
  });

  // Skills Dossier Uploader
  const handleDossierUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setFileName(file.name);
      setDossierText(text);
      updateApplication({
        skillsDossierFileName: file.name,
        skillsDossierText: text,
      });
      pushToast({
        variant: 'success',
        message: t.dossierUploaded.replace('{name}', String(file.name)),
      });
    };
    reader.readAsText(file);
  };

  const handleRemoveDossier = () => {
    const prevText = dossierText;
    const prevFileName = fileName;
    setDossierText('');
    setFileName('');
    updateApplication({ skillsDossierText: '', skillsDossierFileName: '' });

    pushToast({
      variant: 'warning',
      message: t.skillsDossierRemoved,
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: () => {
        setDossierText(prevText);
        setFileName(prevFileName);
        onUpdate({
          ...latestApplicationRef.current,
          skillsDossierText: prevText,
          skillsDossierFileName: prevFileName,
        });
      },
    });
  };

  const activeStep = currentSteps.find((s) => s.id === activeStepId);
  const statusMeta = getApplicationStatusMeta(appStatus, language);
  const isAccepted = appStatus === 'accepted';
  const followUpStatus = getFollowUpStatus(
    { status: appStatus, nextFollowUpDate },
    new Date(),
    language
  );

  // Visual compensation delta helper
  const compDelta =
    compContractType === 'cdi' &&
    typeof compSalaryExpectation === 'number' &&
    typeof compSalaryOffer === 'number'
      ? compSalaryOffer - compSalaryExpectation
      : compContractType === 'freelance' &&
        typeof compTjmExpectation === 'number' &&
        typeof compTjmOffer === 'number'
      ? compTjmOffer - compTjmExpectation
      : null;

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      {/* Top Action Bar */}
      <ApplicationDetailTopBar
        isFrench={isFrench}
        onBack={onBack}
        saveStatus={saveStatus}
        saveAllPendingChanges={saveAllPendingChanges}
        pushToast={pushToast}
        appStatus={appStatus}
        handleStatusChange={handleStatusChange}
        isSimpleMode={isSimpleMode}
        canUseFeature={canUseFeature}
        openUpgradeModal={openUpgradeModal}
        showOneNotePanel={showOneNotePanel}
        setShowOneNotePanel={setShowOneNotePanel}
      />

      {/* Global AI / Action Error Banner */}
      <AiErrorBanner
        aiError={aiError}
        language={language}
        isFrench={isFrench}
        onOpenSettings={onOpenSettings}
        setAiError={setAiError}
      />

      {/* OneNote Export Panel */}
      {!isSimpleMode && showOneNotePanel && (
        <OneNoteExportPanel
          isFrench={isFrench}
          setShowOneNotePanel={setShowOneNotePanel}
          oneNotePrefix={oneNotePrefix}
          setOneNotePrefix={setOneNotePrefix}
          oneNoteCustomPrefix={oneNoteCustomPrefix}
          setOneNoteCustomPrefix={setOneNoteCustomPrefix}
          getOneNotePageTitle={getOneNotePageTitle}
          handleCopyTitle={handleCopyTitle}
          copiedTitle={copiedTitle}
          handleCopyContent={handleCopyContent}
          copiedContent={copiedContent}
        />
      )}

      {/* Application Summary Header */}
      <ApplicationSummaryHeader application={application} statusMeta={statusMeta} />

      {/* Main Two-Column Workspace */}
      {/* Accepted application: career tracking is the primary view */}
      {isAccepted && (
        <AcceptedApplicationTabs
          isFrench={isFrench}
          acceptedTab={acceptedTab}
          setAcceptedTab={setAcceptedTab}
        />
      )}

      {isAccepted && acceptedTab === 'career' && (
        <AcceptedCareerPanel
          application={application}
          activeResumeData={activeResumeData}
          isFrench={isFrench}
          appStatus={appStatus}
          onUpdate={onUpdate}
        />
      )}

      {(!isAccepted || acceptedTab === 'application') && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Sidebar: Associated CV, Recruitment Timeline & Skills Dossier */}
        <div className="lg:col-span-4 space-y-4">
          {/* Associated CV Manager (Advanced Mode) */}
          {!isSimpleMode && (
          <AssociatedCvCard
            isFrench={isFrench}
            application={application}
            cvVersions={cvVersions}
            handleAssociateSelection={handleAssociateSelection}
          />
          )}

          {/* Follow-up Tracking */}
          <FollowUpCard
            isFrench={isFrench}
            followUpStatus={followUpStatus}
            nextFollowUpDate={nextFollowUpDate}
            setNextFollowUpDate={setNextFollowUpDate}
            lastContactDate={lastContactDate}
            setLastContactDate={setLastContactDate}
            updateApplication={updateApplication}
          />

          {/* Recruitment Timeline */}
          <RecruitmentTimelineCard
            isFrench={isFrench}
            language={language}
            currentSteps={currentSteps}
            activeStepId={activeStepId}
            newStepTitle={newStepTitle}
            setNewStepTitle={setNewStepTitle}
            stepInputRef={stepInputRef}
            handleAddStep={handleAddStep}
            handleSelectStep={handleSelectStep}
            handleDeleteStep={handleDeleteStep}
          />

          {/* Detailed Skills Dossier Uploader (Advanced Mode) */}
          {!isSimpleMode && (
          <SkillsDossierCard
            isFrench={isFrench}
            application={application}
            activeResumeData={activeResumeData}
            fileName={fileName}
            dossierText={dossierText}
            setDossierText={setDossierText}
            setFileName={setFileName}
            dossierMode={dossierMode}
            setDossierMode={setDossierMode}
            handleDossierUpload={handleDossierUpload}
            handleRemoveDossier={handleRemoveDossier}
            saveAllPendingChanges={saveAllPendingChanges}
            notesText={notesText}
            jdText={jdText}
            appStatus={appStatus}
            pushToast={pushToast}
            updateApplication={updateApplication}
          />
          )}
        </div>

        {/* Right Main Column: Step Notes & AI Coach, Cover Letter, Salary Simulator, JD & Notes */}
        <div className="lg:col-span-8 space-y-4">
          {/* 1. Active Step Details & AI Interview Coach */}
          <StepDetailSection
            activeStep={activeStep}
            isFrench={isFrench}
            language={language}
            handleUpdateStepField={handleUpdateStepField}
            notesMode={notesMode}
            setNotesMode={setNotesMode}
            notesText={notesText}
            setNotesText={setNotesText}
            saveAllPendingChanges={saveAllPendingChanges}
            dossierText={dossierText}
            jdText={jdText}
            appStatus={appStatus}
            handleGeneratePrep={handleGeneratePrep}
            loadingStepId={loadingStepId}
            canUseFeature={canUseFeature}
          />

          {/* 1b. Interactive STAR Interview Simulator (US-F51) */}
          {activeStep && canUseFeature('interview_prep') && (
            <InterviewSimulatorCard
              applicationId={application.id}
              stepId={activeStep.id}
              stepTitle={activeStep.title}
              companyName={application.companyName}
              roleTitle={application.roleTitle}
              jobDescription={jdText || application.jobDescription}
              resumeData={
                application.resumeDataUsed &&
                Object.keys(application.resumeDataUsed).length > 0
                  ? application.resumeDataUsed
                  : activeResumeData
              }
              language={language}
              pushToast={pushToast}
            />
          )}

          {/* 2. Tailored Cover Letter */}
          <CoverLetterSection
            isFrench={isFrench}
            language={language}
            coverLetterText={coverLetterText}
            setCoverLetterText={setCoverLetterText}
            coverLetterMode={coverLetterMode}
            setCoverLetterMode={setCoverLetterMode}
            copiedCoverLetter={copiedCoverLetter}
            handleCopyCoverLetter={handleCopyCoverLetter}
            handleGenerateCoverLetter={handleGenerateCoverLetter}
            isGeneratingLetter={isGeneratingLetter}
            saveAllPendingChanges={saveAllPendingChanges}
            notesText={notesText}
            dossierText={dossierText}
            jdText={jdText}
            appStatus={appStatus}
            appNotes={appNotes}
            canUseFeature={canUseFeature}
          />

          {/* 3. Compensation Simulator & AI Estimator (Advanced Mode) */}
          {!isSimpleMode && (
          <SalarySimulatorSection
            isFrench={isFrench}
            language={language}
            canUseFeature={canUseFeature}
            handleGenerateSalaryEstimate={handleGenerateSalaryEstimate}
            isEstimatingSalary={isEstimatingSalary}
            compContractType={compContractType}
            setCompContractType={setCompContractType}
            compCompanyType={compCompanyType}
            setCompCompanyType={setCompCompanyType}
            compLocation={compLocation}
            setCompLocation={setCompLocation}
            compSalaryExpectation={compSalaryExpectation}
            setCompSalaryExpectation={setCompSalaryExpectation}
            compSalaryOffer={compSalaryOffer}
            setCompSalaryOffer={setCompSalaryOffer}
            compTjmExpectation={compTjmExpectation}
            setCompTjmExpectation={setCompTjmExpectation}
            compTjmOffer={compTjmOffer}
            setCompTjmOffer={setCompTjmOffer}
            compDelta={compDelta}
            compSalaryEstimateAiResult={compSalaryEstimateAiResult}
          />
          )}

          {/* 4. Job Description & General Application Notes */}
          <JobDescriptionAndNotesSection
            isFrench={isFrench}
            jdText={jdText}
            setJdText={setJdText}
            saveAllPendingChanges={saveAllPendingChanges}
            notesText={notesText}
            dossierText={dossierText}
            appStatus={appStatus}
            appNotes={appNotes}
            setAppNotes={setAppNotes}
            pushToast={pushToast}
          />
        </div>
      </div>
      )}

      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />}
    </div>
  );
}
