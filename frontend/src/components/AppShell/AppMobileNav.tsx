import type { ResumeData } from '../../types/resume';
import type { OptimizationResult } from '../../utils/atsOptimizer';
import { NavIcon, type WorkflowNavTab } from '../Common/AppIcon';
import { getTranslation } from '../../i18n/translations';
import { getWorkflowNavItems } from './navItems';

interface AppMobileNavProps {
  language: ResumeData['language'];
  workflowTab: WorkflowNavTab;
  onSelectWorkflowTab: (nextTab: WorkflowNavTab) => void;
  atsResult: OptimizationResult;
}

export function AppMobileNav({
  language,
  workflowTab,
  onSelectWorkflowTab,
  atsResult,
}: AppMobileNavProps) {
  const t = getTranslation(language).appShell;
  const workflowNavItems = getWorkflowNavItems(language);
  return (
      <nav
        aria-label={t.mobileNavigation}
        className="md:hidden shrink-0 bg-surface-card/95 dark:bg-gray-900/95 backdrop-blur-sm border-t border-border-subtle dark:border-gray-800 grid grid-cols-4 z-20"
      >
        {workflowNavItems.map((item) => {
          const isActive = workflowTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectWorkflowTab(item.id)}
              className={`btn-press relative flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] cursor-pointer ${
                isActive
                  ? 'text-accent font-semibold'
                  : 'text-ink-muted dark:text-gray-400 font-medium hover:text-ink-primary dark:hover:text-gray-200'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-b-full bg-accent"
                />
              )}
              <div className="flex items-center gap-1">
                <NavIcon tab={item.id} active={isActive} size={17} />
                {item.showScoreBadge && atsResult.targetKeywords.length > 0 && (
                  <span className="px-1 py-0.5 rounded-full text-[9px] leading-none font-semibold bg-accent-subtle text-accent">
                    {atsResult.matchScore}%
                  </span>
                )}
              </div>
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
  );
}
