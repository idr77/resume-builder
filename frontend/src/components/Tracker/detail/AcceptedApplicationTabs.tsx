import { Briefcase, TrendingUp } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';

interface Props {
  isFrench: boolean;
  acceptedTab: 'career' | 'application';
  setAcceptedTab: (tab: 'career' | 'application') => void;
}

export default function AcceptedApplicationTabs({
  isFrench,
  acceptedTab,
  setAcceptedTab,
}: Props) {
  return (
    <div
      role="tablist"
      aria-label={isFrench ? 'Vue de la candidature' : 'Application view'}
      className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-900 shadow-[var(--shadow-card)]"
    >
      <button
        type="button"
        role="tab"
        aria-selected={acceptedTab === 'career'}
        onClick={() => setAcceptedTab('career')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
          acceptedTab === 'career'
            ? 'bg-emerald-600 text-white'
            : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
        }`}
      >
        <AppIcon icon={TrendingUp} size={13} />
        <span>{isFrench ? 'Suivi de carrière' : 'Career tracking'}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={acceptedTab === 'application'}
        onClick={() => setAcceptedTab('application')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
          acceptedTab === 'application'
            ? 'bg-accent text-accent-foreground'
            : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
        }`}
      >
        <AppIcon icon={Briefcase} size={13} />
        <span>{isFrench ? 'Candidature' : 'Application'}</span>
      </button>
    </div>
  );
}
