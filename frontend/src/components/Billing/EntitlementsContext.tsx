import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_FREE_GUEST_ENTITLEMENTS,
  DEFAULT_OFFLINE_ENTITLEMENTS,
  type AdminFreemiumSettings,
  type EntitlementsResponse,
  type FeatureKey,
} from '../../types/billing';
import { apiService } from '../../utils/apiService';

interface EntitlementsContextValue {
  entitlements: EntitlementsResponse;
  isLoading: boolean;
  isPro: boolean;
  isAdmin: boolean;
  freemiumEnabled: boolean;
  stripeConfigured: boolean;
  adminSimulateFree: boolean;
  setAdminSimulateFree: (enabled: boolean) => void;
  canUseFeature: (feature: FeatureKey) => boolean;
  canUseTemplate: (template: string) => boolean;
  canUseColor: (color: string) => boolean;
  canUseModel: (model: string) => boolean;
  refreshEntitlements: () => Promise<void>;
  upgradeModalOpen: boolean;
  upgradeModalFeature: FeatureKey | null;
  upgradeModalMessage: string | null;
  openUpgradeModal: (feature?: FeatureKey | null, customMessage?: string | null) => void;
  closeUpgradeModal: () => void;
}

const EntitlementsContext = createContext<EntitlementsContextValue | null>(null);

export const EntitlementsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [rawEntitlements, setRawEntitlements] = useState<EntitlementsResponse>(DEFAULT_OFFLINE_ENTITLEMENTS);
  const [adminLiveSettings, setAdminLiveSettings] = useState<AdminFreemiumSettings | null>(null);
  const [adminSimulateFree, setAdminSimulateFreeState] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeModalFeature, setUpgradeModalFeature] = useState<FeatureKey | null>(null);
  const [upgradeModalMessage, setUpgradeModalMessage] = useState<string | null>(null);

  const refreshEntitlements = useCallback(async () => {
    if (!apiService.isLoggedIn()) {
      setAdminSimulateFreeState(false);
      const online = await apiService.checkHealth();
      if (online && apiService.isServerFreemiumEnabled()) {
        setRawEntitlements({
          ...DEFAULT_FREE_GUEST_ENTITLEMENTS,
          stripeConfigured: apiService.isServerStripeConfigured(),
        });
      } else {
        setRawEntitlements(DEFAULT_OFFLINE_ENTITLEMENTS);
      }
      return;
    }
    setIsLoading(true);
    try {
      const data = await apiService.getEntitlements();
      setRawEntitlements(data);
      if (data.admin) {
        try {
          const live = await apiService.getAdminSettings();
          setAdminLiveSettings(live);
        } catch {
          // Keep default simulated free config if settings call fails
        }
      } else {
        setAdminSimulateFreeState(false);
        setAdminLiveSettings(null);
      }
    } catch {
      setRawEntitlements(DEFAULT_OFFLINE_ENTITLEMENTS);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Chargement initial différé d'un tick (évite les rendus en cascade dans l'effet).
    const timer = window.setTimeout(() => {
      void refreshEntitlements();
    }, 0);
    const handleAuthChange = () => {
      void refreshEntitlements();
    };
    window.addEventListener('ats_auth_changed', handleAuthChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('ats_auth_changed', handleAuthChange);
    };
  }, [refreshEntitlements]);

  const setAdminSimulateFree = useCallback(
    (enabled: boolean) => {
      if (!rawEntitlements.admin) {
        setAdminSimulateFreeState(false);
        return;
      }
      setAdminSimulateFreeState(enabled);
    },
    [rawEntitlements.admin]
  );

  // When an Admin enables "Simulate Free", project a Free-tier view synced with live Admin settings
  const entitlements = useMemo<EntitlementsResponse>(() => {
    if (adminSimulateFree && rawEntitlements.admin) {
      const proSet = new Set<string>(
        adminLiveSettings
          ? adminLiveSettings.proFeatures
          : Object.keys(DEFAULT_FREE_GUEST_ENTITLEMENTS.features)
      );
      const isFreemiumOn = adminLiveSettings ? adminLiveSettings.freemiumEnabled : true;
      const features: Record<string, boolean> = {};
      for (const key of Object.keys(DEFAULT_FREE_GUEST_ENTITLEMENTS.features)) {
        features[key] = !isFreemiumOn || !proSet.has(key);
      }
      const templatesUnlocked = Boolean(features.templates_premium);
      const colorsUnlocked = Boolean(features.colors_premium);
      const modelsUnlocked = Boolean(features.advanced_ai_models);
      const versionsUnlimited = Boolean(features.unlimited_versions);
      const appsUnlimited = Boolean(features.unlimited_applications);
      const freeAllowance = adminLiveSettings?.freeTokenAllowance ?? 30000;

      return {
        ...DEFAULT_FREE_GUEST_ENTITLEMENTS,
        admin: true,
        freemiumEnabled: isFreemiumOn,
        effectivePro: !isFreemiumOn,
        stripeConfigured: rawEntitlements.stripeConfigured,
        freeGlobalAiEnabled: adminLiveSettings?.freeGlobalAiEnabled ?? rawEntitlements.freeGlobalAiEnabled,
        tokenBalance: Math.min(rawEntitlements.tokenBalance, freeAllowance),
        monthlyTokenLimit: freeAllowance,
        maxVersions: versionsUnlimited ? -1 : (adminLiveSettings?.freeMaxVersions ?? 2),
        maxApplications: appsUnlimited ? -1 : (adminLiveSettings?.freeMaxApplications ?? 5),
        allowedTemplates: templatesUnlocked ? ['classic', 'modern', 'executive'] : ['classic'],
        allowedColors: colorsUnlocked ? ['slate', 'navy', 'emerald', 'indigo', 'burgundy'] : ['slate', 'navy'],
        allowedModels: modelsUnlocked
          ? [
              'gemini-3.5-flash-lite',
              'gemini-4-hydrogen',
              'gemini-4-argon',
              'gpt-4o-mini',
              'gpt-4o',
              'claude-haiku-4-5',
              'claude-sonnet-4-5',
              'llama-3.3-70b-versatile',
              'llama-3.1-8b-instant',
            ]
          : [
              'gemini-3.5-flash-lite',
              'gemini-4-hydrogen',
              'gpt-4o-mini',
              'claude-haiku-4-5',
              'llama-3.3-70b-versatile',
              'llama-3.1-8b-instant',
            ],
        features,
      };
    }
    return rawEntitlements;
  }, [adminSimulateFree, rawEntitlements, adminLiveSettings]);

  const openUpgradeModal = useCallback((feature: FeatureKey | null = null, customMessage: string | null = null) => {
    setUpgradeModalFeature(feature);
    setUpgradeModalMessage(customMessage);
    setUpgradeModalOpen(true);
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModalOpen(false);
    setUpgradeModalFeature(null);
    setUpgradeModalMessage(null);
  }, []);

  const canUseFeature = useCallback(
    (feature: FeatureKey): boolean => {
      if (!entitlements.freemiumEnabled || entitlements.effectivePro) {
        return true;
      }
      return Boolean(entitlements.features[feature]);
    },
    [entitlements]
  );

  const canUseTemplate = useCallback(
    (template: string): boolean => {
      if (!entitlements.freemiumEnabled || entitlements.effectivePro) {
        return true;
      }
      return entitlements.allowedTemplates.includes(template);
    },
    [entitlements]
  );

  const canUseColor = useCallback(
    (color: string): boolean => {
      if (!entitlements.freemiumEnabled || entitlements.effectivePro) {
        return true;
      }
      return entitlements.allowedColors.includes(color);
    },
    [entitlements]
  );

  const canUseModel = useCallback(
    (model: string): boolean => {
      if (!entitlements.freemiumEnabled || entitlements.effectivePro) {
        return true;
      }
      return entitlements.allowedModels.some((m) => m.toLowerCase() === model.toLowerCase());
    },
    [entitlements]
  );

  const value = useMemo<EntitlementsContextValue>(
    () => ({
      entitlements,
      isLoading,
      isPro: entitlements.effectivePro,
      isAdmin: entitlements.admin,
      freemiumEnabled: entitlements.freemiumEnabled,
      stripeConfigured: entitlements.stripeConfigured,
      adminSimulateFree: adminSimulateFree && rawEntitlements.admin,
      setAdminSimulateFree,
      canUseFeature,
      canUseTemplate,
      canUseColor,
      canUseModel,
      refreshEntitlements,
      upgradeModalOpen,
      upgradeModalFeature,
      upgradeModalMessage,
      openUpgradeModal,
      closeUpgradeModal,
    }),
    [
      entitlements,
      isLoading,
      adminSimulateFree,
      rawEntitlements.admin,
      setAdminSimulateFree,
      canUseFeature,
      canUseTemplate,
      canUseColor,
      canUseModel,
      refreshEntitlements,
      upgradeModalOpen,
      upgradeModalFeature,
      upgradeModalMessage,
      openUpgradeModal,
      closeUpgradeModal,
    ]
  );

  return <EntitlementsContext.Provider value={value}>{children}</EntitlementsContext.Provider>;
};

// Fichier de contexte React : exporte le provider et le hook associé (react-refresh inapplicable ici).
// eslint-disable-next-line react-refresh/only-export-components
export function useEntitlements(): EntitlementsContextValue {
  const ctx = useContext(EntitlementsContext);
  if (!ctx) {
    return {
      entitlements: DEFAULT_OFFLINE_ENTITLEMENTS,
      isLoading: false,
      isPro: true,
      isAdmin: false,
      freemiumEnabled: false,
      stripeConfigured: false,
      adminSimulateFree: false,
      setAdminSimulateFree: () => {},
      canUseFeature: () => true,
      canUseTemplate: () => true,
      canUseColor: () => true,
      canUseModel: () => true,
      refreshEntitlements: async () => {},
      upgradeModalOpen: false,
      upgradeModalFeature: null,
      upgradeModalMessage: null,
      openUpgradeModal: () => {},
      closeUpgradeModal: () => {},
    };
  }
  return ctx;
}
