import type { LucideProps } from 'lucide-react';

/**
 * Épaisseur de trait unique imposée sur toute l'interface (ADR-08 / US-T07).
 * Toutes les icônes Lucide de l'application utilisent ce trait fin constant.
 */
export const ICON_STROKE_WIDTH = 1.75;

export type IconVariant = 'outline' | 'filled';

/**
 * Calcule les attributs standardisés d'une icône applicative (trait fin 1.75,
 * accessibilité par défaut `aria-hidden` sauf si un `aria-label` est fourni).
 */
export function getAppIconProps(
  props: Omit<LucideProps, 'ref' | 'fill'> = {}
): Omit<LucideProps, 'ref'> & { 'data-icon-variant': 'outline' } {
  const { strokeWidth = ICON_STROKE_WIDTH, 'aria-label': ariaLabel, ...rest } = props;
  return {
    ...rest,
    strokeWidth,
    fill: 'none',
    'aria-label': ariaLabel,
    'aria-hidden': ariaLabel ? undefined : true,
    'data-icon-variant': 'outline',
  };
}

/**
 * Détermine la variante visuelle d'une icône de navigation.
 * Seul l'onglet actif utilise la variante pleine (`filled`).
 */
export function resolveNavIconVariant(active: boolean): IconVariant {
  return active ? 'filled' : 'outline';
}
