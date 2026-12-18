import { Calendar } from 'lucide-react';
import type { DueDateStatus } from '../../../utils/trackerHelpers';
import type { JobApplication } from '../../../types/tracker';
import { AppIcon } from '../../Common/AppIcon';
import { MODAL_INPUT_CLASS, MODAL_LABEL_CLASS } from '../../Common/Modal';
import { CARD_CLASS } from './applicationDetailStyles';
import { getTranslation } from '../../../i18n/translations';

interface Props {
  isFrench: boolean;
  followUpStatus: DueDateStatus;
  nextFollowUpDate: string;
  setNextFollowUpDate: (value: string) => void;
  lastContactDate: string;
  setLastContactDate: (value: string) => void;
  updateApplication: (fields: Partial<JobApplication>) => void;
}

export default function FollowUpCard({
  isFrench,
  followUpStatus,
  nextFollowUpDate,
  setNextFollowUpDate,
  lastContactDate,
  setLastContactDate,
  updateApplication,
}: Props) {
  const t = getTranslation(isFrench ? 'fr' : 'en').trackerDetail;
  return (
    <section className={`${CARD_CLASS} p-4 text-xs space-y-3`} data-testid="detail-follow-up">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
          <AppIcon icon={Calendar} size={15} className="text-accent" />
          <span>{t.followUp}</span>
        </h3>
        {followUpStatus.state !== 'none' && (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              followUpStatus.state === 'overdue'
                ? 'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60'
                : followUpStatus.state === 'due_soon'
                ? 'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60'
                : 'bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 border-border-subtle dark:border-gray-700'
            }`}
          >
            {followUpStatus.label}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="detail-next-follow-up" className={MODAL_LABEL_CLASS}>
            {t.nextFollowUp}
          </label>
          <input
            id="detail-next-follow-up"
            type="date"
            value={nextFollowUpDate}
            onChange={(e) => {
              const value = e.target.value;
              setNextFollowUpDate(value);
              updateApplication({ nextFollowUpDate: value });
            }}
            className={MODAL_INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="detail-last-contact" className={MODAL_LABEL_CLASS}>
            {t.lastContact}
          </label>
          <input
            id="detail-last-contact"
            type="date"
            value={lastContactDate}
            onChange={(e) => {
              const value = e.target.value;
              setLastContactDate(value);
              updateApplication({ lastContactDate: value });
            }}
            className={MODAL_INPUT_CLASS}
          />
        </div>
      </div>
      <p className="text-caption text-ink-muted dark:text-gray-400">
        {t.theseDatesDriveTrackerFollowUpRemindersAi}
      </p>
    </section>
  );
}
