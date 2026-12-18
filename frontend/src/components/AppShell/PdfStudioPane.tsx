import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';
import { AppIcon, type WorkflowNavTab } from '../Common/AppIcon';

const PdfStudio = lazy(() => import('../Preview/PdfStudio'));

interface PdfStudioPaneProps {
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
  onGoToCoverLetterEditor: () => void;
  onNavigateWorkflow: (nextTab: WorkflowNavTab) => void;
}

export function PdfStudioPane({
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
}: PdfStudioPaneProps) {
  const t = getTranslation(resumeData.language).appShell;
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex flex-col items-center justify-center bg-surface-subtle dark:bg-gray-950 text-ink-muted dark:text-gray-400 gap-2.5 p-6">
          <AppIcon icon={Loader2} size={22} className="animate-spin text-accent" />
          <span className="text-xs font-medium">
            {t.loadingPdfStudio}
          </span>
        </div>
      }
    >
      <PdfStudio
        resumeData={resumeData}
        debouncedResumeData={debouncedResumeData}
        onUpdateResumeData={onUpdateResumeData}
        previewTab={previewTab}
        onPreviewTabChange={onPreviewTabChange}
        showStyleControls={showStyleControls}
        onToggleStyleControls={onToggleStyleControls}
        isGeneratingPreview={isGeneratingPreview}
        cvSaveStatus={cvSaveStatus}
        generatingPdfLabel={generatingPdfLabel}
        downloadPdfLabel={downloadPdfLabel}
        compactHeader={compactHeader}
        onGoToCoverLetterEditor={onGoToCoverLetterEditor}
        onNavigateWorkflow={onNavigateWorkflow}
      />
    </Suspense>
  );
}
