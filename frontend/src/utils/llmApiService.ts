/**
 * Multi-provider LLM registry & direct-call adapter.
 *
 * Supported providers:
 * - GEMINI (Google Generative Language API)
 * - OPENAI (OpenAI or any OpenAI-compatible /chat/completions endpoint, configurable base URL)
 * - GROQ (OpenAI-compatible, free-tier friendly)
 * - ANTHROPIC (Anthropic Messages API)
 *
 * Backward compatibility: Gemini keeps its historical localStorage keys
 * (`gemini_api_key`, `gemini_model`).
 */

export type LlmProviderId = 'GEMINI' | 'OPENAI' | 'ANTHROPIC' | 'GROQ';

export interface LlmModelOption {
  id: string;
  name: string;
  badge: string;
  description: string;
}

export interface LlmProviderInfo {
  id: LlmProviderId;
  name: string;
  shortName: string;
  keyPlaceholder: string;
  defaultModel: string;
  models: LlmModelOption[];
  supportsAttachments: boolean;
  configurableBaseUrl: boolean;
  defaultBaseUrl?: string;
}

export interface LlmAttachmentPayload {
  mimeType: string;
  data: string;
  name?: string;
}

export interface DirectLlmRequest {
  systemPrompt?: string;
  userPrompt: string;
  attachments?: LlmAttachmentPayload[];
  temperature?: number;
  responseMimeType?: string;
  provider?: LlmProviderId;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

export interface ActiveLlmConfig {
  provider: LlmProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
}

export const LLM_PROVIDER_IDS: LlmProviderId[] = ['GEMINI', 'OPENAI', 'GROQ', 'ANTHROPIC'];

export const LLM_PROVIDERS: Record<LlmProviderId, LlmProviderInfo> = {
  GEMINI: {
    id: 'GEMINI',
    name: 'Google Gemini',
    shortName: 'Gemini',
    keyPlaceholder: 'AIzaSy...',
    defaultModel: 'gemini-4-hydrogen',
    supportsAttachments: true,
    configurableBaseUrl: false,
    models: [
      {
        id: 'gemini-4-hydrogen',
        name: 'Gemini 4 Hydrogen',
        badge: 'Recommandé',
        description: 'Modèle de nouvelle génération, ultra performant, rapide et optimisé pour le texte de CV et l’ATS.',
      },
      {
        id: 'gemini-3.5-flash-lite',
        name: 'Gemini 3.5 Flash Lite',
        badge: 'Ultra rapide',
        description: 'Modèle ultra rapide, économique et réactif.',
      },
      {
        id: 'gemini-4-argon',
        name: 'Gemini 4 Argon',
        badge: 'Avancé',
        description: 'Raisonnement supérieur pour analyses de poste pointues.',
      },
    ],
  },
  OPENAI: {
    id: 'OPENAI',
    name: 'OpenAI / Compatible',
    shortName: 'OpenAI',
    keyPlaceholder: 'sk-...',
    defaultModel: 'gpt-4o-mini',
    supportsAttachments: true,
    configurableBaseUrl: true,
    defaultBaseUrl: 'https://api.openai.com/v1',
    models: [
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o mini',
        badge: 'Recommandé',
        description: 'Rapide et économique, compatible avec tout endpoint OpenAI Chat Completions.',
      },
      {
        id: 'gpt-4o',
        name: 'GPT-4o',
        badge: 'Avancé',
        description: 'Meilleur raisonnement et rédaction pour les offres complexes.',
      },
    ],
  },
  GROQ: {
    id: 'GROQ',
    name: 'Groq',
    shortName: 'Groq',
    keyPlaceholder: 'gsk_...',
    defaultModel: 'llama-3.3-70b-versatile',
    supportsAttachments: true,
    configurableBaseUrl: false,
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    models: [
      {
        id: 'llama-3.3-70b-versatile',
        name: 'Llama 3.3 70B Versatile',
        badge: 'Gratuit',
        description: 'Modèle puissant disponible sur le palier gratuit Groq, idéal comme fournisseur serveur Free.',
      },
      {
        id: 'llama-3.1-8b-instant',
        name: 'Llama 3.1 8B Instant',
        badge: 'Ultra rapide',
        description: 'Réponses très rapides et légères pour les tâches simples.',
      },
    ],
  },
  ANTHROPIC: {
    id: 'ANTHROPIC',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    keyPlaceholder: 'sk-ant-...',
    defaultModel: 'claude-sonnet-4-5',
    supportsAttachments: true,
    configurableBaseUrl: false,
    models: [
      {
        id: 'claude-sonnet-4-5',
        name: 'Claude Sonnet 4.5',
        badge: 'Recommandé',
        description: 'Excellent raisonnement et rédaction naturelle pour les CV et lettres.',
      },
      {
        id: 'claude-haiku-4-5',
        name: 'Claude Haiku 4.5',
        badge: 'Rapide',
        description: 'Version rapide et économique de Claude pour les tâches courantes.',
      },
    ],
  },
};

const PROVIDER_STORAGE_KEYS: Record<
  LlmProviderId,
  { apiKey: string; model: string; baseUrl?: string }
> = {
  GEMINI: { apiKey: 'gemini_api_key', model: 'gemini_model' },
  OPENAI: { apiKey: 'openai_api_key', model: 'openai_model', baseUrl: 'openai_base_url' },
  ANTHROPIC: { apiKey: 'anthropic_api_key', model: 'anthropic_model' },
  GROQ: { apiKey: 'groq_api_key', model: 'groq_model' },
};

export const SELECTED_LLM_PROVIDER_KEY = 'llm_provider';
export const LLM_SETTINGS_CHANGED_EVENT = 'llm_settings_changed';

const safeLocalStorageGet = (key: string): string | null => {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const safeLocalStorageSet = (key: string, value: string): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode failures
  }
};

const safeLocalStorageRemove = (key: string): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  } catch {
    // Ignore storage failures
  }
};

const notifyLlmSettingsChanged = (): void => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(LLM_SETTINGS_CHANGED_EVENT));
    // Backward-compatible event used by existing chat listeners
    window.dispatchEvent(new Event('gemini_model_changed'));
  }
};

export const isLlmProviderId = (value: unknown): value is LlmProviderId => {
  return typeof value === 'string' && (LLM_PROVIDER_IDS as string[]).includes(value.toUpperCase());
};

export const normalizeLlmProvider = (value?: string | null): LlmProviderId => {
  if (value && isLlmProviderId(value)) {
    return value.toUpperCase() as LlmProviderId;
  }
  return 'GEMINI';
};

export const getLlmProviderInfo = (provider: LlmProviderId = getSelectedLlmProvider()): LlmProviderInfo => {
  return LLM_PROVIDERS[provider] ?? LLM_PROVIDERS.GEMINI;
};

export const getSelectedLlmProvider = (): LlmProviderId => {
  return normalizeLlmProvider(safeLocalStorageGet(SELECTED_LLM_PROVIDER_KEY));
};

export const setSelectedLlmProvider = (provider: LlmProviderId): void => {
  safeLocalStorageSet(SELECTED_LLM_PROVIDER_KEY, normalizeLlmProvider(provider));
  notifyLlmSettingsChanged();
};

export const getLlmApiKey = (provider: LlmProviderId = getSelectedLlmProvider()): string => {
  const keys = PROVIDER_STORAGE_KEYS[normalizeLlmProvider(provider)];
  return safeLocalStorageGet(keys.apiKey) || '';
};

export const setLlmApiKey = (provider: LlmProviderId, apiKey: string): void => {
  const keys = PROVIDER_STORAGE_KEYS[normalizeLlmProvider(provider)];
  safeLocalStorageSet(keys.apiKey, apiKey.trim());
};

export const getLlmModel = (provider: LlmProviderId = getSelectedLlmProvider()): string => {
  const normalized = normalizeLlmProvider(provider);
  const stored = safeLocalStorageGet(PROVIDER_STORAGE_KEYS[normalized].model);
  return stored && stored.trim() ? stored.trim() : LLM_PROVIDERS[normalized].defaultModel;
};

export const setLlmModel = (provider: LlmProviderId, modelId: string): void => {
  const normalized = normalizeLlmProvider(provider);
  const trimmed = modelId.trim() || LLM_PROVIDERS[normalized].defaultModel;
  safeLocalStorageSet(PROVIDER_STORAGE_KEYS[normalized].model, trimmed);
  notifyLlmSettingsChanged();
};

export const getLlmBaseUrl = (provider: LlmProviderId = getSelectedLlmProvider()): string => {
  const normalized = normalizeLlmProvider(provider);
  const info = LLM_PROVIDERS[normalized];
  const key = PROVIDER_STORAGE_KEYS[normalized].baseUrl;
  const stored = key ? safeLocalStorageGet(key) : null;
  return (stored && stored.trim()) || info.defaultBaseUrl || '';
};

export const setLlmBaseUrl = (provider: LlmProviderId, baseUrl: string): void => {
  const normalized = normalizeLlmProvider(provider);
  const key = PROVIDER_STORAGE_KEYS[normalized].baseUrl;
  if (!key) return;
  const trimmed = baseUrl.trim();
  if (trimmed) {
    safeLocalStorageSet(key, trimmed.replace(/\/+$/, ''));
  } else {
    safeLocalStorageRemove(key);
  }
  notifyLlmSettingsChanged();
};

export const clearLlmProviderSettings = (): void => {
  LLM_PROVIDER_IDS.forEach((provider) => {
    const keys = PROVIDER_STORAGE_KEYS[provider];
    safeLocalStorageRemove(keys.apiKey);
    safeLocalStorageRemove(keys.model);
    if (keys.baseUrl) safeLocalStorageRemove(keys.baseUrl);
    safeLocalStorageRemove(`${LLM_MODELS_CACHE_PREFIX}${provider}`);
  });
  safeLocalStorageRemove(SELECTED_LLM_PROVIDER_KEY);
  safeLocalStorageRemove('gemini_api_key');
  safeLocalStorageRemove('gemini_model');
};

export const LLM_MODELS_CACHE_PREFIX = 'llm_models_cache_';
export const LLM_MODELS_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h

export interface CachedLlmModelsEntry {
  models: LlmModelOption[];
  fetchedAt: number;
  baseUrl?: string;
}

export interface RawDiscoveredLlmModel {
  id: string;
  name?: string;
  description?: string;
}

const EXCLUDED_GEMINI_MODEL_TOKENS = [
  'embedding',
  'imagen',
  'veo',
  'tts',
  'aqa',
  'robotics',
  'computer-use',
  'audio',
];

const EXCLUDED_OPENAI_MODEL_TOKENS = [
  'whisper',
  'tts',
  'dall-e',
  'embedding',
  'text-embedding',
  'babbage',
  'davinci',
  'moderation',
  'omni-moderation',
  'audio',
  'realtime',
  'transcribe',
  'image',
  'sora',
  'playai',
  'guard',
  'safeguard',
  'orpheus',
  'prompt-guard',
];

/**
 * Infers a concise French badge label for a dynamically discovered model ID.
 */
const inferDynamicModelBadge = (modelId: string): string => {
  const lower = modelId.toLowerCase();
  if (/(?:^|[-_.])(flash-lite|instant|mini|haiku)(?:$|[-_.])/.test(lower)) {
    return 'Rapide';
  }
  if (/(?:^|[-_.])(pro|sonnet|opus|argon)(?:$|[-_.])/.test(lower)) {
    return 'Avancé';
  }
  if (/(?:^|[-_.])flash(?:$|[-_.])/.test(lower)) {
    return 'Équilibré';
  }
  return 'Dynamique';
};

/**
 * Enriches raw dynamically discovered models with badges and descriptions from
 * the static registry when available, preserving known recommended models first.
 */
export const normalizeDiscoveredLlmModels = (
  provider: LlmProviderId,
  rawModels: RawDiscoveredLlmModel[]
): LlmModelOption[] => {
  const normalizedProvider = normalizeLlmProvider(provider);
  const staticModels = LLM_PROVIDERS[normalizedProvider].models;
  const staticById = new Map(staticModels.map((m) => [m.id, m]));
  const staticOrder = new Map(staticModels.map((m, idx) => [m.id, idx]));

  const seen = new Set<string>();
  const enriched: LlmModelOption[] = [];

  for (const raw of rawModels) {
    const id = typeof raw?.id === 'string' ? raw.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const known = staticById.get(id);
    enriched.push({
      id,
      name: known?.name || (raw.name && raw.name.trim()) || id,
      badge: known?.badge || inferDynamicModelBadge(id),
      description:
        known?.description ||
        (raw.description && raw.description.trim()) ||
        `Modèle ${LLM_PROVIDERS[normalizedProvider].shortName} récupéré dynamiquement.`,
    });
  }

  enriched.sort((a, b) => {
    const orderA = staticOrder.has(a.id) ? (staticOrder.get(a.id) as number) : Number.MAX_SAFE_INTEGER;
    const orderB = staticOrder.has(b.id) ? (staticOrder.get(b.id) as number) : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return a.id.localeCompare(b.id);
  });

  return enriched;
};

export const getCachedLlmModelsEntry = (provider: LlmProviderId): CachedLlmModelsEntry | null => {
  const normalized = normalizeLlmProvider(provider);
  const raw = safeLocalStorageGet(`${LLM_MODELS_CACHE_PREFIX}${normalized}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CachedLlmModelsEntry>;
    if (!Array.isArray(parsed?.models) || parsed.models.length === 0) return null;
    if (typeof parsed.fetchedAt !== 'number') return null;
    const validModels = parsed.models.filter(
      (m): m is LlmModelOption =>
        Boolean(m) && typeof m.id === 'string' && typeof m.name === 'string'
    );
    if (validModels.length === 0) return null;
    return {
      models: validModels,
      fetchedAt: parsed.fetchedAt,
      ...(typeof parsed.baseUrl === 'string' ? { baseUrl: parsed.baseUrl } : {}),
    };
  } catch {
    return null;
  }
};

export const getCachedLlmModels = (provider: LlmProviderId): LlmModelOption[] => {
  return getCachedLlmModelsEntry(provider)?.models ?? [];
};

export const isLlmModelsCacheStale = (provider: LlmProviderId): boolean => {
  const entry = getCachedLlmModelsEntry(provider);
  if (!entry) return true;
  return Date.now() - entry.fetchedAt > LLM_MODELS_CACHE_TTL_MS;
};

export const setCachedLlmModels = (
  provider: LlmProviderId,
  models: RawDiscoveredLlmModel[] | LlmModelOption[],
  baseUrl?: string
): LlmModelOption[] => {
  const normalized = normalizeLlmProvider(provider);
  const enriched = normalizeDiscoveredLlmModels(normalized, models);
  if (enriched.length === 0) return [];
  const entry: CachedLlmModelsEntry = {
    models: enriched,
    fetchedAt: Date.now(),
    ...(baseUrl && baseUrl.trim() ? { baseUrl: baseUrl.trim().replace(/\/+$/, '') } : {}),
  };
  safeLocalStorageSet(`${LLM_MODELS_CACHE_PREFIX}${normalized}`, JSON.stringify(entry));
  notifyLlmSettingsChanged();
  return enriched;
};

export const clearCachedLlmModels = (provider?: LlmProviderId): void => {
  if (provider) {
    safeLocalStorageRemove(`${LLM_MODELS_CACHE_PREFIX}${normalizeLlmProvider(provider)}`);
  } else {
    LLM_PROVIDER_IDS.forEach((id) => {
      safeLocalStorageRemove(`${LLM_MODELS_CACHE_PREFIX}${id}`);
    });
  }
  notifyLlmSettingsChanged();
};

/**
 * Returns dynamically cached models for a provider when available,
 * falling back seamlessly to the built-in static list.
 */
export const getAvailableLlmModels = (
  provider: LlmProviderId = getSelectedLlmProvider()
): LlmModelOption[] => {
  const normalized = normalizeLlmProvider(provider);
  const cached = getCachedLlmModels(normalized);
  return cached.length > 0 ? cached : LLM_PROVIDERS[normalized].models;
};

export const getActiveLlmConfig = (): ActiveLlmConfig => {
  const provider = getSelectedLlmProvider();
  return {
    provider,
    apiKey: getLlmApiKey(provider),
    model: getLlmModel(provider),
    baseUrl: getLlmBaseUrl(provider),
  };
};

export const getActiveApiKey = (): string => getActiveLlmConfig().apiKey;

export const resolveLlmModel = (
  provider: LlmProviderId,
  requestedModel?: string | null
): string => {
  const normalized = normalizeLlmProvider(provider);
  const info = LLM_PROVIDERS[normalized];
  if (!requestedModel || !requestedModel.trim()) {
    return info.defaultModel;
  }
  const trimmed = requestedModel.trim();
  const lower = trimmed.toLowerCase();
  if (normalized === 'GEMINI') {
    if (lower.startsWith('gpt-') || lower.startsWith('o1') || lower.startsWith('o3') || lower.startsWith('claude-') || lower.startsWith('llama-')) {
      return info.defaultModel;
    }
    return trimmed;
  }
  if (normalized === 'ANTHROPIC') {
    if (lower.startsWith('gemini-') || lower.startsWith('gpt-') || lower.startsWith('o1') || lower.startsWith('o3') || lower.startsWith('llama-')) {
      return info.defaultModel;
    }
    return trimmed;
  }
  // OPENAI & GROQ (OpenAI-compatible)
  if (lower.startsWith('gemini-') || lower.startsWith('claude-')) {
    return info.defaultModel;
  }
  return trimmed;
};

const extractErrorMessage = async (response: Response, fallback: string): Promise<string> => {
  try {
    const data = await response.json();
    return (
      data?.error?.message ||
      (typeof data?.error === 'string' ? data.error : undefined) ||
      data?.message ||
      fallback
    );
  } catch {
    return fallback;
  }
};

const getGeminiEndpoint = (apiKey: string, model: string): string => {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
};

const getOpenAiCompatibleEndpoint = (provider: LlmProviderId, baseUrl?: string): string => {
  const defaultBase = LLM_PROVIDERS[provider]?.defaultBaseUrl || 'https://api.openai.com/v1';
  const resolvedBase = (baseUrl && baseUrl.trim() ? baseUrl.trim() : defaultBase).replace(/\/+$/, '');
  if (resolvedBase.endsWith('/chat/completions')) {
    return resolvedBase;
  }
  return `${resolvedBase}/chat/completions`;
};

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

interface OpenAiResponse {
  choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
}

interface AnthropicResponse {
  content?: Array<{ type?: string; text?: string }>;
}

const parseGeminiResponse = (data: GeminiResponse): string => {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const text = parts
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n');
    return text;
  }
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
};

const parseOpenAiResponse = (data: OpenAiResponse): string => {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n');
  }
  return '';
};

const parseAnthropicResponse = (data: AnthropicResponse): string => {
  const blocks = data?.content;
  if (Array.isArray(blocks)) {
    return blocks
      .filter((block) => block?.type === 'text' && typeof block?.text === 'string')
      .map((block) => block.text as string)
      .join('\n');
  }
  return '';
};

/**
 * Sends a prompt directly from the browser to the selected provider API
 * (BYOK / local mode), normalizing request and response formats.
 */
export const callLlmDirect = async (request: DirectLlmRequest): Promise<string> => {
  const provider = normalizeLlmProvider(request.provider ?? getSelectedLlmProvider());
  const info = LLM_PROVIDERS[provider];
  const apiKey = (request.apiKey ?? getLlmApiKey(provider)).trim();
  if (!apiKey) {
    throw new Error(
      `Clé API ${info.shortName} manquante. Renseignez-la dans les paramètres.`
    );
  }

  const model = resolveLlmModel(provider, request.model ?? getLlmModel(provider));
  const temperature = request.temperature ?? 0.7;
  const systemPrompt = request.systemPrompt || '';
  const userPrompt = request.userPrompt || '';
  const attachments = (request.attachments || []).filter(
    (att) => att && att.mimeType?.startsWith('image/') && att.data
  );

  let response: Response;

  if (provider === 'GEMINI') {
    const endpoint = getGeminiEndpoint(apiKey, model);
    const fullPrompt = systemPrompt.trim()
      ? `${systemPrompt}\n\n---\n\n${userPrompt}`
      : userPrompt;
    const parts: Array<Record<string, unknown>> = [{ text: fullPrompt }];
    attachments.forEach((att) => {
      parts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.data,
        },
      });
    });
    const generationConfig: Record<string, unknown> = { temperature };
    if (request.responseMimeType) {
      generationConfig.responseMimeType = request.responseMimeType;
    }
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig,
      }),
    });
    if (!response.ok) {
      const message = await extractErrorMessage(
        response,
        `Erreur Gemini API (${response.status}: ${response.statusText})`
      );
      throw new Error(message);
    }
    const data = await response.json();
    return parseGeminiResponse(data);
  }

  if (provider === 'ANTHROPIC') {
    const endpoint = request.baseUrl?.trim() || info.defaultBaseUrl || 'https://api.anthropic.com/v1/messages';
    const content: Array<Record<string, unknown>> = [{ type: 'text', text: userPrompt }];
    attachments.forEach((att) => {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: att.mimeType,
          data: att.data,
        },
      });
    });
    const body: Record<string, unknown> = {
      model,
      max_tokens: 4096,
      temperature,
      messages: [{ role: 'user', content }],
    };
    if (systemPrompt.trim()) {
      body.system = systemPrompt;
    }
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        // Required for direct browser calls to the Anthropic API (CORS)
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const message = await extractErrorMessage(
        response,
        `Erreur Anthropic API (${response.status}: ${response.statusText})`
      );
      throw new Error(message);
    }
    const data = await response.json();
    return parseAnthropicResponse(data);
  }

  // OPENAI & GROQ: OpenAI-compatible /chat/completions
  const endpoint = getOpenAiCompatibleEndpoint(provider, request.baseUrl ?? getLlmBaseUrl(provider));
  const messages: Array<Record<string, unknown>> = [];
  if (systemPrompt.trim()) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  if (attachments.length > 0) {
    const userContent: Array<Record<string, unknown>> = [
      { type: 'text', text: userPrompt },
    ];
    attachments.forEach((att) => {
      userContent.push({
        type: 'image_url',
        image_url: {
          url: `data:${att.mimeType};base64,${att.data}`,
        },
      });
    });
    messages.push({ role: 'user', content: userContent });
  } else {
    messages.push({ role: 'user', content: userPrompt });
  }
  const body: Record<string, unknown> = {
    model,
    messages,
    temperature,
  };
  if (request.responseMimeType === 'application/json') {
    body.response_format = { type: 'json_object' };
  }
  response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const message = await extractErrorMessage(
      response,
      `Erreur ${info.shortName} API (${response.status}: ${response.statusText})`
    );
    throw new Error(message);
  }
  const data = await response.json();
  return parseOpenAiResponse(data);
};

interface GeminiModelsListResponse {
  models?: Array<{
    name?: string;
    displayName?: string;
    description?: string;
    supportedGenerationMethods?: string[];
  }>;
  nextPageToken?: string;
}

interface OpenAiModelsListResponse {
  data?: Array<{
    id?: string;
    active?: boolean;
  }>;
}

interface AnthropicModelsListResponse {
  data?: Array<{
    id?: string;
    display_name?: string;
  }>;
}

export const parseGeminiModelsResponse = (data: GeminiModelsListResponse): RawDiscoveredLlmModel[] => {
  const models = data?.models;
  if (!Array.isArray(models)) return [];
  const result: RawDiscoveredLlmModel[] = [];
  for (const item of models) {
    if (!item || typeof item.name !== 'string' || !item.name.trim()) continue;
    const methods = item.supportedGenerationMethods;
    if (!Array.isArray(methods) || !methods.includes('generateContent')) continue;
    const id = item.name.startsWith('models/') ? item.name.slice('models/'.length) : item.name;
    const lower = id.toLowerCase();
    if (!lower.startsWith('gemini-')) continue;
    if (EXCLUDED_GEMINI_MODEL_TOKENS.some((token) => lower.includes(token))) continue;
    result.push({
      id,
      name: typeof item.displayName === 'string' && item.displayName.trim() ? item.displayName.trim() : id,
      description: typeof item.description === 'string' ? item.description.trim() : '',
    });
  }
  return result;
};

export const parseOpenAiModelsResponse = (
  data: OpenAiModelsListResponse,
  isOfficialHost = true
): RawDiscoveredLlmModel[] => {
  const items = data?.data;
  if (!Array.isArray(items)) return [];
  const result: RawDiscoveredLlmModel[] = [];
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
    if (item.active === false) continue;
    const id = item.id.trim();
    const lower = id.toLowerCase();
    if (isOfficialHost && EXCLUDED_OPENAI_MODEL_TOKENS.some((token) => lower.includes(token))) {
      continue;
    }
    result.push({ id, name: id, description: '' });
  }
  return result;
};

export const parseAnthropicModelsResponse = (
  data: AnthropicModelsListResponse
): RawDiscoveredLlmModel[] => {
  const items = data?.data;
  if (!Array.isArray(items)) return [];
  const result: RawDiscoveredLlmModel[] = [];
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
    const id = item.id.trim();
    const displayName =
      typeof item.display_name === 'string' && item.display_name.trim()
        ? item.display_name.trim()
        : id;
    result.push({ id, name: displayName, description: '' });
  }
  return result;
};

/**
 * Fetches available models directly from the provider's API using the user's
 * personal API key, enriches them with known metadata, and caches the result.
 */
export const fetchLlmModelsDirect = async (
  provider: LlmProviderId,
  apiKey?: string,
  baseUrl?: string
): Promise<LlmModelOption[]> => {
  const normalized = normalizeLlmProvider(provider);
  const info = LLM_PROVIDERS[normalized];
  const resolvedKey = (apiKey ?? getLlmApiKey(normalized)).trim();
  if (!resolvedKey) {
    throw new Error(`Clé API ${info.shortName} manquante pour actualiser les modèles.`);
  }

  let rawModels: RawDiscoveredLlmModel[] = [];
  let effectiveBaseUrl: string | undefined;

  if (normalized === 'GEMINI') {
    let pageToken = '';
    for (let page = 0; page < 2; page++) {
      const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(resolvedKey)}&pageSize=100${tokenParam}`;
      const response = await fetch(endpoint, { method: 'GET' });
      if (!response.ok) {
        const message = await extractErrorMessage(
          response,
          `Impossible de récupérer les modèles Gemini (${response.status})`
        );
        throw new Error(message);
      }
      const data = (await response.json()) as GeminiModelsListResponse;
      rawModels.push(...parseGeminiModelsResponse(data));
      pageToken = typeof data?.nextPageToken === 'string' ? data.nextPageToken : '';
      if (!pageToken) break;
    }
  } else if (normalized === 'ANTHROPIC') {
    const response = await fetch('https://api.anthropic.com/v1/models', {
      method: 'GET',
      headers: {
        'x-api-key': resolvedKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    });
    if (!response.ok) {
      const message = await extractErrorMessage(
        response,
        `Impossible de récupérer les modèles Claude (${response.status})`
      );
      throw new Error(message);
    }
    const data = (await response.json()) as AnthropicModelsListResponse;
    rawModels = parseAnthropicModelsResponse(data);
  } else {
    const defaultBase = info.defaultBaseUrl || 'https://api.openai.com/v1';
    const resolvedBase = (baseUrl && baseUrl.trim() ? baseUrl.trim() : getLlmBaseUrl(normalized) || defaultBase)
      .replace(/\/+$/, '')
      .replace(/\/chat\/completions$/, '');
    effectiveBaseUrl = resolvedBase;
    const endpoint = `${resolvedBase}/models`;
    const isOfficialHost =
      resolvedBase.includes('api.openai.com') || resolvedBase.includes('api.groq.com');

    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${resolvedKey}`,
      },
    });
    if (!response.ok) {
      const message = await extractErrorMessage(
        response,
        `Impossible de récupérer les modèles ${info.shortName} (${response.status})`
      );
      throw new Error(message);
    }
    const data = (await response.json()) as OpenAiModelsListResponse;
    rawModels = parseOpenAiModelsResponse(data, isOfficialHost);
  }

  return setCachedLlmModels(normalized, rawModels, effectiveBaseUrl);
};
