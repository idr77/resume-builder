import type { ResumeData } from '../types/resume';
import type { JobApplication } from '../types/tracker';
import type { SavedVersion } from './apiService';

/** LocalStorage keys (existing keys are reused to stay backward compatible). */
export const LOCAL_VERSIONS_KEY = 'ats_resumes_history';
export const LOCAL_APPLICATIONS_KEY = 'ats_applications_tracker';
export const PENDING_SYNC_KEY = 'ats_pending_sync';

/** A locally stored resume version, enriched with optional cloud metadata. */
export interface SyncableVersion extends SavedVersion {
  /** Last revision known from the server. */
  revision?: number;
  /** ISO timestamp of the last local/cloud modification (legacy records lack it). */
  updatedAtIso?: string;
  /** True when the local copy has changes not yet pushed to the cloud. */
  pendingSync?: boolean;
  /** Server revision the local copy was derived from (used for optimistic locking). */
  baseRevision?: number;
  /** Server UUID when the local version was created offline under a temporary id. */
  serverId?: string;
}

export interface PendingSyncState {
  versionIds: string[];
  applicationIds: string[];
  updatedAt?: string;
}

export interface VersionSyncDecision {
  action: 'none' | 'push-local' | 'push-new' | 'keep-cloud' | 'conflict';
  baseRevision?: number;
  reason: string;
}

export interface PlannedPush {
  local: SyncableVersion;
  baseRevision?: number;
  isNew: boolean;
}

export interface VersionConflictPair {
  local: SyncableVersion;
  cloud: SavedVersion;
}

export interface VersionMergePlan {
  push: PlannedPush[];
  conflicts: VersionConflictPair[];
  keepCloud: Array<{ local?: SyncableVersion; cloud: SavedVersion }>;
  unchanged: Array<{ local: SyncableVersion; cloud: SavedVersion }>;
}

export interface VersionDiffItem {
  field: 'fullName' | 'jobTitle' | 'summary' | 'experience' | 'education' | 'skills' | 'languages' | 'projects' | 'coverLetter';
  local: string;
  cloud: string;
  changed: boolean;
}

export interface VersionSyncApi {
  saveVersion(
    versionName: string,
    resumeData: ResumeData,
    isLocked?: boolean,
    options?: { baseRevision?: number }
  ): Promise<SavedVersion>;
}

export interface PendingPushResult {
  pushed: Array<{ local: SyncableVersion; saved: SavedVersion }>;
  conflicts: Array<{ local: SyncableVersion; server: SavedVersion; message: string }>;
  failedIds: string[];
}

function safeGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Quota errors are handled by callers (UI toast); sync helpers stay non-throwing.
  }
}

/** Deterministic JSON serialization (object keys sorted) to compare resume payloads. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'undefined';
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`;
}

/** Compares two resume payloads regardless of object key order. */
export function areResumeDataEqual(a: ResumeData | undefined | null, b: ResumeData | undefined | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return stableStringify(a) === stableStringify(b);
}

function parseTimestamp(value: string | undefined | null): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

/** Finds the cloud version matching a local version (by server id, id, then name). */
export function findCloudMatch(
  local: Pick<SyncableVersion, 'id' | 'name' | 'serverId'>,
  cloudVersions: SavedVersion[]
): SavedVersion | undefined {
  const byId = cloudVersions.find(
    (cloud) => cloud.id === local.serverId || cloud.id === local.id
  );
  if (byId) return byId;
  return cloudVersions.find((cloud) => cloud.name === local.name);
}

/**
 * Pure decision helper for merging one local version with its cloud counterpart.
 * Never recommends a silent overwrite of divergent data.
 */
export function decideVersionSync(
  local: SyncableVersion,
  cloud: SavedVersion | null | undefined
): VersionSyncDecision {
  if (!cloud) {
    return { action: 'push-new', reason: 'local-only' };
  }
  if (areResumeDataEqual(local.data, cloud.data)) {
    return { action: 'none', reason: 'identical' };
  }

  const cloudRevision = typeof cloud.revision === 'number' ? cloud.revision : undefined;
  const localBase = typeof local.baseRevision === 'number' ? local.baseRevision : undefined;

  if (local.pendingSync) {
    if (localBase !== undefined && cloudRevision !== undefined) {
      if (localBase === cloudRevision) {
        return { action: 'push-local', baseRevision: cloudRevision, reason: 'local-edited-from-current-revision' };
      }
      return { action: 'conflict', reason: 'both-sides-diverged' };
    }
    if (localBase === undefined && cloudRevision === undefined) {
      return { action: 'push-local', reason: 'legacy-pending-local' };
    }
    if (localBase !== undefined && cloudRevision === undefined) {
      return { action: 'push-local', reason: 'cloud-without-revision' };
    }
    return { action: 'conflict', reason: 'unknown-base-revision' };
  }

  const localTime = parseTimestamp(local.updatedAtIso) ?? parseTimestamp(local.updatedAt);
  const cloudTime = parseTimestamp(cloud.updatedAtIso) ?? parseTimestamp(cloud.updatedAt);

  if (localTime !== null && cloudTime !== null) {
    if (cloudTime > localTime) {
      return { action: 'keep-cloud', reason: 'cloud-newer' };
    }
    if (localTime > cloudTime) {
      return {
        action: 'push-local',
        baseRevision: cloudRevision,
        reason: 'local-newer',
      };
    }
  }
  return { action: 'conflict', reason: 'divergent-without-order' };
}

/** Builds a merge plan comparing all local versions against all cloud versions. */
export function planVersionMerge(
  localVersions: SyncableVersion[],
  cloudVersions: SavedVersion[]
): VersionMergePlan {
  const plan: VersionMergePlan = { push: [], conflicts: [], keepCloud: [], unchanged: [] };
  const matchedCloudIds = new Set<string>();

  for (const local of localVersions) {
    const cloud = findCloudMatch(local, cloudVersions);
    if (!cloud) {
      plan.push.push({ local, isNew: true });
      continue;
    }
    matchedCloudIds.add(cloud.id);
    const decision = decideVersionSync(local, cloud);
    switch (decision.action) {
      case 'push-local':
        plan.push.push({ local, baseRevision: decision.baseRevision, isNew: false });
        break;
      case 'conflict':
        plan.conflicts.push({ local, cloud });
        break;
      case 'keep-cloud':
        plan.keepCloud.push({ local, cloud });
        break;
      case 'none':
      default:
        plan.unchanged.push({ local, cloud });
        break;
    }
  }

  for (const cloud of cloudVersions) {
    if (!matchedCloudIds.has(cloud.id)) {
      plan.keepCloud.push({ cloud });
    }
  }

  return plan;
}

/** Readable summary of the differences between "Version locale" and "Version cloud". */
export function summarizeVersionDiff(
  local: ResumeData | undefined | null,
  cloud: ResumeData | undefined | null
): VersionDiffItem[] {
  const safeLocal = (local ?? {}) as Partial<ResumeData>;
  const safeCloud = (cloud ?? {}) as Partial<ResumeData>;
  const localInfo = safeLocal.personalInfo ?? ({} as ResumeData['personalInfo']);
  const cloudInfo = safeCloud.personalInfo ?? ({} as ResumeData['personalInfo']);

  const count = (value: unknown): string => String(Array.isArray(value) ? value.length : 0);

  const items: VersionDiffItem[] = [
    {
      field: 'fullName',
      local: localInfo.fullName ?? '',
      cloud: cloudInfo.fullName ?? '',
      changed: (localInfo.fullName ?? '') !== (cloudInfo.fullName ?? ''),
    },
    {
      field: 'jobTitle',
      local: localInfo.jobTitle ?? '',
      cloud: cloudInfo.jobTitle ?? '',
      changed: (localInfo.jobTitle ?? '') !== (cloudInfo.jobTitle ?? ''),
    },
    {
      field: 'summary',
      local: String((safeLocal.summary ?? '').length),
      cloud: String((safeCloud.summary ?? '').length),
      changed: (safeLocal.summary ?? '') !== (safeCloud.summary ?? ''),
    },
    {
      field: 'experience',
      local: count(safeLocal.experience),
      cloud: count(safeCloud.experience),
      changed: count(safeLocal.experience) !== count(safeCloud.experience) ||
        stableStringify(safeLocal.experience ?? []) !== stableStringify(safeCloud.experience ?? []),
    },
    {
      field: 'education',
      local: count(safeLocal.education),
      cloud: count(safeCloud.education),
      changed: count(safeLocal.education) !== count(safeCloud.education) ||
        stableStringify(safeLocal.education ?? []) !== stableStringify(safeCloud.education ?? []),
    },
    {
      field: 'skills',
      local: count(safeLocal.skills),
      cloud: count(safeCloud.skills),
      changed: stableStringify(safeLocal.skills ?? []) !== stableStringify(safeCloud.skills ?? []),
    },
    {
      field: 'languages',
      local: count(safeLocal.resumeLanguages),
      cloud: count(safeCloud.resumeLanguages),
      changed: stableStringify(safeLocal.resumeLanguages ?? []) !== stableStringify(safeCloud.resumeLanguages ?? []),
    },
    {
      field: 'projects',
      local: count(safeLocal.projects),
      cloud: count(safeCloud.projects),
      changed: count(safeLocal.projects) !== count(safeCloud.projects) ||
        stableStringify(safeLocal.projects ?? []) !== stableStringify(safeCloud.projects ?? []),
    },
    {
      field: 'coverLetter',
      local: String((safeLocal.coverLetter ?? '').length),
      cloud: String((safeCloud.coverLetter ?? '').length),
      changed: (safeLocal.coverLetter ?? '') !== (safeCloud.coverLetter ?? ''),
    },
  ];

  return items;
}

// ---------------------------------------------------------------------------
// Local persistence helpers
// ---------------------------------------------------------------------------

export function readLocalVersions(): SyncableVersion[] {
  const raw = safeGet(LOCAL_VERSIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SyncableVersion =>
        item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string' && item.data
    );
  } catch {
    return [];
  }
}

export function writeLocalVersions(versions: SyncableVersion[]): void {
  safeSet(LOCAL_VERSIONS_KEY, JSON.stringify(versions));
}

export function readLocalApplications(): JobApplication[] {
  const raw = safeGet(LOCAL_APPLICATIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as JobApplication[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalApplications(apps: JobApplication[]): void {
  safeSet(LOCAL_APPLICATIONS_KEY, JSON.stringify(apps));
}

export function upsertLocalApplication(app: JobApplication): void {
  const apps = readLocalApplications();
  const index = apps.findIndex((item) => item.id === app.id);
  if (index === -1) {
    apps.unshift(app);
  } else {
    apps[index] = { ...apps[index], ...app };
  }
  writeLocalApplications(apps);
}

export function readPendingSync(): PendingSyncState {
  const raw = safeGet(PENDING_SYNC_KEY);
  const empty: PendingSyncState = { versionIds: [], applicationIds: [] };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingSyncState>;
    return {
      versionIds: Array.isArray(parsed.versionIds)
        ? parsed.versionIds.filter((id): id is string => typeof id === 'string')
        : [],
      applicationIds: Array.isArray(parsed.applicationIds)
        ? parsed.applicationIds.filter((id): id is string => typeof id === 'string')
        : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return empty;
  }
}

export function writePendingSync(state: PendingSyncState): void {
  safeSet(
    PENDING_SYNC_KEY,
    JSON.stringify({
      versionIds: Array.from(new Set(state.versionIds)),
      applicationIds: Array.from(new Set(state.applicationIds)),
      updatedAt: new Date().toISOString(),
    })
  );
}

export function markVersionPending(versionId: string): void {
  const state = readPendingSync();
  if (!state.versionIds.includes(versionId)) {
    state.versionIds.push(versionId);
    writePendingSync(state);
  }
}

export function clearVersionPending(versionId: string): void {
  const state = readPendingSync();
  if (state.versionIds.includes(versionId)) {
    state.versionIds = state.versionIds.filter((id) => id !== versionId);
    writePendingSync(state);
  }
}

export function markApplicationPending(applicationId: string): void {
  const state = readPendingSync();
  if (!state.applicationIds.includes(applicationId)) {
    state.applicationIds.push(applicationId);
    writePendingSync(state);
  }
}

export function clearApplicationPending(applicationId: string): void {
  const state = readPendingSync();
  if (state.applicationIds.includes(applicationId)) {
    state.applicationIds = state.applicationIds.filter((id) => id !== applicationId);
    writePendingSync(state);
  }
}

/** Number of local changes waiting to be synchronized (versions + applications). */
export function countPendingChanges(): number {
  const state = readPendingSync();
  const localPendingIds = readLocalVersions()
    .filter((version) => version.pendingSync)
    .map((version) => version.id);
  const versionIds = new Set([...state.versionIds, ...localPendingIds]);
  const applicationIds = new Set(state.applicationIds);
  return versionIds.size + applicationIds.size;
}

/** Flags a locally edited version as pending and remembers the base revision. */
export function markLocalVersionPending(
  versionId: string,
  meta: { baseRevision?: number; updatedAtIso?: string } = {}
): SyncableVersion | null {
  const versions = readLocalVersions();
  const index = versions.findIndex((version) => version.id === versionId);
  if (index === -1) return null;
  const current = versions[index];
  const updated: SyncableVersion = {
    ...current,
    pendingSync: true,
    baseRevision: meta.baseRevision !== undefined ? meta.baseRevision : current.baseRevision,
    updatedAtIso: meta.updatedAtIso ?? new Date().toISOString(),
  };
  versions[index] = updated;
  writeLocalVersions(versions);
  markVersionPending(versionId);
  return updated;
}

/** Clears the pending flag and stores the latest server revision metadata. */
export function clearLocalVersionPending(
  localVersionId: string,
  server?: SavedVersion
): SyncableVersion | null {
  const versions = readLocalVersions();
  const index = versions.findIndex(
    (version) =>
      version.id === localVersionId ||
      (server ? version.serverId === server.id || version.name === server.name : false)
  );
  clearVersionPending(localVersionId);
  if (index === -1) return null;
  const current = versions[index];
  const updated: SyncableVersion = {
    ...current,
    pendingSync: false,
    baseRevision: undefined,
    serverId: server ? server.id : current.serverId,
    revision: server?.revision !== undefined ? server.revision : current.revision,
    updatedAtIso:
      server?.updatedAtIso ??
      (server?.updatedAt && !Number.isNaN(Date.parse(server.updatedAt)) ? server.updatedAt : current.updatedAtIso),
    updatedAt: server?.updatedAt ?? current.updatedAt,
  };
  versions[index] = updated;
  writeLocalVersions(versions);
  if (server) {
    clearVersionPending(server.id);
  }
  return updated;
}

/** Local applications whose id or (company, role, date) triple is absent from the cloud list. */
export function findMissingLocalApplications(
  localApps: JobApplication[],
  cloudApps: JobApplication[]
): JobApplication[] {
  const cloudIds = new Set(cloudApps.map((app) => app.id));
  const cloudTriples = new Set(
    cloudApps.map((app) => `${app.companyName}||${app.roleTitle}||${app.appliedDate ?? ''}`)
  );
  return localApps.filter((app) => {
    if (cloudIds.has(app.id)) return false;
    const triple = `${app.companyName}||${app.roleTitle}||${app.appliedDate ?? ''}`;
    return !cloudTriples.has(triple);
  });
}

function getConflictServer(error: unknown): SavedVersion | null {
  if (!error || typeof error !== 'object') return null;
  const candidate = error as { code?: unknown; server?: unknown };
  if (candidate.code === 'VERSION_CONFLICT' && candidate.server && typeof candidate.server === 'object') {
    return candidate.server as SavedVersion;
  }
  return null;
}

/**
 * Replays every locally pending version against the cloud API.
 * Successes clear the pending flags; conflicts are reported without overwriting anything;
 * transient failures keep the pending flag so the next online/health-check retry can replay them.
 */
export async function pushPendingVersions(
  api: VersionSyncApi,
  options: { skipIds?: string[] } = {}
): Promise<PendingPushResult> {
  const result: PendingPushResult = { pushed: [], conflicts: [], failedIds: [] };
  const skip = new Set(options.skipIds ?? []);
  const pending = readLocalVersions().filter((version) => version.pendingSync);

  for (const local of pending) {
    if (skip.has(local.id)) continue;
    try {
      const saved = await api.saveVersion(
        local.name,
        local.data,
        local.isLocked,
        local.baseRevision !== undefined ? { baseRevision: local.baseRevision } : undefined
      );
      clearLocalVersionPending(local.id, saved);
      result.pushed.push({ local, saved });
    } catch (error) {
      const server = getConflictServer(error);
      if (server) {
        result.conflicts.push({
          local,
          server,
          message: error instanceof Error ? error.message : 'Version conflict',
        });
      } else {
        result.failedIds.push(local.id);
      }
    }
  }

  return result;
}

/** Replays pending applications through /applications/sync. */
export async function flushPendingApplications(api: {
  syncApplications: (apps: JobApplication[]) => Promise<boolean>;
}): Promise<boolean> {
  const state = readPendingSync();
  if (state.applicationIds.length === 0) return true;
  const localApps = readLocalApplications();
  const toSync = localApps.filter((app) => state.applicationIds.includes(app.id));
  const orphanIds = state.applicationIds.filter((id) => !toSync.some((app) => app.id === id));
  if (orphanIds.length > 0) {
    writePendingSync({
      ...state,
      applicationIds: state.applicationIds.filter((id) => !orphanIds.includes(id)),
    });
  }
  if (toSync.length === 0) return true;
  try {
    const ok = await api.syncApplications(toSync);
    if (ok) {
      toSync.forEach((app) => clearApplicationPending(app.id));
    }
    return ok;
  } catch {
    return false;
  }
}

/** Formats a cloud ISO timestamp for display; legacy display strings are returned unchanged. */
export function formatVersionUpdatedAt(value: string | undefined, language: 'fr' | 'en' = 'fr'): string {
  if (!value) return '';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Date(parsed).toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
