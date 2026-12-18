import type { ResumeData } from '../../../types/resume';
import type { FormTranslation } from './types';
import { ChevronDown, ChevronUp, Eye, Pencil } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import {
  PREVIEW_BOX_CLASS,
  SECTION_BODY_CLASS,
  SECTION_CARD_CLASS,
  SECTION_HEADER_CLASS,
  SEGMENTED_GROUP_CLASS,
  TEXTAREA_CLASS,
  getSegmentedBtnClass,
} from '../formStyles';

interface Props {
  isFr: boolean;
  t: FormTranslation;
  data: ResumeData;
  openSection: string | null;
  toggleSection: (section: string) => void;
  summaryMode: 'edit' | 'preview';
  setSummaryMode: (mode: 'edit' | 'preview') => void;
  handleFieldChange: <K extends keyof ResumeData>(field: K, value: ResumeData[K]) => void;
}

export default function SummarySection({
  isFr,
  t,
  data,
  openSection,
  toggleSection,
  summaryMode,
  setSummaryMode,
  handleFieldChange,
}: Props) {
  return (
    <div className={SECTION_CARD_CLASS}>
      <button
        type="button"
        aria-expanded={openSection === 'summary'}
        className={SECTION_HEADER_CLASS}
        onClick={() => toggleSection('summary')}
      >
        <span>{t.summary}</span>
        <AppIcon
          icon={openSection === 'summary' ? ChevronUp : ChevronDown}
          size={17}
          className="text-ink-muted dark:text-gray-400 shrink-0"
        />
      </button>
      {openSection === 'summary' && (
        <div className={`${SECTION_BODY_CLASS} space-y-2.5`}>
          <div className="flex justify-end">
            <div className={SEGMENTED_GROUP_CLASS}>
              <button
                type="button"
                onClick={() => setSummaryMode('edit')}
                className={getSegmentedBtnClass(summaryMode === 'edit')}
              >
                <AppIcon icon={Pencil} size={12} />
                <span>{isFr ? 'Modifier' : 'Edit'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSummaryMode('preview')}
                className={getSegmentedBtnClass(summaryMode === 'preview')}
              >
                <AppIcon icon={Eye} size={12} />
                <span>{isFr ? 'Aperçu' : 'Preview'}</span>
              </button>
            </div>
          </div>

          {summaryMode === 'edit' ? (
            <textarea
              value={data.summary}
              onChange={(e) => handleFieldChange('summary', e.target.value)}
              rows={4}
              className={`${TEXTAREA_CLASS} resize-y`}
              placeholder={t.summaryPlaceholder}
            />
          ) : (
            <div className={`${PREVIEW_BOX_CLASS} min-h-[104px]`}>
              {data.summary ? (
                <MarkdownRenderer content={data.summary} />
              ) : (
                <span className="text-ink-muted dark:text-gray-500 italic text-xs">
                  {isFr ? 'Aucun résumé rédigé.' : 'No summary written.'}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
