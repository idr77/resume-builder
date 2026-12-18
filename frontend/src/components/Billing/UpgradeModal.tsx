import React, { useState } from 'react';
import { Check, Crown, ExternalLink, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import type { BillingCycle, FeatureKey } from '../../types/billing';
import type { Language } from '../../types/resume';
import { apiService } from '../../utils/apiService';
import { AppIcon } from '../Common/AppIcon';
import { Modal, MODAL_PRIMARY_BTN_CLASS, MODAL_SECONDARY_BTN_CLASS } from '../Common/Modal';
import { useEntitlements } from './EntitlementsContext';
import { getTranslation } from '../../i18n/translations';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  triggeredFeature?: FeatureKey | null;
  customMessage?: string | null;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  isOpen,
  onClose,
  language,
  triggeredFeature,
  customMessage,
}) => {
  const t = getTranslation(language).billing;
  const isFrench = language === 'fr';
  const { stripeConfigured, isPro } = useEntitlements();
  const isLoggedIn = typeof window !== 'undefined' && apiService.isLoggedIn();
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('QUARTERLY');
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reasonText =
    customMessage ||
    (triggeredFeature ? t.featureReasons[triggeredFeature] : null);

  const plans: Array<{
    cycle: BillingCycle;
    label: string;
    price: string;
    period: string;
    badge?: string;
  }> = [
    {
      cycle: 'MONTHLY',
      label: t.monthly,
      price: '9,99 €',
      period: t.month,
    },
    {
      cycle: 'QUARTERLY',
      label: t.t3MonthPass,
      price: '24,99 €',
      period: t.t3Mos833Mo,
      badge: t.popular,
    },
    {
      cycle: 'YEARLY',
      label: t.yearly,
      price: '79,00 €',
      period: t.year658Mo,
      badge: '-34%',
    },
  ];

  const proBenefits = t.proBenefits;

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
          (t.unableStartStripeCheckout)
      );
      setIsRedirecting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t.upgradeResumeBuilderPro}
      icon={Crown}
      iconClassName="text-amber-600 dark:text-amber-400 shrink-0"
      size="2xl"
      language={language}
      footer={
        <>
          <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN_CLASS}>
            {t.stayFree}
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
              <span>{t.continueStripe}</span>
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
              <span>{t.signCreateAccount}</span>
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
            {t.everythingIncludedPro}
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
              {t.onlinePaymentsComingSoonDemoMode}
            </div>
            <p>
              {t.stripeCheckoutNotEnabledInstanceYet}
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
            {t.classicAtsPdfExportAlways100FreeZero}
          </span>
        </div>
      </div>
    </Modal>
  );
};
