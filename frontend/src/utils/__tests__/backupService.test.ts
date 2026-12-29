import { describe, expect, it } from 'vitest';
import {
  STANDALONE_CAREER_TRACKING_STORAGE_KEY,
  TRACKER_LOCAL_STORAGE_KEY,
} from '../aiContext/types';
import {
  AI_ECO_MODE_KEY,
  APP_THEME_STORAGE_KEY,
  DEFAULT_CV_VERSION_STORAGE_KEY,
  MESSAGE_LIBRARY_EN_STORAGE_KEY,
  MESSAGE_LIBRARY_FR_STORAGE_KEY,
  RESUMES_HISTORY_STORAGE_KEY,
  buildFullBackupPayload,
  restoreFullBackupPayload,
} from '../backupService';
import { CONTACTS_STORAGE_KEY } from '../contactCrm';
import { INTERVIEW_SIMULATOR_STORAGE_KEY } from '../interviewSimulator';
import { LLM_PROVIDERS, SELECTED_LLM_PROVIDER_KEY } from '../llmApiService';
import { UI_MODE_STORAGE_KEY } from '../uiMode';
import { WISHLIST_STORAGE_KEY } from '../wishlist';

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

describe('backupService (US-F62)', () => {
  it('exports all legacy keys, gemini_model, EPIC-F9 keys, and standalone career tracking', () => {
    const storage = createMemoryStorage();
    const resumes = [{ id: 'cv-1', name: 'Lead Dev' }];
    const applications = [{ id: 'app-1', companyName: 'Doctolib' }];
    const wishlist = [{ id: 'wish-1', companyName: 'Alan' }];
    const contacts = [{ id: 'contact-1', name: 'Claire' }];
    const msgFr = [{ id: 'tpl-fr-1', name: 'Merci', category: 'thank_you', subject: 'S', body: 'B' }];
    const msgEn = [{ id: 'tpl-en-1', name: 'Thanks', category: 'thank_you', subject: 'S', body: 'B' }];
    const simulatorSessions = { 'app-1': { messages: [{ role: 'user', content: 'Hi' }] } };
    const standaloneCareer = { notes: 'Prep Q1', updatedAt: '2026-12-20T10:00:00.000Z' };

    storage.setItem(RESUMES_HISTORY_STORAGE_KEY, JSON.stringify(resumes));
    storage.setItem(TRACKER_LOCAL_STORAGE_KEY, JSON.stringify(applications));
    storage.setItem(DEFAULT_CV_VERSION_STORAGE_KEY, 'cv-1');
    storage.setItem('gemini_api_key', 'gem-key');
    storage.setItem('gemini_model', 'gemini-3.5-flash-lite');
    storage.setItem(SELECTED_LLM_PROVIDER_KEY, 'groq');
    storage.setItem('openai_api_key', 'oai-key');
    storage.setItem('openai_model', 'gpt-4o');
    storage.setItem('openai_base_url', 'https://example.com/v1');
    storage.setItem('groq_api_key', 'groq-key');
    storage.setItem('groq_model', 'llama-3.3-70b-versatile');
    storage.setItem('anthropic_api_key', 'ant-key');
    storage.setItem('anthropic_model', 'claude-sonnet-4-5');
    storage.setItem(APP_THEME_STORAGE_KEY, 'dark');
    storage.setItem(AI_ECO_MODE_KEY, 'false');
    storage.setItem(UI_MODE_STORAGE_KEY, 'simple');
    storage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    storage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
    storage.setItem(MESSAGE_LIBRARY_FR_STORAGE_KEY, JSON.stringify(msgFr));
    storage.setItem(MESSAGE_LIBRARY_EN_STORAGE_KEY, JSON.stringify(msgEn));
    storage.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, JSON.stringify(simulatorSessions));
    storage.setItem(STANDALONE_CAREER_TRACKING_STORAGE_KEY, JSON.stringify(standaloneCareer));

    const payload = buildFullBackupPayload(storage);

    expect(payload.ats_resumes_history).toEqual(resumes);
    expect(payload.ats_applications_tracker).toEqual(applications);
    expect(payload.ats_default_cv_version_id).toBe('cv-1');
    expect(payload.gemini_api_key).toBe('gem-key');
    expect(payload.gemini_model).toBe('gemini-3.5-flash-lite');
    expect(payload.llm_provider).toBe('GROQ');
    expect(payload.openai_api_key).toBe('oai-key');
    expect(payload.openai_model).toBe('gpt-4o');
    expect(payload.openai_base_url).toBe('https://example.com/v1');
    expect(payload.groq_api_key).toBe('groq-key');
    expect(payload.groq_model).toBe('llama-3.3-70b-versatile');
    expect(payload.anthropic_api_key).toBe('ant-key');
    expect(payload.anthropic_model).toBe('claude-sonnet-4-5');
    expect(payload.app_theme).toBe('dark');
    expect(payload.ats_ai_eco_mode).toBe('false');
    expect(payload.ats_ui_mode).toBe('simple');
    expect(payload[WISHLIST_STORAGE_KEY]).toEqual(wishlist);
    expect(payload[CONTACTS_STORAGE_KEY]).toEqual(contacts);
    expect(payload.ats_message_library_v1_fr).toEqual(msgFr);
    expect(payload.ats_message_library_v1_en).toEqual(msgEn);
    expect(payload[INTERVIEW_SIMULATOR_STORAGE_KEY]).toEqual(simulatorSessions);
    expect(payload[STANDALONE_CAREER_TRACKING_STORAGE_KEY]).toEqual(standaloneCareer);
    expect(typeof payload.exportedAt).toBe('string');
    expect(Number.isNaN(Date.parse(payload.exportedAt))).toBe(false);
  });

  it('restores a full backup payload cleanly into an empty storage', () => {
    const source = createMemoryStorage();
    source.setItem(RESUMES_HISTORY_STORAGE_KEY, JSON.stringify([{ id: 'cv-2' }]));
    source.setItem(TRACKER_LOCAL_STORAGE_KEY, JSON.stringify([{ id: 'app-2' }]));
    source.setItem(DEFAULT_CV_VERSION_STORAGE_KEY, 'cv-2');
    source.setItem('gemini_api_key', 'secret-gem');
    source.setItem('gemini_model', 'gemini-4-argon');
    source.setItem(SELECTED_LLM_PROVIDER_KEY, 'ANTHROPIC');
    source.setItem('openai_api_key', 'secret-oai');
    source.setItem('openai_model', 'gpt-4.1');
    source.setItem('openai_base_url', 'https://api.openai.com/v1');
    source.setItem('groq_api_key', 'secret-groq');
    source.setItem('groq_model', 'llama-3.1-8b-instant');
    source.setItem('anthropic_api_key', 'secret-ant');
    source.setItem('anthropic_model', 'claude-haiku-4-5');
    source.setItem(APP_THEME_STORAGE_KEY, 'dark');
    source.setItem(AI_ECO_MODE_KEY, 'false');
    source.setItem(UI_MODE_STORAGE_KEY, 'simple');
    source.setItem(WISHLIST_STORAGE_KEY, JSON.stringify([{ id: 'w-2' }]));
    source.setItem(CONTACTS_STORAGE_KEY, JSON.stringify([{ id: 'c-2' }]));
    source.setItem(MESSAGE_LIBRARY_FR_STORAGE_KEY, JSON.stringify([{ id: 'm-fr-2' }]));
    source.setItem(MESSAGE_LIBRARY_EN_STORAGE_KEY, JSON.stringify([{ id: 'm-en-2' }]));
    source.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, JSON.stringify({ 'app-2': { score: 85 } }));
    source.setItem(STANDALONE_CAREER_TRACKING_STORAGE_KEY, JSON.stringify({ targetRole: 'Staff' }));

    const backup = buildFullBackupPayload(source);
    const target = createMemoryStorage();
    restoreFullBackupPayload(backup, target);

    expect(JSON.parse(target.getItem(RESUMES_HISTORY_STORAGE_KEY)!)).toEqual([{ id: 'cv-2' }]);
    expect(JSON.parse(target.getItem(TRACKER_LOCAL_STORAGE_KEY)!)).toEqual([{ id: 'app-2' }]);
    expect(target.getItem(DEFAULT_CV_VERSION_STORAGE_KEY)).toBe('cv-2');
    expect(target.getItem('gemini_api_key')).toBe('secret-gem');
    expect(target.getItem('gemini_model')).toBe('gemini-4-argon');
    expect(target.getItem(SELECTED_LLM_PROVIDER_KEY)).toBe('ANTHROPIC');
    expect(target.getItem('openai_api_key')).toBe('secret-oai');
    expect(target.getItem('openai_model')).toBe('gpt-4.1');
    expect(target.getItem('openai_base_url')).toBe('https://api.openai.com/v1');
    expect(target.getItem('groq_api_key')).toBe('secret-groq');
    expect(target.getItem('groq_model')).toBe('llama-3.1-8b-instant');
    expect(target.getItem('anthropic_api_key')).toBe('secret-ant');
    expect(target.getItem('anthropic_model')).toBe('claude-haiku-4-5');
    expect(target.getItem(APP_THEME_STORAGE_KEY)).toBe('dark');
    expect(target.getItem(AI_ECO_MODE_KEY)).toBe('false');
    expect(target.getItem(UI_MODE_STORAGE_KEY)).toBe('simple');
    expect(JSON.parse(target.getItem(WISHLIST_STORAGE_KEY)!)).toEqual([{ id: 'w-2' }]);
    expect(JSON.parse(target.getItem(CONTACTS_STORAGE_KEY)!)).toEqual([{ id: 'c-2' }]);
    expect(JSON.parse(target.getItem(MESSAGE_LIBRARY_FR_STORAGE_KEY)!)).toEqual([{ id: 'm-fr-2' }]);
    expect(JSON.parse(target.getItem(MESSAGE_LIBRARY_EN_STORAGE_KEY)!)).toEqual([{ id: 'm-en-2' }]);
    expect(JSON.parse(target.getItem(INTERVIEW_SIMULATOR_STORAGE_KEY)!)).toEqual({
      'app-2': { score: 85 },
    });
    expect(JSON.parse(target.getItem(STANDALONE_CAREER_TRACKING_STORAGE_KEY)!)).toEqual({
      targetRole: 'Staff',
    });
  });

  it('falls back safely when localStorage contains corrupted JSON or wrong types on export', () => {
    const storage = createMemoryStorage();
    storage.setItem(RESUMES_HISTORY_STORAGE_KEY, '{invalid-json');
    storage.setItem(TRACKER_LOCAL_STORAGE_KEY, '{"not":"an-array"}');
    storage.setItem(WISHLIST_STORAGE_KEY, 'broken[');
    storage.setItem(CONTACTS_STORAGE_KEY, '123');
    storage.setItem(MESSAGE_LIBRARY_FR_STORAGE_KEY, '"string"');
    storage.setItem(MESSAGE_LIBRARY_EN_STORAGE_KEY, 'null');
    storage.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, '["not-an-object"]');
    storage.setItem(STANDALONE_CAREER_TRACKING_STORAGE_KEY, '["not-an-object"]');
    storage.setItem('llm_provider', 'UNKNOWN_PROVIDER');
    storage.setItem(UI_MODE_STORAGE_KEY, 'invalid-mode');

    const payload = buildFullBackupPayload(storage);

    expect(payload.ats_resumes_history).toEqual([]);
    expect(payload.ats_applications_tracker).toEqual([]);
    expect(payload.ats_default_cv_version_id).toBeNull();
    expect(payload.gemini_model).toBe(LLM_PROVIDERS.GEMINI.defaultModel);
    expect(payload.openai_model).toBe(LLM_PROVIDERS.OPENAI.defaultModel);
    expect(payload.openai_base_url).toBe(LLM_PROVIDERS.OPENAI.defaultBaseUrl);
    expect(payload.groq_model).toBe(LLM_PROVIDERS.GROQ.defaultModel);
    expect(payload.anthropic_model).toBe(LLM_PROVIDERS.ANTHROPIC.defaultModel);
    expect(payload.llm_provider).toBe('GEMINI');
    expect(payload.app_theme).toBe('light');
    expect(payload.ats_ai_eco_mode).toBe('true');
    expect(payload.ats_ui_mode).toBe('advanced');
    expect(payload[WISHLIST_STORAGE_KEY]).toEqual([]);
    expect(payload[CONTACTS_STORAGE_KEY]).toEqual([]);
    expect(payload.ats_message_library_v1_fr).toEqual([]);
    expect(payload.ats_message_library_v1_en).toEqual([]);
    expect(payload[INTERVIEW_SIMULATOR_STORAGE_KEY]).toEqual({});
    expect(payload[STANDALONE_CAREER_TRACKING_STORAGE_KEY]).toBeNull();
  });

  it('restores legacy backups without wiping existing gemini_model, EPIC-F9, or career tracking keys', () => {
    const target = createMemoryStorage();
    target.setItem('gemini_model', 'gemini-3.5-flash-lite');
    target.setItem(WISHLIST_STORAGE_KEY, JSON.stringify([{ id: 'keep-w' }]));
    target.setItem(CONTACTS_STORAGE_KEY, JSON.stringify([{ id: 'keep-c' }]));
    target.setItem(MESSAGE_LIBRARY_FR_STORAGE_KEY, JSON.stringify([{ id: 'keep-fr' }]));
    target.setItem(MESSAGE_LIBRARY_EN_STORAGE_KEY, JSON.stringify([{ id: 'keep-en' }]));
    target.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, JSON.stringify({ keep: {} }));
    target.setItem(STANDALONE_CAREER_TRACKING_STORAGE_KEY, JSON.stringify({ keep: true }));

    const legacyBackup = {
      ats_resumes_history: [{ id: 'legacy-cv' }],
      ats_applications_tracker: [{ id: 'legacy-app' }],
      gemini_api_key: 'legacy-gem-key',
      app_theme: 'dark',
      ats_ai_eco_mode: true,
      ats_ui_mode: 'simple',
      // Explicit null for standalone tracking should also leave existing data intact
      [STANDALONE_CAREER_TRACKING_STORAGE_KEY]: null,
      exportedAt: '2026-01-01T00:00:00.000Z',
    };

    restoreFullBackupPayload(legacyBackup, target);

    expect(JSON.parse(target.getItem(RESUMES_HISTORY_STORAGE_KEY)!)).toEqual([{ id: 'legacy-cv' }]);
    expect(JSON.parse(target.getItem(TRACKER_LOCAL_STORAGE_KEY)!)).toEqual([{ id: 'legacy-app' }]);
    expect(target.getItem('gemini_api_key')).toBe('legacy-gem-key');
    expect(target.getItem('app_theme')).toBe('dark');
    expect(target.getItem(AI_ECO_MODE_KEY)).toBe('true');
    expect(target.getItem(UI_MODE_STORAGE_KEY)).toBe('simple');
    // Preserved untouched
    expect(target.getItem('gemini_model')).toBe('gemini-3.5-flash-lite');
    expect(JSON.parse(target.getItem(WISHLIST_STORAGE_KEY)!)).toEqual([{ id: 'keep-w' }]);
    expect(JSON.parse(target.getItem(CONTACTS_STORAGE_KEY)!)).toEqual([{ id: 'keep-c' }]);
    expect(JSON.parse(target.getItem(MESSAGE_LIBRARY_FR_STORAGE_KEY)!)).toEqual([{ id: 'keep-fr' }]);
    expect(JSON.parse(target.getItem(MESSAGE_LIBRARY_EN_STORAGE_KEY)!)).toEqual([{ id: 'keep-en' }]);
    expect(JSON.parse(target.getItem(INTERVIEW_SIMULATOR_STORAGE_KEY)!)).toEqual({ keep: {} });
    expect(JSON.parse(target.getItem(STANDALONE_CAREER_TRACKING_STORAGE_KEY)!)).toEqual({
      keep: true,
    });
  });

  it('ignores invalid field types during restore without corrupting storage', () => {
    const target = createMemoryStorage();
    target.setItem('llm_provider', 'GEMINI');
    target.setItem(UI_MODE_STORAGE_KEY, 'advanced');
    target.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, JSON.stringify({ existing: true }));
    target.setItem(WISHLIST_STORAGE_KEY, JSON.stringify([{ id: 'existing' }]));

    restoreFullBackupPayload(
      {
        llm_provider: 'INVALID_PROVIDER',
        ats_ui_mode: 'expert',
        [INTERVIEW_SIMULATOR_STORAGE_KEY]: ['not-an-object'],
        [WISHLIST_STORAGE_KEY]: { not: 'an-array' },
        gemini_model: '   ',
        ats_ai_eco_mode: { bad: true },
      },
      target
    );

    expect(target.getItem('llm_provider')).toBe('GEMINI');
    expect(target.getItem(UI_MODE_STORAGE_KEY)).toBe('advanced');
    expect(JSON.parse(target.getItem(INTERVIEW_SIMULATOR_STORAGE_KEY)!)).toEqual({ existing: true });
    expect(JSON.parse(target.getItem(WISHLIST_STORAGE_KEY)!)).toEqual([{ id: 'existing' }]);
    expect(target.getItem('gemini_model')).toBeNull();
    expect(target.getItem(AI_ECO_MODE_KEY)).toBeNull();
  });

  it('throws on invalid non-object payloads (null, array, primitives)', () => {
    const target = createMemoryStorage();

    expect(() => restoreFullBackupPayload(null, target)).toThrow();
    expect(() => restoreFullBackupPayload(undefined, target)).toThrow();
    expect(() => restoreFullBackupPayload([], target)).toThrow();
    expect(() => restoreFullBackupPayload('string', target)).toThrow();
    expect(() => restoreFullBackupPayload(42, target)).toThrow();
    expect(() => restoreFullBackupPayload(true, target)).toThrow();
  });
});
