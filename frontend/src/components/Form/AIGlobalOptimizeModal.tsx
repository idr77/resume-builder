import React, { useState } from 'react';
import type { ResumeData } from '../../types/resume';
import { globalOptimizeResumeWithGemini } from '../../utils/geminiApiService';
import { getActiveApiKey } from '../../utils/llmApiService';
import { Sparkles, Loader2, Upload, FileText } from 'lucide-react';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { getTranslation } from '../../i18n/translations';
import { AppIcon } from '../Common/AppIcon';
import { ErrorState } from '../Common/ErrorState';
import {
  Modal,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
  MODAL_TEXTAREA_CLASS,
} from '../Common/Modal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  data: ResumeData;
  onApply: (newData: Partial<ResumeData>) => void;
  missingKeywords?: string[];
}

export default function AIGlobalOptimizeModal({
  isOpen,
  onClose,
  data,
  onApply,
  missingKeywords,
}: Props) {
  const [detailedDoc, setDetailedDoc] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setDetailedDoc(event.target?.result as string);
    };
    reader.readAsText(file);
  };

  const handleOptimize = async () => {
    if (!detailedDoc.trim()) {
      setError(t.missingDoc);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const apiKey = getActiveApiKey();
      if (!apiKey) throw new Error('Missing API Key. Please add it in Settings.');

      // Extract parts we want to optimize to keep payload focused
      const payloadObj = {
        summary: data.summary,
        experience: data.experience
      };

      const currentSkills = (data.skills || []).map((s) => s.name).filter(Boolean);

      const optimizedJsonStr = await globalOptimizeResumeWithGemini(
        apiKey,
        JSON.stringify(payloadObj),
        detailedDoc,
        data.targetJobDescription || '',
        data.language,
        missingKeywords,
        currentSkills
      );

      const parsed = JSON.parse(optimizedJsonStr);
      onApply(parsed);
      onClose();
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : null) || 'An error occurred during global optimization.');
    } finally {
      setLoading(false);
    }
  };

  const t = getTranslation(data.language).form.aiGlobalOptimize;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t.title}
      icon={Sparkles}
      size="3xl"
      language={data.language}
      closeDisabled={loading}
      bodyClassName="space-y-4"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className={MODAL_SECONDARY_BTN_CLASS}
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleOptimize}
            disabled={!detailedDoc.trim() || loading}
            className={MODAL_PRIMARY_BTN_CLASS}
          >
            {loading ? (
              <>
                <AppIcon icon={Loader2} size={16} className="animate-spin" />
                <span>{t.optimizing}</span>
              </>
            ) : (
              <>
                <AppIcon icon={Sparkles} size={16} />
                <span>{t.applyToResume}</span>
              </>
            )}
          </button>
        </>
      }
    >
      <p className="text-body text-ink-secondary dark:text-gray-300">
        {t.intro}
        {data.targetJobDescription
          ? (t.withJob)
          : (t.withoutJob)}
      </p>

      <div className="border-2 border-dashed border-border-default dark:border-gray-700 rounded-[var(--radius-card)] p-6 flex flex-col items-center justify-center bg-surface-subtle/50 dark:bg-gray-950 hover:bg-surface-subtle dark:hover:bg-gray-850/70 transition-colors duration-[var(--duration-fast)]">
        <AppIcon icon={Upload} size={22} className="text-ink-muted dark:text-gray-400 mb-2" />
        <label className="cursor-pointer text-accent hover:text-accent-hover font-medium text-sm transition-colors">
          {t.uploadText}
          <input type="file" accept=".txt" className="hidden" onChange={handleFileUpload} />
        </label>
      </div>

      <div className="flex items-center gap-3 text-ink-muted dark:text-gray-400 my-1 w-full">
        <div className="h-px bg-border-subtle dark:bg-gray-800 flex-1" />
        <span className="text-caption uppercase font-semibold tracking-wider">
          {t.orPaste}
        </span>
        <div className="h-px bg-border-subtle dark:bg-gray-800 flex-1" />
      </div>

      <div>
        <label className={`${MODAL_LABEL_CLASS} flex items-center gap-2`}>
          <AppIcon icon={FileText} size={15} className="text-ink-muted dark:text-gray-400" />
          <span>{t.detailedDocLabel}</span>
        </label>
        <textarea
          value={detailedDoc}
          onChange={(e) => setDetailedDoc(e.target.value)}
          className={`${MODAL_TEXTAREA_CLASS} h-48 resize-none`}
          placeholder={t.detailedDocPlaceholder}
        />
      </div>

      {error && (() => {
        const resolved = formatPedagogicalError(error, data.language, 'ai');
        return (
          <ErrorState
            compact
            lang={data.language}
            preset={resolved.preset}
            title={resolved.title}
            description={resolved.description}
            onRetry={detailedDoc.trim() && resolved.preset !== 'missingApiKey' ? handleOptimize : undefined}
            onDismiss={() => setError('')}
          />
        );
      })()}
    </Modal>
  );
}
