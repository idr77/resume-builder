import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Language, ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import { apiService } from '../../utils/apiService';
import {
  applyImportedDocumentToResume,
  extractTextFromImportFile,
  IMPORT_FILE_ACCEPT,
  parseDocumentWithAi,
  tryParseResumeJsonImport,
  type AiExtractedDocument,
  type DocumentImportStats,
  type ImportMergeMode,
} from '../../utils/aiDocumentImportService';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { getTranslation } from '../../i18n/translations';
import { AppIcon } from '../Common/AppIcon';
import { ErrorState } from '../Common/ErrorState';
import {
  Modal,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
  MODAL_TEXTAREA_CLASS,
} from '../Common/Modal';
import ProfileImportPanel from './ProfileImportPanel';

export interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentResume: ResumeData;
  onApplyResume: (
    nextResume: ResumeData,
    stats?: DocumentImportStats,
    isJsonImport?: boolean
  ) => void;
  language: Language;
}

export default function ImportModal({
  isOpen,
  onClose,
  currentResume,
  onApplyResume,
  language,
}: ImportModalProps) {
  const t = getTranslation(language).form.importModal;
  const [rawText, setRawText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [mergeMode, setMergeMode] = useState<ImportMergeMode>('merge');
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string>('');
  const [isLoadingApps, setIsLoadingApps] = useState(false);
  const [isLoadingFileOrDetail, setIsLoadingFileOrDetail] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [extracted, setExtracted] = useState<AiExtractedDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'document' | 'online'>('document');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadApplications = async () => {
      setIsLoadingApps(true);
      try {
        const localRaw = localStorage.getItem('ats_applications_tracker');
        const localApps: JobApplication[] = localRaw ? JSON.parse(localRaw) : [];

        let mergedApps = localApps;
        try {
          if (apiService.isLoggedIn()) {
            const cloudApps = await apiService.fetchApplicationsSummary();
            const byId = new Map<string, JobApplication>();
            for (const app of localApps) byId.set(app.id, app);
            for (const app of cloudApps) {
              const existing = byId.get(app.id);
              byId.set(app.id, existing ? { ...existing, ...app } : app);
            }
            mergedApps = Array.from(byId.values());
          }
        } catch {
          // Fallback silently to localStorage
        }

        if (cancelled) return;
        const withDossier = mergedApps.filter(
          (app) => Boolean(app.skillsDossierText?.trim()) || Boolean(app.skillsDossierFileName)
        );
        setApplications(withDossier);
      } catch {
        // Non-blocking
      } finally {
        if (!cancelled) setIsLoadingApps(false);
      }
    };

    // Initialisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setError(null);
      void loadApplications();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen]);

  const handleSelectApplication = async (appId: string) => {
    setSelectedAppId(appId);
    setUploadedFileName(null);
    setExtracted(null);
    setError(null);

    const app = applications.find((a) => a.id === appId);
    if (!app) return;

    if (app.skillsDossierText?.trim()) {
      setRawText(app.skillsDossierText);
      return;
    }

    setIsLoadingFileOrDetail(true);
    try {
      const fullApp = await apiService.fetchApplicationById(appId);
      if (fullApp?.skillsDossierText) {
        setRawText(fullApp.skillsDossierText);
        setApplications((prev) =>
          prev.map((item) =>
            item.id === appId ? { ...item, skillsDossierText: fullApp.skillsDossierText } : item
          )
        );
      }
    } catch {
      setError(
        t.fetchDossierFailed
      );
    } finally {
      setIsLoadingFileOrDetail(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSelectedAppId('');
    setExtracted(null);
    setError(null);
    setIsLoadingFileOrDetail(true);

    try {
      const text = await extractTextFromImportFile(file, language);
      setRawText(text);
      setUploadedFileName(file.name);
    } catch (err) {
      const info = formatPedagogicalError(err, language);
      setError(info.description);
    } finally {
      setIsLoadingFileOrDetail(false);
    }
  };

  const preview = useMemo(() => {
    if (!extracted) return null;
    return applyImportedDocumentToResume(currentResume, extracted, mergeMode);
  }, [extracted, currentResume, mergeMode]);

  const isJsonInput = useMemo(() => {
    const trimmed = rawText.trim();
    return trimmed.startsWith('{') && trimmed.includes('"personalInfo"');
  }, [rawText]);

  const handleAnalyzeOrImportJson = async () => {
    if (!rawText.trim()) return;
    setError(null);

    // Fast path for ResumeData JSON exports
    if (isJsonInput) {
      const jsonResume = await tryParseResumeJsonImport(rawText, currentResume);
      if (jsonResume) {
        onApplyResume(jsonResume, undefined, true);
        onClose();
        return;
      }
    }

    setIsAnalyzing(true);
    try {
      const result = await parseDocumentWithAi(rawText, language);
      setExtracted(result);
    } catch (err) {
      const info = formatPedagogicalError(err, language);
      setError(info.description);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmApply = () => {
    if (!preview) return;
    onApplyResume(preview.next, preview.stats, false);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t.title}
      icon={FileUp}
      size="2xl"
      language={language}
      closeDisabled={isAnalyzing || isLoadingFileOrDetail}
      bodyClassName="space-y-4"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isAnalyzing || isLoadingFileOrDetail}
            className={MODAL_SECONDARY_BTN_CLASS}
          >
            {t.cancel}
          </button>

          {importMode === 'document' && (!preview ? (
            <button
              type="button"
              onClick={handleAnalyzeOrImportJson}
              disabled={!rawText.trim() || isAnalyzing || isLoadingFileOrDetail}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              {isAnalyzing ? (
                <>
                  <AppIcon icon={Loader2} size={15} className="animate-spin" />
                  <span>{t.analyzing}</span>
                </>
              ) : isJsonInput ? (
                <>
                  <AppIcon icon={Check} size={15} />
                  <span>{t.importJson}</span>
                </>
              ) : (
                <>
                  <AppIcon icon={Sparkles} size={15} />
                  <span>{t.analyzeWithAi}</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmApply}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              <AppIcon icon={Check} size={15} />
              <span>{t.applyToProfile}</span>
            </button>
          ))}
        </>
      }
    >
      <p className="text-xs text-ink-secondary dark:text-gray-300 leading-relaxed">
        {t.description}
      </p>

      {/* Import source switcher: local document (AI) or online profile (US-F56) */}
      <div
        role="tablist"
        aria-label={getTranslation(language).profileImport.tabLabel}
        className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-subtle dark:bg-gray-850"
      >
        <button
          type="button"
          role="tab"
          aria-selected={importMode === 'document'}
          onClick={() => setImportMode('document')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
            importMode === 'document'
              ? 'bg-accent text-accent-foreground'
              : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-card dark:hover:bg-gray-800'
          }`}
        >
          <AppIcon icon={FileText} size={13} />
          <span>{t.documentLabel}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={importMode === 'online'}
          onClick={() => setImportMode('online')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
            importMode === 'online'
              ? 'bg-accent text-accent-foreground'
              : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-card dark:hover:bg-gray-800'
          }`}
        >
          <AppIcon icon={Upload} size={13} />
          <span>{getTranslation(language).profileImport.tabLabel}</span>
        </button>
      </div>

      {importMode === 'online' ? (
        <ProfileImportPanel
          currentResume={currentResume}
          language={language}
          onApplyImport={(nextResume, stats) => {
            onApplyResume(nextResume, stats, false);
            onClose();
          }}
        />
      ) : (
      <>
      {/* Tracker saved dossiers (if any) */}
      {!isLoadingApps && applications.length > 0 && (
        <div>
          <label className="block text-xs font-semibold text-ink-primary dark:text-gray-200 mb-1.5">
            {t.fromApplications}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-32 overflow-y-auto pr-1">
            {applications.map((app) => {
              const isSelected = selectedAppId === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => handleSelectApplication(app.id)}
                  className={`text-left px-3 py-2 rounded-[var(--radius-control)] border text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-accent bg-accent-subtle/70 dark:bg-indigo-950/50 text-ink-primary dark:text-gray-100'
                      : 'border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 hover:bg-surface-subtle dark:hover:bg-gray-850 text-ink-secondary dark:text-gray-300'
                  }`}
                >
                  <div className="font-semibold truncate">
                    {app.companyName} — {app.roleTitle}
                  </div>
                  <div className="text-[11px] text-ink-muted dark:text-gray-400 truncate mt-0.5">
                    {app.skillsDossierFileName || (t.savedDossier)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* File Upload + Textarea */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <label className="text-xs font-semibold text-ink-primary dark:text-gray-200 inline-flex items-center gap-1.5">
            <AppIcon icon={FileText} size={14} className="text-accent" />
            <span>{t.documentLabel}</span>
            {uploadedFileName && (
              <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-accent-subtle text-accent border border-accent-border">
                {uploadedFileName}
              </span>
            )}
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover cursor-pointer px-2.5 py-1 rounded-[var(--radius-control)] bg-accent-subtle/60 border border-accent-border">
            <AppIcon icon={Upload} size={13} />
            <span>{t.uploadCta}</span>
            <input
              type="file"
              accept={IMPORT_FILE_ACCEPT}
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        {isLoadingFileOrDetail ? (
          <div className="flex items-center justify-center h-44 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-850 text-xs text-ink-muted dark:text-gray-400 gap-2">
            <AppIcon icon={Loader2} size={15} className="animate-spin" />
            <span>{t.extracting}</span>
          </div>
        ) : (
          <textarea
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              if (extracted) setExtracted(null);
              if (selectedAppId) setSelectedAppId('');
              if (uploadedFileName) setUploadedFileName(null);
            }}
            className={`${MODAL_TEXTAREA_CLASS} h-44 font-mono`}
            placeholder={
              t.textareaPlaceholder
            }
          />
        )}
      </div>

      {/* Merge Mode Selector */}
      {!isJsonInput && (
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => setMergeMode('merge')}
            className={`flex-1 text-left px-3 py-2 rounded-[var(--radius-control)] border text-xs transition-colors cursor-pointer ${
              mergeMode === 'merge'
                ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-gray-100'
                : 'border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 text-ink-secondary dark:text-gray-300'
            }`}
          >
            <div className="font-semibold">
              {t.mergeTitle}
            </div>
            <div className="text-[11px] text-ink-muted dark:text-gray-400 mt-0.5">
              {t.mergeDesc}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMergeMode('replace')}
            className={`flex-1 text-left px-3 py-2 rounded-[var(--radius-control)] border text-xs transition-colors cursor-pointer ${
              mergeMode === 'replace'
                ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-gray-100'
                : 'border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 text-ink-secondary dark:text-gray-300'
            }`}
          >
            <div className="font-semibold">
              {t.replaceTitle}
            </div>
            <div className="text-[11px] text-ink-muted dark:text-gray-400 mt-0.5">
              {t.replaceDesc}
            </div>
          </button>
        </div>
      )}

      {error && (
        <ErrorState
          compact
          title={t.importError}
          description={error}
        />
      )}

      {/* AI Extraction Preview */}
      {preview && (
        <div className="bg-surface-subtle dark:bg-gray-850 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary dark:text-gray-100">
              <AppIcon icon={Sparkles} size={14} className="text-accent" />
              <span>
                {t.extractionReady}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExtracted(null)}
              className="text-[11px] text-accent hover:underline cursor-pointer"
            >
              {t.reanalyze}
            </button>
          </div>
          <ul className="text-xs text-ink-secondary dark:text-gray-300 grid grid-cols-1 sm:grid-cols-2 gap-1">
            {preview.stats.personalInfoUpdated && (
              <li>• {t.statPersonalInfo}</li>
            )}
            {preview.stats.yearsUpdated && (
              <li>• {t.statYears}</li>
            )}
            {preview.stats.summaryUpdated && (
              <li>• {t.statSummary}</li>
            )}
            {preview.stats.experiencesUpdated > 0 && (
              <li>
                • {preview.stats.experiencesUpdated}{' '}
                {t.statExperiencesEnriched}
              </li>
            )}
            {preview.stats.experiencesAdded > 0 && (
              <li>
                • {preview.stats.experiencesAdded}{' '}
                {t.statExperiencesAdded}
              </li>
            )}
            {preview.stats.missionsAdded > 0 && (
              <li>
                • {preview.stats.missionsAdded}{' '}
                {t.statMissionsAdded}
              </li>
            )}
            {preview.stats.skillsAdded > 0 && (
              <li>
                • {preview.stats.skillsAdded}{' '}
                {t.statSkillsAdded}
              </li>
            )}
            {preview.stats.dossierSkillsAdded > 0 && (
              <li>
                • {preview.stats.dossierSkillsAdded}{' '}
                {t.statDossierSkillsAdded}
              </li>
            )}
            {preview.stats.functionalSkillsAdded > 0 && (
              <li>
                • {preview.stats.functionalSkillsAdded}{' '}
                {t.statFunctionalSkillsAdded}
              </li>
            )}
            {preview.stats.projectsAdded > 0 && (
              <li>
                • {preview.stats.projectsAdded} {t.statProjectsAdded}
              </li>
            )}
            {preview.stats.educationAdded > 0 && (
              <li>
                • {preview.stats.educationAdded} {t.statEducationAdded}
              </li>
            )}
            {preview.stats.languagesAdded > 0 && (
              <li>
                • {preview.stats.languagesAdded} {t.statLanguagesAdded}
              </li>
            )}
            {preview.stats.interestsAdded > 0 && (
              <li>
                • {preview.stats.interestsAdded} {t.statInterestsAdded}
              </li>
            )}
          </ul>
        </div>
      )}
      </>
      )}
    </Modal>
  );
}
