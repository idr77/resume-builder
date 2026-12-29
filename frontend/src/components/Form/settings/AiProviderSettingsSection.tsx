import React, { useState } from 'react';
import { Cpu, RefreshCw, Sparkles } from 'lucide-react';
import { getTranslation } from '../../../i18n/translations';
import type { Language } from '../../../types/resume';
import { apiService } from '../../../utils/apiService';
import {
  LLM_PROVIDER_IDS,
  fetchLlmModelsDirect,
  getCachedLlmModelsEntry,
  getLlmProviderInfo,
  setCachedLlmModels,
  type LlmModelOption,
  type LlmProviderId,
} from '../../../utils/llmApiService';
import { AppIcon } from '../../Common/AppIcon';
import { MODAL_INPUT_CLASS, MODAL_LABEL_CLASS } from '../../Common/Modal';
import {
  SETTINGS_OPTION_CARD_ACTIVE_CLASS,
  SETTINGS_OPTION_CARD_INACTIVE_CLASS,
  SETTINGS_SECTION_TITLE_CLASS,
  buildAllAvailableModels,
  type LlmProviderDraft,
} from './settingsStyles';

export interface AiProviderSettingsSectionProps {
  language: Language;
  llmProvider: LlmProviderId;
  onChangeProvider: (provider: LlmProviderId) => void;
  providerDrafts: Record<LlmProviderId, LlmProviderDraft>;
  setProviderDrafts: React.Dispatch<React.SetStateAction<Record<LlmProviderId, LlmProviderDraft>>>;
  isServerOnline: boolean;
  isLoggedIn: boolean;
}

export function AiProviderSettingsSection({
  language,
  llmProvider,
  onChangeProvider,
  providerDrafts,
  setProviderDrafts,
  isServerOnline,
  isLoggedIn,
}: AiProviderSettingsSectionProps) {
  const [availableModelsByProvider, setAvailableModelsByProvider] = useState<
    Record<LlmProviderId, LlmModelOption[]>
  >(() => buildAllAvailableModels());
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [modelsRefreshError, setModelsRefreshError] = useState('');
  const [modelsRefreshNotice, setModelsRefreshNotice] = useState('');

  const tSettings = getTranslation(language).form.settings;
  const currentDraft = providerDrafts[llmProvider];
  const providerInfo = getLlmProviderInfo(llmProvider);
  const displayedModels = availableModelsByProvider[llmProvider] ?? providerInfo.models;
  const cachedEntry = getCachedLlmModelsEntry(llmProvider);

  const updateCurrentDraft = (patch: Partial<LlmProviderDraft>) => {
    setProviderDrafts((prev) => ({
      ...prev,
      [llmProvider]: { ...prev[llmProvider], ...patch },
    }));
  };

  const handleRefreshModels = async () => {
    const provider = llmProvider;
    const draft = providerDrafts[provider];
    const trimmedKey = draft.apiKey.trim();
    setModelsRefreshError('');
    setModelsRefreshNotice('');

    if (!trimmedKey && !(isServerOnline && isLoggedIn)) {
      setModelsRefreshError(tSettings.modelsRefreshKeyRequired);
      return;
    }

    setIsRefreshingModels(true);
    try {
      let fetched: LlmModelOption[] = [];
      if (trimmedKey) {
        fetched = await fetchLlmModelsDirect(provider, trimmedKey, draft.baseUrl);
      } else {
        const remoteModels = await apiService.fetchLlmModels(provider);
        fetched = setCachedLlmModels(provider, remoteModels);
      }

      if (fetched.length === 0) {
        setModelsRefreshError(tSettings.modelsRefreshError);
        return;
      }

      setAvailableModelsByProvider((prev) => ({
        ...prev,
        [provider]: fetched,
      }));

      // If the user's currently selected or custom model is now in the dynamic list, select it cleanly
      const activeId = draft.isCustomModel ? draft.customModelInput.trim() : draft.selectedModel;
      if (activeId && fetched.some((m) => m.id === activeId)) {
        setProviderDrafts((prev) => ({
          ...prev,
          [provider]: {
            ...prev[provider],
            selectedModel: activeId,
            isCustomModel: false,
            customModelInput: '',
          },
        }));
      }

      setModelsRefreshNotice(
        tSettings.modelsFetchedDynamic.replace('{count}', String(fetched.length))
      );
    } catch (err: unknown) {
      setModelsRefreshError(
        (err instanceof Error && err.message) || tSettings.modelsRefreshError
      );
    } finally {
      setIsRefreshingModels(false);
    }
  };

  return (
    <>
      {/* Section: AI Provider Selection */}
      <div>
        <label className={MODAL_LABEL_CLASS}>
          {tSettings.aiProvider}
        </label>
        <div className="grid grid-cols-2 gap-2">
          {LLM_PROVIDER_IDS.map((providerId) => {
            const info = getLlmProviderInfo(providerId);
            const isSelected = llmProvider === providerId;
            const hasKey = Boolean(providerDrafts[providerId]?.apiKey.trim());
            return (
              <button
                key={providerId}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChangeProvider(providerId)}
                className={`text-left p-3 rounded-[var(--radius-card)] border text-xs transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                  isSelected
                    ? SETTINGS_OPTION_CARD_ACTIVE_CLASS
                    : SETTINGS_OPTION_CARD_INACTIVE_CLASS
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink-primary dark:text-gray-100">{info.name}</span>
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      hasKey ? 'bg-status-success' : 'bg-border-strong dark:bg-gray-600'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
                  {info.shortName}
                  {hasKey
                    ? tSettings.keyConfigured
                    : ''}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section: Provider API Key */}
      <div>
        <label className={MODAL_LABEL_CLASS}>{providerInfo.name} API Key</label>
        <input
          type="password"
          value={currentDraft.apiKey}
          onChange={(e) => updateCurrentDraft({ apiKey: e.target.value })}
          className={MODAL_INPUT_CLASS}
          placeholder={providerInfo.keyPlaceholder}
        />
        {providerInfo.configurableBaseUrl && (
          <div className="mt-3">
            <label className={MODAL_LABEL_CLASS}>
              {tSettings.baseUrl}
            </label>
            <input
              type="text"
              value={currentDraft.baseUrl}
              onChange={(e) => updateCurrentDraft({ baseUrl: e.target.value })}
              className={`${MODAL_INPUT_CLASS} font-mono`}
              placeholder={providerInfo.defaultBaseUrl || 'https://api.openai.com/v1'}
            />
          </div>
        )}
        <p className="text-caption text-ink-muted dark:text-gray-400 mt-2 leading-relaxed">
          {tSettings.keyStorageDesc}
        </p>
      </div>

      {/* Section: Provider Model Selection */}
      <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className={SETTINGS_SECTION_TITLE_CLASS}>
            <AppIcon icon={Cpu} size={14} className="text-accent" />
            <span>{tSettings.aiModel.replace('{name}', providerInfo.name)}</span>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshModels()}
              disabled={isRefreshingModels}
              data-testid="refresh-llm-models-btn"
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-800 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-750 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <AppIcon
                icon={RefreshCw}
                size={11}
                className={isRefreshingModels ? 'animate-spin' : ''}
              />
              <span>
                {isRefreshingModels ? tSettings.refreshingModels : tSettings.refreshModels}
              </span>
            </button>
            <span className="text-[11px] font-mono text-ink-muted dark:text-gray-400">
              {currentDraft.isCustomModel
                ? tSettings.customModel
                : currentDraft.selectedModel}
            </span>
          </div>
        </div>

        {(modelsRefreshNotice || cachedEntry) && !modelsRefreshError && (
          <p className="text-[11px] text-status-success dark:text-emerald-400">
            {modelsRefreshNotice ||
              tSettings.modelsFetchedDynamic.replace('{count}', String(cachedEntry?.models.length ?? 0))}
          </p>
        )}
        {modelsRefreshError && (
          <p
            role="alert"
            className="text-[11px] text-status-danger dark:text-rose-300 bg-status-danger-subtle/60 dark:bg-rose-950/30 border border-status-danger/20 dark:border-rose-900/50 rounded-[var(--radius-control)] px-2.5 py-1.5"
          >
            {modelsRefreshError}
          </p>
        )}

        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {displayedModels.map((model) => {
            const isSelected = !currentDraft.isCustomModel && currentDraft.selectedModel === model.id;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => updateCurrentDraft({ selectedModel: model.id, isCustomModel: false })}
                className={`w-full text-left p-3 rounded-[var(--radius-card)] border text-xs transition-colors duration-[var(--duration-fast)] flex items-start justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? SETTINGS_OPTION_CARD_ACTIVE_CLASS
                    : SETTINGS_OPTION_CARD_INACTIVE_CLASS
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-ink-primary dark:text-gray-100">{model.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase tracking-wider ${
                        model.badge === 'Recommandé'
                          ? 'bg-status-success-subtle dark:bg-emerald-950 text-status-success dark:text-emerald-300'
                          : 'bg-accent-subtle dark:bg-indigo-900/70 text-accent dark:text-indigo-300'
                      }`}
                    >
                      {model.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
                    {model.description}
                  </p>
                </div>
                <div className="pt-0.5 shrink-0">
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      isSelected
                        ? 'border-accent bg-accent'
                        : 'border-border-strong dark:border-gray-600'
                    }`}
                  >
                    {isSelected && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Custom Model Toggle */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => updateCurrentDraft({ isCustomModel: !currentDraft.isCustomModel })}
              className="text-[11px] font-medium text-accent dark:text-indigo-400 hover:underline cursor-pointer inline-flex items-center gap-1.5"
            >
              <AppIcon icon={Sparkles} size={12} />
              <span>
                {tSettings.specifyCustomModel}
              </span>
            </button>
            {currentDraft.isCustomModel && (
              <input
                type="text"
                value={currentDraft.customModelInput}
                onChange={(e) => updateCurrentDraft({ customModelInput: e.target.value })}
                placeholder={`ex: ${displayedModels.slice(0, 3).map((m) => m.id).join(', ')}`}
                className={`${MODAL_INPUT_CLASS} mt-2 font-mono`}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default AiProviderSettingsSection;
