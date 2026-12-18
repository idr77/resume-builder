import { useEffect, useMemo, useRef, useState } from 'react';
import { PDFViewer, PDFDownloadLink } from '@react-pdf/renderer';
import {
  AlertCircle,
  Briefcase,
  Check,
  ChevronDown,
  Download,
  FileDown,
  FileText,
  FileType,
  Filter,
  Loader2,
  Mail,
  Palette,
  PenLine,
} from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import PDFTemplate from './PDFTemplate';
import DossierCompetencesPDFTemplate from './DossierCompetencesPDFTemplate';
import CoverLetterPDFTemplate from './CoverLetterPDFTemplate';
import StyleControls from './StyleControls';
import { AppIcon, type WorkflowNavTab } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import { useAnimatedPresence, useTemporaryFlag } from '../../utils/useAnimatedPresence';
import { ProfileValueEstimateCard } from './ProfileValueEstimateCard';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { getTranslation } from '../../i18n/translations';
import { ProBadge } from '../Billing/ProBadge';
import {
  createDefaultPdfSelection,
  filterResumeDataForPdf,
  isCoverLetterEmpty,
  type PdfContentSelection,
} from '../../utils/pdfFilter';
import { buildDocxBytes, buildResumeExportFileName } from '../../utils/docxExport';
import { buildResumePlainText, buildResumeTxtFileName } from '../../utils/plainTextExport';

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
  const t = getTranslation(resumeData.language).pdfStudio.studio;
  const exportT = getTranslation(resumeData.language).exportDoc;
  const stylePopoverContainerRef = useRef<HTMLDivElement | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'docx' | 'txt' | null>(null);
  const coverLetterIsEmpty = isCoverLetterEmpty(resumeData.coverLetter);
  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const [downloadedRecently, triggerDownloadedRecently] = useTemporaryFlag(2000);
  const {
    shouldRender: shouldRenderStylePopover,
    isClosing: isStylePopoverClosing,
  } = useAnimatedPresence(previewTab === 'cv' && showStyleControls, 120);

  const handleExportDocument = async (format: 'docx' | 'txt') => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      // Laisse le navigateur peindre l'état « Export… » avant le calcul synchrone.
      await new Promise((resolve) => setTimeout(resolve, 0));
      const source = filteredDebouncedData;
      // Copie défensive : les builders d'export ne reçoivent jamais les objets mémoïsés du rendu.
      const data: ResumeData = {
        ...source,
        personalInfo: { ...source.personalInfo },
        experience: source.experience.map((e) => ({ ...e })),
        education: source.education.map((e) => ({ ...e })),
        skills: source.skills.map((s) => ({ ...s })),
        resumeLanguages: source.resumeLanguages.map((l) => ({ ...l })),
        interests: source.interests.map((i) => ({ ...i })),
        projects: (source.projects ?? []).map((p) => ({ ...p })),
      };
      const fileName = format === 'docx' ? buildResumeExportFileName(data, 'docx') : buildResumeTxtFileName(data);
      const blob =
        format === 'docx'
          ? new Blob([buildDocxBytes(data).slice().buffer as ArrayBuffer], {
              type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            })
          : new Blob([buildResumePlainText(data)], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      pushToast({
        variant: 'success',
        message: format === 'docx' ? exportT.docxSuccess : exportT.txtSuccess,
      });
    } catch {
      pushToast({ variant: 'error', message: exportT.exportError });
    } finally {
      setExportingFormat(null);
    }
  };

  const handlePdfDownloadClick = () => {
    triggerDownloadedRecently();
    pushToast({
      variant: 'success',
      message: previewTab === 'cv' ? t.cvDownloaded : t.coverLetterDownloaded,
      action: onNavigateWorkflow
        ? {
            label: t.trackApplication,
            onClick: () => onNavigateWorkflow('tracker'),
          }
        : undefined,
    });
  };

  const [cvOrDc, setCvOrDc] = useState<'cv' | 'dc'>('cv');
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const isDcProAllowed = canUseFeature('skills_dossier');
  const [showContentFilter, setShowContentFilter] = useState(false);
  const [rawContentSelection, setContentSelection] = useState<PdfContentSelection>(() =>
    createDefaultPdfSelection(resumeData)
  );

  // Keep selection in sync when new items are added to the profile.
  // Derived during render (instead of filtering state inside an effect) to avoid
  // cascading renders while preserving the exact same filtered selection.
  const contentSelection = useMemo<PdfContentSelection>(() => {
    const expIds = new Set(resumeData.experience.map((e) => e.id));
    const projIds = new Set((resumeData.projects || []).map((p) => p.id));
    const eduIds = new Set(resumeData.education.map((ed) => ed.id));
    return {
      experienceIds: rawContentSelection.experienceIds.filter((id) => expIds.has(id)),
      projectIds: rawContentSelection.projectIds.filter((id) => projIds.has(id)),
      educationIds: rawContentSelection.educationIds.filter((id) => eduIds.has(id)),
    };
  }, [rawContentSelection, resumeData.experience, resumeData.projects, resumeData.education]);

  const filteredDebouncedData = useMemo(
    () => filterResumeDataForPdf(debouncedResumeData, contentSelection),
    [debouncedResumeData, contentSelection]
  );

  const memoizedPdfDocument = useMemo(() => {
    if (previewTab === 'cl') {
      return <CoverLetterPDFTemplate data={debouncedResumeData} />;
    }
    return cvOrDc === 'dc' ? (
      <DossierCompetencesPDFTemplate data={filteredDebouncedData} />
    ) : (
      <PDFTemplate
        data={filteredDebouncedData}
        template={filteredDebouncedData.styleSettings?.template || 'classic'}
      />
    );
  }, [debouncedResumeData, filteredDebouncedData, previewTab, cvOrDc]);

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
              aria-label={t.documentPreview}
            >
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'cv' && cvOrDc === 'cv'}
                onClick={() => {
                  setCvOrDc('cv');
                  onPreviewTabChange('cv');
                }}
                className={`btn-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  previewTab === 'cv' && cvOrDc === 'cv'
                    ? 'bg-surface-card dark:bg-gray-800 text-accent shadow-2xs ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100'
                }`}
              >
                <AppIcon icon={FileText} size={13} className="shrink-0" />
                <span>{t.myCv}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'cv' && cvOrDc === 'dc'}
                onClick={() => {
                  if (!isDcProAllowed) {
                    openUpgradeModal('skills_dossier');
                    return;
                  }
                  setCvOrDc('dc');
                  onPreviewTabChange('cv');
                }}
                className={`btn-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  previewTab === 'cv' && cvOrDc === 'dc'
                    ? 'bg-surface-card dark:bg-gray-800 text-accent shadow-2xs ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100'
                }`}
              >
                <AppIcon icon={Briefcase} size={13} className="shrink-0" />
                <span>{t.skillsDossierTab}</span>
                {!isDcProAllowed && <ProBadge />}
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
                <span>{t.coverLetterTab}</span>
              </button>
            </div>

            {previewTab === 'cv' && (
              <button
                type="button"
                aria-expanded={showContentFilter}
                onClick={() => setShowContentFilter((v) => !v)}
                className={`btn-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium cursor-pointer border ${
                  showContentFilter
                    ? 'bg-accent-subtle text-accent border-accent-border'
                    : 'bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800'
                }`}
              >
                <AppIcon icon={Filter} size={13} className="shrink-0" />
                <span>{t.content}</span>
              </button>
            )}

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
                title={t.adjustStyles}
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
                <span>{t.syncing}</span>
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
                  {cvSaveStatus === 'saving' && t.saving}
                  {cvSaveStatus === 'saved' && t.saved}
                  {cvSaveStatus === 'error' && t.error}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {previewTab === 'cv' && cvOrDc === 'cv' && (
              <>
                <button
                  type="button"
                  onClick={() => void handleExportDocument('docx')}
                  disabled={exportingFormat !== null}
                  aria-busy={exportingFormat === 'docx'}
                  title={exportT.exportAria.replace('{format}', 'DOCX')}
                  className="btn-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium border cursor-pointer bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <AppIcon
                    icon={exportingFormat === 'docx' ? Loader2 : FileDown}
                    size={13}
                    className={`shrink-0 ${exportingFormat === 'docx' ? 'animate-spin' : ''}`}
                  />
                  <span>{exportingFormat === 'docx' ? exportT.exporting : exportT.exportDocx}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportDocument('txt')}
                  disabled={exportingFormat !== null}
                  aria-busy={exportingFormat === 'txt'}
                  title={exportT.exportAria.replace('{format}', 'TXT')}
                  className="btn-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium border cursor-pointer bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <AppIcon
                    icon={exportingFormat === 'txt' ? Loader2 : FileType}
                    size={13}
                    className={`shrink-0 ${exportingFormat === 'txt' ? 'animate-spin' : ''}`}
                  />
                  <span>{exportingFormat === 'txt' ? exportT.exporting : exportT.exportTxt}</span>
                </button>
              </>
            )}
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
                    ? t.downloaded
                    : downloadPdfLabel}
                </span>
              </>
            )}
          </PDFDownloadLink>
          </div>
        </header>

        {previewTab === 'cv' && showContentFilter && (
          <div className="px-4 py-3 border-b border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold text-ink dark:text-gray-100">
                {t.selectContent}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setContentSelection(createDefaultPdfSelection(resumeData))}
                  className="text-accent hover:underline font-medium"
                >
                  {t.selectAll}
                </button>
                <span className="text-ink-muted">·</span>
                <button
                  type="button"
                  onClick={() =>
                    setContentSelection({ experienceIds: [], projectIds: [], educationIds: [] })
                  }
                  className="text-ink-muted dark:text-gray-400 hover:underline"
                >
                  {t.deselectAll}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Experiences */}
              <div className="space-y-1">
                <div className="font-medium text-ink-secondary dark:text-gray-300">
                  {t.experiences} ({contentSelection.experienceIds.length}/
                  {resumeData.experience.length})
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                  {resumeData.experience.map((exp) => {
                    const checked = contentSelection.experienceIds.includes(exp.id);
                    return (
                      <label key={exp.id} className="flex items-center gap-1.5 cursor-pointer text-ink dark:text-gray-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setContentSelection((prev) => ({
                              ...prev,
                              experienceIds: e.target.checked
                                ? [...prev.experienceIds, exp.id]
                                : prev.experienceIds.filter((id) => id !== exp.id),
                            }))
                          }
                          className="rounded border-border-default dark:border-gray-600 text-accent"
                        />
                        <span className="truncate">{exp.company || exp.role}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Projects */}
              <div className="space-y-1">
                <div className="font-medium text-ink-secondary dark:text-gray-300">
                  {t.projects} ({contentSelection.projectIds.length}/
                  {(resumeData.projects || []).length})
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                  {(resumeData.projects || []).map((proj) => {
                    const checked = contentSelection.projectIds.includes(proj.id);
                    return (
                      <label key={proj.id} className="flex items-center gap-1.5 cursor-pointer text-ink dark:text-gray-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setContentSelection((prev) => ({
                              ...prev,
                              projectIds: e.target.checked
                                ? [...prev.projectIds, proj.id]
                                : prev.projectIds.filter((id) => id !== proj.id),
                            }))
                          }
                          className="rounded border-border-default dark:border-gray-600 text-accent"
                        />
                        <span className="truncate">{proj.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Education */}
              <div className="space-y-1">
                <div className="font-medium text-ink-secondary dark:text-gray-300">
                  {t.education} ({contentSelection.educationIds.length}/
                  {resumeData.education.length})
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                  {resumeData.education.map((edu) => {
                    const checked = contentSelection.educationIds.includes(edu.id);
                    return (
                      <label key={edu.id} className="flex items-center gap-1.5 cursor-pointer text-ink dark:text-gray-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setContentSelection((prev) => ({
                              ...prev,
                              educationIds: e.target.checked
                                ? [...prev.educationIds, edu.id]
                                : prev.educationIds.filter((id) => id !== edu.id),
                            }))
                          }
                          className="rounded border-border-default dark:border-gray-600 text-accent"
                        />
                        <span className="truncate">{edu.degree || edu.school}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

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
              title={t.noCoverLetterTitle}
              description={t.noCoverLetterDescription}
              action={
                onGoToCoverLetterEditor
                  ? {
                      label: t.goToCoverLetter,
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
