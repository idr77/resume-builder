import React, { useState } from 'react';
import { Check, Crown, ExternalLink, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import type { BillingCycle, FeatureKey } from '../../types/billing';
import type { Language } from '../../types/resume';
import { apiService } from '../../utils/apiService';
import { AppIcon } from '../Common/AppIcon';
import { Modal, MODAL_PRIMARY_BTN_CLASS, MODAL_SECONDARY_BTN_CLASS } from '../Common/Modal';
import { useEntitlements } from './EntitlementsContext';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  triggeredFeature?: FeatureKey | null;
  customMessage?: string | null;
}

const FEATURE_REASON_MAP: Record<FeatureKey, { fr: string; en: string }> = {
  templates_premium: {
    fr: 'Les modèles Modern et Executive sont inclus dans ResumeBuilder Pro.',
    en: 'Modern and Executive templates are included in ResumeBuilder Pro.',
  },
  colors_premium: {
    fr: 'Les palettes d’accent avancées sont incluses dans ResumeBuilder Pro.',
    en: 'Extended accent palettes are included in ResumeBuilder Pro.',
  },
  unlimited_versions: {
    fr: 'Le plan Gratuit est limité à 2 versions Cloud. Passez à Pro pour des versions illimitées.',
    en: 'The Free plan is limited to 2 Cloud versions. Upgrade to Pro for unlimited versions.',
  },
  version_locking: {
    fr: 'Le verrouillage et branchement automatique de versions est inclus dans Pro.',
    en: 'Version locking and automatic branching is included in Pro.',
  },
  unlimited_applications: {
    fr: 'Le plan Gratuit est limité à 5 candidatures. Passez à Pro pour un suivi illimité.',
    en: 'The Free plan is limited to 5 applications. Upgrade to Pro for unlimited tracking.',
  },
  global_optimize: {
    fr: 'L’optimisation globale du CV en 1 clic par IA est réservée au plan Pro.',
    en: 'One-click full CV AI optimization is available on the Pro plan.',
  },
  translate_cv: {
    fr: 'La traduction complète du CV (FR ↔ EN) par IA est réservée au plan Pro.',
    en: 'Full AI resume translation (FR ↔ EN) is available on the Pro plan.',
  },
  cover_letter: {
    fr: 'La génération IA et l’export PDF de lettre de motivation sont inclus dans Pro.',
    en: 'AI cover letter generation and PDF export are included in Pro.',
  },
  ats_advisor: {
    fr: 'Le Conseiller ATS IA approfondi (croisé avec le Dossier de compétences) est inclus dans Pro.',
    en: 'The deep AI ATS Advisor (with Master Skills Dossier) is included in Pro.',
  },
  interview_prep: {
    fr: 'La préparation d’entretien IA (STAR stories & Q/R) est réservée au plan Pro.',
    en: 'AI interview preparation (STAR stories & Q&A) is available on the Pro plan.',
  },
  salary_estimate: {
    fr: 'Le simulateur & estimateur salarial / TJM IA est réservé au plan Pro.',
    en: 'The AI salary / daily rate estimator is available on the Pro plan.',
  },
  skills_dossier: {
    fr: 'Le Dossier de compétences intégré aux prompts IA est réservé au plan Pro.',
    en: 'The Master Skills Dossier is available on the Pro plan.',
  },
  onenote_export: {
    fr: 'L’export formaté OneNote est réservé au plan Pro.',
    en: 'Formatted OneNote export is available on the Pro plan.',
  },
  chat_multimodal: {
    fr: 'Les pièces jointes multimodales (PDF, DOCX, captures d’offres) dans le Coach IA sont incluses dans Pro.',
    en: 'Multimodal attachments (PDF, DOCX, job offer screenshots) in the AI Coach are included in Pro.',
  },
  advanced_ai_models: {
    fr: 'Les modèles IA avancés (Gemini 4 Argon, modèles personnalisés) sont réservés au plan Pro.',
    en: 'Advanced AI models (Gemini 4 Argon, custom models) are available on the Pro plan.',
  },
};

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  isOpen,
  onClose,
  language,
  triggeredFeature,
  customMessage,
}) => {
  const isFrench = language === 'fr';
  const { stripeConfigured, isPro } = useEntitlements();
  const isLoggedIn = typeof window !== 'undefined' && apiService.isLoggedIn();
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('QUARTERLY');
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reasonText =
    customMessage ||
    (triggeredFeature ? FEATURE_REASON_MAP[triggeredFeature]?.[isFrench ? 'fr' : 'en'] : null);

  const plans: Array<{
    cycle: BillingCycle;
    label: string;
    price: string;
    period: string;
    badge?: string;
  }> = [
    {
      cycle: 'MONTHLY',
      label: isFrench ? 'Mensuel' : 'Monthly',
      price: '9,99 €',
      period: isFrench ? '/ mois' : '/ month',
    },
    {
      cycle: 'QUARTERLY',
      label: isFrench ? 'Pass 3 mois' : '3-Month Pass',
      price: '24,99 €',
      period: isFrench ? '/ 3 mois (8,33 €/mois)' : '/ 3 mos (€8.33/mo)',
      badge: isFrench ? 'Populaire' : 'Popular',
    },
    {
      cycle: 'YEARLY',
      label: isFrench ? 'Annuel' : 'Yearly',
      price: '79,00 €',
      period: isFrench ? '/ an (6,58 €/mois)' : '/ year (€6.58/mo)',
      badge: '-34%',
    },
  ];

  const proBenefits = isFrench
    ? [
        'Templates Modern & Executive + 5 palettes d’accent',
        'Versions de CV & candidatures Cloud illimitées',
        '500 000 jetons IA / mois (renouvelés automatiquement)',
        'Optimisation Globale 1 clic, Traduction FR ↔ EN & Lettre PDF',
        'Prépa entretien IA (STAR), Simulateur Salarial/TJM & Conseiller ATS',
        'Coach Carrière IA multimodal (PDF, DOCX, captures d’offres) + Gemini 4 Argon',
      ]
    : [
        'Modern & Executive templates + 5 accent palettes',
        'Unlimited Cloud CV versions & job applications',
        '500,000 AI tokens / month (auto-renewed)',
        '1-click Global Optimization, FR ↔ EN Translation & Cover Letter PDF',
        'AI Interview Prep (STAR), Salary/Rate Estimator & AI ATS Advisor',
        'Multimodal AI Career Coach (PDF, DOCX, screenshots) + Gemini 4 Argon',
      ];

  const handleSubscribe = async () => {
    setErrorMsg(null);
    setIsRedirecting(true);
    try {
      const { url } = await apiService.createCheckoutSession(selectedCycle);
      if (url) {
        window.location.href = url;
      }
    } catch (err: unknown) {
      setErrorMsg(
        (err instanceof Error ? err.message : null) ||
          (isFrench
            ? 'Impossible de démarrer le paiement Stripe.'
            : 'Unable to start Stripe checkout.')
      );
      setIsRedirecting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isFrench ? 'Passer à ResumeBuilder Pro' : 'Upgrade to ResumeBuilder Pro'}
      icon={Crown}
      iconClassName="text-amber-600 dark:text-amber-400 shrink-0"
      size="2xl"
      language={language}
      footer={
        <>
          <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN_CLASS}>
            {isFrench ? 'Rester en Gratuit' : 'Stay on Free'}
          </button>
          {!isPro && stripeConfigured && isLoggedIn && (
            <button
              type="button"
              onClick={handleSubscribe}
              disabled={isRedirecting}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              {isRedirecting ? (
                <AppIcon icon={Loader2} size={15} className="animate-spin" />
              ) : (
                <AppIcon icon={ExternalLink} size={15} />
              )}
              <span>{isFrench ? 'Continuer vers Stripe' : 'Continue to Stripe'}</span>
            </button>
          )}
          {!isPro && !isLoggedIn && (
            <button
              type="button"
              onClick={() => {
                onClose();
                window.dispatchEvent(new Event('ats_open_cloud_login'));
              }}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              <AppIcon icon={Crown} size={15} />
              <span>{isFrench ? 'Se connecter / Créer un compte' : 'Sign in / Create account'}</span>
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {reasonText && (
          <div className="flex items-start gap-2.5 p-3 rounded-[var(--radius-control)] bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-xs sm:text-sm">
            <AppIcon icon={Sparkles} size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>{reasonText}</span>
          </div>
        )}

        {/* Billing Cycle Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {plans.map((plan) => {
            const active = selectedCycle === plan.cycle;
            return (
              <button
                key={plan.cycle}
                type="button"
                onClick={() => setSelectedCycle(plan.cycle)}
                className={`relative text-left p-3.5 rounded-[var(--radius-card)] border transition-colors cursor-pointer ${
                  active
                    ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/50 ring-1 ring-accent'
                    : 'border-border-default dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-surface-subtle dark:hover:bg-gray-850'
                }`}
              >
                {plan.badge && (
                  <span className="absolute -top-2 right-2.5 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-accent text-accent-foreground">
                    {plan.badge}
                  </span>
                )}
                <div className="text-xs font-medium text-ink-secondary dark:text-gray-300">
                  {plan.label}
                </div>
                <div className="mt-1 text-lg font-bold text-ink-primary dark:text-gray-100">
                  {plan.price}
                </div>
                <div className="text-[11px] text-ink-muted dark:text-gray-400">{plan.period}</div>
              </button>
            );
          })}
        </div>

        {/* Pro Benefits */}
        <div className="p-4 rounded-[var(--radius-card)] bg-surface-subtle/60 dark:bg-gray-850 border border-border-subtle dark:border-gray-800 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-secondary dark:text-gray-300">
            {isFrench ? 'Tout ce qui est inclus dans Pro' : 'Everything included in Pro'}
          </div>
          <ul className="space-y-2">
            {proBenefits.map((benefit, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-ink-primary dark:text-gray-100">
                <AppIcon icon={Check} size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>

        {!stripeConfigured && !isPro && (
          <div className="p-3.5 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-850 border border-border-default dark:border-gray-700 text-xs text-ink-secondary dark:text-gray-300 space-y-1">
            <div className="font-semibold text-ink-primary dark:text-gray-100">
              {isFrench
                ? 'Paiement en ligne bientôt disponible (mode démonstration)'
                : 'Online payments coming soon (demo mode)'}
            </div>
            <p>
              {isFrench
                ? 'Le paiement Stripe n’est pas encore activé sur cette instance. L’administrateur peut toutefois activer un accès Pro offert depuis son espace Admin.'
                : 'Stripe checkout is not enabled on this instance yet. An administrator can still grant complimentary Pro access from the Admin panel.'}
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-[var(--radius-control)] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-ink-muted dark:text-gray-400">
          <AppIcon icon={ShieldCheck} size={14} className="shrink-0" />
          <span>
            {isFrench
              ? 'Export PDF ATS Classic toujours 100 % gratuit et sans filigrane. Résiliation en 1 clic.'
              : 'Classic ATS PDF export always 100% free with zero watermarks. Cancel in 1 click.'}
          </span>
        </div>
      </div>
    </Modal>
  );
};
