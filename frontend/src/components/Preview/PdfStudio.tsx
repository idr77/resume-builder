import { useEffect, useMemo, useRef } from 'react';
import { PDFViewer, PDFDownloadLink } from '@react-pdf/renderer';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Download,
  FileText,
  Loader2,
  Mail,
  Palette,
  PenLine,
} from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import PDFTemplate from './PDFTemplate';
import CoverLetterPDFTemplate from './CoverLetterPDFTemplate';
import StyleControls from './StyleControls';
import { AppIcon, type WorkflowNavTab } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import { useAnimatedPresence, useTemporaryFlag } from '../../utils/useAnimatedPresence';
import { ProfileValueEstimateCard } from './ProfileValueEstimateCard';

export interface PdfStudioProps {
  resumeData: ResumeData;
  debouncedResumeData: ResumeData;
  onUpdateResumeData: (data: ResumeData) => void;
  previewTab: 'cv' | 'cl';
  onPreviewTabChange: (tab: 'cv' | 'cl') => void;
  showStyleControls: boolean;
  onToggleStyleControls: () => void;
  isGeneratingPreview: boolean;
  cvSaveStatus: 'idle' | 'saving' | 'saved' | 'error';
  generatingPdfLabel: string;
  downloadPdfLabel: string;
  compactHeader?: boolean;
  onGoToCoverLetterEditor?: () => void;
  onNavigateWorkflow?: (tab: WorkflowNavTab) => void;
}

/**
 * Indique si le contenu de la lettre de motivation est vide (après trim).
 */
export function isCoverLetterEmpty(coverLetter?: string): boolean {
  return !coverLetter || coverLetter.trim().length === 0;
}

export default function PdfStudio({
  resumeData,
  debouncedResumeData,
  onUpdateResumeData,
  previewTab,
  onPreviewTabChange,
  showStyleControls,
  onToggleStyleControls,
  isGeneratingPreview,
  cvSaveStatus,
  generatingPdfLabel,
  downloadPdfLabel,
  compactHeader = false,
  onGoToCoverLetterEditor,
  onNavigateWorkflow,
}: PdfStudioProps) {
  const isFrench = resumeData.language === 'fr';
  const stylePopoverContainerRef = useRef<HTMLDivElement | null>(null);
  const coverLetterIsEmpty = isCoverLetterEmpty(resumeData.coverLetter);
  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const [downloadedRecently, triggerDownloadedRecently] = useTemporaryFlag(2000);
  const {
    shouldRender: shouldRenderStylePopover,
    isClosing: isStylePopoverClosing,
  } = useAnimatedPresence(previewTab === 'cv' && showStyleControls, 120);

  const handlePdfDownloadClick = () => {
    triggerDownloadedRecently();
    pushToast({
      variant: 'success',
      message:
        previewTab === 'cv'
          ? isFrench
            ? 'PDF du CV téléchargé'
            : 'CV PDF downloaded'
          : isFrench
          ? 'PDF de la lettre téléchargé'
          : 'Cover letter PDF downloaded',
      action: onNavigateWorkflow
        ? {
            label: isFrench ? 'Suivre une candidature' : 'Track application',
            onClick: () => onNavigateWorkflow('tracker'),
          }
        : undefined,
    });
  };

  const memoizedPdfDocument = useMemo(() => {
    return previewTab === 'cv'
      ? <PDFTemplate data={debouncedResumeData} template={debouncedResumeData.styleSettings?.template || 'classic'} />
      : <CoverLetterPDFTemplate data={debouncedResumeData} />;
  }, [debouncedResumeData, previewTab]);

  // Close the StyleControls popover on Escape or outside click
  useEffect(() => {
    if (previewTab !== 'cv' || !showStyleControls) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onToggleStyleControls();
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (
        stylePopoverContainerRef.current &&
        !stylePopoverContainerRef.current.contains(e.target as Node)
      ) {
        onToggleStyleControls();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [previewTab, showStyleControls, onToggleStyleControls]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-surface-subtle dark:bg-gray-950 transition-colors">
      <div className="relative z-20 shrink-0" ref={stylePopoverContainerRef}>
        <header
          className={`${
            compactHeader ? 'px-3 sm:px-4 py-2' : 'px-3 sm:px-6 py-2.5 sm:py-3'
          } border-b border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900 flex flex-wrap items-center justify-between gap-2 transition-colors`}
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Tab switch: CV vs Cover Letter */}
            <div
              className="inline-flex items-center gap-0.5 bg-surface-subtle dark:bg-gray-850 border border-border-subtle dark:border-gray-800 p-0.5 rounded-[var(--radius-control)]"
              role="tablist"
              aria-label={isFrench ? 'Document à prévisualiser' : 'Document preview'}
            >
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'cv'}
                onClick={() => onPreviewTabChange('cv')}
                className={`btn-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  previewTab === 'cv'
                    ? 'bg-surface-card dark:bg-gray-800 text-accent shadow-2xs ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100'
                }`}
              >
                <AppIcon icon={FileText} size={13} className="shrink-0" />
                <span>{isFrench ? 'Mon CV' : 'My CV'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'cl'}
                onClick={() => onPreviewTabChange('cl')}
                className={`btn-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  previewTab === 'cl'
                    ? 'bg-surface-card dark:bg-gray-800 text-accent shadow-2xs ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100'
                }`}
              >
                <AppIcon icon={Mail} size={13} className="shrink-0" />
                <span>{isFrench ? 'Lettre' : 'Cover Letter'}</span>
              </button>
            </div>

            {/* Toggle Style Controls Popover Button */}
            {previewTab === 'cv' && (
              <button
                type="button"
                aria-expanded={showStyleControls}
                onClick={onToggleStyleControls}
                className={`btn-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium cursor-pointer border ${
                  showStyleControls
                    ? 'bg-accent-subtle text-accent border-accent-border'
                    : 'bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800'
                }`}
                title={
                  isFrench
                    ? 'Ajuster les styles, couleurs et modèles'
                    : 'Adjust styles and templates'
                }
              >
                <AppIcon icon={Palette} size={13} className="text-accent shrink-0" />
                <span>Style &amp; Design</span>
                <AppIcon
                  icon={ChevronDown}
                  size={12}
                  className={`transition-transform duration-[var(--duration-fast)] ${
                    showStyleControls ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}

            {isGeneratingPreview && (
              <span className="anim-section-enter inline-flex items-center gap-1.5 text-[11px] text-accent bg-accent-subtle px-2.5 py-0.5 rounded-full font-medium border border-accent-border">
                <AppIcon icon={Loader2} size={11} className="animate-spin shrink-0" />
                <span>{isFrench ? 'Mise à jour...' : 'Syncing...'}</span>
              </span>
            )}

            {cvSaveStatus !== 'idle' && (
              <span
                className={`anim-section-enter inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full font-medium border transition-colors duration-[var(--duration-fast)] ${
                  cvSaveStatus === 'saving'
                    ? 'text-status-warning bg-status-warning-subtle/80 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60'
                    : cvSaveStatus === 'saved'
                    ? 'text-status-success bg-status-success-subtle/80 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60'
                    : 'text-status-danger bg-status-danger-subtle/80 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60'
                }`}
              >
                {cvSaveStatus === 'saving' && <AppIcon icon={Loader2} size={11} className="animate-spin" />}
                {cvSaveStatus === 'saved' && <AppIcon icon={Check} size={11} className="anim-check-pop" />}
                {cvSaveStatus === 'error' && <AppIcon icon={AlertCircle} size={11} />}
                <span>
                  {cvSaveStatus === 'saving' && (isFrench ? 'Enregistrement...' : 'Saving...')}
                  {cvSaveStatus === 'saved' && (isFrench ? 'Enregistré' : 'Saved')}
                  {cvSaveStatus === 'error' && (isFrench ? 'Erreur' : 'Error')}
                </span>
              </span>
            )}
          </div>

          <PDFDownloadLink
            document={memoizedPdfDocument}
            fileName={
              previewTab === 'cv'
                ? `${resumeData.personalInfo.fullName.replace(/\s+/g, '_')}_Resume.pdf`
                : `${resumeData.personalInfo.fullName.replace(/\s+/g, '_')}_Cover_Letter.pdf`
            }
            onClick={handlePdfDownloadClick}
            className={`btn-press inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-[var(--radius-control)] shadow-2xs text-xs font-semibold shrink-0 cursor-pointer ${
              downloadedRecently
                ? 'bg-status-success text-white'
                : 'bg-accent hover:bg-accent-hover text-accent-foreground'
            }`}
          >
            {({ loading }) => (
              <>
                <AppIcon
                  icon={loading ? Loader2 : downloadedRecently ? Check : Download}
                  size={13}
                  className={
                    loading
                      ? 'animate-spin shrink-0'
                      : downloadedRecently
                      ? 'anim-check-pop shrink-0'
                      : 'shrink-0'
                  }
                />
                <span>
                  {loading
                    ? generatingPdfLabel
                    : downloadedRecently
                    ? isFrench
                      ? 'Téléchargé'
                      : 'Downloaded'
                    : downloadPdfLabel}
                </span>
              </>
            )}
          </PDFDownloadLink>
        </header>

        {/* Structured Popover Style Controls */}
        {shouldRenderStylePopover && (
          <div
            data-popover-state={isStylePopoverClosing ? 'closing' : 'open'}
            className={`absolute left-3 right-3 sm:left-5 sm:right-auto sm:w-[460px] top-full mt-2 z-30 origin-top-left ${
              isStylePopoverClosing ? 'anim-popover-out pointer-events-none' : 'anim-popover-in'
            }`}
          >
            <StyleControls
              settings={
                resumeData.styleSettings || {
                  template: 'classic',
                  themeColor: 'slate',
                  fontFamily: 'Helvetica',
                  fontSize: 'medium',
                }
              }
              onChange={(newSettings) =>
                onUpdateResumeData({ ...resumeData, styleSettings: newSettings })
              }
              language={resumeData.language}
              onClose={onToggleStyleControls}
            />
          </div>
        )}
      </div>

      {/* PDF Viewport or Empty Cover Letter Guidance */}
      <main className="flex-1 min-h-[420px] overflow-hidden p-0 bg-surface-muted/40 dark:bg-gray-950 flex flex-col transition-colors">
        {previewTab === 'cl' && coverLetterIsEmpty ? (
          <div className="anim-section-enter flex-1 flex items-center justify-center p-6 bg-surface-canvas dark:bg-gray-950">
            <EmptyState
              icon={Mail}
              lang={resumeData.language}
              className="max-w-md w-full"
              title={
                isFrench
                  ? 'Aucune lettre de motivation rédigée'
                  : 'No cover letter written yet'
              }
              description={
                isFrench
                  ? 'Rédigez ou générez votre lettre avec l’IA depuis la section Lettre de Motivation de l’éditeur pour visualiser son PDF ici.'
                  : 'Write or generate your cover letter with AI in the Cover Letter section of the editor to preview its PDF here.'
              }
              action={
                onGoToCoverLetterEditor
                  ? {
                      label: isFrench
                        ? 'Aller à la section Lettre de Motivation'
                        : 'Go to Cover Letter section',
                      onClick: onGoToCoverLetterEditor,
                      icon: PenLine,
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <>
            {previewTab === 'cv' && <ProfileValueEstimateCard resumeData={resumeData} />}
            <PDFViewer width="100%" height="100%" className="border-none flex-1 min-h-[420px]">
              {memoizedPdfDocument}
            </PDFViewer>
          </>
        )}
      </main>
      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={resumeData.language} />}
    </div>
  );
}
