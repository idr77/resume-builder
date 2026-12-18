import type { Dispatch, SetStateAction } from 'react';
import type { ResumeData } from '../../../types/resume';
import type { ArrayField, ArrayItem, FormTranslation } from './types';
import { ChevronDown, ChevronUp, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import {
  ADD_ITEM_BTN_CLASS,
  DELETE_ICON_BTN_CLASS,
  INPUT_CLASS,
  ITEM_CARD_CLASS,
  LABEL_CLASS,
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
  updateArrayItem: (field: ArrayField, id: string, updatedFields: Partial<ArrayItem>) => void;
  removeArrayItem: (field: ArrayField, id: string) => void;
  addArrayItem: (field: ArrayField, newItem: ArrayItem) => void;
  eduModes: Record<string, 'edit' | 'preview'>;
  setEduModes: Dispatch<SetStateAction<Record<string, 'edit' | 'preview'>>>;
}

export default function EducationSection({
  isFr,
  t,
  data,
  openSection,
  toggleSection,
  updateArrayItem,
  removeArrayItem,
  addArrayItem,
  eduModes,
  setEduModes,
}: Props) {
  return (
    <div className={SECTION_CARD_CLASS}>
      <button
        type="button"
        aria-expanded={openSection === 'education'}
        className={SECTION_HEADER_CLASS}
        onClick={() => toggleSection('education')}
      >
        <span className="flex items-center gap-2">
          <span>{t.education}</span>
          {data.education.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400">
              {data.education.length}
            </span>
          )}
        </span>
        <AppIcon
          icon={openSection === 'education' ? ChevronUp : ChevronDown}
          size={17}
          className="text-ink-muted dark:text-gray-400 shrink-0"
        />
      </button>
      {openSection === 'education' && (
        <div className={`${SECTION_BODY_CLASS} space-y-4`}>
          {data.education.map((edu) => (
            <div key={edu.id} className={ITEM_CARD_CLASS}>
              <button
                type="button"
                onClick={() => removeArrayItem('education', edu.id)}
                className={`absolute top-3 right-3 ${DELETE_ICON_BTN_CLASS}`}
                title={isFr ? 'Supprimer cette formation' : 'Delete education'}
                aria-label={isFr ? 'Supprimer cette formation' : 'Delete education'}
              >
                <AppIcon icon={Trash2} size={15} />
              </button>
              <div className="grid grid-cols-2 gap-3.5 pr-7 sm:pr-0">
                <div className="col-span-2 sm:col-span-1">
                  <label className={LABEL_CLASS}>{t.school}</label>
                  <input
                    type="text"
                    value={edu.school}
                    onChange={(e) => updateArrayItem('education', edu.id, { school: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 sm:pr-8">
                  <label className={LABEL_CLASS}>{t.degree}</label>
                  <input
                    type="text"
                    value={edu.degree}
                    onChange={(e) => updateArrayItem('education', edu.id, { degree: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="col-span-1">
                  <label className={LABEL_CLASS}>{t.startDate}</label>
                  <input
                    type="text"
                    placeholder="YYYY"
                    value={edu.startDate}
                    onChange={(e) => updateArrayItem('education', edu.id, { startDate: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="col-span-1">
                  <label className={LABEL_CLASS}>{t.endDate}</label>
                  <input
                    type="text"
                    placeholder="YYYY"
                    value={edu.endDate}
                    onChange={(e) => updateArrayItem('education', edu.id, { endDate: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="col-span-2">
                  <div className="flex justify-between items-center gap-2 mb-1.5">
                    <label className="block text-xs font-medium text-ink-secondary dark:text-gray-300">
                      Description
                    </label>
                    <div className={SEGMENTED_GROUP_CLASS}>
                      <button
                        type="button"
                        onClick={() => setEduModes(prev => ({ ...prev, [edu.id]: 'edit' }))}
                        className={getSegmentedBtnClass(eduModes[edu.id] !== 'preview')}
                      >
                        <AppIcon icon={Pencil} size={11} />
                        <span>{isFr ? 'Modifier' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEduModes(prev => ({ ...prev, [edu.id]: 'preview' }))}
                        className={getSegmentedBtnClass(eduModes[edu.id] === 'preview')}
                      >
                        <AppIcon icon={Eye} size={11} />
                        <span>{isFr ? 'Aperçu' : 'Preview'}</span>
                      </button>
                    </div>
                  </div>

                  {eduModes[edu.id] === 'preview' ? (
                    <div className={`${PREVIEW_BOX_CLASS} min-h-[72px]`}>
                      {edu.description ? (
                        <MarkdownRenderer content={edu.description} />
                      ) : (
                        <span className="text-ink-muted dark:text-gray-500 italic text-xs">
                          {isFr ? 'Aucune description rédigée.' : 'No description written.'}
                        </span>
                      )}
                    </div>
                  ) : (
                    <textarea
                      value={edu.description}
                      onChange={(e) => updateArrayItem('education', edu.id, { description: e.target.value })}
                      rows={3}
                      className={`${TEXTAREA_CLASS} resize-y`}
                    />
                  )}
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              addArrayItem('education', {
                id: Date.now().toString(),
                school: '',
                degree: '',
                startDate: '',
                endDate: '',
                description: '',
              })
            }
            className={ADD_ITEM_BTN_CLASS}
          >
            <AppIcon icon={Plus} size={15} />
            <span>{t.addEducation}</span>
          </button>
        </div>
      )}
    </div>
  );
}
