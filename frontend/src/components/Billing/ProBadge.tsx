import React from 'react';
import { Crown, Lock } from 'lucide-react';
import { AppIcon } from '../Common/AppIcon';

interface ProBadgeProps {
  locked?: boolean;
  label?: string;
  className?: string;
}

export const ProBadge: React.FC<ProBadgeProps> = ({
  locked = true,
  label = 'Pro',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-full border ${
        locked
          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/80'
          : 'bg-accent-subtle dark:bg-indigo-950/60 text-accent dark:text-indigo-300 border-accent-border dark:border-indigo-800/80'
      } ${className}`.trim()}
    >
      <AppIcon icon={locked ? Lock : Crown} size={10} />
      <span>{label}</span>
    </span>
  );
};
