import type { FeatureKey } from '../../../types/billing';
import type { ApplicationStatus } from '../../../types/tracker';
import type { ToastInput } from '../../../utils/toastQueue';
import { ArrowLeft, Save, Share2 } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { ProBadge } from '../../Billing/ProBadge';
import { CARD_CLASS, COMPACT_SELECT_CLASS } from './applicationDetailStyles';

interface Props {
  isFrench: boolean;
  onBack: () => void;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveAllPendingChanges: () => Promise<boolean>;
  pushToast: (input: ToastInput) => string;
  appStatus: ApplicationStatus;
  handleStatusChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  isSimpleMode: boolean;
  canUseFeature: (feature: FeatureKey) => boolean;
  openUpgradeModal: (feature?: FeatureKey | null, customMessage?: string | null) => void;
  showOneNotePanel: boolean;
  setShowOneNotePanel: (updater: (prev: boolean) => boolean) => void;
}

export default function ApplicationDetailTopBar({
  isFrench,
  onBack,
  saveStatus,
  saveAllPendingChanges,
  pushToast,
  appStatus,
  handleStatusChange,
  isSimpleMode,
  canUseFeature,
  openUpgradeModal,
  showOneNotePanel,
  setShowOneNotePanel,
}: Props) {
  return (
    <div
      className={`${CARD_CLASS} p-3 sm:px-4 flex flex-wrap justify-between items-center gap-3 text-xs`}
    >
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-ink-secondary dark:text-gray-200 hover:text-accent dark:hover:text-indigo-300 font-semibold transition-colors duration-[var(--duration-fast)] cursor-pointer"
      >
        <AppIcon icon={ArrowLeft} size={16} />
        <span>{isFrench ? 'Retour aux candidatures' : 'Back to applications'}</span>
      </button>

      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        {saveStatus !== 'idle' && (
          <span
            className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full font-medium border transition-all ${
              saveStatus === 'saving'
                ? 'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60 animate-pulse'
                : saveStatus === 'saved'
                ? 'bg-status-success-subtle text-status-success border-emerald-200 dark:border-emerald-900/60'
                : 'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60'
            }`}
          >
            {saveStatus === 'saving' && (isFrench ? 'Enregistrement...' : 'Saving...')}
            {saveStatus === 'saved' && (isFrench ? 'Enregistré' : 'Saved')}
            {saveStatus === 'error' && (isFrench ? 'Erreur' : 'Error')}
          </span>
        )}

        <button
          type="button"
          onClick={async () => {
            const saved = await saveAllPendingChanges();
            if (saved) {
              pushToast({
                variant: 'success',
                message: isFrench ? 'Candidature enregistrée' : 'Application saved',
              });
            }
          }}
          disabled={saveStatus === 'saving'}
          className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-foreground px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold shadow-2xs transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-50"
        >
          <AppIcon icon={Save} size={13} />
          <span>{isFrench ? 'Enregistrer' : 'Save'}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <label htmlFor="detail-app-status" className="text-ink-muted dark:text-gray-400 font-medium">
            {isFrench ? 'Statut :' : 'Status:'}
          </label>
          <select
            id="detail-app-status"
            value={appStatus}
            onChange={handleStatusChange}
            className={COMPACT_SELECT_CLASS}
          >
            <option value="draft">{isFrench ? 'Brouillon' : 'Draft'}</option>
            <option value="applied">{isFrench ? 'Candidaté' : 'Applied'}</option>
            <option value="interviewing">{isFrench ? 'Entretien' : 'Interviewing'}</option>
            <option value="offer">{isFrench ? 'Offre reçue' : 'Offer received'}</option>
            <option value="accepted">{isFrench ? 'Acceptée' : 'Accepted'}</option>
            <option value="rejected">{isFrench ? 'Refusé' : 'Rejected'}</option>
          </select>
        </div>

        {!isSimpleMode && (
          <button
            type="button"
            onClick={() => {
              if (!canUseFeature('onenote_export')) {
                openUpgradeModal('onenote_export');
                return;
              }
              setShowOneNotePanel((prev) => !prev);
            }}
            aria-expanded={showOneNotePanel}
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[var(--radius-control)] border transition-colors duration-[var(--duration-fast)] cursor-pointer ${
              showOneNotePanel
                ? 'bg-accent-subtle dark:bg-indigo-950/60 border-accent-border dark:border-indigo-700 text-accent dark:text-indigo-300'
                : 'bg-surface-card dark:bg-gray-850 border-border-default dark:border-gray-700 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white'
            }`}
          >
            <AppIcon icon={Share2} size={13} />
            <span>{isFrench ? 'Export OneNote' : 'OneNote Export'}</span>
            {!canUseFeature('onenote_export') && <ProBadge />}
          </button>
        )}
      </div>
    </div>
  );
}
