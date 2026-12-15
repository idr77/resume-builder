import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Upload, Check, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import Modal from '../Common/Modal';
import { AppIcon } from '../Common/AppIcon';
import type { ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import { apiService } from '../../utils/apiService';
import {
  mergeDossierIntoResume,
  parseDossierMarkdown,
  type DossierImportStats,
} from '../../utils/dossierMarkdownParser';

interface ImportDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentResume: ResumeData;
  onImport: (nextResume: ResumeData, stats: DossierImportStats) => void;
}

export default function ImportDossierModal({
  isOpen,
  onClose,
  currentResume,
  onImport,
}: ImportDossierModalProps) {
  const isFr = currentResume.language === 'fr';
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string>('');
  const [markdownInput, setMarkdownInput] = useState<string>('');
  const [isLoadingApps, setIsLoadingApps] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setError(null);

    const loadApplications = async () => {
      setIsLoadingApps(true);
      try {
        const localRaw = localStorage.getItem('ats_applications_tracker');
        const localApps: JobApplication[] = localRaw ? JSON.parse(localRaw) : [];

        let mergedApps = localApps;
        try {
          const cloudApps = await apiService.fetchApplicationsSummary();
            const byId = new Map<string, JobApplication>();
            for (const app of localApps) byId.set(app.id, app);
            for (const app of cloudApps) {
              const existing = byId.get(app.id);
              byId.set(app.id, existing ? { ...existing, ...app } : app);
            }
            mergedApps = Array.from(byId.values());
        } catch {
          // Fallback to localStorage silently
        }

        if (cancelled) return;
        const withDossier = mergedApps.filter(
          (app) => Boolean(app.skillsDossierText?.trim()) || Boolean(app.skillsDossierFileName)
        );
        setApplications(withDossier);

        if (withDossier.length > 0 && !selectedAppId) {
          const first = withDossier[0];
          setSelectedAppId(first.id);
          if (first.skillsDossierText) {
            setMarkdownInput(first.skillsDossierText);
          }
        }
      } catch {
        if (!cancelled) {
          setError(
            isFr
              ? 'Impossible de charger les candidatures.'
              : 'Unable to load applications.'
          );
        }
      } finally {
        if (!cancelled) setIsLoadingApps(false);
      }
    };

    void loadApplications();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isFr]);

  const handleSelectApplication = async (appId: string) => {
    setSelectedAppId(appId);
    setError(null);
    const app = applications.find((a) => a.id === appId);
    if (!app) return;

    if (app.skillsDossierText?.trim()) {
      setMarkdownInput(app.skillsDossierText);
      return;
    }

    setIsLoadingDetail(true);
    try {
        const fullApp = await apiService.fetchApplicationById(appId);
        if (fullApp?.skillsDossierText) {
          setMarkdownInput(fullApp.skillsDossierText);
          setApplications((prev) =>
            prev.map((item) =>
              item.id === appId
                ? { ...item, skillsDossierText: fullApp.skillsDossierText }
                : item
            )
          );
        }
      } catch {
        setError(
          isFr
            ? 'Impossible de récupérer le contenu du DC depuis le cloud.'
            : 'Unable to fetch skills dossier content from cloud.'
        );
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMarkdownInput(reader.result);
        setSelectedAppId('');
        setError(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const preview = useMemo(() => {
    if (!markdownInput.trim()) return null;
    const parsed = parseDossierMarkdown(markdownInput);
    return mergeDossierIntoResume(currentResume, parsed);
  }, [markdownInput, currentResume]);

  const hasChanges = useMemo(() => {
    if (!preview) return false;
    const s = preview.stats;
    return (
      s.experiencesUpdated > 0 ||
      s.experiencesAdded > 0 ||
      s.skillsAdded > 0 ||
      s.functionalSkillsAdded > 0 ||
      s.projectsAdded > 0 ||
      s.educationAdded > 0 ||
      s.languagesAdded > 0 ||
      s.summaryUpdated ||
      s.yearsUpdated
    );
  }, [preview]);

  const handleConfirm = () => {
    if (!preview) return;
    onImport(preview.next, preview.stats);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isFr ? 'Importer un Dossier de Compétences (DC)' : 'Import Skills Dossier'}
      icon={FileText}
    >
      <div className="space-y-4">
        <p className="text-xs text-ink-muted dark:text-gray-400">
          {isFr
            ? 'Enrichissez votre profil depuis un DC Markdown déjà présent dans vos candidatures ou collez-le directement.'
            : 'Enrich your profile from a Markdown skills dossier in your applications or paste it directly.'}
        </p>
        {/* Source: Candidatures */}
        <div>
          <label className="block text-xs font-semibold text-ink-primary dark:text-gray-200 mb-1.5">
            {isFr ? '1. Choisir depuis vos candidatures' : '1. Pick from your applications'}
          </label>
          {isLoadingApps ? (
            <div className="flex items-center gap-2 text-xs text-ink-muted dark:text-gray-400 py-2">
              <AppIcon icon={Loader2} size={14} className="animate-spin" />
              <span>{isFr ? 'Chargement des candidatures...' : 'Loading applications...'}</span>
            </div>
          ) : applications.length === 0 ? (
            <p className="text-xs text-ink-muted dark:text-gray-400 bg-surface-subtle dark:bg-gray-850 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] px-3 py-2.5">
              {isFr
                ? 'Aucun Dossier de Compétences trouvé dans vos candidatures. Vous pouvez coller votre Markdown ci-dessous ou importer un fichier .md.'
                : 'No Skills Dossier found in your applications. You can paste Markdown below or upload a .md file.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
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
                      {app.skillsDossierFileName ||
                        (app.skillsDossierText
                          ? `${app.skillsDossierText.slice(0, 55).replace(/\n/g, ' ')}...`
                          : isFr
                            ? 'DC enregistré'
                            : 'Saved dossier')}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Markdown Editor / Upload */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-ink-primary dark:text-gray-200">
              {isFr ? '2. Contenu Markdown du DC' : '2. Markdown Dossier Content'}
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover cursor-pointer">
              <AppIcon icon={Upload} size={13} />
              <span>{isFr ? 'Charger un fichier .md' : 'Upload .md file'}</span>
              <input
                type="file"
                accept=".md,.txt,text/markdown,text/plain"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
          {isLoadingDetail ? (
            <div className="flex items-center justify-center h-36 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-850 text-xs text-ink-muted dark:text-gray-400 gap-2">
              <AppIcon icon={Loader2} size={15} className="animate-spin" />
              <span>{isFr ? 'Récupération du DC...' : 'Fetching dossier...'}</span>
            </div>
          ) : (
            <textarea
              value={markdownInput}
              onChange={(e) => {
                setMarkdownInput(e.target.value);
                if (selectedAppId) setSelectedAppId('');
              }}
              rows={7}
              placeholder={
                isFr
                  ? '# Dossier de Compétences\n## Compétences Techniques\n- Java, React, TypeScript\n## Expériences Professionnelles\n### Développeur Senior — Entreprise (2021 - Présent)\n...'
                  : '# Skills Dossier\n## Technical Skills\n- Java, React, TypeScript\n...'
              }
              className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          )}
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-[var(--radius-control)] px-3 py-2">
            <AppIcon icon={AlertCircle} size={14} />
            <span>{error}</span>
          </div>
        )}

        {/* Live Preview of what will be merged */}
        {preview && (
          <div className="bg-surface-subtle dark:bg-gray-850 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-control)] p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary dark:text-gray-100">
              <AppIcon icon={Sparkles} size={14} className="text-accent" />
              <span>
                {isFr
                  ? 'Aperçu de la fusion (sans écraser vos données existantes) :'
                  : 'Merge preview (non-destructive):'}
              </span>
            </div>
            {hasChanges ? (
              <ul className="text-xs text-ink-secondary dark:text-gray-300 grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1">
                {preview.stats.experiencesUpdated > 0 && (
                  <li>
                    • {preview.stats.experiencesUpdated}{' '}
                    {isFr ? 'expérience(s) enrichie(s)' : 'experience(s) enriched'}
                  </li>
                )}
                {preview.stats.experiencesAdded > 0 && (
                  <li>
                    • {preview.stats.experiencesAdded}{' '}
                    {isFr ? 'nouvelle(s) expérience(s)' : 'new experience(s)'}
                  </li>
                )}
                {preview.stats.skillsAdded > 0 && (
                  <li>
                    • {preview.stats.skillsAdded}{' '}
                    {isFr ? 'compétence(s) technique(s)' : 'technical skill(s)'}
                  </li>
                )}
                {preview.stats.functionalSkillsAdded > 0 && (
                  <li>
                    • {preview.stats.functionalSkillsAdded}{' '}
                    {isFr ? 'compétence(s) fonctionnelle(s)' : 'functional skill(s)'}
                  </li>
                )}
                {preview.stats.projectsAdded > 0 && (
                  <li>
                    • {preview.stats.projectsAdded} {isFr ? 'projet(s)' : 'project(s)'}
                  </li>
                )}
                {preview.stats.educationAdded > 0 && (
                  <li>
                    • {preview.stats.educationAdded} {isFr ? 'formation(s)' : 'education item(s)'}
                  </li>
                )}
                {preview.stats.languagesAdded > 0 && (
                  <li>
                    • {preview.stats.languagesAdded} {isFr ? 'langue(s)' : 'language(s)'}
                  </li>
                )}
                {preview.stats.yearsUpdated && (
                  <li>• {isFr ? "Années d'expérience ajoutées" : 'Years of experience added'}</li>
                )}
                {preview.stats.summaryUpdated && (
                  <li>• {isFr ? 'Résumé / Synthèse mis à jour' : 'Summary updated'}</li>
                )}
              </ul>
            ) : (
              <p className="text-xs text-ink-muted dark:text-gray-400">
                {isFr
                  ? 'Aucune nouvelle donnée détectée par rapport à votre profil actuel.'
                  : 'No new data detected compared to your current profile.'}
              </p>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex justify-end gap-2.5 pt-2 border-t border-border-subtle dark:border-gray-800">
          <button
            type="button"
            onClick={onClose}
            className="btn-press px-3.5 py-2 text-xs font-semibold rounded-[var(--radius-control)] bg-surface-subtle hover:bg-surface-muted dark:bg-gray-800 dark:hover:bg-gray-750 text-ink-primary dark:text-gray-100 border border-border-subtle dark:border-gray-700 cursor-pointer"
          >
            {isFr ? 'Annuler' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!preview || !hasChanges}
            className="btn-press inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-control)] bg-accent hover:bg-accent-hover text-accent-foreground disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <AppIcon icon={Check} size={14} />
            <span>{isFr ? 'Importer dans mon profil' : 'Import into profile'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
