import React, { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Eye,
  EyeOff,
  FlaskConical,
  Loader2,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Users,
} from 'lucide-react';
import type {
  AdminFreemiumSettings,
  AdminUsageSummary,
  FeatureKey,
} from '../../types/billing';
import type { Language } from '../../types/resume';
import { apiService } from '../../utils/apiService';
import { AppIcon } from '../Common/AppIcon';
import {
  Modal,
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../Common/Modal';
import { AdminUsersSection } from './AdminUsersSection';
import { useEntitlements } from './EntitlementsContext';

interface AdminDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

type AdminTab = 'settings' | 'users' | 'sandbox';

const FEATURE_LABELS: Record<FeatureKey, { fr: string; en: string }> = {
  templates_premium: { fr: 'Templates Modern & Executive', en: 'Modern & Executive templates' },
  colors_premium: { fr: 'Couleurs d’accent avancées', en: 'Extended accent colors' },
  unlimited_versions: { fr: 'Versions Cloud illimitées', en: 'Unlimited Cloud versions' },
  version_locking: { fr: 'Verrouillage & branchement CV', en: 'Version locking & branching' },
  unlimited_applications: { fr: 'Candidatures illimitées', en: 'Unlimited applications' },
  global_optimize: { fr: 'Optimisation globale IA (1 clic)', en: '1-click Global AI optimization' },
  translate_cv: { fr: 'Traduction complète FR ↔ EN', en: 'Full FR ↔ EN AI translation' },
  cover_letter: { fr: 'Lettre de motivation IA & PDF', en: 'AI cover letter & PDF' },
  ats_advisor: { fr: 'Conseiller ATS IA approfondi', en: 'Deep AI ATS Advisor' },
  interview_prep: { fr: 'Préparation entretien IA (STAR)', en: 'AI Interview Prep (STAR)' },
  salary_estimate: { fr: 'Simulateur Salarial / TJM IA', en: 'AI Salary / Rate Estimator' },
  skills_dossier: { fr: 'Dossier de compétences', en: 'Master Skills Dossier' },
  onenote_export: { fr: 'Export formaté OneNote', en: 'Formatted OneNote export' },
  chat_multimodal: { fr: 'Coach IA : pièces jointes PDF/Images', en: 'AI Coach multimodal attachments' },
  advanced_ai_models: { fr: 'Modèles IA avancés (Gemini 4 Argon, GPT-4o, Claude Sonnet)', en: 'Advanced AI models (Gemini 4 Argon, GPT-4o, Claude Sonnet)' },
};

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({
  isOpen,
  onClose,
  language,
}) => {
  const isFrench = language === 'fr';
  const {
    isAdmin,
    adminSimulateFree,
    setAdminSimulateFree,
    refreshEntitlements,
    openUpgradeModal,
  } = useEntitlements();

  const [activeTab, setActiveTab] = useState<AdminTab>('settings');
  const [settings, setSettings] = useState<AdminFreemiumSettings | null>(null);
  const [summary, setSummary] = useState<AdminUsageSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAdminState = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [settingsData, summaryData] = await Promise.all([
        apiService.getAdminSettings(),
        apiService.getAdminUsageSummary(),
      ]);
      setSettings(settingsData);
      setSummary(summaryData);
    } catch (err: unknown) {
      setErrorMessage(
        (err instanceof Error ? err.message : null) ||
          (isFrench ? 'Impossible de charger la configuration admin.' : 'Failed to load admin config.')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!(isOpen && isAdmin)) return;
    // Chargement différé d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setStatusMessage(null);
      void loadAdminState();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen, isAdmin]);

  if (!isAdmin) {
    return null;
  }

  const toggleProFeature = (feature: FeatureKey) => {
    if (!settings) return;
    const exists = settings.proFeatures.includes(feature);
    const nextFeatures = exists
      ? settings.proFeatures.filter((f) => f !== feature)
      : [...settings.proFeatures, feature];
    setSettings({ ...settings, proFeatures: nextFeatures });
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated = await apiService.updateAdminSettings({
        freemiumEnabled: settings.freemiumEnabled,
        freeGlobalAiEnabled: settings.freeGlobalAiEnabled,
        freeTokenAllowance: settings.freeTokenAllowance,
        proTokenAllowance: settings.proTokenAllowance,
        globalDailyTokenCap: settings.globalDailyTokenCap,
        freeMaxVersions: settings.freeMaxVersions,
        freeMaxApplications: settings.freeMaxApplications,
        proFeatures: settings.proFeatures,
      });
      setSettings(updated);
      await refreshEntitlements();
      setStatusMessage(
        isFrench
          ? 'Réglages sauvegardés et appliqués en direct.'
          : 'Settings saved and applied live.'
      );
    } catch (err: unknown) {
      setErrorMessage(
        (err instanceof Error ? err.message : null) || (isFrench ? 'Échec de la sauvegarde.' : 'Failed to save settings.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const defaults = await apiService.resetAdminSettings();
      setSettings(defaults);
      await refreshEntitlements();
      setStatusMessage(
        isFrench
          ? 'Réglages réinitialisés depuis les valeurs par défaut (.env).'
          : 'Settings reset to .env defaults.'
      );
    } catch (err: unknown) {
      setErrorMessage(
        (err instanceof Error ? err.message : null) || (isFrench ? 'Échec de réinitialisation.' : 'Reset failed.')
      );
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof Sliders }> = [
    {
      id: 'settings',
      label: isFrench ? 'Réglages & Features Pro' : 'Settings & Pro Features',
      icon: Sliders,
    },
    {
      id: 'users',
      label: isFrench ? 'Comptes & Quotas' : 'Users & Quotas',
      icon: Users,
    },
    {
      id: 'sandbox',
      label: isFrench ? 'Mode Test & Diagnostic' : 'Test Mode & Diagnostics',
      icon: FlaskConical,
    },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isFrench ? 'Centre d’Administration Freemium' : 'Freemium Admin Control Center'}
      icon={Shield}
      iconClassName="text-accent shrink-0"
      size="3xl"
      language={language}
      footer={
        activeTab === 'settings' ? (
          <>
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={saving || loading}
              className={MODAL_SECONDARY_BTN_CLASS}
            >
              <AppIcon icon={RotateCcw} size={14} />
              <span>{isFrench ? 'Réinitialiser (.env)' : 'Reset (.env)'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={saving || loading || !settings}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              {saving ? (
                <AppIcon icon={Loader2} size={14} className="animate-spin" />
              ) : (
                <AppIcon icon={Save} size={14} />
              )}
              <span>{isFrench ? 'Appliquer en direct' : 'Apply live'}</span>
            </button>
          </>
        ) : (
          <button type="button" onClick={onClose} className={MODAL_SECONDARY_BTN_CLASS}>
            {isFrench ? 'Fermer' : 'Close'}
          </button>
        )
      }
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div
          role="tablist"
          className="flex flex-wrap gap-1 p-1 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-850 border border-border-subtle dark:border-gray-800"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-gray-900 text-accent dark:text-indigo-300 shadow-2xs ring-1 ring-border-subtle dark:ring-gray-700'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                }`}
              >
                <AppIcon icon={tab.icon} size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {statusMessage && (
          <div className="flex items-center gap-2 p-2.5 rounded-[var(--radius-control)] bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
            <AppIcon icon={Check} size={14} className="shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-2.5 rounded-[var(--radius-control)] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {errorMessage}
          </div>
        )}

        {/* TAB 1: SETTINGS & FEATURE MATRIX */}
        {activeTab === 'settings' && (
          <div className="space-y-4">
            {loading && !settings ? (
              <div className="flex items-center justify-center py-10 text-xs text-ink-muted dark:text-gray-400 gap-2">
                <AppIcon icon={Loader2} size={16} className="animate-spin" />
                <span>{isFrench ? 'Chargement...' : 'Loading...'}</span>
              </div>
            ) : settings ? (
              <>
                {/* Global Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-start justify-between gap-3 p-3.5 rounded-[var(--radius-card)] bg-surface-subtle/60 dark:bg-gray-850 border border-border-default dark:border-gray-700 cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-ink-primary dark:text-gray-100">
                        {isFrench ? 'Modèle Freemium actif' : 'Freemium enabled'}
                      </div>
                      <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-0.5">
                        {isFrench
                          ? 'Active les limites Free vs Pro sur toute l’instance.'
                          : 'Enforces Free vs Pro limits across the instance.'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.freemiumEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, freemiumEnabled: e.target.checked })
                      }
                      className="mt-1 h-4 w-4 accent-indigo-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 p-3.5 rounded-[var(--radius-card)] bg-surface-subtle/60 dark:bg-gray-850 border border-border-default dark:border-gray-700 cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-ink-primary dark:text-gray-100">
                        {isFrench ? 'IA serveur sur les comptes Free' : 'Server AI for Free accounts'}
                      </div>
                      <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-0.5">
                        {isFrench
                          ? 'Désactivez pour imposer une clé API perso aux comptes Free (0 € IA).'
                          : 'Disable to require a personal API key for Free users ($0 AI cost).'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.freeGlobalAiEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, freeGlobalAiEnabled: e.target.checked })
                      }
                      className="mt-1 h-4 w-4 accent-indigo-600 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Numeric Limits */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-[var(--radius-card)] bg-white dark:bg-gray-900 border border-border-subtle dark:border-gray-800">
                  <div>
                    <label className={MODAL_LABEL_CLASS}>
                      {isFrench ? 'Versions max (Free)' : 'Max versions (Free)'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={settings.freeMaxVersions}
                      onChange={(e) =>
                        setSettings({ ...settings, freeMaxVersions: Number(e.target.value) || 1 })
                      }
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={MODAL_LABEL_CLASS}>
                      {isFrench ? 'Candidatures max (Free)' : 'Max applications (Free)'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={settings.freeMaxApplications}
                      onChange={(e) =>
                        setSettings({ ...settings, freeMaxApplications: Number(e.target.value) || 1 })
                      }
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={MODAL_LABEL_CLASS}>
                      {isFrench ? 'Plafond IA / jour (global)' : 'Global daily AI cap'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={settings.globalDailyTokenCap}
                      onChange={(e) =>
                        setSettings({ ...settings, globalDailyTokenCap: Number(e.target.value) || 0 })
                      }
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={MODAL_LABEL_CLASS}>
                      {isFrench ? 'Tokens découverte (Free)' : 'Free discovery tokens'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={settings.freeTokenAllowance}
                      onChange={(e) =>
                        setSettings({ ...settings, freeTokenAllowance: Number(e.target.value) || 0 })
                      }
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={MODAL_LABEL_CLASS}>
                      {isFrench ? 'Tokens mensuels (Pro)' : 'Monthly tokens (Pro)'}
                    </label>
                    <input
                      type="number"
                      min={1000}
                      step={50000}
                      value={settings.proTokenAllowance}
                      onChange={(e) =>
                        setSettings({ ...settings, proTokenAllowance: Number(e.target.value) || 1000 })
                      }
                      className={MODAL_INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Feature-by-Feature Pro Matrix */}
                <div className="p-3.5 rounded-[var(--radius-card)] bg-surface-subtle/50 dark:bg-gray-850 border border-border-subtle dark:border-gray-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink-primary dark:text-gray-100">
                      {isFrench
                        ? 'Matrice des fonctionnalités (coché = réservé PRO, décoché = FREE)'
                        : 'Feature matrix (checked = PRO only, unchecked = FREE)'}
                    </span>
                    <span className="text-[11px] text-ink-muted dark:text-gray-400">
                      {settings.proFeatures.length} / {settings.allFeatures.length} Pro
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {settings.allFeatures.map((key) => {
                      const isProOnly = settings.proFeatures.includes(key);
                      const label = FEATURE_LABELS[key]?.[isFrench ? 'fr' : 'en'] || key;
                      return (
                        <label
                          key={key}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-control)] bg-white dark:bg-gray-900 border border-border-subtle dark:border-gray-800 cursor-pointer hover:border-accent/50 transition-colors"
                        >
                          <span className="text-xs text-ink-primary dark:text-gray-100 truncate">
                            {label}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                isProOnly
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              }`}
                            >
                              {isProOnly ? 'PRO' : 'FREE'}
                            </span>
                            <input
                              type="checkbox"
                              checked={isProOnly}
                              onChange={() => toggleProFeature(key)}
                              className="h-3.5 w-3.5 accent-indigo-600 cursor-pointer"
                            />
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* TAB 2: USERS & QUOTAS */}
        {activeTab === 'users' && (
          <AdminUsersSection
            language={language}
            onPlanUpdated={() => {
              refreshEntitlements();
            }}
          />
        )}

        {/* TAB 3: SANDBOX / FREE PREVIEW & DIAGNOSTICS */}
        {activeTab === 'sandbox' && (
          <div className="space-y-4">
            <div className="p-4 rounded-[var(--radius-card)] bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                    <AppIcon icon={adminSimulateFree ? EyeOff : Eye} size={16} />
                    <span>
                      {isFrench
                        ? 'Simuler un utilisateur Gratuit (Aperçu sans risque)'
                        : 'Simulate Free User (Safe Preview)'}
                    </span>
                  </div>
                  <p className="text-xs text-amber-900/80 dark:text-amber-300/80 mt-1">
                    {isFrench
                      ? 'Bascule temporairement ton interface en plan FREE pour tester tous les cadenas, limites et la modale Stripe, tout en gardant ton accès Admin pour revenir en 1 clic.'
                      : 'Temporarily switches your UI to the FREE plan to test locks, limits, and Stripe modal while keeping Admin access to exit in 1 click.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAdminSimulateFree(!adminSimulateFree);
                    onClose();
                  }}
                  className={MODAL_PRIMARY_BTN_CLASS}
                >
                  <AppIcon icon={adminSimulateFree ? Crown : Eye} size={14} />
                  <span>
                    {adminSimulateFree
                      ? isFrench
                        ? 'Revenir en Admin Pro'
                        : 'Exit Free Preview'
                      : isFrench
                        ? 'Activer l’aperçu Free'
                        : 'Enable Free Preview'}
                  </span>
                </button>
              </div>
            </div>

            <div className="p-4 rounded-[var(--radius-card)] bg-white dark:bg-gray-900 border border-border-subtle dark:border-gray-800 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-secondary dark:text-gray-300">
                {isFrench ? 'Actions de test rapide' : 'Quick Test Actions'}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    openUpgradeModal('templates_premium');
                  }}
                  className={MODAL_SECONDARY_BTN_CLASS}
                >
                  <AppIcon icon={Crown} size={14} />
                  <span>
                    {isFrench ? 'Ouvrir la modale Upgrade / Stripe' : 'Preview Upgrade / Stripe modal'}
                  </span>
                </button>
              </div>

              {summary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                  {[
                    { label: 'Freemium', ok: summary.freemiumEnabled },
                    { label: 'Stripe', ok: summary.stripeConfigured },
                    { label: 'IA Free', ok: summary.freeGlobalAiEnabled },
                    {
                      label: `Clé serveur (${summary.serverLlmProvider || 'GEMINI'})`,
                      ok: Boolean(summary.serverKeyConfigured || summary.globalGeminiKeyConfigured),
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-2.5 rounded-[var(--radius-control)] bg-surface-subtle/60 dark:bg-gray-850 border border-border-subtle dark:border-gray-800"
                    >
                      <div className="text-[11px] text-ink-muted dark:text-gray-400">{item.label}</div>
                      <div
                        className={`text-xs font-semibold mt-0.5 ${
                          item.ok
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {item.ok ? 'ON' : 'OFF'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
