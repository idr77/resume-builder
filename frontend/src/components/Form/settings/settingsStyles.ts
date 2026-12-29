import {
  LLM_PROVIDER_IDS,
  getAvailableLlmModels,
  getLlmApiKey,
  getLlmBaseUrl,
  getLlmModel,
  getLlmProviderInfo,
  type LlmModelOption,
  type LlmProviderId,
} from '../../../utils/llmApiService';

export const SETTINGS_SECTION_TITLE_CLASS =
  'text-caption font-semibold text-ink-secondary dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5';

export const SETTINGS_OPTION_CARD_ACTIVE_CLASS =
  'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-indigo-100 ring-1 ring-accent/40';

export const SETTINGS_OPTION_CARD_INACTIVE_CLASS =
  'border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-950 text-ink-secondary dark:text-gray-300 hover:border-border-default dark:hover:border-gray-700';

export interface LlmProviderDraft {
  apiKey: string;
  selectedModel: string;
  isCustomModel: boolean;
  customModelInput: string;
  baseUrl: string;
}

export const buildProviderDraft = (provider: LlmProviderId): LlmProviderDraft => {
  const info = getLlmProviderInfo(provider);
  const curModel = getLlmModel(provider);
  const availableModels = getAvailableLlmModels(provider);
  const isPredefined = availableModels.some((m) => m.id === curModel);
  return {
    apiKey: getLlmApiKey(provider),
    selectedModel: curModel,
    isCustomModel: !isPredefined,
    customModelInput: !isPredefined ? curModel : '',
    baseUrl: info.configurableBaseUrl ? getLlmBaseUrl(provider) : '',
  };
};

export const buildAllProviderDrafts = (): Record<LlmProviderId, LlmProviderDraft> => {
  const drafts = {} as Record<LlmProviderId, LlmProviderDraft>;
  LLM_PROVIDER_IDS.forEach((provider) => {
    drafts[provider] = buildProviderDraft(provider);
  });
  return drafts;
};

export const buildAllAvailableModels = (): Record<LlmProviderId, LlmModelOption[]> => {
  const map = {} as Record<LlmProviderId, LlmModelOption[]>;
  LLM_PROVIDER_IDS.forEach((provider) => {
    map[provider] = getAvailableLlmModels(provider);
  });
  return map;
};
