import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiService, type ToolkitCloudSnapshot } from '../apiService';
import { CONTACTS_STORAGE_KEY, type ContactRecord } from '../contactCrm';
import { INTERVIEW_SIMULATOR_STORAGE_KEY, type SimulatorSession } from '../interviewSimulator';
import { getMessageLibraryStorageKey, type MessageTemplate } from '../messageLibrary';
import {
  TOOLKIT_SYNCED_EVENT,
  mergeByIdLatest,
  mergeSimulatorSessions,
  mergeToolkitSnapshots,
  pushContactsToCloud,
  pushInterviewSimulatorToCloud,
  pushMessageTemplatesToCloud,
  pushWishlistToCloud,
  readLocalSimulatorSessions,
  readLocalToolkitSnapshot,
  syncToolkitWithCloud,
  writeLocalToolkitSnapshot,
} from '../toolkitSync';
import { WISHLIST_STORAGE_KEY, type WishlistOffer } from '../wishlist';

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

const makeOffer = (id: string, companyName: string, updatedAt: string): WishlistOffer => ({
  id,
  companyName,
  roleTitle: 'Engineer',
  createdAt: updatedAt,
  updatedAt,
});

const makeContact = (id: string, name: string, updatedAt: string): ContactRecord => ({
  id,
  name,
  role: 'Recruiter',
  company: 'Acme',
  email: '',
  phone: '',
  linkedin: '',
  relationship: 'recruiter',
  notes: '',
  interactions: [],
  createdAt: updatedAt,
  updatedAt,
});

const makeTemplate = (id: string, name: string, updatedAt?: string): MessageTemplate => ({
  id,
  name,
  category: 'custom',
  subject: `Subject ${name}`,
  body: `Body ${name}`,
  isDefault: false,
  updatedAt,
});

const makeSession = (updatedAt: string, answerText: string): SimulatorSession => ({
  questions: [
    { id: 'sim-q-1', question: 'Why this role?', category: 'motivation' },
  ],
  answers: { 'sim-q-1': answerText },
  feedbacks: {},
  source: 'local',
  updatedAt,
});

const emptySnapshot = (): ToolkitCloudSnapshot => ({
  wishlistOffers: [],
  contacts: [],
  messageTemplatesFr: [],
  messageTemplatesEn: [],
  interviewSimulatorSessions: {},
});

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('toolkitSync — mergeByIdLatest', () => {
  it('merges union of local and cloud entries and sets shouldPush when local has extra entry', () => {
    const local = [
      makeOffer('o-1', 'Local Only', '2026-01-02T00:00:00.000Z'),
      makeOffer('o-2', 'Shared', '2026-01-01T00:00:00.000Z'),
    ];
    const cloud = [
      makeOffer('o-2', 'Shared', '2026-01-01T00:00:00.000Z'),
      makeOffer('o-3', 'Cloud Only', '2026-01-03T00:00:00.000Z'),
    ];

    const result = mergeByIdLatest(local, cloud);
    expect(result.shouldPush).toBe(true);
    expect(result.merged.map((o) => o.id).sort()).toEqual(['o-1', 'o-2', 'o-3']);
  });

  it('picks newer local entry and sets shouldPush = true', () => {
    const local = [makeOffer('o-1', 'Newer Local', '2026-02-01T12:00:00.000Z')];
    const cloud = [makeOffer('o-1', 'Older Cloud', '2026-02-01T10:00:00.000Z')];

    const result = mergeByIdLatest(local, cloud);
    expect(result.shouldPush).toBe(true);
    expect(result.merged[0].companyName).toBe('Newer Local');
  });

  it('picks newer cloud entry without requiring push', () => {
    const local = [makeOffer('o-1', 'Older Local', '2026-02-01T08:00:00.000Z')];
    const cloud = [makeOffer('o-1', 'Newer Cloud', '2026-02-01T12:00:00.000Z')];

    const result = mergeByIdLatest(local, cloud);
    expect(result.shouldPush).toBe(false);
    expect(result.merged[0].companyName).toBe('Newer Cloud');
  });

  it('keeps cloud entry on timestamp tie without requiring push', () => {
    const ts = '2026-02-01T12:00:00.000Z';
    const local = [makeOffer('o-1', 'Local Copy', ts)];
    const cloud = [makeOffer('o-1', 'Cloud Copy', ts)];

    const result = mergeByIdLatest(local, cloud);
    expect(result.shouldPush).toBe(false);
    expect(result.merged[0].companyName).toBe('Cloud Copy');
  });
});

describe('toolkitSync — mergeSimulatorSessions & mergeToolkitSnapshots', () => {
  it('merges session maps by key preferring newer updatedAt', () => {
    const local: Record<string, SimulatorSession> = {
      'app-1::general': makeSession('2026-03-01T12:00:00.000Z', 'local newer'),
      'app-2::general': makeSession('2026-03-01T08:00:00.000Z', 'local older'),
      'app-3::step-1': makeSession('2026-03-01T09:00:00.000Z', 'local only'),
    };
    const cloud: Record<string, SimulatorSession> = {
      'app-1::general': makeSession('2026-03-01T10:00:00.000Z', 'cloud older'),
      'app-2::general': makeSession('2026-03-01T14:00:00.000Z', 'cloud newer'),
      'app-4::step-2': makeSession('2026-03-01T11:00:00.000Z', 'cloud only'),
    };

    const result = mergeSimulatorSessions(local, cloud);
    expect(result.shouldPush).toBe(true);
    expect(result.merged['app-1::general'].answers['sim-q-1']).toBe('local newer');
    expect(result.merged['app-2::general'].answers['sim-q-1']).toBe('cloud newer');
    expect(result.merged['app-3::step-1'].answers['sim-q-1']).toBe('local only');
    expect(result.merged['app-4::step-2'].answers['sim-q-1']).toBe('cloud only');
  });

  it('merges full toolkit snapshots across all five modules', () => {
    const local: ToolkitCloudSnapshot = {
      wishlistOffers: [makeOffer('o-1', 'Local Co', '2026-03-01T10:00:00.000Z')],
      contacts: [makeContact('c-1', 'Alice', '2026-03-01T10:00:00.000Z')],
      messageTemplatesFr: [makeTemplate('t-fr-1', 'FR Custom', '2026-03-01T10:00:00.000Z')],
      messageTemplatesEn: [],
      interviewSimulatorSessions: {},
    };
    const cloud: ToolkitCloudSnapshot = {
      wishlistOffers: [],
      contacts: [makeContact('c-2', 'Bob', '2026-03-01T10:00:00.000Z')],
      messageTemplatesFr: [],
      messageTemplatesEn: [makeTemplate('t-en-1', 'EN Custom', '2026-03-01T10:00:00.000Z')],
      interviewSimulatorSessions: {
        'app-1::general': makeSession('2026-03-01T10:00:00.000Z', 'cloud answer'),
      },
    };

    const result = mergeToolkitSnapshots(local, cloud);
    expect(result.shouldPush).toBe(true);
    expect(result.merged.wishlistOffers).toHaveLength(1);
    expect(result.merged.contacts.map((c) => c.id).sort()).toEqual(['c-1', 'c-2']);
    expect(result.merged.messageTemplatesFr).toHaveLength(1);
    expect(result.merged.messageTemplatesEn).toHaveLength(1);
    expect(Object.keys(result.merged.interviewSimulatorSessions)).toEqual(['app-1::general']);
  });
});

describe('toolkitSync — storage read/write safety', () => {
  it('falls back gracefully on corrupt JSON and non-matching types', () => {
    const storage = createMemoryStorage();
    storage.setItem(WISHLIST_STORAGE_KEY, '{not-json');
    storage.setItem(CONTACTS_STORAGE_KEY, '{"not":"array"}');
    storage.setItem(getMessageLibraryStorageKey('fr'), '123');
    storage.setItem(getMessageLibraryStorageKey('en'), 'null');
    storage.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, '["not","object"]');

    expect(readLocalToolkitSnapshot(storage)).toEqual(emptySnapshot());
    expect(readLocalSimulatorSessions(storage)).toEqual({});
  });

  it('does not throw when localStorage is unavailable (Node runtime)', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(readLocalToolkitSnapshot()).toEqual(emptySnapshot());
    expect(() => writeLocalToolkitSnapshot(emptySnapshot())).not.toThrow();
  });

  it('does not overwrite absent message template keys with [] on write', () => {
    const storage = createMemoryStorage();
    const snapshot: ToolkitCloudSnapshot = {
      wishlistOffers: [makeOffer('o-1', 'Acme', '2026-03-01T10:00:00.000Z')],
      contacts: [],
      messageTemplatesFr: [],
      messageTemplatesEn: [],
      interviewSimulatorSessions: {},
    };

    writeLocalToolkitSnapshot(snapshot, storage);
    expect(storage.getItem(getMessageLibraryStorageKey('fr'))).toBeNull();
    expect(storage.getItem(getMessageLibraryStorageKey('en'))).toBeNull();
    expect(JSON.parse(storage.getItem(WISHLIST_STORAGE_KEY)!)).toHaveLength(1);

    // When key already exists, writing [] is allowed to keep explicit resets in sync.
    storage.setItem(getMessageLibraryStorageKey('fr'), JSON.stringify([makeTemplate('t-1', 'Old')]));
    writeLocalToolkitSnapshot(snapshot, storage);
    expect(storage.getItem(getMessageLibraryStorageKey('fr'))).toBe('[]');
    expect(storage.getItem(getMessageLibraryStorageKey('en'))).toBeNull();
  });
});

describe('toolkitSync — syncToolkitWithCloud', () => {
  it('returns false immediately when user is not logged in', async () => {
    const fetchToolkitSnapshot = vi.fn();
    const syncToolkitSnapshot = vi.fn();

    const ok = await syncToolkitWithCloud({
      isLoggedIn: () => false,
      fetchToolkitSnapshot,
      syncToolkitSnapshot,
    });

    expect(ok).toBe(false);
    expect(fetchToolkitSnapshot).not.toHaveBeenCalled();
    expect(syncToolkitSnapshot).not.toHaveBeenCalled();
  });

  it('returns false when cloud snapshot is null (offline / error)', async () => {
    const syncToolkitSnapshot = vi.fn();

    const ok = await syncToolkitWithCloud({
      isLoggedIn: () => true,
      fetchToolkitSnapshot: vi.fn().mockResolvedValue(null),
      syncToolkitSnapshot,
    });

    expect(ok).toBe(false);
    expect(syncToolkitSnapshot).not.toHaveBeenCalled();
  });

  it('merges, writes localStorage, dispatches event, and pushes when local has newer data', async () => {
    const fakeWindow = new EventTarget();
    vi.stubGlobal('window', fakeWindow);
    const onSynced = vi.fn();
    fakeWindow.addEventListener(TOOLKIT_SYNCED_EVENT, onSynced);

    localStorage.setItem(
      WISHLIST_STORAGE_KEY,
      JSON.stringify([makeOffer('o-1', 'Local Newer', '2026-04-02T10:00:00.000Z')])
    );

    const cloud: ToolkitCloudSnapshot = {
      ...emptySnapshot(),
      wishlistOffers: [makeOffer('o-1', 'Cloud Older', '2026-04-01T10:00:00.000Z')],
      contacts: [makeContact('c-1', 'Cloud Contact', '2026-04-01T10:00:00.000Z')],
    };
    const syncToolkitSnapshot = vi.fn().mockResolvedValue(true);

    const ok = await syncToolkitWithCloud({
      isLoggedIn: () => true,
      fetchToolkitSnapshot: vi.fn().mockResolvedValue(cloud),
      syncToolkitSnapshot,
    });

    expect(ok).toBe(true);
    expect(onSynced).toHaveBeenCalledTimes(1);
    expect(syncToolkitSnapshot).toHaveBeenCalledTimes(1);
    const pushed = syncToolkitSnapshot.mock.calls[0][0] as ToolkitCloudSnapshot;
    expect(pushed.wishlistOffers[0].companyName).toBe('Local Newer');
    expect(pushed.contacts[0].id).toBe('c-1');

    const persisted = readLocalToolkitSnapshot();
    expect(persisted.wishlistOffers[0].companyName).toBe('Local Newer');
    expect(persisted.contacts[0].id).toBe('c-1');
  });

  it('does not push back to cloud when cloud is already up to date', async () => {
    const cloud: ToolkitCloudSnapshot = {
      ...emptySnapshot(),
      wishlistOffers: [makeOffer('o-1', 'Cloud Newer', '2026-04-05T10:00:00.000Z')],
    };
    localStorage.setItem(
      WISHLIST_STORAGE_KEY,
      JSON.stringify([makeOffer('o-1', 'Local Older', '2026-04-01T10:00:00.000Z')])
    );
    const syncToolkitSnapshot = vi.fn().mockResolvedValue(true);

    const ok = await syncToolkitWithCloud({
      isLoggedIn: () => true,
      fetchToolkitSnapshot: vi.fn().mockResolvedValue(cloud),
      syncToolkitSnapshot,
    });

    expect(ok).toBe(true);
    expect(syncToolkitSnapshot).not.toHaveBeenCalled();
    expect(readLocalToolkitSnapshot().wishlistOffers[0].companyName).toBe('Cloud Newer');
  });
});

describe('toolkitSync — guarded push helpers', () => {
  it('does not call apiService push methods when logged out', () => {
    vi.spyOn(apiService, 'isLoggedIn').mockReturnValue(false);
    const w = vi.spyOn(apiService, 'saveWishlistOffersCloud').mockResolvedValue(true);
    const c = vi.spyOn(apiService, 'saveContactsCloud').mockResolvedValue(true);
    const m = vi.spyOn(apiService, 'saveMessageTemplatesCloud').mockResolvedValue(true);
    const s = vi.spyOn(apiService, 'saveInterviewSimulatorSessionsCloud').mockResolvedValue(true);

    pushWishlistToCloud([]);
    pushContactsToCloud([]);
    pushMessageTemplatesToCloud('fr', []);
    pushInterviewSimulatorToCloud({});

    expect(w).not.toHaveBeenCalled();
    expect(c).not.toHaveBeenCalled();
    expect(m).not.toHaveBeenCalled();
    expect(s).not.toHaveBeenCalled();
  });

  it('calls apiService push methods when logged in and swallows rejections', async () => {
    vi.spyOn(apiService, 'isLoggedIn').mockReturnValue(true);
    const w = vi.spyOn(apiService, 'saveWishlistOffersCloud').mockRejectedValue(new Error('offline'));
    const c = vi.spyOn(apiService, 'saveContactsCloud').mockResolvedValue(true);
    const m = vi.spyOn(apiService, 'saveMessageTemplatesCloud').mockResolvedValue(true);
    const s = vi.spyOn(apiService, 'saveInterviewSimulatorSessionsCloud').mockResolvedValue(true);

    pushWishlistToCloud([makeOffer('o-1', 'Acme', '2026-04-01T10:00:00.000Z')]);
    pushContactsToCloud([makeContact('c-1', 'Jane', '2026-04-01T10:00:00.000Z')]);
    pushMessageTemplatesToCloud('en', [makeTemplate('t-1', 'Hello')]);
    pushInterviewSimulatorToCloud({ 'a::b': makeSession('2026-04-01T10:00:00.000Z', 'ans') });

    expect(w).toHaveBeenCalledTimes(1);
    expect(c).toHaveBeenCalledTimes(1);
    expect(m).toHaveBeenCalledWith('en', [makeTemplate('t-1', 'Hello')]);
    expect(s).toHaveBeenCalledTimes(1);
    await Promise.resolve();
  });
});

describe('apiService — toolkit snapshot normalization & graceful failure', () => {
  it('normalizes missing fields to empty arrays/objects on fetchToolkitSnapshot', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))
    );

    const snapshot = await apiService.fetchToolkitSnapshot();
    expect(snapshot).toEqual(emptySnapshot());
  });

  it('returns null / false gracefully on network error without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

    expect(await apiService.fetchToolkitSnapshot()).toBeNull();
    expect(await apiService.syncToolkitSnapshot(emptySnapshot())).toBe(false);
    expect(await apiService.saveWishlistOffersCloud([])).toBe(false);
    expect(await apiService.saveContactsCloud([])).toBe(false);
    expect(await apiService.saveMessageTemplatesCloud('fr', [])).toBe(false);
    expect(await apiService.saveInterviewSimulatorSessionsCloud({})).toBe(false);
  });

  it('caches 403 FEATURE_REQUIRES_PRO lock for toolkit_cloud_sync and resets on logout', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: 'Pro required',
          code: 'FEATURE_REQUIRES_PRO',
          feature: 'toolkit_cloud_sync',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    expect(apiService.canUseToolkitCloudSync()).toBe(true);
    expect(await apiService.fetchToolkitSnapshot()).toBeNull();
    expect(apiService.canUseToolkitCloudSync()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Subsequent calls skip fetch while locked
    expect(await apiService.saveWishlistOffersCloud([])).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Logout clears the lock
    await apiService.logout();
    expect(apiService.canUseToolkitCloudSync()).toBe(true);
  });
});
