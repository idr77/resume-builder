import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { compressImage } from '../../utils/imageCompressor';
import { apiService, type SavedVersion } from '../../utils/apiService';
import { AppIcon } from '../Common/AppIcon';
import {
  Modal,
  MODAL_INPUT_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../Common/Modal';

interface Props {
  data: ResumeData;
  onLoad: (loadedData: ResumeData) => void;
  language: 'en' | 'fr';
  activeVersion: { id: string; name: string; isLocked?: boolean } | null;
  setActiveVersion: (ver: { id: string; name: string; isLocked?: boolean } | null) => void;
  isOpenModal?: boolean;
  onCloseModal?: () => void;
}

export default function VersionManager({
  data,
  onLoad,
  language,
  activeVersion,
  setActiveVersion,
  isOpenModal,
  onCloseModal,
}: Props) {
  const [versions, setVersions] = useState<SavedVersion[]>([]);
  const [newVersionName, setNewVersionName] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const [message, setMessage] = useState('');
  const [isCloud, setIsCloud] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [defaultVersionId, setDefaultVersionId] = useState<string | null>(() => {
    return localStorage.getItem('ats_default_cv_version_id');
  });

  const handleSetDefault = (versionId: string) => {
    if (defaultVersionId === versionId) {
      localStorage.removeItem('ats_default_cv_version_id');
      setDefaultVersionId(null);
      showNotification(
        language === 'fr'
          ? 'Option retirée : le dernier CV modifié sera chargé au démarrage.'
          : 'Default unset: the latest modified CV will load on startup.'
      );
    } else {
      localStorage.setItem('ats_default_cv_version_id', versionId);
      setDefaultVersionId(versionId);
      showNotification(
        language === 'fr'
          ? 'Version définie par défaut pour le démarrage !'
          : 'Version set as default for startup!'
      );
    }
  };

  // Safe wrapper for localStorage.setItem to handle quota errors
  const safeSetLocalStorage = (key: string, value: string): boolean => {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e: any) {
      if (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014) {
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
                language === 'fr'
                  ? `Mémoire saturée : la version "${oldest.name}" a été nettoyée.`
                  : `Storage full: version "${oldest.name}" was automatically pruned.`
              );
              return true;
            }
          }
        } catch (pruneErr) {
          console.error('Failed to auto-prune on QuotaExceededError:', pruneErr);
        }

        const errorMsg =
          language === 'fr'
            ? "La mémoire locale est saturée (Quota de 5 Mo dépassé). Veuillez supprimer d'anciennes versions pour libérer de l'espace ou vider le stockage."
            : 'Local storage is full (5MB quota exceeded). Please delete older versions or clear the storage in settings.';
        alert(errorMsg);
        setMessage(language === 'fr' ? 'Erreur : Mémoire saturée !' : 'Error: Storage full!');
      } else {
        console.error('LocalStorage write failed:', e);
      }
      return false;
    }
  };

  // Load versions on mount and listen for external changes
  useEffect(() => {
    loadVersions();

    const handleHistoryChanged = () => {
      loadVersions();
    };
    window.addEventListener('ats_resumes_history_changed', handleHistoryChanged);
    window.addEventListener('storage', handleHistoryChanged);

    return () => {
      window.removeEventListener('ats_resumes_history_changed', handleHistoryChanged);
      window.removeEventListener('storage', handleHistoryChanged);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadVersions = async () => {
    setIsLoading(true);
    try {
      const online = await apiService.checkHealth();
      if (online && apiService.isLoggedIn()) {
        const cloudVersions = await apiService.fetchVersions();
        setVersions(cloudVersions);
        setIsCloud(true);
        if (!activeVersion && cloudVersions.length > 0) {
          setActiveVersion({
            id: cloudVersions[0].id,
            name: cloudVersions[0].name,
            isLocked: cloudVersions[0].isLocked,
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
        setVersions(parsed);
        if (!activeVersion && parsed.length > 0) {
          setActiveVersion({ id: parsed[0].id, name: parsed[0].name, isLocked: parsed[0].isLocked });
        }
        // Run migration in background to compress any huge legacy base64 photos
        runBackgroundMigration(parsed);
      } else {
        // Create an initial version if empty
        const initial: SavedVersion = {
          id: 'initial',
          name: language === 'fr' ? 'Version Initiale' : 'Initial Version',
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
    } finally {
      setIsLoading(false);
    }
  };

  const runBackgroundMigration = async (storedVersions: SavedVersion[]) => {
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
  };

  const MAX_VERSIONS = 10;

  const pruneHistoryList = (list: SavedVersion[]): SavedVersion[] => {
    if (list.length <= MAX_VERSIONS) return list;
    const initialVersion = list.find((v) => v.id === 'initial');
    const others = list.filter((v) => v.id !== 'initial');
    const allowedOthersCount = initialVersion ? MAX_VERSIONS - 1 : MAX_VERSIONS;
    const keptOthers = others.slice(0, allowedOthersCount);
    return initialVersion ? [initialVersion, ...keptOthers] : keptOthers;
  };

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
        // Refresh version list
        const cloudVersions = await apiService.fetchVersions();
        setVersions(cloudVersions);
        showNotification(
          language === 'fr' ? 'Version active mise à jour sur le Cloud !' : 'Active version updated on Cloud!'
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
          safeSetLocalStorage('ats_resumes_history', JSON.stringify(updated));
          setVersions(updated);
          showNotification(
            language === 'fr' ? 'Version active mise à jour localement !' : 'Active version updated locally!'
          );
        }
      }
    } catch (err) {
      showNotification(language === 'fr' ? 'Échec de la mise à jour' : 'Update failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVersionName.trim()) return;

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
        const saved = await apiService.saveVersion(newVersionName.trim(), targetData);
        // Refresh version list
        const cloudVersions = await apiService.fetchVersions();
        setVersions(cloudVersions);
        const matched = cloudVersions.find((v) => v.name === newVersionName.trim());
        if (matched) {
          setActiveVersion({ id: matched.id, name: matched.name, isLocked: matched.isLocked });
        } else {
          setActiveVersion({ id: saved.id, name: saved.name, isLocked: saved.isLocked });
        }
        setNewVersionName('');
        showNotification(
          language === 'fr' ? 'Nouvelle version sauvegardée sur le Cloud !' : 'New version saved to Cloud!'
        );
      } catch (err: any) {
        showNotification(language === 'fr' ? 'Erreur de sauvegarde Cloud' : 'Cloud save failed');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Local Storage Save
    const newVersion: SavedVersion = {
      id: Date.now().toString(),
      name: newVersionName.trim(),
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
        language === 'fr' ? 'Nouvelle version sauvegardée localement !' : 'New version saved locally!'
      );
    }
  };

  const handleLoad = (version: SavedVersion) => {
    onLoad(version.data);
    setActiveVersion({ id: version.id, name: version.name, isLocked: version.isLocked });
    showNotification(language === 'fr' ? `Version "${version.name}" chargée !` : `Loaded "${version.name}"!`);
  };

  const handleDuplicate = async (version: SavedVersion) => {
    const duplicatedName = `${version.name} (${language === 'fr' ? 'Copie' : 'Copy'})`;

    if (isCloud) {
      setIsLoading(true);
      try {
        const saved = await apiService.saveVersion(duplicatedName, version.data);
        const cloudVersions = await apiService.fetchVersions();
        setVersions(cloudVersions);
        const matched = cloudVersions.find((v) => v.name === duplicatedName);
        if (matched) {
          setActiveVersion({ id: matched.id, name: matched.name, isLocked: matched.isLocked });
        } else {
          setActiveVersion({ id: saved.id, name: saved.name, isLocked: saved.isLocked });
        }
        showNotification(language === 'fr' ? 'Version dupliquée sur le Cloud !' : 'Version duplicated on Cloud!');
      } catch (err) {
        showNotification(language === 'fr' ? 'Échec de duplication Cloud' : 'Cloud duplication failed');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Local Storage Duplicate
    const duplicated: SavedVersion = {
      id: Date.now().toString(),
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
        language === 'fr' ? 'Version dupliquée localement !' : 'Version duplicated locally!'
      );
    }
  };

  const handleRename = async (id: string, currentName: string) => {
    if (id === 'initial') {
      alert(language === 'fr' ? 'Impossible de renommer la version initiale.' : 'Cannot rename the initial version.');
      return;
    }
    const promptMsg =
      language === 'fr'
        ? `Entrez le nouveau nom pour la version "${currentName}" :`
        : `Enter the new name for version "${currentName}":`;
    const newName = window.prompt(promptMsg, currentName);
    if (newName === null) return; // Cancelled

    const trimmed = newName.trim();
    if (!trimmed || trimmed === currentName) return;

    // Check if duplicate name in local state
    const isDuplicate = versions.some((v) => v.name.toLowerCase() === trimmed.toLowerCase());
    if (isDuplicate) {
      alert(language === 'fr' ? 'Une version avec ce nom existe déjà.' : 'A version with this name already exists.');
      return;
    }

    setIsLoading(true);
    try {
      if (isCloud) {
        const target = versions.find((v) => v.id === id);
        if (target) {
          // 1. Save new version under the new name
          const saved = await apiService.saveVersion(trimmed, target.data, target.isLocked);
          // 2. Delete the old version
          await apiService.deleteVersion(id);

          // Refresh from cloud to get updated IDs and order
          const cloudVersions = await apiService.fetchVersions();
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
          showNotification(language === 'fr' ? 'Version renommée sur le Cloud !' : 'Version renamed on Cloud!');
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
          safeSetLocalStorage('ats_resumes_history', JSON.stringify(updated));
          setVersions(updated);

          if (activeVersion?.id === id) {
            setActiveVersion({ ...activeVersion, name: trimmed });
          }
          showNotification(language === 'fr' ? 'Version renommée localement !' : 'Version renamed locally!');
        }
      }

      // Dispatch storage change event to sync with other components
      window.dispatchEvent(new Event('ats_resumes_history_changed'));
    } catch (err) {
      showNotification(language === 'fr' ? 'Échec du renommage' : 'Rename failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (id === 'initial') {
      alert(language === 'fr' ? 'Impossible de supprimer la version initiale.' : 'Cannot delete the initial version.');
      return;
    }
    const confirmMsg =
      language === 'fr'
        ? `Supprimer définitivement la version "${name}" ?`
        : `Are you sure you want to delete "${name}"?`;
    if (!window.confirm(confirmMsg)) return;

    const remainingVersions = versions.filter((v) => v.id !== id);

    if (isCloud) {
      setIsLoading(true);
      try {
        const success = await apiService.deleteVersion(id);
        if (success) {
          setVersions(remainingVersions);
          if (activeVersion?.id === id && remainingVersions.length > 0) {
            setActiveVersion({
              id: remainingVersions[0].id,
              name: remainingVersions[0].name,
              isLocked: remainingVersions[0].isLocked,
            });
            onLoad(remainingVersions[0].data);
          }
          showNotification(language === 'fr' ? 'Version supprimée du Cloud.' : 'Version deleted from Cloud.');
        }
      } catch (err) {
        showNotification(language === 'fr' ? 'Échec de suppression Cloud' : 'Cloud deletion failed');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Local Storage Delete
    if (safeSetLocalStorage('ats_resumes_history', JSON.stringify(remainingVersions))) {
      setVersions(remainingVersions);
      if (activeVersion?.id === id && remainingVersions.length > 0) {
        setActiveVersion({
          id: remainingVersions[0].id,
          name: remainingVersions[0].name,
          isLocked: remainingVersions[0].isLocked,
        });
        onLoad(remainingVersions[0].data);
      }
      showNotification(language === 'fr' ? 'Version locale supprimée.' : 'Local version deleted.');
    }
  };

  const handleToggleLock = async (versionId: string) => {
    setIsLoading(true);
    const updatedVersions = versions.map((v) => {
      if (v.id === versionId) {
        const nextLock = !v.isLocked;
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
        // Sync to cloud
        const target = updatedVersions.find((v) => v.id === versionId);
        if (target) {
          await apiService.saveVersion(target.name, target.data, target.isLocked);
        }
        const cloudVersions = await apiService.fetchVersions();
        setVersions(cloudVersions);
        showNotification(language === 'fr' ? 'Statut de verrouillage mis à jour !' : 'Lock status updated!');
      } else {
        safeSetLocalStorage('ats_resumes_history', JSON.stringify(updatedVersions));
        setVersions(updatedVersions);
        showNotification(language === 'fr' ? 'Statut de verrouillage mis à jour !' : 'Lock status updated!');
      }
    } catch (err) {
      showNotification(language === 'fr' ? 'Échec de la mise à jour' : 'Update failed');
    } finally {
      setIsLoading(false);
    }
  };

  const showNotification = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(''), 3000);
  };

  const isFrench = language === 'fr';
  const titleText = isCloud
    ? isFrench
      ? 'Gestionnaire de Versions (Cloud)'
      : 'Version Manager (Cloud)'
    : isFrench
    ? 'Gestionnaire de Versions (Local)'
    : 'Version Manager (Local)';

  const renderInnerContent = () => (
    <div className="space-y-4">
      {message && (
        <div
          role="status"
          className="p-2.5 bg-accent-subtle/70 dark:bg-indigo-950/40 text-accent dark:text-indigo-300 border border-accent-border dark:border-indigo-900/60 rounded-[var(--radius-control)] text-xs text-center font-medium"
        >
          {message}
        </div>
      )}

      {activeVersion && (
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 p-3.5 bg-accent-subtle/50 dark:bg-indigo-950/25 border border-accent-border/80 dark:border-indigo-900/60 rounded-[var(--radius-card)]">
          <div className="text-xs min-w-0">
            <span className="text-ink-muted dark:text-gray-400 font-medium">
              {isFrench ? 'Version active : ' : 'Active version: '}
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
                ? isFrench
                  ? "Impossible d'écraser un CV verrouillé"
                  : 'Cannot overwrite a locked CV'
                : ''
            }
          >
            <AppIcon icon={Save} size={13} />
            <span>{isFrench ? 'Enregistrer' : 'Save changes'}</span>
          </button>
        </div>
      )}

      {/* Form to Save Current CV */}
      <form onSubmit={handleSave} className="flex gap-2">
        <input
          type="text"
          value={newVersionName}
          onChange={(e) => setNewVersionName(e.target.value)}
          placeholder={
            isFrench ? 'Créer une version (ex: Développeur React - Google...)' : 'e.g. React Dev - Google...'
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
          <span>{isFrench ? 'Créer' : 'Create'}</span>
        </button>
      </form>

      {/* List of Saved Versions */}
      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
        {versions.map((v) => {
          const isDefault = defaultVersionId === v.id;
          return (
            <div
              key={v.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] bg-surface-card dark:bg-gray-900 hover:bg-surface-subtle/70 dark:hover:bg-gray-850/70 transition-colors duration-[var(--duration-fast)]"
            >
              <div className="flex-1 min-w-0 sm:mr-3">
                <div className="text-xs font-semibold text-ink-primary dark:text-gray-200 truncate flex items-center gap-1.5">
                  {v.isLocked && (
                    <AppIcon icon={Lock} size={12} className="text-status-danger dark:text-rose-400 shrink-0" />
                  )}
                  <span className="truncate">{v.name}</span>
                </div>
                <div className="text-[10px] text-ink-muted dark:text-gray-400 mt-0.5">
                  {isFrench ? 'Modifié le : ' : 'Updated: '}
                  {v.updatedAt}
                </div>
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
                      ? isFrench
                        ? 'Version par défaut (cliquer pour désactiver)'
                        : 'Default version (click to unset)'
                      : isFrench
                      ? 'Définir comme version par défaut'
                      : 'Set as default version'
                  }
                  aria-label={
                    isDefault
                      ? isFrench
                        ? 'Version par défaut'
                        : 'Default version'
                      : isFrench
                      ? 'Définir par défaut'
                      : 'Set as default'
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
                      ? isFrench
                        ? 'Version verrouillée (la modification créera une copie)'
                        : 'Locked version (modifications will auto-branch)'
                      : isFrench
                      ? 'Verrouiller cette version'
                      : 'Lock this version'
                  }
                  aria-label={v.isLocked ? (isFrench ? 'Déverrouiller' : 'Unlock') : isFrench ? 'Verrouiller' : 'Lock'}
                >
                  <AppIcon icon={v.isLocked ? Lock : Unlock} size={14} />
                </button>
                {v.id !== 'initial' && (
                  <button
                    type="button"
                    onClick={() => handleRename(v.id, v.name)}
                    disabled={isLoading}
                    className="p-1.5 hover:bg-surface-subtle dark:hover:bg-gray-800 text-ink-muted dark:text-gray-400 hover:text-accent dark:hover:text-indigo-400 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50"
                    title={isFrench ? 'Renommer' : 'Rename'}
                    aria-label={isFrench ? 'Renommer' : 'Rename'}
                  >
                    <AppIcon icon={Edit2} size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleLoad(v)}
                  disabled={isLoading}
                  className="p-1.5 hover:bg-accent-subtle dark:hover:bg-indigo-950/50 text-accent dark:text-indigo-400 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50"
                  title={isFrench ? 'Charger cette version' : 'Load this version'}
                  aria-label={isFrench ? 'Charger cette version' : 'Load this version'}
                >
                  <AppIcon icon={FolderOpen} size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(v)}
                  disabled={isLoading}
                  className="p-1.5 hover:bg-status-success-subtle dark:hover:bg-emerald-950/40 text-status-success dark:text-emerald-400 rounded-[var(--radius-control)] transition-colors cursor-pointer disabled:opacity-50"
                  title={isFrench ? 'Dupliquer' : 'Duplicate'}
                  aria-label={isFrench ? 'Dupliquer' : 'Duplicate'}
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
                        ? isFrench
                          ? 'Déverrouillez pour supprimer'
                          : 'Unlock to delete'
                        : isFrench
                        ? 'Supprimer'
                        : 'Delete'
                    }
                    aria-label={isFrench ? 'Supprimer' : 'Delete'}
                  >
                    <AppIcon icon={Trash2} size={14} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (isOpenModal !== undefined) {
    return (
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
            {isFrench ? 'Fermer' : 'Close'}
          </button>
        }
      >
        {renderInnerContent()}
      </Modal>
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
    </div>
  );
}
