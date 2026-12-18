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
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { useTemporaryFlag } from '../../utils/useAnimatedPresence';
import { createRandomId } from '../../utils/idHelpers';
import type { UiMode } from '../../utils/uiMode';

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
  const isFrench = lang === 'fr';
  const isSimpleMode = uiMode === 'simple';
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const [isExtracting, setIsExtracting] = useState(false);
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
        message: isFrench ? 'Audit ATS copié dans le presse-papiers' : 'ATS audit copied to clipboard',
      });
    } catch {
      pushToast({
        variant: 'error',
        message: isFrench ? 'Impossible de copier l’audit.' : 'Could not copy audit.',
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
        throw new Error(
          isFrench
            ? 'Clé API IA manquante. Veuillez configurer votre clé dans les paramètres ou vous connecter.'
            : 'Missing AI API Key. Please configure your key in Settings or log in.'
        );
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
        message: isFrench ? 'Audit ATS IA généré' : 'AI ATS audit generated',
        action: onNavigateWorkflow
          ? {
              label: isFrench ? 'Éditer le CV' : 'Edit CV',
              onClick: () => onNavigateWorkflow('editor'),
            }
          : undefined,
      });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('ats_advisor', err.message);
      } else {
        setAdviceError((err instanceof Error ? err.message : null) || (isFrench ? 'Une erreur est survenue.' : 'An error occurred.'));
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
        setExtractError(
          lang === 'fr'
            ? 'Clé API IA manquante. Ajoutez votre clé dans les Paramètres ou connectez-vous au Cloud.'
            : 'Missing AI API Key. Configure your key in Settings or connect to Cloud.'
        );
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
        message: isFrench
          ? `${cleanedKeywords.length} mot(s)-clé(s) extrait(s)`
          : `${cleanedKeywords.length} keyword(s) extracted`,
        description: isFrench
          ? 'Ajoutez les compétences manquantes ou consultez l’aperçu PDF.'
          : 'Add missing skills or check your PDF preview.',
        action: onNavigateWorkflow
          ? {
              label: isFrench ? 'Aperçu & Export' : 'Preview & Export',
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
        message: isFrench
          ? `Titre aligné sur « ${targetTitle} »`
          : `Job title aligned to "${targetTitle}"`,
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
      message: isFrench
        ? `Compétence « ${cleaned} » ajoutée au CV`
        : `Skill "${cleaned}" added to CV`,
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
  const resolvedAdviceError = adviceError
    ? formatPedagogicalError(adviceError, lang, 'ai')
    : null;

  const settingsAction = onOpenSettings
    ? {
        label: isFrench ? 'Ouvrir les paramètres' : 'Open Settings',
        icon: Settings,
        onClick: onOpenSettings,
      }
    : undefined;

  return (
    <div className="space-y-4">
      {/* 1. Full-width Target Job Description Input (above diagnostics) */}
      <section aria-label={isFrench ? 'Description de poste (Cible)' : 'Target Job Description'} className={`${CARD_CLASS} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <label
            htmlFor="ats-target-job-description"
            className="text-card-title font-semibold text-ink-primary dark:text-gray-100"
          >
            {isFrench ? 'Description de poste (Cible)' : 'Target Job Description'}
          </label>
          {!isSimpleMode && (
            <span className="text-caption text-ink-muted dark:text-gray-400">
              {hasJobDescription
                ? isFrench
                  ? `${data.targetJobDescription!.trim().length} caractères`
                  : `${data.targetJobDescription!.trim().length} characters`
                : isFrench
                ? 'Collez l’annonce complète pour une extraction fiable'
                : 'Paste the full job posting for accurate extraction'}
            </span>
          )}
        </div>

        <textarea
          ref={jdTextareaRef}
          id="ats-target-job-description"
          rows={6}
          className="w-full min-h-[148px] px-3.5 py-2.5 text-sm leading-relaxed bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 resize-y font-sans transition-colors"
          placeholder={
            isFrench
              ? "Collez ici l'intitulé, les missions et les compétences demandées dans l'offre d'emploi..."
              : 'Paste the job title, responsibilities, and required skills from the job posting here...'
          }
          value={data.targetJobDescription || ''}
          onChange={(e) => {
            if (extractError) setExtractError('');
            onChange({ ...data, targetJobDescription: e.target.value });
          }}
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-caption text-ink-muted dark:text-gray-400">
            {isFrench
              ? 'L’extraction IA identifie les compétences clés et déduplique les synonymes.'
              : 'AI extraction identifies core skills and deduplicates synonyms.'}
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
              {isExtracting
                ? isFrench
                  ? 'Extraction en cours...'
                  : 'Extracting...'
                : keywordsExtractedRecently
                ? isFrench
                  ? 'Mots-clés extraits'
                  : 'Keywords extracted'
                : isFrench
                ? 'Extraire des mots-clés'
                : 'Extract Keywords'}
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
            <span>
              {isFrench
                ? 'Analyse sémantique de l’offre et déduplication des compétences...'
                : 'Analyzing job description and deduplicating core skills...'}
            </span>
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

      {/* 2. ATS Match Score & Skills Breakdown */}
      <section aria-label={isFrench ? 'Score et compétences ATS' : 'ATS Score & Keywords'} className={`${CARD_CLASS} p-4 sm:p-5`}>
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
              {isFrench ? 'Score ATS' : 'Match Score'}
            </span>
          </div>

          {/* Keywords Lists */}
          <div className="flex-1 min-w-0 flex flex-col justify-center">
            {!hasKeywords ? (
              <EmptyState
                compact
                icon={FileSearch}
                lang={lang}
                title={
                  !hasJobDescription
                    ? isFrench
                      ? 'Aucune offre analysée'
                      : 'No job offer analyzed yet'
                    : isFrench
                    ? 'Prêt pour l’extraction des compétences'
                    : 'Ready to extract skills'
                }
                description={
                  !hasJobDescription
                    ? isFrench
                      ? 'Collez la description de poste ci-dessus puis lancez l’extraction pour calculer votre score ATS.'
                      : 'Paste the target job description above and run keyword extraction to calculate your ATS score.'
                    : isFrench
                    ? 'Cliquez sur « Extraire des mots-clés » ci-dessus pour comparer votre CV à l’offre.'
                    : 'Click "Extract Keywords" above to compare your CV against this job posting.'
                }
                action={
                  !hasJobDescription
                    ? {
                        label: isFrench ? 'Coller une offre' : 'Paste a job offer',
                        icon: FileSearch,
                        onClick: () => jdTextareaRef.current?.focus(),
                      }
                    : {
                        label: isFrench ? 'Extraire des mots-clés' : 'Extract Keywords',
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
                      {isFrench ? 'Compétences manquantes (cliquer pour ajouter)' : 'Missing skills (click to add)'}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 tabular-nums">
                      {result.missingKeywords.length}
                    </span>
                  </div>

                  {result.missingKeywords.length === 0 ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-status-success">
                      <AppIcon icon={CheckCircle} size={14} />
                      <span>
                        {isFrench
                          ? 'Toutes les compétences clés sont présentes dans votre CV.'
                          : 'All key skills are covered in your resume.'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {result.missingKeywords.map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleAddMissingKeyword(k)}
                          title={isFrench ? `Ajouter « ${k} » aux compétences` : `Add "${k}" to skills`}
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
                      {isFrench ? 'Compétences présentes' : 'Matched skills'}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 tabular-nums">
                      {result.foundKeywords.length}
                    </span>
                  </div>

                  {result.foundKeywords.length === 0 ? (
                    <span className="text-xs text-ink-muted dark:text-gray-400">
                      {isFrench ? 'Aucune compétence correspondante détectée pour le moment.' : 'No matched skills detected yet.'}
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
            <span>{isFrench ? 'Diagnostic ATS détaillé & Conseiller IA' : 'Detailed ATS Audit & AI Advisor'}</span>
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
                  <span>{isFrench ? 'Intitulé de Poste' : 'Job Title Match'}</span>
                </h4>

                <div className="space-y-1.5 my-2.5">
                  <div>
                    <div className="text-[11px] text-ink-muted dark:text-gray-400">
                      {isFrench ? 'Sur le CV :' : 'On Resume:'}
                    </div>
                    <div className="font-semibold text-ink-primary dark:text-gray-100">
                      {data.personalInfo.jobTitle || '-'}
                    </div>
                  </div>

                  {result.titleAnalysis.targetTitle && (
                    <div>
                      <div className="text-[11px] text-ink-muted dark:text-gray-400">
                        {isFrench ? "Sur l'offre :" : 'On Offer:'}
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
                  <span>{isFrench ? 'Adapter le titre du CV' : 'Align Job Title'}</span>
                </button>
              )}
            </div>

            {/* Contact Audit */}
            <div className={SUB_CARD_CLASS}>
              <div>
                <h4 className="font-semibold text-ink-primary dark:text-gray-100 mb-2 flex items-center gap-1.5">
                  <AppIcon icon={ShieldAlert} size={14} className="text-accent shrink-0" />
                  <span>{isFrench ? 'Audit Coordonnées' : 'Contact Audit'}</span>
                </h4>

                <div className="flex justify-between items-center my-2">
                  <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
                    {isFrench ? 'Complétude :' : 'Completeness:'}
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
                    <span>{isFrench ? 'Téléphone' : 'Phone'}</span>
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
                        {isFrench ? 'Optionnel' : 'Optional'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-ink-secondary dark:text-gray-300">
                    <span>Portfolio</span>
                    {result.contactAnalysis.hasPortfolio ? (
                      <AppIcon icon={Check} size={13} className="text-status-success" />
                    ) : (
                      <span className="text-ink-muted dark:text-gray-500">
                        {isFrench ? 'Optionnel' : 'Optional'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {result.contactAnalysis.missingCrucial.length > 0 && (
                <div className="mt-3 p-2 text-[11px] text-status-danger dark:text-rose-300 font-medium bg-status-danger-subtle/75 dark:bg-rose-950/40 rounded-[var(--radius-control)] border border-rose-200/80 dark:border-rose-800/60 flex items-center justify-center gap-1.5">
                  <AppIcon icon={AlertTriangle} size={12} className="shrink-0" />
                  <span>{isFrench ? 'Coordonnées critiques manquantes' : 'Missing critical details'}</span>
                </div>
              )}
            </div>

            {/* Action Verbs Analysis */}
            <div className={SUB_CARD_CLASS}>
              <div>
                <h4 className="font-semibold text-ink-primary dark:text-gray-100 mb-2 flex items-center gap-1.5">
                  <AppIcon icon={Sparkles} size={14} className="text-accent shrink-0" />
                  <span>{isFrench ? "Verbes d'Action" : 'Action Verbs'}</span>
                </h4>

                <div className="flex justify-between items-center my-2">
                  <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
                    {isFrench ? 'Verbes détectés :' : 'Verbs found:'}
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
                      {isFrench ? 'Aucun verbe détecté.' : 'No verbs detected.'}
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
                  <span>{isFrench ? 'Conseiller ATS Intelligent (IA)' : 'Intelligent ATS AI Advisor'}</span>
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
                        {adviceCopiedRecently
                          ? isFrench
                            ? 'Copié'
                            : 'Copied'
                          : isFrench
                          ? 'Copier'
                          : 'Copy'}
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
                      {isGeneratingAdvice
                        ? isFrench
                          ? 'Analyse en cours...'
                          : 'Analyzing...'
                        : isFrench
                        ? "Générer l'audit d'adéquation IA"
                        : 'Generate AI Match Audit'}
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
                    <span>
                      {isFrench
                        ? "Audit ATS approfondi de votre CV face à l'offre en cours..."
                        : 'Running deep ATS match audit against the target posting...'}
                    </span>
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
                  title={
                    isFrench
                      ? 'Aucun audit d’adéquation généré'
                      : 'No AI match audit generated yet'
                  }
                  description={
                    hasJobDescription
                      ? isFrench
                        ? 'Lancez l’audit IA pour obtenir des ajouts de mots-clés et des reformulations ciblées.'
                        : 'Run the AI audit to get tailored keyword additions and bullet-point rewrites.'
                      : isFrench
                      ? 'Collez d’abord la description du poste ci-dessus pour débloquer l’audit IA personnalisé.'
                      : 'Paste the target job description above first to unlock a personalized AI audit.'
                  }
                  action={
                    hasJobDescription
                      ? {
                          label: isFrench ? "Générer l'audit IA" : 'Generate AI Audit',
                          icon: Sparkles,
                          onClick: handleGenerateAiAdvice,
                        }
                      : {
                          label: isFrench ? 'Coller une offre' : 'Paste a job offer',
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
              {isFrench ? 'Lettre de Motivation (adaptée à cette offre)' : 'Cover Letter (tailored to this job)'}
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
                  <span>{isFrench ? 'Modifier' : 'Edit'}</span>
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
                  <span>{isFrench ? 'Aperçu' : 'Preview'}</span>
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
                        message: isFrench
                          ? 'Veuillez configurer votre clé API IA dans les paramètres.'
                          : 'Please configure your AI API key in Settings.',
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
                      message: isFrench ? 'Lettre de motivation générée' : 'Cover letter generated',
                      action: onNavigateWorkflow
                        ? {
                            label: isFrench ? 'Aperçu PDF' : 'PDF Preview',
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
                        message: isFrench
                          ? 'Erreur lors de la génération de la lettre.'
                          : 'Error generating cover letter.',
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
                  {isGeneratingCoverLetter
                    ? isFrench
                      ? 'Rédaction IA...'
                      : 'Drafting with AI...'
                    : coverLetterGeneratedRecently
                    ? isFrench
                      ? 'Lettre générée'
                      : 'Cover letter generated'
                    : isFrench
                    ? 'Générer avec IA'
                    : 'Generate with AI'}
                </span>
              </button>
            </div>

            {coverLetterMode === 'edit' ? (
              <textarea
                value={data.coverLetter || ''}
                onChange={(e) => onChange({ ...data, coverLetter: e.target.value })}
                rows={10}
                className="w-full px-3 py-2.5 text-sm bg-white dark:bg-gray-850 text-gray-900 dark:text-gray-100 border border-border-subtle dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:ring-2 focus:ring-accent/40 font-sans resize-y"
                placeholder={
                  isFrench
                    ? 'Votre lettre de motivation adaptée à cette offre apparaîtra ici...'
                    : 'Your cover letter tailored to this job will appear here...'
                }
              />
            ) : (
              <div className="p-3.5 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/40 dark:bg-gray-850/60 min-h-[220px]">
                {data.coverLetter ? (
                  <MarkdownRenderer content={data.coverLetter} />
                ) : (
                  <span className="text-ink-muted dark:text-gray-500 italic text-xs">
                    {isFrench ? 'Aucune lettre de motivation rédigée.' : 'No cover letter written.'}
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
