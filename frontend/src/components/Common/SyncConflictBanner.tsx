import { useState } from 'react';
import { AlertTriangle, Cloud, HardDrive, Loader2 } from 'lucide-react';
import type { Language } from '../../types/resume';
import type { SavedVersion } from '../../utils/apiService';
import type { SyncableVersion } from '../../utils/syncHelpers';
import { summarizeVersionDiff } from '../../utils/syncHelpers';
import { AppIcon } from './AppIcon';

export interface SyncConflict {
  local: SyncableVersion;
  cloud: SavedVersion;
}

interface Props {
  conflicts: SyncConflict[];
  language: Language;
  isResolving?: boolean;
  onKeepLocal: (conflict: SyncConflict) => void;
  onKeepCloud: (conflict: SyncConflict) => void;
}

const FIELD_LABELS: Record<string, { fr: string; en: string }> = {
  fullName: { fr: 'Nom complet', en: 'Full name' },
  jobTitle: { fr: 'Titre', en: 'Job title' },
  summary: { fr: 'Profil (longueur)', en: 'Summary (length)' },
  experience: { fr: 'Expériences', en: 'Experiences' },
  education: { fr: 'Formations', en: 'Education' },
  skills: { fr: 'Compétences', en: 'Skills' },
  languages: { fr: 'Langues', en: 'Languages' },
  projects: { fr: 'Projets', en: 'Projects' },
  coverLetter: { fr: 'Lettre de motivation (longueur)', en: 'Cover letter (length)' },
};

function formatDate(value: string | undefined, language: Language): string {
  if (!value) return language === 'fr' ? 'Date inconnue' : 'Unknown date';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Date(parsed).toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Bandeau non bloquant de résolution des conflits de synchronisation (lot 4).
 * Compare la version locale et la version cloud et laisse l'utilisateur trancher.
 */
export default function SyncConflictBanner({
  conflicts,
  language,
  isResolving = false,
  onKeepLocal,
  onKeepCloud,
}: Props) {
  // Identifie le conflit masqué par l'utilisateur ; un nouveau conflit (identifiants
  // différents) réaffiche automatiquement le bandeau sans effet de bord.
  const [hiddenConflictKey, setHiddenConflictKey] = useState<string | null>(null);
  const conflict = conflicts[0];
  const conflictKey = conflict ? `${conflict.local.id}:${conflict.cloud.id}` : null;

  if (!conflict || !conflictKey || hiddenConflictKey === conflictKey) return null;

  const isFr = language === 'fr';
  const diff = summarizeVersionDiff(conflict.local.data, conflict.cloud.data).filter((item) => item.changed);
  const localRevision = conflict.local.revision ?? conflict.local.baseRevision;
  const cloudRevision = conflict.cloud.revision;

  return (
    <section
      role="region"
      aria-live="polite"
      aria-label={isFr ? 'Conflit de synchronisation' : 'Synchronization conflict'}
      data-testid="sync-conflict-banner"
      className="mx-3 sm:mx-5 mt-3 rounded-[var(--radius-card)] border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-100 p-3 sm:p-4 shadow-[var(--shadow-card)]"
    >
      <div className="flex items-start gap-3">
        <AppIcon
          icon={AlertTriangle}
          size={18}
          className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
        />
        <div className="flex-1 min-w-0 space-y-3">
          <div>
            <h2 className="text-sm font-semibold">
              {isFr ? 'Conflit de synchronisation détecté' : 'Synchronization conflict detected'}
            </h2>
            <p className="text-xs mt-1 text-amber-900/80 dark:text-amber-200/80">
              {isFr
                ? `La version « ${conflict.local.name} » a été modifiée à la fois localement et sur le cloud. Choisissez la version à conserver — rien n'a été écrasé.`
                : `Version "${conflict.local.name}" was modified both locally and in the cloud. Choose which version to keep — nothing was overwritten.`}
              {conflicts.length > 1 && (
                <span className="ml-1">
                  {isFr
                    ? `(${conflicts.length} conflits en attente, affichage du premier)`
                    : `(${conflicts.length} pending conflicts, showing the first)`}
                </span>
              )}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-[var(--radius-control)] border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-gray-900 p-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary dark:text-gray-100">
                <AppIcon icon={HardDrive} size={13} className="text-amber-600 dark:text-amber-400" />
                {isFr ? 'Version locale' : 'Local version'}
              </div>
              <p className="text-[11px] mt-1 text-ink-secondary dark:text-gray-300">
                {isFr ? 'Modifiée le' : 'Modified on'} {formatDate(conflict.local.updatedAtIso, language)}
                {localRevision !== undefined &&
                  ` · ${isFr ? 'révision' : 'revision'} ${localRevision}`}
              </p>
            </div>
            <div className="rounded-[var(--radius-control)] border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-gray-900 p-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary dark:text-gray-100">
                <AppIcon icon={Cloud} size={13} className="text-amber-600 dark:text-amber-400" />
                {isFr ? 'Version cloud' : 'Cloud version'}
              </div>
              <p className="text-[11px] mt-1 text-ink-secondary dark:text-gray-300">
                {isFr ? 'Modifiée le' : 'Modified on'}{' '}
                {formatDate(conflict.cloud.updatedAtIso ?? conflict.cloud.updatedAt, language)}
                {cloudRevision !== undefined &&
                  ` · ${isFr ? 'révision' : 'revision'} ${cloudRevision}`}
              </p>
            </div>
          </div>

          {diff.length > 0 && (
            <ul className="text-xs space-y-1 text-ink-primary dark:text-gray-100">
              {diff.map((item) => {
                const label = FIELD_LABELS[item.field]?.[language] ?? item.field;
                return (
                  <li key={item.field} className="flex flex-wrap gap-x-2">
                    <span className="font-medium">{label} :</span>
                    <span>
                      {isFr ? 'local' : 'local'} <strong>{item.local || '—'}</strong>
                    </span>
                    <span className="text-ink-muted dark:text-gray-400">→</span>
                    <span>
                      {isFr ? 'cloud' : 'cloud'} <strong>{item.cloud || '—'}</strong>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isResolving}
              onClick={() => onKeepLocal(conflict)}
              className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-accent hover:bg-accent-hover text-accent-foreground cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {isResolving && <AppIcon icon={Loader2} size={13} className="animate-spin" />}
              {isFr ? 'Garder la version locale (envoyer vers le cloud)' : 'Keep local version (push to cloud)'}
            </button>
            <button
              type="button"
              disabled={isResolving}
              onClick={() => onKeepCloud(conflict)}
              className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-white dark:bg-gray-900 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {isFr ? 'Garder la version cloud (ignorer le local)' : 'Keep cloud version (discard local)'}
            </button>
            <button
              type="button"
              onClick={() => setHiddenConflictKey(conflictKey)}
              className="ml-auto text-xs underline underline-offset-2 text-ink-secondary dark:text-gray-300 hover:text-ink-primary dark:hover:text-white cursor-pointer"
            >
              {isFr ? 'Masquer' : 'Hide'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
