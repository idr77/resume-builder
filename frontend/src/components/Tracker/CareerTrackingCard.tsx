import React, { useEffect, useState } from 'react';
import { Briefcase, Loader2, Plus, Sparkles, TrendingUp, X } from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import type { CareerTrackingData, JobApplication } from '../../types/tracker';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { buildCareerNegotiationPrompt } from '../../utils/aiContextBuilder';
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
};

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
    setLocalData({
      ...EMPTY_CAREER_TRACKING,
      ...(application.careerTracking || {}),
    });
  }, [application.id]);

  const current = localData;

  const [newDevelopedSkill, setNewDevelopedSkill] = useState('');
  const [newSkillToDevelop, setNewSkillToDevelop] = useState('');
  const [isGeneratingAdvice, setIsGeneratingAdvice] = useState(false);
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

  const handleGenerateNegotiationAdvice = async () => {
    if (!isProAllowed) {
      openUpgradeModal('salary_estimate');
      return;
    }

    const apiKey = getActiveApiKey();
    const isCloudConnected = apiService.isLoggedIn();
    if (!isCloudConnected && !apiKey) {
      setErrorMsg(
        isFrench
          ? 'Clé API IA manquante. Configurez-la dans les Paramètres ou connectez-vous au Cloud.'
          : 'Missing AI API key. Configure it in Settings or sign in to Cloud.'
      );
      return;
    }

    setIsGeneratingAdvice(true);
    setErrorMsg(null);
    try {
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
          ? `Impossible de générer le plan de renégociation : ${message}`
          : `Failed to generate negotiation plan: ${message}`
      );
    } finally {
      setIsGeneratingAdvice(false);
    }
  };

  return (
    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
            <AppIcon icon={TrendingUp} size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {isFrench ? 'Suivi de carrière (Poste accepté)' : 'Career Tracking (Accepted Role)'}
              </h3>
              <ProBadge />
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              {isFrench
                ? 'Compétences, réalisations et renégociation — injecté automatiquement dans vos conversations IA.'
                : 'Skills, achievements & renegotiation — automatically injected into your AI chats.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerateNegotiationAdvice}
          disabled={isGeneratingAdvice}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 transition-colors"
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
              ? 'Préparer la renégociation avec l’IA'
              : 'Prepare renegotiation with AI'}
          </span>
        </button>
      </div>

      {!isProAllowed ? (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AppIcon icon={Briefcase} size={16} className="text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
            <p className="text-xs text-gray-700 dark:text-gray-300">
              {isFrench
                ? 'Passez à Pro pour débloquer le suivi de carrière post-embauche (compétences développées, objectifs, aide à la renégociation IA) et son injection dans le Coach IA.'
                : 'Upgrade to Pro to unlock post-hire career tracking (skills developed, goals, AI salary renegotiation) and automatic AI Coach context injection.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openUpgradeModal('salary_estimate')}
            className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
          >
            {isFrench ? 'Débloquer Pro' : 'Unlock Pro'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Developed skills */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                {isFrench ? 'Compétences développées' : 'Skills developed'}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newDevelopedSkill}
                  onChange={(e) => setNewDevelopedSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSkill('developedSkills', newDevelopedSkill);
                    }
                  }}
                  placeholder={isFrench ? 'Ex: Architecture K8s, Management...' : 'Ex: K8s Architecture, Mentoring...'}
                  className="flex-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => handleAddSkill('developedSkills', newDevelopedSkill)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs"
                  aria-label={isFrench ? 'Ajouter compétence développée' : 'Add developed skill'}
                >
                  <AppIcon icon={Plus} size={13} />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {current.developedSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill('developedSkills', skill)}
                      className="hover:text-emerald-950 dark:hover:text-white"
                      aria-label={`Remove ${skill}`}
                    >
                      <AppIcon icon={X} size={11} />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Skills to develop */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                {isFrench ? 'Compétences à développer' : 'Skills to develop'}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newSkillToDevelop}
                  onChange={(e) => setNewSkillToDevelop(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSkill('skillsToDevelop', newSkillToDevelop);
                    }
                  }}
                  placeholder={isFrench ? 'Ex: Rust, FinOps, Prise de parole...' : 'Ex: Rust, FinOps, Public speaking...'}
                  className="flex-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => handleAddSkill('skillsToDevelop', newSkillToDevelop)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs"
                  aria-label={isFrench ? 'Ajouter compétence à développer' : 'Add skill to develop'}
                >
                  <AppIcon icon={Plus} size={13} />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {current.skillsToDevelop.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill('skillsToDevelop', skill)}
                      className="hover:text-amber-950 dark:hover:text-white"
                      aria-label={`Remove ${skill}`}
                    >
                      <AppIcon icon={X} size={11} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                {isFrench ? 'Réalisations clés & impact' : 'Key achievements & impact'}
              </label>
              <textarea
                rows={2}
                value={current.achievements || ''}
                onChange={(e) => updateField('achievements', e.target.value)}
                placeholder={
                  isFrench
                    ? 'Ex: Réduction de 35% des temps de build CI, mentorat de 2 juniors...'
                    : 'Ex: Reduced CI build time by 35%, mentored 2 junior devs...'
                }
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                {isFrench ? 'Prochaine échéance / bilan' : 'Next review date'}
              </label>
              <input
                type="date"
                value={current.nextReviewDate || ''}
                onChange={(e) => updateField('nextReviewDate', e.target.value)}
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
              {isFrench ? 'Notes de renégociation salariale / TJM' : 'Salary / TJM renegotiation notes'}
            </label>
            <textarea
              rows={2}
              value={current.salaryNegotiationNotes || ''}
              onChange={(e) => updateField('salaryNegotiationNotes', e.target.value)}
              placeholder={
                isFrench
                  ? 'Ex: Objectif +8% au bilan annuel, arguments marché...'
                  : 'Ex: Target +8% at annual review, market benchmarks...'
              }
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {current.aiNegotiationAdvice && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {isFrench ? 'Plan de renégociation IA' : 'AI Renegotiation Plan'}
                </span>
              </div>
              <div className="text-xs text-gray-800 dark:text-gray-200">
                <MarkdownRenderer content={current.aiNegotiationAdvice} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
