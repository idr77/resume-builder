import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResumeData } from '../../types/resume';
import type { SavedVersion } from '../apiService';
import { apiService, VersionConflictError } from '../apiService';
import {
  areResumeDataEqual,
  decideVersionSync,
  findMissingLocalApplications,
  planVersionMerge,
  pushPendingVersions,
  readLocalVersions,
  readPendingSync,
  summarizeVersionDiff,
  writeLocalVersions,
  markVersionPending,
  LOCAL_VERSIONS_KEY,
  type SyncableVersion,
} from '../syncHelpers';
import type { JobApplication } from '../../types/tracker';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeResume(overrides: Partial<ResumeData> = {}): ResumeData {
  return {
    language: 'fr',
    personalInfo: {
      fullName: 'Alice Martin',
      jobTitle: 'Développeuse',
      email: 'alice@example.com',
      phone: '',
      location: '',
    },
    summary: 'Résumé local',
    experience: [],
    education: [],
    skills: [],
    resumeLanguages: [],
    interests: [],
    ...overrides,
  };
}

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
    headers: new Headers({ 'content-type': 'application/json' }),
  };
}

describe('sync helpers — merge & conflict decisions', () => {
  it('compares resume payloads regardless of object key order', () => {
    const a = makeResume({ summary: 'Hello' });
    const reordered = JSON.parse(JSON.stringify(a)) as ResumeData;
    expect(areResumeDataEqual(a, reordered)).toBe(true);
    expect(areResumeDataEqual(a, makeResume({ summary: 'Other' }))).toBe(false);
  });

  it('pushes local-only versions as new', () => {
    const local: SyncableVersion = { id: 'local-1', name: 'Local', updatedAt: '2026-01-01T00:00:00Z', data: makeResume() };
    const decision = decideVersionSync(local, null);
    expect(decision.action).toBe('push-new');
  });

  it('does nothing when local and cloud are identical', () => {
    const local: SyncableVersion = { id: 'v1', name: 'V', updatedAt: '2026-01-01T00:00:00Z', data: makeResume() };
    const cloud: SavedVersion = { id: 'srv-1', name: 'V', updatedAt: '2026-01-02T00:00:00Z', revision: 3, data: makeResume() };
    expect(decideVersionSync(local, cloud).action).toBe('none');
  });

  it('pushes a pending local edit when the base revision is still current', () => {
    const local: SyncableVersion = {
      id: 'v1',
      name: 'V',
      updatedAt: '2026-01-02T00:00:00Z',
      pendingSync: true,
      baseRevision: 2,
      data: makeResume({ summary: 'Local edit' }),
    };
    const cloud: SavedVersion = {
      id: 'srv-1',
      name: 'V',
      updatedAt: '2026-01-02T00:00:00Z',
      revision: 2,
      data: makeResume(),
    };
    const decision = decideVersionSync(local, cloud);
    expect(decision.action).toBe('push-local');
    expect(decision.baseRevision).toBe(2);
  });

  it('reports a conflict when both sides diverged from the same base revision', () => {
    const local: SyncableVersion = {
      id: 'v1',
      name: 'V',
      updatedAt: '2026-01-03T00:00:00Z',
      pendingSync: true,
      baseRevision: 2,
      data: makeResume({ summary: 'Local edit' }),
    };
    const cloud: SavedVersion = {
      id: 'srv-1',
      name: 'V',
      updatedAt: '2026-01-03T01:00:00Z',
      revision: 3,
      data: makeResume({ summary: 'Cloud edit' }),
    };
    expect(decideVersionSync(local, cloud).action).toBe('conflict');
  });

  it('keeps the cloud version when it is newer and local is not pending', () => {
    const local: SyncableVersion = {
      id: 'v1',
      name: 'V',
      updatedAt: '2026-01-01T00:00:00Z',
      updatedAtIso: '2026-01-01T00:00:00Z',
      data: makeResume({ summary: 'Old local' }),
    };
    const cloud: SavedVersion = {
      id: 'srv-1',
      name: 'V',
      updatedAt: '2026-01-02T00:00:00Z',
      updatedAtIso: '2026-01-02T00:00:00Z',
      revision: 4,
      data: makeResume({ summary: 'New cloud' }),
    };
    expect(decideVersionSync(local, cloud).action).toBe('keep-cloud');
  });

  it('pushes a newer clean local version using the cloud revision as base', () => {
    const local: SyncableVersion = {
      id: 'v1',
      name: 'V',
      updatedAt: '2026-01-04T00:00:00Z',
      updatedAtIso: '2026-01-04T00:00:00Z',
      data: makeResume({ summary: 'Newer local' }),
    };
    const cloud: SavedVersion = {
      id: 'srv-1',
      name: 'V',
      updatedAt: '2026-01-02T00:00:00Z',
      updatedAtIso: '2026-01-02T00:00:00Z',
      revision: 4,
      data: makeResume({ summary: 'Older cloud' }),
    };
    const decision = decideVersionSync(local, cloud);
    expect(decision.action).toBe('push-local');
    expect(decision.baseRevision).toBe(4);
  });

  it('builds a merge plan keeping cloud-only versions and flagging conflicts', () => {
    const localOnly: SyncableVersion = { id: 'l1', name: 'Local only', updatedAt: '2026-01-01T00:00:00Z', data: makeResume() };
    const divergentLocal: SyncableVersion = {
      id: 'l2',
      name: 'Shared',
      updatedAt: '2026-01-03T00:00:00Z',
      pendingSync: true,
      baseRevision: 1,
      data: makeResume({ summary: 'Local shared' }),
    };
    const cloudOnly: SavedVersion = { id: 'srv-only', name: 'Cloud only', updatedAt: '2026-01-01T00:00:00Z', revision: 1, data: makeResume() };
    const cloudShared: SavedVersion = { id: 'srv-shared', name: 'Shared', updatedAt: '2026-01-03T00:00:00Z', revision: 2, data: makeResume({ summary: 'Cloud shared' }) };

    const plan = planVersionMerge([localOnly, divergentLocal], [cloudOnly, cloudShared]);
    expect(plan.push.map((p) => p.local.id)).toEqual(['l1']);
    expect(plan.push[0].isNew).toBe(true);
    expect(plan.conflicts).toHaveLength(1);
    expect(plan.conflicts[0].local.id).toBe('l2');
    expect(plan.keepCloud.some((item) => item.cloud.id === 'srv-only')).toBe(true);
  });

  it('summarizes readable differences between local and cloud versions', () => {
    const local = makeResume({
      personalInfo: {
        fullName: 'Alice Local',
        jobTitle: 'Lead Dev',
        email: '',
        phone: '',
        location: '',
      },
      experience: [
        { id: 'e1', company: 'A', role: 'Dev', startDate: '', endDate: '', current: false, description: '' },
      ],
      skills: [{ id: 's1', name: 'React' }],
    });
    const cloud = makeResume({
      personalInfo: {
        fullName: 'Alice Cloud',
        jobTitle: 'Lead Dev',
        email: '',
        phone: '',
        location: '',
      },
      experience: [],
      skills: [],
    });
    const diff = summarizeVersionDiff(local, cloud);
    const byField = Object.fromEntries(diff.map((item) => [item.field, item]));
    expect(byField.fullName.changed).toBe(true);
    expect(byField.fullName.local).toBe('Alice Local');
    expect(byField.fullName.cloud).toBe('Alice Cloud');
    expect(byField.experience.changed).toBe(true);
    expect(byField.experience.local).toBe('1');
    expect(byField.experience.cloud).toBe('0');
    expect(byField.skills.changed).toBe(true);
    expect(byField.jobTitle.changed).toBe(false);
  });

  it('finds local applications missing from the cloud without duplicating matching ones', () => {
    const cloud: JobApplication[] = [
      { id: 'srv-1', companyName: 'Acme', roleTitle: 'Dev', jobDescription: '', appliedDate: '01/01/2026', status: 'draft', interviewSteps: [] },
    ];
    const local: JobApplication[] = [
      { id: 'temp-1', companyName: 'Acme', roleTitle: 'Dev', jobDescription: '', appliedDate: '01/01/2026', status: 'draft', interviewSteps: [] },
      { id: 'local-2', companyName: 'Beta', roleTitle: 'Lead', jobDescription: '', appliedDate: '02/01/2026', status: 'draft', interviewSteps: [] },
    ];
    const missing = findMissingLocalApplications(local, cloud);
    expect(missing.map((app) => app.id)).toEqual(['local-2']);
  });
});

describe('sync retry — optimistic concurrency & pending replay', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sends baseRevision on saveVersion and throws VersionConflictError on 409', async () => {
    const serverVersion = {
      id: 'srv-1',
      name: 'Version Initiale',
      updatedAt: '2026-01-03T10:00:00Z',
      updatedAtIso: '2026-01-03T10:00:00Z',
      revision: 4,
      data: makeResume({ summary: 'Cloud version' }),
      isLocked: false,
    };
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(409, {
        error: 'Conflit',
        code: 'VERSION_CONFLICT',
        server: serverVersion,
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem('ats_backend_jwt', 'jwt');

    await expect(
      apiService.saveVersion('Version Initiale', makeResume({ summary: 'Local version' }), false, {
        baseRevision: 3,
      })
    ).rejects.toBeInstanceOf(VersionConflictError);

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const sentBody = JSON.parse(String(init.body));
    expect(sentBody.baseRevision).toBe(3);
    expect(sentBody.versionName).toBe('Version Initiale');

    try {
      await apiService.saveVersion('Version Initiale', makeResume(), false, { baseRevision: 3 });
    } catch (error) {
      expect(error).toBeInstanceOf(VersionConflictError);
      expect((error as VersionConflictError).server.revision).toBe(4);
    }
  });

  it('keeps pending changes after a network failure and clears them once retried successfully', async () => {
    const local: SyncableVersion = {
      id: 'v-local',
      name: 'Version Initiale',
      updatedAt: '2026-01-03T10:00:00Z',
      updatedAtIso: '2026-01-03T10:00:00Z',
      revision: 2,
      baseRevision: 2,
      pendingSync: true,
      data: makeResume({ summary: 'Offline edit' }),
    };
    writeLocalVersions([local]);
    markVersionPending(local.id);

    const failingApi = {
      saveVersion: vi.fn().mockRejectedValue(new Error('network down')),
    };
    const first = await pushPendingVersions(failingApi);
    expect(first.failedIds).toEqual(['v-local']);
    expect(readLocalVersions()[0].pendingSync).toBe(true);
    expect(readPendingSync().versionIds).toContain('v-local');

    const saved: SavedVersion = {
      id: 'srv-1',
      name: 'Version Initiale',
      updatedAt: '2026-01-03T11:00:00Z',
      updatedAtIso: '2026-01-03T11:00:00Z',
      revision: 3,
      data: makeResume({ summary: 'Offline edit' }),
      isLocked: false,
    };
    const succeedingApi = {
      saveVersion: vi.fn().mockResolvedValue(saved),
    };
    const second = await pushPendingVersions(succeedingApi);
    expect(second.pushed).toHaveLength(1);
    expect(succeedingApi.saveVersion).toHaveBeenCalledWith(
      'Version Initiale',
      local.data,
      undefined,
      { baseRevision: 2 }
    );
    const stored = readLocalVersions()[0];
    expect(stored.pendingSync).toBe(false);
    expect(stored.revision).toBe(3);
    expect(readPendingSync().versionIds).not.toContain('v-local');
    expect(localStorage.getItem(LOCAL_VERSIONS_KEY)).toContain('Version Initiale');
  });

  it('reports conflicts from pushPendingVersions without overwriting local data', async () => {
    const local: SyncableVersion = {
      id: 'v-local',
      name: 'Version Initiale',
      updatedAt: '2026-01-03T10:00:00Z',
      pendingSync: true,
      baseRevision: 2,
      data: makeResume({ summary: 'Offline edit' }),
    };
    writeLocalVersions([local]);
    const server: SavedVersion = {
      id: 'srv-1',
      name: 'Version Initiale',
      updatedAt: '2026-01-03T12:00:00Z',
      revision: 5,
      data: makeResume({ summary: 'Other device edit' }),
    };
    const conflictApi = {
      saveVersion: vi.fn().mockRejectedValue(new VersionConflictError('Conflit', server)),
    };
    const result = await pushPendingVersions(conflictApi);
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0].server.revision).toBe(5);
    expect(readLocalVersions()[0].data.summary).toBe('Offline edit');
  });
});
