import { useEffect, useState } from 'react';
import type { ResumeData } from '../../types/resume';
import { FolderOpen, Lock, Sparkles, FileText, X } from 'lucide-react';
import { getTranslation } from '../../i18n/translations';
import AIRewriteModal from './AIRewriteModal';
import AIGlobalOptimizeModal from './AIGlobalOptimizeModal';
import ImportModal from './ImportModal';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import VersionManager from './VersionManager';
import { generateSkillsFromExperienceWithGemini } from '../../utils/geminiApiService';
import { getActiveApiKey } from '../../utils/llmApiService';
import { compressImage } from '../../utils/imageCompressor';
import { ITSkillsDictionary } from '../../utils/itSkillsDictionary';
import { useTemporaryFlag } from '../../utils/useAnimatedPresence';
import { createTimestampId } from '../../utils/idHelpers';
import { AppIcon, type WorkflowNavTab } from '../Common/AppIcon';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import type { UiMode } from '../../utils/uiMode';
import { isEmptyResumeData } from '../../utils/demoData';
import PersonalInfoSection from './sections/PersonalInfoSection';
import SummarySection from './sections/SummarySection';
import ExperienceSection from './sections/ExperienceSection';
import EducationSection from './sections/EducationSection';
import SkillsSection from './sections/SkillsSection';
import ProjectsSection from './sections/ProjectsSection';
import type { ArrayField, ArrayItem } from './sections/types';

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
  isDemoMode?: boolean;
  onEnterDemoMode?: () => void;
  onExitDemoMode?: () => void;
}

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
  isDemoMode = false,
  onEnterDemoMode,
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
            t.resumeForm.missingApiKeyToast,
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
            t.resumeForm.skillsExtractedToast,
          action: onNavigateWorkflow
            ? {
                label: t.resumeForm.atsMatching,
                onClick: () => onNavigateWorkflow('ats'),
              }
            : undefined,
        });
      }
    } catch {
      pushToast({
        variant: 'error',
        message:
          t.resumeForm.skillsGenError,
      });
    } finally {
      setIsGeneratingSkills(false);
    }
  };

  const t = getTranslation(data.language).form;
  const tDemo = getTranslation(data.language).demo;
  const showEmptyDemoCta = !isDemoMode && Boolean(onEnterDemoMode) && isEmptyResumeData(data);
  const selectedExp = rewriteIndex
    ? data.experience.find((e) => e.id === rewriteIndex)
    : undefined;

  return (
    <div className="space-y-3">
      {onOpenVersions ? (
        <div
          title={t.resumeForm.autoSaved}
          className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5 bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AppIcon icon={FolderOpen} size={14} className="text-accent shrink-0" />
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-xs text-ink-muted dark:text-gray-400 shrink-0">
                {t.resumeForm.activeVersionPrefix}
              </span>
              <span className="text-xs font-semibold text-ink-primary dark:text-gray-100 truncate max-w-[42vw] sm:max-w-[260px]">
                {activeVersion?.name || (t.resumeForm.currentCv)}
              </span>
              {activeVersion && activeVersion.isLocked && (
                <AppIcon
                  icon={Lock}
                  size={12}
                  className="text-ink-muted dark:text-gray-400 shrink-0"
                  aria-label={t.resumeForm.lockedVersion}
                />
              )}
              <span className="hidden md:inline text-[11px] text-ink-muted dark:text-gray-400">
                · {t.resumeForm.autoSaved}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenVersions}
            className="btn-press px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-[var(--radius-control)] bg-surface-subtle hover:bg-surface-muted/80 dark:bg-gray-800 dark:hover:bg-gray-750 text-ink-primary dark:text-gray-100 border border-border-subtle dark:border-gray-700 cursor-pointer shrink-0"
          >
            {t.resumeForm.manageVersions}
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
          className="btn-press flex-1 flex justify-center items-center gap-2 px-4 py-2 sm:py-2.5 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold shadow-[var(--shadow-card)] cursor-pointer"
        >
          <AppIcon icon={Sparkles} size={15} />
          <span>{t.resumeForm.globalOptimize}</span>
          {!canUseFeature('global_optimize') && <ProBadge />}
        </button>
        <button
          type="button"
          onClick={() => setImportDossierOpen(true)}
          className={`btn-press inline-flex justify-center items-center gap-2 px-4 py-2 sm:py-2.5 bg-surface-card hover:bg-surface-subtle dark:bg-gray-900 dark:hover:bg-gray-850 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold shadow-[var(--shadow-card)] cursor-pointer shrink-0 ${
            !isSimpleMode ? 'sm:hidden' : ''
          }`}
        >
          <AppIcon icon={FileText} size={15} className="text-accent" />
          <span>{t.resumeForm.importCvDossier}</span>
        </button>
      </div>

      {showEmptyDemoCta && (
        <div
          role="status"
          data-testid="empty-resume-demo-cta"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-3 rounded-[var(--radius-card)] border border-accent-border/70 dark:border-indigo-800/70 bg-accent-subtle/50 dark:bg-indigo-950/30 text-ink-primary dark:text-gray-100"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <AppIcon icon={Sparkles} size={14} className="text-accent shrink-0" />
              <span>{tDemo.emptyTitle}</span>
            </p>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-0.5 leading-snug">
              {tDemo.emptyDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={onEnterDemoMode}
            className="btn-press inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-900 text-ink-primary dark:text-gray-100 text-xs font-semibold hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer shrink-0"
          >
            {tDemo.emptyCta}
          </button>
        </div>
      )}

      {lastDossierBackup && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-[var(--radius-control)] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200">
          <span>
            {t.resumeForm.dossierImported}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onChange(lastDossierBackup);
                setLastDossierBackup(null);
                pushToast({
                  variant: 'info',
                  message: t.resumeForm.dossierReverted,
                });
              }}
              className="btn-press px-2.5 py-1 rounded-md font-semibold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
            >
              {t.resumeForm.undoImport}
            </button>
            <button
              type="button"
              onClick={() => setLastDossierBackup(null)}
              className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer"
              aria-label={t.resumeForm.dismiss}
            >
              <AppIcon icon={X} size={14} />
            </button>
          </div>
        </div>
      )}

      {/* PERSONAL INFO SECTION */}
      <PersonalInfoSection
        isSimpleMode={isSimpleMode}
        t={t}
        data={data}
        openSection={openSection}
        toggleSection={toggleSection}
        handlePersonalInfoChange={handlePersonalInfoChange}
        handlePhotoUpload={handlePhotoUpload}
        isCompressingPhoto={isCompressingPhoto}
        isDcProAllowed={isDcProAllowed}
        openUpgradeModal={openUpgradeModal}
      />

      {/* SUMMARY SECTION */}
      <SummarySection
        t={t}
        data={data}
        openSection={openSection}
        toggleSection={toggleSection}
        summaryMode={summaryMode}
        setSummaryMode={setSummaryMode}
        handleFieldChange={handleFieldChange}
      />

      {/* EXPERIENCE SECTION */}
      <ExperienceSection
        t={t}
        data={data}
        openSection={openSection}
        toggleSection={toggleSection}
        isSimpleMode={isSimpleMode}
        isDcProAllowed={isDcProAllowed}
        openUpgradeModal={openUpgradeModal}
        updateArrayItem={updateArrayItem}
        removeArrayItem={removeArrayItem}
        addArrayItem={addArrayItem}
        expModes={expModes}
        setExpModes={setExpModes}
        openExpDc={openExpDc}
        setOpenExpDc={setOpenExpDc}
        setRewriteIndex={setRewriteIndex}
      />

      {/* EDUCATION SECTION */}
      <EducationSection
        t={t}
        data={data}
        openSection={openSection}
        toggleSection={toggleSection}
        updateArrayItem={updateArrayItem}
        removeArrayItem={removeArrayItem}
        addArrayItem={addArrayItem}
        eduModes={eduModes}
        setEduModes={setEduModes}
      />

      {/* SKILLS & INTERESTS */}
      <SkillsSection
        t={t}
        data={data}
        missingKeywords={missingKeywords}
        openSection={openSection}
        toggleSection={toggleSection}
        handleFieldChange={handleFieldChange}
        updateArrayItem={updateArrayItem}
        removeArrayItem={removeArrayItem}
        addArrayItem={addArrayItem}
        isSimpleMode={isSimpleMode}
        isDcProAllowed={isDcProAllowed}
        skillInput={skillInput}
        setSkillInput={setSkillInput}
        functionalSkillInput={functionalSkillInput}
        setFunctionalSkillInput={setFunctionalSkillInput}
        interestInput={interestInput}
        setInterestInput={setInterestInput}
        isSkillFocused={isSkillFocused}
        setIsSkillFocused={setIsSkillFocused}
        activeSuggestionIndex={activeSuggestionIndex}
        setActiveSuggestionIndex={setActiveSuggestionIndex}
        suggestions={suggestions}
        handleAddSkill={handleAddSkill}
        getQuickRecommendations={getQuickRecommendations}
        handleGenerateSkillsFromExperience={handleGenerateSkillsFromExperience}
        isGeneratingSkills={isGeneratingSkills}
        skillsGeneratedRecently={skillsGeneratedRecently}
        setRewriteSkillsOpen={setRewriteSkillsOpen}
      />

      {/* PROJECTS SECTION (Pro - Dossier de compétences) */}
      {!isSimpleMode && (
        <ProjectsSection
          t={t}
          data={data}
          openSection={openSection}
          toggleSection={toggleSection}
          isDcProAllowed={isDcProAllowed}
          openUpgradeModal={openUpgradeModal}
          handleFieldChange={handleFieldChange}
        />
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
            message: t.resumeForm.optimizeApplied,
            action: onNavigateWorkflow
              ? {
                  label: t.resumeForm.pdfPreview,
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
              ? t.resumeForm.jsonImported
              : t.resumeForm.cvDossierImported.replace('{count}', String(totalChanges)),
            action: {
              label: t.resumeForm.undo,
              onClick: () => onChange(previousResume),
            },
          });
        }}
      />
      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={data.language} />}
    </div>
  );
}
