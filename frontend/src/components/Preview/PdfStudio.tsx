import { useMemo } from 'react';
import { PDFViewer, PDFDownloadLink } from '@react-pdf/renderer';
import { Loader2, Palette, ChevronDown } from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import PDFTemplate from './PDFTemplate';
import CoverLetterPDFTemplate from './CoverLetterPDFTemplate';
import StyleControls from './StyleControls';

interface PdfStudioProps {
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
}: PdfStudioProps) {
  const memoizedPdfDocument = useMemo(() => {
    return previewTab === 'cv'
      ? <PDFTemplate data={debouncedResumeData} template={debouncedResumeData.styleSettings?.template || 'classic'} />
      : <CoverLetterPDFTemplate data={debouncedResumeData} />;
  }, [debouncedResumeData, previewTab]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-gray-100 dark:bg-gray-950 transition-colors">
      <header className={`${compactHeader ? 'px-3 py-1.5' : 'px-3 sm:px-6 py-2.5 sm:py-3'} border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-xs flex flex-wrap items-center justify-between gap-2 transition-colors shrink-0`}>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Tab switch: CV vs Lettre */}
          <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => onPreviewTabChange('cv')}
              className={`px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                previewTab === 'cv'
                  ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              📄 {resumeData.language === 'fr' ? 'Mon CV' : 'My CV'}
            </button>
            <button
              type="button"
              onClick={() => onPreviewTabChange('cl')}
              className={`px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                previewTab === 'cl'
                  ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              ✉️ {resumeData.language === 'fr' ? 'Lettre' : 'Cover Letter'}
            </button>
          </div>

          {/* Toggle Style Controls Button */}
          {previewTab === 'cv' && (
            <button
              type="button"
              onClick={onToggleStyleControls}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                showStyleControls
                  ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700'
                  : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
              }`}
              title={resumeData.language === 'fr' ? 'Ajuster les styles, couleurs et modèles' : 'Adjust styles and templates'}
            >
              <Palette size={13} className="text-indigo-500" />
              <span>Style &amp; Design</span>
              <ChevronDown size={12} className={`transition-transform duration-200 ${showStyleControls ? 'rotate-180' : ''}`} />
            </button>
          )}

          {isGeneratingPreview && (
            <span className="flex items-center gap-1.5 text-[10px] text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded-full font-medium border border-indigo-100 dark:border-indigo-900/50 animate-pulse">
              <Loader2 size={11} className="animate-spin text-indigo-500" />
              <span>{resumeData.language === 'fr' ? 'Calcul...' : 'Syncing...'}</span>
            </span>
          )}

          {cvSaveStatus !== 'idle' && (
            <span className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
              cvSaveStatus === 'saving'
                ? 'text-amber-600 bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60 animate-pulse'
                : cvSaveStatus === 'saved'
                ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
                : 'text-red-600 bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/60'
            }`}>
              <span>
                {cvSaveStatus === 'saving' && (resumeData.language === 'fr' ? 'Enregistrement...' : 'Saving...')}
                {cvSaveStatus === 'saved' && (resumeData.language === 'fr' ? 'Enregistré' : 'Saved')}
                {cvSaveStatus === 'error' && (resumeData.language === 'fr' ? 'Erreur' : 'Error')}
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
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 sm:px-4 py-1.5 rounded-lg shadow-xs text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer"
        >
          {({ loading }) => (loading ? generatingPdfLabel : downloadPdfLabel)}
        </PDFDownloadLink>
      </header>

      {/* Collapsible Style Controls */}
      {previewTab === 'cv' && showStyleControls && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-150 border-b border-gray-200 dark:border-gray-800">
          <StyleControls
            settings={resumeData.styleSettings || {
              template: 'classic',
              themeColor: 'slate',
              fontFamily: 'Helvetica',
              fontSize: 'medium',
            }}
            onChange={(newSettings) => onUpdateResumeData({ ...resumeData, styleSettings: newSettings })}
            language={resumeData.language}
          />
        </div>
      )}

      {/* PDF Viewport */}
      <main className="flex-1 min-h-[420px] overflow-hidden p-0 bg-gray-200 dark:bg-gray-900 flex flex-col transition-colors">
        <PDFViewer width="100%" height="100%" className="border-none flex-1 min-h-[420px]">
          {memoizedPdfDocument}
        </PDFViewer>
      </main>
    </div>
  );
}
