import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Coins, Loader2, Sparkles } from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import { AppIcon } from '../Common/AppIcon';
import MarkdownRenderer from '../Common/MarkdownRenderer';
import { buildProfileValueEstimatePrompt } from '../../utils/aiContextBuilder';
import { getTranslation } from '../../i18n/translations';
import { apiService } from '../../utils/apiService';
import { generateAtsAdviceWithGemini } from '../../utils/geminiApiService';
import { getActiveApiKey, getSelectedLlmProvider } from '../../utils/llmApiService';

interface ProfileValueEstimateCardProps {
  resumeData: ResumeData;
}

export const ProfileValueEstimateCard: React.FC<ProfileValueEstimateCardProps> = ({
  resumeData,
}) => {
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const isProAllowed = canUseFeature('salary_estimate');
  const isFrench = resumeData.language !== 'en';
  const t = getTranslation(isFrench ? 'fr' : 'en').preview.profileValue;
  const hasAtsJob = Boolean(resumeData.targetJobDescription?.trim());

  const [isEstimating, setIsEstimating] = useState(false);
  const [estimateResult, setEstimateResult] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleEstimate = async () => {
    if (!isProAllowed) {
      openUpgradeModal('salary_estimate');
      return;
    }

    const apiKey = getActiveApiKey();
    const isCloudConnected = apiService.isLoggedIn();
    if (!isCloudConnected && !apiKey) {
      setErrorMsg(t.missingApiKey);
      setIsExpanded(true);
      return;
    }

    setIsEstimating(true);
    setErrorMsg(null);
    setIsExpanded(true);
    try {
      const { systemPrompt, userPrompt } = buildProfileValueEstimatePrompt(resumeData, {
        language: isFrench ? 'fr' : 'en',
        jobDescription: resumeData.targetJobDescription,
      });

      const resultText = isCloudConnected
        ? await apiService.proxyLlm(
            systemPrompt,
            userPrompt,
            getSelectedLlmProvider(),
            undefined,
            undefined,
            'SALARY_ESTIMATE'
          )
        : await generateAtsAdviceWithGemini(apiKey!, systemPrompt, userPrompt);

      setEstimateResult(resultText);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(t.estimateError.replace('{message}', message));
    } finally {
      setIsEstimating(false);
    }
  };

  return (
    <div className="mx-3 mt-2 mb-2 shrink-0 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900 px-2.5 py-1.5 sm:px-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1 rounded-md bg-accent-subtle dark:bg-indigo-950/50 text-accent shrink-0">
            <AppIcon icon={Coins} size={14} />
          </div>
          <span className="text-xs font-semibold text-ink-primary dark:text-gray-100 truncate">
            {t.title}
          </span>
          {!isProAllowed && <ProBadge />}
          <span
            className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
              hasAtsJob
                ? 'bg-status-success-subtle text-status-success'
                : 'bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-300'
            }`}
          >
            {hasAtsJob ? t.adjustedToOffer : t.basedOnProfile}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleEstimate}
            disabled={isEstimating}
            className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-control)] text-xs font-medium bg-accent hover:bg-accent-hover text-accent-foreground disabled:opacity-60 transition-colors cursor-pointer"
          >
            <AppIcon
              icon={isEstimating ? Loader2 : Sparkles}
              size={12}
              className={isEstimating ? 'animate-spin' : undefined}
            />
            <span>
              {isEstimating ? t.estimating : t.estimateWithAi}
            </span>
          </button>

          {(estimateResult || errorMsg) && (
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="p-1 rounded-md text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
            >
              <AppIcon icon={isExpanded ? ChevronUp : ChevronDown} size={14} />
            </button>
          )}
        </div>
      </div>

      {isExpanded && (errorMsg || estimateResult) && (
        <div className="mt-2 pt-2 border-t border-border-subtle dark:border-gray-800">
          {errorMsg ? (
            <p className="text-xs text-red-700 dark:text-red-300">{errorMsg}</p>
          ) : (
            estimateResult && (
              <div className="max-h-56 overflow-y-auto text-xs text-gray-800 dark:text-gray-200 bg-white dark:bg-gray-800 rounded-lg p-2.5 border border-gray-200 dark:border-gray-700">
                <MarkdownRenderer content={estimateResult} />
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
