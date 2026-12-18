import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import { BillingApiError } from '../../types/billing';
import { getTranslation } from '../../i18n/translations';
import type { ToastInput } from '../../utils/toastQueue';
import {
  buildLocalCoverLetter,
  buildQuickApplyDefaults,
  buildQuickApplyFollowUpMessage,
  buildQuickApplyVersionName,
  createQuickApply,
  generateQuickApplyLetter,
  QuickApplyValidationError,
  type QuickApplyInput,
} from '../../utils/quickApply';
import type { BuiltMessage } from '../../utils/messageLibrary';
import { AppIcon, type WorkflowNavTab } from '../Common/AppIcon';
import Modal, {
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
  MODAL_TEXTAREA_CLASS,
} from '../Common/Modal';

export interface QuickApplyPanelProps {
  resumeData: ResumeData;
  language: 'en' | 'fr';
  onNavigateWorkflow?: (tab: WorkflowNavTab) => void;
  onOpenSettings?: () => void;
  pushToast?: (input: ToastInput) => string;
  onUpgradeRequested?: () => void;
  disabled?: boolean;
}

const EMPTY_INPUT: QuickApplyInput = {
  companyName: '',
  roleTitle: '',
  location: '',
  contractType: '',
  salary: '',
  createVersion: true,
  versionName: '',
};

export default function QuickApplyPanel({
  resumeData,
  language,
  onNavigateWorkflow,
  onOpenSettings,
  pushToast,
  onUpgradeRequested,
  disabled = false,
}: QuickApplyPanelProps) {
  const t = getTranslation(language).quickApply;
  const appT = getTranslation(language).appShell;
  const trackerT = getTranslation(language).trackerStats;

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState<QuickApplyInput>(EMPTY_INPUT);
  const [letterDraft, setLetterDraft] = useState('');
  const [followUpMessage, setFollowUpMessage] = useState<BuiltMessage>({
    subject: '',
    body: '',
  });
  const [isGeneratingLetter, setIsGeneratingLetter] = useState(false);
  const [showLocalFallback, setShowLocalFallback] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const hasTargetJob = Boolean(resumeData.targetJobDescription?.trim());
  const triggerDisabled = disabled || !hasTargetJob;

  const handleOpen = () => {
    if (triggerDisabled) return;
    const defaults = buildQuickApplyDefaults(resumeData, language);
    const prefilled: QuickApplyInput = {
      ...defaults,
      versionName: buildQuickApplyVersionName(defaults, language),
    };
    setInput(prefilled);
    setLetterDraft(buildLocalCoverLetter(resumeData, prefilled, language));
    setFollowUpMessage(
      buildQuickApplyFollowUpMessage(
        resumeData,
        { companyName: prefilled.companyName, roleTitle: prefilled.roleTitle },
        language
      )
    );
    setIsGeneratingLetter(false);
    setShowLocalFallback(false);
    setIsCreating(false);
    setError('');
    setIsSuccess(false);
    setIsOpen(true);
  };

  const handleClose = () => {
    if (isCreating) return;
    setIsOpen(false);
  };

  const handleNavigateToTracker = () => {
    setIsOpen(false);
    setIsSuccess(false);
    onNavigateWorkflow?.('tracker');
  };

  const updateField = <K extends keyof QuickApplyInput>(
    field: K,
    value: QuickApplyInput[K]
  ) => {
    if (error) setError('');
    setInput((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'companyName' || field === 'roleTitle') {
        const previousAutoName = buildQuickApplyVersionName(prev, language);
        const currentName = (prev.versionName || '').trim();
        if (!currentName || currentName === previousAutoName) {
          next.versionName = buildQuickApplyVersionName(next, language);
        }
      }
      return next;
    });
  };

  const handleRegenerateLetter = async () => {
    setIsGeneratingLetter(true);
    setError('');
    try {
      const result = await generateQuickApplyLetter(resumeData, input, language);
      setLetterDraft(result.letter);
      setShowLocalFallback(!result.usedAi);
    } catch {
      setLetterDraft(buildLocalCoverLetter(resumeData, input, language));
      setShowLocalFallback(true);
    } finally {
      setIsGeneratingLetter(false);
    }
  };

  const handleRegenerateMessage = () => {
    setFollowUpMessage(
      buildQuickApplyFollowUpMessage(
        resumeData,
        { companyName: input.companyName, roleTitle: input.roleTitle },
        language
      )
    );
  };

  const handleCreate = async () => {
    if (!input.companyName.trim() || !input.roleTitle.trim()) {
      setError(t.errorCompanyRole);
      return;
    }
    setIsCreating(true);
    setError('');
    try {
      const result = await createQuickApply(input, resumeData, language, {
        coverLetterText: letterDraft,
      });
      setLetterDraft(result.letter);
      setFollowUpMessage(result.followUpMessage);
      setIsSuccess(true);
      pushToast?.({
        variant: 'success',
        message: t.successTitle,
        description: t.successDescription,
        action: {
          label: t.openTracker,
          onClick: handleNavigateToTracker,
        },
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        setError(t.errorQuota);
        onUpgradeRequested?.();
      } else if (err instanceof QuickApplyValidationError) {
        setError(t.errorCompanyRole);
      } else {
        setError(t.errorGeneric);
      }
    } finally {
      setIsCreating(false);
    }
  };

  const footer = isSuccess ? (
    <>
      <button
        type="button"
        className={MODAL_SECONDARY_BTN_CLASS}
        onClick={handleClose}
      >
        {t.close}
      </button>
      <button
        type="button"
        className={MODAL_PRIMARY_BTN_CLASS}
        onClick={handleNavigateToTracker}
      >
        <AppIcon icon={Zap} size={15} />
        <span>{t.openTracker}</span>
      </button>
    </>
  ) : (
    <>
      <button
        type="button"
        className={MODAL_SECONDARY_BTN_CLASS}
        onClick={handleClose}
        disabled={isCreating}
      >
        {t.cancel}
      </button>
      <button
        type="button"
        className={MODAL_PRIMARY_BTN_CLASS}
        onClick={handleCreate}
        disabled={isCreating}
        aria-busy={isCreating}
      >
        <AppIcon
          icon={isCreating ? Loader2 : Zap}
          size={15}
          className={isCreating ? 'animate-spin' : undefined}
        />
        <span>{isCreating ? t.creating : t.createButton}</span>
      </button>
    </>
  );

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={triggerDisabled}
        title={!hasTargetJob ? t.noJobDescription : undefined}
        className={`${MODAL_PRIMARY_BTN_CLASS} w-full sm:w-auto`}
      >
        <AppIcon icon={Zap} size={15} />
        <span>{t.buttonLabel}</span>
      </button>

      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={t.title}
        icon={Zap}
        size="3xl"
        language={language}
        closeDisabled={isCreating}
        footer={footer}
      >
        {isSuccess ? (
          <div
            role="status"
            className="flex flex-col items-center gap-3 py-6 text-center bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-status-success-subtle/75 dark:bg-emerald-950/40 text-status-success dark:text-emerald-300">
              <AppIcon icon={CheckCircle2} size={26} />
            </div>
            <h4 className="text-base font-semibold text-ink-primary dark:text-gray-100">
              {t.successTitle}
            </h4>
            <p className="max-w-md text-sm text-ink-secondary dark:text-gray-300">
              {t.successDescription}
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted dark:text-gray-400">
              <AppIcon icon={Sparkles} size={13} className="shrink-0" />
              <span>{t.nextFollowUpHint}</span>
            </p>
          </div>
        ) : (
          <div className="space-y-5 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
            <p className="text-sm text-ink-secondary dark:text-gray-300">{t.subtitle}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="quick-apply-company" className={MODAL_LABEL_CLASS}>
                  {t.companyLabel}
                </label>
                <input
                  id="quick-apply-company"
                  type="text"
                  required
                  className={MODAL_INPUT_CLASS}
                  value={input.companyName}
                  onChange={(e) => updateField('companyName', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="quick-apply-role" className={MODAL_LABEL_CLASS}>
                  {t.roleLabel}
                </label>
                <input
                  id="quick-apply-role"
                  type="text"
                  required
                  className={MODAL_INPUT_CLASS}
                  value={input.roleTitle}
                  onChange={(e) => updateField('roleTitle', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="quick-apply-location" className={MODAL_LABEL_CLASS}>
                  {t.locationLabel}
                </label>
                <input
                  id="quick-apply-location"
                  type="text"
                  className={MODAL_INPUT_CLASS}
                  value={input.location || ''}
                  onChange={(e) => updateField('location', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="quick-apply-contract" className={MODAL_LABEL_CLASS}>
                  {t.contractLabel}
                </label>
                <select
                  id="quick-apply-contract"
                  className={MODAL_INPUT_CLASS}
                  value={input.contractType || ''}
                  onChange={(e) =>
                    updateField(
                      'contractType',
                      e.target.value as QuickApplyInput['contractType']
                    )
                  }
                >
                  <option value="">{t.contractNone}</option>
                  <option value="cdi">{trackerT.contractCdi}</option>
                  <option value="freelance">{trackerT.contractFreelance}</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="quick-apply-salary" className={MODAL_LABEL_CLASS}>
                  {t.salaryLabel}
                </label>
                <input
                  id="quick-apply-salary"
                  type="text"
                  className={MODAL_INPUT_CLASS}
                  value={input.salary || ''}
                  onChange={(e) => updateField('salary', e.target.value)}
                />
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-850/75 p-3.5 space-y-3">
              <label className="inline-flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={input.createVersion}
                  onChange={(e) => updateField('createVersion', e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border-default dark:border-gray-600 accent-accent cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-medium text-ink-primary dark:text-gray-100">
                  {t.createVersionLabel}
                </span>
              </label>
              {input.createVersion && (
                <div>
                  <label htmlFor="quick-apply-version-name" className={MODAL_LABEL_CLASS}>
                    {t.versionNameLabel}
                  </label>
                  <input
                    id="quick-apply-version-name"
                    type="text"
                    className={MODAL_INPUT_CLASS}
                    value={input.versionName || ''}
                    onChange={(e) => updateField('versionName', e.target.value)}
                  />
                </div>
              )}
            </div>

            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="quick-apply-letter"
                  className="text-xs font-semibold text-ink-primary dark:text-gray-100"
                >
                  {t.letterLabel}
                </label>
                <button
                  type="button"
                  onClick={handleRegenerateLetter}
                  disabled={isGeneratingLetter}
                  className={MODAL_SECONDARY_BTN_CLASS}
                >
                  <AppIcon
                    icon={isGeneratingLetter ? Loader2 : RefreshCw}
                    size={14}
                    className={isGeneratingLetter ? 'animate-spin' : undefined}
                  />
                  <span>{t.regenerateLetter}</span>
                </button>
              </div>
              <p className="text-[11px] text-ink-muted dark:text-gray-400">
                {t.letterPreview}
              </p>
              <textarea
                id="quick-apply-letter"
                rows={8}
                className={MODAL_TEXTAREA_CLASS}
                value={letterDraft}
                onChange={(e) => setLetterDraft(e.target.value)}
              />
              {showLocalFallback && (
                <div
                  role="status"
                  className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-status-warning/40 bg-status-warning-subtle/60 dark:bg-amber-950/30 px-3 py-2 text-xs text-status-warning dark:text-amber-300"
                >
                  <AppIcon icon={AlertTriangle} size={14} className="shrink-0" />
                  <span className="flex-1 min-w-[160px]">{t.localFallbackNotice}</span>
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="btn-press inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-900 px-2.5 py-1 text-[11px] font-medium text-ink-primary dark:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
                    >
                      <AppIcon icon={Settings} size={12} />
                      <span>{appT.settings}</span>
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-ink-primary dark:text-gray-100">
                  {t.followUpPreview}
                </h4>
                <button
                  type="button"
                  onClick={handleRegenerateMessage}
                  className={MODAL_SECONDARY_BTN_CLASS}
                >
                  <AppIcon icon={RefreshCw} size={14} />
                  <span>{t.regenerateMessage}</span>
                </button>
              </div>
              <div
                aria-label={t.followUpLabel}
                className="rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/50 dark:bg-gray-850/60 p-3.5 space-y-2 text-xs text-ink-secondary dark:text-gray-200"
              >
                <p className="font-semibold text-ink-primary dark:text-gray-100">
                  {followUpMessage.subject}
                </p>
                <p className="whitespace-pre-line leading-relaxed">{followUpMessage.body}</p>
              </div>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted dark:text-gray-400">
                <AppIcon icon={Sparkles} size={12} className="shrink-0" />
                <span>{t.nextFollowUpHint}</span>
              </p>
            </section>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[var(--radius-control)] border border-status-danger/40 bg-status-danger-subtle/60 dark:bg-rose-950/40 px-3 py-2.5 text-xs font-medium text-status-danger dark:text-rose-300"
              >
                <AppIcon icon={AlertTriangle} size={14} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
