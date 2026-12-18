import React, { createContext, useContext, useMemo } from 'react';
import type { Language } from '../../types/resume';
import {
  useToastQueue,
  type ToastInput,
  type ToastItem,
} from '../../utils/toastQueue';
import { ToastContainer } from './Toast';

export interface ToastContextValue {
  pushToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

// Fichier de contexte React : le Context et le hook associé sont volontairement colocalisés avec le provider.
// eslint-disable-next-line react-refresh/only-export-components
export const ToastContext = createContext<ToastContextValue | null>(null);

export interface ToastProviderProps {
  language: Language;
  children?: React.ReactNode;
}

/**
 * Fournisseur global de notifications `Toast` à l'échelle de l'application (`App.tsx`).
 * Permet aux modales et onglets de publier des confirmations et des actions « Annuler »
 * qui restent visibles même après fermeture d'une modale ou changement d'onglet.
 */
export const ToastProvider: React.FC<ToastProviderProps> = ({ language, children }) => {
  const { toasts, pushToast, dismissToast, clearToasts } = useToastQueue();

  const value = useMemo<ToastContextValue>(
    () => ({ pushToast, dismissToast, clearToasts }),
    [pushToast, dismissToast, clearToasts]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />
    </ToastContext.Provider>
  );
};

export interface ScopedToastResult {
  pushToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
  toasts: ToastItem[];
  isHosted: boolean;
}

/**
 * Hook hybride : utilise le `ToastProvider` global lorsqu'il est présent,
 * ou bascule automatiquement sur une file locale pour les composants rendus isolément (tests).
 */
// Hook hybride associé au provider exporté dans ce même fichier de contexte.
// eslint-disable-next-line react-refresh/only-export-components
export function useScopedToast(): ScopedToastResult {
  const ctx = useContext(ToastContext);
  const local = useToastQueue();

  if (ctx) {
    return {
      pushToast: ctx.pushToast,
      dismissToast: ctx.dismissToast,
      toasts: [],
      isHosted: true,
    };
  }

  return {
    pushToast: local.pushToast,
    dismissToast: local.dismissToast,
    toasts: local.toasts,
    isHosted: false,
  };
}
