import { useEffect, useState } from 'react';
import type { ResumeData, Experience, Education, ResumeLanguage } from '../../types/resume';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Sparkles,
  Loader2,
  X,
  FolderOpen,
  Lock,
  Pencil,
  Eye,
  EyeOff,
  FileText,
} from 'lucide-react';
import { getTranslation } from '../../i18n/translations';
import AIRewriteModal from './AIRewriteModal';
import AIGlobalOptimizeModal from './AIGlobalOptimizeModal';
import ImportModal from './ImportModal';
import { parseTechnicalEnvironmentTags } from '../../utils/dossierMarkdownParser';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import VersionManager from './VersionManager';
import { generateSkillsFromExperienceWithGemini } from '../../utils/geminiApiService';
import { getActiveApiKey } from '../../utils/llmApiService';
import { compressImage } from '../../utils/imageCompressor';
import { ITSkillsDictionary } from '../../utils/itSkillsDictionary';
import { useTemporaryFlag } from '../../utils/useAnimatedPresence';
import { createTimestampId } from '../../utils/idHelpers';
import MarkdownRenderer from '../Common/MarkdownRenderer';
import { AppIcon, type WorkflowNavTab } from '../Common/AppIcon';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import type { UiMode } from '../../utils/uiMode';

interface Props {
  data: ResumeData;
  onChange: (data: ResumeData) => void;
  missingKeywords?: string[];
  activeVersion: { id: string; name: string; isLocked?: boolean } | null;
  setActiveVersion: (ver: { id: string; name: string } | null) => void;
  onOpenVersions?: () => void;
  requestedSection?: { section: string; nonce: number } | null;
  onNavigateWorkflow?: (tab: WorkflowNavTab) => void;
  uiMode?: UiMode;
}

const SECTION_CARD_CLASS =
  'bg-surface-card dark:bg-gray-900 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] border border-border-subtle dark:border-gray-800 overflow-hidden transition-colors duration-[var(--duration-fast)]';

const SECTION_HEADER_CLASS =
  'w-full flex items-center justify-between px-5 py-3.5 text-sm font-semibold text-ink-primary dark:text-gray-100 hover:bg-surface-subtle/70 dark:hover:bg-gray-850/70 transition-colors duration-[var(--duration-fast)] cursor-pointer text-left';

const SECTION_BODY_CLASS =
  'anim-section-enter px-5 py-4 border-t border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900';

const ITEM_CARD_CLASS =
  'relative p-4 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-850/70 transition-colors duration-[var(--duration-fast)]';

const LABEL_CLASS =
  'block text-xs font-medium text-ink-secondary dark:text-gray-300 mb-1.5';

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]';

const INPUT_ERROR_CLASS =
  'w-full px-3 py-2 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-status-danger/60 dark:border-rose-500/60 rounded-[var(--radius-control)] focus:outline-none focus:border-status-danger focus:ring-2 focus:ring-status-danger/20 transition-colors duration-[var(--duration-fast)]';

const TEXTAREA_CLASS =
  'w-full px-3 py-2.5 text-sm leading-relaxed bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]';

const PREVIEW_BOX_CLASS =
  'anim-section-enter w-full px-3.5 py-3 bg-surface-subtle/50 dark:bg-gray-950 text-ink-primary dark:text-gray-200 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] text-sm leading-relaxed';

const SEGMENTED_GROUP_CLASS =
  'inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700/80';

const getSegmentedBtnClass = (isActive: boolean) =>
  `btn-press inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
    isActive
      ? 'bg-surface-card dark:bg-gray-900 text-accent shadow-2xs ring-1 ring-border-subtle dark:ring-gray-700 font-semibold'
      : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100'
  }`;

const AI_SECONDARY_BTN_CLASS =
  'btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-medium text-accent bg-accent-subtle hover:bg-accent-subtle/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 border border-accent-border dark:border-indigo-800/80 w-max cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

const ADD_ITEM_BTN_CLASS =
  'btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold text-accent hover:text-accent-hover bg-accent-subtle/70 hover:bg-accent-subtle dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 border border-accent-border/70 dark:border-indigo-900/70 cursor-pointer';

const DELETE_ICON_BTN_CLASS =
  'btn-press p-1.5 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-status-danger hover:bg-status-danger-subtle dark:hover:bg-rose-950/50 cursor-pointer';

export default function ResumeForm({
  data,
  onChange,
  missingKeywords = [],
  activeVersion,
  setActiveVersion,
  onOpenVersions,
  requestedSection,
  onNavigateWorkflow,
  uiMode = 'advanced',
}: Props) {
  const [importDossierOpen, setImportDossierOpen] = useState(false);
  const [lastDossierBackup, setLastDossierBackup] = useState<ResumeData | null>(null);
  const [openSection, setOpenSection] = useState<string | null>('personal');
  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();

  useEffect(() => {
    if (!requestedSection) return;
    // Mise à jour différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setOpenSection(requestedSection.section);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [requestedSection]);
  const [rewriteIndex, setRewriteIndex] = useState<string | null>(null);
  const [rewriteSkillsOpen, setRewriteSkillsOpen] = useState(false);
  const [globalOptimizeOpen, setGlobalOptimizeOpen] = useState(false);
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const [isGeneratingSkills, setIsGeneratingSkills] = useState(false);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [skillsGeneratedRecently, triggerSkillsGeneratedRecently] = useTemporaryFlag(2200);

  // States for toggling Markdown Edit / Preview mode
  const [summaryMode, setSummaryMode] = useState<'edit' | 'preview'>('edit');
  const [expModes, setExpModes] = useState<Record<string, 'edit' | 'preview'>>({});
  const [eduModes, setEduModes] = useState<Record<string, 'edit' | 'preview'>>({});

  // States for interactive skills tags editor
  const [skillInput, setSkillInput] = useState('');
  const [functionalSkillInput, setFunctionalSkillInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [openExpDc, setOpenExpDc] = useState<Record<string, boolean>>({});
  const isSimpleMode = uiMode === 'simple';
  const isDcProAllowed = canUseFeature('skills_dossier');
  const [isSkillFocused, setIsSkillFocused] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);

  const handleAddSkill = (skillName: string) => {
    const cleaned = skillName.trim();
    if (!cleaned) return;
    
    // Check if duplicate
    const isDuplicate = data.skills.some(s => s.name.toLowerCase() === cleaned.toLowerCase());
    if (isDuplicate) {
      setSkillInput('');
      return;
    }

    const newSkill = {
      id: createTimestampId('sk'),
      name: cleaned
    };
    
    handleFieldChange('skills', [...data.skills, newSkill]);
    setSkillInput('');
  };

  const getQuickRecommendations = () => {
    const popular = [
      "JavaScript", "TypeScript", "React", "Node.js", "Python", 
      "SQL", "Docker", "AWS", "Git", "Agile", "Management", "Communication"
    ];
    return popular.filter(skill => 
      !data.skills.some(s => s.name.toLowerCase() === skill.toLowerCase())
    ).slice(0, 6);
  };

  const suggestions = ITSkillsDictionary.filter(skill => {
    const isAlreadyAdded = data.skills.some(s => s.name.toLowerCase() === skill.toLowerCase());
    if (isAlreadyAdded) return false;
    return skill.toLowerCase().includes(skillInput.toLowerCase());
  }).slice(0, 8);

  const toggleSection = (section: string) => {
    setOpenSection(openSection === section ? null : section);
  };

  const handlePersonalInfoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({
      ...data,
      personalInfo: { ...data.personalInfo, [e.target.name]: e.target.value }
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsCompressingPhoto(true);
      try {
        const compressed = await compressImage(file);
        onChange({
          ...data,
          personalInfo: { ...data.personalInfo, photoUrl: compressed }
        });
      } catch (err) {
        console.error('Error compressing image:', err);
        // Fallback to simple read if compression fails
        const reader = new FileReader();
        reader.onloadend = () => {
          onChange({
            ...data,
            personalInfo: { ...data.personalInfo, photoUrl: reader.result as string }
          });
        };
        reader.readAsDataURL(file);
      } finally {
        setIsCompressingPhoto(false);
      }
    }
  };

  const handleFieldChange = <K extends keyof ResumeData,>(field: K, value: ResumeData[K]) => {
    onChange({ ...data, [field]: value } as ResumeData);
  };

  // Generic helpers for arrays (Experience, Education, resumeLanguages)
  type ArrayField = 'experience' | 'education' | 'resumeLanguages';
  type ArrayItem = Experience | Education | ResumeLanguage;

  const addArrayItem = (field: ArrayField, newItem: ArrayItem) => {
    const current = data[field] as ArrayItem[];
    onChange({ ...data, [field]: [...current, newItem] } as ResumeData);
  };

  const updateArrayItem = (field: ArrayField, id: string, updatedFields: Partial<ArrayItem>) => {
    const current = data[field] as Array<ArrayItem & { id: string }>;
    const newData = current.map((item) => (item.id === id ? ({ ...item, ...updatedFields } as ArrayItem) : item));
    onChange({ ...data, [field]: newData } as ResumeData);
  };

  const removeArrayItem = (field: ArrayField, id: string) => {
    const current = data[field] as Array<{ id: string }>;
    onChange({ ...data, [field]: current.filter((item) => item.id !== id) } as ResumeData);
  };

  const handleGenerateSkillsFromExperience = async () => {
    try {
      const apiKey = getActiveApiKey();
      if (!apiKey) {
        pushToast({
          variant: 'warning',
          message:
            data.language === 'fr'
              ? 'Clé API IA manquante. Allez dans les paramètres.'
              : 'Missing AI API Key. Go to Settings.',
        });
        return;
      }
      setIsGeneratingSkills(true);
      const newSkillsText = await generateSkillsFromExperienceWithGemini(apiKey, data.experience, data.language);
      if (newSkillsText) {
        const newNames = newSkillsText.split(',').map(s => s.trim()).filter(Boolean);
        const currentNames = data.skills.map(s => s.name);
        const combined = Array.from(new Set([...currentNames, ...newNames]));
        handleFieldChange('skills', combined.map((name, i) => ({ id: `sk-${i}`, name })));
        triggerSkillsGeneratedRecently();
        pushToast({
          variant: 'success',
          message:
            data.language === 'fr'
              ? 'Compétences extraites depuis vos expériences'
              : 'Skills extracted from your experience',
          action: onNavigateWorkflow
            ? {
                label: data.language === 'fr' ? 'Matching ATS' : 'ATS Matching',
                onClick: () => onNavigateWorkflow('ats'),
              }
            : undefined,
        });
      }
    } catch {
      pushToast({
        variant: 'error',
        message:
          data.language === 'fr'
            ? 'Erreur lors de la génération des compétences.'
            : 'Error generating skills.',
      });
    } finally {
      setIsGeneratingSkills(false);
    }
  };

  const t = getTranslation(data.language).form;
  const isFr = data.language === 'fr';
  const selectedExp = rewriteIndex
    ? data.experience.find((e) => e.id === rewriteIndex)
    : undefined;

  return (
    <div className="space-y-3.5">
      {onOpenVersions ? (
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-[var(--radius-control)] bg-accent-subtle dark:bg-indigo-950/60 border border-accent-border/70 dark:border-indigo-900/70 flex items-center justify-center text-accent shrink-0">
              <AppIcon icon={FolderOpen} size={16} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-ink-muted dark:text-gray-400">
                  {isFr ? 'Version active :' : 'Active version:'}
                </span>
                <span className="text-xs font-semibold text-ink-primary dark:text-gray-100 truncate">
                  {activeVersion?.name || (isFr ? 'CV actuel' : 'Current CV')}
                </span>
                {activeVersion && activeVersion.isLocked && (
                  <AppIcon
                    icon={Lock}
                    size={12}
                    className="text-ink-muted dark:text-gray-400 shrink-0"
                    aria-label={isFr ? 'Version verrouillée' : 'Locked version'}
                  />
                )}
              </div>
              <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-0.5">
                {isFr ? 'Modifications enregistrées automatiquement' : 'Changes automatically saved'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenVersions}
            className="btn-press px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-surface-subtle hover:bg-surface-muted/80 dark:bg-gray-800 dark:hover:bg-gray-750 text-ink-primary dark:text-gray-100 border border-border-subtle dark:border-gray-700 cursor-pointer shrink-0"
          >
            {isFr ? 'Gérer les versions' : 'Manage versions'}
          </button>
        </div>
      ) : (
        <VersionManager 
          data={data} 
          onLoad={onChange} 
          language={data.language} 
          activeVersion={activeVersion}
          setActiveVersion={setActiveVersion}
        />
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={() => {
            if (!canUseFeature('global_optimize')) {
              openUpgradeModal('global_optimize');
              return;
            }
            setGlobalOptimizeOpen(true);
          }}
          className="btn-press flex-1 flex justify-center items-center gap-2 px-4 py-2.5 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] text-sm font-semibold shadow-[var(--shadow-card)] cursor-pointer"
        >
          <AppIcon icon={Sparkles} size={16} />
          <span>{isFr ? 'Optimisation Globale avec IA' : 'Global AI Optimization'}</span>
          {!canUseFeature('global_optimize') && <ProBadge />}
        </button>
        <button
          type="button"
          onClick={() => setImportDossierOpen(true)}
          className="btn-press inline-flex justify-center items-center gap-2 px-4 py-2.5 bg-surface-card hover:bg-surface-subtle dark:bg-gray-900 dark:hover:bg-gray-850 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] text-sm font-semibold shadow-[var(--shadow-card)] cursor-pointer shrink-0"
        >
          <AppIcon icon={FileText} size={16} className="text-accent" />
          <span>{isFr ? 'Importer CV / DC (IA)' : 'Import CV / Dossier (AI)'}</span>
        </button>
      </div>

      {lastDossierBackup && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-[var(--radius-control)] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200">
          <span>
            {isFr
              ? 'Un Dossier de compétences a été importé.'
              : 'A Skills Dossier was imported.'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onChange(lastDossierBackup);
                setLastDossierBackup(null);
                pushToast({
                  variant: 'info',
                  message: isFr ? 'Import du DC annulé.' : 'Dossier import reverted.',
                });
              }}
              className="btn-press px-2.5 py-1 rounded-md font-semibold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
            >
              {isFr ? 'Annuler l’import' : 'Undo import'}
            </button>
            <button
              type="button"
              onClick={() => setLastDossierBackup(null)}
              className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer"
              aria-label={isFr ? 'Fermer' : 'Dismiss'}
            >
              <AppIcon icon={X} size={14} />
            </button>
          </div>
        </div>
      )}

      {/* PERSONAL INFO SECTION */}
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

      {/* SUMMARY SECTION */}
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

      {/* EXPERIENCE SECTION */}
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
            {data.experience.map((exp: Experience) => (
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

      {/* EDUCATION SECTION */}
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
            {data.education.map((edu: Education) => (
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

      {/* SKILLS & INTERESTS */}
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
                        setActiveSuggestionIndex(0);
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

      {/* PROJECTS SECTION (Pro - Dossier de compétences) */}
      {!isSimpleMode && (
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
      )}

      <AIGlobalOptimizeModal
        isOpen={globalOptimizeOpen}
        onClose={() => setGlobalOptimizeOpen(false)}
        data={data}
        missingKeywords={missingKeywords}
        onApply={(newData) => {
          onChange({ ...data, ...newData });
          pushToast({
            variant: 'success',
            message: isFr ? 'Optimisation IA appliquée au CV' : 'AI optimization applied to CV',
            action: onNavigateWorkflow
              ? {
                  label: isFr ? 'Aperçu PDF' : 'PDF Preview',
                  onClick: () => onNavigateWorkflow('preview'),
                }
              : undefined,
          });
        }}
      />

      <AIRewriteModal
        isOpen={!!rewriteIndex}
        onClose={() => setRewriteIndex(null)}
        originalText={selectedExp?.description || ''}
        missingKeywords={missingKeywords}
        language={data.language}
        mode="experience"
        jobTitle={data.personalInfo.jobTitle}
        targetJobDescription={data.targetJobDescription}
        experienceContext={
          selectedExp
            ? { role: selectedExp.role, company: selectedExp.company }
            : undefined
        }
        onApply={(newText) => {
          if (rewriteIndex) {
            updateArrayItem('experience', rewriteIndex, { description: newText });
          }
        }}
      />

      <AIRewriteModal
        isOpen={rewriteSkillsOpen}
        onClose={() => setRewriteSkillsOpen(false)}
        originalText={data.skills.map(s => s.name).join(', ')}
        missingKeywords={missingKeywords}
        language={data.language}
        mode="skills"
        jobTitle={data.personalInfo.jobTitle}
        targetJobDescription={data.targetJobDescription}
        onApply={(newText) => {
          const items = newText.split(',');
          handleFieldChange('skills', items.map((name, i) => ({ id: `sk-${i}`, name: name.trim() })));
        }}
      />
      <ImportModal
        isOpen={importDossierOpen}
        onClose={() => setImportDossierOpen(false)}
        currentResume={data}
        language={data.language}
        onApplyResume={(nextResume, stats, isJsonImport) => {
          const previousResume = data;
          setLastDossierBackup(previousResume);
          onChange(nextResume);
          const totalChanges = stats
            ? stats.experiencesUpdated +
              stats.experiencesAdded +
              stats.skillsAdded +
              stats.dossierSkillsAdded +
              stats.functionalSkillsAdded +
              stats.projectsAdded +
              stats.educationAdded +
              stats.languagesAdded +
              (stats.summaryUpdated ? 1 : 0) +
              (stats.yearsUpdated ? 1 : 0)
            : 0;
          pushToast({
            variant: 'success',
            message: isJsonImport
              ? isFr
                ? 'CV JSON importé avec succès.'
                : 'JSON CV imported successfully.'
              : isFr
                ? `CV / Dossier importé via l'IA (${totalChanges} élément(s) mis à jour ou ajouté(s)).`
                : `CV / Dossier imported via AI (${totalChanges} item(s) updated or added).`,
            action: {
              label: isFr ? 'Annuler' : 'Undo',
              onClick: () => onChange(previousResume),
            },
          });
        }}
      />
      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={data.language} />}
    </div>
  );
}
