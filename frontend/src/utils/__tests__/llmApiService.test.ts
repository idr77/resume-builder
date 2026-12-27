import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LLM_PROVIDERS,
  callLlmDirect,
  clearLlmProviderSettings,
  getActiveApiKey,
  getLlmApiKey,
  getLlmBaseUrl,
  getLlmModel,
  getSelectedLlmProvider,
  resolveLlmModel,
  setLlmApiKey,
  setLlmBaseUrl,
  setLlmModel,
  setSelectedLlmProvider,
} from '../llmApiService';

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

describe('llmApiService multi-provider support', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('defaults to GEMINI with backward-compatible storage keys and supports per-provider config', () => {
    expect(getSelectedLlmProvider()).toBe('GEMINI');
    expect(getLlmModel()).toBe('gemini-4-hydrogen');

    localStorage.setItem('gemini_api_key', 'legacy-gemini-key');
    expect(getLlmApiKey('GEMINI')).toBe('legacy-gemini-key');
    expect(getActiveApiKey()).toBe('legacy-gemini-key');

    setSelectedLlmProvider('OPENAI');
    setLlmApiKey('OPENAI', ' sk-openai ');
    setLlmModel('OPENAI', 'gpt-4o');
    setLlmBaseUrl('OPENAI', 'https://my-compatible.example/v1/');

    expect(getSelectedLlmProvider()).toBe('OPENAI');
    expect(getLlmApiKey('OPENAI')).toBe('sk-openai');
    expect(getLlmModel('OPENAI')).toBe('gpt-4o');
    expect(getLlmBaseUrl('OPENAI')).toBe('https://my-compatible.example/v1');
    expect(getActiveApiKey()).toBe('sk-openai');
    // Gemini settings remain isolated
    expect(getLlmApiKey('GEMINI')).toBe('legacy-gemini-key');

    setLlmApiKey('ANTHROPIC', 'sk-ant-test');
    setSelectedLlmProvider('ANTHROPIC');
    expect(getLlmModel('ANTHROPIC')).toBe(LLM_PROVIDERS.ANTHROPIC.defaultModel);
    expect(getActiveApiKey()).toBe('sk-ant-test');

    clearLlmProviderSettings();
    expect(getSelectedLlmProvider()).toBe('GEMINI');
    expect(getLlmApiKey('ANTHROPIC')).toBe('');
    expect(getLlmApiKey('GEMINI')).toBe('');
  });

  it('guards against cross-provider model IDs', () => {
    expect(resolveLlmModel('GROQ', 'gemini-4-hydrogen')).toBe('llama-3.3-70b-versatile');
    expect(resolveLlmModel('GROQ', 'llama-3.1-8b-instant')).toBe('llama-3.1-8b-instant');
    expect(resolveLlmModel('ANTHROPIC', 'gpt-4o')).toBe('claude-sonnet-4-5');
    expect(resolveLlmModel('ANTHROPIC', 'claude-haiku-4-5')).toBe('claude-haiku-4-5');
    expect(resolveLlmModel('GEMINI', 'llama-3.3-70b-versatile')).toBe('gemini-4-hydrogen');
    expect(resolveLlmModel('OPENAI', '')).toBe('gpt-4o-mini');
  });

  it('calls an OpenAI-compatible endpoint with Bearer auth, system message and image attachment', async () => {
    setSelectedLlmProvider('OPENAI');
    setLlmApiKey('OPENAI', 'sk-test');
    setLlmModel('OPENAI', 'gpt-4o-mini');
    setLlmBaseUrl('OPENAI', 'https://openrouter.example/v1');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Réponse OpenAI' } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await callLlmDirect({
      systemPrompt: 'System',
      userPrompt: 'Analyse',
      attachments: [{ mimeType: 'image/png', data: 'ZmFrZQ==', name: 'offer.png' }],
      temperature: 0.2,
    });

    expect(result).toBe('Réponse OpenAI');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://openrouter.example/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('gpt-4o-mini');
    expect(body.temperature).toBe(0.2);
    expect(body.messages[0]).toEqual({ role: 'system', content: 'System' });
    expect(body.messages[1].content[0]).toEqual({ type: 'text', text: 'Analyse' });
    expect(body.messages[1].content[1]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,ZmFrZQ==' },
    });
  });

  it('calls Groq OpenAI-compatible endpoint and remaps a Gemini model to the Groq default', async () => {
    setSelectedLlmProvider('GROQ');
    setLlmApiKey('GROQ', 'gsk_test');
    setLlmModel('GROQ', 'gemini-4-hydrogen');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Réponse Groq' } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await callLlmDirect({ userPrompt: 'Bonjour' });

    expect(result).toBe('Réponse Groq');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer gsk_test');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('llama-3.3-70b-versatile');
  });

  it('calls Anthropic Messages API with x-api-key, browser header and image blocks', async () => {
    setSelectedLlmProvider('ANTHROPIC');
    setLlmApiKey('ANTHROPIC', 'sk-ant-test');
    setLlmModel('ANTHROPIC', 'claude-sonnet-4-5');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        content: [
          { type: 'text', text: 'Ligne 1' },
          { type: 'text', text: 'Ligne 2' },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await callLlmDirect({
      systemPrompt: 'System prompt',
      userPrompt: 'Question',
      attachments: [{ mimeType: 'image/jpeg', data: 'aW1hZ2U=' }],
    });

    expect(result).toBe('Ligne 1\nLigne 2');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('sk-ant-test');
    expect(init.headers['anthropic-version']).toBe('2023-06-01');
    expect(init.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('claude-sonnet-4-5');
    expect(body.system).toBe('System prompt');
    expect(body.messages[0].content[0]).toEqual({ type: 'text', text: 'Question' });
    expect(body.messages[0].content[1]).toEqual({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: 'aW1hZ2U=' },
    });
  });

  it('throws a clear missing key error when no API key is configured', async () => {
    setSelectedLlmProvider('ANTHROPIC');
    await expect(callLlmDirect({ userPrompt: 'Bonjour' })).rejects.toThrow(/Clé API Claude manquante/i);
  });

  it('parses, enriches, caches, and falls back for dynamically fetched models', async () => {
    const {
      clearCachedLlmModels,
      fetchLlmModelsDirect,
      getAvailableLlmModels,
      parseAnthropicModelsResponse,
      parseGeminiModelsResponse,
      parseOpenAiModelsResponse,
    } = await import('../llmApiService');

    // Static fallback before any fetch
    expect(getAvailableLlmModels('GEMINI').some((m) => m.id === 'gemini-4-hydrogen')).toBe(true);

    // Parsers
    const geminiParsed = parseGeminiModelsResponse({
      models: [
        {
          name: 'models/gemini-5-pro',
          displayName: 'Gemini 5 Pro',
          description: 'Nouveau modèle avancé',
          supportedGenerationMethods: ['generateContent'],
        },
        {
          name: 'models/gemini-embedding-001',
          supportedGenerationMethods: ['embedContent'],
        },
        {
          name: 'models/gemini-4-hydrogen',
          displayName: 'Gemini 4 Hydrogen',
          supportedGenerationMethods: ['generateContent'],
        },
      ],
    });
    expect(geminiParsed.map((m) => m.id)).toEqual(['gemini-5-pro', 'gemini-4-hydrogen']);

    const openAiParsed = parseOpenAiModelsResponse(
      { data: [{ id: 'gpt-5-mini' }, { id: 'whisper-1' }, { id: 'gpt-4o', active: false }] },
      true
    );
    expect(openAiParsed.map((m) => m.id)).toEqual(['gpt-5-mini']);

    const customOpenAiParsed = parseOpenAiModelsResponse(
      { data: [{ id: 'whisper-chat-custom' }, { id: 'mistral-local' }] },
      false
    );
    expect(customOpenAiParsed).toHaveLength(2);

    const anthropicParsed = parseAnthropicModelsResponse({
      data: [{ id: 'claude-opus-4-6', display_name: 'Claude Opus 4.6' }],
    });
    expect(anthropicParsed).toEqual([{ id: 'claude-opus-4-6', name: 'Claude Opus 4.6', description: '' }]);

    // Direct fetch + enrichment + cache
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        models: [
          {
            name: 'models/gemini-5-pro',
            displayName: 'Gemini 5 Pro',
            description: 'Raisonnement avancé',
            supportedGenerationMethods: ['generateContent'],
          },
          {
            name: 'models/gemini-4-hydrogen',
            displayName: 'Gemini 4 Hydrogen',
            supportedGenerationMethods: ['generateContent'],
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const fetched = await fetchLlmModelsDirect('GEMINI', 'AIzaTestKey');
    expect(fetched.map((m) => m.id)).toEqual(['gemini-4-hydrogen', 'gemini-5-pro']);
    expect(fetched[0].badge).toBe('Recommandé');
    expect(fetched[1].badge).toBe('Avancé');
    expect(getAvailableLlmModels('GEMINI').map((m) => m.id)).toEqual([
      'gemini-4-hydrogen',
      'gemini-5-pro',
    ]);

    clearCachedLlmModels('GEMINI');
    expect(getAvailableLlmModels('GEMINI')).toEqual(LLM_PROVIDERS.GEMINI.models);
  });
});
