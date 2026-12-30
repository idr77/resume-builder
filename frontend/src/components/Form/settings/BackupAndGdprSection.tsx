import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Database,
  Download,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { getTranslation } from '../../../i18n/translations';
import type { Language } from '../../../types/resume';
import { apiService } from '../../../utils/apiService';
import {
  buildFullBackupPayload,
  restoreFullBackupPayload,
} from '../../../utils/backupService';
import { readLocalToolkitSnapshot } from '../../../utils/toolkitSync';
import { formatPedagogicalError } from '../../../utils/errorHelpers';
import { clearLlmProviderSettings } from '../../../utils/llmApiService';
import type { ToastInput } from '../../../utils/toastQueue';
import {
  UI_MODE_STORAGE_KEY,
  setUiMode as persistUiMode,
} from '../../../utils/uiMode';
import { AppIcon } from '../../Common/AppIcon';
import { ErrorState } from '../../Common/ErrorState';
import {
  Modal,
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../../Common/Modal';
import { SETTINGS_SECTION_TITLE_CLASS } from './settingsStyles';
import { useEntitlements } from '../../Billing/EntitlementsContext';

export interface GdprAccountSectionProps {
  isOpen: boolean;
  language: Language;
  isServerOnline: boolean;
  isLoggedIn: boolean;
  onOpenDeleteAccount: () => void;
  pushToast: (input: ToastInput) => string;
}

export function GdprAccountSection({
  isOpen,
  language,
  isServerOnline,
  isLoggedIn,
  onOpenDeleteAccount,
  pushToast,
}: GdprAccountSectionProps) {
  const [isExportingAccount, setIsExportingAccount] = useState(false);
  const tSettings = getTranslation(language).form.settings;

  useEffect(() => {
    if (!isOpen) return;
    // Réinitialisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setIsExportingAccount(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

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

  return (
    <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
      <h4 className={SETTINGS_SECTION_TITLE_CLASS}>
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
              onClick={onOpenDeleteAccount}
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
  );
}

export interface LocalBackupSectionProps {
  isOpen: boolean;
  language: Language;
  isServerOnline: boolean;
  isLoggedIn: boolean;
  storageSize: number;
  historySize: number;
  trackerSize: number;
  pushToast: (input: ToastInput) => string;
}

export function LocalBackupSection({
  isOpen,
  language,
  isServerOnline,
  isLoggedIn,
  storageSize,
  historySize,
  trackerSize,
  pushToast,
}: LocalBackupSectionProps) {
  const [backupError, setBackupError] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const { canUseFeature } = useEntitlements();
  const tSettings = getTranslation(language).form.settings;

  useEffect(() => {
    if (!isOpen) return;
    // Réinitialisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setBackupError('');
      setConfirmClearAll(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const handleExportFullBackup = () => {
    const backup = buildFullBackupPayload();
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

  const handleImportFullBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error(
            tSettings.invalidBackup
          );
        }
        restoreFullBackupPayload(parsed);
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
          if (canUseFeature('toolkit_cloud_sync')) {
            await apiService.syncToolkitSnapshot(readLocalToolkitSnapshot());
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
    <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
      <h4 className={SETTINGS_SECTION_TITLE_CLASS}>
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
  );
}

export interface DeleteAccountModalProps {
  isOpen: boolean;
  language: Language;
  onClose: () => void;
  onDeleted: () => void;
  pushToast: (input: ToastInput) => string;
}

export function DeleteAccountModal({
  isOpen,
  language,
  onClose,
  onDeleted,
  pushToast,
}: DeleteAccountModalProps) {
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteAccountError, setDeleteAccountError] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const tSettings = getTranslation(language).form.settings;

  useEffect(() => {
    if (!isOpen) return;
    // Réinitialisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setDeletePassword('');
      setDeleteAccountError('');
      setIsDeletingAccount(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const handleClose = () => {
    if (isDeletingAccount) return;
    setDeletePassword('');
    setDeleteAccountError('');
    onClose();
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
      setDeletePassword('');
      onDeleted();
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

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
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
            onClick={handleClose}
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
  );
}
