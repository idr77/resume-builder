import { Check, CheckCircle2, Copy, Share2, X } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { MODAL_INPUT_CLASS, MODAL_LABEL_CLASS } from '../../Common/Modal';
import { CARD_CLASS, SUB_PANEL_CLASS } from './applicationDetailStyles';

interface Props {
  isFrench: boolean;
  setShowOneNotePanel: (value: boolean) => void;
  oneNotePrefix: 'Opportunité' | 'Candidature' | 'Entretien' | 'custom';
  setOneNotePrefix: (prefix: 'Opportunité' | 'Candidature' | 'Entretien' | 'custom') => void;
  oneNoteCustomPrefix: string;
  setOneNoteCustomPrefix: (prefix: string) => void;
  getOneNotePageTitle: () => string;
  handleCopyTitle: () => Promise<void>;
  copiedTitle: boolean;
  handleCopyContent: () => Promise<void>;
  copiedContent: boolean;
}

export default function OneNoteExportPanel({
  isFrench,
  setShowOneNotePanel,
  oneNotePrefix,
  setOneNotePrefix,
  oneNoteCustomPrefix,
  setOneNoteCustomPrefix,
  getOneNotePageTitle,
  handleCopyTitle,
  copiedTitle,
  handleCopyContent,
  copiedContent,
}: Props) {
  return (
    <section
      aria-label={isFrench ? 'Export Formaté pour OneNote' : 'Formatted Export for OneNote'}
      data-testid="onenote-export-panel"
      className={`${CARD_CLASS} p-4 sm:p-5 border-accent-border dark:border-indigo-900/60 space-y-4`}
    >
      <div className="flex justify-between items-start gap-3">
        <div>
          <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
            <AppIcon icon={Share2} size={15} className="text-accent" />
            <span>
              {isFrench ? 'Export formaté pour OneNote' : 'Formatted export for OneNote'}
            </span>
          </h3>
          <p className="text-caption text-ink-muted dark:text-gray-400 mt-1 leading-relaxed">
            {isFrench
              ? 'Copiez le titre puis le dossier complet au format enrichi (HTML) pour le coller directement dans OneNote.'
              : 'Copy the page title and the complete dossier in rich HTML format to paste directly into OneNote.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowOneNotePanel(false)}
          aria-label={isFrench ? 'Fermer le panneau OneNote' : 'Close OneNote panel'}
          className="p-1 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 transition-colors cursor-pointer"
        >
          <AppIcon icon={X} size={15} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Title Selector & Copy */}
        <div className={`${SUB_PANEL_CLASS} p-3.5 flex flex-col justify-between space-y-3`}>
          <div className="space-y-2">
            <span className={MODAL_LABEL_CLASS}>
              {isFrench ? '1. Préfixe de la page OneNote' : '1. OneNote page prefix'}
            </span>
            <div className="flex gap-1.5 flex-wrap">
              {(['Opportunité', 'Candidature', 'Entretien'] as const).map((pref) => (
                <button
                  key={pref}
                  type="button"
                  onClick={() => setOneNotePrefix(pref)}
                  className={`px-2.5 py-1 rounded-[var(--radius-control)] text-xs font-medium border transition-colors cursor-pointer ${
                    oneNotePrefix === pref
                      ? 'bg-accent-subtle dark:bg-indigo-950/60 border-accent-border dark:border-indigo-700 text-accent dark:text-indigo-300 font-semibold'
                      : 'bg-surface-card dark:bg-gray-900 border-border-default dark:border-gray-700 text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
                  }`}
                >
                  {pref}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOneNotePrefix('custom')}
                className={`px-2.5 py-1 rounded-[var(--radius-control)] text-xs font-medium border transition-colors cursor-pointer ${
                  oneNotePrefix === 'custom'
                    ? 'bg-accent-subtle dark:bg-indigo-950/60 border-accent-border dark:border-indigo-700 text-accent dark:text-indigo-300 font-semibold'
                    : 'bg-surface-card dark:bg-gray-900 border-border-default dark:border-gray-700 text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
                }`}
              >
                {isFrench ? 'Autre...' : 'Custom...'}
              </button>
            </div>

            {oneNotePrefix === 'custom' && (
              <input
                type="text"
                value={oneNoteCustomPrefix}
                onChange={(e) => setOneNoteCustomPrefix(e.target.value)}
                placeholder={isFrench ? 'Ex : Offre de...' : 'e.g. Offer from...'}
                className={MODAL_INPUT_CLASS}
              />
            )}
          </div>

          <div className="space-y-2 pt-2.5 border-t border-border-subtle dark:border-gray-800">
            <div className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
              {isFrench ? 'Titre généré :' : 'Generated title:'}
            </div>
            <div className="text-xs font-semibold text-ink-primary dark:text-gray-100 bg-surface-card dark:bg-gray-900 px-3 py-2 rounded-[var(--radius-control)] border border-dashed border-border-default dark:border-gray-700 truncate">
              {getOneNotePageTitle()}
            </div>
            <button
              type="button"
              onClick={handleCopyTitle}
              className="w-full inline-flex items-center justify-center gap-1.5 bg-surface-card dark:bg-gray-900 hover:bg-surface-subtle dark:hover:bg-gray-800 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 py-2 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer"
            >
              <AppIcon
                icon={copiedTitle ? Check : Copy}
                size={14}
                className={copiedTitle ? 'text-status-success' : 'text-ink-muted dark:text-gray-400'}
              />
              <span>
                {copiedTitle
                  ? isFrench
                    ? 'Titre copié'
                    : 'Title copied'
                  : isFrench
                  ? 'Copier le titre'
                  : 'Copy title'}
              </span>
            </button>
          </div>
        </div>

        {/* Content Copy Block */}
        <div className={`${SUB_PANEL_CLASS} p-3.5 flex flex-col justify-between space-y-4`}>
          <div className="space-y-2">
            <span className={MODAL_LABEL_CLASS}>
              {isFrench ? '2. Contenu du dossier de candidature' : '2. Application dossier content'}
            </span>
            <p className="text-caption text-ink-secondary dark:text-gray-300 leading-relaxed">
              {isFrench
                ? 'Inclut la description de poste, vos notes générales, la lettre de motivation, l’historique des entretiens et les fiches de préparation IA.'
                : 'Includes job description, general notes, cover letter, full interview step logs, and AI preparation guides.'}
            </p>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-status-success bg-status-success-subtle px-2.5 py-1 rounded-full font-medium">
              <AppIcon icon={CheckCircle2} size={12} />
              <span>
                {isFrench
                  ? 'Format enrichi HTML compatible OneNote'
                  : 'OneNote-compatible rich HTML formatting'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyContent}
            className="w-full inline-flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-accent-foreground py-2.5 rounded-[var(--radius-control)] text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            <AppIcon icon={copiedContent ? Check : Copy} size={15} />
            <span>
              {copiedContent
                ? isFrench
                  ? 'Dossier copié — Prêt à coller'
                  : 'Dossier copied — Ready to paste'
                : isFrench
                ? 'Copier le dossier complet'
                : 'Copy complete dossier'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
