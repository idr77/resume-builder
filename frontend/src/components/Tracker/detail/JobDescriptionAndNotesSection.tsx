import type { ApplicationStatus } from '../../../types/tracker';
import type { ToastInput } from '../../../utils/toastQueue';
import { ClipboardList, Save, StickyNote } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { MODAL_TEXTAREA_CLASS } from '../../Common/Modal';
import { CARD_CLASS } from './applicationDetailStyles';

interface Props {
  isFrench: boolean;
  jdText: string;
  setJdText: (value: string) => void;
  saveAllPendingChanges: (
    nextNotes?: string,
    nextDossier?: string,
    nextJd?: string,
    nextStatus?: ApplicationStatus,
    nextAppNotes?: string
  ) => Promise<boolean>;
  notesText: string;
  dossierText: string;
  appStatus: ApplicationStatus;
  appNotes: string;
  setAppNotes: (value: string) => void;
  pushToast: (input: ToastInput) => string;
}

export default function JobDescriptionAndNotesSection({
  isFrench,
  jdText,
  setJdText,
  saveAllPendingChanges,
  notesText,
  dossierText,
  appStatus,
  appNotes,
  setAppNotes,
  pushToast,
}: Props) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <section className={`${CARD_CLASS} p-4 text-xs space-y-2.5`}>
        <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
          <AppIcon icon={ClipboardList} size={15} className="text-accent" />
          <span>{isFrench ? 'Description de poste' : 'Job description'}</span>
        </h3>
        <textarea
          value={jdText}
          onChange={(e) => setJdText(e.target.value)}
          onBlur={() => saveAllPendingChanges(notesText, dossierText, jdText, appStatus)}
          className={`${MODAL_TEXTAREA_CLASS} h-36 text-xs resize-y`}
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => saveAllPendingChanges(notesText, dossierText, jdText, appStatus)}
            className="inline-flex items-center gap-1.5 bg-surface-subtle dark:bg-gray-800 hover:bg-surface-muted dark:hover:bg-gray-750 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer"
          >
            <AppIcon icon={Save} size={13} />
            <span>{isFrench ? 'Mettre à jour' : 'Update JD'}</span>
          </button>
        </div>
      </section>

      <section className={`${CARD_CLASS} p-4 text-xs space-y-2.5`}>
        <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
          <AppIcon icon={StickyNote} size={15} className="text-accent" />
          <span>
            {isFrench ? 'Notes générales de la candidature' : 'General application notes'}
          </span>
        </h3>
        <textarea
          value={appNotes}
          onChange={(e) => setAppNotes(e.target.value)}
          onBlur={() =>
            saveAllPendingChanges(notesText, dossierText, jdText, appStatus, appNotes)
          }
          placeholder={
            isFrench
              ? 'Saisissez des notes sur l’entreprise, contact RH, salaire, culture, questions clés...'
              : 'Enter notes on company research, HR contact details, discussed salary, fit questions...'
          }
          className={`${MODAL_TEXTAREA_CLASS} h-36 text-xs resize-y`}
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={async () => {
              const saved = await saveAllPendingChanges(
                notesText,
                dossierText,
                jdText,
                appStatus,
                appNotes
              );
              if (saved) {
                pushToast({
                  variant: 'success',
                  message: isFrench ? 'Notes enregistrées' : 'Notes saved',
                });
              }
            }}
            className="inline-flex items-center gap-1.5 bg-surface-subtle dark:bg-gray-800 hover:bg-surface-muted dark:hover:bg-gray-750 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer"
          >
            <AppIcon icon={Save} size={13} />
            <span>{isFrench ? 'Mettre à jour' : 'Update notes'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
