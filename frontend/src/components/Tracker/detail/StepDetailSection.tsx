import type { FeatureKey } from '../../../types/billing';
import type { ApplicationStatus, InterviewStep } from '../../../types/tracker';
import { Calendar, Eye, ListChecks, Loader2, Pencil, Sparkles, StickyNote } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { EmptyState } from '../../Common/EmptyState';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import { MODAL_TEXTAREA_CLASS } from '../../Common/Modal';
import { ProBadge } from '../../Billing/ProBadge';
import { CARD_CLASS, COMPACT_SELECT_CLASS, SUB_PANEL_CLASS } from './applicationDetailStyles';
import { getTranslation } from '../../../i18n/translations';

interface Props {
  activeStep: InterviewStep | undefined;
  isFrench: boolean;
  language: 'en' | 'fr';
  handleUpdateStepField: <K extends keyof InterviewStep>(
    stepId: string,
    key: K,
    value: InterviewStep[K]
  ) => void;
  notesMode: 'edit' | 'preview';
  setNotesMode: (mode: 'edit' | 'preview') => void;
  notesText: string;
  setNotesText: (value: string) => void;
  saveAllPendingChanges: (
    nextNotes?: string,
    nextDossier?: string,
    nextJd?: string,
    nextStatus?: ApplicationStatus
  ) => Promise<boolean>;
  dossierText: string;
  jdText: string;
  appStatus: ApplicationStatus;
  handleGeneratePrep: (stepId: string, stepTitle: string) => Promise<void>;
  loadingStepId: string | null;
  canUseFeature: (feature: FeatureKey) => boolean;
}

export default function StepDetailSection({
  activeStep,
  language,
  handleUpdateStepField,
  notesMode,
  setNotesMode,
  notesText,
  setNotesText,
  saveAllPendingChanges,
  dossierText,
  jdText,
  appStatus,
  handleGeneratePrep,
  loadingStepId,
  canUseFeature,
}: Props) {
  const t = getTranslation(language).trackerDetail;
  return activeStep ? (
    <section className={`${CARD_CLASS} p-4 sm:p-5 text-xs space-y-4`}>
      <div className="flex flex-wrap justify-between items-center gap-2.5 border-b border-border-subtle dark:border-gray-800 pb-3">
        <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
          <AppIcon icon={Calendar} size={15} className="text-accent" />
          <span>
            {t.step.replace('{title}', String(activeStep.title))}
          </span>
        </h3>

        <div className="flex items-center gap-2">
          <label htmlFor="detail-step-status" className="text-ink-muted dark:text-gray-400 font-medium">
            {t.status2}
          </label>
          <select
            id="detail-step-status"
            value={activeStep.status}
            onChange={(e) =>
              handleUpdateStepField(
                activeStep.id,
                'status',
                e.target.value as InterviewStep['status']
              )
            }
            className={COMPACT_SELECT_CLASS}
          >
            <option value="pending">{t.pending}</option>
            <option value="completed">{t.completed}</option>
            <option value="failed">{t.failed}</option>
          </select>
        </div>
      </div>

      {/* Interview Notes Markdown Area */}
      <div className="space-y-2">
        <div className="flex justify-between items-center gap-2">
          <label className="font-semibold text-ink-primary dark:text-gray-200 flex items-center gap-1.5">
            <AppIcon icon={StickyNote} size={14} className="text-ink-muted dark:text-gray-400" />
            <span>{t.interviewNotes}</span>
          </label>

          <div className="inline-flex rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 p-0.5 border border-border-subtle dark:border-gray-700">
            <button
              type="button"
              onClick={() => setNotesMode('edit')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                notesMode === 'edit'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
            >
              <AppIcon icon={Pencil} size={11} />
              <span>{t.edit3}</span>
            </button>
            <button
              type="button"
              onClick={() => setNotesMode('preview')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                notesMode === 'preview'
                  ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                  : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
              }`}
            >
              <AppIcon icon={Eye} size={11} />
              <span>{t.preview}</span>
            </button>
          </div>
        </div>

        {notesMode === 'edit' ? (
          <textarea
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            onBlur={() => saveAllPendingChanges(notesText, dossierText, jdText, appStatus)}
            className={`${MODAL_TEXTAREA_CLASS} h-32 text-xs resize-y`}
            placeholder={
              t.questionsPrepareInterviewerAnswersBudget
            }
          />
        ) : (
          <div className="w-full min-h-32 p-3 overflow-y-auto border border-border-subtle dark:border-gray-800 bg-surface-subtle/40 dark:bg-gray-950 text-ink-secondary dark:text-gray-300 rounded-[var(--radius-control)] text-xs leading-relaxed">
            {notesText ? (
              <MarkdownRenderer content={notesText} />
            ) : (
              <EmptyState
                compact
                icon={StickyNote}
                lang={language}
                title={t.noNotesYet}
                description={
                  t.writeDownQuestionsBudgetDiscussedInterviewer
                }
                action={{
                  label: t.writeNotes,
                  icon: Pencil,
                  onClick: () => setNotesMode('edit'),
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* AI Preparation block */}
      <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h4 className="font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-1.5">
            <AppIcon icon={Sparkles} size={14} className="text-accent" />
            <span>{t.aiInterviewCoach}</span>
          </h4>

          <button
            type="button"
            onClick={() => handleGeneratePrep(activeStep.id, activeStep.title)}
            disabled={loadingStepId !== null}
            className="inline-flex items-center gap-1.5 bg-accent-subtle hover:bg-accent-subtle/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-accent dark:text-indigo-300 border border-accent-border dark:border-indigo-800/80 px-3 py-1.5 rounded-[var(--radius-control)] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <AppIcon
              icon={loadingStepId === activeStep.id ? Loader2 : Sparkles}
              size={13}
              className={loadingStepId === activeStep.id ? 'animate-spin' : undefined}
            />
            <span>
              {loadingStepId === activeStep.id
                ? t.analyzing2
                : t.generateAiPrep}
            </span>
            {!canUseFeature('interview_prep') && <ProBadge />}
          </button>
        </div>

        {activeStep.aiPrep ? (
          <div className={`${SUB_PANEL_CLASS} p-4 max-h-96 overflow-y-auto`}>
            <MarkdownRenderer content={activeStep.aiPrep} />
          </div>
        ) : (
          <EmptyState
            compact
            icon={Sparkles}
            lang={language}
            title={t.noPrepGuideYet}
            description={
              t.generateTailoredInterviewQuestionsStar
            }
          />
        )}
      </div>
    </section>
  ) : (
    <EmptyState
      compact
      icon={ListChecks}
      lang={language}
      title={t.noInterviewStepSelected}
      description={
        t.selectAddInterviewStepTimelineTakeNotesUseAi
      }
    />
  );
}
