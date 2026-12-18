import React, { useState } from 'react';
import type { ResumeData } from '../../types/resume';
import { globalOptimizeResumeWithGemini } from '../../utils/geminiApiService';
import { getActiveApiKey } from '../../utils/llmApiService';
import { Sparkles, Loader2, Upload, FileText } from 'lucide-react';
import { formatPedagogicalError } from '../../utils/errorHelpers';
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
      setError(data.language === 'fr' ? 'Veuillez fournir un document détaillé.' : 'Please provide a detailed document.');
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

  const isFrench = data.language === 'fr';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isFrench ? 'Optimisation globale (IA)' : 'Global AI Optimization'}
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
            {isFrench ? 'Annuler' : 'Cancel'}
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
                <span>{isFrench ? 'Optimisation...' : 'Optimizing...'}</span>
              </>
            ) : (
              <>
                <AppIcon icon={Sparkles} size={16} />
                <span>{isFrench ? 'Appliquer au CV' : 'Apply to Resume'}</span>
              </>
            )}
          </button>
        </>
      }
    >
      <p className="text-body text-ink-secondary dark:text-gray-300">
        {isFrench
          ? "Téléchargez ou collez un document détaillé avec toutes vos expériences. L'IA réécrira le résumé et les expériences de votre CV en fonction de ce contenu "
          : "Upload or paste a master document with all your detailed experiences. The AI will rewrite your resume's summary and experience sections based on it "}
        {data.targetJobDescription
          ? (isFrench ? "et de l'annonce cible." : 'and the target Job Description.')
          : (isFrench ? "sans utiliser d'annonce spécifique." : 'without a target Job Description.')}
      </p>

      <div className="border-2 border-dashed border-border-default dark:border-gray-700 rounded-[var(--radius-card)] p-6 flex flex-col items-center justify-center bg-surface-subtle/50 dark:bg-gray-950 hover:bg-surface-subtle dark:hover:bg-gray-850/70 transition-colors duration-[var(--duration-fast)]">
        <AppIcon icon={Upload} size={22} className="text-ink-muted dark:text-gray-400 mb-2" />
        <label className="cursor-pointer text-accent hover:text-accent-hover font-medium text-sm transition-colors">
          {isFrench ? 'Cliquez pour uploader un fichier texte (.txt)' : 'Click to upload a text file (.txt)'}
          <input type="file" accept=".txt" className="hidden" onChange={handleFileUpload} />
        </label>
      </div>

      <div className="flex items-center gap-3 text-ink-muted dark:text-gray-400 my-1 w-full">
        <div className="h-px bg-border-subtle dark:bg-gray-800 flex-1" />
        <span className="text-caption uppercase font-semibold tracking-wider">
          {isFrench ? 'OU COLLER' : 'OR PASTE'}
        </span>
        <div className="h-px bg-border-subtle dark:bg-gray-800 flex-1" />
      </div>

      <div>
        <label className={`${MODAL_LABEL_CLASS} flex items-center gap-2`}>
          <AppIcon icon={FileText} size={15} className="text-ink-muted dark:text-gray-400" />
          <span>{isFrench ? 'Document détaillé des expériences' : 'Detailed Experiences Document'}</span>
        </label>
        <textarea
          value={detailedDoc}
          onChange={(e) => setDetailedDoc(e.target.value)}
          className={`${MODAL_TEXTAREA_CLASS} h-48 resize-none`}
          placeholder={isFrench ? 'Saisissez ou collez votre document détaillé ici...' : 'Type or paste your master document here...'}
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
