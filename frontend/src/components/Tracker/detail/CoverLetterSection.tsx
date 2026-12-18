import type { FeatureKey } from '../../../types/billing';
import type { ApplicationStatus } from '../../../types/tracker';
import { Check, Copy, Eye, Loader2, Mail, Pencil, Sparkles } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { EmptyState } from '../../Common/EmptyState';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import { MODAL_TEXTAREA_CLASS } from '../../Common/Modal';
import { ProBadge } from '../../Billing/ProBadge';
import { CARD_CLASS } from './applicationDetailStyles';
import { getTranslation } from '../../../i18n/translations';

interface Props {
  isFrench: boolean;
  language: 'en' | 'fr';
  coverLetterText: string;
  setCoverLetterText: (value: string) => void;
  coverLetterMode: 'edit' | 'preview';
  setCoverLetterMode: (mode: 'edit' | 'preview') => void;
  copiedCoverLetter: boolean;
  handleCopyCoverLetter: () => Promise<void>;
  handleGenerateCoverLetter: () => Promise<void>;
  isGeneratingLetter: boolean;
  saveAllPendingChanges: (
    nextNotes?: string,
    nextDossier?: string,
    nextJd?: string,
    nextStatus?: ApplicationStatus,
    nextAppNotes?: string,
    nextCoverLetter?: string
  ) => Promise<boolean>;
  notesText: string;
  dossierText: string;
  jdText: string;
  appStatus: ApplicationStatus;
  appNotes: string;
  canUseFeature: (feature: FeatureKey) => boolean;
}

export default function CoverLetterSection({
  language,
  coverLetterText,
  setCoverLetterText,
  coverLetterMode,
  setCoverLetterMode,
  copiedCoverLetter,
  handleCopyCoverLetter,
  handleGenerateCoverLetter,
  isGeneratingLetter,
  saveAllPendingChanges,
  notesText,
  dossierText,
  jdText,
  appStatus,
  appNotes,
  canUseFeature,
}: Props) {
  const t = getTranslation(language).trackerDetail;
  return (
    <section
      data-testid="detail-cover-letter-section"
      className={`${CARD_CLASS} p-4 sm:p-5 text-xs space-y-3`}
    >
      <div className="flex flex-wrap justify-between items-center gap-2.5 border-b border-border-subtle dark:border-gray-800 pb-3">
        <div>
          <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
            <AppIcon icon={Mail} size={15} className="text-accent" />
            <span>{t.coverLetter}</span>
          </h3>
          <p className="text-caption text-ink-muted dark:text-gray-400 mt-0.5">
            {t.writeGenerateLetterTailoredAssociatedCvJob}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 p-0.5 border border-border-subtle dark:border-gray-700">
            <button
              type="button"
              onClick={() => setCoverLetterMode('edit')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                coverLetterMode === 'edit'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
            >
              <AppIcon icon={Pencil} size={11} />
              <span>{t.edit}</span>
            </button>
            <button
              type="button"
              onClick={() => setCoverLetterMode('preview')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                coverLetterMode === 'preview'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
            >
              <AppIcon icon={Eye} size={11} />
              <span>{t.preview}</span>
            </button>
          </div>

          {coverLetterText.trim() && (
            <button
              type="button"
              onClick={handleCopyCoverLetter}
              className="inline-flex items-center gap-1.5 bg-surface-card dark:bg-gray-850 hover:bg-surface-subtle dark:hover:bg-gray-800 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 px-2.5 py-1.5 rounded-[var(--radius-control)] font-medium text-xs transition-colors cursor-pointer"
            >
              <AppIcon
                icon={copiedCoverLetter ? Check : Copy}
                size={13}
                className={copiedCoverLetter ? 'text-status-success' : undefined}
              />
              <span>
                {copiedCoverLetter
                  ? t.copied
                  : t.copy}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleGenerateCoverLetter}
            disabled={isGeneratingLetter}
            className="inline-flex items-center gap-1.5 bg-accent-subtle hover:bg-accent-subtle/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-accent dark:text-indigo-300 border border-accent-border dark:border-indigo-800/80 px-3 py-1.5 rounded-[var(--radius-control)] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <AppIcon
              icon={isGeneratingLetter ? Loader2 : Sparkles}
              size={13}
              className={isGeneratingLetter ? 'animate-spin' : undefined}
            />
            <span>
              {isGeneratingLetter
                ? t.generating
                : t.generateAi}
            </span>
            {!canUseFeature('cover_letter') && <ProBadge />}
          </button>
        </div>
      </div>

      {coverLetterMode === 'edit' ? (
        <textarea
          value={coverLetterText}
          onChange={(e) => setCoverLetterText(e.target.value)}
          onBlur={() =>
            saveAllPendingChanges(
              notesText,
              dossierText,
              jdText,
              appStatus,
              appNotes,
              coverLetterText
            )
          }
          className={`${MODAL_TEXTAREA_CLASS} h-52 text-xs resize-y`}
          placeholder={
            t.writeCoverLetterClickGenerateAi
          }
        />
      ) : coverLetterText ? (
        <div className="w-full max-h-72 p-4 overflow-y-auto border border-border-subtle dark:border-gray-800 bg-surface-subtle/40 dark:bg-gray-950 text-ink-primary dark:text-gray-200 rounded-[var(--radius-control)] text-xs leading-relaxed">
          <MarkdownRenderer content={coverLetterText} />
        </div>
      ) : (
        <EmptyState
          compact
          icon={Mail}
          lang={language}
          title={t.noCoverLetterYet}
          description={
            t.generateTailoredFirstDraftAiSwitchEditMode
          }
          action={{
            label: t.generateAi,
            icon: Sparkles,
            onClick: handleGenerateCoverLetter,
          }}
        />
      )}
    </section>
  );
}
