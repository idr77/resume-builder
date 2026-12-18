import { Eye, FileText, FileUp, Pencil, Sparkles, Trash2 } from 'lucide-react';
import type { ResumeData } from '../../../types/resume';
import type { ApplicationStatus, JobApplication } from '../../../types/tracker';
import type { ToastInput } from '../../../utils/toastQueue';
import { resumeToDossierMarkdown } from '../../../utils/dossierMarkdownParser';
import { AppIcon } from '../../Common/AppIcon';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import { MODAL_TEXTAREA_CLASS } from '../../Common/Modal';
import { CARD_CLASS } from './applicationDetailStyles';

interface Props {
  isFrench: boolean;
  language: 'en' | 'fr';
  application: JobApplication;
  activeResumeData: ResumeData;
  fileName: string;
  dossierText: string;
  setDossierText: (value: string) => void;
  setFileName: (value: string) => void;
  dossierMode: 'edit' | 'preview';
  setDossierMode: (mode: 'edit' | 'preview') => void;
  handleDossierUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleRemoveDossier: () => void;
  saveAllPendingChanges: (
    nextNotes?: string,
    nextDossier?: string,
    nextJd?: string,
    nextStatus?: ApplicationStatus
  ) => Promise<boolean>;
  notesText: string;
  jdText: string;
  appStatus: ApplicationStatus;
  pushToast: (input: ToastInput) => string;
  updateApplication: (fields: Partial<JobApplication>) => void;
}

export default function SkillsDossierCard({
  isFrench,
  language,
  application,
  activeResumeData,
  fileName,
  dossierText,
  setDossierText,
  setFileName,
  dossierMode,
  setDossierMode,
  handleDossierUpload,
  handleRemoveDossier,
  saveAllPendingChanges,
  notesText,
  jdText,
  appStatus,
  pushToast,
  updateApplication,
}: Props) {
  return (
    <section className={`${CARD_CLASS} p-4 text-xs space-y-2.5`}>
      <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
        <AppIcon icon={FileUp} size={15} className="text-accent" />
        <span>{isFrench ? 'Dossier de compétences' : 'Skills Dossier'}</span>
      </h3>
      <p className="text-caption text-ink-muted dark:text-gray-400 leading-relaxed">
        {isFrench
          ? 'Importez vos notes ou un dossier détaillé pour enrichir les réponses et préparations IA.'
          : 'Upload notes or a master skills document to give the AI deeper context.'}
      </p>

      <label className="flex items-center justify-center gap-2 border border-dashed border-border-default dark:border-gray-700 bg-surface-subtle/50 dark:bg-gray-850/60 hover:bg-surface-subtle dark:hover:bg-gray-800 p-3 rounded-[var(--radius-control)] cursor-pointer transition-colors text-xs font-medium text-accent dark:text-indigo-300">
        <AppIcon icon={FileText} size={14} />
        <span className="truncate">
          {fileName || (isFrench ? 'Importer un fichier (.txt, .md)' : 'Upload file (.txt, .md)')}
        </span>
        <input type="file" accept=".txt,.md,.json" onChange={handleDossierUpload} className="hidden" />
      </label>

      {(application.resumeDataUsed || activeResumeData) && (
        <button
          type="button"
          onClick={() => {
            const sourceResume = application.resumeDataUsed || activeResumeData;
            if (!sourceResume) return;
            const generated = resumeToDossierMarkdown(sourceResume);
            setDossierText(generated);
            setFileName('dossier-depuis-cv.md');
            updateApplication({
              skillsDossierText: generated,
              skillsDossierFileName: 'dossier-depuis-cv.md',
            });
            pushToast({
              variant: 'success',
              message: isFrench
                ? 'Dossier de compétences généré depuis le CV.'
                : 'Skills dossier generated from CV.',
            });
          }}
          className="btn-press w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card hover:bg-surface-subtle dark:bg-gray-900 dark:hover:bg-gray-850 text-ink-primary dark:text-gray-100 text-xs font-semibold cursor-pointer"
        >
          <AppIcon icon={Sparkles} size={13} className="text-accent" />
          <span>{isFrench ? 'Générer depuis le CV' : 'Generate from CV'}</span>
        </button>
      )}

      {dossierText && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 p-0.5 border border-border-subtle dark:border-gray-700">
              <button
                type="button"
                onClick={() => setDossierMode('edit')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  dossierMode === 'edit'
                    ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                }`}
              >
                <AppIcon icon={Pencil} size={11} />
                <span>{isFrench ? 'Éditer' : 'Edit'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDossierMode('preview')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  dossierMode === 'preview'
                    ? 'bg-surface-card dark:bg-gray-700 text-ink-primary dark:text-white shadow-2xs'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                }`}
              >
                <AppIcon icon={Eye} size={11} />
                <span>{isFrench ? 'Aperçu' : 'Preview'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleRemoveDossier}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-status-danger hover:bg-status-danger-subtle dark:hover:bg-rose-950/30 px-2 py-1 rounded-[var(--radius-control)] transition-colors cursor-pointer"
            >
              <AppIcon icon={Trash2} size={11} />
              <span>{isFrench ? 'Retirer' : 'Remove'}</span>
            </button>
          </div>

          {dossierMode === 'edit' ? (
            <textarea
              value={dossierText}
              onChange={(e) => setDossierText(e.target.value)}
              onBlur={() => saveAllPendingChanges(notesText, dossierText, jdText, appStatus)}
              className={`${MODAL_TEXTAREA_CLASS} h-36 text-xs resize-y`}
            />
          ) : (
            <div className="w-full h-36 p-3 overflow-y-auto border border-border-subtle dark:border-gray-800 bg-surface-subtle/40 dark:bg-gray-950 text-ink-secondary dark:text-gray-300 rounded-[var(--radius-control)] text-xs leading-relaxed">
              <MarkdownRenderer content={dossierText} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
