import type { Dispatch, SetStateAction } from 'react';
import type { FeatureKey } from '../../../types/billing';
import type { ResumeData } from '../../../types/resume';
import type { ArrayField, ArrayItem, FormTranslation } from './types';
import { ChevronDown, ChevronUp, Eye, EyeOff, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { parseTechnicalEnvironmentTags } from '../../../utils/dossierMarkdownParser';
import { AppIcon } from '../../Common/AppIcon';
import { ProBadge } from '../../Billing/ProBadge';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import {
  ADD_ITEM_BTN_CLASS,
  AI_SECONDARY_BTN_CLASS,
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
  isSimpleMode: boolean;
  isDcProAllowed: boolean;
  openUpgradeModal: (feature?: FeatureKey | null, customMessage?: string | null) => void;
  updateArrayItem: (field: ArrayField, id: string, updatedFields: Partial<ArrayItem>) => void;
  removeArrayItem: (field: ArrayField, id: string) => void;
  addArrayItem: (field: ArrayField, newItem: ArrayItem) => void;
  expModes: Record<string, 'edit' | 'preview'>;
  setExpModes: Dispatch<SetStateAction<Record<string, 'edit' | 'preview'>>>;
  openExpDc: Record<string, boolean>;
  setOpenExpDc: Dispatch<SetStateAction<Record<string, boolean>>>;
  setRewriteIndex: (id: string) => void;
}

export default function ExperienceSection({
  isFr,
  t,
  data,
  openSection,
  toggleSection,
  isSimpleMode,
  isDcProAllowed,
  openUpgradeModal,
  updateArrayItem,
  removeArrayItem,
  addArrayItem,
  expModes,
  setExpModes,
  openExpDc,
  setOpenExpDc,
  setRewriteIndex,
}: Props) {
  return (
    <div className={SECTION_CARD_CLASS}>
      <button
        type="button"
        aria-expanded={openSection === 'experience'}
        className={SECTION_HEADER_CLASS}
        onClick={() => toggleSection('experience')}
      >
        <span className="flex items-center gap-2">
          <span>{t.experience}</span>
          {data.experience.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400">
              {data.experience.length}
            </span>
          )}
        </span>
        <AppIcon
          icon={openSection === 'experience' ? ChevronUp : ChevronDown}
          size={17}
          className="text-ink-muted dark:text-gray-400 shrink-0"
        />
      </button>
      {openSection === 'experience' && (
        <div className={`${SECTION_BODY_CLASS} space-y-4`}>
          {data.experience.map((exp) => (
            <div key={exp.id} className={ITEM_CARD_CLASS}>
              <div className="flex items-center justify-end gap-1.5 mb-2">
                <button
                  type="button"
                  onClick={() =>
                    updateArrayItem('experience', exp.id, {
                      showInCv: exp.showInCv === false ? true : false,
                    })
                  }
                  className={`btn-press inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-control)] text-[11px] font-medium border cursor-pointer ${
                    exp.showInCv === false
                      ? 'bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 border-border-subtle dark:border-gray-700'
                      : 'bg-accent-subtle/70 dark:bg-indigo-950/50 text-accent border-accent-border/70 dark:border-indigo-800/70'
                  }`}
                  title={
                    exp.showInCv === false
                      ? isFr
                        ? 'Masqué du CV (visible dans le DC uniquement)'
                        : 'Hidden from CV (DC only)'
                      : isFr
                        ? 'Affiché dans le CV et le DC'
                        : 'Shown in CV and DC'
                  }
                >
                  <AppIcon icon={exp.showInCv === false ? EyeOff : Eye} size={12} />
                  <span>
                    {exp.showInCv === false
                      ? isFr
                        ? 'DC uniquement'
                        : 'DC only'
                      : isFr
                        ? 'Dans le CV'
                        : 'In CV'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => removeArrayItem('experience', exp.id)}
                  className={DELETE_ICON_BTN_CLASS}
                  title={isFr ? 'Supprimer cette expérience' : 'Delete experience'}
                  aria-label={isFr ? 'Supprimer cette expérience' : 'Delete experience'}
                >
                  <AppIcon icon={Trash2} size={15} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3.5 pr-7 sm:pr-0">
                <div className="col-span-2 sm:col-span-1">
                  <label className={LABEL_CLASS}>{t.company}</label>
                  <input
                    type="text"
                    value={exp.company}
                    onChange={(e) => updateArrayItem('experience', exp.id, { company: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 sm:pr-8">
                  <label className={LABEL_CLASS}>{t.role}</label>
                  <input
                    type="text"
                    value={exp.role}
                    onChange={(e) => updateArrayItem('experience', exp.id, { role: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="col-span-2">
                  <label className={LABEL_CLASS}>{t.location}</label>
                  <input
                    type="text"
                    placeholder={isFr ? 'Ville, Pays' : 'City, Country'}
                    value={exp.location || ''}
                    onChange={(e) => updateArrayItem('experience', exp.id, { location: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="col-span-1">
                  <label className={LABEL_CLASS}>{t.startDate}</label>
                  <input
                    type="text"
                    placeholder="MM/YYYY"
                    value={exp.startDate}
                    onChange={(e) => updateArrayItem('experience', exp.id, { startDate: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="col-span-1">
                  <label className={LABEL_CLASS}>{t.endDate}</label>
                  <input
                    type="text"
                    placeholder="MM/YYYY or Present"
                    value={exp.endDate}
                    onChange={(e) => updateArrayItem('experience', exp.id, { endDate: e.target.value })}
                    disabled={exp.current}
                    className={`${INPUT_CLASS} disabled:bg-surface-subtle dark:disabled:bg-gray-900/60 disabled:text-ink-muted dark:disabled:text-gray-500 disabled:cursor-not-allowed`}
                  />
                  <label className="inline-flex items-center gap-2 mt-2 text-xs text-ink-secondary dark:text-gray-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={exp.current}
                      onChange={(e) =>
                        updateArrayItem('experience', exp.id, {
                          current: e.target.checked,
                          endDate: e.target.checked ? 'Present' : exp.endDate,
                        })
                      }
                      className="rounded border-border-default dark:border-gray-600 accent-accent"
                    />
                    <span>{t.currentJob}</span>
                  </label>
                </div>
                <div className="col-span-2">
                  <div className="flex justify-between items-center gap-2 mb-1.5">
                    <label className="block text-xs font-medium text-ink-secondary dark:text-gray-300">
                      {t.descriptionBullet}
                    </label>
                    <div className={SEGMENTED_GROUP_CLASS}>
                      <button
                        type="button"
                        onClick={() => setExpModes(prev => ({ ...prev, [exp.id]: 'edit' }))}
                        className={getSegmentedBtnClass(expModes[exp.id] !== 'preview')}
                      >
                        <AppIcon icon={Pencil} size={11} />
                        <span>{isFr ? 'Modifier' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpModes(prev => ({ ...prev, [exp.id]: 'preview' }))}
                        className={getSegmentedBtnClass(expModes[exp.id] === 'preview')}
                      >
                        <AppIcon icon={Eye} size={11} />
                        <span>{isFr ? 'Aperçu' : 'Preview'}</span>
                      </button>
                    </div>
                  </div>

                  {expModes[exp.id] === 'preview' ? (
                    <div className={`${PREVIEW_BOX_CLASS} min-h-[84px]`}>
                      {exp.description ? (
                        <MarkdownRenderer content={exp.description} />
                      ) : (
                        <span className="text-ink-muted dark:text-gray-500 italic text-xs">
                          {isFr ? 'Aucune description rédigée.' : 'No description written.'}
                        </span>
                      )}
                    </div>
                  ) : (
                    <textarea
                      value={exp.description}
                      onChange={(e) => updateArrayItem('experience', exp.id, { description: e.target.value })}
                      rows={4}
                      className={`${TEXTAREA_CLASS} resize-y`}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => setRewriteIndex(exp.id)}
                    className={`mt-2.5 ${AI_SECONDARY_BTN_CLASS}`}
                  >
                    <AppIcon icon={Sparkles} size={13} />
                    <span>{isFr ? 'Optimiser avec IA' : 'Optimize with AI'}</span>
                  </button>

                  {!isSimpleMode && (
                    <div className="mt-3.5 pt-3 border-t border-border-subtle dark:border-gray-800 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isDcProAllowed) {
                            openUpgradeModal('skills_dossier');
                            return;
                          }
                          setOpenExpDc((prev) => ({ ...prev, [exp.id]: !prev[exp.id] }));
                        }}
                        className="w-full flex items-center justify-between text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted dark:text-gray-400 hover:text-ink dark:hover:text-gray-200 transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span>{isFr ? 'Dossier de compétences (optionnel)' : 'Skills Dossier (optional)'}</span>
                          {!isDcProAllowed && <ProBadge />}
                        </span>
                        <AppIcon
                          icon={openExpDc[exp.id] ? ChevronUp : ChevronDown}
                          size={14}
                        />
                      </button>

                      {openExpDc[exp.id] && isDcProAllowed && (
                        <div className="space-y-2.5 pt-1">
                          <div>
                            <label className={LABEL_CLASS}>
                              {isFr
                                ? 'Contexte (Dossier de compétences)'
                                : 'Context (Skills Dossier)'}
                            </label>
                            <textarea
                              value={exp.detailedDescription || ''}
                              onChange={(e) =>
                                updateArrayItem('experience', exp.id, { detailedDescription: e.target.value })
                              }
                              rows={3}
                              placeholder={
                                isFr
                                  ? 'Contexte de la mission, équipe, enjeux, périmètre...'
                                  : 'Mission context, team, scope, challenges...'
                              }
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
                                value={exp.technicalEnvironment || ''}
                                onChange={(e) =>
                                  updateArrayItem('experience', exp.id, { technicalEnvironment: e.target.value })
                                }
                                placeholder={isFr ? 'Ex: Figma, Excel, Java, Docker...' : 'e.g. Figma, Excel, Java, Docker...'}
                                className={INPUT_CLASS}
                              />
                              {exp.technicalEnvironment && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {parseTechnicalEnvironmentTags(exp.technicalEnvironment).map((tag, idx) => (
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
                                value={exp.functionalEnvironment || ''}
                                onChange={(e) =>
                                  updateArrayItem('experience', exp.id, { functionalEnvironment: e.target.value })
                                }
                                placeholder={isFr ? 'Secteur, méthodologie, enjeux...' : 'Industry, methodology, scope...'}
                                className={INPUT_CLASS}
                              />
                            </div>
                          </div>

                          {/* Sub-missions / activities inside this experience */}
                          <div className="pt-2 border-t border-border-subtle/70 dark:border-gray-800/70 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold text-ink-muted dark:text-gray-400">
                                {isFr ? 'Missions & Activités' : 'Missions & Activities'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextMissions = [
                                    ...(exp.missions || []),
                                    {
                                      id: `mission-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                      title: '',
                                      period: '',
                                      description: '',
                                      tasks: [],
                                      technicalEnvironment: '',
                                      functionalEnvironment: '',
                                    },
                                  ];
                                  updateArrayItem('experience', exp.id, { missions: nextMissions });
                                }}
                                className="btn-press inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-accent bg-accent-subtle/70 hover:bg-accent-subtle dark:bg-indigo-950/50 rounded-[var(--radius-control)] cursor-pointer"
                              >
                                <AppIcon icon={Plus} size={12} />
                                <span>{isFr ? 'Ajouter une mission' : 'Add mission'}</span>
                              </button>
                            </div>

                            {(exp.missions || []).map((mission, mIdx) => (
                              <div
                                key={mission.id}
                                className="p-2.5 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-white/70 dark:bg-gray-900/70 space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-ink-secondary dark:text-gray-300">
                                    {isFr ? `Mission ${mIdx + 1}` : `Mission ${mIdx + 1}`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextMissions = (exp.missions || []).filter(
                                        (m) => m.id !== mission.id
                                      );
                                      updateArrayItem('experience', exp.id, { missions: nextMissions });
                                    }}
                                    className={DELETE_ICON_BTN_CLASS}
                                    aria-label={isFr ? 'Supprimer la mission' : 'Delete mission'}
                                  >
                                    <AppIcon icon={Trash2} size={13} />
                                  </button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <input
                                    type="text"
                                    value={mission.title}
                                    onChange={(e) => {
                                      const nextMissions = (exp.missions || []).map((m) =>
                                        m.id === mission.id ? { ...m, title: e.target.value } : m
                                      );
                                      updateArrayItem('experience', exp.id, { missions: nextMissions });
                                    }}
                                    placeholder={isFr ? 'Intitulé de la mission / activité' : 'Mission / Activity title'}
                                    className={`${INPUT_CLASS} sm:col-span-2`}
                                  />
                                  <input
                                    type="text"
                                    value={mission.period || ''}
                                    onChange={(e) => {
                                      const nextMissions = (exp.missions || []).map((m) =>
                                        m.id === mission.id ? { ...m, period: e.target.value } : m
                                      );
                                      updateArrayItem('experience', exp.id, { missions: nextMissions });
                                    }}
                                    placeholder={isFr ? 'Période (ex: Janv - Déc 2025)' : 'Period'}
                                    className={INPUT_CLASS}
                                  />
                                </div>

                                {/* Structured Tasks & Sub-tasks */}
                                <div className="space-y-1.5 pl-2 border-l-2 border-border-subtle dark:border-gray-700">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
                                      {isFr ? 'Tâches & sous-tâches' : 'Tasks & sub-tasks'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextTasks = [
                                          ...(mission.tasks || []),
                                          {
                                            id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                            title: '',
                                            subtasks: [],
                                          },
                                        ];
                                        const nextMissions = (exp.missions || []).map((m) =>
                                          m.id === mission.id ? { ...m, tasks: nextTasks } : m
                                        );
                                        updateArrayItem('experience', exp.id, { missions: nextMissions });
                                      }}
                                      className="btn-press inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-accent hover:bg-accent-subtle/60 dark:hover:bg-indigo-950/40 rounded cursor-pointer"
                                    >
                                      <AppIcon icon={Plus} size={11} />
                                      <span>{isFr ? 'Ajouter une tâche' : 'Add task'}</span>
                                    </button>
                                  </div>

                                  {(mission.tasks || []).map((task, tIdx) => (
                                    <div key={task.id} className="space-y-1">
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="text"
                                          value={task.title}
                                          onChange={(e) => {
                                            const nextTasks = (mission.tasks || []).map((t) =>
                                              t.id === task.id ? { ...t, title: e.target.value } : t
                                            );
                                            const nextMissions = (exp.missions || []).map((m) =>
                                              m.id === mission.id ? { ...m, tasks: nextTasks } : m
                                            );
                                            updateArrayItem('experience', exp.id, { missions: nextMissions });
                                          }}
                                          placeholder={isFr ? `Tâche ${tIdx + 1}...` : `Task ${tIdx + 1}...`}
                                          className={`${INPUT_CLASS} flex-1 py-1 text-xs`}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextTasks = (mission.tasks || []).map((t) =>
                                              t.id === task.id
                                                ? { ...t, subtasks: [...(t.subtasks || []), ''] }
                                                : t
                                            );
                                            const nextMissions = (exp.missions || []).map((m) =>
                                              m.id === mission.id ? { ...m, tasks: nextTasks } : m
                                            );
                                            updateArrayItem('experience', exp.id, { missions: nextMissions });
                                          }}
                                          className="btn-press px-1.5 py-1 text-[10px] font-medium text-ink-secondary dark:text-gray-300 bg-surface-subtle dark:bg-gray-800 hover:bg-surface-muted dark:hover:bg-gray-750 rounded border border-border-subtle dark:border-gray-700 cursor-pointer shrink-0"
                                          title={isFr ? 'Ajouter une sous-tâche' : 'Add sub-task'}
                                        >
                                          + {isFr ? 'Sous-tâche' : 'Sub-task'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextTasks = (mission.tasks || []).filter(
                                              (t) => t.id !== task.id
                                            );
                                            const nextMissions = (exp.missions || []).map((m) =>
                                              m.id === mission.id ? { ...m, tasks: nextTasks } : m
                                            );
                                            updateArrayItem('experience', exp.id, { missions: nextMissions });
                                          }}
                                          className={DELETE_ICON_BTN_CLASS}
                                          aria-label={isFr ? 'Supprimer la tâche' : 'Delete task'}
                                        >
                                          <AppIcon icon={X} size={12} />
                                        </button>
                                      </div>

                                      {(task.subtasks || []).length > 0 && (
                                        <div className="pl-4 space-y-1">
                                          {(task.subtasks || []).map((sub, sIdx) => (
                                            <div key={sIdx} className="flex items-center gap-1.5">
                                              <span className="text-[10px] text-ink-muted dark:text-gray-500">↳</span>
                                              <input
                                                type="text"
                                                value={sub}
                                                onChange={(e) => {
                                                  const nextSubtasks = (task.subtasks || []).map((s, idx) =>
                                                    idx === sIdx ? e.target.value : s
                                                  );
                                                  const nextTasks = (mission.tasks || []).map((t) =>
                                                    t.id === task.id ? { ...t, subtasks: nextSubtasks } : t
                                                  );
                                                  const nextMissions = (exp.missions || []).map((m) =>
                                                    m.id === mission.id ? { ...m, tasks: nextTasks } : m
                                                  );
                                                  updateArrayItem('experience', exp.id, { missions: nextMissions });
                                                }}
                                                placeholder={
                                                  isFr ? `Sous-tâche ${sIdx + 1}...` : `Sub-task ${sIdx + 1}...`
                                                }
                                                className={`${INPUT_CLASS} flex-1 py-1 text-xs`}
                                              />
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const nextSubtasks = (task.subtasks || []).filter(
                                                    (_, idx) => idx !== sIdx
                                                  );
                                                  const nextTasks = (mission.tasks || []).map((t) =>
                                                    t.id === task.id ? { ...t, subtasks: nextSubtasks } : t
                                                  );
                                                  const nextMissions = (exp.missions || []).map((m) =>
                                                    m.id === mission.id ? { ...m, tasks: nextTasks } : m
                                                  );
                                                  updateArrayItem('experience', exp.id, { missions: nextMissions });
                                                }}
                                                className={DELETE_ICON_BTN_CLASS}
                                                aria-label={isFr ? 'Supprimer la sous-tâche' : 'Delete sub-task'}
                                              >
                                                <AppIcon icon={X} size={11} />
                                              </button>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>

                                {(mission.description || !(mission.tasks && mission.tasks.length > 0)) && (
                                  <textarea
                                    value={mission.description}
                                    onChange={(e) => {
                                      const nextMissions = (exp.missions || []).map((m) =>
                                        m.id === mission.id ? { ...m, description: e.target.value } : m
                                      );
                                      updateArrayItem('experience', exp.id, { missions: nextMissions });
                                    }}
                                    rows={2}
                                    placeholder={
                                      isFr
                                        ? 'Contexte ou réalisations complémentaires...'
                                        : 'Additional context or achievements...'
                                    }
                                    className={`${TEXTAREA_CLASS} resize-y`}
                                  />
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <div>
                                    <input
                                      type="text"
                                      value={mission.technicalEnvironment || ''}
                                      onChange={(e) => {
                                        const nextMissions = (exp.missions || []).map((m) =>
                                          m.id === mission.id
                                            ? { ...m, technicalEnvironment: e.target.value }
                                            : m
                                        );
                                        updateArrayItem('experience', exp.id, { missions: nextMissions });
                                      }}
                                      placeholder={isFr ? 'Outils & Environnement' : 'Tools & Environment'}
                                      className={INPUT_CLASS}
                                    />
                                    {mission.technicalEnvironment && (
                                      <div className="flex flex-wrap gap-1 mt-1.5">
                                        {parseTechnicalEnvironmentTags(mission.technicalEnvironment).map(
                                          (tag, idx) => (
                                            <span
                                              key={idx}
                                              className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-accent-subtle dark:bg-indigo-950/60 text-accent border border-accent-border/60 dark:border-indigo-800/60"
                                            >
                                              {tag}
                                            </span>
                                          )
                                        )}
                                      </div>
                                    )}
                                  </div>
                                  <div>
                                    <input
                                      type="text"
                                      value={mission.functionalEnvironment || ''}
                                      onChange={(e) => {
                                        const nextMissions = (exp.missions || []).map((m) =>
                                          m.id === mission.id
                                            ? { ...m, functionalEnvironment: e.target.value }
                                            : m
                                        );
                                        updateArrayItem('experience', exp.id, { missions: nextMissions });
                                      }}
                                      placeholder={isFr ? 'Contexte fonctionnel' : 'Functional context'}
                                      className={INPUT_CLASS}
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              addArrayItem('experience', {
                id: Date.now().toString(),
                company: '',
                role: '',
                location: '',
                startDate: '',
                endDate: '',
                current: false,
                description: '',
              })
            }
            className={ADD_ITEM_BTN_CLASS}
          >
            <AppIcon icon={Plus} size={15} />
            <span>{t.addExperience}</span>
          </button>
        </div>
      )}
    </div>
  );
}
