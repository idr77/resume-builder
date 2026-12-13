import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_FREE_GUEST_ENTITLEMENTS,
  DEFAULT_OFFLINE_ENTITLEMENTS,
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
  const [entitlements, setEntitlements] = useState<EntitlementsResponse>(DEFAULT_OFFLINE_ENTITLEMENTS);
  const [isLoading, setIsLoading] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeModalFeature, setUpgradeModalFeature] = useState<FeatureKey | null>(null);
  const [upgradeModalMessage, setUpgradeModalMessage] = useState<string | null>(null);

  const refreshEntitlements = useCallback(async () => {
    if (!apiService.isLoggedIn()) {
      const online = await apiService.checkHealth();
      if (online && apiService.isServerFreemiumEnabled()) {
        setEntitlements({
          ...DEFAULT_FREE_GUEST_ENTITLEMENTS,
          stripeConfigured: apiService.isServerStripeConfigured(),
        });
      } else {
        setEntitlements(DEFAULT_OFFLINE_ENTITLEMENTS);
      }
      return;
    }
    setIsLoading(true);
    try {
      const data = await apiService.getEntitlements();
      setEntitlements(data);
    } catch {
      // Keep safe fallback if backend is unreachable
      setEntitlements(DEFAULT_OFFLINE_ENTITLEMENTS);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshEntitlements();
    const handleAuthChange = () => {
      refreshEntitlements();
    };
    window.addEventListener('ats_auth_changed', handleAuthChange);
    return () => window.removeEventListener('ats_auth_changed', handleAuthChange);
  }, [refreshEntitlements]);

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
