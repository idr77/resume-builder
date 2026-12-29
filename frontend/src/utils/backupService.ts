import {
  STANDALONE_CAREER_TRACKING_STORAGE_KEY,
  TRACKER_LOCAL_STORAGE_KEY,
} from './aiContext/types';
import { CONTACTS_STORAGE_KEY } from './contactCrm';
import { INTERVIEW_SIMULATOR_STORAGE_KEY } from './interviewSimulator';
import {
  LLM_PROVIDERS,
  SELECTED_LLM_PROVIDER_KEY,
  isLlmProviderId,
  normalizeLlmProvider,
  type LlmProviderId,
} from './llmApiService';
import { getMessageLibraryStorageKey } from './messageLibrary';
import { UI_MODE_STORAGE_KEY, normalizeUiMode, type UiMode } from './uiMode';
import { WISHLIST_STORAGE_KEY } from './wishlist';

export const RESUMES_HISTORY_STORAGE_KEY = 'ats_resumes_history';
export const DEFAULT_CV_VERSION_STORAGE_KEY = 'ats_default_cv_version_id';
export const APP_THEME_STORAGE_KEY = 'app_theme';
export const AI_ECO_MODE_KEY = 'ats_ai_eco_mode';
export const MESSAGE_LIBRARY_FR_STORAGE_KEY = getMessageLibraryStorageKey('fr');
export const MESSAGE_LIBRARY_EN_STORAGE_KEY = getMessageLibraryStorageKey('en');

/**
 * Full local backup JSON payload exported and restored from SettingsModal.
 * Includes core CV/Tracker data, multi-provider LLM settings, UI preferences,
 * EPIC-F9 local modules, and standalone career tracking.
 */
export interface FullBackupPayload {
  ats_resumes_history: unknown[];
  ats_applications_tracker: unknown[];
  ats_default_cv_version_id: string | null;
  gemini_api_key: string;
  gemini_model: string;
  llm_provider: LlmProviderId;
  openai_api_key: string;
  openai_model: string;
  openai_base_url: string;
  groq_api_key: string;
  groq_model: string;
  anthropic_api_key: string;
  anthropic_model: string;
  app_theme: string;
  ats_ai_eco_mode: string;
  ats_ui_mode: UiMode;
  [WISHLIST_STORAGE_KEY]: unknown[];
  [CONTACTS_STORAGE_KEY]: unknown[];
  ats_message_library_v1_fr: unknown[];
  ats_message_library_v1_en: unknown[];
  [INTERVIEW_SIMULATOR_STORAGE_KEY]: Record<string, unknown>;
  [STANDALONE_CAREER_TRACKING_STORAGE_KEY]: Record<string, unknown> | null;
  exportedAt: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function resolveStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

function safeGet(storage: Storage | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function readJsonArray(storage: Storage | null, key: string): unknown[] {
  const raw = safeGet(storage, key);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readJsonObject(storage: Storage | null, key: string): Record<string, unknown> {
  const raw = safeGet(storage, key);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function readNullableJsonObject(
  storage: Storage | null,
  key: string
): Record<string, unknown> | null {
  const raw = safeGet(storage, key);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readTrimmedOrDefault(storage: Storage | null, key: string, fallback: string): string {
  const stored = safeGet(storage, key);
  return stored && stored.trim() ? stored.trim() : fallback;
}

/**
 * Reads all supported localStorage keys into a serializable full backup payload.
 * Corrupted JSON entries safely fall back to empty arrays, empty objects, or null.
 */
export function buildFullBackupPayload(storage?: Storage): FullBackupPayload {
  const target = resolveStorage(storage);

  return {
    ats_resumes_history: readJsonArray(target, RESUMES_HISTORY_STORAGE_KEY),
    ats_applications_tracker: readJsonArray(target, TRACKER_LOCAL_STORAGE_KEY),
    ats_default_cv_version_id: safeGet(target, DEFAULT_CV_VERSION_STORAGE_KEY) || null,
    gemini_api_key: safeGet(target, 'gemini_api_key') || '',
    gemini_model: readTrimmedOrDefault(target, 'gemini_model', LLM_PROVIDERS.GEMINI.defaultModel),
    llm_provider: normalizeLlmProvider(safeGet(target, SELECTED_LLM_PROVIDER_KEY)),
    openai_api_key: safeGet(target, 'openai_api_key') || '',
    openai_model: readTrimmedOrDefault(target, 'openai_model', LLM_PROVIDERS.OPENAI.defaultModel),
    openai_base_url: readTrimmedOrDefault(
      target,
      'openai_base_url',
      LLM_PROVIDERS.OPENAI.defaultBaseUrl || ''
    ),
    groq_api_key: safeGet(target, 'groq_api_key') || '',
    groq_model: readTrimmedOrDefault(target, 'groq_model', LLM_PROVIDERS.GROQ.defaultModel),
    anthropic_api_key: safeGet(target, 'anthropic_api_key') || '',
    anthropic_model: readTrimmedOrDefault(
      target,
      'anthropic_model',
      LLM_PROVIDERS.ANTHROPIC.defaultModel
    ),
    app_theme: safeGet(target, APP_THEME_STORAGE_KEY) || 'light',
    ats_ai_eco_mode: safeGet(target, AI_ECO_MODE_KEY) ?? 'true',
    ats_ui_mode: normalizeUiMode(safeGet(target, UI_MODE_STORAGE_KEY)),
    [WISHLIST_STORAGE_KEY]: readJsonArray(target, WISHLIST_STORAGE_KEY),
    [CONTACTS_STORAGE_KEY]: readJsonArray(target, CONTACTS_STORAGE_KEY),
    ats_message_library_v1_fr: readJsonArray(target, MESSAGE_LIBRARY_FR_STORAGE_KEY),
    ats_message_library_v1_en: readJsonArray(target, MESSAGE_LIBRARY_EN_STORAGE_KEY),
    [INTERVIEW_SIMULATOR_STORAGE_KEY]: readJsonObject(target, INTERVIEW_SIMULATOR_STORAGE_KEY),
    [STANDALONE_CAREER_TRACKING_STORAGE_KEY]: readNullableJsonObject(
      target,
      STANDALONE_CAREER_TRACKING_STORAGE_KEY
    ),
    exportedAt: new Date().toISOString(),
  };
}

/**
 * Validates and restores a parsed full backup JSON payload into storage.
 * Missing or null optional keys (e.g., legacy backups) are ignored so existing data is preserved.
 */
export function restoreFullBackupPayload(parsed: unknown, storage?: Storage): void {
  if (!isPlainObject(parsed)) {
    throw new Error('Invalid backup payload: expected a JSON object.');
  }

  const target = resolveStorage(storage);
  if (!target) {
    throw new Error('Storage is not available.');
  }

  if (Array.isArray(parsed.ats_resumes_history)) {
    target.setItem(RESUMES_HISTORY_STORAGE_KEY, JSON.stringify(parsed.ats_resumes_history));
  }
  if (Array.isArray(parsed.ats_applications_tracker)) {
    target.setItem(TRACKER_LOCAL_STORAGE_KEY, JSON.stringify(parsed.ats_applications_tracker));
  }
  if (
    typeof parsed.ats_default_cv_version_id === 'string' &&
    parsed.ats_default_cv_version_id.length > 0
  ) {
    target.setItem(DEFAULT_CV_VERSION_STORAGE_KEY, parsed.ats_default_cv_version_id);
  }
  if (typeof parsed.gemini_api_key === 'string' && parsed.gemini_api_key.length > 0) {
    target.setItem('gemini_api_key', parsed.gemini_api_key);
  }
  if (typeof parsed.gemini_model === 'string' && parsed.gemini_model.trim()) {
    target.setItem('gemini_model', parsed.gemini_model.trim());
  }
  if (typeof parsed.openai_api_key === 'string') {
    target.setItem('openai_api_key', parsed.openai_api_key);
  }
  if (typeof parsed.openai_model === 'string') {
    target.setItem('openai_model', parsed.openai_model);
  }
  if (typeof parsed.openai_base_url === 'string') {
    target.setItem('openai_base_url', parsed.openai_base_url);
  }
  if (typeof parsed.groq_api_key === 'string') {
    target.setItem('groq_api_key', parsed.groq_api_key);
  }
  if (typeof parsed.groq_model === 'string') {
    target.setItem('groq_model', parsed.groq_model);
  }
  if (typeof parsed.anthropic_api_key === 'string') {
    target.setItem('anthropic_api_key', parsed.anthropic_api_key);
  }
  if (typeof parsed.anthropic_model === 'string') {
    target.setItem('anthropic_model', parsed.anthropic_model);
  }
  if (typeof parsed.llm_provider === 'string' && isLlmProviderId(parsed.llm_provider)) {
    target.setItem(SELECTED_LLM_PROVIDER_KEY, parsed.llm_provider.toUpperCase());
  }
  if (typeof parsed.app_theme === 'string' && parsed.app_theme.length > 0) {
    target.setItem(APP_THEME_STORAGE_KEY, parsed.app_theme);
  }
  if (typeof parsed.ats_ai_eco_mode === 'boolean' || typeof parsed.ats_ai_eco_mode === 'string') {
    target.setItem(AI_ECO_MODE_KEY, String(parsed.ats_ai_eco_mode));
  }
  if (parsed.ats_ui_mode === 'simple' || parsed.ats_ui_mode === 'advanced') {
    target.setItem(UI_MODE_STORAGE_KEY, parsed.ats_ui_mode);
  }

  // EPIC-F9 local modules & standalone career tracking
  if (Array.isArray(parsed[WISHLIST_STORAGE_KEY])) {
    target.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(parsed[WISHLIST_STORAGE_KEY]));
  }
  if (Array.isArray(parsed[CONTACTS_STORAGE_KEY])) {
    target.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(parsed[CONTACTS_STORAGE_KEY]));
  }
  if (Array.isArray(parsed[MESSAGE_LIBRARY_FR_STORAGE_KEY])) {
    target.setItem(
      MESSAGE_LIBRARY_FR_STORAGE_KEY,
      JSON.stringify(parsed[MESSAGE_LIBRARY_FR_STORAGE_KEY])
    );
  }
  if (Array.isArray(parsed[MESSAGE_LIBRARY_EN_STORAGE_KEY])) {
    target.setItem(
      MESSAGE_LIBRARY_EN_STORAGE_KEY,
      JSON.stringify(parsed[MESSAGE_LIBRARY_EN_STORAGE_KEY])
    );
  }
  if (isPlainObject(parsed[INTERVIEW_SIMULATOR_STORAGE_KEY])) {
    target.setItem(
      INTERVIEW_SIMULATOR_STORAGE_KEY,
      JSON.stringify(parsed[INTERVIEW_SIMULATOR_STORAGE_KEY])
    );
  }
  if (isPlainObject(parsed[STANDALONE_CAREER_TRACKING_STORAGE_KEY])) {
    target.setItem(
      STANDALONE_CAREER_TRACKING_STORAGE_KEY,
      JSON.stringify(parsed[STANDALONE_CAREER_TRACKING_STORAGE_KEY])
    );
  }
}
