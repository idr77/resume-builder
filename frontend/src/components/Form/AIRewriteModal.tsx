import { useState } from 'react';
import {
  Check,
  Code2,
  Loader2,
  Minimize2,
  RefreshCw,
  Sparkles,
  Target,
  Users,
  X,
} from 'lucide-react';
import type { Language } from '../../types/resume';
import { rewriteExperienceWithGemini, rewriteSkillsWithGemini } from '../../utils/geminiApiService';
import { getActiveApiKey } from '../../utils/llmApiService';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { AppIcon } from '../Common/AppIcon';
import { ErrorState } from '../Common/ErrorState';
import {
  Modal,
  MODAL_ACCENT_SUBTLE_BTN_CLASS,
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
  MODAL_TEXTAREA_CLASS,
} from '../Common/Modal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  originalText: string;
  missingKeywords: string[];
  language: Language;
  onApply: (newText: string) => void;
  mode?: 'experience' | 'skills';
  jobTitle?: string;
  targetJobDescription?: string;
  experienceContext?: { role?: string; company?: string };
}

export default function AIRewriteModal({
  isOpen,
  onClose,
  originalText,
  missingKeywords,
  language,
  onApply,
  mode = 'experience',
  jobTitle,
  targetJobDescription,
  experienceContext,
}: Props) {
  const [tone, setTone] = useState<string>('Professional');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [proposedText, setProposedText] = useState('');
  const [customDirectives, setCustomDirectives] = useState('');

  const handleRewrite = async () => {
    setError('');
    setLoading(true);
    try {
      const apiKey = getActiveApiKey();
      if (!apiKey) throw new Error('Missing API Key. Please add it in Settings.');

      let newText = '';
      if (mode === 'skills') {
        newText = await rewriteSkillsWithGemini(
          apiKey,
          originalText,
          missingKeywords,
          language,
          customDirectives,
          { jobTitle, targetJobDescription }
        );
      } else {
        newText = await rewriteExperienceWithGemini(
          apiKey,
          originalText,
          missingKeywords,
          tone,
          language,
          customDirectives,
          {
            jobTitle,
            targetJobDescription,
            role: experienceContext?.role,
            company: experienceContext?.company,
          }
        );
      }
      setProposedText(newText);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : null) || 'An error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const isFrench = language === 'fr';

  // Quick directives presets based on mode
  const presets = mode === 'experience'
    ? [
        {
          icon: Target,
          label: isFrench ? 'Résultats / KPI' : 'Results / KPI',
          value: isFrench
            ? 'Insister sur les réalisations chiffrées et les résultats mesurables (KPIs).'
            : 'Emphasize measurable results and key performance metrics (KPIs).',
        },
        {
          icon: Minimize2,
          label: isFrench ? 'Plus court' : 'Shorter',
          value: isFrench
            ? 'Rendre la description extrêmement concise et percutante.'
            : 'Make the description extremely concise and punchy.',
        },
        {
          icon: Code2,
          label: isFrench ? 'Plus technique' : 'More technical',
          value: isFrench
            ? "Mettre en avant les aspects techniques, l'architecture et les technologies clés."
            : 'Highlight technical architecture and core technologies.',
        },
        {
          icon: RefreshCw,
          label: isFrench ? 'Reconversion' : 'Transferable skills',
          value: isFrench
            ? 'Mettre en avant les compétences transférables adaptées à un changement de poste.'
            : 'Highlight transferable skills adapted for a career transition.',
        },
      ]
    : [
        {
          icon: Code2,
          label: isFrench ? 'Hard Skills' : 'Hard Skills',
          value: isFrench ? 'Prioriser les compétences techniques dures.' : 'Prioritize core technical hard skills.',
        },
        {
          icon: Users,
          label: isFrench ? 'Soft Skills' : 'Soft Skills',
          value: isFrench
            ? 'Inclure des compétences humaines (leadership, communication).'
            : 'Include interpersonal and soft skills (leadership, communication).',
        },
      ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isFrench ? 'Réécriture avec IA' : 'AI Rewrite'}
      icon={Sparkles}
      size="4xl"
      language={language}
      footerAlign="between"
      footer={
        <>
          <button
            type="button"
            onClick={handleRewrite}
            disabled={loading}
            className={proposedText ? MODAL_ACCENT_SUBTLE_BTN_CLASS : MODAL_PRIMARY_BTN_CLASS}
          >
            {loading ? (
              <>
                <AppIcon icon={Loader2} size={15} className="animate-spin" />
                <span>{isFrench ? 'Génération...' : 'Generating...'}</span>
              </>
            ) : (
              <>
                <AppIcon icon={Sparkles} size={15} />
                <span>{isFrench ? 'Générer la réécriture' : 'Generate Rewrite'}</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2.5 ml-auto">
            <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN_CLASS}>
              {isFrench ? 'Annuler' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(proposedText);
                onClose();
              }}
              disabled={!proposedText || loading}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              <AppIcon icon={Check} size={15} />
              <span>{isFrench ? 'Appliquer au CV' : 'Apply to Resume'}</span>
            </button>
          </div>
        </>
      }
    >
      {/* Context */}
      <div className="mb-4 p-3.5 bg-accent-subtle/50 dark:bg-indigo-950/25 border border-accent-border/80 dark:border-indigo-900/50 rounded-[var(--radius-card)]">
        <div className="text-xs font-semibold text-accent dark:text-indigo-300 mb-1">
          {isFrench ? 'Contexte' : 'Context'}
        </div>
        <p className="text-[11px] text-ink-secondary dark:text-gray-300 mb-2">
          {isFrench
            ? "L'IA tentera d'intégrer naturellement les mots-clés manquants suivants extraits de votre description de poste (s'ils sont pertinents) :"
            : 'The AI will attempt to weave in the following missing keywords from your target Job Description naturally (if relevant):'}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {missingKeywords.length === 0 ? (
            <span className="text-[11px] italic text-ink-muted dark:text-gray-400">
              {isFrench ? 'Aucun mot-clé manquant détecté.' : 'None detected.'}
            </span>
          ) : (
            missingKeywords.map((k) => (
              <span
                key={k}
                className="px-2 py-0.5 text-[10px] font-medium bg-surface-card dark:bg-gray-900 text-accent dark:text-indigo-300 border border-accent-border dark:border-indigo-800/80 rounded-full"
              >
                {k}
              </span>
            ))
          )}
        </div>
      </div>

      {/* Tone */}
      {mode === 'experience' && (
        <div className="mb-4">
          <label className={MODAL_LABEL_CLASS}>
            {isFrench ? 'Sélectionner le ton' : 'Select Tone'}
          </label>
          <div className="flex flex-wrap gap-2">
            {['Professional', 'Dynamic', 'Executive'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTone(t)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                  tone === t
                    ? 'bg-accent text-accent-foreground border-accent shadow-[var(--shadow-card)]'
                    : 'bg-surface-card dark:bg-gray-950 text-ink-secondary dark:text-gray-300 border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Copilot Directives */}
      <div className="mb-5">
        <label className={MODAL_LABEL_CLASS}>
          {isFrench
            ? 'Copilote IA : Vos consignes particulières (Optionnel)'
            : 'AI Copilot: Your Custom Directives (Optional)'}
        </label>
        <input
          type="text"
          value={customDirectives}
          onChange={(e) => setCustomDirectives(e.target.value)}
          placeholder={
            isFrench
              ? "Ex: Mettre en valeur la méthodologie agile et l'architecture cloud..."
              : 'e.g. Highlight agile methodology and cloud architecture...'
          }
          className={`${MODAL_INPUT_CLASS} mb-2`}
        />
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setCustomDirectives(p.value)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-control)] text-[11px] font-medium border transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                customDirectives === p.value
                  ? 'bg-accent-subtle dark:bg-indigo-950/50 border-accent-border dark:border-indigo-800 text-accent dark:text-indigo-300'
                  : 'bg-surface-subtle/70 dark:bg-gray-850 hover:bg-surface-subtle dark:hover:bg-gray-800 border-border-subtle dark:border-gray-700 text-ink-secondary dark:text-gray-300'
              }`}
            >
              <AppIcon icon={p.icon} size={12} />
              <span>{p.label}</span>
            </button>
          ))}
          {customDirectives && (
            <button
              type="button"
              onClick={() => setCustomDirectives('')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-control)] text-[11px] font-semibold bg-status-danger-subtle/70 dark:bg-rose-950/30 text-status-danger dark:text-rose-300 hover:bg-status-danger-subtle dark:hover:bg-rose-950/50 border border-status-danger/30 dark:border-rose-900/60 transition-colors cursor-pointer"
            >
              <AppIcon icon={X} size={12} />
              <span>{isFrench ? 'Effacer' : 'Clear'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Original vs Proposed */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
        <div>
          <h4 className={MODAL_LABEL_CLASS}>{isFrench ? 'Texte original' : 'Original Text'}</h4>
          <textarea
            value={originalText}
            disabled
            className="w-full h-36 sm:h-44 p-3 text-xs bg-surface-subtle/60 dark:bg-gray-950/70 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 resize-none font-mono leading-relaxed"
          />
        </div>
        <div>
          <h4 className="block text-xs font-semibold text-accent dark:text-indigo-400 mb-1.5">
            {proposedText ? (isFrench ? 'Proposition IA' : 'AI Proposal') : (isFrench ? 'Prêt à réécrire' : 'Ready to Rewrite')}
          </h4>
          {loading ? (
            <div className="w-full h-36 sm:h-44 flex flex-col items-center justify-center gap-2 border border-accent-border/70 dark:border-indigo-900/50 rounded-[var(--radius-control)] bg-accent-subtle/30 dark:bg-indigo-950/20">
              <AppIcon icon={Loader2} size={18} className="text-accent animate-spin" />
              <span className="text-xs font-medium text-accent dark:text-indigo-300">
                {isFrench ? 'Génération en cours...' : 'Generating...'}
              </span>
            </div>
          ) : (
            <textarea
              value={proposedText}
              onChange={(e) => setProposedText(e.target.value)}
              className={`${MODAL_TEXTAREA_CLASS} h-36 sm:h-44 p-3 text-xs font-mono border-accent-border dark:border-indigo-900/60`}
              placeholder={
                isFrench
                  ? "Cliquez sur 'Générer la réécriture' ci-dessous pour lancer l'IA."
                  : "Click 'Generate Rewrite' below to query the AI."
              }
            />
          )}
        </div>
      </div>

      {error && (() => {
        const resolved = formatPedagogicalError(error, language, 'ai');
        return (
          <div className="mt-4">
            <ErrorState
              compact
              lang={language}
              preset={resolved.preset}
              title={resolved.title}
              description={resolved.description}
              onRetry={resolved.preset !== 'missingApiKey' ? handleRewrite : undefined}
              onDismiss={() => setError('')}
            />
          </div>
        );
      })()}
      <p className="mt-4 text-[11px] text-ink-muted dark:text-gray-400">
        {isFrench
          ? 'Avis de non-responsabilité : Veuillez vérifier que le texte réécrit reflète fidèlement vos véritables réalisations professionnelles.'
          : 'Disclaimer: Please verify that the rewritten text accurately reflects your actual professional achievements.'}
      </p>
    </Modal>
  );
}
