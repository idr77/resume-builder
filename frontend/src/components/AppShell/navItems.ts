import type { ResumeData } from '../../types/resume';
import type { WorkflowNavTab } from '../Common/AppIcon';
import { getTranslation } from '../../i18n/translations';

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
  const t = getTranslation(language).appShell;
  return [
    {
      id: 'editor',
      desktopLabel: t.navEditorDesktop,
      mobileLabel: t.navEditorMobile,
    },
    {
      id: 'ats',
      desktopLabel: t.navAtsDesktop,
      mobileLabel: 'ATS',
      showScoreBadge: true,
    },
    {
      id: 'preview',
      desktopLabel: t.navPreviewDesktop,
      mobileLabel: t.navPreviewMobile,
    },
    {
      id: 'tracker',
      desktopLabel: t.navTrackerMobile,
      mobileLabel: t.navTrackerMobile,
    },
  ];
}
