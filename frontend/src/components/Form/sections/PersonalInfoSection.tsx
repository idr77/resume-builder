import type { FeatureKey } from '../../../types/billing';
import type { ResumeData } from '../../../types/resume';
import type { FormTranslation } from './types';
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { ProBadge } from '../../Billing/ProBadge';
import {
  INPUT_CLASS,
  INPUT_ERROR_CLASS,
  LABEL_CLASS,
  SECTION_BODY_CLASS,
  SECTION_CARD_CLASS,
  SECTION_HEADER_CLASS,
} from '../formStyles';

interface Props {
  isSimpleMode: boolean;
  isFr: boolean;
  t: FormTranslation;
  data: ResumeData;
  openSection: string | null;
  toggleSection: (section: string) => void;
  handlePersonalInfoChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handlePhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isCompressingPhoto: boolean;
  isDcProAllowed: boolean;
  openUpgradeModal: (feature?: FeatureKey | null, customMessage?: string | null) => void;
}

export default function PersonalInfoSection({
  isSimpleMode,
  isFr,
  t,
  data,
  openSection,
  toggleSection,
  handlePersonalInfoChange,
  handlePhotoUpload,
  isCompressingPhoto,
  isDcProAllowed,
  openUpgradeModal,
}: Props) {
  return (
    <div className={SECTION_CARD_CLASS}>
      <button
        type="button"
        aria-expanded={openSection === 'personal'}
        className={SECTION_HEADER_CLASS}
        onClick={() => toggleSection('personal')}
      >
        <span>{t.personalInfo}</span>
        <AppIcon
          icon={openSection === 'personal' ? ChevronUp : ChevronDown}
          size={17}
          className="text-ink-muted dark:text-gray-400 shrink-0"
        />
      </button>
      {openSection === 'personal' && (
        <div className={`${SECTION_BODY_CLASS} grid grid-cols-2 gap-4`}>
          <div className="col-span-2 sm:col-span-1">
            <label className={LABEL_CLASS}>{t.fullName}</label>
            <input
              type="text"
              name="fullName"
              value={data.personalInfo.fullName}
              onChange={handlePersonalInfoChange}
              className={INPUT_CLASS}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={LABEL_CLASS}>{t.jobTitle}</label>
            <input
              type="text"
              name="jobTitle"
              value={data.personalInfo.jobTitle}
              onChange={handlePersonalInfoChange}
              className={INPUT_CLASS}
            />
          </div>
          {!isSimpleMode && (
            <div className="col-span-2 sm:col-span-1">
              <label className={`${LABEL_CLASS} flex items-center gap-1.5`}>
                <span>{isFr ? "Années d'expérience (DC)" : 'Years of experience (DC)'}</span>
                {!isDcProAllowed && <ProBadge />}
              </label>
              <input
                type="text"
                name="yearsOfExperience"
                value={data.personalInfo.yearsOfExperience || ''}
                readOnly={!isDcProAllowed}
                onClick={() => {
                  if (!isDcProAllowed) openUpgradeModal('skills_dossier');
                }}
                onChange={handlePersonalInfoChange}
                placeholder={isFr ? 'ex: 9 ans' : 'e.g. 9 years'}
                className={INPUT_CLASS}
              />
            </div>
          )}
          <div className="col-span-2 sm:col-span-1">
            <label className={LABEL_CLASS}>
              {t.email} <span className="text-status-danger">*</span>
            </label>
            <input
              type="email"
              name="email"
              value={data.personalInfo.email}
              onChange={handlePersonalInfoChange}
              className={!data.personalInfo.email ? INPUT_ERROR_CLASS : INPUT_CLASS}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={LABEL_CLASS}>
              {t.phone} <span className="text-status-danger">*</span>
            </label>
            <input
              type="tel"
              name="phone"
              value={data.personalInfo.phone}
              onChange={handlePersonalInfoChange}
              className={!data.personalInfo.phone ? INPUT_ERROR_CLASS : INPUT_CLASS}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={LABEL_CLASS}>{t.location}</label>
            <input
              type="text"
              name="location"
              value={data.personalInfo.location}
              onChange={handlePersonalInfoChange}
              className={INPUT_CLASS}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={LABEL_CLASS}>{t.linkedin}</label>
            <input
              type="text"
              name="linkedin"
              value={data.personalInfo.linkedin || ''}
              onChange={handlePersonalInfoChange}
              className={INPUT_CLASS}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={LABEL_CLASS}>{t.portfolio}</label>
            <input
              type="text"
              name="portfolio"
              value={data.personalInfo.portfolio || ''}
              onChange={handlePersonalInfoChange}
              className={INPUT_CLASS}
            />
          </div>
          <div className="col-span-2">
            <label className={`${LABEL_CLASS} flex items-center gap-2`}>
              <span>{t.photoUpload}</span>
              {isCompressingPhoto && (
                <AppIcon icon={Loader2} size={14} className="animate-spin text-accent" />
              )}
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                disabled={isCompressingPhoto}
                className="flex-1 text-xs text-ink-secondary dark:text-gray-300 bg-white dark:bg-gray-950 border border-border-default dark:border-gray-700 p-1.5 rounded-[var(--radius-control)] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-accent-border dark:file:border-indigo-800/80 file:text-xs file:font-semibold file:bg-accent-subtle dark:file:bg-indigo-950/60 file:text-accent hover:file:bg-accent-subtle/80 dark:hover:file:bg-indigo-900/60 cursor-pointer disabled:opacity-50 transition-colors duration-[var(--duration-fast)]"
              />
              <input
                type="text"
                name="photoUrl"
                value={data.personalInfo.photoUrl || ''}
                onChange={handlePersonalInfoChange}
                placeholder={t.photoPlaceholder}
                className={`flex-1 ${INPUT_CLASS}`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
