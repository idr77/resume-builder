import React, { useState, useEffect, useRef } from 'react';
import type { ResumeData } from '../../types/resume';
import {
  Save,
  FolderOpen,
  Copy,
  Trash2,
  Database,
  ChevronDown,
  ChevronUp,
  Cloud,
  Star,
  Lock,
  Unlock,
  Edit2,
  Plus,
  Check,
  X,
  GitCompareArrows,
} from 'lucide-react';
import { compressImage } from '../../utils/imageCompressor';
import { apiService, type SavedVersion } from '../../utils/apiService';
import { formatVersionUpdatedAt } from '../../utils/syncHelpers';
import { BillingApiError } from '../../types/billing';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { getTranslation } from '../../i18n/translations';
import {
  UNDO_TOAST_DURATION_MS,
  restoreItemAtIndex,
  type ToastInput,
} from '../../utils/toastQueue';
import { AppIcon, type WorkflowNavTab } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import { ErrorState } from '../Common/ErrorState';
import {
  Modal,
  MODAL_INPUT_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../Common/Modal';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import { createTimestampValue } from '../../utils/idHelpers';
import { partitionDemoVersions } from '../../utils/demoData';
import { VersionDiffModal } from './VersionDiffModal';

interface Props {
  data: ResumeData;
  onLoad: (loadedData: ResumeData) => void;
  language: 'en' | 'fr';
  activeVersion: { id: string; name: string; isLocked?: boolean } | null;
  setActiveVersion: (ver: { id: string; name: string; isLocked?: boolean } | null) => void;
  isOpenModal?: boolean;
  onCloseModal?: () => void;
  onNavigateWorkflow?: (tab: WorkflowNavTab) => void;
  initialVersions?: SavedVersion[];
}

export default function VersionManager({
  data,
  onLoad,
  language,
  activeVersion,
  setActiveVersion,
  isOpenModal,
  onCloseModal,
  onNavigateWorkflow,
  initialVersions,
}: Props) {
  const [versions, setVersions] = useState<SavedVersion[]>(initialVersions ?? []);
  const { entitlements, freemiumEnabled, isPro, canUseFeature, openUpgradeModal } = useEntitlements();
  const [newVersionName, setNewVersionName] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const [isCloud, setIsCloud] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [versionError, setVersionError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);
  const [defaultVersionId, setDefaultVersionId] = useState<string | null>(() => {
    return localStorage.getItem('ats_default_cv_version_id');
  });

  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const pendingCloudDeletesRef = useRef<Set<string>>(new Set());
  const versionNameInputRef = useRef<HTMLInputElement>(null);

  const t = getTranslation(language).form.versionManager;

  const buildNextStepAction = (targetTab: WorkflowNavTab, label: string) => {
    if (!onNavigateWorkflow) return undefined;
    return {
      label,
      onClick: () => {
        onCloseModal?.();
        onNavigateWorkflow(targetTab);
      },
    };
  };

  const handleSetDefault = (versionId: string) => {
    if (defaultVersionId === versionId) {
      localStorage.removeItem('ats_default_cv_version_id');
      setDefaultVersionId(null);
      pushToast({
        variant: 'info',
        message: t.defaultRemovedTitle,
        description: t.defaultRemovedDesc,
      });
    } else {
      localStorage.setItem('ats_default_cv_version_id', versionId);
      setDefaultVersionId(versionId);
      pushToast({
        variant: 'success',
        message: t.defaultSet,
      });
    }
  };

  // Safe wrapper for localStorage.setItem to handle quota errors
  const safeSetLocalStorage = (key: string, value: string): boolean => {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e: unknown) {
      const err = e as { name?: string; code?: number };
      if (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014) {
        // Reactive Pruning: Try to delete the oldest version (not 'initial') to free space
        try {
          const stored = localStorage.getItem('ats_resumes_history');
          if (stored) {
            const parsed = JSON.parse(stored) as SavedVersion[];
            const nonInitial = parsed.filter((v) => v.id !== 'initial');
            if (nonInitial.length > 0) {
              const oldest = nonInitial[nonInitial.length - 1];
              const updatedVersions = parsed.filter((v) => v.id !== oldest.id);

              // Save the pruned versions list to free space
              localStorage.setItem('ats_resumes_history', JSON.stringify(updatedVersions));
              setVersions(updatedVersions);

              // Retry saving the original request
              localStorage.setItem(key, value);

              showNotification(
                t.quotaCleaned.replace('{name}', oldest.name),
                'warning'
              );
              return true;
            }
          }
        } catch (pruneErr) {
          console.error('Failed to auto-prune on QuotaExceededError:', pruneErr);
        }

        const errorMsg =
          t.quotaErrorDesc;
        pushToast({
          variant: 'error',
          message: t.quotaErrorTitle,
          description: errorMsg,
        });
      } else {
        console.error('LocalStorage write failed:', e);
      }
      return false;
    }
  };

  // Load versions on mount and listen for external changes
  // (effet déclaré après `loadVersions` pour respecter l'ordre de déclaration)

  const loadVersions = async () => {
    setIsLoading(true);
    setVersionError(null);
    try {
      const online = await apiService.checkHealth();
      if (online && apiService.isLoggedIn()) {
        const cloudVersions = await apiService.fetchVersions();
        const { kept: realCloudVersions } = partitionDemoVersions(
          cloudVersions.filter((v) => !pendingCloudDeletesRef.current.has(v.id))
        );
        const visibleCloudVersions = realCloudVersions;
        setVersions(visibleCloudVersions);
        setIsCloud(true);
        if (!activeVersion && visibleCloudVersions.length > 0) {
          setActiveVersion({
            id: visibleCloudVersions[0].id,
            name: visibleCloudVersions[0].name,
            isLocked: visibleCloudVersions[0].isLocked,
          });
        }
        setIsLoading(false);
        return;
      }
    } catch (e) {
      console.warn('Backend server offline or unauthenticated. Falling back to local storage.', e);
    }

    // Fallback to Local Storage
    setIsCloud(false);
    try {
      const stored = localStorage.getItem('ats_resumes_history');
      if (stored) {
        const parsed = JSON.parse(stored) as SavedVersion[];
        const { kept: realVersions, removed: legacyDemoVersions } = partitionDemoVersions(parsed);
        if (legacyDemoVersions.length > 0) {
          safeSetLocalStorage('ats_resumes_history', JSON.stringify(realVersions));
          const removedIds = new Set(legacyDemoVersions.map((v) => v.id));
          const defaultId = localStorage.getItem('ats_default_cv_version_id');
          if (defaultId && removedIds.has(defaultId)) {
            localStorage.removeItem('ats_default_cv_version_id');
          }
        }
        setVersions(realVersions);
        if (!activeVersion && realVersions.length > 0) {
          setActiveVersion({ id: realVersions[0].id, name: realVersions[0].name, isLocked: realVersions[0].isLocked });
        }
        // Run migration in background to compress any huge legacy base64 photos
        runBackgroundMigration(realVersions);
      } else {
        // Create an initial version if empty
        const initial: SavedVersion = {
          id: 'initial',
          name: t.initialVersion,
          updatedAt: new Date().toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          data: data,
          isLocked: false,
        };
        safeSetLocalStorage('ats_resumes_history', JSON.stringify([initial]));
        setVersions([initial]);
        if (!activeVersion) {
          setActiveVersion({ id: 'initial', name: initial.name, isLocked: false });
        }
      }
    } catch (e) {
      console.error('Error loading local versions', e);
      setVersionError(
        t.loadLocalFailed
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Load versions on mount and listen for external changes
  useEffect(() => {
    // Chargement initial différé d'un tick pour éviter les rendus en cascade.
    const timer = window.setTimeout(() => {
      void loadVersions();
    }, 0);

    const handleHistoryChanged = () => {
      void loadVersions();
    };
    window.addEventListener('ats_resumes_history_changed', handleHistoryChanged);
    window.addEventListener('storage', handleHistoryChanged);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('ats_resumes_history_changed', handleHistoryChanged);
      window.removeEventListener('storage', handleHistoryChanged);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chargement initial unique (données stables au montage)
  }, []);

  async function runBackgroundMigration(storedVersions: SavedVersion[]) {
    let hasChanges = false;
    const migrated = await Promise.all(
      storedVersions.map(async (v) => {
        const photo = v.data?.personalInfo?.photoUrl;
        // If version has a large Base64 photo string (> 70KB)
        if (photo && photo.startsWith('data:image/') && photo.length > 70000) {
          try {
            console.log(`Migrating version "${v.name}" - compressing large profile photo...`);
            const compressed = await compressImage(photo);
            hasChanges = true;
            return {
              ...v,
              data: {
                ...v.data,
                personalInfo: {
                  ...v.data.personalInfo,
                  photoUrl: compressed,
                },
              },
            };
          } catch (err) {
            console.error(`Failed to compress photo in version "${v.name}":`, err);
            return v;
          }
        }
        return v;
      })
    );

    if (hasChanges) {
      console.log('Background migration complete - saving compressed versions to localStorage');
      safeSetLocalStorage('ats_resumes_history', JSON.stringify(migrated));
      setVersions(migrated);
    }
  }

  const MAX_VERSIONS = 10;

  const pruneHistoryList = (list: SavedVersion[]): SavedVersion[] => {
    if (list.length <= MAX_VERSIONS) return list;
    const initialVersion = list.find((v) => v.id === 'initial');
    const others = list.filter((v) => v.id !== 'initial');
    const allowedOthersCount = initialVersion ? MAX_VERSIONS - 1 : MAX_VERSIONS;
    const keptOthers = others.slice(0, allowedOthersCount);
    return initialVersion ? [initialVersion, ...keptOthers] : keptOthers;
  };

  const filterVisibleCloudVersions = (list: SavedVersion[]): SavedVersion[] =>
    list.filter((v) => !pendingCloudDeletesRef.current.has(v.id));

  function showNotification(
    msg: string,
    variant: ToastInput['variant'] = 'info',
    action?: ToastInput['action']
  ) {
    pushToast({
      variant,
      message: msg,
      action,
    });
  }

  const handleManualUpdate = async () => {
    if (!activeVersion) return;
    setIsLoading(true);
    const targetData = {
      ...data,
      styleSettings: data.styleSettings || {
        template: 'classic',
        themeColor: 'slate',
        fontFamily: 'Helvetica',
        fontSize: 'medium',
      },
    };

    try {
      if (isCloud) {
        await apiService.saveVersion(activeVersion.name, targetData, activeVersion.isLocked);
        const cloudVersions = filterVisibleCloudVersions(await apiService.fetchVersions());
        setVersions(cloudVersions);
        showNotification(
          t.savedCloud,
          'success',
          buildNextStepAction('preview', t.nextStepPreviewPdf)
        );
      } else {
        const stored = localStorage.getItem('ats_resumes_history');
        if (stored) {
          const parsed = JSON.parse(stored) as SavedVersion[];
          const updated = parsed.map((v) =>
            v.id === activeVersion.id
              ? {
                  ...v,
                  data: targetData,
                  updatedAt: new Date().toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                }
              : v
          );
          if (safeSetLocalStorage('ats_resumes_history', JSON.stringify(updated))) {
            setVersions(updated);
            showNotification(
              t.savedLocal,
              'success',
              buildNextStepAction('preview', t.nextStepPreviewPdf)
            );
          }
        }
      }
    } catch (err) {
      setVersionError(err instanceof Error ? err.message : 'network');
      showNotification(t.updateFailed, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVersionName.trim()) return;

    const trimmedName = newVersionName.trim();
    const isExistingName = versions.some((v) => v.name === trimmedName);
    if (
      freemiumEnabled &&
      !isPro &&
      !isExistingName &&
      entitlements.maxVersions > 0 &&
      versions.length >= entitlements.maxVersions
    ) {
      openUpgradeModal('unlimited_versions');
      return;
    }
    const targetData = {
      ...data,
      styleSettings: data.styleSettings || {
        template: 'classic',
        themeColor: 'slate',
        fontFamily: 'Helvetica',
        fontSize: 'medium',
      },
    };

    if (isCloud) {
      setIsLoading(true);
      try {
        const saved = await apiService.saveVersion(trimmedName, targetData);
        const cloudVersions = filterVisibleCloudVersions(await apiService.fetchVersions());
        setVersions(cloudVersions);
        const matched = cloudVersions.find((v) => v.name === trimmedName);
        if (matched) {
          setActiveVersion({ id: matched.id, name: matched.name, isLocked: matched.isLocked });
        } else {
          setActiveVersion({ id: saved.id, name: saved.name, isLocked: saved.isLocked });
        }
        setNewVersionName('');
        showNotification(
          t.versionSavedCloud.replace('{name}', trimmedName),
          'success',
          buildNextStepAction('ats', 'Matching ATS')
        );
      } catch (err) {
        if (err instanceof BillingApiError) {
          openUpgradeModal('unlimited_versions', err.message);
        } else {
          setVersionError(err instanceof Error ? err.message : 'network');
          showNotification(t.cloudSaveFailed, 'error');
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Local Storage Save
    const newVersion: SavedVersion = {
      id: createTimestampValue(),
      name: trimmedName,
      updatedAt: new Date().toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      data: targetData,
      isLocked: false,
    };

    const updated = pruneHistoryList([newVersion, ...versions.filter((v) => v.name !== newVersion.name)]);
    if (safeSetLocalStorage('ats_resumes_history', JSON.stringify(updated))) {
      setVersions(updated);
      setActiveVersion({ id: newVersion.id, name: newVersion.name, isLocked: false });
      setNewVersionName('');
      showNotification(
        t.versionSavedLocal.replace('{name}', trimmedName),
        'success',
        buildNextStepAction('ats', 'Matching ATS')
      );
    }
  };

  const handleLoad = (version: SavedVersion) => {
    onLoad(version.data);
    setActiveVersion({ id: version.id, name: version.name, isLocked: version.isLocked });
    showNotification(
      t.versionLoaded.replace('{name}', version.name),
      'success',
      buildNextStepAction('preview', t.nextStepPreviewPdf)
    );
  };

  const handleDuplicate = async (version: SavedVersion) => {
    const duplicatedName = `${version.name} (${t.copy})`;

    if (isCloud) {
      setIsLoading(true);
      try {
        const saved = await apiService.saveVersion(duplicatedName, version.data);
        const cloudVersions = filterVisibleCloudVersions(await apiService.fetchVersions());
        setVersions(cloudVersions);
        const matched = cloudVersions.find((v) => v.name === duplicatedName);
        if (matched) {
          setActiveVersion({ id: matched.id, name: matched.name, isLocked: matched.isLocked });
        } else {
          setActiveVersion({ id: saved.id, name: saved.name, isLocked: saved.isLocked });
        }
        showNotification(
          t.duplicated.replace('{name}', duplicatedName),
          'success',
          buildNextStepAction('editor', t.nextStepEditCv)
        );
      } catch (err) {
        if (err instanceof BillingApiError) {
          openUpgradeModal('unlimited_versions', err.message);
        } else {
          showNotification(t.cloudDuplicateFailed, 'error');
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Local Storage Duplicate
    const duplicated: SavedVersion = {
      id: createTimestampValue(),
      name: duplicatedName,
      updatedAt: new Date().toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      data: version.data,
      isLocked: false,
    };
    const updated = pruneHistoryList([duplicated, ...versions]);
    if (safeSetLocalStorage('ats_resumes_history', JSON.stringify(updated))) {
      setVersions(updated);
      setActiveVersion({ id: duplicated.id, name: duplicated.name, isLocked: false });
      showNotification(
        t.duplicated.replace('{name}', duplicatedName),
        'success',
        buildNextStepAction('editor', t.nextStepEditCv)
      );
    }
  };

  const handleStartRename = (id: string, currentName: string) => {
    if (id === 'initial') {
      showNotification(
        t.cannotRenameInitial,
        'warning'
      );
      return;
    }
    setRenamingId(id);
    setRenameDraft(currentName);
  };

  const handleCancelRename = () => {
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleConfirmRename = async (id: string, currentName: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed || trimmed === currentName) {
      handleCancelRename();
      return;
    }

    // Check if duplicate name in local state
    const isDuplicate = versions.some(
      (v) => v.id !== id && v.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      showNotification(
        t.duplicateName,
        'warning'
      );
      return;
    }

    setIsLoading(true);
    setVersionError(null);
    try {
      if (isCloud) {
        const target = versions.find((v) => v.id === id);
        if (target) {
          // 1. Save new version under the new name
          const saved = await apiService.saveVersion(trimmed, target.data, target.isLocked);
          // 2. Delete the old version
          await apiService.deleteVersion(id);

          // Refresh from cloud to get updated IDs and order
          const cloudVersions = filterVisibleCloudVersions(await apiService.fetchVersions());
          setVersions(cloudVersions);

          // If the renamed version was the active one, update its name and active state
          if (activeVersion?.id === id) {
            const matched = cloudVersions.find((v) => v.name === trimmed);
            setActiveVersion({
              id: matched ? matched.id : saved.id,
              name: trimmed,
              isLocked: matched ? matched.isLocked : saved.isLocked,
            });
          }
          showNotification(
            t.renamed.replace('{name}', trimmed),
            'success'
          );
        }
      } else {
        // Local Storage Rename
        const stored = localStorage.getItem('ats_resumes_history');
        if (stored) {
          const parsed = JSON.parse(stored) as SavedVersion[];
          const updated = parsed.map((v) =>
            v.id === id
              ? {
                  ...v,
                  name: trimmed,
                  updatedAt: new Date().toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                }
              : v
          );
          if (safeSetLocalStorage('ats_resumes_history', JSON.stringify(updated))) {
            setVersions(updated);
            if (activeVersion?.id === id) {
              setActiveVersion({ ...activeVersion, name: trimmed });
            }
            showNotification(
              t.renamed.replace('{name}', trimmed),
              'success'
            );
          }
        }
      }

      handleCancelRename();
      // Dispatch storage change event to sync with other components
      window.dispatchEvent(new Event('ats_resumes_history_changed'));
    } catch (err) {
      setVersionError(err instanceof Error ? err.message : 'network');
      showNotification(t.renameFailed, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = (id: string, name: string) => {
    if (id === 'initial') {
      showNotification(
        t.cannotDeleteInitial,
        'warning'
      );
      return;
    }

    const deletedIndex = versions.findIndex((v) => v.id === id);
    if (deletedIndex === -1) return;

    const deletedVersion = versions[deletedIndex];
    if (deletedVersion.isLocked) return;

    const wasActive = activeVersion?.id === id;
    const previousActive = activeVersion;
    const wasDefault = defaultVersionId === id;
    const remainingVersions = versions.filter((v) => v.id !== id);

    if (!isCloud) {
      if (!safeSetLocalStorage('ats_resumes_history', JSON.stringify(remainingVersions))) {
        return;
      }
    } else {
      pendingCloudDeletesRef.current.add(id);
    }

    setVersions(remainingVersions);
    if (wasDefault) {
      localStorage.removeItem('ats_default_cv_version_id');
      setDefaultVersionId(null);
    }
    if (wasActive && remainingVersions.length > 0) {
      setActiveVersion({
        id: remainingVersions[0].id,
        name: remainingVersions[0].name,
        isLocked: remainingVersions[0].isLocked,
      });
      onLoad(remainingVersions[0].data);
    }

    const restoreDeletedVersion = () => {
      pendingCloudDeletesRef.current.delete(id);

      if (!isCloud) {
        let baseList = remainingVersions;
        try {
          const stored = localStorage.getItem('ats_resumes_history');
          if (stored) {
            baseList = JSON.parse(stored) as SavedVersion[];
          }
        } catch {
          // Fallback to remainingVersions snapshot
        }
        const restored = restoreItemAtIndex(baseList, deletedVersion, deletedIndex, (v) => v.id);
        safeSetLocalStorage('ats_resumes_history', JSON.stringify(restored));
        setVersions(restored);
      } else {
        setVersions((prev) =>
          restoreItemAtIndex(prev, deletedVersion, deletedIndex, (v) => v.id)
        );
      }

      if (wasDefault) {
        localStorage.setItem('ats_default_cv_version_id', deletedVersion.id);
        setDefaultVersionId(deletedVersion.id);
      }
      if (wasActive && previousActive) {
        setActiveVersion(previousActive);
        onLoad(deletedVersion.data);
      }
    };

    pushToast({
      variant: 'warning',
      message: t.deleted.replace('{name}', name),
      description: t.deletedUndoHint,
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: restoreDeletedVersion,
      onCommit: isCloud
        ? async () => {
            pendingCloudDeletesRef.current.delete(id);
            try {
              const success = await apiService.deleteVersion(id);
              if (!success) {
                throw new Error('Delete failed');
              }
            } catch {
              setVersions((prev) =>
                restoreItemAtIndex(prev, deletedVersion, deletedIndex, (v) => v.id)
              );
              if (wasDefault) {
                localStorage.setItem('ats_default_cv_version_id', deletedVersion.id);
                setDefaultVersionId(deletedVersion.id);
              }
              pushToast({
                variant: 'error',
                message: t.cloudDeleteFailed,
              });
            }
          }
        : undefined,
    });
  };

  const handleToggleLock = async (versionId: string) => {
    const targetCurrent = versions.find((v) => v.id === versionId);
    if (targetCurrent && !targetCurrent.isLocked && !canUseFeature('version_locking')) {
      openUpgradeModal('version_locking');
      return;
    }
    setIsLoading(true);
    let toggledLocked = false;
    const updatedVersions = versions.map((v) => {
      if (v.id === versionId) {
        const nextLock = !v.isLocked;
        toggledLocked = nextLock;
        // If currently active, sync the activeVersion state
        if (activeVersion?.id === versionId) {
          setActiveVersion({ ...activeVersion, isLocked: nextLock });
        }
        return { ...v, isLocked: nextLock };
      }
      return v;
    });

    try {
      if (isCloud) {
        const target = updatedVersions.find((v) => v.id === versionId);
        if (target) {
          await apiService.saveVersion(target.name, target.data, target.isLocked);
        }
        const cloudVersions = filterVisibleCloudVersions(await apiService.fetchVersions());
        setVersions(cloudVersions);
      } else {
        safeSetLocalStorage('ats_resumes_history', JSON.stringify(updatedVersions));
        setVersions(updatedVersions);
      }
      showNotification(
        toggledLocked
          ? t.locked
          : t.unlocked,
        'info'
      );
    } catch (err) {
      setVersionError(err instanceof Error ? err.message : 'network');
      showNotification(t.updateFailed, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const titleText = isCloud
    ? t.titleCloud
    : t.titleLocal;

  const resolvedVersionError = versionError
    ? formatPedagogicalError(versionError, language, isCloud ? 'sync' : 'storage')
    : null;

  const renderInnerContent = () => (
    <div className="space-y-4">
      {resolvedVersionError && (
        <ErrorState
          compact
          lang={language}
          preset={resolvedVersionError.preset}
          title={resolvedVersionError.title}
          description={resolvedVersionError.description}
          onRetry={loadVersions}
          onDismiss={() => setVersionError(null)}
        />
      )}

      {activeVersion && (
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 p-3.5 bg-accent-subtle/50 dark:bg-indigo-950/25 border border-accent-border/80 dark:border-indigo-900/60 rounded-[var(--radius-card)]">
          <div className="text-xs min-w-0">
            <span className="text-ink-muted dark:text-gray-400 font-medium">
              {t.activeVersionLabel}
            </span>
            <span className="font-semibold text-accent dark:text-indigo-300 inline-flex items-center gap-1 max-w-full align-bottom">
              {activeVersion.isLocked && (
                <AppIcon icon={Lock} size={12} className="text-status-danger dark:text-rose-400 shrink-0" />
              )}
              <span className="truncate">{activeVersion.name}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={handleManualUpdate}
            disabled={isLoading || activeVersion.isLocked}
            className="inline-flex items-center gap-1.5 bg-status-success hover:opacity-90 text-white px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold shadow-[var(--shadow-card)] transition-opacity shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title={
              activeVersion.isLocked
                ? t.cannotOverwriteLocked
                : ''
            }
          >
            <AppIcon icon={Save} size={13} />
            <span>{t.saveChanges}</span>
          </button>
        </div>
      )}

      {/* Quota Banner for Free Plan */}
      {freemiumEnabled && !isPro && entitlements.maxVersions > 0 && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-control)] bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200">
          <span>
            {t.freePlanUsage.replace('{used}', String(versions.length)).replace('{max}', String(entitlements.maxVersions))}
          </span>
          <button
            type="button"
            onClick={() => openUpgradeModal('unlimited_versions')}
            className="font-semibold underline hover:no-underline cursor-pointer"
          >
            {t.unlimitedWithPro}
          </button>
        </div>
      )}

      {/* Form to Save Current CV */}
      <form onSubmit={handleSave} className="flex gap-2">
        <input
          ref={versionNameInputRef}
          type="text"
          value={newVersionName}
          onChange={(e) => setNewVersionName(e.target.value)}
          placeholder={
            t.newVersionPlaceholder
          }
          className={`${MODAL_INPUT_CLASS} flex-1 min-w-0`}
          maxLength={40}
          required
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading}
          className={`${MODAL_PRIMARY_BTN_CLASS} px-3.5 py-2 text-xs shrink-0`}
        >
          <AppIcon icon={Save} size={14} />
          <span>{t.create}</span>
        </button>
      </form>

      {/* List of Saved Versions */}
      {versions.length === 0 && !isLoading ? (
        <EmptyState
          compact
          icon={Database}
          lang={language}
          title={t.emptyTitle}
          description={
            t.emptyDescription
          }
          action={{
            label: t.emptyAction,
            icon: Plus,
            onClick: () => versionNameInputRef.current?.focus(),
          }}
        />
      ) : (
      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
        {versions.map((v) => {
          const isDefault = defaultVersionId === v.id;
          const isRenaming = renamingId === v.id;
          return (
            <div
              key={v.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] bg-surface-card dark:bg-gray-900 hover:bg-surface-subtle/70 dark:hover:bg-gray-850/70 transition-colors duration-[var(--duration-fast)]"
            >
              <div className="flex-1 min-w-0 sm:mr-3">
                {isRenaming ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleConfirmRename(v.id, v.name);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          handleCancelRename();
                        }
                      }}
                      aria-label={t.newVersionNameAria}
                      maxLength={40}
                      autoFocus
                      className={`${MODAL_INPUT_CLASS} py-1 text-xs flex-1 min-w-0`}
                    />
                    <button
                      type="button"
                      onClick={() => handleConfirmRename(v.id, v.name)}
                      disabled={isLoading}
                      title={t.validateTitle}
                      aria-label={t.confirmRenameAria}
                      className="p-1.5 rounded-[var(--radius-control)] bg-status-success-subtle text-status-success hover:opacity-90 cursor-pointer shrink-0"
                    >
                      <AppIcon icon={Check} size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelRename}
                      title={t.cancel}
                      aria-label={t.cancelRenameAria}
                      className="p-1.5 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer shrink-0"
                    >
                      <AppIcon icon={X} size={13} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="text-xs font-semibold text-ink-primary dark:text-gray-200 truncate flex items-center gap-1.5">
                      {v.isLocked && (
                        <AppIcon icon={Lock} size={12} className="text-status-danger dark:text-rose-400 shrink-0" />
                      )}
                      <span className="truncate">{v.name}</span>
                    </div>
                    <div className="text-[10px] text-ink-muted dark:text-gray-400 mt-0.5">
                      {t.updatedPrefix}
                      {formatVersionUpdatedAt(v.updatedAt, language)}
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center justify-end gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSetDefault(v.id)}
                  disabled={isLoading}
                  className={`p-1.5 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50 ${
                    isDefault
                      ? 'bg-status-warning-subtle dark:bg-amber-950/50 text-status-warning dark:text-amber-400 ring-1 ring-status-warning/30 dark:ring-amber-800/60'
                      : 'text-ink-muted dark:text-gray-400 hover:text-status-warning dark:hover:text-amber-400 hover:bg-surface-subtle dark:hover:bg-gray-800'
                  }`}
                  title={
                    isDefault
                      ? t.defaultVersionUnset
                      : t.setDefaultVersion
                  }
                  aria-label={
                    isDefault
                      ? t.defaultVersionAria
                      : t.setDefaultAria
                  }
                >
                  <AppIcon icon={Star} size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleLock(v.id)}
                  disabled={isLoading}
                  className={`p-1.5 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50 ${
                    v.isLocked
                      ? 'text-status-danger dark:text-rose-400 hover:bg-status-danger-subtle dark:hover:bg-rose-950/40'
                      : 'text-ink-muted dark:text-gray-400 hover:text-accent dark:hover:text-indigo-400 hover:bg-surface-subtle dark:hover:bg-gray-800'
                  }`}
                  title={
                    v.isLocked
                      ? t.lockedVersionTitle
                      : t.lockVersion
                  }
                  aria-label={v.isLocked ? (t.unlock) : t.lock}
                >
                  <AppIcon icon={v.isLocked ? Lock : Unlock} size={14} />
                </button>
                {v.id !== 'initial' && (
                  <button
                    type="button"
                    onClick={() => handleStartRename(v.id, v.name)}
                    disabled={isLoading || isRenaming}
                    className="p-1.5 hover:bg-surface-subtle dark:hover:bg-gray-800 text-ink-muted dark:text-gray-400 hover:text-accent dark:hover:text-indigo-400 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50"
                    title={t.rename}
                    aria-label={t.rename}
                  >
                    <AppIcon icon={Edit2} size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCompareVersionId(v.id)}
                  disabled={isLoading}
                  className="p-1.5 hover:bg-accent-subtle dark:hover:bg-indigo-950/50 text-ink-muted dark:text-gray-400 hover:text-accent dark:hover:text-indigo-400 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50"
                  title={t.compare}
                  aria-label={t.compareAria}
                >
                  <AppIcon icon={GitCompareArrows} size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => handleLoad(v)}
                  disabled={isLoading}
                  className="p-1.5 hover:bg-accent-subtle dark:hover:bg-indigo-950/50 text-accent dark:text-indigo-400 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50"
                  title={t.loadVersion}
                  aria-label={t.loadVersion}
                >
                  <AppIcon icon={FolderOpen} size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(v)}
                  disabled={isLoading}
                  className="p-1.5 hover:bg-status-success-subtle dark:hover:bg-emerald-950/40 text-status-success dark:text-emerald-400 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50"
                  title={t.duplicate}
                  aria-label={t.duplicate}
                >
                  <AppIcon icon={Copy} size={14} />
                </button>
                {v.id !== 'initial' && (
                  <button
                    type="button"
                    onClick={() => handleDelete(v.id, v.name)}
                    disabled={isLoading || v.isLocked}
                    className="p-1.5 hover:bg-status-danger-subtle dark:hover:bg-rose-950/40 text-status-danger dark:text-rose-400 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                    title={
                      v.isLocked
                        ? t.unlockToDelete
                        : t.delete
                    }
                    aria-label={t.delete}
                  >
                    <AppIcon icon={Trash2} size={14} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );

  const diffModal =
    compareVersionId !== null ? (
      <VersionDiffModal
        isOpen
        onClose={() => setCompareVersionId(null)}
        language={language}
        versions={versions}
        currentData={data}
        activeVersion={activeVersion}
        initialCompareVersionId={compareVersionId}
      />
    ) : null;

  if (isOpenModal !== undefined) {
    return (
      <>
        <Modal
          isOpen={isOpenModal}
          onClose={() => onCloseModal?.()}
          title={titleText}
          icon={isCloud ? Cloud : Database}
          iconClassName={isCloud ? 'text-status-success dark:text-emerald-400 shrink-0' : 'text-accent shrink-0'}
          size="lg"
          language={language}
          footer={
            <button
              type="button"
              onClick={() => onCloseModal?.()}
              className={MODAL_SECONDARY_BTN_CLASS}
            >
              {t.close}
            </button>
          }
        >
          {renderInnerContent()}
        </Modal>
        {diffModal}
        {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />}
      </>
    );
  }

  return (
    <div className="bg-surface-card dark:bg-gray-900 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] border border-border-subtle dark:border-gray-800 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-3.5 sm:p-4 font-semibold text-xs sm:text-sm text-left text-ink-primary dark:text-gray-100 hover:bg-surface-subtle/70 dark:hover:bg-gray-850/70 transition-colors cursor-pointer gap-2"
      >
        <div className="flex items-center gap-2 min-w-0">
          {isCloud ? (
            <AppIcon icon={Cloud} size={18} className="text-status-success dark:text-emerald-400 shrink-0" />
          ) : (
            <AppIcon icon={Database} size={18} className="text-accent shrink-0" />
          )}
          <span className="truncate">{titleText}</span>
        </div>
        <AppIcon
          icon={isExpanded ? ChevronUp : ChevronDown}
          size={18}
          className="text-ink-muted dark:text-gray-400 shrink-0"
        />
      </button>

      {isExpanded && (
        <div className="p-3 sm:p-4 border-t border-border-subtle dark:border-gray-800">
          {renderInnerContent()}
        </div>
      )}
      {diffModal}
      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />}
    </div>
  );
}
