import { apiService, type ToolkitCloudSnapshot } from './apiService';
import { CONTACTS_STORAGE_KEY, type ContactRecord } from './contactCrm';
import { INTERVIEW_SIMULATOR_STORAGE_KEY, type SimulatorSession } from './interviewSimulator';
import { getMessageLibraryStorageKey, type MessageTemplate } from './messageLibrary';
import { WISHLIST_STORAGE_KEY, type WishlistOffer } from './wishlist';

/** Dispatched on `window` after Cloud toolkit data is merged into `localStorage`. */
export const TOOLKIT_SYNCED_EVENT = 'ats_toolkit_synced';

type ToolkitSyncApi = Pick<
  typeof apiService,
  'fetchToolkitSnapshot' | 'syncToolkitSnapshot' | 'isLoggedIn'
>;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const parseTimestamp = (value?: string): number => {
  if (!value || typeof value !== 'string') return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const resolveStorage = (storage?: Storage): Storage | null => {
  if (storage) return storage;
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch {
    // Restricted privacy mode or non-browser runtime.
  }
  return null;
};

const readJsonArray = <T>(storage: Storage | null, key: string): T[] => {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
};

const readJsonRecord = <T>(storage: Storage | null, key: string): Record<string, T> => {
  if (!storage) return {};
  try {
    const raw = storage.getItem(key);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return isPlainObject(parsed) ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
};

/**
 * Merges two entity arrays losslessly by `id`.
 * When an entry exists on both sides, the entry with the newer `updatedAt` timestamp wins;
 * ties keep the cloud entry without marking a push. Sets `shouldPush` when any local entry
 * is absent from cloud or newer than cloud.
 */
export function mergeByIdLatest<T extends { id: string; updatedAt?: string }>(
  local: T[],
  cloud: T[]
): { merged: T[]; shouldPush: boolean } {
  const localById = new Map<string, T>();
  for (const item of local) {
    if (item && typeof item.id === 'string' && item.id) {
      localById.set(item.id, item);
    }
  }

  const cloudIds = new Set<string>();
  const merged: T[] = [];
  let shouldPush = false;

  for (const cloudItem of cloud) {
    if (!cloudItem || typeof cloudItem.id !== 'string' || !cloudItem.id) continue;
    cloudIds.add(cloudItem.id);
    const localItem = localById.get(cloudItem.id);
    if (!localItem) {
      merged.push(cloudItem);
      continue;
    }
    if (parseTimestamp(localItem.updatedAt) > parseTimestamp(cloudItem.updatedAt)) {
      merged.push(localItem);
      shouldPush = true;
    } else {
      merged.push(cloudItem);
    }
  }

  for (const localItem of local) {
    if (!localItem || typeof localItem.id !== 'string' || !localItem.id) continue;
    if (!cloudIds.has(localItem.id)) {
      merged.push(localItem);
      shouldPush = true;
    }
  }

  return { merged, shouldPush };
}

/**
 * Merges two interview simulator session maps losslessly by session key.
 * When a session exists on both sides, the entry with the newer `updatedAt` timestamp wins;
 * ties keep the cloud session without marking a push.
 */
export function mergeSimulatorSessions(
  local: Record<string, SimulatorSession>,
  cloud: Record<string, SimulatorSession>
): { merged: Record<string, SimulatorSession>; shouldPush: boolean } {
  const merged: Record<string, SimulatorSession> = {};
  let shouldPush = false;

  for (const [key, cloudSession] of Object.entries(cloud)) {
    const localSession = Object.prototype.hasOwnProperty.call(local, key) ? local[key] : undefined;
    if (!localSession) {
      merged[key] = cloudSession;
      continue;
    }
    if (parseTimestamp(localSession?.updatedAt) > parseTimestamp(cloudSession?.updatedAt)) {
      merged[key] = localSession;
      shouldPush = true;
    } else {
      merged[key] = cloudSession;
    }
  }

  for (const [key, localSession] of Object.entries(local)) {
    if (!Object.prototype.hasOwnProperty.call(cloud, key)) {
      merged[key] = localSession;
      shouldPush = true;
    }
  }

  return { merged, shouldPush };
}

/**
 * Losslessly merges local and cloud EPIC-F9 toolkit snapshots across all modules.
 */
export function mergeToolkitSnapshots(
  local: ToolkitCloudSnapshot,
  cloud: ToolkitCloudSnapshot
): { merged: ToolkitCloudSnapshot; shouldPush: boolean } {
  const wishlist = mergeByIdLatest(local.wishlistOffers, cloud.wishlistOffers);
  const contacts = mergeByIdLatest(local.contacts, cloud.contacts);
  const templatesFr = mergeByIdLatest(local.messageTemplatesFr, cloud.messageTemplatesFr);
  const templatesEn = mergeByIdLatest(local.messageTemplatesEn, cloud.messageTemplatesEn);
  const sessions = mergeSimulatorSessions(
    local.interviewSimulatorSessions,
    cloud.interviewSimulatorSessions
  );

  return {
    merged: {
      wishlistOffers: wishlist.merged,
      contacts: contacts.merged,
      messageTemplatesFr: templatesFr.merged,
      messageTemplatesEn: templatesEn.merged,
      interviewSimulatorSessions: sessions.merged,
    },
    shouldPush:
      wishlist.shouldPush ||
      contacts.shouldPush ||
      templatesFr.shouldPush ||
      templatesEn.shouldPush ||
      sessions.shouldPush,
  };
}

/**
 * Reads all stored interview simulator sessions safely from storage.
 */
export function readLocalSimulatorSessions(
  storage?: Storage
): Record<string, SimulatorSession> {
  return readJsonRecord<SimulatorSession>(
    resolveStorage(storage),
    INTERVIEW_SIMULATOR_STORAGE_KEY
  );
}

/**
 * Reads the current EPIC-F9 toolkit state from `localStorage` (or a supplied `Storage`).
 * Never throws when storage is unavailable or contains malformed JSON.
 */
export function readLocalToolkitSnapshot(storage?: Storage): ToolkitCloudSnapshot {
  const target = resolveStorage(storage);
  return {
    wishlistOffers: readJsonArray<WishlistOffer>(target, WISHLIST_STORAGE_KEY),
    contacts: readJsonArray<ContactRecord>(target, CONTACTS_STORAGE_KEY),
    messageTemplatesFr: readJsonArray<MessageTemplate>(
      target,
      getMessageLibraryStorageKey('fr')
    ),
    messageTemplatesEn: readJsonArray<MessageTemplate>(
      target,
      getMessageLibraryStorageKey('en')
    ),
    interviewSimulatorSessions: readLocalSimulatorSessions(target ?? undefined),
  };
}

/**
 * Writes a merged EPIC-F9 toolkit snapshot to `localStorage` (or a supplied `Storage`).
 * For message template arrays, avoids overwriting an absent key with `[]` so built-in
 * default templates remain intact on fresh clients.
 */
export function writeLocalToolkitSnapshot(
  snapshot: ToolkitCloudSnapshot,
  storage?: Storage
): void {
  const target = resolveStorage(storage);
  if (!target) return;

  const safeSet = (key: string, value: unknown) => {
    try {
      target.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota or restricted-mode errors.
    }
  };

  safeSet(WISHLIST_STORAGE_KEY, snapshot.wishlistOffers);
  safeSet(CONTACTS_STORAGE_KEY, snapshot.contacts);

  const frKey = getMessageLibraryStorageKey('fr');
  if (snapshot.messageTemplatesFr.length > 0 || safeGetItem(target, frKey) !== null) {
    safeSet(frKey, snapshot.messageTemplatesFr);
  }

  const enKey = getMessageLibraryStorageKey('en');
  if (snapshot.messageTemplatesEn.length > 0 || safeGetItem(target, enKey) !== null) {
    safeSet(enKey, snapshot.messageTemplatesEn);
  }

  safeSet(INTERVIEW_SIMULATOR_STORAGE_KEY, snapshot.interviewSimulatorSessions);
}

const safeGetItem = (storage: Storage, key: string): string | null => {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

/**
 * Fetches the cloud toolkit snapshot, merges it losslessly with localStorage,
 * persists the merged state, emits `TOOLKIT_SYNCED_EVENT`, and pushes local-only
 * or newer entries back to the server when needed.
 */
export async function syncToolkitWithCloud(
  api: ToolkitSyncApi = apiService
): Promise<boolean> {
  if (!api.isLoggedIn()) return false;
  try {
    const cloud = await api.fetchToolkitSnapshot();
    if (!cloud) return false;

    const local = readLocalToolkitSnapshot();
    const { merged, shouldPush } = mergeToolkitSnapshots(local, cloud);
    writeLocalToolkitSnapshot(merged);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(TOOLKIT_SYNCED_EVENT));
    }

    if (shouldPush) {
      await api.syncToolkitSnapshot(merged);
    }

    return true;
  } catch {
    return false;
  }
}

/** Fire-and-forget cloud push for wishlist offers when authenticated. */
export function pushWishlistToCloud(offers: WishlistOffer[]): void {
  if (!apiService.isLoggedIn()) return;
  void apiService.saveWishlistOffersCloud(offers).catch(() => {});
}

/** Fire-and-forget cloud push for CRM contacts when authenticated. */
export function pushContactsToCloud(contacts: ContactRecord[]): void {
  if (!apiService.isLoggedIn()) return;
  void apiService.saveContactsCloud(contacts).catch(() => {});
}

/** Fire-and-forget cloud push for message templates of the given language when authenticated. */
export function pushMessageTemplatesToCloud(
  language: 'fr' | 'en',
  templates: MessageTemplate[]
): void {
  if (!apiService.isLoggedIn()) return;
  void apiService.saveMessageTemplatesCloud(language, templates).catch(() => {});
}

/** Fire-and-forget cloud push for interview simulator sessions when authenticated. */
export function pushInterviewSimulatorToCloud(
  sessions: Record<string, SimulatorSession>
): void {
  if (!apiService.isLoggedIn()) return;
  void apiService.saveInterviewSimulatorSessionsCloud(sessions).catch(() => {});
}
