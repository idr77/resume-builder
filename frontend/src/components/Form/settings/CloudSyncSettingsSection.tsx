import React, { useEffect, useState } from 'react';
import {
  CheckCircle,
  Cloud,
  CloudOff,
  Crown,
  ExternalLink,
  Loader2,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { getTranslation } from '../../../i18n/translations';
import type { Language } from '../../../types/resume';
import { apiService } from '../../../utils/apiService';
import { readLocalToolkitSnapshot } from '../../../utils/toolkitSync';
import { formatPedagogicalError } from '../../../utils/errorHelpers';
import {
  LLM_PROVIDER_IDS,
  getLlmApiKey,
  type LlmProviderId,
} from '../../../utils/llmApiService';
import type { ToastInput } from '../../../utils/toastQueue';
import { useEntitlements } from '../../Billing/EntitlementsContext';
import { AppIcon } from '../../Common/AppIcon';
import { ErrorState } from '../../Common/ErrorState';
import {
  MODAL_INPUT_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../../Common/Modal';
import {
  SETTINGS_SECTION_TITLE_CLASS,
  type LlmProviderDraft,
} from './settingsStyles';

export interface CloudSyncSettingsSectionProps {
  isOpen: boolean;
  language: Language;
  isServerOnline: boolean;
  isLoggedIn: boolean;
  authEmail: string;
  providerDrafts: Record<LlmProviderId, LlmProviderDraft>;
  onAuthSuccess: (email: string) => void;
  onLoggedOut: () => void;
  onStorageSizesChanged: () => void;
  onCloseModal: () => void;
  pushToast: (input: ToastInput) => string;
}

export function CloudSyncSettingsSection({
  isOpen,
  language,
  isServerOnline,
  isLoggedIn,
  authEmail,
  providerDrafts,
  onAuthSuccess,
  onLoggedOut,
  onStorageSizesChanged,
  onCloseModal,
  pushToast,
}: CloudSyncSettingsSectionProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);

  const {
    entitlements,
    isPro,
    freemiumEnabled,
    stripeConfigured,
    canUseFeature,
    openUpgradeModal,
  } = useEntitlements();

  const tSettings = getTranslation(language).form.settings;

  useEffect(() => {
    if (!isOpen) return;
    // Réinitialisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setAuthError('');
      setSyncError('');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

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
      onAuthSuccess(apiService.getEmail());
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
    onLoggedOut();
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

      if (canUseFeature('toolkit_cloud_sync')) {
        await apiService.syncToolkitSnapshot(readLocalToolkitSnapshot());
      }

      pushToast({
        variant: 'success',
        message:
          tSettings.syncedCloud,
      });

      onStorageSizesChanged();
      setTimeout(() => {
        window.location.reload();
      }, 900);
    } catch (e: unknown) {
      setSyncError((e instanceof Error ? e.message : null) || 'network');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <>
      {/* Section: Backend Cloud Connection */}
      <div className="border-b border-border-subtle dark:border-gray-800 pb-5">
        <h4 className={`${SETTINGS_SECTION_TITLE_CLASS} mb-3`}>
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
                  onCloseModal();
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
    </>
  );
}

export default CloudSyncSettingsSection;
