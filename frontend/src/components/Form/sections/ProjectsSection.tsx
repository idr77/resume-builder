import type { FeatureKey } from '../../../types/billing';
import type { ResumeData } from '../../../types/resume';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { parseTechnicalEnvironmentTags } from '../../../utils/dossierMarkdownParser';
import { AppIcon } from '../../Common/AppIcon';
import { ProBadge } from '../../Billing/ProBadge';
import {
  ADD_ITEM_BTN_CLASS,
  DELETE_ICON_BTN_CLASS,
  INPUT_CLASS,
  ITEM_CARD_CLASS,
  LABEL_CLASS,
  SECTION_BODY_CLASS,
  SECTION_CARD_CLASS,
  SECTION_HEADER_CLASS,
  TEXTAREA_CLASS,
} from '../formStyles';

interface Props {
  isFr: boolean;
  data: ResumeData;
  openSection: string | null;
  toggleSection: (section: string) => void;
  isDcProAllowed: boolean;
  openUpgradeModal: (feature?: FeatureKey | null, customMessage?: string | null) => void;
  handleFieldChange: <K extends keyof ResumeData>(field: K, value: ResumeData[K]) => void;
}

export default function ProjectsSection({
  isFr,
  data,
  openSection,
  toggleSection,
  isDcProAllowed,
  openUpgradeModal,
  handleFieldChange,
}: Props) {
  return (
    <div className={SECTION_CARD_CLASS}>
      <button
        type="button"
        onClick={() => {
          if (!isDcProAllowed) {
            openUpgradeModal('skills_dossier');
            return;
          }
          toggleSection('projects');
        }}
        className={SECTION_HEADER_CLASS}
      >
        <span className="inline-flex items-center gap-2">
          <span>{isFr ? 'Projets (Dossier de compétences)' : 'Projects (Skills Dossier)'}</span>
          {!isDcProAllowed && <ProBadge />}
          {(data.projects || []).length > 0 && (
            <span className="text-xs font-normal text-ink-muted dark:text-gray-400">
              ({(data.projects || []).length})
            </span>
          )}
        </span>
        <AppIcon icon={openSection === 'projects' ? ChevronUp : ChevronDown} size={16} />
      </button>

      {openSection === 'projects' && isDcProAllowed && (
        <div className={`${SECTION_BODY_CLASS} space-y-3`}>
          {(data.projects || []).map((proj) => (
            <div key={proj.id} className={`${ITEM_CARD_CLASS} space-y-2.5`}>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    handleFieldChange(
                      'projects',
                      (data.projects || []).filter((p) => p.id !== proj.id)
                    )
                  }
                  className={DELETE_ICON_BTN_CLASS}
                  title={isFr ? 'Supprimer' : 'Delete'}
                  aria-label={isFr ? 'Supprimer le projet' : 'Delete project'}
                >
                  <AppIcon icon={Trash2} size={15} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>{isFr ? 'Nom du projet' : 'Project name'}</label>
                  <input
                    type="text"
                    value={proj.name}
                    onChange={(e) => {
                      const next = (data.projects || []).map((p) =>
                        p.id === proj.id ? { ...p, name: e.target.value } : p
                      );
                      handleFieldChange('projects', next);
                    }}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>{isFr ? 'Période' : 'Period'}</label>
                  <input
                    type="text"
                    value={proj.period || ''}
                    onChange={(e) => {
                      const next = (data.projects || []).map((p) =>
                        p.id === proj.id ? { ...p, period: e.target.value } : p
                      );
                      handleFieldChange('projects', next);
                    }}
                    placeholder="2024"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div>
                <label className={LABEL_CLASS}>{isFr ? 'Lien (optionnel)' : 'Link (optional)'}</label>
                <input
                  type="text"
                  value={proj.link || ''}
                  onChange={(e) => {
                    const next = (data.projects || []).map((p) =>
                      p.id === proj.id ? { ...p, link: e.target.value } : p
                    );
                    handleFieldChange('projects', next);
                  }}
                  placeholder="https://..."
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>{isFr ? 'Description' : 'Description'}</label>
                <textarea
                  value={proj.description}
                  onChange={(e) => {
                    const next = (data.projects || []).map((p) =>
                      p.id === proj.id ? { ...p, description: e.target.value } : p
                    );
                    handleFieldChange('projects', next);
                  }}
                  rows={2}
                  className={`${TEXTAREA_CLASS} resize-y`}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className={LABEL_CLASS}>
                    {isFr ? 'Outils & Environnement' : 'Tools & Environment'}
                  </label>
                  <input
                    type="text"
                    value={proj.technicalEnvironment || ''}
                    onChange={(e) => {
                      const next = (data.projects || []).map((p) =>
                        p.id === proj.id ? { ...p, technicalEnvironment: e.target.value } : p
                      );
                      handleFieldChange('projects', next);
                    }}
                    placeholder={isFr ? 'Ex: Figma, TypeScript, Vite...' : 'e.g. Figma, TypeScript, Vite...'}
                    className={INPUT_CLASS}
                  />
                  {proj.technicalEnvironment && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {parseTechnicalEnvironmentTags(proj.technicalEnvironment).map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-accent-subtle dark:bg-indigo-950/60 text-accent border border-accent-border/60 dark:border-indigo-800/60"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label className={LABEL_CLASS}>
                    {isFr ? 'Contexte fonctionnel' : 'Functional context'}
                  </label>
                  <input
                    type="text"
                    value={proj.functionalEnvironment || ''}
                    onChange={(e) => {
                      const next = (data.projects || []).map((p) =>
                        p.id === proj.id ? { ...p, functionalEnvironment: e.target.value } : p
                      );
                      handleFieldChange('projects', next);
                    }}
                    placeholder={isFr ? 'Objectif, secteur, public...' : 'Goal, industry, audience...'}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const next = [
                ...(data.projects || []),
                {
                  id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  name: '',
                  period: '',
                  description: '',
                  technicalEnvironment: '',
                  functionalEnvironment: '',
                  link: '',
                },
              ];
              handleFieldChange('projects', next);
            }}
            className={ADD_ITEM_BTN_CLASS}
          >
            <AppIcon icon={Plus} size={14} />
            <span>{isFr ? 'Ajouter un projet' : 'Add project'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
