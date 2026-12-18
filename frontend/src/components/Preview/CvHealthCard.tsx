import { useMemo } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Pencil, XCircle } from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import { computeCvHealthScore, type CvHealthCheck, type CvHealthLevel } from '../../utils/cvHealthScore';
import { getTranslation } from '../../i18n/translations';
import { AppIcon } from '../Common/AppIcon';

interface CvHealthCardProps {
  resumeData: ResumeData;
  language: 'en' | 'fr';
  onEditSection?: (section: string) => void;
}

const CARD_CLASS =
  'bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)]';

const LEVEL_STYLES: Record<CvHealthLevel, { badge: string; bar: string; text: string }> = {
  excellent: {
    badge:
      'bg-status-success-subtle/75 dark:bg-emerald-950/40 text-status-success dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60',
    bar: 'bg-status-success',
    text: 'text-status-success',
  },
  good: {
    badge:
      'bg-accent-subtle/60 dark:bg-indigo-950/50 text-accent dark:text-indigo-300 border-accent-border/70 dark:border-indigo-800',
    bar: 'bg-accent',
    text: 'text-accent',
  },
  average: {
    badge:
      'bg-status-warning-subtle/75 dark:bg-amber-950/40 text-status-warning dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60',
    bar: 'bg-status-warning',
    text: 'text-status-warning',
  },
  low: {
    badge:
      'bg-status-danger-subtle/75 dark:bg-rose-950/40 text-status-danger dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
    bar: 'bg-status-danger',
    text: 'text-status-danger',
  },
};

const LEVEL_LABEL_KEYS: Record<
  CvHealthLevel,
  'levelExcellent' | 'levelGood' | 'levelAverage' | 'levelLow'
> = {
  excellent: 'levelExcellent',
  good: 'levelGood',
  average: 'levelAverage',
  low: 'levelLow',
};

const STATUS_ICON: Record<CvHealthCheck['status'], typeof CheckCircle2> = {
  pass: CheckCircle2,
  warn: AlertTriangle,
  fail: XCircle,
};

const STATUS_ICON_CLASS: Record<CvHealthCheck['status'], string> = {
  pass: 'text-status-success',
  warn: 'text-status-warning',
  fail: 'text-status-danger',
};

/**
 * Carte « Santé du CV » : score intrinsèque 0–100, checklist actionnable et
 * suggestions de mots-clés. Affichage uniquement, aucune logique métier ici.
 */
export default function CvHealthCard({
  resumeData,
  language,
  onEditSection,
}: CvHealthCardProps) {
  const t = getTranslation(language).cvHealth;
  const result = useMemo(() => computeCvHealthScore(resumeData), [resumeData]);
  const levelStyles = LEVEL_STYLES[result.level];
  const editSection =
    result.improvements.find((check) => check.targetSection)?.targetSection ?? 'personalInfo';

  return (
    <section
      aria-label={t.title}
      className={`${CARD_CLASS} p-4 sm:p-5 space-y-4 transition-colors duration-[var(--duration-fast)]`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-card-title font-semibold text-ink-primary dark:text-gray-100">
            <AppIcon icon={Activity} size={16} className="text-accent shrink-0" />
            <span>{t.title}</span>
          </h3>
          <p className="mt-1 text-caption text-ink-muted dark:text-gray-400">{t.subtitle}</p>
        </div>

        {onEditSection && (
          <button
            type="button"
            onClick={() => onEditSection(editSection)}
            className="btn-press inline-flex items-center justify-center gap-1.5 self-start px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border border-accent-border dark:border-indigo-800 bg-accent-subtle/60 dark:bg-indigo-950/50 text-accent dark:text-indigo-300 hover:bg-accent-subtle dark:hover:bg-indigo-950 cursor-pointer transition-colors"
          >
            <AppIcon icon={Pencil} size={13} />
            <span>{t.goToEditor}</span>
          </button>
        )}
      </div>

      {/* Score & progression accessible */}
      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-850/75 p-3.5">
        <div className="flex items-baseline gap-1">
          <span
            data-testid="cv-health-score"
            className={`text-3xl font-bold tabular-nums leading-none ${levelStyles.text}`}
          >
            {result.score}
          </span>
          <span className="text-sm font-medium text-ink-muted dark:text-gray-400">/100</span>
        </div>

        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${levelStyles.badge}`}
        >
          {t[LEVEL_LABEL_KEYS[result.level]]}
        </span>

        <div className="flex-1 min-w-[140px]">
          <span className="block mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted dark:text-gray-400">
            {t.scoreLabel}
          </span>
          <div
            role="progressbar"
            aria-label={t.scoreLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={result.score}
            className="w-full h-2 rounded-full bg-surface-muted dark:bg-gray-800 overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-[var(--duration-slow)] ease-[var(--ease-premium)] ${levelStyles.bar}`}
              style={{ width: `${result.score}%` }}
            />
          </div>
        </div>
      </div>

      {/* Checklist actionnable */}
      <div>
        <h4 className="text-xs font-semibold text-ink-secondary dark:text-gray-200 mb-2">
          {t.checklistTitle}
        </h4>
        <ul className="space-y-1.5">
          {result.checks.map((check) => {
            const isPass = check.status === 'pass';
            const StatusIcon = STATUS_ICON[check.status];
            return (
              <li
                key={check.id}
                data-testid={`cv-health-check-${check.id}`}
                data-status={check.status}
                className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-white dark:bg-gray-900 px-3 py-2"
              >
                <AppIcon
                  icon={StatusIcon}
                  size={15}
                  className={`${STATUS_ICON_CLASS[check.status]} shrink-0 mt-0.5`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-medium text-ink-primary dark:text-gray-100">
                      {t.checks[check.id]}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${STATUS_ICON_CLASS[check.status]}`}
                    >
                      {isPass ? t.completeLabel : t.incompleteLabel}
                    </span>
                  </div>
                  {!isPass && (
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted dark:text-gray-400">
                      {t.tips[check.id]}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Points forts / À améliorer */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {result.strengths.length > 0 && (
          <div className="rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/50 dark:bg-gray-850/60 p-3">
            <h4 className="text-xs font-semibold text-ink-secondary dark:text-gray-200 mb-2">
              {t.strengthsTitle}
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {result.strengths.map((check) => (
                <span
                  key={check.id}
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border bg-status-success-subtle/75 dark:bg-emerald-950/40 text-status-success dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60"
                >
                  {t.checks[check.id]}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/50 dark:bg-gray-850/60 p-3">
          <h4 className="text-xs font-semibold text-ink-secondary dark:text-gray-200 mb-2">
            {t.improvementsTitle}
          </h4>
          {result.improvements.length === 0 ? (
            <p className="text-xs font-medium text-status-success dark:text-emerald-300">
              {t.allGood}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {result.improvements.map((check) => (
                <span
                  key={check.id}
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    check.status === 'warn'
                      ? 'bg-status-warning-subtle/75 dark:bg-amber-950/40 text-status-warning dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60'
                      : 'bg-status-danger-subtle/75 dark:bg-rose-950/40 text-status-danger dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60'
                  }`}
                >
                  {t.checks[check.id]}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mots-clés suggérés */}
      <div className="pt-3 border-t border-border-subtle dark:border-gray-800">
        <h4 className="text-xs font-semibold text-ink-secondary dark:text-gray-200 mb-2">
          {t.missingKeywordsTitle}
        </h4>
        {result.suggestedKeywords.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {result.suggestedKeywords.map((keyword) => (
              <span
                key={keyword}
                className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border bg-status-warning-subtle/75 dark:bg-amber-950/40 text-status-warning dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60"
              >
                {keyword}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-muted dark:text-gray-400">{t.noMissingKeywords}</p>
        )}
      </div>
    </section>
  );
}
