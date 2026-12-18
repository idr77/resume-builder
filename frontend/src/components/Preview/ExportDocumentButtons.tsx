import { useState } from 'react';
import { FileDown, FileType, Loader2 } from 'lucide-react';
import type { Language, ResumeData } from '../../types/resume';
import { getTranslation } from '../../i18n/translations';
import { AppIcon } from '../Common/AppIcon';
import { buildDocxBytes, buildResumeExportFileName } from '../../utils/docxExport';
import { buildResumePlainText, buildResumeTxtFileName } from '../../utils/plainTextExport';
import type { ToastInput } from '../../utils/toastQueue';

export interface ExportDocumentButtonsProps {
  /** Données CV déjà filtrées par la sélection de contenu du Studio PDF (`pdfFilter`). */
  data: ResumeData;
  language: Language;
  /** Callback de notification (toast) fourni par le Studio PDF. */
  onNotify: (toast: ToastInput) => void;
}

const BUTTON_CLASS =
  'btn-press inline-flex items-center justify-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-[var(--radius-control)] text-xs font-medium border cursor-pointer bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800 disabled:opacity-60 disabled:cursor-not-allowed';

/**
 * Boutons « Exporter DOCX » / « Exporter TXT » de la vue CV du Studio PDF (Lot 11).
 * Génération 100 % client (aucune dépendance ajoutée) avec téléchargement Blob.
 */
export default function ExportDocumentButtons({ data, language, onNotify }: ExportDocumentButtonsProps) {
  const t = getTranslation(language).exportDoc;
  const [exportingFormat, setExportingFormat] = useState<'docx' | 'txt' | null>(null);

  const handleExport = (format: 'docx' | 'txt') => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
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
      onNotify({ variant: 'success', message: format === 'docx' ? t.docxSuccess : t.txtSuccess });
    } catch {
      onNotify({ variant: 'error', message: t.exportError });
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => handleExport('docx')}
        disabled={exportingFormat !== null}
        aria-busy={exportingFormat === 'docx'}
        title={t.exportAria.replace('{format}', 'DOCX')}
        className={BUTTON_CLASS}
      >
        <AppIcon
          icon={exportingFormat === 'docx' ? Loader2 : FileDown}
          size={13}
          className={`shrink-0 ${exportingFormat === 'docx' ? 'animate-spin' : ''}`}
        />
        <span>{exportingFormat === 'docx' ? t.exporting : t.exportDocx}</span>
      </button>
      <button
        type="button"
        onClick={() => handleExport('txt')}
        disabled={exportingFormat !== null}
        aria-busy={exportingFormat === 'txt'}
        title={t.exportAria.replace('{format}', 'TXT')}
        className={BUTTON_CLASS}
      >
        <AppIcon
          icon={exportingFormat === 'txt' ? Loader2 : FileType}
          size={13}
          className={`shrink-0 ${exportingFormat === 'txt' ? 'animate-spin' : ''}`}
        />
        <span>{exportingFormat === 'txt' ? t.exporting : t.exportTxt}</span>
      </button>
    </>
  );
}
