import type { ResumeData } from '../../types/resume';
import type { WorkflowNavTab } from '../Common/AppIcon';

export interface WorkflowNavItem {
  id: WorkflowNavTab;
  desktopLabel: string;
  mobileLabel: string;
  showScoreBadge?: boolean;
}

/**
 * Construit les libellés localisés des 4 onglets du workspace (desktop & mobile).
 */
export function getWorkflowNavItems(language: ResumeData['language']): WorkflowNavItem[] {
  return [
    {
      id: 'editor',
      desktopLabel: language === 'fr' ? 'Éditeur CV' : 'CV Editor',
      mobileLabel: language === 'fr' ? 'Éditeur' : 'Editor',
    },
    {
      id: 'ats',
      desktopLabel: language === 'fr' ? 'Matching ATS' : 'ATS Matching',
      mobileLabel: 'ATS',
      showScoreBadge: true,
    },
    {
      id: 'preview',
      desktopLabel: language === 'fr' ? 'Aperçu & Export' : 'Preview & Export',
      mobileLabel: language === 'fr' ? 'Aperçu' : 'Preview',
    },
    {
      id: 'tracker',
      desktopLabel: language === 'fr' ? 'Candidatures' : 'Tracker',
      mobileLabel: language === 'fr' ? 'Candidatures' : 'Tracker',
    },
  ];
}
