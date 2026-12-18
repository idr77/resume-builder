import { useCallback, useEffect, useRef, useState } from 'react';

export type AnimatedPresenceState = 'closed' | 'entering' | 'exiting';

/**
 * Détermine si l'utilisateur demande la réduction des animations via la media query système.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Calcule la durée de sortie effective (0 ms si `prefers-reduced-motion: reduce` est actif).
 */
export function resolveExitDelayMs(exitDurationMs: number, reducedMotion: boolean): number {
  if (reducedMotion || exitDurationMs <= 0) {
    return 0;
  }
  return exitDurationMs;
}

/**
 * Gère le cycle de présence d'une modale, d'un popover ou d'un panneau flottant
 * afin de jouer une transition douce à l'ouverture comme à la fermeture tout en
 * restant nul dans le DOM lorsqu'initialement fermé (compatible SSR & tests).
 */
export function useAnimatedPresence(
  isOpen: boolean,
  exitDurationMs = 140
): {
  shouldRender: boolean;
  isClosing: boolean;
  state: AnimatedPresenceState;
} {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    // Les mises à jour d'état sont planifiées dans un timer (au lieu d'être appelées
    // synchronement dans le corps de l'effet) pour éviter les rendus en cascade ;
    // le comportement d'ouverture/fermeture animée reste identique.
    let exitTimer: number | null = null;

    if (isOpen) {
      const timer = window.setTimeout(() => {
        setShouldRender(true);
        setIsClosing(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    if (!shouldRender) {
      return;
    }

    const delay = resolveExitDelayMs(exitDurationMs, prefersReducedMotion());
    const startTimer = window.setTimeout(() => {
      if (delay === 0) {
        setShouldRender(false);
        setIsClosing(false);
        return;
      }

      setIsClosing(true);
      exitTimer = window.setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, delay);
    }, 0);

    return () => {
      window.clearTimeout(startTimer);
      if (exitTimer !== null) window.clearTimeout(exitTimer);
    };
  }, [isOpen, shouldRender, exitDurationMs]);

  const state: AnimatedPresenceState = isOpen
    ? 'entering'
    : shouldRender && isClosing
    ? 'exiting'
    : 'closed';

  return {
    shouldRender: isOpen || shouldRender,
    isClosing: !isOpen && isClosing,
    state,
  };
}

/**
 * État booléen temporaire réinitialisé automatiquement après `durationMs` ms
 * (ex. icône check animée après une copie, un export ou une sauvegarde).
 */
export function useTemporaryFlag(durationMs = 1800): [boolean, () => void] {
  const [active, setActive] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const trigger = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setActive(true);
    timerRef.current = window.setTimeout(() => {
      setActive(false);
      timerRef.current = null;
    }, durationMs);
  }, [durationMs]);

  return [active, trigger];
}
