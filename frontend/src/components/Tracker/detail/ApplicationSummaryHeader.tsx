import { Calendar } from 'lucide-react';
import type { JobApplication } from '../../../types/tracker';
import type { ApplicationStatusMeta } from '../../../utils/trackerHelpers';
import { AppIcon } from '../../Common/AppIcon';
import { CARD_CLASS } from './applicationDetailStyles';

interface Props {
  application: JobApplication;
  statusMeta: ApplicationStatusMeta & { localizedLabel: string };
}

export default function ApplicationSummaryHeader({ application, statusMeta }: Props) {
  return (
    <div className={`${CARD_CLASS} border-l-[3px] ${statusMeta.stripeClass} p-4 sm:px-5`}>
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div className="min-w-0">
          <h2 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
            {application.companyName}
          </h2>
          <p className="text-body text-ink-secondary dark:text-gray-400 mt-0.5">
            {application.roleTitle}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center gap-1 text-caption text-ink-muted dark:text-gray-400">
            <AppIcon icon={Calendar} size={13} />
            <span>{application.appliedDate}</span>
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium border rounded-full ${statusMeta.badgeClass}`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
            />
            <span>{statusMeta.localizedLabel}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
