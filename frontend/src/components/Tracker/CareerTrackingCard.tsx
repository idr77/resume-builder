import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Calendar,
  ChevronUp,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import type { CareerTrackingData, JobApplication } from '../../types/tracker';
import { useEntitlements } from '../Billing/EntitlementsContext';
import {
  buildCareerNegotiationPrompt,
  buildCareerReviewPrompt,
} from '../../utils/aiContextBuilder';
import { getCareerReviewStatus } from '../../utils/trackerHelpers';
import { apiService } from '../../utils/apiService';
import { generateAtsAdviceWithGemini } from '../../utils/geminiApiService';
import { getActiveApiKey, getSelectedLlmProvider } from '../../utils/llmApiService';
import { AppIcon } from '../Common/AppIcon';
import { ProBadge } from '../Billing/ProBadge';
import MarkdownRenderer from '../Common/MarkdownRenderer';

interface CareerTrackingCardProps {
  application: JobApplication;
  resumeData: ResumeData;
  isFrench: boolean;
  onUpdateCareerTracking: (careerTracking: CareerTrackingData) => void;
}

const EMPTY_CAREER_TRACKING: CareerTrackingData = {
  developedSkills: [],
  skillsToDevelop: [],
  achievements: '',
  salaryNegotiationNotes: '',
  nextReviewDate: '',
  aiNegotiationAdvice: '',
  goals: [],
};

const formatIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500';

const SECTION_TITLE_CLASS =
  'text-xs font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-1.5';

export const CareerTrackingCard: React.FC<CareerTrackingCardProps> = ({
  application,
  resumeData,
  isFrench,
  onUpdateCareerTracking,
}) => {
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const isProAllowed = canUseFeature('salary_estimate');

  const [localData, setLocalData] = useState<CareerTrackingData>(() => ({
    ...EMPTY_CAREER_TRACKING,
    ...(application.careerTracking || {}),
  }));

  useEffect(() => {
    // Mise à jour différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setLocalData({
        ...EMPTY_CAREER_TRACKING,
        ...(application.careerTracking || {}),
      });
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [application.id]);

  const current = localData;
  const goals = Array.isArray(current.goals) ? current.goals : [];

  const [isExpanded, setIsExpanded] = useState(false);
  const [newDevelopedSkill, setNewDevelopedSkill] = useState('');
  const [newSkillToDevelop, setNewSkillToDevelop] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [isGeneratingAdvice, setIsGeneratingAdvice] = useState(false);
  const [isGeneratingReview, setIsGeneratingReview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const updateField = <K extends keyof CareerTrackingData>(
    key: K,
    value: CareerTrackingData[K]
  ) => {
    const next: CareerTrackingData = {
      ...localData,
      [key]: value,
    };
    setLocalData(next);
    onUpdateCareerTracking(next);
  };

  const handleAddSkill = (field: 'developedSkills' | 'skillsToDevelop', rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    const existing = current[field] || [];
    if (!existing.includes(trimmed)) {
      updateField(field, [...existing, trimmed]);
    }
    if (field === 'developedSkills') setNewDevelopedSkill('');
    else setNewSkillToDevelop('');
  };

  const handleRemoveSkill = (field: 'developedSkills' | 'skillsToDevelop', skill: string) => {
    const existing = current[field] || [];
    updateField(
      field,
      existing.filter((s) => s !== skill)
    );
  };

  const handleAddGoal = (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    if (!goals.includes(trimmed)) {
      updateField('goals', [...goals, trimmed]);
    }
    setNewGoal('');
  };

  const handleRemoveGoal = (goal: string) => {
    updateField(
      'goals',
      goals.filter((g) => g !== goal)
    );
  };

  const handleScheduleNextReview = () => {
    const target = new Date();
    target.setMonth(target.getMonth() + 6);
    updateField('nextReviewDate', formatIsoDate(target));
  };

  const ensureAiAccess = (): boolean => {
    if (!isProAllowed) {
      openUpgradeModal('salary_estimate');
      return false;
    }
    const apiKey = getActiveApiKey();
    const isCloudConnected = apiService.isLoggedIn();
    if (!isCloudConnected && !apiKey) {
      setErrorMsg(
        isFrench
          ? 'Clé API IA manquante. Configurez-la dans les Paramètres ou connectez-vous au Cloud.'
          : 'Missing AI API key. Configure it in Settings or sign in to Cloud.'
      );
      return false;
    }
    return true;
  };

  const handleGenerateAdvice = async () => {
    if (!ensureAiAccess()) return;
    setIsGeneratingAdvice(true);
    setErrorMsg(null);
    try {
      const apiKey = getActiveApiKey();
      const isCloudConnected = apiService.isLoggedIn();
      const { systemPrompt, userPrompt } = buildCareerNegotiationPrompt(
        application,
        resumeData,
        isFrench ? 'fr' : 'en'
      );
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
      updateField('aiNegotiationAdvice', resultText);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        isFrench
          ? `Impossible de préparer la renégociation : ${message}`
          : `Failed to prepare renegotiation: ${message}`
      );
    } finally {
      setIsGeneratingAdvice(false);
    }
  };

  const handleGenerateCareerReview = async () => {
    if (!ensureAiAccess()) return;
    setIsGeneratingReview(true);
    setErrorMsg(null);
    try {
      const apiKey = getActiveApiKey();
      const isCloudConnected = apiService.isLoggedIn();
      const { systemPrompt, userPrompt } = buildCareerReviewPrompt(
        application,
        resumeData,
        isFrench ? 'fr' : 'en'
      );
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

      const today = formatIsoDate(new Date());
      const next: CareerTrackingData = {
        ...localData,
        aiReviewSummary: resultText,
        lastReviewDate: today,
      };
      setLocalData(next);
      onUpdateCareerTracking(next);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        isFrench
          ? `Impossible de générer le bilan de carrière : ${message}`
          : `Failed to generate career review: ${message}`
      );
    } finally {
      setIsGeneratingReview(false);
    }
  };

  const reviewStatus = getCareerReviewStatus(
    current.nextReviewDate,
    new Date(),
    isFrench ? 'fr' : 'en'
  );

  const developedSkills = current.developedSkills || [];
  const skillsToDevelop = current.skillsToDevelop || [];
  const hasContent =
    developedSkills.length > 0 ||
    skillsToDevelop.length > 0 ||
    goals.length > 0 ||
    Boolean(current.achievements?.trim()) ||
    Boolean(current.salaryNegotiationNotes?.trim()) ||
    Boolean(current.nextReviewDate?.trim()) ||
    Boolean(current.aiReviewSummary?.trim()) ||
    Boolean(current.aiNegotiationAdvice?.trim());

  const renderSkillChip = (
    field: 'developedSkills' | 'skillsToDevelop',
    skill: string,
    tone: 'emerald' | 'amber'
  ) => (
    <span
      key={skill}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${
        tone === 'emerald'
          ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
          : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200'
      }`}
    >
      <span>{skill}</span>
      <button
        type="button"
        onClick={() => handleRemoveSkill(field, skill)}
        className="hover:opacity-70 cursor-pointer"
        aria-label={`${isFrench ? 'Retirer' : 'Remove'} ${skill}`}
      >
        <AppIcon icon={X} size={11} />
      </button>
    </span>
  );

  const renderAddInput = (
    value: string,
    onChange: (value: string) => void,
    onAdd: (value: string) => void,
    placeholder: string,
    ariaLabel: string
  ) => (
    <div className="flex gap-1.5">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onAdd(value);
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`flex-1 ${INPUT_CLASS}`}
      />
      <button
        type="button"
        onClick={() => onAdd(value)}
        className="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
        aria-label={ariaLabel}
      >
        <AppIcon icon={Plus} size={13} />
      </button>
    </div>
  );

  return (
    <div
      data-testid="career-tracking-card"
      className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3.5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <AppIcon icon={Briefcase} size={16} className="text-emerald-600 dark:text-emerald-400" />
          <span className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
            {isFrench ? 'Suivi de carrière' : 'Career tracking'}
          </span>
          {!isProAllowed && <ProBadge />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reviewStatus.state !== 'none' && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                reviewStatus.state === 'overdue'
                  ? 'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60'
                  : reviewStatus.state === 'due_soon'
                  ? 'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60'
                  : 'bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 border-border-subtle dark:border-gray-700'
              }`}
            >
              <AppIcon icon={Calendar} size={11} />
              <span>{reviewStatus.label}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-gray-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
          >
            <AppIcon icon={isExpanded ? ChevronUp : Pencil} size={12} />
            <span>
              {isExpanded
                ? isFrench
                  ? 'Réduire'
                  : 'Collapse'
                : isFrench
                ? 'Modifier'
                : 'Edit'}
            </span>
          </button>
        </div>
      </div>

      {/* Review-due banner */}
      {(reviewStatus.state === 'overdue' || reviewStatus.state === 'due_soon') && (
        <div
          data-testid="career-review-due-banner"
          className={`rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
            reviewStatus.state === 'overdue'
              ? 'bg-status-danger-subtle border-rose-200 dark:border-rose-900/60 text-status-danger'
              : 'bg-status-warning-subtle border-amber-200 dark:border-amber-900/60 text-status-warning'
          }`}
        >
          <span className="font-medium">
            {isFrench
              ? 'Il est temps de faire le point sur ta carrière.'
              : 'It is time to review your career.'}
          </span>
          <button
            type="button"
            onClick={handleGenerateCareerReview}
            disabled={isGeneratingReview}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-current/30 bg-white/70 dark:bg-gray-900/60 text-current font-medium hover:bg-white dark:hover:bg-gray-900 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <AppIcon icon={Sparkles} size={12} />
            <span>{isFrench ? 'Faire le bilan' : 'Run the review'}</span>
          </button>
        </div>
      )}

      {/* Collapsed summary */}
      {!isExpanded && (
        <div className="space-y-3">
          {hasContent ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="rounded-lg border border-emerald-100 dark:border-emerald-900/50 bg-white/70 dark:bg-gray-900/50 px-3 py-2">
                <div className="text-[11px] text-gray-500 dark:text-gray-400">
                  {isFrench ? 'Compétences acquises' : 'Skills gained'}
                </div>
                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {developedSkills.length}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-100 dark:border-emerald-900/50 bg-white/70 dark:bg-gray-900/50 px-3 py-2">
                <div className="text-[11px] text-gray-500 dark:text-gray-400">
                  {isFrench ? 'Objectifs' : 'Goals'}
                </div>
                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {goals.length}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-lg border border-emerald-100 dark:border-emerald-900/50 bg-white/70 dark:bg-gray-900/50 px-3 py-2">
                <div className="text-[11px] text-gray-500 dark:text-gray-400">
                  {isFrench ? 'Prochain bilan' : 'Next review'}
                </div>
                <div className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                  {current.nextReviewDate || (isFrench ? 'Non planifié' : 'Not scheduled')}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
              {isFrench
                ? 'Note tes réussites, les compétences que tu développes et la suite que tu vises. Un bilan IA peut t’aider à y voir clair.'
                : 'Track your wins, the skills you are building and where you want to go. An AI review can help you see clearly.'}
            </p>
          )}

          {goals.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {goals.map((goal) => (
                <span
                  key={goal}
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200"
                >
                  {goal}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateCareerReview}
              disabled={isGeneratingReview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 transition-colors cursor-pointer"
            >
              <AppIcon
                icon={isGeneratingReview ? Loader2 : Sparkles}
                size={13}
                className={isGeneratingReview ? 'animate-spin' : undefined}
              />
              <span>
                {isGeneratingReview
                  ? isFrench
                    ? 'Bilan en cours...'
                    : 'Reviewing...'
                  : isFrench
                  ? 'Bilan de carrière IA'
                  : 'AI career review'}
              </span>
            </button>
            {!current.nextReviewDate && (
              <button
                type="button"
                onClick={handleScheduleNextReview}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
              >
                <AppIcon icon={Calendar} size={12} />
                <span>{isFrench ? 'Planifier dans 6 mois' : 'Schedule in 6 months'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Expanded edit mode */}
      {isExpanded && (
        <div className="space-y-4">
          {/* 1. Where I stand */}
          <div className="space-y-2">
            <div className={SECTION_TITLE_CLASS}>
              <AppIcon icon={TrendingUp} size={13} className="text-emerald-600 dark:text-emerald-400" />
              <span>{isFrench ? 'Où j’en suis' : 'Where I stand'}</span>
            </div>

            <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-300">
              {isFrench ? 'Compétences développées' : 'Developed skills'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {developedSkills.map((skill) => renderSkillChip('developedSkills', skill, 'emerald'))}
            </div>
            {renderAddInput(
              newDevelopedSkill,
              setNewDevelopedSkill,
              (value) => handleAddSkill('developedSkills', value),
              isFrench ? 'Ex : Gestion de projet agile...' : 'e.g. Agile project management...',
              isFrench ? 'Ajouter compétence développée' : 'Add developed skill'
            )}

            <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-300 pt-1">
              {isFrench ? 'Réalisations clés & impact' : 'Key achievements & impact'}
            </label>
            <textarea
              value={current.achievements || ''}
              onChange={(e) => updateField('achievements', e.target.value)}
              rows={3}
              placeholder={
                isFrench
                  ? 'Projets livrés, résultats mesurables, reconnaissances...'
                  : 'Shipped projects, measurable results, recognition...'
              }
              className={`${INPUT_CLASS} resize-y`}
            />
          </div>

          {/* 2. Where I'm going */}
          <div className="space-y-2 pt-1 border-t border-emerald-100 dark:border-emerald-900/50">
            <div className={SECTION_TITLE_CLASS}>
              <AppIcon icon={Calendar} size={13} className="text-emerald-600 dark:text-emerald-400" />
              <span>{isFrench ? 'Où je vais' : 'Where I am going'}</span>
            </div>

            <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-300">
              {isFrench ? 'Objectifs de carrière' : 'Career goals'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {goals.map((goal) => (
                <span
                  key={goal}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200"
                >
                  <span>{goal}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveGoal(goal)}
                    className="hover:opacity-70 cursor-pointer"
                    aria-label={`${isFrench ? 'Retirer' : 'Remove'} ${goal}`}
                  >
                    <AppIcon icon={X} size={11} />
                  </button>
                </span>
              ))}
            </div>
            {renderAddInput(
              newGoal,
              setNewGoal,
              handleAddGoal,
              isFrench ? 'Ex : Devenir Tech Lead d’ici 18 mois...' : 'e.g. Become Tech Lead within 18 months...',
              isFrench ? 'Ajouter objectif de carrière' : 'Add career goal'
            )}

            <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-300 pt-1">
              {isFrench ? 'Compétences à développer' : 'Skills to develop'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {skillsToDevelop.map((skill) => renderSkillChip('skillsToDevelop', skill, 'amber'))}
            </div>
            {renderAddInput(
              newSkillToDevelop,
              setNewSkillToDevelop,
              (value) => handleAddSkill('skillsToDevelop', value),
              isFrench ? 'Ex : Prise de parole en public...' : 'e.g. Public speaking...',
              isFrench ? 'Ajouter compétence à développer' : 'Add skill to develop'
            )}

            <div className="pt-1 max-w-xs">
              <label
                htmlFor="career-next-review-date"
                className="block text-[11px] font-medium text-gray-600 dark:text-gray-300"
              >
                {isFrench ? 'Prochain bilan' : 'Next review'}
              </label>
              <input
                id="career-next-review-date"
                type="date"
                value={current.nextReviewDate || ''}
                onChange={(e) => updateField('nextReviewDate', e.target.value)}
                className={`mt-1 ${INPUT_CLASS}`}
              />
              <button
                type="button"
                onClick={handleScheduleNextReview}
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
              >
                <AppIcon icon={Calendar} size={12} />
                <span>{isFrench ? 'Planifier dans 6 mois' : 'Schedule in 6 months'}</span>
              </button>
            </div>
          </div>

          {/* 3. Review & negotiation AI */}
          <div className="space-y-2 pt-1 border-t border-emerald-100 dark:border-emerald-900/50">
            <div className={SECTION_TITLE_CLASS}>
              <AppIcon icon={Sparkles} size={13} className="text-emerald-600 dark:text-emerald-400" />
              <span>{isFrench ? 'Bilan & négociation' : 'Review & negotiation'}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateCareerReview}
                disabled={isGeneratingReview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 transition-colors cursor-pointer"
              >
                <AppIcon
                  icon={isGeneratingReview ? Loader2 : Sparkles}
                  size={13}
                  className={isGeneratingReview ? 'animate-spin' : undefined}
                />
                <span>
                  {isGeneratingReview
                    ? isFrench
                      ? 'Bilan en cours...'
                      : 'Reviewing...'
                    : isFrench
                    ? 'Bilan de carrière IA'
                    : 'AI career review'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleGenerateAdvice}
                disabled={isGeneratingAdvice}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-gray-800 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <AppIcon
                  icon={isGeneratingAdvice ? Loader2 : Sparkles}
                  size={13}
                  className={isGeneratingAdvice ? 'animate-spin' : undefined}
                />
                <span>
                  {isGeneratingAdvice
                    ? isFrench
                      ? 'Préparation...'
                      : 'Preparing...'
                    : isFrench
                    ? 'Préparer la renégociation'
                    : 'Prepare renegotiation'}
                </span>
              </button>
            </div>

            <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-300 pt-1">
              {isFrench ? 'Notes & arguments de négociation' : 'Negotiation notes & arguments'}
            </label>
            <textarea
              value={current.salaryNegotiationNotes || ''}
              onChange={(e) => updateField('salaryNegotiationNotes', e.target.value)}
              rows={2}
              placeholder={
                isFrench
                  ? 'Grille, budget, avantages, retours RH...'
                  : 'Salary bands, budget, benefits, HR feedback...'
              }
              className={`${INPUT_CLASS} resize-y`}
            />

            {current.aiNegotiationAdvice && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-800 p-3 space-y-2">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {isFrench ? 'Plan de renégociation IA' : 'AI Renegotiation Plan'}
                </span>
                <div className="text-xs text-gray-800 dark:text-gray-200">
                  <MarkdownRenderer content={current.aiNegotiationAdvice} />
                </div>
              </div>
            )}

            {current.aiReviewSummary && (
              <div
                data-testid="career-ai-review-summary"
                className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-800 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {isFrench ? 'Bilan de carrière IA' : 'AI Career Review'}
                  </span>
                  {current.lastReviewDate && (
                    <span className="text-[11px] text-gray-500 dark:text-gray-400">
                      {isFrench ? 'Réalisé le ' : 'Completed on '}
                      {current.lastReviewDate}
                    </span>
                  )}
                </div>
                <div className="text-xs text-gray-800 dark:text-gray-200">
                  <MarkdownRenderer content={current.aiReviewSummary} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Latest AI review summary (always visible when present) */}
      {!isExpanded && current.aiReviewSummary && (
        <div
          data-testid="career-ai-review-summary"
          className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-800 p-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {isFrench ? 'Dernier bilan IA' : 'Latest AI review'}
            </span>
            {current.lastReviewDate && (
              <span className="text-[11px] text-gray-500 dark:text-gray-400">
                {isFrench ? 'Réalisé le ' : 'Completed on '}
                {current.lastReviewDate}
              </span>
            )}
          </div>
          <div className="text-xs text-gray-800 dark:text-gray-200">
            <MarkdownRenderer content={current.aiReviewSummary} />
          </div>
        </div>
      )}

      {current.aiNegotiationAdvice && !isExpanded && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-800 p-3 space-y-2">
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {isFrench ? 'Plan de renégociation IA' : 'AI Renegotiation Plan'}
          </span>
          <div className="text-xs text-gray-800 dark:text-gray-200">
            <MarkdownRenderer content={current.aiNegotiationAdvice} />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="text-xs text-rose-600 dark:text-rose-400" role="alert">
          {errorMsg}
        </div>
      )}
    </div>
  );
};
