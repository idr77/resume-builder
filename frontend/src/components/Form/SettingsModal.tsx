import React, { useState, useEffect } from 'react';
import { getTranslation } from '../../i18n/translations';
import type { Language } from '../../types/resume';
import { apiService } from '../../utils/apiService';
import {
  LLM_PROVIDER_IDS,
  clearLlmProviderSettings,
  getLlmApiKey,
  getLlmBaseUrl,
  getLlmModel,
  getLlmProviderInfo,
  getSelectedLlmProvider,
  setLlmApiKey,
  setLlmBaseUrl,
  setLlmModel,
  setSelectedLlmProvider,
  type LlmProviderId,
} from '../../utils/llmApiService';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  Loader2,
  LogOut,
  CheckCircle,
  Database,
  Download,
  Upload,
  Cpu,
  Sparkles,
  Settings,
  Trash2,
  Crown,
  ExternalLink,
} from 'lucide-react';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { AdminUsersSection } from '../Billing/AdminUsersSection';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { AppIcon } from '../Common/AppIcon';
import { ErrorState } from '../Common/ErrorState';
import {
  Modal,
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../Common/Modal';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import {
  UI_MODE_STORAGE_KEY,
  getUiMode,
  setUiMode as persistUiMode,
  type UiMode,
} from '../../utils/uiMode';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

interface LlmProviderDraft {
  apiKey: string;
  selectedModel: string;
  isCustomModel: boolean;
  customModelInput: string;
  baseUrl: string;
}

const buildProviderDraft = (provider: LlmProviderId): LlmProviderDraft => {
  const info = getLlmProviderInfo(provider);
  const curModel = getLlmModel(provider);
  const isPredefined = info.models.some((m) => m.id === curModel);
  return {
    apiKey: getLlmApiKey(provider),
    selectedModel: curModel,
    isCustomModel: !isPredefined,
    customModelInput: !isPredefined ? curModel : '',
    baseUrl: info.configurableBaseUrl ? getLlmBaseUrl(provider) : '',
  };
};

const buildAllProviderDrafts = (): Record<LlmProviderId, LlmProviderDraft> => {
  const drafts = {} as Record<LlmProviderId, LlmProviderDraft>;
  LLM_PROVIDER_IDS.forEach((provider) => {
    drafts[provider] = buildProviderDraft(provider);
  });
  return drafts;
};

export default function SettingsModal({ isOpen, onClose, language }: Props) {
  const [llmProvider, setLlmProvider] = useState<LlmProviderId>(() => getSelectedLlmProvider());
  const [providerDrafts, setProviderDrafts] = useState<Record<LlmProviderId, LlmProviderDraft>>(
    () => buildAllProviderDrafts()
  );
  const currentDraft = providerDrafts[llmProvider];
  const providerInfo = getLlmProviderInfo(llmProvider);
  const updateCurrentDraft = (patch: Partial<LlmProviderDraft>) => {
    setProviderDrafts((prev) => ({
      ...prev,
      [llmProvider]: { ...prev[llmProvider], ...patch },
    }));
  };
  const [storageSize, setStorageSize] = useState(0); // KB
  const [historySize, setHistorySize] = useState(0); // KB
  const [trackerSize, setTrackerSize] = useState(0); // KB

  // Backend / Cloud connection state
  const [isServerOnline, setIsServerOnline] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [backupError, setBackupError] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [uiMode, setUiMode] = useState<UiMode>(() => getUiMode());
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
  const [isExportingAccount, setIsExportingAccount] = useState(false);
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteAccountError, setDeleteAccountError] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const {
    entitlements,
    isPro,
    isAdmin,
    freemiumEnabled,
    stripeConfigured,
    openUpgradeModal,
    refreshEntitlements,
  } = useEntitlements();

  const handleOpenBillingPortal = async () => {
    setIsOpeningPortal(true);
    try {
      const { url } = await apiService.createPortalSession();
      if (url) {
        window.location.href = url;
      }
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        message:
          (err instanceof Error ? err.message : null) ||
          (language === 'fr'
            ? 'Impossible d’ouvrir le portail de facturation.'
            : 'Could not open billing portal.'),
      });
      setIsOpeningPortal(false);
    }
  };

  const calculateStorageSizes = () => {
    let total = 0;
    let history = 0;
    let tracker = 0;
    for (const key in localStorage) {
      if (Object.prototype.hasOwnProperty.call(localStorage, key)) {
        const size = (localStorage[key].length + key.length) * 2; // in bytes (UTF-16 characters are 2 bytes)
        total += size;
        if (key === 'ats_resumes_history') {
          history += size;
        } else if (key === 'ats_applications_tracker') {
          tracker += size;
        }
      }
    }
    setStorageSize(total / 1024); // KB
    setHistorySize(history / 1024); // KB
    setTrackerSize(tracker / 1024); // KB
  };

  const checkBackendHealthAndAuth = async () => {
    const online = await apiService.checkHealth();
    setIsServerOnline(online);
    setIsLoggedIn(apiService.isLoggedIn());
    setAuthEmail(apiService.getEmail());
  };

  useEffect(() => {
    if (!isOpen) return;
    // Réinitialisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setLlmProvider(getSelectedLlmProvider());
      setProviderDrafts(buildAllProviderDrafts());
      setUiMode(getUiMode());
      calculateStorageSizes();
      void checkBackendHealthAndAuth();
      setAuthError('');
      setSyncError('');
      setBackupError('');
      setConfirmClearAll(false);
      setIsDeleteAccountOpen(false);
      setDeletePassword('');
      setDeleteAccountError('');
      setIsDeletingAccount(false);
      setIsExportingAccount(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const t = getTranslation(language).modal;

  const handleSave = async () => {
    LLM_PROVIDER_IDS.forEach((provider) => {
      const draft = providerDrafts[provider];
      const info = getLlmProviderInfo(provider);
      setLlmApiKey(provider, draft.apiKey);
      const finalModel = draft.isCustomModel
        ? draft.customModelInput.trim() || info.defaultModel
        : draft.selectedModel;
      setLlmModel(provider, finalModel);
      if (info.configurableBaseUrl) {
        setLlmBaseUrl(provider, draft.baseUrl);
      }
    });
    setSelectedLlmProvider(llmProvider);
    persistUiMode(uiMode);

    if (isServerOnline && isLoggedIn) {
      for (const provider of LLM_PROVIDER_IDS) {
        const trimmedKey = providerDrafts[provider].apiKey.trim();
        if (!trimmedKey) continue;
        try {
          await apiService.saveApiKey(trimmedKey, provider);
        } catch (e) {
          console.warn(`Could not sync ${provider} API key to cloud:`, e);
        }
      }
    }
    pushToast({
      variant: 'success',
      message: language === 'fr' ? 'Paramètres enregistrés' : 'Settings saved',
    });
    onClose();
  };

  const handleAuthConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsAuthenticating(true);
    try {
      if (authMode === 'login') {
        await apiService.login(email.trim(), password);
      } else {
        await apiService.signup(email.trim(), password);
      }
      setEmail('');
      setPassword('');
      setIsLoggedIn(true);
      setAuthEmail(apiService.getEmail());
      // Reload page to re-trigger global data loads with cloud sync
      window.location.reload();
    } catch (err: unknown) {
      setAuthError((err instanceof Error ? err.message : null) || "Une erreur s'est produite");
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = () => {
    apiService.logout();
    setIsLoggedIn(false);
    setAuthEmail('');
    window.location.reload();
  };

  const handleSyncLocalToCloud = async () => {
    if (!isServerOnline || !isLoggedIn) return;
    setIsSyncing(true);
    setSyncError('');
    try {
      const localHistoryStr = localStorage.getItem('ats_resumes_history');
      if (localHistoryStr) {
        const localHistory = JSON.parse(localHistoryStr);
        if (Array.isArray(localHistory) && localHistory.length > 0) {
          await apiService.syncVersions(localHistory);
        }
      }

      const localTrackerStr = localStorage.getItem('ats_applications_tracker');
      if (localTrackerStr) {
        const localTracker = JSON.parse(localTrackerStr);
        if (Array.isArray(localTracker) && localTracker.length > 0) {
          await apiService.syncApplications(localTracker);
        }
      }

      for (const provider of LLM_PROVIDER_IDS) {
        const localKey = getLlmApiKey(provider) || providerDrafts[provider].apiKey.trim();
        if (localKey) {
          await apiService.saveApiKey(localKey, provider);
        }
      }

      pushToast({
        variant: 'success',
        message:
          language === 'fr'
            ? 'Données synchronisées avec le Cloud Postgres'
            : 'Data synchronized with PostgreSQL Cloud',
      });

      calculateStorageSizes();
      setTimeout(() => {
        window.location.reload();
      }, 900);
    } catch (e: unknown) {
      setSyncError((e instanceof Error ? e.message : null) || 'network');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportFullBackup = () => {
    const backup = {
      ats_resumes_history: JSON.parse(localStorage.getItem('ats_resumes_history') || '[]'),
      ats_applications_tracker: JSON.parse(localStorage.getItem('ats_applications_tracker') || '[]'),
      ats_default_cv_version_id: localStorage.getItem('ats_default_cv_version_id') || null,
      gemini_api_key: getLlmApiKey('GEMINI'),
      llm_provider: getSelectedLlmProvider(),
      openai_api_key: getLlmApiKey('OPENAI'),
      openai_model: getLlmModel('OPENAI'),
      openai_base_url: getLlmBaseUrl('OPENAI'),
      groq_api_key: getLlmApiKey('GROQ'),
      groq_model: getLlmModel('GROQ'),
      anthropic_api_key: getLlmApiKey('ANTHROPIC'),
      anthropic_model: getLlmModel('ANTHROPIC'),
      app_theme: localStorage.getItem('app_theme') || 'light',
      ats_ai_eco_mode: localStorage.getItem('ats_ai_eco_mode') ?? 'true',
      ats_ui_mode: localStorage.getItem(UI_MODE_STORAGE_KEY) || 'advanced',
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resumebuilder_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast({
      variant: 'success',
      message: language === 'fr' ? 'Sauvegarde complète exportée' : 'Full backup exported',
    });
  };

  const handleExportAccountData = async () => {
    setIsExportingAccount(true);
    try {
      const blob = await apiService.exportAccount();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `resumebuilder-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast({
        variant: 'success',
        message: language === 'fr' ? 'Données du compte exportées' : 'Account data exported',
      });
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        message:
          (err instanceof Error ? err.message : null) ||
          (language === 'fr'
            ? "Impossible d'exporter les données du compte."
            : 'Could not export account data.'),
      });
    } finally {
      setIsExportingAccount(false);
    }
  };

  const openDeleteAccountModal = () => {
    setDeletePassword('');
    setDeleteAccountError('');
    setIsDeleteAccountOpen(true);
  };

  const closeDeleteAccountModal = () => {
    if (isDeletingAccount) return;
    setIsDeleteAccountOpen(false);
    setDeletePassword('');
    setDeleteAccountError('');
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletePassword) {
      setDeleteAccountError(
        language === 'fr'
          ? 'Saisissez votre mot de passe pour confirmer.'
          : 'Enter your password to confirm.'
      );
      return;
    }
    setIsDeletingAccount(true);
    setDeleteAccountError('');
    try {
      await apiService.deleteAccount(deletePassword);
      setIsDeleteAccountOpen(false);
      setDeletePassword('');
      setIsLoggedIn(false);
      setAuthEmail('');
      pushToast({
        variant: 'success',
        message: language === 'fr' ? 'Compte supprimé définitivement' : 'Account permanently deleted',
      });
      setTimeout(() => {
        window.location.reload();
      }, 800);
    } catch (err: unknown) {
      setDeleteAccountError(
        (err instanceof Error ? err.message : null) ||
          (language === 'fr' ? 'Impossible de supprimer le compte.' : 'Could not delete account.')
      );
      setIsDeletingAccount(false);
    }
  };

  const handleImportFullBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error(
            language === 'fr'
              ? 'Le fichier sélectionné n’est pas une sauvegarde JSON valide.'
              : 'The selected file is not a valid JSON backup.'
          );
        }
        if (Array.isArray(parsed.ats_resumes_history)) {
          localStorage.setItem('ats_resumes_history', JSON.stringify(parsed.ats_resumes_history));
        }
        if (Array.isArray(parsed.ats_applications_tracker)) {
          localStorage.setItem('ats_applications_tracker', JSON.stringify(parsed.ats_applications_tracker));
        }
        if (parsed.ats_default_cv_version_id) {
          localStorage.setItem('ats_default_cv_version_id', parsed.ats_default_cv_version_id);
        }
        if (parsed.gemini_api_key) {
          localStorage.setItem('gemini_api_key', parsed.gemini_api_key);
        }
        if (typeof parsed.openai_api_key === 'string') {
          localStorage.setItem('openai_api_key', parsed.openai_api_key);
        }
        if (typeof parsed.openai_model === 'string') {
          localStorage.setItem('openai_model', parsed.openai_model);
        }
        if (typeof parsed.openai_base_url === 'string') {
          localStorage.setItem('openai_base_url', parsed.openai_base_url);
        }
        if (typeof parsed.groq_api_key === 'string') {
          localStorage.setItem('groq_api_key', parsed.groq_api_key);
        }
        if (typeof parsed.groq_model === 'string') {
          localStorage.setItem('groq_model', parsed.groq_model);
        }
        if (typeof parsed.anthropic_api_key === 'string') {
          localStorage.setItem('anthropic_api_key', parsed.anthropic_api_key);
        }
        if (typeof parsed.anthropic_model === 'string') {
          localStorage.setItem('anthropic_model', parsed.anthropic_model);
        }
        if (typeof parsed.llm_provider === 'string') {
          localStorage.setItem('llm_provider', parsed.llm_provider.toUpperCase());
        }
        if (parsed.app_theme) {
          localStorage.setItem('app_theme', parsed.app_theme);
        }
        if (parsed.ats_ai_eco_mode !== undefined) {
          localStorage.setItem('ats_ai_eco_mode', String(parsed.ats_ai_eco_mode));
        }
        if (parsed.ats_ui_mode === 'simple' || parsed.ats_ui_mode === 'advanced') {
          persistUiMode(parsed.ats_ui_mode);
        }

        if (isServerOnline && isLoggedIn) {
          if (Array.isArray(parsed.ats_resumes_history) && parsed.ats_resumes_history.length > 0) {
            await apiService.syncVersions(parsed.ats_resumes_history);
          }
          if (Array.isArray(parsed.ats_applications_tracker) && parsed.ats_applications_tracker.length > 0) {
            await apiService.syncApplications(parsed.ats_applications_tracker);
          }
          if (parsed.gemini_api_key) {
            await apiService.saveApiKey(parsed.gemini_api_key, 'GEMINI');
          }
          if (parsed.openai_api_key) {
            await apiService.saveApiKey(parsed.openai_api_key, 'OPENAI');
          }
          if (parsed.groq_api_key) {
            await apiService.saveApiKey(parsed.groq_api_key, 'GROQ');
          }
          if (parsed.anthropic_api_key) {
            await apiService.saveApiKey(parsed.anthropic_api_key, 'ANTHROPIC');
          }
        }

        pushToast({
          variant: 'success',
          message:
            language === 'fr'
              ? isServerOnline && isLoggedIn
                ? 'Sauvegarde importée et synchronisée avec le Cloud'
                : 'Sauvegarde locale restaurée avec succès'
              : isServerOnline && isLoggedIn
              ? 'Backup imported and synchronized with Cloud'
              : 'Local backup restored successfully',
        });
        setTimeout(() => {
          window.location.reload();
        }, 900);
      } catch (err: unknown) {
        setBackupError(
          (err instanceof Error ? err.message : null) ||
            (language === 'fr'
              ? "Impossible de lire ce fichier de sauvegarde JSON."
              : 'Could not read this JSON backup file.')
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmClearAllData = () => {
    localStorage.removeItem('ats_resumes_history');
    localStorage.removeItem('ats_applications_tracker');
    clearLlmProviderSettings();
    localStorage.removeItem('app_theme');
    localStorage.removeItem('ats_ai_eco_mode');
    localStorage.removeItem(UI_MODE_STORAGE_KEY);
    apiService.logout();
    setConfirmClearAll(false);
    pushToast({
      variant: 'warning',
      message:
        language === 'fr'
          ? 'Données locales réinitialisées'
          : 'Local data cleared',
    });
    setTimeout(() => {
      window.location.reload();
    }, 600);
  };

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={language === 'fr' ? 'Paramètres & Synchronisation' : 'Settings & Cloud Sync'}
      icon={Settings}
      size="md"
      language={language}
      bodyClassName="space-y-5"
      footer={
        <>
          <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN_CLASS}>
            {t.cancel}
          </button>
          <button type="button" onClick={handleSave} className={MODAL_PRIMARY_BTN_CLASS}>
            {language === 'fr' ? 'Enregistrer' : 'Save'}
          </button>
        </>
      }
    >
      {/* Section: Interface Complexity Mode */}
      <div className="border-b border-border-subtle dark:border-gray-800 pb-5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
            <AppIcon icon={Settings} size={14} className="text-accent" />
            <span>{language === 'fr' ? 'Mode d’interface' : 'Interface Mode'}</span>
          </h4>
          <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
            {uiMode === 'simple'
              ? language === 'fr'
                ? 'Simplifié'
                : 'Simple'
              : language === 'fr'
              ? 'Avancé'
              : 'Advanced'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={uiMode === 'simple'}
            onClick={() => {
              setUiMode('simple');
              persistUiMode('simple');
            }}
            className={`text-left p-3 rounded-[var(--radius-card)] border text-xs transition-colors duration-[var(--duration-fast)] cursor-pointer ${
              uiMode === 'simple'
                ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-indigo-100 ring-1 ring-accent/40'
                : 'border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-950 text-ink-secondary dark:text-gray-300 hover:border-border-default dark:hover:border-gray-700'
            }`}
          >
            <div className="font-semibold text-ink-primary dark:text-gray-100">
              {language === 'fr' ? 'Mode Simplifié' : 'Simple Mode'}
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
              {language === 'fr'
                ? 'Essentiel : CV, matching rapide, export et suivi de base.'
                : 'Essential flow: CV, quick matching, export and basic tracking.'}
            </p>
          </button>

          <button
            type="button"
            aria-pressed={uiMode === 'advanced'}
            onClick={() => {
              setUiMode('advanced');
              persistUiMode('advanced');
            }}
            className={`text-left p-3 rounded-[var(--radius-card)] border text-xs transition-colors duration-[var(--duration-fast)] cursor-pointer ${
              uiMode === 'advanced'
                ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-indigo-100 ring-1 ring-accent/40'
                : 'border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-950 text-ink-secondary dark:text-gray-300 hover:border-border-default dark:hover:border-gray-700'
            }`}
          >
            <div className="font-semibold text-ink-primary dark:text-gray-100">
              {language === 'fr' ? 'Mode Avancé' : 'Advanced Mode'}
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
              {language === 'fr'
                ? 'Tous les diagnostics ATS, filtres et réglages détaillés.'
                : 'Full ATS diagnostics, tracker filters and detailed settings.'}
            </p>
          </button>
        </div>
      </div>

      {/* Section: Backend Cloud Connection */}
      <div className="border-b border-border-subtle dark:border-gray-800 pb-5">
        <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <AppIcon icon={Cloud} size={14} className="text-accent" />
          <span>{language === 'fr' ? 'Connexion Serveur Cloud' : 'Cloud Server Connection'}</span>
        </h4>

        {!isServerOnline ? (
          <div className="p-3 bg-status-danger-subtle/60 dark:bg-rose-950/25 text-status-danger dark:text-rose-300 border border-status-danger/25 dark:border-rose-900/50 rounded-[var(--radius-card)] text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AppIcon icon={CloudOff} size={14} />
              <span>{language === 'fr' ? 'Mode local (Hors ligne)' : 'Local Mode (Offline)'}</span>
            </div>
            <p className="leading-relaxed">
              {language === 'fr'
                ? "Le serveur backend n'a pas été détecté. L'application utilise votre stockage local. Lancez le serveur avec docker-compose pour activer les fonctionnalités Cloud."
                : 'The backend server was not detected. The application is running in local mode. Start the server using docker-compose to unlock Cloud features.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {isLoggedIn ? (
              <div className="p-3.5 bg-status-success-subtle/60 dark:bg-emerald-950/25 text-status-success dark:text-emerald-300 border border-status-success/25 dark:border-emerald-900/50 rounded-[var(--radius-card)] text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AppIcon icon={CheckCircle} size={14} className="text-status-success dark:text-emerald-400" />
                    <span>{language === 'fr' ? 'Connecté au Cloud' : 'Connected to Cloud'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1 text-[11px] bg-surface-card dark:bg-gray-800 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-750 px-2.5 py-1 rounded-[var(--radius-control)] transition-colors cursor-pointer"
                  >
                    <AppIcon icon={LogOut} size={12} />
                    <span>{language === 'fr' ? 'Déconnexion' : 'Log Out'}</span>
                  </button>
                </div>
                <p className="font-semibold text-ink-primary dark:text-gray-100">{authEmail}</p>

                <button
                  type="button"
                  onClick={handleSyncLocalToCloud}
                  disabled={isSyncing}
                  className={`${MODAL_PRIMARY_BTN_CLASS} w-full py-1.5 text-xs`}
                >
                  {isSyncing ? (
                    <>
                      <AppIcon icon={Loader2} size={13} className="animate-spin" />
                      <span>{language === 'fr' ? 'Synchronisation...' : 'Syncing...'}</span>
                    </>
                  ) : (
                    <>
                      <AppIcon icon={RefreshCw} size={13} />
                      <span>
                        {language === 'fr'
                          ? 'Exporter mes données locales vers le Cloud'
                          : 'Import local data to Cloud DB'}
                      </span>
                    </>
                  )}
                </button>

                {syncError && (() => {
                  const resolved = formatPedagogicalError(syncError, language, 'sync');
                  return (
                    <ErrorState
                      compact
                      lang={language}
                      preset={resolved.preset}
                      title={resolved.title}
                      description={resolved.description}
                      onRetry={handleSyncLocalToCloud}
                      onDismiss={() => setSyncError('')}
                    />
                  );
                })()}
              </div>
            ) : (
              <form
                onSubmit={handleAuthConnect}
                className="p-4 bg-surface-subtle/60 dark:bg-gray-950 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] space-y-3.5"
              >
                <div className="flex p-0.5 rounded-[var(--radius-control)] bg-surface-muted/70 dark:bg-gray-900 border border-border-subtle dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError('');
                    }}
                    className={`flex-1 text-center py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      authMode === 'login'
                        ? 'bg-surface-card dark:bg-gray-800 text-accent dark:text-indigo-400 shadow-2xs'
                        : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                    }`}
                  >
                    {language === 'fr' ? 'Se connecter' : 'Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      setAuthError('');
                    }}
                    className={`flex-1 text-center py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      authMode === 'signup'
                        ? 'bg-surface-card dark:bg-gray-800 text-accent dark:text-indigo-400 shadow-2xs'
                        : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                    }`}
                  >
                    {language === 'fr' ? 'Créer un compte' : 'Sign Up'}
                  </button>
                </div>

                {authError && (() => {
                  const resolved = formatPedagogicalError(authError, language, 'auth');
                  return (
                    <ErrorState
                      compact
                      lang={language}
                      preset={resolved.preset}
                      title={resolved.title}
                      description={resolved.description}
                      onDismiss={() => setAuthError('')}
                    />
                  );
                })()}

                <div className="space-y-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    required
                    className={MODAL_INPUT_CLASS}
                  />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={language === 'fr' ? 'Mot de passe' : 'Password'}
                    required
                    className={MODAL_INPUT_CLASS}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className={`${MODAL_PRIMARY_BTN_CLASS} w-full py-2 text-xs`}
                >
                  {isAuthenticating && <AppIcon icon={Loader2} size={13} className="animate-spin" />}
                  <span>
                    {authMode === 'login'
                      ? language === 'fr'
                        ? 'Se Connecter'
                        : 'Connect'
                      : language === 'fr'
                      ? 'Créer mon Compte'
                      : 'Register Account'}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Section: Subscription & AI Credits (Cloud authenticated) */}
      {isServerOnline && isLoggedIn && (
        <div className="p-4 rounded-[var(--radius-card)] bg-surface-subtle/60 dark:bg-gray-850 border border-border-default dark:border-gray-700 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AppIcon
                icon={Crown}
                size={16}
                className={isPro ? 'text-amber-500 shrink-0' : 'text-ink-muted dark:text-gray-400 shrink-0'}
              />
              <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">
                {language === 'fr' ? 'Abonnement & Crédits IA' : 'Subscription & AI Credits'}
              </h3>
            </div>
            <span
              className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                entitlements.planTier === 'PRO'
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
              }`}
            >
              {entitlements.planTier === 'PRO'
                ? entitlements.grantedByAdmin
                  ? language === 'fr'
                    ? 'PRO (Offert)'
                    : 'PRO (Complimentary)'
                  : 'PRO'
                : language === 'fr'
                  ? 'GRATUIT'
                  : 'FREE'}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-secondary dark:text-gray-300">
                {language === 'fr' ? 'Solde de jetons IA serveur' : 'Server AI token balance'}
              </span>
              <span className="font-mono font-medium text-ink-primary dark:text-gray-100">
                {entitlements.tokenBalance.toLocaleString()} / {entitlements.monthlyTokenLimit.toLocaleString()}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white dark:bg-gray-900 border border-border-subtle dark:border-gray-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{
                  width: `${
                    entitlements.monthlyTokenLimit > 0
                      ? Math.min(100, Math.round((entitlements.tokenBalance / entitlements.monthlyTokenLimit) * 100))
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {freemiumEnabled && !isPro && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openUpgradeModal(null);
                }}
                className={MODAL_PRIMARY_BTN_CLASS}
              >
                <AppIcon icon={Crown} size={14} />
                <span>{language === 'fr' ? 'Passer à Pro' : 'Upgrade to Pro'}</span>
              </button>
            )}
            {isPro && stripeConfigured && !entitlements.grantedByAdmin && (
              <button
                type="button"
                onClick={handleOpenBillingPortal}
                disabled={isOpeningPortal}
                className={MODAL_SECONDARY_BTN_CLASS}
              >
                {isOpeningPortal ? (
                  <AppIcon icon={Loader2} size={14} className="animate-spin" />
                ) : (
                  <AppIcon icon={ExternalLink} size={14} />
                )}
                <span>{language === 'fr' ? 'Gérer mon abonnement' : 'Manage subscription'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Section: Account & Personal Data (RGPD) */}
      <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
        <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
          <AppIcon icon={Cloud} size={14} className="text-accent" />
          <span>
            {language === 'fr'
              ? 'Compte & données personnelles (RGPD)'
              : 'Account & Personal Data (GDPR)'}
          </span>
        </h4>

        {isServerOnline && isLoggedIn ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportAccountData}
                disabled={isExportingAccount}
                className={MODAL_SECONDARY_BTN_CLASS}
              >
                {isExportingAccount ? (
                  <AppIcon icon={Loader2} size={14} className="animate-spin" />
                ) : (
                  <AppIcon icon={Download} size={14} />
                )}
                <span>
                  {isExportingAccount
                    ? language === 'fr'
                      ? 'Export en cours...'
                      : 'Exporting...'
                    : language === 'fr'
                      ? 'Exporter mes données'
                      : 'Export my data'}
                </span>
              </button>
              <button
                type="button"
                onClick={openDeleteAccountModal}
                className="btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border border-status-danger/30 dark:border-rose-900/60 bg-status-danger-subtle/70 hover:bg-status-danger-subtle dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-status-danger dark:text-rose-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-status-danger"
              >
                <AppIcon icon={Trash2} size={14} />
                <span>{language === 'fr' ? 'Supprimer mon compte' : 'Delete my account'}</span>
              </button>
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 leading-relaxed">
              {language === 'fr'
                ? 'Exportez toutes vos données Cloud au format JSON ou supprimez définitivement votre compte et ses données associées.'
                : 'Export all your Cloud data as JSON or permanently delete your account and its related data.'}
            </p>
          </>
        ) : (
          <p className="text-xs text-ink-muted dark:text-gray-400 leading-relaxed">
            {language === 'fr'
              ? "L'export RGPD et la suppression de compte nécessitent un compte Cloud connecté. En mode local/hors-ligne, vos données restent dans votre navigateur : gérez-les avec l'export/import de sauvegarde JSON ci-dessous."
              : 'GDPR export and account deletion require a connected Cloud account. In local/offline mode, your data stays in your browser: manage it with the JSON backup export/import below.'}
          </p>
        )}
      </div>

      {/* Section: Admin Panel (strictly visible to ROLE_ADMIN) */}
      {isServerOnline && isLoggedIn && isAdmin && (
        <AdminUsersSection
          language={language}
          onPlanUpdated={() => {
            refreshEntitlements();
          }}
        />
      )}

      {/* Section: AI Provider Selection */}
      <div>
        <label className={MODAL_LABEL_CLASS}>
          {language === 'fr' ? 'Fournisseur IA' : 'AI Provider'}
        </label>
        <div className="grid grid-cols-2 gap-2">
          {LLM_PROVIDER_IDS.map((providerId) => {
            const info = getLlmProviderInfo(providerId);
            const isSelected = llmProvider === providerId;
            const hasKey = Boolean(providerDrafts[providerId]?.apiKey.trim());
            return (
              <button
                key={providerId}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setLlmProvider(providerId)}
                className={`text-left p-3 rounded-[var(--radius-card)] border text-xs transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                  isSelected
                    ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-indigo-100 ring-1 ring-accent/40'
                    : 'border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-950 text-ink-secondary dark:text-gray-300 hover:border-border-default dark:hover:border-gray-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink-primary dark:text-gray-100">{info.name}</span>
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      hasKey ? 'bg-status-success' : 'bg-border-strong dark:bg-gray-600'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
                  {info.shortName}
                  {hasKey
                    ? language === 'fr'
                      ? ' · clé configurée'
                      : ' · key configured'
                    : ''}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section: Provider API Key */}
      <div>
        <label className={MODAL_LABEL_CLASS}>{providerInfo.name} API Key</label>
        <input
          type="password"
          value={currentDraft.apiKey}
          onChange={(e) => updateCurrentDraft({ apiKey: e.target.value })}
          className={MODAL_INPUT_CLASS}
          placeholder={providerInfo.keyPlaceholder}
        />
        {providerInfo.configurableBaseUrl && (
          <div className="mt-3">
            <label className={MODAL_LABEL_CLASS}>
              {language === 'fr' ? 'URL de base (compatible OpenAI)' : 'Base URL (OpenAI-compatible)'}
            </label>
            <input
              type="text"
              value={currentDraft.baseUrl}
              onChange={(e) => updateCurrentDraft({ baseUrl: e.target.value })}
              className={`${MODAL_INPUT_CLASS} font-mono`}
              placeholder={providerInfo.defaultBaseUrl || 'https://api.openai.com/v1'}
            />
          </div>
        )}
        <p className="text-caption text-ink-muted dark:text-gray-400 mt-2 leading-relaxed">
          {language === 'fr'
            ? 'Votre clé est stockée localement dans votre navigateur. En mode Cloud, vous pouvez également enregistrer une clé personnelle chiffrée par fournisseur ou consommer le crédit de jetons du serveur.'
            : 'Your key is stored locally in your browser. In Cloud mode, you can also save an encrypted personal key per provider or consume token credits on the server.'}
        </p>
      </div>

      {/* Section: Provider Model Selection */}
      <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
            <AppIcon icon={Cpu} size={14} className="text-accent" />
            <span>{language === 'fr' ? `Modèle IA (${providerInfo.name})` : `AI Model (${providerInfo.name})`}</span>
          </label>
          <span className="text-[11px] font-mono text-ink-muted dark:text-gray-400">
            {currentDraft.isCustomModel
              ? language === 'fr'
                ? 'Modèle libre'
                : 'Custom model'
              : currentDraft.selectedModel}
          </span>
        </div>

        <div className="space-y-2">
          {providerInfo.models.map((model) => {
            const isSelected = !currentDraft.isCustomModel && currentDraft.selectedModel === model.id;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => updateCurrentDraft({ selectedModel: model.id, isCustomModel: false })}
                className={`w-full text-left p-3 rounded-[var(--radius-card)] border text-xs transition-colors duration-[var(--duration-fast)] flex items-start justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-indigo-100 ring-1 ring-accent/40'
                    : 'border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-950 text-ink-secondary dark:text-gray-300 hover:border-border-default dark:hover:border-gray-700'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink-primary dark:text-gray-100">{model.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wider ${
                        model.badge === 'Recommandé'
                          ? 'bg-status-success-subtle dark:bg-emerald-950 text-status-success dark:text-emerald-300'
                          : 'bg-accent-subtle dark:bg-indigo-900/70 text-accent dark:text-indigo-300'
                      }`}
                    >
                      {model.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
                    {model.description}
                  </p>
                </div>
                <div className="pt-0.5 shrink-0">
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      isSelected
                        ? 'border-accent bg-accent'
                        : 'border-border-strong dark:border-gray-600'
                    }`}
                  >
                    {isSelected && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Custom Model Toggle */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => updateCurrentDraft({ isCustomModel: !currentDraft.isCustomModel })}
              className="text-[11px] font-medium text-accent dark:text-indigo-400 hover:underline cursor-pointer inline-flex items-center gap-1.5"
            >
              <AppIcon icon={Sparkles} size={12} />
              <span>
                {language === 'fr'
                  ? 'Spécifier un identifiant de modèle personnalisé'
                  : 'Specify custom model ID'}
              </span>
            </button>
            {currentDraft.isCustomModel && (
              <input
                type="text"
                value={currentDraft.customModelInput}
                onChange={(e) => updateCurrentDraft({ customModelInput: e.target.value })}
                placeholder={`ex: ${providerInfo.models.map((m) => m.id).join(', ')}`}
                className={`${MODAL_INPUT_CLASS} mt-2 font-mono`}
              />
            )}
          </div>
        </div>
      </div>

      {/* Section: Storage sizes and operations */}
      <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
        <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
          <AppIcon icon={Database} size={13} className="text-ink-muted dark:text-gray-400" />
          <span>{language === 'fr' ? 'Gestion du Stockage Local' : 'Local Storage Management'}</span>
        </h4>

        <div className="space-y-2">
          <div className="flex justify-between text-xs text-ink-muted dark:text-gray-400">
            <span>{language === 'fr' ? 'Utilisation totale :' : 'Total Usage:'}</span>
            <span className="font-semibold text-ink-primary dark:text-gray-200">
              {storageSize.toFixed(1)} KB / 5120 KB ({((storageSize / 5120) * 100).toFixed(1)}%)
            </span>
          </div>

          {/* Visual Progress Bar */}
          <div className="w-full bg-surface-subtle dark:bg-gray-800 h-2.5 rounded-full overflow-hidden border border-border-subtle dark:border-gray-700/60">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                storageSize > 4000
                  ? 'bg-status-danger'
                  : storageSize > 2500
                  ? 'bg-status-warning'
                  : 'bg-accent'
              }`}
              style={{ width: `${Math.min(100, (storageSize / 5120) * 100)}%` }}
            />
          </div>

          {/* Breakdown */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="p-2.5 bg-surface-subtle/60 dark:bg-gray-950 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 text-center">
              <span className="block text-[10px] text-ink-muted dark:text-gray-400 uppercase font-semibold tracking-wider">
                {language === 'fr' ? 'Historique CV' : 'CV History'}
              </span>
              <span className="text-xs font-semibold text-ink-primary dark:text-gray-200">
                {historySize.toFixed(1)} KB
              </span>
            </div>
            <div className="p-2.5 bg-surface-subtle/60 dark:bg-gray-950 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 text-center">
              <span className="block text-[10px] text-ink-muted dark:text-gray-400 uppercase font-semibold tracking-wider">
                {language === 'fr' ? 'Candidatures' : 'Tracker'}
              </span>
              <span className="text-xs font-semibold text-ink-primary dark:text-gray-200">
                {trackerSize.toFixed(1)} KB
              </span>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-ink-muted dark:text-gray-400 leading-relaxed">
          {language === 'fr'
            ? "L'application sauvegarde localement vos CV si vous n'êtes pas connecté. Si le quota local est dépassé, les anciennes versions locales seront élaguées."
            : 'The application backs up CVs locally if not logged in. If local quota is exceeded, older local versions will be automatically pruned.'}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportFullBackup}
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 bg-accent-subtle/70 hover:bg-accent-subtle dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 text-accent dark:text-indigo-300 rounded-[var(--radius-control)] text-xs font-semibold border border-accent-border dark:border-indigo-800/70 transition-colors cursor-pointer"
            title={
              language === 'fr'
                ? 'Exporter tout le localStorage dans un fichier JSON'
                : 'Export all localStorage to a JSON file'
            }
          >
            <AppIcon icon={Download} size={14} />
            <span>{language === 'fr' ? 'Exporter Backup' : 'Export Backup'}</span>
          </button>
          <label
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 bg-status-success-subtle/70 hover:bg-status-success-subtle dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-status-success dark:text-emerald-300 rounded-[var(--radius-control)] text-xs font-semibold border border-status-success/30 dark:border-emerald-800/70 transition-colors cursor-pointer"
            title={
              language === 'fr'
                ? 'Restaurer un fichier de backup JSON (et synchroniser au Cloud si connecté)'
                : 'Restore a JSON backup file (and sync to Cloud if connected)'
            }
          >
            <AppIcon icon={Upload} size={14} />
            <span>{language === 'fr' ? 'Importer Backup' : 'Import Backup'}</span>
            <input type="file" accept=".json" onChange={handleImportFullBackup} className="hidden" />
          </label>
        </div>

        {backupError && (() => {
          const resolved = formatPedagogicalError(backupError, language, 'storage');
          return (
            <ErrorState
              compact
              lang={language}
              preset={resolved.preset}
              title={resolved.title}
              description={resolved.description}
              onDismiss={() => setBackupError('')}
            />
          );
        })()}

        {confirmClearAll ? (
          <div
            role="alertdialog"
            aria-label={language === 'fr' ? 'Confirmer la réinitialisation' : 'Confirm data reset'}
            className="anim-section-enter p-3.5 rounded-[var(--radius-card)] bg-status-danger-subtle/70 dark:bg-rose-950/35 border border-status-danger/30 dark:border-rose-900/60 space-y-2.5"
          >
            <p className="text-xs font-medium text-status-danger dark:text-rose-200 leading-relaxed">
              {language === 'fr'
                ? 'Cette action supprimera définitivement toutes vos données locales (CV, candidatures, clé API) et fermera votre session.'
                : 'This will permanently delete all local data (resumes, applications, API key) and sign you out.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className={MODAL_SECONDARY_BTN_CLASS}
              >
                {language === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAllData}
                className="px-3 py-1.5 rounded-[var(--radius-control)] bg-status-danger hover:opacity-90 text-white text-xs font-semibold transition-opacity cursor-pointer"
              >
                {language === 'fr' ? 'Confirmer la suppression' : 'Confirm delete all'}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-status-danger-subtle/70 hover:bg-status-danger-subtle dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-status-danger dark:text-rose-300 rounded-[var(--radius-control)] text-xs font-semibold border border-status-danger/30 dark:border-rose-900/60 transition-colors cursor-pointer"
          >
            <AppIcon icon={Trash2} size={14} />
            <span>{language === 'fr' ? 'Effacer toutes les données' : 'Clear All Data'}</span>
          </button>
        )}
      </div>
    </Modal>
    <Modal
      isOpen={isDeleteAccountOpen}
      onClose={closeDeleteAccountModal}
      closeDisabled={isDeletingAccount}
      title={language === 'fr' ? 'Supprimer mon compte' : 'Delete my account'}
      icon={Trash2}
      iconClassName="text-status-danger shrink-0"
      size="md"
      language={language}
    >
      <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
        <div className="p-3 rounded-[var(--radius-card)] bg-status-danger-subtle/70 dark:bg-rose-950/35 border border-status-danger/30 dark:border-rose-900/60 text-xs text-status-danger dark:text-rose-200 leading-relaxed space-y-1.5">
          <p className="font-semibold">
            {language === 'fr'
              ? 'Action définitive et irréversible.'
              : 'This action is permanent and irreversible.'}
          </p>
          <p>
            {language === 'fr'
              ? "Toutes les données Cloud de votre compte seront supprimées : versions de CV, candidatures et étapes d'entretien, suivi de carrière, sessions et messages du chat IA, clés API enregistrées, quotas et historique d'usage. Vous serez déconnecté immédiatement. Vos données locales dans ce navigateur ne sont pas supprimées automatiquement."
              : 'All Cloud data linked to your account will be deleted: CV versions, applications and interview steps, career tracking, AI chat sessions and messages, saved API keys, quotas and usage history. You will be signed out immediately. Local data in this browser is not automatically removed.'}
          </p>
        </div>
        <div>
          <label className={MODAL_LABEL_CLASS} htmlFor="delete-account-password">
            {language === 'fr' ? 'Mot de passe actuel' : 'Current password'}
          </label>
          <input
            id="delete-account-password"
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            className={MODAL_INPUT_CLASS}
            placeholder={language === 'fr' ? 'Saisissez votre mot de passe' : 'Enter your password'}
            autoComplete="current-password"
            disabled={isDeletingAccount}
          />
        </div>
        {deleteAccountError && (
          <p role="alert" className="text-xs text-status-danger dark:text-rose-300">
            {deleteAccountError}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={closeDeleteAccountModal}
            disabled={isDeletingAccount}
            className={MODAL_SECONDARY_BTN_CLASS}
          >
            {language === 'fr' ? 'Annuler' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={isDeletingAccount || !deletePassword}
            className="btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] bg-status-danger hover:opacity-90 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeletingAccount && <AppIcon icon={Loader2} size={14} className="animate-spin" />}
            <span>
              {isDeletingAccount
                ? language === 'fr'
                  ? 'Suppression...'
                  : 'Deleting...'
                : language === 'fr'
                  ? 'Supprimer définitivement'
                  : 'Delete permanently'}
            </span>
          </button>
        </div>
      </form>
    </Modal>
    {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />}
    </>
  );
}
