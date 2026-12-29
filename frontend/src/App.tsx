import React, { useState, useMemo, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { initialResumeState, type ResumeData } from './types/resume';
import ResumeForm from './components/Form/ResumeForm';
import { getTranslation } from './i18n/translations';
import OptimizationDashboard from './components/Preview/OptimizationDashboard';
import { analyzeResumeMatch } from './utils/atsOptimizer';
import { translateResumeWithGemini } from './utils/geminiApiService';
import { getActiveApiKey, getSelectedLlmProvider } from './utils/llmApiService';
import { tryParseResumeJsonImport } from './utils/aiDocumentImportService';
import { Check, Loader2, Target, Upload, Download, FileUp, Columns, Undo2, Redo2, Info } from 'lucide-react';
import { useEntitlements } from './components/Billing/EntitlementsContext';
import { BillingApiError } from './types/billing';
import { AppIcon, type WorkflowNavTab } from './components/Common/AppIcon';
import { ToastContainer } from './components/Common/Toast';
import { ToastContext } from './components/Common/ToastContext';
import { useToastQueue } from './utils/toastQueue';
import { useTemporaryFlag } from './utils/useAnimatedPresence';
import ApplicationTracker from './components/Tracker/ApplicationTracker';
import ApplicationDetail from './components/Tracker/ApplicationDetail';
import CloudLoginPage, { type CloudAuthMode } from './components/Auth/CloudLoginPage';
import AIChatWidget from './components/Chat/AIChatWidget';
import { AI_APPLICATIONS_UPDATED_EVENT } from './utils/aiChatActionService';
import type { JobApplication } from './types/tracker';
import { apiService } from './utils/apiService';
import SyncConflictBanner from './components/Common/SyncConflictBanner';
import {
  clearApplicationPending,
  markApplicationPending,
  upsertLocalApplication,
} from './utils/syncHelpers';
import {
  UI_MODE_CHANGED_EVENT,
  UI_MODE_STORAGE_KEY,
  getUiMode,
  setUiMode,
  type UiMode,
} from './utils/uiMode';
import {
  extractResetTokenFromSearch,
  resolvePreviewTabOnWorkflowChange,
} from './utils/appHelpers';
import { useAppTheme } from './hooks/useAppTheme';
import { useResumeSync } from './hooks/useResumeSync';
import { useUndoRedo } from './hooks/useUndoRedo';
import { resolveHistoryShortcut } from './utils/editHistory';
import { AppHeader } from './components/AppShell/AppHeader';
import { AppMobileNav } from './components/AppShell/AppMobileNav';
import { AppModals } from './components/AppShell/AppModals';
import { PdfStudioPane } from './components/AppShell/PdfStudioPane';
import PublicSharedResumePage from './components/PublicShare/PublicSharedResumePage';
import { extractShareTokenFromSearch } from './utils/publicShare';
import { createDemoResumeState, createEmptyResumeState } from './utils/demoData';
import { extractAuthModeFromSearch, shouldShowLandingHome } from './utils/landingRoute';
import LandingPage from './components/Landing/LandingPage';

export interface AppProps {
  initialCloudState?: 'checking' | 'online' | 'offline';
  initialWorkflowTab?: WorkflowNavTab;
}

function MainApp({
  initialCloudState = 'checking',
  initialWorkflowTab = 'editor',
}: AppProps) {
  const {
    present: resumeData,
    canUndo,
    canRedo,
    update: updateResumeData,
    reset: resetResumeData,
    undo: handleUndoEdit,
    redo: handleRedoEdit,
  } = useUndoRedo<ResumeData>(initialResumeState);
  const [debouncedResumeData, setDebouncedResumeData] = useState<ResumeData>(initialResumeState);
  const [activeVersion, setActiveVersion] = useState<{ id: string; name: string; isLocked?: boolean } | null>(null);
  // Snapshot of the user's real CV/version while the temporary demo mode is active (null = normal mode).
  const [demoSnapshot, setDemoSnapshot] = useState<{
    data: ResumeData;
    activeVersion: { id: string; name: string; isLocked?: boolean } | null;
  } | null>(null);
  const isDemoMode = demoSnapshot !== null;
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [showImportOpen, setShowImportOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [aiKeywords, setAiKeywords] = useState<string[]>([]); // New state for AI keywords
  const [previewTab, setPreviewTab] = useState<'cv' | 'cl'>('cv');
  const [workflowTab, setWorkflowTab] = useState<WorkflowNavTab>(initialWorkflowTab);
  const [uiMode, setUiModeState] = useState<UiMode>(() => getUiMode());
  const [showLivePreviewInEditor, setShowLivePreviewInEditor] = useState<boolean>(() => {
    if (typeof window !== 'undefined') return window.innerWidth >= 1280;
    return false;
  });
  const [showStyleControls, setShowStyleControls] = useState<boolean>(false);
  const [showVersionModal, setShowVersionModal] = useState<boolean>(false);
  const [requestedEditorSection, setRequestedEditorSection] = useState<{ section: string; nonce: number } | null>(null);
  const [selectedApplication, setSelectedApplication] = useState<JobApplication | null>(null);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const {
    isPro,
    isAdmin,
    freemiumEnabled,
    adminSimulateFree,
    setAdminSimulateFree,
    canUseFeature,
    refreshEntitlements,
    upgradeModalOpen,
    upgradeModalFeature,
    upgradeModalMessage,
    openUpgradeModal,
    closeUpgradeModal,
  } = useEntitlements();
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => apiService.isLoggedIn());
  const [offlineBypass, setOfflineBypass] = useState<boolean>(false);
  const [pendingResetToken, setPendingResetToken] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return extractResetTokenFromSearch(window.location.search);
    }
    return '';
  });
  // Mode d'authentification présélectionné par la landing page (`?auth=signup|login|forgot`).
  const [pendingAuthMode, setPendingAuthMode] = useState<CloudAuthMode | null>(() => {
    if (typeof window !== 'undefined') {
      return extractAuthModeFromSearch(window.location.search);
    }
    return null;
  });
  const [exportedRecently, triggerExportedRecently] = useTemporaryFlag(2000);
  const { toasts, pushToast, dismissToast, clearToasts } = useToastQueue();
  const toastContextValue = useMemo(
    () => ({ pushToast, dismissToast, clearToasts }),
    [pushToast, dismissToast, clearToasts]
  );

  const handleEnterDemoMode = () => {
    if (demoSnapshot) return;
    const language = resumeData.language;
    const tDemo = getTranslation(language).demo;
    const snapshot = { data: resumeData, activeVersion };
    const demoData = createDemoResumeState(language);
    setDemoSnapshot(snapshot);
    resetResumeData(demoData);
    setDebouncedResumeData(demoData);
    setActiveVersion({ id: 'demo', name: tDemo.demoVersionName, isLocked: true });
    pushToast({
      variant: 'info',
      message: tDemo.enterToast,
    });
  };

  const handleExitDemoMode = () => {
    if (!demoSnapshot) return;
    const language = resumeData.language;
    const restoredData: ResumeData = { ...demoSnapshot.data, language };
    setDemoSnapshot(null);
    resetResumeData(restoredData);
    setDebouncedResumeData(restoredData);
    setActiveVersion(demoSnapshot.activeVersion);
    pushToast({
      variant: 'success',
      message: getTranslation(language).demo.exitToast,
    });
  };

  const { theme, toggleTheme } = useAppTheme();
  const {
    cloudState,
    syncConflicts,
    pendingSyncCount,
    refreshPendingCount,
    isResolvingConflict,
    isSyncingNow,
    cvSaveStatus,
    initializeData,
    runPendingSync,
    autoSaveActive,
    handleKeepLocalConflict,
    handleKeepCloudConflict,
  } = useResumeSync({
    resumeData,
    debouncedResumeData,
    setResumeData: resetResumeData as Dispatch<SetStateAction<ResumeData>>,
    setDebouncedResumeData,
    activeVersion,
    setActiveVersion,
    offlineBypass,
    setIsLoggedIn,
    pushToast,
    initialCloudState,
    isDemoMode,
  });
  useEffect(() => {
    const handleAuthChanged = () => {
      setIsLoggedIn(apiService.isLoggedIn());
      if (demoSnapshot) {
        // Auth/account switch while demo mode is active: discard demo without touching user data.
        setDemoSnapshot(null);
        const empty = createEmptyResumeState(resumeData.language);
        resetResumeData(empty);
        setDebouncedResumeData(empty);
        setActiveVersion(null);
      }
    };
    const handleOpenCloudLogin = () => {
      setShowSettings(true);
    };
    window.addEventListener('ats_auth_changed', handleAuthChanged);
    window.addEventListener('ats_open_cloud_login', handleOpenCloudLogin);
    return () => {
      window.removeEventListener('ats_auth_changed', handleAuthChanged);
      window.removeEventListener('ats_open_cloud_login', handleOpenCloudLogin);
    };
  }, [demoSnapshot, resumeData.language, resetResumeData]);

  // Handle Stripe return query params (?billing=success or ?billing=cancel)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const billingStatus = params.get('billing');
    if (billingStatus === 'success') {
      refreshEntitlements();
      pushToast({
        variant: 'success',
        message:
          resumeData.language === 'fr'
            ? 'Abonnement Pro activé avec succès !'
            : 'Pro subscription activated!',
        description:
          resumeData.language === 'fr'
            ? 'Vos avantages Pro et vos 500 000 jetons mensuels sont prêts.'
            : 'Your Pro benefits and 500,000 monthly tokens are ready.',
      });
      params.delete('billing');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    } else if (billingStatus === 'cancel') {
      pushToast({
        variant: 'info',
        message:
          resumeData.language === 'fr'
            ? 'Paiement annulé — vous restez sur votre plan actuel.'
            : 'Checkout canceled — you remain on your current plan.',
      });
      params.delete('billing');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [refreshEntitlements]);

  useEffect(() => {
    const syncUiMode = () => {
      setUiModeState(getUiMode());
    };
    const handleStorage = (event: StorageEvent) => {
      if (!event.key || event.key === UI_MODE_STORAGE_KEY) {
        syncUiMode();
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(UI_MODE_CHANGED_EVENT, syncUiMode);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(UI_MODE_CHANGED_EVENT, syncUiMode);
    };
  }, []);

  const handleChangeUiMode = (nextMode: UiMode) => {
    const persisted = setUiMode(nextMode);
    setUiModeState(persisted);
  };

  // Global undo/redo shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y) — ignored inside editable fields.
  useEffect(() => {
    const handleHistoryKeyDown = (event: KeyboardEvent) => {
      const action = resolveHistoryShortcut(event);
      if (!action) return;
      event.preventDefault();
      if (action === 'undo') {
        handleUndoEdit();
      } else {
        handleRedoEdit();
      }
    };
    window.addEventListener('keydown', handleHistoryKeyDown);
    return () => window.removeEventListener('keydown', handleHistoryKeyDown);
  }, [handleUndoEdit, handleRedoEdit]);

  // Load the latest resume version on mount or auth change (either from Postgres cloud DB or local localStorage fallback)
  useEffect(() => {
    void initializeData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, offlineBypass]);

  // Replay pending offline changes when the browser reconnects.
  useEffect(() => {
    const handleOnline = () => {
      void runPendingSync();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  // During a deployment the backend can be briefly unreachable (offline fallback).
  // Once it is reachable again, reload/merge the cloud versions so local fallback
  // or stale data never becomes the active CV indefinitely.
  const wasOfflineRef = useRef(false);
  useEffect(() => {
    if (cloudState === 'offline') {
      wasOfflineRef.current = true;
      return;
    }
    if (cloudState === 'online' && wasOfflineRef.current) {
      if (isDemoMode) return;
      wasOfflineRef.current = false;
      if (isLoggedIn) {
        void initializeData();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudState, isLoggedIn, isDemoMode]);

  // Poll health-check while offline or while changes are waiting, to replay them automatically.
  useEffect(() => {
    if (!isLoggedIn) return;
    if (cloudState === 'online' && pendingSyncCount === 0) return;
    const timer = setInterval(() => {
      void runPendingSync();
    }, 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, cloudState, pendingSyncCount]);

  // Auto-save CV to active version
  useEffect(() => {
    autoSaveActive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedResumeData, activeVersion]);

  // Debounce resumeData changes for heavy PDF generation to prevent input lag
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- indicateur de debounce intentionnel, comportement préservé
    setIsGeneratingPreview(true);
    const timer = setTimeout(() => {
      setDebouncedResumeData(resumeData);
      setIsGeneratingPreview(false);
    }, 1000);
    return () => clearTimeout(timer);
  }, [resumeData]);

  const atsResult = useMemo(() => analyzeResumeMatch(resumeData, aiKeywords), [resumeData, aiKeywords]);

  const handleApplyImportedResume = (
    nextResume: ResumeData,
    _stats?: unknown,
    isJsonImport?: boolean
  ) => {
    const isFr = resumeData.language === 'fr';
    const wasDemo = demoSnapshot !== null;
    const previousResume = wasDemo && demoSnapshot ? demoSnapshot.data : resumeData;
    if (wasDemo) setDemoSnapshot(null);
    const appliedResume: ResumeData = { ...nextResume, language: resumeData.language };
    resetResumeData(appliedResume);
    setDebouncedResumeData(appliedResume);
    pushToast({
      variant: 'success',
      message: isJsonImport
        ? isFr
          ? 'CV JSON importé avec succès'
          : 'JSON CV imported successfully'
        : isFr
          ? 'CV / Dossier importé avec succès via l’IA'
          : 'CV / Dossier imported successfully with AI',
      description: isFr
        ? 'Vérifiez vos rubriques ou lancez un matching ATS.'
        : 'Review your sections or run ATS matching.',
      action: {
        label: isFr ? 'Matching ATS' : 'ATS Matching',
        onClick: () => handleSelectWorkflowTab('ats'),
      },
      onUndo: () => {
        resetResumeData(previousResume);
        setDebouncedResumeData(previousResume);
      },
    } as Parameters<typeof pushToast>[0]);
  };

  const handleUpdateApplication = async (updated: JobApplication) => {
    setSelectedApplication((prev) =>
      prev && prev.id === updated.id ? updated : prev
    );
    // Always keep a local copy so an offline/failed cloud call never loses the edit.
    upsertLocalApplication(updated);

    if (apiService.isLoggedIn()) {
      try {
        const saved = await apiService.saveApplication(updated);
        upsertLocalApplication(saved);
        clearApplicationPending(updated.id);
        clearApplicationPending(saved.id);
        refreshPendingCount();
        setSelectedApplication((prev) =>
          prev && prev.id === saved.id ? saved : prev
        );
        window.dispatchEvent(new CustomEvent(AI_APPLICATIONS_UPDATED_EVENT, { detail: saved }));
        return;
      } catch (err) {
        if (err instanceof BillingApiError) {
          clearApplicationPending(updated.id);
          refreshPendingCount();
          pushToast({ variant: 'error', message: err.message });
          return;
        }
        console.warn("Cloud save failed, keeping local application pending", err);
      }
      markApplicationPending(updated.id);
      refreshPendingCount();
    }

    window.dispatchEvent(new CustomEvent(AI_APPLICATIONS_UPDATED_EVENT, { detail: updated }));
  };

  const handleExport = () => {
    const isFr = resumeData.language === 'fr';
    // Remove the targetJobDescription from export to keep it strictly resume content
    const exportData: ResumeData = { ...resumeData, targetJobDescription: undefined };
    const dataStr = encodeURIComponent(JSON.stringify(exportData, null, 2));
    const a = document.createElement('a');
    a.href = 'data:text/json;charset=utf-8,' + dataStr;
    a.download = 'resume_data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    triggerExportedRecently();
    pushToast({
      variant: 'success',
      message: isFr ? 'CV exporté en JSON' : 'CV exported to JSON',
      description: isFr ? 'Fichier resume_data.json téléchargé.' : 'File resume_data.json downloaded.',
      action: workflowTab !== 'preview'
        ? {
            label: isFr ? 'Aperçu PDF' : 'PDF Preview',
            onClick: () => handleSelectWorkflowTab('preview'),
          }
        : undefined,
    });
  };

  const t = getTranslation(resumeData.language).app;
  const tEditHistory = getTranslation(resumeData.language).editHistory;
  const isSimpleMode = uiMode === 'simple';

  const handleTranslate = async (targetLang: 'en' | 'fr') => {
    const isFr = resumeData.language === 'fr';
    if (!canUseFeature('translate_cv')) {
      openUpgradeModal('translate_cv');
      return;
    }
    const online = await apiService.checkHealth();
    const isCloudConnected = online && apiService.isLoggedIn();
    const apiKey = getActiveApiKey();

    if (!apiKey && !isCloudConnected) {
      pushToast({
        variant: 'warning',
        message: isFr
          ? 'Clé API IA requise pour traduire le CV'
          : 'AI API key required to translate CV',
        action: {
          label: isFr ? 'Paramètres' : 'Settings',
          onClick: () => setShowSettings(true),
        },
      });
      setShowSettings(true);
      return;
    }

    setIsTranslating(true);
    try {
      const dataToTranslate: ResumeData = { ...resumeData, targetJobDescription: undefined };
      let translatedJson = '';

      if (isCloudConnected) {
        // Secure call proxied through AI Gateway
        const systemInstruction = `You are a professional resume translation assistant. Translate the following CV JSON structure into ${targetLang === 'en' ? 'English' : 'French'}. Preserve all JSON keys exactly and output ONLY valid JSON without any wrapper markdown.`;
        const userPrompt = JSON.stringify(dataToTranslate);
        
        translatedJson = await apiService.proxyLlm(
          systemInstruction,
          userPrompt,
          getSelectedLlmProvider(),
          undefined,
          undefined,
          'TRANSLATE_CV'
        );
        // Clean potential wrapper tags from AI response
        if (translatedJson.startsWith('```')) {
          translatedJson = translatedJson.replace(/^```json\n?|```$/g, '').trim();
        }
      } else {
        translatedJson = await translateResumeWithGemini(apiKey!, JSON.stringify(dataToTranslate), targetLang);
      }
      
      const parsedData = JSON.parse(translatedJson);
      
      resetResumeData({
        ...resumeData,
        ...parsedData,
        targetJobDescription: resumeData.targetJobDescription,
        language: targetLang,
      });
      pushToast({
        variant: 'success',
        message: targetLang === 'fr' ? 'CV traduit en français' : 'CV translated to English',
        action: workflowTab !== 'preview'
          ? {
              label: targetLang === 'fr' ? 'Aperçu PDF' : 'PDF Preview',
              onClick: () => handleSelectWorkflowTab('preview'),
            }
          : undefined,
      });
    } catch (e: unknown) {
      if (e instanceof BillingApiError) {
        openUpgradeModal('translate_cv', e.message);
      } else {
        pushToast({
          variant: 'error',
          message: t.translationError,
        });
      }
    } finally {
      setIsTranslating(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        const parsed = await tryParseResumeJsonImport(text, resumeData);
        if (parsed) {
          handleApplyImportedResume(parsed, undefined, true);
        } else {
          pushToast({
            variant: 'error',
            message:
              resumeData.language === 'fr'
                ? 'Fichier JSON invalide'
                : 'Invalid JSON file',
          });
        }
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input to allow re-upload 
  };

  if (cloudState === 'checking') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-surface-canvas dark:bg-gray-950 text-ink-secondary dark:text-gray-300 gap-3">
        <AppIcon icon={Loader2} size={26} className="animate-spin text-accent" />
        <p className="text-xs font-medium tracking-wide">
          {resumeData.language === 'fr' ? 'Connexion au serveur Cloud...' : 'Connecting to Cloud server...'}
        </p>
      </div>
    );
  }

  const handleClearResetToken = () => {
    setPendingResetToken('');
    if (typeof window !== 'undefined' && window.location.search.includes('resetToken')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('resetToken');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  const handleClearPendingAuthMode = () => {
    setPendingAuthMode(null);
    if (typeof window !== 'undefined' && window.location.search.includes('auth=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('auth');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  if (cloudState === 'online' && ((!isLoggedIn && !offlineBypass) || Boolean(pendingResetToken))) {
    // Visiteur non authentifié sur `/` : la landing marketing publique sert d'accueil.
    // Les CTA `?auth=...`, le reset de mot de passe, le mode hors-ligne et les
    // utilisateurs connectés conservent le comportement existant.
    if (
      shouldShowLandingHome({
        cloudState,
        isLoggedIn,
        offlineBypass,
        pendingResetToken,
        pendingAuthMode,
      })
    ) {
      return <LandingPage />;
    }
    return (
      <CloudLoginPage
        language={resumeData.language}
        onLanguageChange={(lang) => updateResumeData((prev: ResumeData) => ({ ...prev, language: lang }))}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLoginSuccess={() => {
          handleClearResetToken();
          handleClearPendingAuthMode();
          setIsLoggedIn(true);
        }}
        onContinueOffline={() => {
          handleClearResetToken();
          handleClearPendingAuthMode();
          setOfflineBypass(true);
        }}
        initialMode={pendingResetToken ? undefined : (pendingAuthMode ?? undefined)}
        initialResetToken={pendingResetToken}
        onClearResetToken={handleClearResetToken}
      />
    );
  }
  const handleLoadVersion = (loadedData: ResumeData) => {
    if (demoSnapshot) {
      setDemoSnapshot(null);
      pushToast({
        variant: 'info',
        message: getTranslation(loadedData.language).demo.exitToast,
      });
    }
    resetResumeData(loadedData);
    setDebouncedResumeData(loadedData);
  };

  const handleSelectWorkflowTab = (nextTab: WorkflowNavTab) => {
    setPreviewTab((prev) => resolvePreviewTabOnWorkflowChange(workflowTab, nextTab, prev));
    setWorkflowTab(nextTab);
  };

  const handleGoToCoverLetterEditor = () => {
    setRequestedEditorSection({ section: 'coverLetter', nonce: Date.now() });
    setWorkflowTab('editor');
  };

  const renderPdfStudio = (compactHeader = false) => (
    <PdfStudioPane
      resumeData={resumeData}
      debouncedResumeData={debouncedResumeData}
      onUpdateResumeData={updateResumeData}
      previewTab={previewTab}
      onPreviewTabChange={setPreviewTab}
      showStyleControls={showStyleControls}
      onToggleStyleControls={() => setShowStyleControls(prev => !prev)}
      isGeneratingPreview={isGeneratingPreview}
      cvSaveStatus={cvSaveStatus}
      generatingPdfLabel={t.generatingPdf}
      downloadPdfLabel={t.downloadPdf}
      compactHeader={compactHeader}
      onGoToCoverLetterEditor={handleGoToCoverLetterEditor}
      onNavigateWorkflow={handleSelectWorkflowTab}
    />
  );

  return (
    <ToastContext.Provider value={toastContextValue}>
    <div
      data-ui-mode={uiMode}
      className="flex flex-col h-[100dvh] bg-surface-canvas dark:bg-gray-950 text-ink-primary dark:text-gray-100 font-sans overflow-hidden transition-colors duration-[var(--duration-base)]"
    >
      <AppHeader
        language={resumeData.language}
        activeVersion={activeVersion}
        onOpenVersions={() => setShowVersionModal(true)}
        workflowTab={workflowTab}
        onSelectWorkflowTab={handleSelectWorkflowTab}
        atsResult={atsResult}
        isAdmin={isAdmin}
        onOpenAdmin={() => setShowAdminModal(true)}
        adminSimulateFree={adminSimulateFree}
        onExitFreePreview={() => setAdminSimulateFree(false)}
        freemiumEnabled={freemiumEnabled}
        isPro={isPro}
        onOpenUpgrade={() => openUpgradeModal(null)}
        uiMode={uiMode}
        onChangeUiMode={handleChangeUiMode}
        isTranslating={isTranslating}
        onTranslate={handleTranslate}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => setShowSettings(true)}
        isLoggedIn={isLoggedIn}
        syncConflictsCount={syncConflicts.length}
        pendingSyncCount={pendingSyncCount}
        cloudState={cloudState}
        isSyncingNow={isSyncingNow}
        onLanguageChange={(lang) => updateResumeData((prev: ResumeData) => ({ ...prev, language: lang }))}
      />
      <SyncConflictBanner
        conflicts={syncConflicts}
        language={resumeData.language}
        isResolving={isResolvingConflict}
        onKeepLocal={handleKeepLocalConflict}
        onKeepCloud={handleKeepCloudConflict}
      />
      {isDemoMode && (
        <div
          role="status"
          data-testid="demo-mode-banner"
          className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200 text-xs shrink-0"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AppIcon icon={Info} size={14} className="shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-semibold leading-tight">
                {getTranslation(resumeData.language).demo.bannerTitle}
              </p>
              <p className="text-[11px] opacity-90 leading-snug">
                {getTranslation(resumeData.language).demo.bannerDescription}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="demo-exit-btn"
            onClick={handleExitDemoMode}
            className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-control)] border border-amber-300 dark:border-amber-700 bg-white dark:bg-gray-900 text-amber-900 dark:text-amber-100 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer shrink-0"
          >
            {getTranslation(resumeData.language).demo.exitButton}
          </button>
        </div>
      )}

      {/* Main Workspace Body based on Active Workflow Tab */}
      <div className="flex-1 flex overflow-hidden">
        {/* MODE 1: ÉDITEUR CV */}
        {workflowTab === 'editor' && (
          <div className="anim-view-enter flex-1 flex flex-col xl:flex-row h-full overflow-hidden w-full">
            <div className={`flex-1 flex flex-col overflow-y-auto p-3 sm:p-6 bg-surface-canvas dark:bg-gray-950 transition-all ${
              showLivePreviewInEditor ? 'xl:w-1/2 xl:border-r border-border-subtle dark:border-gray-800' : 'w-full'
            }`}>
              <div className={showLivePreviewInEditor ? 'w-full' : 'max-w-4xl mx-auto w-full'}>
                {/* Editor Header Bar with Compact Quick Actions and Live Preview Toggle */}
                <div className="mb-4 pb-3 border-b border-border-subtle dark:border-gray-800 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="min-w-0">
                    <h2 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
                      {resumeData.language === 'fr' ? 'Rédaction du CV' : 'CV Editor'}
                    </h2>
                    <p className="text-ink-muted dark:text-gray-400 text-xs mt-0.5">{t.subtitle}</p>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
                    <div
                      role="group"
                      aria-label={tEditHistory.groupAria}
                      data-testid="editor-history-controls"
                      className="flex items-center gap-0.5 bg-surface-subtle dark:bg-gray-850 border border-border-subtle dark:border-gray-700/80 p-0.5 rounded-[var(--radius-control)]"
                    >
                      <button
                        type="button"
                        data-testid="editor-undo-btn"
                        onClick={handleUndoEdit}
                        disabled={!canUndo}
                        title={tEditHistory.undoTitle}
                        aria-label={tEditHistory.undoAria}
                        className="btn-press inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-ink-secondary dark:text-gray-200 hover:bg-surface-card dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                      >
                        <AppIcon icon={Undo2} size={13} className="shrink-0" />
                        <span className="hidden sm:inline">{tEditHistory.undo}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="editor-redo-btn"
                        onClick={handleRedoEdit}
                        disabled={!canRedo}
                        title={tEditHistory.redoTitle}
                        aria-label={tEditHistory.redoAria}
                        className="btn-press inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-ink-secondary dark:text-gray-200 hover:bg-surface-card dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                      >
                        <AppIcon icon={Redo2} size={13} className="shrink-0" />
                        <span className="hidden sm:inline">{tEditHistory.redo}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5 bg-surface-subtle dark:bg-gray-850 border border-border-subtle dark:border-gray-700/80 p-0.5 rounded-[var(--radius-control)]">
                      <label
                        aria-label={resumeData.language === 'fr' ? 'Importer JSON' : 'Import JSON'}
                        title={resumeData.language === 'fr' ? 'Importer JSON' : 'Import JSON'}
                        className="btn-press inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-ink-secondary dark:text-gray-200 hover:bg-surface-card dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white cursor-pointer"
                      >
                        <AppIcon icon={Upload} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
                        <span className="hidden sm:inline">
                          {resumeData.language === 'fr' ? 'Importer JSON' : 'Import JSON'}
                        </span>
                        <input type="file" accept=".json" className="hidden" onChange={handleFileUpload} />
                      </label>
                      <button
                        type="button"
                        onClick={handleExport}
                        aria-label={
                          exportedRecently
                            ? resumeData.language === 'fr'
                              ? 'Exporté'
                              : 'Exported'
                            : resumeData.language === 'fr'
                            ? 'Exporter JSON'
                            : 'Export JSON'
                        }
                        title={
                          exportedRecently
                            ? resumeData.language === 'fr'
                              ? 'Exporté'
                              : 'Exported'
                            : resumeData.language === 'fr'
                            ? 'Exporter JSON'
                            : 'Export JSON'
                        }
                        className={`btn-press inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium cursor-pointer ${
                          exportedRecently
                            ? 'bg-status-success-subtle text-status-success'
                            : 'text-ink-secondary dark:text-gray-200 hover:bg-surface-card dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white'
                        }`}
                      >
                        <AppIcon
                          icon={exportedRecently ? Check : Download}
                          size={13}
                          className={
                            exportedRecently
                              ? 'text-status-success anim-check-pop shrink-0'
                              : 'text-ink-muted dark:text-gray-400 shrink-0'
                          }
                        />
                        <span className="hidden sm:inline">
                          {exportedRecently
                            ? resumeData.language === 'fr'
                              ? 'Exporté'
                              : 'Exported'
                            : resumeData.language === 'fr'
                            ? 'Exporter JSON'
                            : 'Export JSON'}
                        </span>
                      </button>
                    </div>
                    {!isSimpleMode && (
                      <button
                        type="button"
                        data-testid="editor-quick-import-btn"
                        onClick={() => setShowImportOpen(true)}
                        title={t.quickImport}
                        aria-label={t.quickImport}
                        className="btn-press hidden sm:inline-flex items-center gap-1.5 text-xs bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 px-2.5 py-1.5 rounded-[var(--radius-control)] font-medium border border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white cursor-pointer"
                      >
                        <AppIcon icon={FileUp} size={13} className="text-accent shrink-0" />
                        <span>{t.quickImport}</span>
                      </button>
                    )}

                    {/* Wide Screen Side-by-Side Toggle Button */}
                    <button
                      type="button"
                      onClick={() => setShowLivePreviewInEditor(prev => !prev)}
                      aria-pressed={showLivePreviewInEditor}
                      className={`btn-press hidden xl:inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-[var(--radius-control)] font-medium border cursor-pointer ${
                        showLivePreviewInEditor
                          ? 'bg-accent-subtle text-accent border-accent-border'
                          : 'bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800'
                      }`}
                      title={showLivePreviewInEditor ? 'Masquer l’aperçu PDF latéral' : 'Afficher l’aperçu PDF en direct côte-à-côte'}
                    >
                      <AppIcon icon={Columns} size={13} className="shrink-0" />
                      <span>{showLivePreviewInEditor ? (resumeData.language === 'fr' ? 'Pleine largeur' : 'Full width') : (resumeData.language === 'fr' ? 'Aperçu côte-à-côte' : 'Split preview')}</span>
                    </button>
                  </div>
                </div>

                <ResumeForm 
                  data={resumeData} 
                  onChange={updateResumeData} 
                  missingKeywords={atsResult.missingKeywords} 
                  activeVersion={activeVersion}
                  setActiveVersion={setActiveVersion}
                  onOpenVersions={() => setShowVersionModal(true)}
                  requestedSection={requestedEditorSection}
                  onNavigateWorkflow={handleSelectWorkflowTab}
                  uiMode={uiMode}
                  isDemoMode={isDemoMode}
                  onEnterDemoMode={handleEnterDemoMode}
                  onExitDemoMode={handleExitDemoMode}
                />
              </div>
            </div>

            {/* Optional Live Side Preview in Editor on Wide Screens */}
            {showLivePreviewInEditor && (
              <div className="anim-view-enter hidden xl:flex xl:w-1/2 h-full overflow-hidden flex-col">
                {renderPdfStudio(true)}
              </div>
            )}
          </div>
        )}

        {/* MODE 2: MATCHING ATS & OFFRE D'EMPLOI */}
        {workflowTab === 'ats' && (
          <div className="anim-view-enter flex-1 flex flex-col lg:flex-row h-full overflow-hidden w-full">
            <div className="w-full lg:w-1/2 flex flex-col border-r border-border-subtle dark:border-gray-800 h-full overflow-y-auto bg-surface-canvas dark:bg-gray-950 p-3 sm:p-6">
              <div className="mb-5 pb-3.5 border-b border-border-subtle dark:border-gray-800">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-section-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
                    <AppIcon icon={Target} size={17} className="text-accent shrink-0" />
                    <span>{resumeData.language === 'fr' ? 'Atelier d’Optimisation ATS' : 'ATS Optimization Studio'}</span>
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-subtle text-accent border border-accent-border">
                    Score : {atsResult.matchScore}%
                  </span>
                </div>
                <p className="text-xs text-ink-muted dark:text-gray-400 mt-1">
                  {resumeData.language === 'fr'
                    ? "Collez la description de l'offre ciblée pour extraire les mots-clés décisifs et aligner votre CV en temps réel."
                    : "Paste the targeted job description to extract decisive keywords and align your resume in real time."}
                </p>
              </div>

              <OptimizationDashboard 
                data={resumeData} 
                onChange={updateResumeData} 
                result={atsResult} 
                setAiKeywords={setAiKeywords}
                selectedApplication={selectedApplication}
                onNavigateWorkflow={handleSelectWorkflowTab}
                onOpenSettings={() => setShowSettings(true)}
                uiMode={uiMode}
              />
            </div>

            {/* Live Side PDF Preview in ATS Studio */}
            <div className="hidden lg:flex lg:w-1/2 h-full overflow-hidden flex-col">
              {renderPdfStudio(true)}
            </div>
          </div>
        )}

        {/* MODE 3: APERÇU & EXPORT PLEIN ÉCRAN */}
        {workflowTab === 'preview' && (
          <div className="anim-view-enter flex-1 flex flex-col h-full overflow-hidden w-full">
            {renderPdfStudio(false)}
          </div>
        )}

        {/* MODE 4: SUIVI DES CANDIDATURES (TRACKER) */}
        {workflowTab === 'tracker' && (
          <div className="anim-view-enter flex-1 overflow-y-auto p-3 sm:p-6 bg-surface-canvas dark:bg-gray-950 h-full w-full">
            {selectedApplication ? (
              <div key="tracker-detail" className="anim-view-enter">
              <ApplicationDetail 
                application={selectedApplication} 
                activeResumeData={resumeData}
                onBack={() => setSelectedApplication(null)}
                onOpenSettings={() => setShowSettings(true)}
                onUpdate={handleUpdateApplication}
                language={resumeData.language}
                uiMode={uiMode}
              />
              </div>
            ) : (
              <div key="tracker-list" className="anim-view-enter">
              <ApplicationTracker 
                activeResumeData={resumeData} 
                onSelectApplication={setSelectedApplication} 
                language={resumeData.language}
                uiMode={uiMode}
                onNavigateToEditor={() => setWorkflowTab('editor')}
                onNavigateToAts={() => setWorkflowTab('ats')}
              />
              </div>
            )}
          </div>
        )}
      </div>

      <AppMobileNav
        language={resumeData.language}
        workflowTab={workflowTab}
        onSelectWorkflowTab={handleSelectWorkflowTab}
        atsResult={atsResult}
      />
      {/* Floating AI Chat Assistant */}
      <AIChatWidget
        resumeData={resumeData}
        selectedApplication={selectedApplication}
        atsResult={atsResult}
        onUpdateResumeData={(nextResume) => {
          updateResumeData(nextResume);
          setDebouncedResumeData(nextResume);
        }}
        onUpdateApplication={handleUpdateApplication}
        onOpenSettings={() => setShowSettings(true)}
        uiMode={uiMode}
      />

      {/* Modals */}
      <AppModals
        language={resumeData.language}
        resumeData={resumeData}
        showImportOpen={showImportOpen}
        onCloseImport={() => setShowImportOpen(false)}
        onApplyImportedResume={handleApplyImportedResume}
        showSettings={showSettings}
        onCloseSettings={() => setShowSettings(false)}
        showVersionModal={showVersionModal}
        onCloseVersionModal={() => setShowVersionModal(false)}
        onLoadVersion={handleLoadVersion}
        activeVersion={activeVersion}
        setActiveVersion={setActiveVersion}
        onNavigateWorkflow={handleSelectWorkflowTab}
        upgradeModalOpen={upgradeModalOpen}
        closeUpgradeModal={closeUpgradeModal}
        upgradeModalFeature={upgradeModalFeature}
        upgradeModalMessage={upgradeModalMessage}
        isAdmin={isAdmin}
        showAdminModal={showAdminModal}
        onCloseAdminModal={() => setShowAdminModal(false)}
        isDemoMode={isDemoMode}
        onEnterDemoMode={handleEnterDemoMode}
        onExitDemoMode={handleExitDemoMode}
      />
    </div>
    <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={resumeData.language} />
    </ToastContext.Provider>
  );
}

/**
 * Entry component. When the URL carries `?share=<token>`, the app renders the standalone
 * read-only public share page and completely bypasses auth / health-check / sync flows.
 */
function App(props: AppProps) {
  const shareToken =
    typeof window !== 'undefined'
      ? extractShareTokenFromSearch(window.location.search)
      : null;
  if (shareToken !== null) {
    return <PublicSharedResumePage token={shareToken} />;
  }
  return <MainApp {...props} />;
}

export default App;
