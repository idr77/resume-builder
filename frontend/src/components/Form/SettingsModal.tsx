import React, { useState, useEffect } from 'react';
import { getTranslation } from '../../i18n/translations';
import type { Language } from '../../types/resume';
import { apiService, type SavedVersion } from '../../utils/apiService';
import {
  LLM_PROVIDER_IDS,
  clearLlmProviderSettings,
  fetchLlmModelsDirect,
  getAvailableLlmModels,
  getCachedLlmModelsEntry,
  getLlmApiKey,
  getLlmBaseUrl,
  getLlmModel,
  getLlmProviderInfo,
  getSelectedLlmProvider,
  setCachedLlmModels,
  setLlmApiKey,
  setLlmBaseUrl,
  setLlmModel,
  setSelectedLlmProvider,
  type LlmModelOption,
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
  Share2,
  Copy,
  Calendar,
  Eye,
} from 'lucide-react';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import { BillingApiError } from '../../types/billing';
import {
  buildShareUrl,
  formatShareDate,
  formatShareExpiry,
  type ShareLink,
} from '../../utils/publicShare';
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
  isDemoMode?: boolean;
  onEnterDemoMode?: () => void;
  onExitDemoMode?: () => void;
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
  const availableModels = getAvailableLlmModels(provider);
  const isPredefined = availableModels.some((m) => m.id === curModel);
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

const buildAllAvailableModels = (): Record<LlmProviderId, LlmModelOption[]> => {
  const map = {} as Record<LlmProviderId, LlmModelOption[]>;
  LLM_PROVIDER_IDS.forEach((provider) => {
    map[provider] = getAvailableLlmModels(provider);
  });
  return map;
};

export default function SettingsModal({
  isOpen,
  onClose,
  language,
  isDemoMode = false,
  onEnterDemoMode,
  onExitDemoMode,
}: Props) {
  const [llmProvider, setLlmProvider] = useState<LlmProviderId>(() => getSelectedLlmProvider());
  const [providerDrafts, setProviderDrafts] = useState<Record<LlmProviderId, LlmProviderDraft>>(
    () => buildAllProviderDrafts()
  );
  const [availableModelsByProvider, setAvailableModelsByProvider] = useState<
    Record<LlmProviderId, LlmModelOption[]>
  >(() => buildAllAvailableModels());
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [modelsRefreshError, setModelsRefreshError] = useState('');
  const [modelsRefreshNotice, setModelsRefreshNotice] = useState('');
  const currentDraft = providerDrafts[llmProvider];
  const providerInfo = getLlmProviderInfo(llmProvider);
  const displayedModels = availableModelsByProvider[llmProvider] ?? providerInfo.models;
  const cachedEntry = getCachedLlmModelsEntry(llmProvider);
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
  const [shareVersions, setShareVersions] = useState<SavedVersion[]>([]);
  const [shareLinks, setShareLinks] = useState<ShareLink[]>([]);
  const [shareTokens, setShareTokens] = useState<Record<string, string>>({});
  const [shareDataLoading, setShareDataLoading] = useState(false);
  const [shareLoadError, setShareLoadError] = useState(false);
  const [shareVersionId, setShareVersionId] = useState('');
  const [shareDuration, setShareDuration] = useState<'7' | '30' | 'never'>('30');
  const [isCreatingShare, setIsCreatingShare] = useState(false);
  const [revokingShareId, setRevokingShareId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const {
    entitlements,
    isPro,
    isAdmin,
    freemiumEnabled,
    stripeConfigured,
    canUseFeature,
    openUpgradeModal,
    refreshEntitlements,
  } = useEntitlements();

  const handleOpenBillingPortal = async () => {
    setIsOpeningPortal(true);
    try {
      const { url } = await apiService.createPortalSession();
      if (url) {
        window.location.assign(url);
      }
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        message:
          (err instanceof Error ? err.message : null) ||
          (tSettings.billingPortalError),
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
      setShareVersionId('');
      setShareDuration('30');
      setShareLoadError(false);
      setShareDataLoading(false);
      setCopiedShareId(null);
      setRevokingShareId(null);
      setIsCreatingShare(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Public share section (lot 15): load Cloud versions and active share links once connected.
  useEffect(() => {
    if (!isOpen || !isServerOnline || !isLoggedIn) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setShareDataLoading(true);
      setShareLoadError(false);
      void (async () => {
        try {
          const [versions, links] = await Promise.all([
            apiService.fetchVersions(),
            apiService.listShareLinks(),
          ]);
          if (cancelled) return;
          setShareVersions(versions);
          setShareLinks(links);
          setShareVersionId((prev) => prev || (versions[0]?.id ?? ''));
        } catch {
          if (!cancelled) setShareLoadError(true);
        } finally {
          if (!cancelled) setShareDataLoading(false);
        }
      })();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, isServerOnline, isLoggedIn]);

  const t = getTranslation(language).modal;
  const tSettings = getTranslation(language).form.settings;
  const tUiMode = getTranslation(language).uiMode;
  const tShare = getTranslation(language).publicShare;
  const tDemo = getTranslation(language).demo;

  const handleGenerateShareLink = async () => {
    if (!canUseFeature('public_share')) {
      openUpgradeModal('public_share');
      return;
    }
    if (!shareVersionId) return;
    setIsCreatingShare(true);
    try {
      const expiresInDays = shareDuration === 'never' ? null : Number(shareDuration);
      const created = await apiService.createShareLink(shareVersionId, expiresInDays);
      const version = shareVersions.find((v) => v.id === shareVersionId);
      setShareLinks((prev) => [
        {
          id: created.id,
          resumeVersionId: shareVersionId,
          versionName: version?.name ?? null,
          createdAt: created.createdAt,
          expiresAt: created.expiresAt,
          viewCount: 0,
          lastViewedAt: null,
        },
        ...prev,
      ]);
      setShareTokens((prev) => ({ ...prev, [created.id]: created.token }));
      pushToast({ variant: 'success', message: tShare.linkCreated });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('public_share', err.message);
      } else {
        pushToast({
          variant: 'error',
          message: (err instanceof Error ? err.message : null) || tShare.linkCreateError,
        });
      }
    } finally {
      setIsCreatingShare(false);
    }
  };

  const handleCopyShareUrl = async (linkId: string, url: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error('clipboard-unavailable');
      }
      setCopiedShareId(linkId);
      pushToast({ variant: 'success', message: tShare.copied });
      window.setTimeout(() => {
        setCopiedShareId((prev) => (prev === linkId ? null : prev));
      }, 2000);
    } catch {
      pushToast({ variant: 'error', message: tShare.copyError });
    }
  };

  const handleRevokeShareLink = async (linkId: string) => {
    setRevokingShareId(linkId);
    try {
      const revoked = await apiService.revokeShareLink(linkId);
      if (!revoked) {
        throw new Error(tShare.linkRevokeError);
      }
      setShareLinks((prev) => prev.filter((link) => link.id !== linkId));
      setShareTokens((prev) => {
        const next = { ...prev };
        delete next[linkId];
        return next;
      });
      pushToast({ variant: 'success', message: tShare.linkRevoked });
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        message: (err instanceof Error ? err.message : null) || tShare.linkRevokeError,
      });
    } finally {
      setRevokingShareId(null);
    }
  };

  const handleRefreshModels = async () => {
    const provider = llmProvider;
    const draft = providerDrafts[provider];
    const trimmedKey = draft.apiKey.trim();
    setModelsRefreshError('');
    setModelsRefreshNotice('');

    if (!trimmedKey && !(isServerOnline && isLoggedIn)) {
      setModelsRefreshError(tSettings.modelsRefreshKeyRequired);
      return;
    }

    setIsRefreshingModels(true);
    try {
      let fetched: LlmModelOption[] = [];
      if (trimmedKey) {
        fetched = await fetchLlmModelsDirect(provider, trimmedKey, draft.baseUrl);
      } else {
        const remoteModels = await apiService.fetchLlmModels(provider);
        fetched = setCachedLlmModels(provider, remoteModels);
      }

      if (fetched.length === 0) {
        setModelsRefreshError(tSettings.modelsRefreshError);
        return;
      }

      setAvailableModelsByProvider((prev) => ({
        ...prev,
        [provider]: fetched,
      }));

      // If the user's currently selected or custom model is now in the dynamic list, select it cleanly
      const activeId = draft.isCustomModel ? draft.customModelInput.trim() : draft.selectedModel;
      if (activeId && fetched.some((m) => m.id === activeId)) {
        setProviderDrafts((prev) => ({
          ...prev,
          [provider]: {
            ...prev[provider],
            selectedModel: activeId,
            isCustomModel: false,
            customModelInput: '',
          },
        }));
      }

      setModelsRefreshNotice(
        tSettings.modelsFetchedDynamic.replace('{count}', String(fetched.length))
      );
    } catch (err: unknown) {
      setModelsRefreshError(
        (err instanceof Error && err.message) || tSettings.modelsRefreshError
      );
    } finally {
      setIsRefreshingModels(false);
    }
  };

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
      message: tSettings.settingsSaved,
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
          tSettings.syncedCloud,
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
      message: tSettings.backupExported,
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
        message: tSettings.accountExported,
      });
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        message:
          (err instanceof Error ? err.message : null) ||
          (tSettings.exportAccountFailed),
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
        tSettings.enterPasswordConfirm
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
        message: tSettings.accountDeleted,
      });
      setTimeout(() => {
        window.location.reload();
      }, 800);
    } catch (err: unknown) {
      setDeleteAccountError(
        (err instanceof Error ? err.message : null) ||
          (tSettings.deleteAccountFailed)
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
            tSettings.invalidBackup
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
            isServerOnline && isLoggedIn
              ? tSettings.backupImportedCloud
              : tSettings.backupImportedLocal,
        });
        setTimeout(() => {
          window.location.reload();
        }, 900);
      } catch (err: unknown) {
        setBackupError(
          (err instanceof Error ? err.message : null) ||
            (tSettings.backupReadFailed)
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
        tSettings.localDataCleared,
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
      title={tSettings.title}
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
            {tSettings.save}
          </button>
        </>
      }
    >
      {/* Section: Interface Complexity Mode */}
      <div className="border-b border-border-subtle dark:border-gray-800 pb-5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
            <AppIcon icon={Settings} size={14} className="text-accent" />
            <span>{tSettings.interfaceMode}</span>
          </h4>
          <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
            {uiMode === 'simple'
              ? tUiMode.simple
              : tUiMode.advanced}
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
              {tSettings.simpleModeTitle}
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
              {tSettings.simpleModeDesc}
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
              {tSettings.advancedModeTitle}
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
              {tSettings.advancedModeDesc}
            </p>
          </button>
        </div>
      </div>

      {/* Section: Demo data (opt-in, reversible in one click) */}
      <div className="border-b border-border-subtle dark:border-gray-800 pb-5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
            <AppIcon icon={Sparkles} size={14} className="text-accent" />
            <span>{tDemo.settingsSection}</span>
          </h4>
          {isDemoMode && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
              {tDemo.activeBadge}
            </span>
          )}
        </div>
        <p className="text-xs text-ink-muted dark:text-gray-400 leading-relaxed">
          {tDemo.settingsDescription}
        </p>
        <button
          type="button"
          data-testid="settings-demo-toggle"
          onClick={() => {
            if (isDemoMode) {
              onExitDemoMode?.();
            } else {
              onEnterDemoMode?.();
            }
            onClose();
          }}
          className={`${isDemoMode ? MODAL_SECONDARY_BTN_CLASS : MODAL_PRIMARY_BTN_CLASS} w-full`}
        >
          <AppIcon icon={Sparkles} size={14} />
          <span>{isDemoMode ? tDemo.exitButtonSettings : tDemo.loadButton}</span>
        </button>
      </div>

      {/* Section: Backend Cloud Connection */}
      <div className="border-b border-border-subtle dark:border-gray-800 pb-5">
        <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <AppIcon icon={Cloud} size={14} className="text-accent" />
          <span>{tSettings.cloudConnection}</span>
        </h4>

        {!isServerOnline ? (
          <div className="p-3 bg-status-danger-subtle/60 dark:bg-rose-950/25 text-status-danger dark:text-rose-300 border border-status-danger/25 dark:border-rose-900/50 rounded-[var(--radius-card)] text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AppIcon icon={CloudOff} size={14} />
              <span>{tSettings.localModeOffline}</span>
            </div>
            <p className="leading-relaxed">
              {tSettings.localModeDesc}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {isLoggedIn ? (
              <div className="p-3.5 bg-status-success-subtle/60 dark:bg-emerald-950/25 text-status-success dark:text-emerald-300 border border-status-success/25 dark:border-emerald-900/50 rounded-[var(--radius-card)] text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AppIcon icon={CheckCircle} size={14} className="text-status-success dark:text-emerald-400" />
                    <span>{tSettings.connectedCloud}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1 text-[11px] bg-surface-card dark:bg-gray-800 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-750 px-2.5 py-1 rounded-[var(--radius-control)] transition-colors cursor-pointer"
                  >
                    <AppIcon icon={LogOut} size={12} />
                    <span>{tSettings.logout}</span>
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
                      <span>{tSettings.syncing}</span>
                    </>
                  ) : (
                    <>
                      <AppIcon icon={RefreshCw} size={13} />
                      <span>
                        {tSettings.importLocalData}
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
                    {tSettings.signIn}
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
                    {tSettings.signUp}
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
                    placeholder={tSettings.passwordPlaceholder}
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
                      ? tSettings.connect
                      : tSettings.registerAccount}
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
                {tSettings.subscriptionCredits}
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
                  ? tSettings.proComplimentary
                  : 'PRO'
                : tSettings.freeUpper}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-secondary dark:text-gray-300">
                {tSettings.tokenBalance}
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
                <span>{tSettings.upgradeToPro}</span>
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
                <span>{tSettings.manageSubscription}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Section: Public sharing of a resume version (lot 15, Pro) */}
      <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
            <AppIcon icon={Share2} size={14} className="text-accent" />
            <span>{tShare.shareSectionTitle}</span>
          </h4>
          {!canUseFeature('public_share') && <ProBadge />}
        </div>
        <p className="text-xs text-ink-muted dark:text-gray-400 leading-relaxed">
          {tShare.shareSectionDesc}
        </p>

        {!isServerOnline ? (
          <div className="p-3 bg-surface-subtle/70 dark:bg-gray-850 border border-border-default dark:border-gray-700 rounded-[var(--radius-card)] text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-ink-primary dark:text-gray-100">
              <AppIcon icon={CloudOff} size={14} className="text-ink-muted dark:text-gray-400" />
              <span>{tShare.cloudRequiredTitle}</span>
            </div>
            <p className="leading-relaxed text-ink-secondary dark:text-gray-300">
              {tShare.cloudRequiredDesc}
            </p>
          </div>
        ) : !isLoggedIn ? (
          <div className="p-3 bg-surface-subtle/70 dark:bg-gray-850 border border-border-default dark:border-gray-700 rounded-[var(--radius-card)] text-xs leading-relaxed text-ink-secondary dark:text-gray-300">
            {tShare.loginRequiredDesc}
          </div>
        ) : shareDataLoading ? (
          <div className="flex items-center gap-2 text-xs text-ink-muted dark:text-gray-400" aria-busy="true">
            <AppIcon icon={Loader2} size={14} className="animate-spin" />
            <span>{tShare.loading}</span>
          </div>
        ) : (
          <div className="space-y-3">
            {shareLoadError && (
              <p role="alert" className="text-xs text-status-danger dark:text-rose-300">
                {tShare.loadError}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="share-version-select" className={MODAL_LABEL_CLASS}>
                  {tShare.versionLabel}
                </label>
                <select
                  id="share-version-select"
                  value={shareVersionId}
                  onChange={(e) => setShareVersionId(e.target.value)}
                  disabled={shareVersions.length === 0}
                  className={MODAL_INPUT_CLASS}
                >
                  {shareVersions.length === 0 ? (
                    <option value="">{tShare.versionPlaceholder}</option>
                  ) : (
                    shareVersions.map((version) => (
                      <option key={version.id} value={version.id}>
                        {version.name}
                      </option>
                    ))
                  )}
                </select>
                {shareVersions.length === 0 && (
                  <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
                    {tShare.noVersions}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="share-duration-select" className={MODAL_LABEL_CLASS}>
                  {tShare.durationLabel}
                </label>
                <select
                  id="share-duration-select"
                  value={shareDuration}
                  onChange={(e) => setShareDuration(e.target.value as '7' | '30' | 'never')}
                  className={MODAL_INPUT_CLASS}
                >
                  <option value="7">{tShare.duration7}</option>
                  <option value="30">{tShare.duration30}</option>
                  <option value="never">{tShare.durationNever}</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="share-generate-btn"
                onClick={handleGenerateShareLink}
                disabled={isCreatingShare || !shareVersionId}
                className={MODAL_PRIMARY_BTN_CLASS}
              >
                <AppIcon
                  icon={isCreatingShare ? Loader2 : Share2}
                  size={14}
                  className={isCreatingShare ? 'animate-spin' : ''}
                />
                <span>{isCreatingShare ? tShare.generating : tShare.generate}</span>
              </button>
              {!canUseFeature('public_share') && (
                <span className="text-[11px] text-ink-muted dark:text-gray-400 inline-flex items-center gap-1">
                  <AppIcon icon={Crown} size={12} className="text-amber-500 shrink-0" />
                  {tShare.requiresPro}
                </span>
              )}
            </div>

            <div className="space-y-2">
              <h5 className="text-xs font-semibold text-ink-secondary dark:text-gray-300">
                {tShare.activeLinksTitle}
              </h5>
              {shareLinks.length === 0 ? (
                <p className="text-xs text-ink-muted dark:text-gray-400">{tShare.noLinks}</p>
              ) : (
                <ul className="space-y-2">
                  {shareLinks.map((link) => {
                    const token = shareTokens[link.id];
                    const url = token ? buildShareUrl(token) : '';
                    const isRevoking = revokingShareId === link.id;
                    const isCopied = copiedShareId === link.id;
                    return (
                      <li
                        key={link.id}
                        className="p-2.5 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-700 bg-surface-subtle/60 dark:bg-gray-850/60 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink-primary dark:text-gray-100 truncate">
                            {link.versionName || '—'}
                          </span>
                          <span className="text-[11px] text-ink-muted dark:text-gray-400 whitespace-nowrap">
                            {formatShareExpiry(link.expiresAt, language)}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-muted dark:text-gray-400">
                          <span className="inline-flex items-center gap-1">
                            <AppIcon icon={Calendar} size={11} className="shrink-0" />
                            {formatShareDate(link.createdAt, language)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <AppIcon icon={Eye} size={11} className="shrink-0" />
                            {tShare.viewsLabel.replace('{count}', String(link.viewCount ?? 0))}
                          </span>
                        </div>
                        {url ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              readOnly
                              value={url}
                              aria-label={tShare.shareUrlAria}
                              onFocus={(e) => e.currentTarget.select()}
                              className="flex-1 min-w-0 px-2 py-1.5 text-[11px] bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] truncate"
                            />
                            <button
                              type="button"
                              onClick={() => void handleCopyShareUrl(link.id, url)}
                              aria-label={tShare.copyAria}
                              className={`${MODAL_SECONDARY_BTN_CLASS} !px-2.5 !py-1.5`}
                            >
                              <AppIcon icon={isCopied ? CheckCircle : Copy} size={13} />
                              <span className="hidden sm:inline">
                                {isCopied ? tShare.copied : tShare.copy}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <p className="text-[11px] text-ink-muted dark:text-gray-400 leading-snug">
                            {tShare.linkUrlUnavailable}
                          </p>
                        )}
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleRevokeShareLink(link.id)}
                            disabled={isRevoking}
                            aria-label={tShare.revokeAria}
                            className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-[var(--radius-control)] border border-status-danger/30 dark:border-rose-900/60 bg-status-danger-subtle/70 dark:bg-rose-950/30 text-status-danger dark:text-rose-300 hover:bg-status-danger-subtle dark:hover:bg-rose-950/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <AppIcon
                              icon={isRevoking ? Loader2 : Trash2}
                              size={12}
                              className={isRevoking ? 'animate-spin' : ''}
                            />
                            <span>{isRevoking ? tShare.revoking : tShare.revoke}</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Section: Account & Personal Data (RGPD) */}
      <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
        <h4 className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
          <AppIcon icon={Cloud} size={14} className="text-accent" />
          <span>
            {tSettings.accountPersonalData}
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
                    ? tSettings.exporting
                    : tSettings.exportMyData}
                </span>
              </button>
              <button
                type="button"
                onClick={openDeleteAccountModal}
                className="btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border border-status-danger/30 dark:border-rose-900/60 bg-status-danger-subtle/70 hover:bg-status-danger-subtle dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-status-danger dark:text-rose-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-status-danger"
              >
                <AppIcon icon={Trash2} size={14} />
                <span>{tSettings.deleteMyAccount}</span>
              </button>
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 leading-relaxed">
              {tSettings.gdprExportDesc}
            </p>
          </>
        ) : (
          <p className="text-xs text-ink-muted dark:text-gray-400 leading-relaxed">
            {tSettings.gdprOfflineDesc}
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
          {tSettings.aiProvider}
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
                    ? tSettings.keyConfigured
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
              {tSettings.baseUrl}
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
          {tSettings.keyStorageDesc}
        </p>
      </div>

      {/* Section: Provider Model Selection */}
      <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
            <AppIcon icon={Cpu} size={14} className="text-accent" />
            <span>{tSettings.aiModel.replace('{name}', providerInfo.name)}</span>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshModels()}
              disabled={isRefreshingModels}
              data-testid="refresh-llm-models-btn"
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-800 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-750 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <AppIcon
                icon={RefreshCw}
                size={11}
                className={isRefreshingModels ? 'animate-spin' : ''}
              />
              <span>
                {isRefreshingModels ? tSettings.refreshingModels : tSettings.refreshModels}
              </span>
            </button>
            <span className="text-[11px] font-mono text-ink-muted dark:text-gray-400">
              {currentDraft.isCustomModel
                ? tSettings.customModel
                : currentDraft.selectedModel}
            </span>
          </div>
        </div>

        {(modelsRefreshNotice || cachedEntry) && !modelsRefreshError && (
          <p className="text-[11px] text-status-success dark:text-emerald-400">
            {modelsRefreshNotice ||
              tSettings.modelsFetchedDynamic.replace('{count}', String(cachedEntry?.models.length ?? 0))}
          </p>
        )}
        {modelsRefreshError && (
          <p
            role="alert"
            className="text-[11px] text-status-danger dark:text-rose-300 bg-status-danger-subtle/60 dark:bg-rose-950/30 border border-status-danger/20 dark:border-rose-900/50 rounded-[var(--radius-control)] px-2.5 py-1.5"
          >
            {modelsRefreshError}
          </p>
        )}

        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {displayedModels.map((model) => {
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
                  <div className="flex items-center gap-2 flex-wrap">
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
                {tSettings.specifyCustomModel}
              </span>
            </button>
            {currentDraft.isCustomModel && (
              <input
                type="text"
                value={currentDraft.customModelInput}
                onChange={(e) => updateCurrentDraft({ customModelInput: e.target.value })}
                placeholder={`ex: ${displayedModels.slice(0, 3).map((m) => m.id).join(', ')}`}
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
          <span>{tSettings.localStorageManagement}</span>
        </h4>

        <div className="space-y-2">
          <div className="flex justify-between text-xs text-ink-muted dark:text-gray-400">
            <span>{tSettings.totalUsage}</span>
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
                {tSettings.cvHistory}
              </span>
              <span className="text-xs font-semibold text-ink-primary dark:text-gray-200">
                {historySize.toFixed(1)} KB
              </span>
            </div>
            <div className="p-2.5 bg-surface-subtle/60 dark:bg-gray-950 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 text-center">
              <span className="block text-[10px] text-ink-muted dark:text-gray-400 uppercase font-semibold tracking-wider">
                {tSettings.tracker}
              </span>
              <span className="text-xs font-semibold text-ink-primary dark:text-gray-200">
                {trackerSize.toFixed(1)} KB
              </span>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-ink-muted dark:text-gray-400 leading-relaxed">
          {tSettings.localBackupDesc}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportFullBackup}
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 bg-accent-subtle/70 hover:bg-accent-subtle dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 text-accent dark:text-indigo-300 rounded-[var(--radius-control)] text-xs font-semibold border border-accent-border dark:border-indigo-800/70 transition-colors cursor-pointer"
            title={
              tSettings.exportBackupTitle
            }
          >
            <AppIcon icon={Download} size={14} />
            <span>{tSettings.exportBackup}</span>
          </button>
          <label
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 bg-status-success-subtle/70 hover:bg-status-success-subtle dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-status-success dark:text-emerald-300 rounded-[var(--radius-control)] text-xs font-semibold border border-status-success/30 dark:border-emerald-800/70 transition-colors cursor-pointer"
            title={
              tSettings.importBackupTitle
            }
          >
            <AppIcon icon={Upload} size={14} />
            <span>{tSettings.importBackup}</span>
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
            aria-label={tSettings.confirmReset}
            className="anim-section-enter p-3.5 rounded-[var(--radius-card)] bg-status-danger-subtle/70 dark:bg-rose-950/35 border border-status-danger/30 dark:border-rose-900/60 space-y-2.5"
          >
            <p className="text-xs font-medium text-status-danger dark:text-rose-200 leading-relaxed">
              {tSettings.clearAllWarning}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className={MODAL_SECONDARY_BTN_CLASS}
              >
                {tSettings.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAllData}
                className="px-3 py-1.5 rounded-[var(--radius-control)] bg-status-danger hover:opacity-90 text-white text-xs font-semibold transition-opacity cursor-pointer"
              >
                {tSettings.confirmDeleteAll}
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
            <span>{tSettings.clearAllData}</span>
          </button>
        )}
      </div>
    </Modal>
    <Modal
      isOpen={isDeleteAccountOpen}
      onClose={closeDeleteAccountModal}
      closeDisabled={isDeletingAccount}
      title={tSettings.deleteMyAccount}
      icon={Trash2}
      iconClassName="text-status-danger shrink-0"
      size="md"
      language={language}
    >
      <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
        <div className="p-3 rounded-[var(--radius-card)] bg-status-danger-subtle/70 dark:bg-rose-950/35 border border-status-danger/30 dark:border-rose-900/60 text-xs text-status-danger dark:text-rose-200 leading-relaxed space-y-1.5">
          <p className="font-semibold">
            {tSettings.deleteIrreversible}
          </p>
          <p>
            {tSettings.deleteAccountDetails}
          </p>
        </div>
        <div>
          <label className={MODAL_LABEL_CLASS} htmlFor="delete-account-password">
            {tSettings.currentPassword}
          </label>
          <input
            id="delete-account-password"
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            className={MODAL_INPUT_CLASS}
            placeholder={tSettings.enterPassword}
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
            {tSettings.cancel}
          </button>
          <button
            type="submit"
            disabled={isDeletingAccount || !deletePassword}
            className="btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] bg-status-danger hover:opacity-90 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeletingAccount && <AppIcon icon={Loader2} size={14} className="animate-spin" />}
            <span>
              {isDeletingAccount
                ? tSettings.deleting
                : tSettings.deletePermanently}
            </span>
          </button>
        </div>
      </form>
    </Modal>
    {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />}
    </>
  );
}
