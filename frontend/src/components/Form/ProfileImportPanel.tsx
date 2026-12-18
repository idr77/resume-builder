import React, { useId, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Contact,
  FileText,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Language, ResumeData } from '../../types/resume';
import type { ToastInput } from '../../utils/toastQueue';
import { getTranslation } from '../../i18n/translations';
import {
  applyImportedDocumentToResume,
  type AiExtractedDocument,
  type DocumentImportStats,
  type ImportMergeMode,
} from '../../utils/aiDocumentImportService';
import {
  fetchGitHubProfile,
  parseLinkedInExportFile,
  ProfileImportError,
  type ProfileImportErrorCode,
} from '../../utils/profileImport';
import { AppIcon } from '../Common/AppIcon';
import {
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../Common/Modal';

export interface ProfileImportPanelProps {
  currentResume: ResumeData;
  onApplyImport: (nextResume: ResumeData, stats: DocumentImportStats) => void;
  language: Language;
  pushToast?: (input: ToastInput) => string;
}

type ProfileImportTab = 'linkedin' | 'github';

/**
 * Panneau « Import de profil en ligne » (US-F56) :
 * import d'un export LinkedIn (ZIP/CSV) ou d'un profil GitHub public,
 * prévisualisation des champs détectés puis application via le pipeline
 * de fusion existant `applyImportedDocumentToResume`.
 */
export default function ProfileImportPanel({
  currentResume,
  onApplyImport,
  language,
  pushToast,
}: ProfileImportPanelProps) {
  const t = getTranslation(language).profileImport;
  const tabsBaseId = useId();
  const linkedinInputId = `${tabsBaseId}-linkedin-file`;

  const [activeTab, setActiveTab] = useState<ProfileImportTab>('linkedin');
  const [extracted, setExtracted] = useState<AiExtractedDocument | null>(null);
  const [mergeMode, setMergeMode] = useState<ImportMergeMode>('merge');
  const [errorCode, setErrorCode] = useState<ProfileImportErrorCode | null>(null);
  const [isLoadingLinkedIn, setIsLoadingLinkedIn] = useState(false);
  const [isLoadingGitHub, setIsLoadingGitHub] = useState(false);
  const [githubUsername, setGithubUsername] = useState('');
  const [linkedinFileName, setLinkedinFileName] = useState<string | null>(null);

  const isLoading = isLoadingLinkedIn || isLoadingGitHub;

  const resolveErrorCode = (err: unknown): ProfileImportErrorCode => {
    if (err instanceof ProfileImportError) return err.code;
    return 'fetchFailed';
  };

  const handleTabChange = (tab: ProfileImportTab) => {
    setActiveTab(tab);
    setErrorCode(null);
  };

  const handleLinkedInFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorCode(null);
    setExtracted(null);
    setIsLoadingLinkedIn(true);
    try {
      const result = await parseLinkedInExportFile(file, language);
      setExtracted(result);
      setLinkedinFileName(file.name);
      setMergeMode('merge');
    } catch (err) {
      setErrorCode(resolveErrorCode(err));
    } finally {
      setIsLoadingLinkedIn(false);
    }
  };

  const handleGitHubImport = async () => {
    const username = githubUsername.trim();
    if (!username || isLoading) return;

    setErrorCode(null);
    setExtracted(null);
    setIsLoadingGitHub(true);
    try {
      const result = await fetchGitHubProfile(username);
      setExtracted(result);
      setLinkedinFileName(null);
      setMergeMode('merge');
    } catch (err) {
      setErrorCode(resolveErrorCode(err));
    } finally {
      setIsLoadingGitHub(false);
    }
  };

  const handleApplyImport = () => {
    if (!extracted) return;
    const { next, stats } = applyImportedDocumentToResume(currentResume, extracted, mergeMode);
    onApplyImport(next, stats);
    pushToast?.({
      message: t.importedToast,
      variant: 'success',
    });
  };

  const previewRows: Array<{ label: string; value: string }> = extracted
    ? [
        ...(extracted.personalInfo.fullName
          ? [{ label: t.fields.fullName, value: extracted.personalInfo.fullName }]
          : []),
        ...(extracted.personalInfo.jobTitle
          ? [{ label: t.fields.jobTitle, value: extracted.personalInfo.jobTitle }]
          : []),
        ...(extracted.personalInfo.location
          ? [{ label: t.fields.location, value: extracted.personalInfo.location }]
          : []),
        ...(extracted.personalInfo.email
          ? [{ label: t.fields.email, value: extracted.personalInfo.email }]
          : []),
        ...(extracted.personalInfo.phone
          ? [{ label: t.fields.phone, value: extracted.personalInfo.phone }]
          : []),
        ...(extracted.personalInfo.linkedin
          ? [{ label: t.fields.linkedin, value: extracted.personalInfo.linkedin }]
          : []),
        ...(extracted.personalInfo.portfolio
          ? [{ label: t.fields.portfolio, value: extracted.personalInfo.portfolio }]
          : []),
        ...(extracted.summary
          ? [{ label: t.fields.summary, value: extracted.summary }]
          : []),
      ]
    : [];

  const previewCounts = extracted
    ? [
        { label: t.fields.experiences, count: extracted.experiences.length },
        { label: t.fields.education, count: extracted.education.length },
        { label: t.fields.skills, count: extracted.skills.length },
        { label: t.fields.projects, count: extracted.projects.length },
        { label: t.fields.languages, count: extracted.languages.length },
      ]
    : [];

  const totalDetected = extracted
    ? extracted.experiences.length +
      extracted.education.length +
      extracted.skills.length +
      extracted.projects.length +
      extracted.languages.length
    : 0;

  const tabClass = (tab: ProfileImportTab) =>
    `inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
      activeTab === tab
        ? 'border-accent bg-accent-subtle/70 dark:bg-indigo-950/50 text-accent dark:text-indigo-300'
        : 'border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-850'
    }`;

  return (
    <section
      aria-label={t.title}
      className="rounded-card border border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-850/60 p-4 space-y-4"
    >
      <div className="space-y-1">
        <h4 className="text-card-title font-semibold text-ink-primary dark:text-gray-100">
          {t.title}
        </h4>
        <p className="text-xs text-ink-secondary dark:text-gray-300 leading-relaxed">
          {t.subtitle}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={t.tabLabel}
        className="inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-[var(--radius-control)] bg-surface-muted/60 dark:bg-gray-900 border border-border-subtle dark:border-gray-800"
      >
        <button
          type="button"
          role="tab"
          id={`${tabsBaseId}-tab-linkedin`}
          aria-selected={activeTab === 'linkedin'}
          aria-controls={`${tabsBaseId}-panel-linkedin`}
          onClick={() => handleTabChange('linkedin')}
          className={`${tabClass('linkedin')} flex-1 sm:flex-none border-transparent`}
        >
          <AppIcon icon={Contact} size={14} />
          <span>{t.linkedinTitle}</span>
        </button>
        <button
          type="button"
          role="tab"
          id={`${tabsBaseId}-tab-github`}
          aria-selected={activeTab === 'github'}
          aria-controls={`${tabsBaseId}-panel-github`}
          onClick={() => handleTabChange('github')}
          className={`${tabClass('github')} flex-1 sm:flex-none border-transparent`}
        >
          <AppIcon icon={Code2} size={14} />
          <span>{t.githubTitle}</span>
        </button>
      </div>

      {activeTab === 'linkedin' ? (
        <div
          role="tabpanel"
          id={`${tabsBaseId}-panel-linkedin`}
          aria-labelledby={`${tabsBaseId}-tab-linkedin`}
          className="space-y-3"
        >
          <p className="text-xs text-ink-secondary dark:text-gray-300 leading-relaxed">
            {t.linkedinHelp}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={linkedinInputId}
              className={`${MODAL_SECONDARY_BTN_CLASS} ${
                isLoadingLinkedIn ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              <AppIcon icon={isLoadingLinkedIn ? Loader2 : Upload} size={14} className={isLoadingLinkedIn ? 'animate-spin' : ''} />
              <span>{isLoadingLinkedIn ? t.fetching : t.linkedinUploadLabel}</span>
            </label>
            <input
              id={linkedinInputId}
              type="file"
              accept=".zip,.csv"
              onChange={handleLinkedInFileChange}
              disabled={isLoading}
              className="hidden"
            />
            {linkedinFileName && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-1 rounded-full bg-accent-subtle text-accent border border-accent-border">
                <AppIcon icon={FileText} size={12} />
                <span className="truncate max-w-[180px]">{linkedinFileName}</span>
              </span>
            )}
          </div>
          <p className="text-[11px] text-ink-muted dark:text-gray-400">{t.linkedinFileHint}</p>
        </div>
      ) : (
        <div
          role="tabpanel"
          id={`${tabsBaseId}-panel-github`}
          aria-labelledby={`${tabsBaseId}-tab-github`}
          className="space-y-3"
        >
          <p className="text-xs text-ink-secondary dark:text-gray-300 leading-relaxed">
            {t.githubHelp}
          </p>
          <div>
            <label
              htmlFor={`${tabsBaseId}-github-username`}
              className={MODAL_LABEL_CLASS}
            >
              {t.githubUsernameLabel}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id={`${tabsBaseId}-github-username`}
                type="text"
                value={githubUsername}
                onChange={(e) => setGithubUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleGitHubImport();
                  }
                }}
                placeholder={t.githubUsernamePlaceholder}
                className={MODAL_INPUT_CLASS}
                disabled={isLoading}
              />
              <button
                type="button"
                onClick={() => void handleGitHubImport()}
                disabled={!githubUsername.trim() || isLoading}
                className={`${MODAL_PRIMARY_BTN_CLASS} shrink-0`}
              >
                <AppIcon
                  icon={isLoadingGitHub ? Loader2 : Code2}
                  size={15}
                  className={isLoadingGitHub ? 'animate-spin' : ''}
                />
                <span>{isLoadingGitHub ? t.fetching : t.fetchGithub}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {errorCode && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-status-danger/25 bg-status-danger-subtle/70 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-gray-100 p-3 text-xs text-ink-primary"
        >
          <AppIcon icon={AlertCircle} size={15} className="shrink-0 text-status-danger dark:text-rose-300 mt-0.5" />
          <span>{t.errors[errorCode]}</span>
        </div>
      )}

      {/* Prévisualisation des champs détectés */}
      <div className="rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary dark:text-gray-100">
            <AppIcon icon={Sparkles} size={14} className="text-accent" />
            <span>{t.previewTitle}</span>
          </div>
          {extracted && (
            <span className="text-[11px] text-ink-muted dark:text-gray-400">
              {t.fieldsFound.replace('{count}', String(totalDetected))}
            </span>
          )}
        </div>

        {!extracted ? (
          <p className="text-xs text-ink-muted dark:text-gray-400">{t.previewEmpty}</p>
        ) : (
          <div className="space-y-3">
            {previewRows.length > 0 && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {previewRows.map((row) => (
                  <div key={row.label} className="min-w-0">
                    <dt className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
                      {row.label}
                    </dt>
                    <dd className="text-ink-primary dark:text-gray-100 break-words">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="flex flex-wrap gap-1.5">
              {previewCounts.map((item) => (
                <span
                  key={item.label}
                  className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border border-border-subtle dark:border-gray-700 bg-surface-subtle dark:bg-gray-850 text-ink-secondary dark:text-gray-300"
                >
                  <span>{item.label}</span>
                  <span className="font-semibold text-ink-primary dark:text-gray-100">
                    {item.count}
                  </span>
                </span>
              ))}
            </div>

            <fieldset className="space-y-1.5">
              <legend className={MODAL_LABEL_CLASS}>{t.previewTitle}</legend>
              <div className="flex flex-col sm:flex-row gap-2">
                <label
                  className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] border text-xs cursor-pointer transition-colors ${
                    mergeMode === 'merge'
                      ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-gray-100'
                      : 'border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 text-ink-secondary dark:text-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name={`${tabsBaseId}-merge-mode`}
                    value="merge"
                    checked={mergeMode === 'merge'}
                    onChange={() => setMergeMode('merge')}
                    className="accent-[var(--color-accent)]"
                  />
                  <span>{t.mergeModeMerge}</span>
                </label>
                <label
                  className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] border text-xs cursor-pointer transition-colors ${
                    mergeMode === 'replace'
                      ? 'border-accent bg-accent-subtle/60 dark:bg-indigo-950/40 text-ink-primary dark:text-gray-100'
                      : 'border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 text-ink-secondary dark:text-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name={`${tabsBaseId}-merge-mode`}
                    value="replace"
                    checked={mergeMode === 'replace'}
                    onChange={() => setMergeMode('replace')}
                    className="accent-[var(--color-accent)]"
                  />
                  <span>{t.mergeModeReplace}</span>
                </label>
              </div>
            </fieldset>

            <button
              type="button"
              onClick={handleApplyImport}
              disabled={isLoading}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              <AppIcon icon={Check} size={15} />
              <span>{t.applyImport}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
