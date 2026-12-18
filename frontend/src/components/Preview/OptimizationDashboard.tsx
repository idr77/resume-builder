import { useEffect, useRef, useState } from 'react';
import type { ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import { deduplicateSynonyms } from '../../utils/atsOptimizer';
import type { OptimizationResult } from '../../utils/atsOptimizer';
import {
  extractKeywordsWithGemini,
  generateAtsAdviceWithGemini,
  generateCoverLetterWithGemini,
} from '../../utils/geminiApiService';
import {
  buildAtsAdvisorPrompt,
  buildCoverLetterPrompt,
  buildExtractKeywordsPrompt,
  cleanResumeForAiPrompt,
  resolveMatchingApplicationForJob,
} from '../../utils/aiContextBuilder';
import { apiService } from '../../utils/apiService';
import { getActiveApiKey, getSelectedLlmProvider } from '../../utils/llmApiService';
import { BillingApiError } from '../../types/billing';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  CheckCircle,
  ChevronDown,
  Copy,
  Eye,
  Link2,
  FileSearch,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import MarkdownRenderer from '../Common/MarkdownRenderer';
import { AppIcon, type WorkflowNavTab } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import { ErrorState } from '../Common/ErrorState';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import { classifyErrorPreset, formatPedagogicalError } from '../../utils/errorHelpers';
import {
  applyJobOfferImport,
  normalizeJobOfferUrl,
  resolveJobOfferImportErrorMessage,
} from '../../utils/jobOfferImport';
import { useTemporaryFlag } from '../../utils/useAnimatedPresence';
import { createRandomId } from '../../utils/idHelpers';
import { getTranslation } from '../../i18n/translations';
import type { UiMode } from '../../utils/uiMode';
import CvHealthCard from './CvHealthCard';
import QuickApplyPanel from './QuickApplyPanel';

interface Props {
  data: ResumeData;
  onChange: (data: ResumeData) => void;
  result: OptimizationResult;
  setAiKeywords: (keywords: string[]) => void;
  selectedApplication?: JobApplication | null;
  onNavigateWorkflow?: (tab: WorkflowNavTab) => void;
  onOpenSettings?: () => void;
  defaultDiagnosticOpen?: boolean;
  uiMode?: UiMode;
}

const CARD_CLASS =
  'bg-surface-card dark:bg-gray-900 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]';

const SUB_CARD_CLASS =
  'bg-surface-subtle/60 dark:bg-gray-850/75 p-3.5 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 flex flex-col justify-between transition-colors duration-[var(--duration-fast)]';

export default function OptimizationDashboard({
  data,
  onChange,
  result,
  setAiKeywords,
  selectedApplication,
  onNavigateWorkflow,
  onOpenSettings,
  defaultDiagnosticOpen = false,
  uiMode = 'advanced',
}: Props) {
  const lang = data.language;
  const t = getTranslation(lang).preview.optimization;
  const isSimpleMode = uiMode === 'simple';
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const [isExtracting, setIsExtracting] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [isImportingOffer, setIsImportingOffer] = useState(false);
  const [importError, setImportError] = useState('');
  const [extractError, setExtractError] = useState<string>('');
  const [isDiagnosticOpen, setIsDiagnosticOpen] = useState(defaultDiagnosticOpen);
  const [isCoverLetterOpen, setIsCoverLetterOpen] = useState(false);
  const [coverLetterMode, setCoverLetterMode] = useState<'edit' | 'preview'>('edit');
  const [isGeneratingCoverLetter, setIsGeneratingCoverLetter] = useState(false);
  const [coverLetterGeneratedRecently, triggerCoverLetterGeneratedRecently] = useTemporaryFlag(2200);

  // States for Premium AI ATS Advice
  const [aiAdvice, setAiAdvice] = useState<string>('');
  const [isGeneratingAdvice, setIsGeneratingAdvice] = useState(false);
  const [adviceError, setAdviceError] = useState<string>('');

  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const [keywordsExtractedRecently, triggerKeywordsExtractedRecently] = useTemporaryFlag(2200);
  const [adviceCopiedRecently, triggerAdviceCopiedRecently] = useTemporaryFlag(2000);
  const latestDataRef = useRef<ResumeData>(data);
  const jdTextareaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    latestDataRef.current = data;
  }, [data]);

  const handleCopyAdvice = async () => {
    if (!aiAdvice) return;
    try {
      await navigator.clipboard.writeText(aiAdvice);
      triggerAdviceCopiedRecently();
      pushToast({
        variant: 'success',
        message: t.auditCopied,
      });
    } catch {
      pushToast({
        variant: 'error',
        message: t.auditCopyFailed,
      });
    }
  };

  const handleGenerateAiAdvice = async () => {
    if (!canUseFeature('ats_advisor')) {
      openUpgradeModal('ats_advisor');
      return;
    }
    setAdviceError('');
    setIsGeneratingAdvice(true);
    try {
      const online = await apiService.checkHealth();
      const isCloudConnected = online && apiService.isLoggedIn();
      const apiKey = getActiveApiKey();

      if (!apiKey && !isCloudConnected) {
        throw new Error(t.missingApiKeyAdvisor);
      }

      const matchedApplication = await resolveMatchingApplicationForJob(
        data.targetJobDescription || '',
        { selectedApplication, isCloudConnected }
      );

      const { systemPrompt, userPrompt } = buildAtsAdvisorPrompt({
        resumeData: data,
        atsResult: result,
        language: lang,
        matchedApplication,
      });

      let response = '';
      if (isCloudConnected) {
        response = await apiService.proxyLlm(systemPrompt, userPrompt, getSelectedLlmProvider(), undefined, undefined, 'ATS_ADVISOR');
      } else {
        response = await generateAtsAdviceWithGemini(apiKey!, systemPrompt, userPrompt);
      }

      setAiAdvice(response);
      pushToast({
        variant: 'success',
        message: t.aiAuditGenerated,
        action: onNavigateWorkflow
          ? {
              label: t.editCv,
              onClick: () => onNavigateWorkflow('editor'),
            }
          : undefined,
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('ats_advisor', err.message);
      } else {
        setAdviceError((err instanceof Error ? err.message : null) || t.genericError);
      }
    } finally {
      setIsGeneratingAdvice(false);
    }
  };

  const handleExtractKeywords = async () => {
    setExtractError('');
    try {
      const online = await apiService.checkHealth();
      const isCloudConnected = online && apiService.isLoggedIn();
      const apiKey = getActiveApiKey();

      if (!apiKey && !isCloudConnected) {
        setExtractError(t.missingApiKeyExtract);
        return;
      }

      setIsExtracting(true);
      let keywords: string[] = [];

      if (isCloudConnected) {
        const { systemPrompt, userPrompt } = buildExtractKeywordsPrompt(
          data.targetJobDescription || '',
          lang
        );

        let response = await apiService.proxyLlm(systemPrompt, userPrompt, getSelectedLlmProvider(), undefined, undefined, 'ATS_EXTRACT');

        const startIdx = response.indexOf('[');
        const endIdx = response.lastIndexOf(']');
        if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
          const cleanJson = response.slice(startIdx, endIdx + 1);
          keywords = JSON.parse(cleanJson);
        } else {
          if (response.startsWith('```')) {
            response = response.replace(/^```json\n?|```$/g, '').trim();
          }
          keywords = JSON.parse(response);
        }
      } else {
        keywords = await extractKeywordsWithGemini(apiKey!, data.targetJobDescription || '', lang);
      }

      const cleanedKeywords = deduplicateSynonyms(keywords);
      setAiKeywords(cleanedKeywords);
      triggerKeywordsExtractedRecently();
      pushToast({
        variant: 'success',
        message: t.keywordsExtracted.replace('{count}', String(cleanedKeywords.length)),
        description: t.keywordsExtractedDesc,
        action: onNavigateWorkflow
          ? {
              label: t.previewExport,
              onClick: () => onNavigateWorkflow('preview'),
            }
          : undefined,
      });
    } catch (e: unknown) {
      console.error('Failed to extract keywords:', e);
      setExtractError((e instanceof Error ? e.message : null) || 'extract_failed');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleImportJobOffer = async () => {
    setImportError('');
    const normalizedUrl = normalizeJobOfferUrl(importUrl);
    if (!normalizedUrl) {
      setImportError(t.importFromUrlInvalid);
      return;
    }

    const online = await apiService.checkHealth();
    const isCloudConnected = online && apiService.isLoggedIn();
    if (!isCloudConnected) {
      setImportError(t.importFromUrlCloudOnly);
      return;
    }

    setIsImportingOffer(true);
    try {
      const offer = await apiService.extractJobOffer(normalizedUrl);
      const previousDescription = data.targetJobDescription || '';
      const previousTargetTitle = data.targetJobTitle || '';
      onChange(applyJobOfferImport(data, offer));
      const offerSummary = [offer.title, offer.company].filter(Boolean).join(' — ');
      pushToast({
        variant: 'success',
        message: t.importFromUrlSuccess,
        description: offerSummary || t.importFromUrlSuccessDesc,
        onUndo: () => {
          const current = latestDataRef.current;
          onChange({
            ...current,
            targetJobDescription: previousDescription,
            targetJobTitle: previousTargetTitle || undefined,
          });
        },
      });
    } catch (err: unknown) {
      setImportError(
        resolveJobOfferImportErrorMessage(err, {
          generic: t.genericError,
          emptyResult: t.importFromUrlEmpty,
          manualFallback: t.importFromUrlManualFallback,
        })
      );
    } finally {
      setIsImportingOffer(false);
    }
  };

  const alignJobTitle = () => {
    if (result.titleAnalysis && result.titleAnalysis.targetTitle) {
      const targetTitle = result.titleAnalysis.targetTitle;
      const previousJobTitle = data.personalInfo.jobTitle;
      onChange({
        ...data,
        personalInfo: {
          ...data.personalInfo,
          jobTitle: targetTitle,
        },
      });
      pushToast({
        variant: 'success',
        message: t.titleAligned.replace('{title}', targetTitle),
        onUndo: () => {
          const current = latestDataRef.current;
          onChange({
            ...current,
            personalInfo: {
              ...current.personalInfo,
              jobTitle: previousJobTitle,
            },
          });
        },
      });
    }
  };

  const handleAddMissingKeyword = (keyword: string) => {
    const cleaned = keyword.trim();
    if (!cleaned) return;

    const isDuplicate = data.skills.some((s) => s.name.toLowerCase() === cleaned.toLowerCase());
    if (isDuplicate) return;

    const newSkill = {
      id: createRandomId('sk'),
      name: cleaned,
    };

    onChange({
      ...data,
      skills: [...data.skills, newSkill],
    });
    pushToast({
      variant: 'success',
      message: t.skillAdded.replace('{skill}', cleaned),
      onUndo: () => {
        const current = latestDataRef.current;
        onChange({
          ...current,
          skills: current.skills.filter((s) => s.id !== newSkill.id),
        });
      },
    });
  };

  const hasKeywords = result.targetKeywords.length > 0;
  const hasJobDescription = Boolean(data.targetJobDescription?.trim());

  const scoreToneClass = !hasKeywords
    ? 'text-ink-muted dark:text-gray-500'
    : result.matchScore >= 75
    ? 'text-status-success'
    : result.matchScore >= 50
    ? 'text-accent'
    : 'text-status-warning';

  const scoreBarClass =
    result.matchScore >= 75
      ? 'bg-status-success'
      : result.matchScore >= 50
      ? 'bg-accent'
      : 'bg-status-warning';

  const resolvedExtractError = extractError
    ? formatPedagogicalError(extractError, lang, 'ai')
    : null;
  const resolvedImportError = importError
    ? {
        preset: classifyErrorPreset(importError, 'general'),
        title: t.importFromUrlErrorTitle,
        description: importError,
      }
    : null;
  const resolvedAdviceError = adviceError
    ? formatPedagogicalError(adviceError, lang, 'ai')
    : null;

  const settingsAction = onOpenSettings
    ? {
        label: t.openSettings,
        icon: Settings,
        onClick: onOpenSettings,
      }
    : undefined;

  return (
    <div className="space-y-4">
      {/* 1. Full-width Target Job Description Input (above diagnostics) */}
      <section aria-label={t.targetJobDescription} className={`${CARD_CLASS} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <label
            htmlFor="ats-target-job-description"
            className="text-card-title font-semibold text-ink-primary dark:text-gray-100"
          >
            {t.targetJobDescription}
          </label>
          {!isSimpleMode && (
            <span className="text-caption text-ink-muted dark:text-gray-400">
              {hasJobDescription
                ? t.charactersCount.replace('{count}', String(data.targetJobDescription!.trim().length))
                : t.pasteFullPosting}
            </span>
          )}
        </div>

        <textarea
          ref={jdTextareaRef}
          id="ats-target-job-description"
          rows={6}
          className="w-full min-h-[148px] px-3.5 py-2.5 text-sm leading-relaxed bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 resize-y font-sans transition-colors"
          placeholder={t.jdPlaceholder}
          value={data.targetJobDescription || ''}
          onChange={(e) => {
            if (extractError) setExtractError('');
            onChange({ ...data, targetJobDescription: e.target.value });
          }}
        />

        {/* Import from a URL (Cloud mode, server-side fetch) */}
        <div className="mt-3 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/50 dark:bg-gray-850/60 p-3">
          <label
            htmlFor="ats-job-offer-url"
            className="block text-xs font-semibold text-ink-secondary dark:text-gray-200 mb-1.5"
          >
            {t.importFromUrlLabel}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="ats-job-offer-url"
              type="url"
              inputMode="url"
              autoComplete="off"
              aria-describedby="ats-job-offer-url-hint"
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 font-sans transition-colors"
              placeholder={t.importFromUrlPlaceholder}
              value={importUrl}
              onChange={(e) => {
                if (importError) setImportError('');
                setImportUrl(e.target.value);
              }}
            />
            <button
              type="button"
              onClick={handleImportJobOffer}
              disabled={isImportingOffer || !importUrl.trim()}
              aria-busy={isImportingOffer}
              className="btn-press inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[var(--radius-control)] border border-accent-border dark:border-indigo-800 bg-accent-subtle/60 dark:bg-indigo-950/50 text-accent dark:text-indigo-300 hover:bg-accent-subtle dark:hover:bg-indigo-950 disabled:bg-surface-muted dark:disabled:bg-gray-800 disabled:text-ink-muted dark:disabled:text-gray-500 disabled:border-border-subtle dark:disabled:border-gray-800 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <AppIcon
                icon={isImportingOffer ? Loader2 : Link2}
                size={14}
                className={isImportingOffer ? 'animate-spin' : undefined}
              />
              <span>{isImportingOffer ? t.importingFromUrl : t.importFromUrlButton}</span>
            </button>
          </div>
          <p
            id="ats-job-offer-url-hint"
            className="mt-1.5 text-caption text-ink-muted dark:text-gray-400"
          >
            {t.importFromUrlHint}
          </p>
          {resolvedImportError && (
            <div className="mt-2">
              <ErrorState
                compact
                lang={lang}
                preset={resolvedImportError.preset}
                title={resolvedImportError.title}
                description={resolvedImportError.description}
                onDismiss={() => setImportError('')}
              />
            </div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-caption text-ink-muted dark:text-gray-400">
            {t.extractionHint}
          </p>

          <button
            type="button"
            disabled={isExtracting || !hasJobDescription}
            onClick={handleExtractKeywords}
            className={`btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-control)] shadow-2xs disabled:bg-surface-muted dark:disabled:bg-gray-800 disabled:text-ink-muted dark:disabled:text-gray-500 disabled:cursor-not-allowed cursor-pointer ${
              keywordsExtractedRecently && !isExtracting
                ? 'bg-status-success text-white'
                : 'bg-accent hover:bg-accent-hover text-accent-foreground'
            }`}
          >
            <AppIcon
              icon={isExtracting ? Loader2 : keywordsExtractedRecently ? Check : Sparkles}
              size={14}
              className={
                isExtracting
                  ? 'animate-spin'
                  : keywordsExtractedRecently
                  ? 'anim-check-pop'
                  : undefined
              }
            />
            <span>
              {isExtracting ? t.extracting : keywordsExtractedRecently ? t.keywordsExtractedShort : t.extractKeywords}
            </span>
          </button>
        </div>

        {isExtracting && (
          <div
            role="status"
            className="anim-section-enter anim-ai-shimmer mt-3 flex items-center gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-control)] border border-accent-border/70 dark:border-indigo-900/60 bg-accent-subtle/50 dark:bg-indigo-950/25 text-xs text-accent dark:text-indigo-300"
          >
            <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '300ms' }} />
            </span>
            <span>{t.analyzingJd}</span>
          </div>
        )}

        {resolvedExtractError && (
          <div className="mt-3">
            <ErrorState
              compact
              lang={lang}
              preset={resolvedExtractError.preset}
              title={resolvedExtractError.title}
              description={resolvedExtractError.description}
              onRetry={hasJobDescription ? handleExtractKeywords : undefined}
              action={resolvedExtractError.preset === 'missingApiKey' ? settingsAction : undefined}
              onDismiss={() => setExtractError('')}
            />
          </div>
        )}
      </section>

      {/* 1b. One-click application (US-F58) */}
      <div className="flex flex-col sm:flex-row sm:justify-end">
        <QuickApplyPanel
          resumeData={data}
          language={lang}
          onNavigateWorkflow={onNavigateWorkflow}
          onOpenSettings={onOpenSettings}
          pushToast={pushToast}
          onUpgradeRequested={() => openUpgradeModal(null)}
        />
      </div>

      {/* 2. ATS Match Score & Skills Breakdown */}
      <section aria-label={t.atsScoreKeywordsAria} className={`${CARD_CLASS} p-4 sm:p-5`}>
        <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-stretch">
          {/* Score Block */}
          <div className="sm:w-36 shrink-0 flex flex-col items-center justify-center p-4 rounded-[var(--radius-card)] bg-surface-subtle/80 dark:bg-gray-850 border border-border-subtle dark:border-gray-800 text-center">
            <div className={`text-3xl font-bold tabular-nums leading-none ${scoreToneClass}`}>
              {!hasKeywords ? '--%' : `${result.matchScore}%`}
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-muted dark:bg-gray-800 mt-3 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-[var(--duration-slow)] ease-[var(--ease-premium)] ${
                  hasKeywords ? scoreBarClass : 'bg-transparent'
                }`}
                style={{ width: `${hasKeywords ? result.matchScore : 0}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted dark:text-gray-400 mt-2">
              {t.matchScore}
            </span>
          </div>

          {/* Keywords Lists */}
          <div className="flex-1 min-w-0 flex flex-col justify-center">
            {!hasKeywords ? (
              <EmptyState
                compact
                icon={FileSearch}
                lang={lang}
                title={!hasJobDescription ? t.noOfferAnalyzed : t.readyToExtract}
                description={!hasJobDescription ? t.noOfferDesc : t.readyToExtractDesc}
                action={
                  !hasJobDescription
                    ? {
                        label: t.pasteJobOffer,
                        icon: FileSearch,
                        onClick: () => jdTextareaRef.current?.focus(),
                      }
                    : {
                        label: t.extractKeywords,
                        icon: Sparkles,
                        onClick: handleExtractKeywords,
                      }
                }
              />
            ) : (
              <div className="space-y-4">
                {/* Missing Keywords */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-ink-secondary dark:text-gray-200">
                      {t.missingSkills}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 tabular-nums">
                      {result.missingKeywords.length}
                    </span>
                  </div>

                  {result.missingKeywords.length === 0 ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-status-success">
                      <AppIcon icon={CheckCircle} size={14} />
                      <span>
                        {t.allSkillsCovered}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {result.missingKeywords.map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleAddMissingKeyword(k)}
                          title={t.addSkillTitle.replace('{keyword}', k)}
                          className="btn-press inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full bg-status-danger-subtle/75 hover:bg-status-danger-subtle dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-status-danger dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 cursor-pointer"
                        >
                          <span>{k}</span>
                          <AppIcon icon={Plus} size={12} className="shrink-0 opacity-80" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Found Keywords */}
                <div className="pt-3 border-t border-border-subtle dark:border-gray-800">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-ink-secondary dark:text-gray-200">
                      {t.matchedSkills}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 tabular-nums">
                      {result.foundKeywords.length}
                    </span>
                  </div>

                  {result.foundKeywords.length === 0 ? (
                    <span className="text-xs text-ink-muted dark:text-gray-400">
                      {t.noMatchedSkills}
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {result.foundKeywords.map((k) => (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full bg-status-success-subtle/75 dark:bg-emerald-950/40 text-status-success dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60"
                        >
                          <AppIcon icon={Check} size={12} className="shrink-0" />
                          <span>{k}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2b. Resume health score (US-F57) */}
      {!isSimpleMode && (
        <CvHealthCard
          resumeData={data}
          language={lang}
          onEditSection={onNavigateWorkflow ? () => onNavigateWorkflow('editor') : undefined}
        />
      )}

      {/* 3. Collapsible Detailed ATS Diagnostic & AI Advisor (Advanced Mode) */}
      {!isSimpleMode && (
      <section data-testid="ats-detailed-diagnostic" className={`${CARD_CLASS} overflow-hidden`}>
        <button
          type="button"
          aria-expanded={isDiagnosticOpen}
          onClick={() => setIsDiagnosticOpen(!isDiagnosticOpen)}
          className="w-full px-4 sm:px-5 py-3 flex items-center justify-between text-xs font-semibold text-ink-primary dark:text-gray-100 hover:bg-surface-subtle/60 dark:hover:bg-gray-850/70 transition-colors duration-[var(--duration-fast)] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <AppIcon icon={BadgeCheck} size={16} className="text-accent shrink-0" />
            <span>{t.detailedAudit}</span>
          </span>
          <AppIcon
            icon={ChevronDown}
            size={16}
            className={`text-ink-muted dark:text-gray-400 shrink-0 transition-transform duration-[var(--duration-fast)] ease-[var(--ease-premium)] ${
              isDiagnosticOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isDiagnosticOpen && (
          <div className="anim-section-enter p-4 sm:p-5 border-t border-border-subtle dark:border-gray-800 grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            {/* Title Match Analysis */}
            <div className={SUB_CARD_CLASS}>
              <div>
                <h4 className="font-semibold text-ink-primary dark:text-gray-100 mb-2 flex items-center gap-1.5">
                  <AppIcon icon={UserCheck} size={14} className="text-accent shrink-0" />
                  <span>{t.jobTitleMatch}</span>
                </h4>

                <div className="space-y-1.5 my-2.5">
                  <div>
                    <div className="text-[11px] text-ink-muted dark:text-gray-400">
                      {t.onResume}
                    </div>
                    <div className="font-semibold text-ink-primary dark:text-gray-100">
                      {data.personalInfo.jobTitle || '-'}
                    </div>
                  </div>

                  {result.titleAnalysis.targetTitle && (
                    <div>
                      <div className="text-[11px] text-ink-muted dark:text-gray-400">
                        {t.onOffer}
                      </div>
                      <div className="font-semibold text-accent">{result.titleAnalysis.targetTitle}</div>
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-1.5 p-2 bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] text-[11px] leading-relaxed text-ink-secondary dark:text-gray-300">
                  {result.titleAnalysis.match === 'exact' ? (
                    <AppIcon icon={CheckCircle} size={13} className="text-status-success shrink-0 mt-0.5" />
                  ) : result.titleAnalysis.match === 'partial' ? (
                    <AppIcon icon={AlertTriangle} size={13} className="text-status-warning shrink-0 mt-0.5" />
                  ) : (
                    <AppIcon icon={XCircle} size={13} className="text-status-danger shrink-0 mt-0.5" />
                  )}
                  <span>{result.titleAnalysis.recommendation}</span>
                </div>
              </div>

              {result.titleAnalysis.match !== 'exact' && result.titleAnalysis.targetTitle && (
                <button
                  type="button"
                  onClick={alignJobTitle}
                  className="btn-press mt-3 w-full py-1.5 px-3 inline-flex items-center justify-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] text-[11px] font-semibold cursor-pointer"
                >
                  <AppIcon icon={Zap} size={12} />
                  <span>{t.alignJobTitle}</span>
                </button>
              )}
            </div>

            {/* Contact Audit */}
            <div className={SUB_CARD_CLASS}>
              <div>
                <h4 className="font-semibold text-ink-primary dark:text-gray-100 mb-2 flex items-center gap-1.5">
                  <AppIcon icon={ShieldAlert} size={14} className="text-accent shrink-0" />
                  <span>{t.contactAudit}</span>
                </h4>

                <div className="flex justify-between items-center my-2">
                  <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
                    {t.completeness}
                  </span>
                  <span className="font-semibold text-accent tabular-nums">{result.contactAnalysis.score}/100</span>
                </div>

                <div className="w-full bg-surface-muted dark:bg-gray-800 rounded-full h-1.5 mb-3 overflow-hidden">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      result.contactAnalysis.score >= 80 ? 'bg-status-success' : 'bg-status-warning'
                    }`}
                    style={{ width: `${result.contactAnalysis.score}%` }}
                  />
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between text-ink-secondary dark:text-gray-300">
                    <span>Email</span>
                    {result.contactAnalysis.hasEmail ? (
                      <AppIcon icon={Check} size={13} className="text-status-success" />
                    ) : (
                      <AppIcon icon={XCircle} size={13} className="text-status-danger" />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-ink-secondary dark:text-gray-300">
                    <span>{t.phone}</span>
                    {result.contactAnalysis.hasPhone ? (
                      <AppIcon icon={Check} size={13} className="text-status-success" />
                    ) : (
                      <AppIcon icon={XCircle} size={13} className="text-status-danger" />
                    )}
                  </div>
                  <div className="flex items-center justify-between text-ink-secondary dark:text-gray-300">
                    <span>LinkedIn</span>
                    {result.contactAnalysis.hasLinkedIn ? (
                      <AppIcon icon={Check} size={13} className="text-status-success" />
                    ) : (
                      <span className="text-ink-muted dark:text-gray-500">
                        {t.optional}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-ink-secondary dark:text-gray-300">
                    <span>Portfolio</span>
                    {result.contactAnalysis.hasPortfolio ? (
                      <AppIcon icon={Check} size={13} className="text-status-success" />
                    ) : (
                      <span className="text-ink-muted dark:text-gray-500">
                        {t.optional}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {result.contactAnalysis.missingCrucial.length > 0 && (
                <div className="mt-3 p-2 text-[11px] text-status-danger dark:text-rose-300 font-medium bg-status-danger-subtle/75 dark:bg-rose-950/40 rounded-[var(--radius-control)] border border-rose-200/80 dark:border-rose-800/60 flex items-center justify-center gap-1.5">
                  <AppIcon icon={AlertTriangle} size={12} className="shrink-0" />
                  <span>{t.missingCriticalDetails}</span>
                </div>
              )}
            </div>

            {/* Action Verbs Analysis */}
            <div className={SUB_CARD_CLASS}>
              <div>
                <h4 className="font-semibold text-ink-primary dark:text-gray-100 mb-2 flex items-center gap-1.5">
                  <AppIcon icon={Sparkles} size={14} className="text-accent shrink-0" />
                  <span>{t.actionVerbs}</span>
                </h4>

                <div className="flex justify-between items-center my-2">
                  <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
                    {t.verbsFound}
                  </span>
                  <span className="font-semibold text-accent tabular-nums">{result.actionVerbsAnalysis.count}</span>
                </div>

                <div className="w-full bg-surface-muted dark:bg-gray-800 rounded-full h-1.5 mb-3 overflow-hidden">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      result.actionVerbsAnalysis.score >= 60 ? 'bg-status-success' : 'bg-status-warning'
                    }`}
                    style={{ width: `${result.actionVerbsAnalysis.score}%` }}
                  />
                </div>

                <div className="max-h-16 overflow-y-auto pr-1 flex flex-wrap gap-1 mb-2">
                  {result.actionVerbsAnalysis.foundVerbs.length === 0 ? (
                    <span className="text-[11px] italic text-ink-muted dark:text-gray-500">
                      {t.noVerbs}
                    </span>
                  ) : (
                    result.actionVerbsAnalysis.foundVerbs.map((v) => (
                      <span
                        key={v}
                        className="px-2 py-0.5 bg-accent-subtle text-[11px] font-medium text-accent rounded-full border border-accent-border/70"
                      >
                        {v}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="p-2 bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] text-[11px] leading-relaxed text-ink-secondary dark:text-gray-300 mt-2">
                {result.actionVerbsAnalysis.recommendations[0]}
              </div>
            </div>

            {/* AI Optimization Advisor */}
            <div className="col-span-1 md:col-span-3 bg-surface-subtle/60 dark:bg-gray-850/75 border border-border-subtle dark:border-gray-800 p-4 rounded-[var(--radius-card)] space-y-3">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <h4 className="font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2 text-xs">
                  <AppIcon icon={Sparkles} size={15} className="text-accent shrink-0" />
                  <span>{t.aiAdvisor}</span>
                </h4>

                <div className="flex items-center gap-2">
                  {aiAdvice && !isGeneratingAdvice && (
                    <button
                      type="button"
                      onClick={handleCopyAdvice}
                      className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-control)] text-xs font-medium border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-900 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
                    >
                      <AppIcon
                        icon={adviceCopiedRecently ? Check : Copy}
                        size={13}
                        className={adviceCopiedRecently ? 'text-status-success anim-check-pop' : undefined}
                      />
                      <span>
                        {adviceCopiedRecently ? t.copied : t.copy}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleGenerateAiAdvice}
                    disabled={isGeneratingAdvice || !hasJobDescription}
                    className="btn-press inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-foreground px-3.5 py-1.5 rounded-[var(--radius-control)] font-semibold text-xs shadow-2xs cursor-pointer disabled:bg-surface-muted dark:disabled:bg-gray-800 disabled:text-ink-muted dark:disabled:text-gray-500 disabled:cursor-not-allowed"
                  >
                    <AppIcon
                      icon={isGeneratingAdvice ? Loader2 : Sparkles}
                      size={13}
                      className={isGeneratingAdvice ? 'animate-spin' : undefined}
                    />
                    <span>
                      {isGeneratingAdvice ? t.analyzing : t.generateMatchAudit}
                    </span>
                    {!canUseFeature('ats_advisor') && <ProBadge className="ml-0.5" />}
                  </button>
                </div>
              </div>

              {resolvedAdviceError && (
                <ErrorState
                  compact
                  lang={lang}
                  preset={resolvedAdviceError.preset}
                  title={resolvedAdviceError.title}
                  description={resolvedAdviceError.description}
                  onRetry={hasJobDescription ? handleGenerateAiAdvice : undefined}
                  action={resolvedAdviceError.preset === 'missingApiKey' ? settingsAction : undefined}
                  onDismiss={() => setAdviceError('')}
                />
              )}

              {isGeneratingAdvice ? (
                <div
                  role="status"
                  className="anim-section-enter anim-ai-shimmer bg-surface-card dark:bg-gray-900 border border-accent-border/70 dark:border-indigo-900/60 rounded-[var(--radius-card)] p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-accent dark:text-indigo-300">
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '0ms' }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '150ms' }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '300ms' }} />
                    </span>
                    <span>{t.deepAuditRunning}</span>
                  </div>
                  <div className="space-y-2 opacity-60" aria-hidden="true">
                    <div className="h-2.5 w-3/4 rounded-full bg-surface-muted dark:bg-gray-800" />
                    <div className="h-2.5 w-full rounded-full bg-surface-muted dark:bg-gray-800" />
                    <div className="h-2.5 w-5/6 rounded-full bg-surface-muted dark:bg-gray-800" />
                  </div>
                </div>
              ) : aiAdvice ? (
                <div className="anim-section-enter bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] p-4 max-h-96 overflow-y-auto pr-2 transition-colors">
                  <MarkdownRenderer content={aiAdvice} />
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={Sparkles}
                  lang={lang}
                  title={t.noAiAudit}
                  description={hasJobDescription ? t.noAiAuditDescWithJob : t.noAiAuditDescNoJob}
                  action={
                    hasJobDescription
                      ? {
                          label: t.generateAiAudit,
                          icon: Sparkles,
                          onClick: handleGenerateAiAdvice,
                        }
                      : {
                          label: t.pasteJobOffer,
                          icon: FileSearch,
                          onClick: () => jdTextareaRef.current?.focus(),
                        }
                  }
                />
              )}
            </div>
          </div>
        )}
      </section>
      )}
      {/* Cover Letter Section (contextual to the pasted job offer) */}
      <section className={CARD_CLASS}>
        <button
          type="button"
          onClick={() => setIsCoverLetterOpen((v) => !v)}
          aria-expanded={isCoverLetterOpen}
          className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-surface-subtle/60 dark:hover:bg-gray-850/60 transition-colors rounded-[var(--radius-card)]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AppIcon icon={FileText} size={16} className="text-accent shrink-0" />
            <span className="text-sm font-semibold text-ink dark:text-gray-100">
              {t.coverLetterTailored}
            </span>
          </div>
          <AppIcon
            icon={ChevronDown}
            size={16}
            className={`text-ink-muted dark:text-gray-400 transition-transform duration-[var(--duration-fast)] ${
              isCoverLetterOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isCoverLetterOpen && (
          <div className="px-4 pb-4 pt-1 space-y-3 border-t border-border-subtle dark:border-gray-800">
            <div className="flex justify-between items-center flex-wrap gap-2 pt-2">
              <div className="inline-flex items-center p-0.5 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setCoverLetterMode('edit')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[calc(var(--radius-control)-2px)] text-xs font-medium transition-colors ${
                    coverLetterMode === 'edit'
                      ? 'bg-white dark:bg-gray-900 text-ink dark:text-gray-100 shadow-xs'
                      : 'text-ink-muted dark:text-gray-400 hover:text-ink dark:hover:text-gray-200'
                  }`}
                >
                  <AppIcon icon={Pencil} size={12} />
                  <span>{t.edit}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCoverLetterMode('preview')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[calc(var(--radius-control)-2px)] text-xs font-medium transition-colors ${
                    coverLetterMode === 'preview'
                      ? 'bg-white dark:bg-gray-900 text-ink dark:text-gray-100 shadow-xs'
                      : 'text-ink-muted dark:text-gray-400 hover:text-ink dark:hover:text-gray-200'
                  }`}
                >
                  <AppIcon icon={Eye} size={12} />
                  <span>{t.preview}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={isGeneratingCoverLetter}
                onClick={async () => {
                  if (!canUseFeature('cover_letter')) {
                    openUpgradeModal('cover_letter');
                    return;
                  }
                  try {
                    setIsGeneratingCoverLetter(true);
                    const online = await apiService.checkHealth();
                    const isCloudConnected = online && apiService.isLoggedIn();
                    const apiKey = getActiveApiKey();
                    if (!apiKey && !isCloudConnected) {
                      pushToast({
                        variant: 'warning',
                        message: t.configureApiKeyWarning,
                      });
                      return;
                    }
                    const matchedApplication = await resolveMatchingApplicationForJob(
                      data.targetJobDescription || '',
                      { selectedApplication: selectedApplication ?? undefined }
                    );
                    let letter: string;
                    if (isCloudConnected) {
                      const { systemPrompt, userPrompt } = buildCoverLetterPrompt({
                        resumeData: data,
                        jobDescription: data.targetJobDescription || '',
                        language: data.language,
                        companyName: matchedApplication?.companyName,
                        roleTitle: matchedApplication?.roleTitle,
                        skillsDossierText: matchedApplication?.skillsDossierText,
                        companyType: matchedApplication?.companyType,
                        contractType: matchedApplication?.contractType,
                        location: matchedApplication?.location,
                        applicationNotes: matchedApplication?.notes,
                        interviewSteps: matchedApplication?.interviewSteps,
                      });
                      letter = await apiService.proxyLlm(
                        systemPrompt,
                        userPrompt,
                        getSelectedLlmProvider(),
                        undefined,
                        undefined,
                        'COVER_LETTER'
                      );
                    } else {
                      letter = await generateCoverLetterWithGemini(
                        apiKey!,
                        JSON.stringify(cleanResumeForAiPrompt(data)),
                        data.targetJobDescription || '',
                        data.language,
                        matchedApplication?.companyName,
                        matchedApplication?.roleTitle,
                        matchedApplication?.skillsDossierText,
                        matchedApplication
                          ? {
                              companyType: matchedApplication.companyType,
                              contractType: matchedApplication.contractType,
                              location: matchedApplication.location,
                              applicationNotes: matchedApplication.notes,
                              interviewSteps: matchedApplication.interviewSteps,
                            }
                          : undefined
                      );
                    }
                    onChange({ ...data, coverLetter: letter });
                    triggerCoverLetterGeneratedRecently();
                    pushToast({
                      variant: 'success',
                      message: t.coverLetterGenerated,
                      action: onNavigateWorkflow
                        ? {
                            label: t.pdfPreview,
                            onClick: () => onNavigateWorkflow('preview'),
                          }
                        : undefined,
                    });
                  } catch (err: unknown) {
                    if (err instanceof BillingApiError) {
                      openUpgradeModal('cover_letter', err.message);
                    } else {
                      pushToast({
                        variant: 'error',
                        message: t.coverLetterError,
                      });
                    }
                  } finally {
                    setIsGeneratingCoverLetter(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-accent-border dark:border-indigo-800 bg-accent-subtle/60 dark:bg-indigo-950/50 text-accent dark:text-indigo-300 text-xs font-medium hover:bg-accent-subtle dark:hover:bg-indigo-950 transition-colors disabled:opacity-60"
              >
                <AppIcon
                  icon={isGeneratingCoverLetter ? Loader2 : coverLetterGeneratedRecently ? Check : Sparkles}
                  size={14}
                  className={isGeneratingCoverLetter ? 'animate-spin' : undefined}
                />
                <span>
                  {isGeneratingCoverLetter ? t.draftingWithAi : coverLetterGeneratedRecently ? t.coverLetterGeneratedShort : t.generateWithAi}
                </span>
              </button>
            </div>

            {coverLetterMode === 'edit' ? (
              <textarea
                value={data.coverLetter || ''}
                onChange={(e) => onChange({ ...data, coverLetter: e.target.value })}
                rows={10}
                className="w-full px-3 py-2.5 text-sm bg-white dark:bg-gray-850 text-gray-900 dark:text-gray-100 border border-border-subtle dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:ring-2 focus:ring-accent/40 font-sans resize-y"
                placeholder={t.coverLetterPlaceholder}
              />
            ) : (
              <div className="p-3.5 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/40 dark:bg-gray-850/60 min-h-[220px]">
                {data.coverLetter ? (
                  <MarkdownRenderer content={data.coverLetter} />
                ) : (
                  <span className="text-ink-muted dark:text-gray-500 italic text-xs">
                    {t.noCoverLetter}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={lang} />}
    </div>
  );
}
