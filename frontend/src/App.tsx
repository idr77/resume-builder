import React, { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import { initialResumeState, type ResumeData } from './types/resume';
import ResumeForm from './components/Form/ResumeForm';
import ImportModal from './components/Form/ImportModal';
import { getTranslation } from './i18n/translations';
import SettingsModal from './components/Form/SettingsModal';
import OptimizationDashboard from './components/Preview/OptimizationDashboard';
import { analyzeResumeMatch } from './utils/atsOptimizer';
import { translateResumeWithGemini } from './utils/geminiApiService';
import { compressImage } from './utils/imageCompressor';
import { Check, Settings, Languages, Loader2, Sun, Moon, Cloud, LogOut, Target, FolderOpen, Columns, ChevronDown, Lock, Upload, Download, FileUp, Crown, Shield, Eye } from 'lucide-react';
import { useEntitlements } from './components/Billing/EntitlementsContext';
import { UpgradeModal } from './components/Billing/UpgradeModal';
import { AdminDashboardModal } from './components/Billing/AdminDashboardModal';
import { BillingApiError } from './types/billing';
import { AppIcon, NavIcon, type WorkflowNavTab } from './components/Common/AppIcon';
import { ToastContainer } from './components/Common/Toast';
import { ToastContext } from './components/Common/ToastContext';
import { useToastQueue } from './utils/toastQueue';
import { useTemporaryFlag } from './utils/useAnimatedPresence';

const PdfStudio = lazy(() => import('./components/Preview/PdfStudio'));
import VersionManager from './components/Form/VersionManager';
import ApplicationTracker from './components/Tracker/ApplicationTracker';
import ApplicationDetail from './components/Tracker/ApplicationDetail';
import CloudLoginPage from './components/Auth/CloudLoginPage';
import AIChatWidget from './components/Chat/AIChatWidget';
import type { JobApplication } from './types/tracker';
import { apiService } from './utils/apiService';
import {
  UI_MODE_CHANGED_EVENT,
  UI_MODE_STORAGE_KEY,
  getUiMode,
  setUiMode,
  type UiMode,
} from './utils/uiMode';

/**
 * Détermine l'onglet d'aperçu PDF à afficher lors d'un changement d'onglet de workflow.
 * À l'ouverture de l'onglet Matching ATS, l'aperçu de droite est positionné par défaut sur Mon CV.
 */
export function resolvePreviewTabOnWorkflowChange(
  currentWorkflowTab: WorkflowNavTab,
  nextWorkflowTab: WorkflowNavTab,
  currentPreviewTab: 'cv' | 'cl'
): 'cv' | 'cl' {
  if (nextWorkflowTab === 'ats' && currentWorkflowTab !== 'ats') {
    return 'cv';
  }
  return currentPreviewTab;
}

/**
 * Extrait un éventuel jeton de réinitialisation de mot de passe depuis la query string (`?resetToken=...`).
 */
export function extractResetTokenFromSearch(search: string): string {
  if (!search) return '';
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    return (params.get('resetToken') || '').trim();
  } catch {
    return '';
  }
}

// Heuristic to extract target company from Job Description
export const extractTargetCompany = (jdText: string): string => {
  if (!jdText) return '';
  const lines = jdText.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return '';

  const prefixRegex = /^(company|entreprise|société|employeur|client)\s*:\s*(.+)$/i;
  for (const line of lines.slice(0, 8)) {
    const match = line.match(prefixRegex);
    if (match && match[2]) {
      return match[2].trim();
    }
  }

  // Fallback: look for "at [Company]" or "chez [Company]"
  const atRegex = /\b(at|chez)\s+([A-Z][a-zA-Z0-9_\s\-]{1,20})\b/;
  const match = jdText.match(atRegex);
  if (match && match[2]) {
    const company = match[2].trim();
    const commonWords = ['la', 'le', 'une', 'un', 'des', 'les', 'this', 'the', 'my', 'our', 'new'];
    if (!commonWords.includes(company.toLowerCase())) {
      return company;
    }
  }

  return '';
};

export interface AppProps {
  initialCloudState?: 'checking' | 'online' | 'offline';
  initialWorkflowTab?: WorkflowNavTab;
}

function App({
  initialCloudState = 'checking',
  initialWorkflowTab = 'editor',
}: AppProps) {
  const [resumeData, setResumeData] = useState<ResumeData>(initialResumeState);
  const [debouncedResumeData, setDebouncedResumeData] = useState<ResumeData>(initialResumeState);
  const [activeVersion, setActiveVersion] = useState<{ id: string; name: string; isLocked?: boolean } | null>(null);
  const [cvSaveStatus, setCvSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const lastSavedDataRef = useRef<string>('');
  const lastActiveVersionIdRef = useRef<string>('');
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
  const [cloudState, setCloudState] = useState<'checking' | 'online' | 'offline'>(initialCloudState);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => apiService.isLoggedIn());
  const [offlineBypass, setOfflineBypass] = useState<boolean>(false);
  const [pendingResetToken, setPendingResetToken] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return extractResetTokenFromSearch(window.location.search);
    }
    return '';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('app_theme') as 'light' | 'dark') || 'light';
  });
  const [exportedRecently, triggerExportedRecently] = useTemporaryFlag(2000);
  const { toasts, pushToast, dismissToast, clearToasts } = useToastQueue();
  const toastContextValue = useMemo(
    () => ({ pushToast, dismissToast, clearToasts }),
    [pushToast, dismissToast, clearToasts]
  );

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('app_theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleAuthChanged = () => {
      setIsLoggedIn(apiService.isLoggedIn());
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
  }, []);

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

  // Load the latest resume version on mount or auth change (either from Postgres cloud DB or local localStorage fallback)
  useEffect(() => {
    const initializeData = async () => {
      const defaultVersionId = localStorage.getItem('ats_default_cv_version_id');

      // 1. Check Spring Boot Backend Cloud status
      try {
        const online = await apiService.checkHealth();
        if (online) {
          setCloudState('online');
          if (apiService.isLoggedIn()) {
            let cloudVersions = await apiService.fetchVersions();

            // If cloud account has no versions yet, check if localStorage has non-default CVs to migrate automatically
            if (cloudVersions.length === 0) {
              const localHistoryStr = localStorage.getItem('ats_resumes_history');
              if (localHistoryStr) {
                try {
                  const localHistory = JSON.parse(localHistoryStr) as any[];
                  const nonPlaceholder = localHistory.filter(
                    v => v?.data?.personalInfo?.fullName && v.data.personalInfo.fullName !== 'Jane Doe'
                  );
                  if (nonPlaceholder.length > 0) {
                    await apiService.syncVersions(nonPlaceholder);
                    cloudVersions = await apiService.fetchVersions();
                  }
                } catch (e) {
                  console.warn('Could not auto-migrate local history:', e);
                }
              }
            }

            if (cloudVersions.length > 0) {
              let matchedVersion = cloudVersions[0];
              if (defaultVersionId) {
                const found = cloudVersions.find(v => v.id === defaultVersionId);
                if (found) {
                  matchedVersion = found;
                }
              }
              setResumeData(matchedVersion.data);
              setDebouncedResumeData(matchedVersion.data);
              lastSavedDataRef.current = JSON.stringify(matchedVersion.data);
              lastActiveVersionIdRef.current = matchedVersion.id;
              setActiveVersion({ id: matchedVersion.id, name: matchedVersion.name, isLocked: matchedVersion.isLocked });
              window.dispatchEvent(new Event('ats_resumes_history_changed'));
              return;
            } else {
              // Initialize first version in Cloud
              const initialName = resumeData.language === 'fr' ? 'Version Initiale' : 'Initial Version';
              const saved = await apiService.saveVersion(initialName, initialResumeState, false);
              setResumeData(saved.data);
              setDebouncedResumeData(saved.data);
              lastSavedDataRef.current = JSON.stringify(saved.data);
              lastActiveVersionIdRef.current = saved.id;
              setActiveVersion({ id: saved.id, name: saved.name, isLocked: saved.isLocked });
              window.dispatchEvent(new Event('ats_resumes_history_changed'));
              return;
            }
          } else {
            // Cloud is online, user is not logged in -> CloudLoginPage will be displayed unless offlineBypass is true
            setIsLoggedIn(false);
            if (!offlineBypass) {
              return;
            }
          }
        } else {
          setCloudState('offline');
        }
      } catch (err) {
        console.warn("Failed to load cloud CV data on mount, attempting local storage check", err);
        setIsLoggedIn(apiService.isLoggedIn());
      }

      // 2. Fallback: Load the default or latest version from local localStorage history if present
      try {
        const localHistoryStr = localStorage.getItem('ats_resumes_history');
        if (localHistoryStr) {
          const localHistory = JSON.parse(localHistoryStr) as any[];
          if (localHistory.length > 0) {
            let matchedVersion = localHistory[0];
            if (defaultVersionId) {
              const found = localHistory.find(v => v.id === defaultVersionId);
              if (found) {
                matchedVersion = found;
              }
            }
            setResumeData(matchedVersion.data);
            setDebouncedResumeData(matchedVersion.data);
            lastSavedDataRef.current = JSON.stringify(matchedVersion.data);
            lastActiveVersionIdRef.current = matchedVersion.id;
            setActiveVersion({ id: matchedVersion.id, name: matchedVersion.name, isLocked: matchedVersion.isLocked });
            return;
          }
        }
      } catch (err) {
        console.error("Failed to parse local resume history on mount", err);
      }

      // Default fallback
      lastSavedDataRef.current = JSON.stringify(initialResumeState);
      lastActiveVersionIdRef.current = 'initial';
      setActiveVersion({ id: 'initial', name: resumeData.language === 'fr' ? 'Version Initiale' : 'Initial Version', isLocked: false });
    };
    initializeData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, offlineBypass]);

  // Auto-save CV to active version
  useEffect(() => {
    if (!activeVersion) return;
    
    // Check if the data is actually different from initialResumeState before writing
    if (JSON.stringify(debouncedResumeData) === JSON.stringify(initialResumeState)) return;

    // If activeVersion ID changed, it means we loaded a new version or branched.
    // Update refs and skip auto-save to prevent double saves/branching.
    if (activeVersion.id !== lastActiveVersionIdRef.current) {
      lastActiveVersionIdRef.current = activeVersion.id;
      lastSavedDataRef.current = JSON.stringify(debouncedResumeData);
      return;
    }

    // If data hasn't changed since last save/load, do nothing
    if (JSON.stringify(debouncedResumeData) === lastSavedDataRef.current) return;

    const saveActive = async () => {
      setCvSaveStatus('saving');

      // If version is locked, save active as a new unlocked version instead of overwriting!
      if (activeVersion.isLocked) {
        const nextId = Date.now().toString();
        const companyName = extractTargetCompany(resumeData.targetJobDescription || '');
        const suffix = companyName || (resumeData.language === 'fr' ? 'Personnalisé' : 'Custom');
        const nextName = `${activeVersion.name} (${suffix})`;
        
        try {
          const online = await apiService.checkHealth();
          if (online && apiService.isLoggedIn()) {
            const saved = await apiService.saveVersion(nextName, debouncedResumeData, false);
            lastActiveVersionIdRef.current = saved.id;
            lastSavedDataRef.current = JSON.stringify(debouncedResumeData);
            setActiveVersion({ id: saved.id, name: saved.name, isLocked: false });
            setCvSaveStatus('saved');
            window.dispatchEvent(new Event('ats_resumes_history_changed'));
            pushToast({
              variant: 'info',
              message: resumeData.language === 'fr'
                ? `Nouvelle branche « ${saved.name} » créée`
                : `New branch "${saved.name}" created`,
              description: resumeData.language === 'fr'
                ? 'La version verrouillée d’origine reste intacte.'
                : 'The original locked version remains untouched.',
            });
          } else {
            const stored = localStorage.getItem('ats_resumes_history');
            const history = stored ? JSON.parse(stored) as any[] : [];
            
            const newVersion = {
              id: nextId,
              name: nextName,
              updatedAt: new Date().toLocaleDateString(resumeData.language === 'fr' ? 'fr-FR' : 'en-US', { hour: '2-digit', minute: '2-digit' }),
              data: debouncedResumeData,
              isLocked: false
            };
            
            const updated = [newVersion, ...history];
            localStorage.setItem('ats_resumes_history', JSON.stringify(updated));
            lastActiveVersionIdRef.current = nextId;
            lastSavedDataRef.current = JSON.stringify(debouncedResumeData);
            setActiveVersion({ id: nextId, name: nextName, isLocked: false });
            setCvSaveStatus('saved');
            // Force a reload of versions list in VersionManager component
            window.dispatchEvent(new Event('ats_resumes_history_changed'));
            pushToast({
              variant: 'info',
              message: resumeData.language === 'fr'
                ? `Nouvelle branche « ${nextName} » créée`
                : `New branch "${nextName}" created`,
              description: resumeData.language === 'fr'
                ? 'La version verrouillée d’origine reste intacte.'
                : 'The original locked version remains untouched.',
            });
          }
        } catch (err) {
          console.error("Auto-branch save failed", err);
          setCvSaveStatus('error');
        }
        setTimeout(() => setCvSaveStatus(prev => prev === 'saved' ? 'idle' : prev), 3000);
        return;
      }

      try {
        const online = await apiService.checkHealth();
        if (online && apiService.isLoggedIn()) {
          const saved = await apiService.saveVersion(activeVersion.name, debouncedResumeData, activeVersion.isLocked);
          lastActiveVersionIdRef.current = saved.id;
          lastSavedDataRef.current = JSON.stringify(debouncedResumeData);
          if (activeVersion.id !== saved.id) {
            setActiveVersion({ id: saved.id, name: saved.name, isLocked: saved.isLocked });
          }
          setCvSaveStatus('saved');
          window.dispatchEvent(new Event('ats_resumes_history_changed'));
        } else {
          // Local storage overwrite
          const stored = localStorage.getItem('ats_resumes_history');
          if (stored) {
            const history = JSON.parse(stored) as any[];
            const updated = history.map((v: any) => {
              if (v.id === activeVersion.id) {
                return { 
                  ...v, 
                  data: debouncedResumeData,
                  updatedAt: new Date().toLocaleDateString(resumeData.language === 'fr' ? 'fr-FR' : 'en-US', { hour: '2-digit', minute: '2-digit' })
                };
              }
              return v;
            });
            localStorage.setItem('ats_resumes_history', JSON.stringify(updated));
            lastSavedDataRef.current = JSON.stringify(debouncedResumeData);
            setCvSaveStatus('saved');
          }
        }
      } catch (err) {
        console.error("Auto-save failed", err);
        setCvSaveStatus('error');
      }
      setTimeout(() => setCvSaveStatus(prev => prev === 'saved' ? 'idle' : prev), 3000);
    };

    saveActive();
  }, [debouncedResumeData, activeVersion]);

  // Debounce resumeData changes for heavy PDF generation to prevent input lag
  useEffect(() => {
    setIsGeneratingPreview(true);
    const timer = setTimeout(() => {
      setDebouncedResumeData(resumeData);
      setIsGeneratingPreview(false);
    }, 1000);
    return () => clearTimeout(timer);
  }, [resumeData]);

  const atsResult = useMemo(() => analyzeResumeMatch(resumeData, aiKeywords), [resumeData, aiKeywords]);

  const handleImport = async (text: string) => {
    const isFr = resumeData.language === 'fr';
    if (!text.trim()) {
      pushToast({
        variant: 'warning',
        message: isFr ? 'Aucun texte à importer' : 'No text to import',
      });
      return;
    }

    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object' && parsed.personalInfo) {
        // Automatically compress photoUrl if it's a large Base64 string in the imported JSON CV
        let photoUrl = parsed.personalInfo.photoUrl;
        if (photoUrl && photoUrl.startsWith('data:image/') && photoUrl.length > 70000) {
          try {
            console.log("Compressing large base64 photoUrl from imported JSON CV...");
            photoUrl = await compressImage(photoUrl);
          } catch (err) {
            console.error("Failed to compress imported photoUrl:", err);
          }
        }

        const nextData: ResumeData = {
          ...resumeData,
          ...parsed,
          personalInfo: {
            ...parsed.personalInfo,
            photoUrl: photoUrl
          },
          language: resumeData.language
        };
        setResumeData(nextData);
        setDebouncedResumeData(nextData);
        pushToast({
          variant: 'success',
          message: isFr ? 'CV JSON importé avec succès' : 'JSON CV imported successfully',
          description: isFr
            ? 'Vérifiez vos rubriques ou lancez un matching ATS.'
            : 'Review your sections or run ATS matching.',
          action: {
            label: isFr ? 'Matching ATS' : 'ATS Matching',
            onClick: () => handleSelectWorkflowTab('ats'),
          },
        });
        return;
      }
    } catch (e) {
      // Not JSON, fallback to existing naive heuristic
    }

    // MVP Heuristic: Extract first line as Name, look for emails, and set rest as summary.
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) return;
    
    let fullName = lines[0] || resumeData.personalInfo.fullName;
    let email = resumeData.personalInfo.email;
    let summaryParts = [];
    
    // Simple email regex test
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    
    for (let i = 1; i < lines.length; i++) {
        if (emailRegex.test(lines[i])) {
            email = lines[i];
        } else {
            summaryParts.push(lines[i]);
        }
    }

    setResumeData({
      ...resumeData,
      personalInfo: { ...resumeData.personalInfo, fullName, email },
      summary: summaryParts.join('\n') || resumeData.summary
    });
    pushToast({
      variant: 'success',
      message: isFr ? 'CV importé avec succès' : 'CV imported successfully',
      description: isFr
        ? 'Complétez les sections puis testez le matching ATS.'
        : 'Complete your sections and test ATS matching.',
      action: {
        label: isFr ? 'Matching ATS' : 'ATS Matching',
        onClick: () => handleSelectWorkflowTab('ats'),
      },
    });
  };

  const handleExport = () => {
    const isFr = resumeData.language === 'fr';
    // Remove the targetJobDescription from export to keep it strictly resume content
    const { targetJobDescription, ...exportData } = resumeData;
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
  const tUiMode = getTranslation(resumeData.language).uiMode;
  const isSimpleMode = uiMode === 'simple';

  const handleTranslate = async (targetLang: 'en' | 'fr') => {
    const isFr = resumeData.language === 'fr';
    if (!canUseFeature('translate_cv')) {
      openUpgradeModal('translate_cv');
      return;
    }
    const online = await apiService.checkHealth();
    const isCloudConnected = online && apiService.isLoggedIn();
    const apiKey = localStorage.getItem('gemini_api_key');

    if (!apiKey && !isCloudConnected) {
      pushToast({
        variant: 'warning',
        message: isFr
          ? 'Clé API Gemini requise pour traduire le CV'
          : 'Gemini API key required to translate CV',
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
      const { targetJobDescription, ...dataToTranslate } = resumeData;
      let translatedJson = '';

      if (isCloudConnected) {
        // Secure call proxied through AI Gateway
        const systemInstruction = `You are a professional resume translation assistant. Translate the following CV JSON structure into ${targetLang === 'en' ? 'English' : 'French'}. Preserve all JSON keys exactly and output ONLY valid JSON without any wrapper markdown.`;
        const userPrompt = JSON.stringify(dataToTranslate);
        
        translatedJson = await apiService.proxyLlm(
          systemInstruction,
          userPrompt,
          'GEMINI',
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
      
      setResumeData({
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
    } catch (e: any) {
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
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        handleImport(text);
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

  if (cloudState === 'online' && ((!isLoggedIn && !offlineBypass) || Boolean(pendingResetToken))) {
    return (
      <CloudLoginPage
        language={resumeData.language}
        onLanguageChange={(lang) => setResumeData({ ...resumeData, language: lang })}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
        onLoginSuccess={() => {
          handleClearResetToken();
          setIsLoggedIn(true);
        }}
        onContinueOffline={() => {
          handleClearResetToken();
          setOfflineBypass(true);
        }}
        initialResetToken={pendingResetToken}
        onClearResetToken={handleClearResetToken}
      />
    );
  }

  const workflowNavItems: Array<{
    id: WorkflowNavTab;
    desktopLabel: string;
    mobileLabel: string;
    showScoreBadge?: boolean;
  }> = [
    {
      id: 'editor',
      desktopLabel: resumeData.language === 'fr' ? 'Éditeur CV' : 'CV Editor',
      mobileLabel: resumeData.language === 'fr' ? 'Éditeur' : 'Editor',
    },
    {
      id: 'ats',
      desktopLabel: resumeData.language === 'fr' ? 'Matching ATS' : 'ATS Matching',
      mobileLabel: 'ATS',
      showScoreBadge: true,
    },
    {
      id: 'preview',
      desktopLabel: resumeData.language === 'fr' ? 'Aperçu & Export' : 'Preview & Export',
      mobileLabel: resumeData.language === 'fr' ? 'Aperçu' : 'Preview',
    },
    {
      id: 'tracker',
      desktopLabel: resumeData.language === 'fr' ? 'Candidatures' : 'Tracker',
      mobileLabel: resumeData.language === 'fr' ? 'Candidatures' : 'Tracker',
    },
  ];

  const handleSelectWorkflowTab = (nextTab: WorkflowNavTab) => {
    setPreviewTab((prev) => resolvePreviewTabOnWorkflowChange(workflowTab, nextTab, prev));
    setWorkflowTab(nextTab);
  };

  const handleGoToCoverLetterEditor = () => {
    setRequestedEditorSection({ section: 'coverLetter', nonce: Date.now() });
    setWorkflowTab('editor');
  };

  const renderPdfStudio = (compactHeader = false) => (
    <Suspense
      fallback={
        <div className="flex-1 flex flex-col items-center justify-center bg-surface-subtle dark:bg-gray-950 text-ink-muted dark:text-gray-400 gap-2.5 p-6">
          <AppIcon icon={Loader2} size={22} className="animate-spin text-accent" />
          <span className="text-xs font-medium">
            {resumeData.language === 'fr' ? 'Chargement du studio PDF...' : 'Loading PDF studio...'}
          </span>
        </div>
      }
    >
      <PdfStudio
        resumeData={resumeData}
        debouncedResumeData={debouncedResumeData}
        onUpdateResumeData={setResumeData}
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
    </Suspense>
  );

  return (
    <ToastContext.Provider value={toastContextValue}>
    <div
      data-ui-mode={uiMode}
      className="flex flex-col h-[100dvh] bg-surface-canvas dark:bg-gray-950 text-ink-primary dark:text-gray-100 font-sans overflow-hidden transition-colors duration-[var(--duration-base)]"
    >
      {/* Top Main Navigation Bar */}
      <header className="px-3 sm:px-5 h-14 border-b border-border-subtle dark:border-gray-800 flex justify-between items-center gap-2 bg-surface-card dark:bg-gray-900 text-ink-primary dark:text-gray-100 z-20 shrink-0">
        {/* Left: Brand Logo & Version Trigger */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <h1 className="text-sm sm:text-[15px] font-semibold tracking-tight flex items-center gap-1.5 shrink-0 select-none">
            <span className="text-accent font-bold">ATS</span>
            <span className="hidden xl:inline text-ink-primary dark:text-gray-100">ResumeBuilder</span>
          </h1>

          <div className="h-4 w-px bg-border-subtle dark:bg-gray-800 hidden xl:block shrink-0" />

          {/* Version Trigger Button */}
          <button
            type="button"
            onClick={() => setShowVersionModal(true)}
            className="btn-press flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-control)] text-xs font-medium bg-surface-subtle dark:bg-gray-800 hover:bg-surface-muted/70 dark:hover:bg-gray-750 text-ink-secondary dark:text-gray-200 border border-border-subtle dark:border-gray-700/80 cursor-pointer min-w-0"
            title={resumeData.language === 'fr' ? 'Gérer les versions de CV' : 'Manage CV versions'}
          >
            <AppIcon icon={FolderOpen} size={14} className="text-accent shrink-0" />
            <span className="max-w-[90px] sm:max-w-[130px] xl:max-w-[160px] truncate font-medium text-ink-primary dark:text-gray-100">
              {activeVersion?.name || (resumeData.language === 'fr' ? 'CV actif' : 'Active CV')}
            </span>
            {activeVersion?.isLocked && (
              <AppIcon
                icon={Lock}
                size={12}
                className="text-ink-muted dark:text-gray-400 shrink-0"
                aria-label={resumeData.language === 'fr' ? 'Version verrouillée' : 'Locked version'}
              />
            )}
            <AppIcon icon={ChevronDown} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
          </button>
        </div>

        {/* Center: Desktop Segmented Control Workflow Modes */}
        <nav
          aria-label={resumeData.language === 'fr' ? 'Navigation principale' : 'Main navigation'}
          className="hidden md:flex items-center bg-surface-subtle dark:bg-gray-850 p-1 rounded-xl border border-border-subtle dark:border-gray-800 gap-0.5 text-xs shrink-0"
        >
          {workflowNavItems.map((item) => {
            const isActive = workflowTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                title={item.desktopLabel}
                onClick={() => handleSelectWorkflowTab(item.id)}
                className={`btn-press flex items-center gap-1.5 px-2 lg:px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  isActive
                    ? 'bg-surface-card dark:bg-gray-800 text-accent shadow-[var(--shadow-card)] ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-card/60 dark:hover:bg-gray-800/50'
                }`}
              >
                <NavIcon tab={item.id} active={isActive} size={15} className="shrink-0" />
                <span className="hidden xl:inline">{item.desktopLabel}</span>
                {item.showScoreBadge && atsResult.targetKeywords.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-semibold transition-colors duration-[var(--duration-fast)] ${
                      isActive
                        ? 'bg-accent-subtle text-accent'
                        : 'bg-surface-muted/80 dark:bg-gray-800 text-ink-secondary dark:text-gray-300'
                    }`}
                  >
                    {atsResult.matchScore}%
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Utility Controls (Admin, Plan Badge, UI Mode, AI Translate, Theme, Settings, Cloud, UI Language) */}
        <div className="flex items-center gap-1 sm:gap-1.5 text-xs font-medium shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdminModal(true)}
              className="btn-press inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-control)] text-[11px] font-semibold border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
              title={resumeData.language === 'fr' ? 'Ouvrir le Centre d’Administration' : 'Open Admin Control Center'}
            >
              <AppIcon icon={Shield} size={12} />
              <span className="hidden xl:inline">Admin</span>
            </button>
          )}
          {adminSimulateFree && (
            <button
              type="button"
              onClick={() => setAdminSimulateFree(false)}
              className="btn-press inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-control)] text-[11px] font-semibold border border-amber-300 dark:border-amber-700 bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-900/70 cursor-pointer"
              title={resumeData.language === 'fr' ? 'Quitter l’aperçu Gratuit' : 'Exit Free preview'}
            >
              <AppIcon icon={Eye} size={12} />
              <span>{resumeData.language === 'fr' ? 'Aperçu Free ✕' : 'Free Preview ✕'}</span>
            </button>
          )}
          {freemiumEnabled && (
            <button
              type="button"
              onClick={() => openUpgradeModal(null)}
              className={`btn-press hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-control)] text-[11px] font-semibold border cursor-pointer ${
                isPro
                  ? 'bg-accent-subtle dark:bg-indigo-950/60 text-accent dark:text-indigo-300 border-accent-border dark:border-indigo-800/80'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80 hover:bg-amber-100 dark:hover:bg-amber-900/60'
              }`}
              title={
                isPro
                  ? resumeData.language === 'fr'
                    ? 'Plan Pro actif'
                    : 'Pro plan active'
                  : resumeData.language === 'fr'
                    ? 'Passer à ResumeBuilder Pro'
                    : 'Upgrade to ResumeBuilder Pro'
              }
            >
              <AppIcon icon={Crown} size={12} />
              <span>{isPro ? 'Pro' : resumeData.language === 'fr' ? 'Passer Pro' : 'Go Pro'}</span>
            </button>
          )}
          {/* UI Mode Switcher (Simple / Advanced) */}
          <div
            className="hidden sm:flex gap-0.5 bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700/80 p-0.5 rounded-[var(--radius-control)] text-[11px]"
            role="group"
            data-testid="ui-mode-selector"
            data-ui-mode={uiMode}
            aria-label={tUiMode.label}
          >
            <button
              type="button"
              data-testid="ui-mode-simple"
              aria-pressed={uiMode === 'simple'}
              title={tUiMode.simpleTitle}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                uiMode === 'simple'
                  ? 'bg-surface-card dark:bg-gray-700 text-accent dark:text-indigo-300 font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
              onClick={() => handleChangeUiMode('simple')}
            >
              {tUiMode.simple}
            </button>
            <button
              type="button"
              data-testid="ui-mode-advanced"
              aria-pressed={uiMode === 'advanced'}
              title={tUiMode.advancedTitle}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                uiMode === 'advanced'
                  ? 'bg-surface-card dark:bg-gray-700 text-accent dark:text-indigo-300 font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
              onClick={() => handleChangeUiMode('advanced')}
            >
              {tUiMode.advanced}
            </button>
          </div>

          {(!isSimpleMode || isTranslating) && (
            <>
              <div className="h-4 w-px bg-border-subtle dark:bg-gray-800 hidden xl:block mx-0.5" />
              {isTranslating ? (
                <span className="anim-section-enter hidden xl:flex items-center gap-1.5 text-accent bg-accent-subtle border border-accent-border px-2.5 py-1 rounded-[var(--radius-control)] text-xs">
                  <AppIcon icon={Loader2} size={13} className="animate-spin shrink-0" />
                  <span className="hidden 2xl:inline">{t.translating}</span>
                </span>
              ) : (
                <div
                  data-testid="header-ai-translate"
                  className="hidden xl:flex items-center gap-0.5 bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700/80 p-0.5 rounded-[var(--radius-control)]"
                  title={t.translateResume}
                >
                  <span className="text-ink-muted dark:text-gray-400 px-1.5 flex items-center text-[11px]">
                    <AppIcon icon={Languages} size={13} className="2xl:mr-1 shrink-0" />
                    <span className="hidden 2xl:inline">{t.translateResume}</span>
                  </span>
                  <button
                    type="button"
                    className="px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors duration-[var(--duration-fast)] hover:bg-surface-card dark:hover:bg-gray-700 text-ink-secondary dark:text-gray-300 hover:text-ink-primary dark:hover:text-white cursor-pointer"
                    onClick={() => handleTranslate('en')}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    className="px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors duration-[var(--duration-fast)] hover:bg-surface-card dark:hover:bg-gray-700 text-ink-secondary dark:text-gray-300 hover:text-ink-primary dark:hover:text-white cursor-pointer"
                    onClick={() => handleTranslate('fr')}
                  >
                    FR
                  </button>
                </div>
              )}
            </>
          )}

          <div className="h-4 w-px bg-border-subtle dark:bg-gray-800 hidden sm:block mx-0.5" />

          <button
            type="button"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            className="btn-press h-8 w-8 flex items-center justify-center rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
            title={resumeData.language === 'fr' ? 'Changer de thème' : 'Switch Theme'}
            aria-label={resumeData.language === 'fr' ? 'Changer de thème' : 'Switch Theme'}
          >
            <AppIcon icon={theme === 'light' ? Moon : Sun} size={16} />
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="btn-press h-8 w-8 flex items-center justify-center rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
            title={resumeData.language === 'fr' ? 'Paramètres' : 'Settings'}
            aria-label={resumeData.language === 'fr' ? 'Paramètres' : 'Settings'}
          >
            <AppIcon icon={Settings} size={16} />
          </button>

          {cloudState === 'online' && isLoggedIn && (
            <div className="flex items-center gap-1.5 bg-status-success-subtle border border-border-subtle dark:border-emerald-900/60 text-status-success px-2 py-1 rounded-full text-xs">
              <AppIcon icon={Cloud} size={13} className="shrink-0" />
              <span className="hidden 2xl:inline max-w-[120px] truncate text-[11px] font-medium" title={apiService.getEmail()}>
                {apiService.getEmail()}
              </span>
              <button
                type="button"
                onClick={() => apiService.logout()}
                className="text-ink-muted dark:text-gray-400 hover:text-status-danger transition-colors duration-[var(--duration-fast)] cursor-pointer"
                title={resumeData.language === 'fr' ? 'Se déconnecter' : 'Log out'}
                aria-label={resumeData.language === 'fr' ? 'Se déconnecter' : 'Log out'}
              >
                <AppIcon icon={LogOut} size={13} />
              </button>
            </div>
          )}

          {/* UI Language Switcher */}
          <div
            className="flex gap-0.5 bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700/80 p-0.5 rounded-[var(--radius-control)] text-[11px]"
            role="group"
            aria-label={resumeData.language === 'fr' ? 'Langue de l’interface' : 'Interface language'}
          >
            <button
              type="button"
              aria-pressed={resumeData.language === 'en'}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                resumeData.language === 'en'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
              onClick={() => setResumeData({ ...resumeData, language: 'en' })}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={resumeData.language === 'fr'}
              className={`px-2 py-1 rounded-md transition-all duration-[var(--duration-fast)] cursor-pointer ${
                resumeData.language === 'fr'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white font-semibold shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
              onClick={() => setResumeData({ ...resumeData, language: 'fr' })}
            >
              FR
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Body based on Active Workflow Tab */}
      <div className="flex-1 flex overflow-hidden">
        {/* MODE 1: ÉDITEUR CV */}
        {workflowTab === 'editor' && (
          <div className="anim-view-enter flex-1 flex flex-col xl:flex-row h-full overflow-hidden w-full">
            <div className={`flex-1 flex flex-col overflow-y-auto p-3 sm:p-6 bg-surface-canvas dark:bg-gray-950 transition-all ${
              showLivePreviewInEditor ? 'xl:w-1/2 xl:border-r border-border-subtle dark:border-gray-800' : 'w-full'
            }`}>
              <div className={showLivePreviewInEditor ? 'w-full' : 'max-w-4xl mx-auto w-full'}>
                {/* Editor Header Bar with Quick Import/Export and Live Preview Toggle */}
                <div className="mb-5 pb-3.5 border-b border-border-subtle dark:border-gray-800 flex justify-between items-center flex-wrap gap-3">
                  <div>
                    <h2 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
                      {resumeData.language === 'fr' ? 'Rédaction du CV' : 'CV Editor'}
                    </h2>
                    <p className="text-ink-muted dark:text-gray-400 text-xs mt-0.5">{t.subtitle}</p>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
                    <label className="btn-press inline-flex items-center gap-1.5 text-xs bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 px-2.5 py-1.5 rounded-[var(--radius-control)] font-medium border border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white cursor-pointer">
                      <AppIcon icon={Upload} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
                      <span>{resumeData.language === 'fr' ? 'Importer JSON' : 'Import JSON'}</span>
                      <input type="file" accept=".json" className="hidden" onChange={handleFileUpload} />
                    </label>
                    <button
                      type="button"
                      onClick={handleExport}
                      className={`btn-press inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-[var(--radius-control)] font-medium border cursor-pointer ${
                        exportedRecently
                          ? 'bg-status-success-subtle text-status-success border-emerald-300/80 dark:border-emerald-800/70'
                          : 'bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white'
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
                      <span>
                        {exportedRecently
                          ? resumeData.language === 'fr'
                            ? 'Exporté'
                            : 'Exported'
                          : resumeData.language === 'fr'
                          ? 'Exporter JSON'
                          : 'Export JSON'}
                      </span>
                    </button>
                    {!isSimpleMode && (
                      <button
                        type="button"
                        data-testid="editor-quick-import-btn"
                        onClick={() => setShowImportOpen(true)}
                        className="btn-press inline-flex items-center gap-1.5 text-xs bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 px-2.5 py-1.5 rounded-[var(--radius-control)] font-medium border border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white cursor-pointer"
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
                  onChange={setResumeData} 
                  missingKeywords={atsResult.missingKeywords} 
                  activeVersion={activeVersion}
                  setActiveVersion={setActiveVersion}
                  onOpenVersions={() => setShowVersionModal(true)}
                  requestedSection={requestedEditorSection}
                  onNavigateWorkflow={handleSelectWorkflowTab}
                  uiMode={uiMode}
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
                onChange={setResumeData} 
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
                onUpdate={async (updated) => {
                  setSelectedApplication((prev) =>
                    prev && prev.id === updated.id ? updated : prev
                  );
                  if (apiService.isLoggedIn()) {
                    try {
                      const saved = await apiService.saveApplication(updated);
                      setSelectedApplication((prev) =>
                        prev && prev.id === saved.id ? saved : prev
                      );
                      return;
                    } catch (err) {
                      console.warn("Cloud save failed, saving to local storage fallback", err);
                    }
                  }

                  const stored = localStorage.getItem('ats_applications_tracker');
                  if (stored) {
                    const parsed = JSON.parse(stored) as JobApplication[];
                    const next = parsed.map(app => app.id === updated.id ? updated : app);
                    try {
                      localStorage.setItem('ats_applications_tracker', JSON.stringify(next));
                    } catch (e: any) {
                      console.error('Error updating application in localStorage:', e);
                      if (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014) {
                        pushToast({
                          variant: 'error',
                          message: resumeData.language === 'fr'
                            ? 'Mémoire locale saturée'
                            : 'Local storage is full',
                          description: resumeData.language === 'fr'
                            ? "Impossible d'enregistrer les modifications de la candidature."
                            : 'Unable to save the application updates.',
                        });
                      }
                    }
                  }
                }}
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
              />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mobile / Small Screen Bottom Navigation Bar (4 Modes) */}
      <nav
        aria-label={resumeData.language === 'fr' ? 'Navigation mobile' : 'Mobile navigation'}
        className="md:hidden shrink-0 bg-surface-card/95 dark:bg-gray-900/95 backdrop-blur-sm border-t border-border-subtle dark:border-gray-800 grid grid-cols-4 z-20"
      >
        {workflowNavItems.map((item) => {
          const isActive = workflowTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleSelectWorkflowTab(item.id)}
              className={`btn-press relative flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] cursor-pointer ${
                isActive
                  ? 'text-accent font-semibold'
                  : 'text-ink-muted dark:text-gray-400 font-medium hover:text-ink-primary dark:hover:text-gray-200'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-b-full bg-accent"
                />
              )}
              <div className="flex items-center gap-1">
                <NavIcon tab={item.id} active={isActive} size={17} />
                {item.showScoreBadge && atsResult.targetKeywords.length > 0 && (
                  <span className="px-1 py-0.5 rounded-full text-[9px] leading-none font-semibold bg-accent-subtle text-accent">
                    {atsResult.matchScore}%
                  </span>
                )}
              </div>
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating AI Chat Assistant */}
      <AIChatWidget
        resumeData={resumeData}
        selectedApplication={selectedApplication}
        atsResult={atsResult}
        onOpenSettings={() => setShowSettings(true)}
        uiMode={uiMode}
      />

      {/* Modals */}
      <ImportModal 
        isOpen={showImportOpen} 
        onClose={() => setShowImportOpen(false)} 
        onImport={handleImport} 
        language={resumeData.language} 
      />
      
      <SettingsModal 
        isOpen={showSettings} 
        onClose={() => setShowSettings(false)} 
        language={resumeData.language} 
      />

      <VersionManager
        data={resumeData}
        onLoad={setResumeData}
        language={resumeData.language}
        activeVersion={activeVersion}
        setActiveVersion={setActiveVersion}
        isOpenModal={showVersionModal}
        onCloseModal={() => setShowVersionModal(false)}
        onNavigateWorkflow={handleSelectWorkflowTab}
      />

      <UpgradeModal
        isOpen={upgradeModalOpen}
        onClose={closeUpgradeModal}
        language={resumeData.language}
        triggeredFeature={upgradeModalFeature}
        customMessage={upgradeModalMessage}
      />

      {isAdmin && (
        <AdminDashboardModal
          isOpen={showAdminModal}
          onClose={() => setShowAdminModal(false)}
          language={resumeData.language}
        />
      )}
    </div>
    <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={resumeData.language} />
    </ToastContext.Provider>
  );
}

export default App;
