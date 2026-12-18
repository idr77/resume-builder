import type { ResumeData } from '../../../types/resume';
import type { ArrayField, ArrayItem, FormTranslation } from './types';
import { Check, ChevronDown, ChevronUp, Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { AppIcon } from '../../Common/AppIcon';
import { ProBadge } from '../../Billing/ProBadge';
import {
  ADD_ITEM_BTN_CLASS,
  AI_SECONDARY_BTN_CLASS,
  DELETE_ICON_BTN_CLASS,
  INPUT_CLASS,
  LABEL_CLASS,
  SECTION_BODY_CLASS,
  SECTION_CARD_CLASS,
  SECTION_HEADER_CLASS,
} from '../formStyles';

interface Props {
  isFr: boolean;
  t: FormTranslation;
  data: ResumeData;
  missingKeywords: string[];
  openSection: string | null;
  toggleSection: (section: string) => void;
  handleFieldChange: <K extends keyof ResumeData>(field: K, value: ResumeData[K]) => void;
  updateArrayItem: (field: ArrayField, id: string, updatedFields: Partial<ArrayItem>) => void;
  removeArrayItem: (field: ArrayField, id: string) => void;
  addArrayItem: (field: ArrayField, newItem: ArrayItem) => void;
  isSimpleMode: boolean;
  isDcProAllowed: boolean;
  skillInput: string;
  setSkillInput: (value: string) => void;
  functionalSkillInput: string;
  setFunctionalSkillInput: (value: string) => void;
  interestInput: string;
  setInterestInput: (value: string) => void;
  isSkillFocused: boolean;
  setIsSkillFocused: (value: boolean) => void;
  activeSuggestionIndex: number;
  setActiveSuggestionIndex: (updater: (prev: number) => number) => void;
  suggestions: string[];
  handleAddSkill: (skillName: string) => void;
  getQuickRecommendations: () => string[];
  handleGenerateSkillsFromExperience: () => Promise<void>;
  isGeneratingSkills: boolean;
  skillsGeneratedRecently: boolean;
  setRewriteSkillsOpen: (value: boolean) => void;
}

export default function SkillsSection({
  isFr,
  t,
  data,
  missingKeywords,
  openSection,
  toggleSection,
  handleFieldChange,
  updateArrayItem,
  removeArrayItem,
  addArrayItem,
  isSimpleMode,
  isDcProAllowed,
  skillInput,
  setSkillInput,
  functionalSkillInput,
  setFunctionalSkillInput,
  interestInput,
  setInterestInput,
  isSkillFocused,
  setIsSkillFocused,
  activeSuggestionIndex,
  setActiveSuggestionIndex,
  suggestions,
  handleAddSkill,
  getQuickRecommendations,
  handleGenerateSkillsFromExperience,
  isGeneratingSkills,
  skillsGeneratedRecently,
  setRewriteSkillsOpen,
}: Props) {
  return (
    <div className={SECTION_CARD_CLASS}>
      <button
        type="button"
        aria-expanded={openSection === 'tags'}
        className={SECTION_HEADER_CLASS}
        onClick={() => toggleSection('tags')}
      >
        <span className="flex items-center gap-2">
          <span>{t.skillsInterests}</span>
          {data.skills.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400">
              {data.skills.length}
            </span>
          )}
        </span>
        <AppIcon
          icon={openSection === 'tags' ? ChevronUp : ChevronDown}
          size={17}
          className="text-ink-muted dark:text-gray-400 shrink-0"
        />
      </button>
      {openSection === 'tags' && (
        <div className={`${SECTION_BODY_CLASS} space-y-6`}>
          <div>
            <label className={LABEL_CLASS}>{t.skills}</label>

            {/* Visual Tags for existing skills */}
            <div className="flex flex-wrap gap-1.5 mb-3 max-h-40 overflow-y-auto p-2.5 bg-surface-subtle/60 dark:bg-gray-950/60 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800">
              {data.skills.map((skill) => (
                <span
                  key={skill.id}
                  className="inline-flex items-center gap-1.5 text-xs bg-accent-subtle dark:bg-indigo-950/60 text-accent dark:text-indigo-300 px-2.5 py-1 rounded-md border border-accent-border dark:border-indigo-900/70 font-medium transition-colors duration-[var(--duration-fast)]"
                >
                  <span>{skill.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const updated = data.skills.filter(s => s.id !== skill.id);
                      handleFieldChange('skills', updated);
                    }}
                    className="text-accent/70 hover:text-accent dark:text-indigo-400 dark:hover:text-indigo-200 transition-colors duration-[var(--duration-fast)] focus:outline-none cursor-pointer"
                    title={isFr ? 'Supprimer' : 'Delete'}
                    aria-label={isFr ? `Supprimer ${skill.name}` : `Delete ${skill.name}`}
                  >
                    <AppIcon icon={X} size={12} />
                  </button>
                </span>
              ))}
              {data.skills.length === 0 && (
                <span className="text-xs text-ink-muted dark:text-gray-500 italic px-1 py-0.5">
                  {isFr ? 'Aucune compétence ajoutée.' : 'No skills added yet.'}
                </span>
              )}
            </div>

            {/* Input field and Autocomplete Dropdown */}
            <div className="relative">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={skillInput}
                    onChange={(e) => {
                      setSkillInput(e.target.value);
                      setActiveSuggestionIndex(() => 0);
                    }}
                    onFocus={() => setIsSkillFocused(true)}
                    onBlur={() => {
                      // Delay hide to allow clicks to register on dropdown items
                      setTimeout(() => setIsSkillFocused(false), 200);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (suggestions.length > 0 && skillInput.trim()) {
                          const toAdd = suggestions[activeSuggestionIndex] || skillInput.trim();
                          handleAddSkill(toAdd);
                        } else if (skillInput.trim()) {
                          handleAddSkill(skillInput.trim());
                        }
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveSuggestionIndex(prev => Math.min(suggestions.length - 1, prev + 1));
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActiveSuggestionIndex(prev => Math.max(0, prev - 1));
                      } else if (e.key === ',' || e.key === ';') {
                        e.preventDefault();
                        if (skillInput.trim()) {
                          handleAddSkill(skillInput.trim());
                        }
                      }
                    }}
                    placeholder={isFr ? 'Saisir une compétence (ex: React, Management...)' : 'Enter a skill (e.g. React, Management...)'}
                    className={INPUT_CLASS}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (skillInput.trim()) {
                      handleAddSkill(skillInput.trim());
                    }
                  }}
                  className="btn-press px-4 py-2 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] text-sm font-semibold shadow-[var(--shadow-card)] cursor-pointer shrink-0"
                >
                  {isFr ? 'Ajouter' : 'Add'}
                </button>
              </div>

              {/* Suggestions list */}
              {isSkillFocused && (skillInput.trim().length > 0 || suggestions.length > 0) && (
                <div className="anim-popover-in origin-top absolute left-0 right-0 mt-1.5 bg-surface-elevated dark:bg-gray-900 border border-border-subtle dark:border-gray-700 rounded-[var(--radius-control)] shadow-[var(--shadow-popover)] z-50 max-h-60 overflow-y-auto divide-y divide-border-subtle dark:divide-gray-800">
                  {suggestions.map((suggestion, idx) => (
                    <button
                      key={suggestion}
                      type="button"
                      onMouseDown={() => handleAddSkill(suggestion)}
                      className={`w-full text-left px-3 py-2 text-xs transition-colors duration-[var(--duration-fast)] cursor-pointer flex items-center justify-between ${
                        idx === activeSuggestionIndex
                          ? 'bg-accent-subtle dark:bg-indigo-950/60 text-accent dark:text-indigo-300 font-semibold'
                          : 'text-ink-primary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-800'
                      }`}
                    >
                      <span>{suggestion}</span>
                      <span className="text-[11px] text-ink-muted dark:text-gray-400 font-normal">
                        {isFr ? 'Suggéré' : 'Suggested'}
                      </span>
                    </button>
                  ))}
                  {skillInput.trim() && !suggestions.some(s => s.toLowerCase() === skillInput.trim().toLowerCase()) && (
                    <button
                      key="create-custom-skill"
                      type="button"
                      onMouseDown={() => handleAddSkill(skillInput.trim())}
                      className="w-full text-left px-3 py-2 text-xs text-accent dark:text-indigo-400 hover:bg-surface-subtle dark:hover:bg-gray-800 transition-colors duration-[var(--duration-fast)] font-medium flex items-center justify-between cursor-pointer"
                    >
                      <span>{isFr ? `Créer "${skillInput.trim()}"` : `Create "${skillInput.trim()}"`}</span>
                      <span className="text-[11px] text-ink-muted dark:text-gray-400">
                        {isFr ? 'Personnalisé' : 'Custom'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Dynamic Quick Recommendations */}
            {!skillInput.trim() && (
              <div className="mt-3.5">
                <span className="text-[11px] font-semibold text-ink-muted dark:text-gray-400 uppercase tracking-wider block mb-1.5">
                  {isFr ? 'Suggestions rapides' : 'Quick recommendations'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {getQuickRecommendations().map(recSkill => (
                    <button
                      key={recSkill}
                      type="button"
                      onClick={() => handleAddSkill(recSkill)}
                      className="btn-press text-xs bg-surface-subtle hover:bg-surface-muted dark:bg-gray-800 dark:hover:bg-gray-750 border border-border-subtle dark:border-gray-700 text-ink-secondary dark:text-gray-200 px-2.5 py-1 rounded-md cursor-pointer font-medium"
                    >
                      + {recSkill}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Missing Job Description Keywords */}
            {!skillInput.trim() && missingKeywords && missingKeywords.length > 0 && (
              <div className="mt-3.5">
                <span className="text-[11px] font-semibold text-status-danger uppercase tracking-wider block mb-1.5">
                  {isFr ? "Mots-clés manquants de l'annonce" : 'Missing Keywords from JD'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {missingKeywords.map(keyword => (
                    <button
                      key={keyword}
                      type="button"
                      onClick={() => handleAddSkill(keyword)}
                      className="btn-press text-xs bg-status-danger-subtle hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-status-danger border border-rose-200 dark:border-rose-900/70 px-2.5 py-1 rounded-md cursor-pointer font-medium"
                      title={isFr ? `Ajouter "${keyword}"` : `Add "${keyword}"`}
                    >
                      + {keyword}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* AI action buttons */}
            <div className="flex flex-wrap gap-2 mt-4 pt-3.5 border-t border-border-subtle dark:border-gray-800">
              <button
                type="button"
                onClick={() => setRewriteSkillsOpen(true)}
                className={AI_SECONDARY_BTN_CLASS}
              >
                <AppIcon icon={Sparkles} size={13} />
                <span>{isFr ? 'Optimiser avec IA' : 'Optimize with AI'}</span>
              </button>
              <button
                type="button"
                onClick={handleGenerateSkillsFromExperience}
                disabled={isGeneratingSkills || data.experience.length === 0}
                className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium text-status-success bg-status-success-subtle hover:bg-emerald-100/80 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-900/70 w-max disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <AppIcon
                  icon={isGeneratingSkills ? Loader2 : skillsGeneratedRecently ? Check : Sparkles}
                  size={13}
                  className={
                    isGeneratingSkills
                      ? 'animate-spin'
                      : skillsGeneratedRecently
                      ? 'anim-check-pop text-status-success'
                      : undefined
                  }
                />
                <span>
                  {isGeneratingSkills
                    ? isFr
                      ? 'Extraction IA...'
                      : 'Extracting...'
                    : skillsGeneratedRecently
                    ? isFr
                      ? 'Compétences extraites'
                      : 'Skills extracted'
                    : isFr
                    ? 'Générer depuis les expériences'
                    : 'Generate from Experience'}
                </span>
              </button>
            </div>
            {isGeneratingSkills && (
              <div
                role="status"
                className="anim-section-enter anim-ai-shimmer mt-2.5 flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] border border-accent-border/70 dark:border-indigo-900/60 bg-accent-subtle/50 dark:bg-indigo-950/25 text-xs text-accent dark:text-indigo-300"
              >
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot" style={{ animationDelay: '300ms' }} />
                </span>
                <span>
                  {isFr
                    ? 'Analyse de vos expériences par l’IA en cours...'
                    : 'AI is analyzing your experience...'}
                </span>
              </div>
            )}
          </div>

          {!isSimpleMode && (
            <div className="pt-4 border-t border-border-subtle dark:border-gray-800">
              <label className={`${LABEL_CLASS} flex items-center gap-1.5`}>
                <span>
                  {isFr
                    ? 'Compétences fonctionnelles (Dossier de compétences)'
                    : 'Functional skills (Skills Dossier)'}
                </span>
                {!isDcProAllowed && <ProBadge />}
              </label>
            <div className="flex flex-wrap gap-1.5 mb-3 max-h-40 overflow-y-auto p-2.5 bg-surface-subtle/60 dark:bg-gray-950/60 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800">
              {(data.functionalSkills || []).map((fs, idx) => (
                <span
                  key={`${fs}-${idx}`}
                  className="inline-flex items-center gap-1.5 text-xs bg-accent-subtle dark:bg-indigo-950/60 text-accent dark:text-indigo-300 px-2.5 py-1 rounded-md border border-accent-border dark:border-indigo-900/70 font-medium transition-colors duration-[var(--duration-fast)]"
                >
                  <span>{fs}</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleFieldChange(
                        'functionalSkills',
                        (data.functionalSkills || []).filter((_, i) => i !== idx)
                      )
                    }
                    className="text-accent/70 hover:text-accent dark:text-indigo-400 dark:hover:text-indigo-200 transition-colors duration-[var(--duration-fast)] focus:outline-none cursor-pointer"
                    title={isFr ? 'Supprimer' : 'Delete'}
                    aria-label={isFr ? `Supprimer ${fs}` : `Remove ${fs}`}
                  >
                    <AppIcon icon={X} size={12} />
                  </button>
                </span>
              ))}
              {(data.functionalSkills || []).length === 0 && (
                <span className="text-xs text-ink-muted dark:text-gray-500 italic px-1 py-0.5">
                  {isFr ? 'Aucune compétence fonctionnelle ajoutée.' : 'No functional skills added yet.'}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={functionalSkillInput}
                onChange={(e) => setFunctionalSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    const val = functionalSkillInput.trim().replace(/,$/, '');
                    if (val && !(data.functionalSkills || []).includes(val)) {
                      handleFieldChange('functionalSkills', [...(data.functionalSkills || []), val]);
                    }
                    setFunctionalSkillInput('');
                  }
                }}
                placeholder={
                  isFr
                    ? "Ajouter une compétence fonctionnelle (Entrée)..."
                    : 'Add functional skill (Enter)...'
                }
                className={INPUT_CLASS}
              />
              <button
                type="button"
                onClick={() => {
                  const val = functionalSkillInput.trim();
                  if (val && !(data.functionalSkills || []).includes(val)) {
                    handleFieldChange('functionalSkills', [...(data.functionalSkills || []), val]);
                  }
                  setFunctionalSkillInput('');
                }}
                className={ADD_ITEM_BTN_CLASS}
              >
                <AppIcon icon={Plus} size={14} />
              </button>
            </div>
          </div>
          )}

          <div className="pt-4 border-t border-border-subtle dark:border-gray-800">
            <label className={LABEL_CLASS}>{t.languages}</label>
            <div className="space-y-2 mb-3">
              {data.resumeLanguages.map((lang) => (
                <div key={lang.id} className="grid grid-cols-4 gap-2.5 items-center relative pr-9">
                  <div className="col-span-2">
                    <input
                      type="text"
                      value={lang.name}
                      placeholder="English, Français..."
                      onChange={(e) => updateArrayItem('resumeLanguages', lang.id, { name: e.target.value })}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="col-span-2 relative flex items-center">
                    <select
                      value={lang.level}
                      onChange={(e) => updateArrayItem('resumeLanguages', lang.id, { level: Number(e.target.value) })}
                      className="w-full px-3 py-2 pr-8 text-base sm:text-lg tracking-wider bg-white dark:bg-gray-950 text-amber-500 dark:text-amber-400 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 appearance-none transition-colors duration-[var(--duration-fast)] cursor-pointer"
                    >
                      <option value={1} className="bg-white dark:bg-gray-900 text-amber-500 dark:text-amber-400">★☆☆</option>
                      <option value={2} className="bg-white dark:bg-gray-900 text-amber-500 dark:text-amber-400">★★☆</option>
                      <option value={3} className="bg-white dark:bg-gray-900 text-amber-500 dark:text-amber-400">★★★</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-ink-muted dark:text-gray-400">
                      <AppIcon icon={ChevronDown} size={14} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeArrayItem('resumeLanguages', lang.id)}
                    className={`absolute right-0 top-1/2 -translate-y-1/2 ${DELETE_ICON_BTN_CLASS}`}
                    title={isFr ? 'Supprimer cette langue' : 'Delete language'}
                    aria-label={isFr ? 'Supprimer cette langue' : 'Delete language'}
                  >
                    <AppIcon icon={Trash2} size={15} />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => addArrayItem('resumeLanguages', { id: Date.now().toString(), name: '', level: 2 })}
              className={ADD_ITEM_BTN_CLASS}
            >
              <AppIcon icon={Plus} size={15} />
              <span>{t.addLanguage}</span>
            </button>
          </div>

          <div className="pt-4 border-t border-border-subtle dark:border-gray-800">
            <label className={LABEL_CLASS}>{t.interests}</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {data.interests
                .filter((item) => item.name.trim().length > 0)
                .map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-surface-subtle dark:bg-gray-800 text-ink dark:text-gray-200 border border-border-default dark:border-gray-700"
                  >
                    <span>{item.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleFieldChange(
                          'interests',
                          data.interests.filter((i) => i.id !== item.id)
                        )
                      }
                      className="text-ink-muted hover:text-status-danger transition-colors"
                      aria-label={isFr ? `Supprimer ${item.name}` : `Remove ${item.name}`}
                    >
                      <AppIcon icon={X} size={12} />
                    </button>
                  </span>
                ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={interestInput}
                onChange={(e) => setInterestInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    const val = interestInput.trim().replace(/,$/, '');
                    if (val && !data.interests.some((i) => i.name.toLowerCase() === val.toLowerCase())) {
                      handleFieldChange('interests', [
                        ...data.interests.filter((i) => i.name.trim().length > 0),
                        { id: `int-${Date.now()}`, name: val },
                      ]);
                    }
                    setInterestInput('');
                  }
                }}
                placeholder={t.interestsPlaceholder}
                className={INPUT_CLASS}
              />
              <button
                type="button"
                onClick={() => {
                  const val = interestInput.trim();
                  if (val && !data.interests.some((i) => i.name.toLowerCase() === val.toLowerCase())) {
                    handleFieldChange('interests', [
                      ...data.interests.filter((i) => i.name.trim().length > 0),
                      { id: `int-${Date.now()}`, name: val },
                    ]);
                  }
                  setInterestInput('');
                }}
                className={ADD_ITEM_BTN_CLASS}
              >
                <AppIcon icon={Plus} size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
