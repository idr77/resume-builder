import React from 'react';
import {
  Briefcase,
  Eye,
  FileText,
  Target,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';

/**
 * Épaisseur de trait unique imposée sur toute l'interface (ADR-08 / US-T07).
 * Toutes les icônes Lucide de l'application utilisent ce trait fin constant.
 */
export const ICON_STROKE_WIDTH = 1.75;

/**
 * Onglets principaux du workspace (Desktop & Mobile).
 */
export type WorkflowNavTab = 'editor' | 'ats' | 'preview' | 'tracker';

export type IconVariant = 'outline' | 'filled';

export interface AppIconProps extends Omit<LucideProps, 'ref' | 'fill'> {
  /** Composant d'icône issu de `lucide-react`. */
  icon: LucideIcon;
}

export interface NavIconProps {
  /** Onglet de navigation représenté. */
  tab: WorkflowNavTab;
  /**
   * Indique si cet onglet est actuellement actif.
   * La variante pleine est strictement réservée à l'icône de navigation active.
   */
  active: boolean;
  /** Taille en pixels (par défaut 16). */
  size?: number;
  /** Classes Tailwind complémentaires. */
  className?: string;
}

const NAV_OUTLINE_ICONS: Record<WorkflowNavTab, LucideIcon> = {
  editor: FileText,
  ats: Target,
  preview: Eye,
  tracker: Briefcase,
};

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

/**
 * Composant utilitaire garantissant le trait fin unifié (`strokeWidth={1.75}`)
 * pour toutes les icônes `lucide-react` de l'interface.
 */
export const AppIcon: React.FC<AppIconProps> = ({ icon: Icon, ...props }) => {
  return <Icon {...getAppIconProps(props)} />;
};

/**
 * Variantes pleines (24x24) strictement réservées aux 4 onglets de navigation actifs.
 * Dessinées dans la même grille optique que Lucide pour garantir la lisibilité
 * sur fond sombre (barre desktop) comme sur fond clair/sombre (barre mobile).
 */
const FilledNavSvg: React.FC<{ tab: WorkflowNavTab; size: number; className?: string }> = ({
  tab,
  size,
  className,
}) => {
  const sharedProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'currentColor',
    xmlns: 'http://www.w3.org/2000/svg',
    'aria-hidden': true as const,
    'data-icon-variant': 'filled' as const,
    'data-nav-tab': tab,
    className,
  };

  switch (tab) {
    case 'editor':
      return (
        <svg {...sharedProps}>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.243a2 2 0 0 0-.586-1.414l-4.243-4.243A2 2 0 0 0 13.757 2H6Zm7.5 1.75V7.5a1 1 0 0 0 1 1h3.75L13.5 3.75ZM8 12.25a.75.75 0 0 1 .75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75Zm0 4a.75.75 0 0 1 .75-.75h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75Z"
          />
        </svg>
      );
    case 'ats':
      return (
        <svg {...sharedProps}>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2Zm0 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm0 3a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Z"
          />
        </svg>
      );
    case 'preview':
      return (
        <svg {...sharedProps}>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 5C6.8 5 2.7 8.4 1.35 11.45a1.35 1.35 0 0 0 0 1.1C2.7 15.6 6.8 19 12 19s9.3-3.4 10.65-6.45a1.35 1.35 0 0 0 0-1.1C21.3 8.4 17.2 5 12 5Zm0 3.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Zm0 1.75a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"
          />
        </svg>
      );
    case 'tracker':
      return (
        <svg {...sharedProps}>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M9 3a2 2 0 0 0-2 2v1H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3V5a2 2 0 0 0-2-2H9Zm6 3V5H9v1h6Zm-5 5.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z"
          />
        </svg>
      );
  }
};

/**
 * Icône dédiée aux onglets de navigation principaux (`editor`, `ats`, `preview`, `tracker`).
 * - Inactif : icône `lucide-react` au trait fin (`strokeWidth={1.75}`).
 * - Actif : variante pleine dédiée.
 */
export const NavIcon: React.FC<NavIconProps> = ({ tab, active, size = 16, className }) => {
  if (resolveNavIconVariant(active) === 'filled') {
    return <FilledNavSvg tab={tab} size={size} className={className} />;
  }

  const OutlineIcon = NAV_OUTLINE_ICONS[tab];
  return (
    <OutlineIcon
      size={size}
      strokeWidth={ICON_STROKE_WIDTH}
      fill="none"
      aria-hidden={true}
      data-icon-variant="outline"
      data-nav-tab={tab}
      className={className}
    />
  );
};

export default AppIcon;
