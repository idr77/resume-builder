import { AlertTriangle, FileCheck2, FileText } from 'lucide-react';
import type { ResumeData } from '../../../types/resume';
import type { JobApplication } from '../../../types/tracker';
import { formatVersionUpdatedAt } from '../../../utils/syncHelpers';
import { AppIcon } from '../../Common/AppIcon';
import { MODAL_LABEL_CLASS } from '../../Common/Modal';
import { CARD_CLASS, COMPACT_SELECT_CLASS } from './applicationDetailStyles';
import { getTranslation } from '../../../i18n/translations';

interface Props {
  isFrench: boolean;
  application: JobApplication;
  cvVersions: { id: string; name: string; updatedAt: string; data: ResumeData }[];
  handleAssociateSelection: (nextValue: string) => void;
}

export default function AssociatedCvCard({
  isFrench,
  application,
  cvVersions,
  handleAssociateSelection,
}: Props) {
  const t = getTranslation(isFrench ? 'fr' : 'en').trackerDetail;
  return (
    <section className={`${CARD_CLASS} p-4 text-xs space-y-3`}>
      <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
        <AppIcon icon={FileText} size={15} className="text-accent" />
        <span>{t.associatedCv}</span>
      </h3>

      {application.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0 ? (
        <div className="p-3 bg-accent-subtle/60 dark:bg-indigo-950/25 border border-accent-border dark:border-indigo-900/50 rounded-[var(--radius-control)] space-y-1">
          <div className="font-semibold text-accent dark:text-indigo-300 flex items-center gap-1.5">
            <AppIcon icon={FileCheck2} size={14} />
            <span>{t.savedResumeSnapshot}</span>
          </div>
          <div className="text-[11px] text-ink-secondary dark:text-gray-300">
            {application.resumeDataUsed.personalInfo?.fullName || '-'} —{' '}
            {application.resumeDataUsed.personalInfo?.jobTitle || '-'}
          </div>
        </div>
      ) : (
        <div className="p-3 bg-status-warning-subtle/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-[var(--radius-control)] space-y-1">
          <div className="font-semibold text-status-warning flex items-center gap-1.5">
            <AppIcon icon={AlertTriangle} size={14} />
            <span>{t.noSpecificCv}</span>
          </div>
          <div className="text-[11px] text-ink-secondary dark:text-gray-300 leading-relaxed">
            {t.usesActiveBuilderCvDefaultAssociateSpecific}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="detail-associated-cv" className={MODAL_LABEL_CLASS}>
          {t.associateCv}
        </label>
        <select
          id="detail-associated-cv"
          value={application.resumeVersionId || ''}
          onChange={(e) => handleAssociateSelection(e.target.value)}
          className={`w-full ${COMPACT_SELECT_CLASS}`}
        >
          <option value="">
            {t.noLockedCvDefault}
          </option>
          <option value="active">
            {t.currentBuilderCv}
          </option>
          {cvVersions.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} ({formatVersionUpdatedAt(v.updatedAt)})
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
