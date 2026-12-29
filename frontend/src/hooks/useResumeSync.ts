import { useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { emptyResumeState, type ResumeData } from '../types/resume';
import { apiService, VersionConflictError, type SavedVersion } from '../utils/apiService';
import type { ToastInput } from '../utils/toastQueue';
import { extractTargetCompany } from '../utils/appHelpers';
import {
  createEmptyResumeState,
  isPlaceholderResumeData,
  partitionDemoVersions,
} from '../utils/demoData';
import type { SyncConflict } from '../components/Common/SyncConflictBanner';
import {
  readLocalVersions,
  writeLocalVersions,
  readLocalApplications,
  clearVersionPending,
  clearApplicationPending,
  markVersionPending,
  markApplicationPending,
  findMissingLocalApplications,
  planVersionMerge,
  pushPendingVersions,
  countPendingChanges,
  flushPendingApplications,
  type SyncableVersion,
} from '../utils/syncHelpers';
import { syncToolkitWithCloud } from '../utils/toolkitSync';

interface UseResumeSyncOptions {
  resumeData: ResumeData;
  debouncedResumeData: ResumeData;
  setResumeData: Dispatch<SetStateAction<ResumeData>>;
  setDebouncedResumeData: Dispatch<SetStateAction<ResumeData>>;
  activeVersion: { id: string; name: string; isLocked?: boolean } | null;
  setActiveVersion: Dispatch<
    SetStateAction<{ id: string; name: string; isLocked?: boolean } | null>
  >;
  offlineBypass: boolean;
  setIsLoggedIn: Dispatch<SetStateAction<boolean>>;
  pushToast: (input: ToastInput) => string;
  initialCloudState: 'checking' | 'online' | 'offline';
  /** Suspends auto-save while the temporary demo data is displayed. */
  isDemoMode?: boolean;
}

/**
 * Centralise la synchronisation local ↔ cloud des versions de CV (fusion au démarrage,
 * file d'attente hors-ligne, résolution de conflits) ainsi que l'auto-sauvegarde de la
 * version active. Les effets restent déclenchés par `App` afin de préserver leur ordre.
 */
export function useResumeSync({
  resumeData,
  debouncedResumeData,
  setResumeData,
  setDebouncedResumeData,
  activeVersion,
  setActiveVersion,
  offlineBypass,
  setIsLoggedIn,
  pushToast,
  initialCloudState,
  isDemoMode = false,
}: UseResumeSyncOptions) {
  const [cvSaveStatus, setCvSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const lastSavedDataRef = useRef<string>('');
  const lastActiveVersionIdRef = useRef<string>('');
  const [cloudState, setCloudState] = useState<'checking' | 'online' | 'offline'>(initialCloudState);
  const [syncConflicts, setSyncConflicts] = useState<SyncConflict[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => countPendingChanges());
  const [isResolvingConflict, setIsResolvingConflict] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const activeRevisionRef = useRef<number | undefined>(undefined);
  const activeVersionRef = useRef(activeVersion);
  const syncConflictsRef = useRef(syncConflicts);
  const resumeDataRef = useRef(resumeData);
  activeVersionRef.current = activeVersion;
  syncConflictsRef.current = syncConflicts;
  resumeDataRef.current = resumeData;
  const refreshPendingCount = () => setPendingSyncCount(countPendingChanges());

  const cloudToLocalEntry = (cloud: SavedVersion): SyncableVersion => ({
    id: cloud.id,
    serverId: cloud.id,
    name: cloud.name,
    updatedAt: cloud.updatedAt,
    updatedAtIso:
      cloud.updatedAtIso ??
      (!Number.isNaN(Date.parse(cloud.updatedAt)) ? cloud.updatedAt : undefined),
    revision: cloud.revision,
    data: cloud.data,
    isLocked: cloud.isLocked,
    pendingSync: false,
    baseRevision: undefined,
  });

  const upsertLocalVersionEntry = (entry: SyncableVersion, previousId?: string) => {
    const versions = readLocalVersions();
    const index = versions.findIndex(
      (v) =>
        (previousId !== undefined && v.id === previousId) ||
        v.id === entry.id ||
        (entry.serverId !== undefined && v.serverId === entry.serverId) ||
        v.name === entry.name
    );
    if (index === -1) {
      versions.unshift(entry);
    } else {
      versions[index] = { ...versions[index], ...entry };
    }
    writeLocalVersions(versions);
    if (previousId !== undefined) clearVersionPending(previousId);
    clearVersionPending(entry.id);
    refreshPendingCount();
    window.dispatchEvent(new Event('ats_resumes_history_changed'));
  };

  const addSyncConflict = (conflict: SyncConflict) => {
    setSyncConflicts((prev) =>
      prev.some((c) => c.local.id === conflict.local.id && c.cloud.id === conflict.cloud.id)
        ? prev
        : [...prev, conflict]
    );
  };

  /**
   * Merges local versions with cloud versions without ever silently overwriting divergent data.
   * - local-only versions are pushed to the cloud;
   * - cloud-only versions are kept and imported into local history;
   * - identical versions are just re-aligned;
   * - divergent versions are either pushed when safe or surfaced as conflicts.
   */
  const mergeAndSyncVersions = async (
    localVersions: SyncableVersion[],
    cloudVersions: SavedVersion[]
  ): Promise<{ versions: SyncableVersion[]; conflicts: SyncConflict[] }> => {
    const plan = planVersionMerge(localVersions, cloudVersions);
    const merged = new Map<string, SyncableVersion>();
    for (const local of localVersions) {
      merged.set(local.id, { ...local });
    }

    const conflicts: SyncConflict[] = plan.conflicts.map((pair) => ({
      local: pair.local,
      cloud: pair.cloud,
    }));

    for (const { local, cloud } of plan.unchanged) {
      merged.set(local.id, {
        ...cloudToLocalEntry(cloud),
        id: local.id,
      });
      clearVersionPending(local.id);
    }

    for (const { local, cloud } of plan.keepCloud) {
      if (local) {
        merged.set(local.id, {
          ...cloudToLocalEntry(cloud),
          id: local.id,
        });
        clearVersionPending(local.id);
      } else {
        merged.set(cloud.id, cloudToLocalEntry(cloud));
      }
    }

    for (const planned of plan.push) {
      if (planned.isNew && isPlaceholderResumeData(planned.local.data)) {
        continue;
      }
      try {
        const saved = await apiService.saveVersion(
          planned.local.name,
          planned.local.data,
          planned.local.isLocked,
          planned.baseRevision !== undefined ? { baseRevision: planned.baseRevision } : undefined
        );
        merged.set(planned.local.id, {
          ...cloudToLocalEntry(saved),
          id: planned.local.id,
        });
        clearVersionPending(planned.local.id);
      } catch (err) {
        if (err instanceof VersionConflictError) {
          conflicts.push({ local: planned.local, cloud: err.server });
          if (!merged.has(err.server.id)) {
            merged.set(err.server.id, cloudToLocalEntry(err.server));
          }
        } else {
          const pendingEntry: SyncableVersion = {
            ...planned.local,
            pendingSync: true,
            baseRevision: planned.baseRevision ?? planned.local.baseRevision,
            updatedAtIso: planned.local.updatedAtIso ?? new Date().toISOString(),
          };
          merged.set(planned.local.id, pendingEntry);
          markVersionPending(planned.local.id);
        }
      }
    }

    const versions = Array.from(merged.values());
    writeLocalVersions(versions);
    if (conflicts.length > 0) {
      setSyncConflicts((prev) => {
        const next = [...prev];
        for (const conflict of conflicts) {
          if (!next.some((c) => c.local.id === conflict.local.id && c.cloud.id === conflict.cloud.id)) {
            next.push(conflict);
          }
        }
        return next;
      });
    }
    refreshPendingCount();
    window.dispatchEvent(new Event('ats_resumes_history_changed'));
    return { versions, conflicts };
  };

  /** Pushes local applications absent from the cloud without deleting cloud applications. */
  const syncApplicationsOnStartup = async () => {
    try {
      const cloudApps = await apiService.fetchApplicationsSummary();
      const localApps = readLocalApplications();
      const missing = findMissingLocalApplications(localApps, cloudApps);
      if (missing.length > 0) {
        const ok = await apiService.syncApplications(missing);
        if (ok) {
          missing.forEach((app) => clearApplicationPending(app.id));
        } else {
          missing.forEach((app) => markApplicationPending(app.id));
        }
      }
      await flushPendingApplications(apiService);
    } catch (err) {
      console.warn('Could not merge local applications with cloud on startup:', err);
    } finally {
      refreshPendingCount();
    }
  };

  // Replays pending offline changes (versions + applications) once the backend is reachable again.
  const runPendingSync = async () => {
    if (!apiService.isLoggedIn()) return;
    let online = false;
    try {
      online = await apiService.checkHealth();
    } catch {
      online = false;
    }
    if (!online) {
      setCloudState('offline');
      return;
    }
    setCloudState('online');
    setIsSyncingNow(true);
    try {
      const skipIds = syncConflictsRef.current.map((conflict) => conflict.local.id);
      const result = await pushPendingVersions(apiService, { skipIds });
      for (const { local, saved } of result.pushed) {
        const active = activeVersionRef.current;
        if (active && (active.id === local.id || active.name === saved.name)) {
          activeRevisionRef.current = saved.revision;
          lastActiveVersionIdRef.current = saved.id;
          lastSavedDataRef.current = JSON.stringify(saved.data);
          setActiveVersion({ id: local.id, name: saved.name, isLocked: saved.isLocked });
        }
      }
      result.conflicts.forEach((conflict) =>
        addSyncConflict({ local: conflict.local, cloud: conflict.server })
      );
      await flushPendingApplications(apiService);
      await syncToolkitWithCloud(apiService);
      refreshPendingCount();
      if (result.pushed.length > 0) {
        window.dispatchEvent(new Event('ats_resumes_history_changed'));
        const isFr = resumeDataRef.current.language === 'fr';
        pushToast({
          variant: 'success',
          message: isFr
            ? `${result.pushed.length} modification(s) synchronisée(s) avec le cloud`
            : `${result.pushed.length} change(s) synchronized with the cloud`,
        });
      }
    } catch (err) {
      console.warn('Pending sync replay failed:', err);
    } finally {
      setIsSyncingNow(false);
    }
  };

  const initializeData = async () => {
      const defaultVersionId = localStorage.getItem('ats_default_cv_version_id');

      // 1. Check Spring Boot Backend Cloud status
      try {
        const online = await apiService.checkHealth();
        if (online) {
          setCloudState('online');
          let loggedIn = apiService.isLoggedIn();
          if (!loggedIn && !offlineBypass) {
            // Silent session restore from the HttpOnly refresh cookie before considering the user logged out.
            loggedIn = await apiService.restoreSession();
          }
          if (loggedIn) {
            setIsLoggedIn(true);
            const rawCloudVersions = await apiService.fetchVersions();
            const { kept: cloudVersions, removed: demoCloudVersions } =
              partitionDemoVersions(rawCloudVersions);
            // Remove legacy hardcoded demo versions from the account (even when mixed
            // with real versions) so demo data is strictly opt-in and never selected.
            for (const demoVersion of demoCloudVersions) {
              try {
                await apiService.deleteVersion(demoVersion.id);
              } catch (err) {
                console.warn('Could not delete legacy demo version:', err);
              }
              if (defaultVersionId && demoVersion.id === defaultVersionId) {
                try {
                  localStorage.removeItem('ats_default_cv_version_id');
                } catch {
                  // ignore storage errors
                }
              }
            }
            const rawLocalVersions = readLocalVersions();
            // Never restore/sync legacy hardcoded demo or empty placeholder versions as user data.
            const localVersions = rawLocalVersions.filter((v) => !isPlaceholderResumeData(v.data));
            if (localVersions.length !== rawLocalVersions.length) {
              const removedLocalIds = new Set(
                rawLocalVersions
                  .filter((v) => isPlaceholderResumeData(v.data))
                  .map((v) => v.id)
              );
              writeLocalVersions(localVersions);
              if (defaultVersionId && removedLocalIds.has(defaultVersionId)) {
                try {
                  localStorage.removeItem('ats_default_cv_version_id');
                } catch {
                  // ignore storage errors
                }
              }
            }

            if (cloudVersions.length === 0 && localVersions.length === 0) {
              // Initialize first (empty) version in Cloud — no hardcoded demo data for new accounts.
              const initialName = resumeData.language === 'fr' ? 'Version Initiale' : 'Initial Version';
              const initialState = createEmptyResumeState(resumeData.language);
              const saved = await apiService.saveVersion(initialName, initialState, false);
              const entry = cloudToLocalEntry(saved);
              writeLocalVersions([entry]);
              activeRevisionRef.current = saved.revision;
              setResumeData(saved.data);
              setDebouncedResumeData(saved.data);
              lastSavedDataRef.current = JSON.stringify(saved.data);
              lastActiveVersionIdRef.current = saved.id;
              setActiveVersion({ id: saved.id, name: saved.name, isLocked: saved.isLocked });
              refreshPendingCount();
              window.dispatchEvent(new Event('ats_resumes_history_changed'));
              await syncApplicationsOnStartup();
              await syncToolkitWithCloud(apiService);
              return;
            }

            const { versions: mergedVersions } = await mergeAndSyncVersions(localVersions, cloudVersions);
            let matchedVersion = mergedVersions[0];
            if (defaultVersionId) {
              const found = mergedVersions.find(
                (v) => v.id === defaultVersionId || v.serverId === defaultVersionId
              );
              if (found) {
                matchedVersion = found;
              }
            }
            if (matchedVersion) {
              setResumeData(matchedVersion.data);
              setDebouncedResumeData(matchedVersion.data);
              lastSavedDataRef.current = JSON.stringify(matchedVersion.data);
              lastActiveVersionIdRef.current = matchedVersion.id;
              activeRevisionRef.current = matchedVersion.revision;
              setActiveVersion({
                id: matchedVersion.id,
                name: matchedVersion.name,
                isLocked: matchedVersion.isLocked,
              });
            }
            refreshPendingCount();
            window.dispatchEvent(new Event('ats_resumes_history_changed'));
            await syncApplicationsOnStartup();
            await syncToolkitWithCloud(apiService);
            return;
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
        setCloudState('offline');
        setIsLoggedIn(apiService.isLoggedIn());
      }

      // 2. Fallback: Load the default or latest version from local localStorage history if present
      try {
        const rawLocalHistory = readLocalVersions();
        const localHistory = rawLocalHistory.filter((v) => !isPlaceholderResumeData(v.data));
        if (localHistory.length !== rawLocalHistory.length) {
          const removedLocalIds = new Set(
            rawLocalHistory
              .filter((v) => isPlaceholderResumeData(v.data))
              .map((v) => v.id)
          );
          writeLocalVersions(localHistory);
          if (defaultVersionId && removedLocalIds.has(defaultVersionId)) {
            try {
              localStorage.removeItem('ats_default_cv_version_id');
            } catch {
              // ignore storage errors
            }
          }
        }
        if (localHistory.length > 0) {
          let matchedVersion = localHistory[0];
          if (defaultVersionId) {
            const found = localHistory.find(
              (v) => v.id === defaultVersionId || v.serverId === defaultVersionId
            );
            if (found) {
              matchedVersion = found;
            }
          }
          setResumeData(matchedVersion.data);
          setDebouncedResumeData(matchedVersion.data);
          lastSavedDataRef.current = JSON.stringify(matchedVersion.data);
          lastActiveVersionIdRef.current = matchedVersion.id;
          activeRevisionRef.current = matchedVersion.revision;
          setActiveVersion({ id: matchedVersion.id, name: matchedVersion.name, isLocked: matchedVersion.isLocked });
          refreshPendingCount();
          return;
        }
      } catch (err) {
        console.error("Failed to parse local resume history on mount", err);
      }

      // Default fallback: empty resume (demo data is opt-in only)
      const fallbackEmpty = createEmptyResumeState(resumeData.language);
      setResumeData(fallbackEmpty);
      setDebouncedResumeData(fallbackEmpty);
      lastSavedDataRef.current = JSON.stringify(fallbackEmpty);
      lastActiveVersionIdRef.current = 'initial';
      activeRevisionRef.current = undefined;
      setActiveVersion({ id: 'initial', name: resumeData.language === 'fr' ? 'Version Initiale' : 'Initial Version', isLocked: false });
    };

  const handleKeepLocalConflict = async (conflict: SyncConflict) => {
    setIsResolvingConflict(true);
    const isFr = resumeDataRef.current.language === 'fr';
    try {
      const saved = await apiService.saveVersion(
        conflict.local.name,
        conflict.local.data,
        conflict.local.isLocked,
        conflict.cloud.revision !== undefined ? { baseRevision: conflict.cloud.revision } : undefined
      );
      const entry: SyncableVersion = {
        ...cloudToLocalEntry(saved),
        id: conflict.local.id,
        data: conflict.local.data,
      };
      upsertLocalVersionEntry(entry, conflict.local.id);
      setSyncConflicts((prev) =>
        prev.filter(
          (c) => !(c.local.id === conflict.local.id && c.cloud.id === conflict.cloud.id)
        )
      );
      const active = activeVersionRef.current;
      if (active && (active.id === conflict.local.id || active.name === conflict.local.name)) {
        activeRevisionRef.current = saved.revision;
        lastSavedDataRef.current = JSON.stringify(conflict.local.data);
      }
      pushToast({
        variant: 'success',
        message: isFr ? 'Version locale envoyée vers le cloud' : 'Local version pushed to the cloud',
      });
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setSyncConflicts((prev) =>
          prev.map((c) =>
            c.local.id === conflict.local.id && c.cloud.id === conflict.cloud.id
              ? { local: c.local, cloud: err.server }
              : c
          )
        );
        pushToast({
          variant: 'warning',
          message: isFr
            ? 'La version cloud a encore changé — vérifiez à nouveau'
            : 'The cloud version changed again — please review again',
        });
      } else {
        pushToast({
          variant: 'error',
          message: isFr ? 'Synchronisation impossible pour le moment' : 'Unable to sync right now',
        });
      }
    } finally {
      setIsResolvingConflict(false);
    }
  };

  const handleKeepCloudConflict = (conflict: SyncConflict) => {
    const isFr = resumeDataRef.current.language === 'fr';
    const entry: SyncableVersion = {
      ...cloudToLocalEntry(conflict.cloud),
      id: conflict.local.id,
    };
    upsertLocalVersionEntry(entry, conflict.local.id);
    setSyncConflicts((prev) =>
      prev.filter(
        (c) => !(c.local.id === conflict.local.id && c.cloud.id === conflict.cloud.id)
      )
    );
    const active = activeVersionRef.current;
    if (active && (active.id === conflict.local.id || active.name === conflict.cloud.name)) {
      activeRevisionRef.current = conflict.cloud.revision;
      lastSavedDataRef.current = JSON.stringify(conflict.cloud.data);
      setResumeData(conflict.cloud.data);
      setDebouncedResumeData(conflict.cloud.data);
      setActiveVersion({
        id: conflict.local.id,
        name: conflict.cloud.name,
        isLocked: conflict.cloud.isLocked,
      });
    }
    pushToast({
      variant: 'info',
      message: isFr ? 'Version cloud restaurée localement' : 'Cloud version restored locally',
    });
  };

  const autoSaveActive = () => {
    if (!activeVersion) return;
    // Demo data is temporary: never auto-save it over the user's real CV.
    if (isDemoMode || activeVersion.id === 'demo') return;

    // Check if the data is actually different from emptyResumeState before writing
    if (JSON.stringify(debouncedResumeData) === JSON.stringify(emptyResumeState)) return;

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

        let saved: SavedVersion | null = null;
        try {
          const online = await apiService.checkHealth();
          if (online && apiService.isLoggedIn()) {
            saved = await apiService.saveVersion(nextName, debouncedResumeData, false);
          }
        } catch (err) {
          console.warn('Auto-branch cloud save failed, keeping local pending copy', err);
        }

        if (saved) {
          activeRevisionRef.current = saved.revision;
          const entry: SyncableVersion = {
            ...cloudToLocalEntry(saved),
            data: debouncedResumeData,
          };
          upsertLocalVersionEntry(entry, activeVersion.id);
          lastActiveVersionIdRef.current = saved.id;
          lastSavedDataRef.current = JSON.stringify(debouncedResumeData);
          setActiveVersion({ id: saved.id, name: saved.name, isLocked: false });
          setCvSaveStatus('saved');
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
          const nowIso = new Date().toISOString();
          const newVersion: SyncableVersion = {
            id: nextId,
            name: nextName,
            updatedAt: nowIso,
            updatedAtIso: nowIso,
            data: debouncedResumeData,
            isLocked: false,
            pendingSync: true,
          };
          const history = readLocalVersions();
          writeLocalVersions([newVersion, ...history]);
          markVersionPending(nextId);
          refreshPendingCount();
          activeRevisionRef.current = undefined;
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
        setTimeout(() => setCvSaveStatus(prev => prev === 'saved' ? 'idle' : prev), 3000);
        return;
      }

      let saved: SavedVersion | null = null;
      try {
        const online = await apiService.checkHealth();
        if (online && apiService.isLoggedIn()) {
          saved = await apiService.saveVersion(
            activeVersion.name,
            debouncedResumeData,
            activeVersion.isLocked,
            activeRevisionRef.current !== undefined ? { baseRevision: activeRevisionRef.current } : undefined
          );
        }
      } catch (err) {
        if (err instanceof VersionConflictError) {
          const nowIso = new Date().toISOString();
          const versions = readLocalVersions();
          const index = versions.findIndex((v) => v.id === activeVersion.id);
          const baseRevision =
            index !== -1 && versions[index].baseRevision !== undefined
              ? versions[index].baseRevision
              : activeRevisionRef.current;
          const localPending: SyncableVersion = {
            ...(index !== -1 ? versions[index] : {
              id: activeVersion.id,
              name: activeVersion.name,
              updatedAt: nowIso,
              data: debouncedResumeData,
            }),
            updatedAtIso: nowIso,
            baseRevision,
            revision: activeRevisionRef.current,
            data: debouncedResumeData,
            isLocked: activeVersion.isLocked,
            pendingSync: true,
          };
          if (index === -1) versions.unshift(localPending);
          else versions[index] = localPending;
          writeLocalVersions(versions);
          markVersionPending(activeVersion.id);
          addSyncConflict({ local: localPending, cloud: err.server });
          refreshPendingCount();
          setCvSaveStatus('error');
          setTimeout(() => setCvSaveStatus(prev => prev === 'saved' ? 'idle' : prev), 3000);
          return;
        }
        console.warn('Auto-save cloud failed, keeping local pending copy', err);
      }

      if (saved) {
        activeRevisionRef.current = saved.revision;
        lastActiveVersionIdRef.current = saved.id;
        lastSavedDataRef.current = JSON.stringify(debouncedResumeData);
        const entry: SyncableVersion = {
          ...cloudToLocalEntry(saved),
          data: debouncedResumeData,
        };
        upsertLocalVersionEntry(entry, activeVersion.id);
        if (activeVersion.id !== saved.id) {
          setActiveVersion({ id: saved.id, name: saved.name, isLocked: saved.isLocked });
        }
        setCvSaveStatus('saved');
      } else {
        // Local storage overwrite + persisted pending marker (offline / backend unavailable)
        const nowIso = new Date().toISOString();
        const versions = readLocalVersions();
        const index = versions.findIndex((v) => v.id === activeVersion.id);
        if (index !== -1) {
          versions[index] = {
            ...versions[index],
            data: debouncedResumeData,
            updatedAt: nowIso,
            updatedAtIso: nowIso,
            pendingSync: true,
            baseRevision:
              activeRevisionRef.current !== undefined
                ? activeRevisionRef.current
                : versions[index].baseRevision,
          };
        } else {
          versions.unshift({
            id: activeVersion.id,
            name: activeVersion.name,
            updatedAt: nowIso,
            updatedAtIso: nowIso,
            data: debouncedResumeData,
            isLocked: activeVersion.isLocked,
            pendingSync: true,
            baseRevision: activeRevisionRef.current,
          });
        }
        writeLocalVersions(versions);
        markVersionPending(activeVersion.id);
        refreshPendingCount();
        lastSavedDataRef.current = JSON.stringify(debouncedResumeData);
        setCvSaveStatus('saved');
      }
      setTimeout(() => setCvSaveStatus(prev => prev === 'saved' ? 'idle' : prev), 3000);
    };

    saveActive();
  };

  return {
    cloudState,
    setCloudState,
    syncConflicts,
    pendingSyncCount,
    refreshPendingCount,
    isResolvingConflict,
    isSyncingNow,
    cvSaveStatus,
    setCvSaveStatus,
    initializeData,
    runPendingSync,
    autoSaveActive,
    handleKeepLocalConflict,
    handleKeepCloudConflict,
  };
}
