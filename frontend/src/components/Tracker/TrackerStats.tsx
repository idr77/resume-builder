import { useMemo, useState } from 'react';
import {
  Activity,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  FileEdit,
  ListChecks,
  Percent,
  Plus,
  Send,
  Sparkles,
  Target,
} from 'lucide-react';
import type { JobApplication } from '../../types/tracker';
import type { Language, ResumeData } from '../../types/resume';
import type { UiMode } from '../../utils/uiMode';
import { getTranslation } from '../../i18n/translations';
import { getApplicationStatusMeta } from '../../utils/trackerHelpers';
import {
  computeTrackerStats,
  type TrackerBreakdownItem,
  type TrackerFunnelStage,
} from '../../utils/trackerStats';
import { computeAggregatedSkillGap, type SkillGapScope } from '../../utils/skillGap';
import { loadWishlistOffers, type WishlistOffer } from '../../utils/wishlist';
import { AppIcon } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';

interface Props {
  applications: JobApplication[];
  language: Language;
  uiMode?: UiMode;
  /** Ouvre le formulaire de création de candidature depuis l'état vide. */
  onAddApplication?: () => void;
  /** Date de référence injectable (tests / rendu serveur). */
  now?: Date;
  /** CV actif permettant de calculer l'analyse Skill Gap agrégée. */
  activeResumeData?: ResumeData;
  /** Offres en veille (sinon chargées depuis `localStorage` via `loadWishlistOffers`). */
  wishlistOffers?: WishlistOffer[];
  /** Redirige vers l'éditeur de CV pour ajouter les compétences manquantes. */
  onNavigateToEditor?: () => void;
  /** Redirige vers l'onglet d'analyse ATS. */
  onNavigateToAts?: () => void;
}

const CARD_SURFACE_CLASS =
  'bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]';

const FUNNEL_BAR_CLASS: Record<TrackerFunnelStage['key'], string> = {
  draft: 'bg-ink-muted dark:bg-gray-500',
  applied: 'bg-status-info',
  interviewing: 'bg-status-warning',
  offer: 'bg-status-success',
  accepted: 'bg-emerald-600 dark:bg-emerald-400',
};

const KPI_ACCENT_CLASS = {
  neutral: 'text-ink-muted dark:text-gray-400',
  info: 'text-status-info',
  success: 'text-status-success',
  warning: 'text-status-warning',
  accent: 'text-accent dark:text-indigo-300',
} as const;

interface KpiItem {
  testId: string;
  label: string;
  value: string;
  hint?: string;
  icon: typeof Briefcase;
  iconClass: string;
}

const clampPercent = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

/**
 * Vue « Statistiques » du tracker de candidatures : KPI sobres, entonnoir CSS pur,
 * répartitions et volume mensuel. Purement présentationnelle à partir de `computeTrackerStats` ;
 * en Mode Simplifié, seuls les KPI essentiels sont affichés.
 */
export function TrackerStats({
  applications,
  language,
  uiMode = 'advanced',
  onAddApplication,
  now,
  activeResumeData,
  wishlistOffers,
  onNavigateToEditor,
  onNavigateToAts,
}: Props) {
  const t = getTranslation(language).trackerStats;
  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const canUseSkillGap = canUseFeature('skill_gap_analysis');
  const isSimpleMode = uiMode === 'simple';
  const isFrench = language === 'fr';
  const [skillGapScope, setSkillGapScope] = useState<SkillGapScope>('all');

  const referenceDate = useMemo(() => now ?? new Date(), [now]);
  const stats = useMemo(
    () => computeTrackerStats(applications, referenceDate),
    [applications, referenceDate]
  );

  const resolvedWishlistOffers = useMemo(
    () => wishlistOffers ?? loadWishlistOffers(),
    [wishlistOffers]
  );

  const skillGap = useMemo(() => {
    if (!activeResumeData || isSimpleMode || stats.total === 0) {
      return null;
    }
    return computeAggregatedSkillGap(activeResumeData, applications, resolvedWishlistOffers, {
      scope: skillGapScope,
    });
  }, [activeResumeData, applications, isSimpleMode, resolvedWishlistOffers, skillGapScope, stats.total]);

  if (stats.total === 0) {
    return (
      <section data-testid="tracker-stats" aria-label={t.ariaLabel} className="space-y-4">
        <EmptyState
          icon={Activity}
          lang={language}
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={
            onAddApplication
              ? { label: t.emptyCta, icon: Plus, onClick: onAddApplication }
              : undefined
          }
        />
      </section>
    );
  }

  const kpis: KpiItem[] = [
    {
      testId: 'tracker-stats-kpi-total',
      label: t.kpiTotal,
      value: String(stats.total),
      icon: Briefcase,
      iconClass: KPI_ACCENT_CLASS.neutral,
    },
    {
      testId: 'tracker-stats-kpi-sent',
      label: t.kpiSent,
      value: String(stats.sent),
      hint: t.kpiSentHint,
      icon: Send,
      iconClass: KPI_ACCENT_CLASS.info,
    },
    {
      testId: 'tracker-stats-kpi-response-rate',
      label: t.kpiResponseRate,
      value: stats.responseRate === null ? '—' : `${stats.responseRate} %`,
      hint: t.kpiResponseRateHint
        .replace('{responded}', String(stats.responded))
        .replace('{sent}', String(stats.sent)),
      icon: Percent,
      iconClass: KPI_ACCENT_CLASS.accent,
    },
    {
      testId: 'tracker-stats-kpi-upcoming-interviews',
      label: t.kpiUpcomingInterviews,
      value: String(stats.upcomingInterviews),
      hint: t.kpiUpcomingInterviewsHint,
      icon: Calendar,
      iconClass: KPI_ACCENT_CLASS.warning,
    },
    {
      testId: 'tracker-stats-kpi-offers',
      label: t.kpiOffers,
      value: String(stats.funnel[3].count),
      hint: t.kpiOffersHint,
      icon: CheckCircle2,
      iconClass: KPI_ACCENT_CLASS.success,
    },
  ];

  const maxFunnelCount = Math.max(...stats.funnel.map((stage) => stage.count), 1);
  const maxMonthlyCount = Math.max(...stats.monthlyVolume.map((item) => item.count), 1);

  const monthFormatter = new Intl.DateTimeFormat(isFrench ? 'fr-FR' : 'en-US', {
    month: 'short',
  });

  const formatMonthLabel = (monthKey: string): string => {
    const [year, month] = monthKey.split('-').map(Number);
    if (!year || !month) return monthKey;
    return monthFormatter.format(new Date(year, month - 1, 1));
  };

  const funnelLabel = (key: TrackerFunnelStage['key']): string => {
    if (key === 'draft') return t.funnelDraftLabel;
    return getApplicationStatusMeta(key, language).localizedLabel;
  };

  const breakdownLabel = (kind: 'contract' | 'company', key: string): string => {
    if (kind === 'contract') {
      if (key === 'cdi') return t.contractCdi;
      if (key === 'freelance') return t.contractFreelance;
      return key;
    }
    switch (key) {
      case 'startup':
        return t.companyStartup;
      case 'scaleup':
        return t.companyScaleup;
      case 'pme':
        return t.companyPme;
      case 'esn':
        return t.companyEsn;
      case 'grand_groupe':
        return t.companyGrandGroupe;
      default:
        return key;
    }
  };

  const renderBreakdown = (
    testId: string,
    title: string,
    items: TrackerBreakdownItem[],
    labelFor: (key: string) => string
  ) => (
    <div className={`${CARD_SURFACE_CLASS} p-4 space-y-3`} data-testid={testId}>
      <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">{title}</h3>
      {items.length === 0 ? (
        <p className="text-xs text-ink-muted dark:text-gray-400">{t.breakdownNoData}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary dark:text-gray-300">
                <span className="truncate">{labelFor(item.key)}</span>
                <span className="tabular-nums shrink-0 text-ink-muted dark:text-gray-400">
                  {t.shareLabel
                    .replace('{count}', String(item.count))
                    .replace('{percent}', String(item.percent))}
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={clampPercent(item.percent)}
                aria-label={`${labelFor(item.key)}: ${item.percent}%`}
                className="h-1.5 w-full rounded-full bg-surface-subtle dark:bg-gray-800 overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-accent/80 dark:bg-indigo-400"
                  style={{ width: `${clampPercent(item.percent)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <section data-testid="tracker-stats" aria-label={t.ariaLabel} className="space-y-4">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {kpis.map((kpi) => (
          <div
            key={kpi.testId}
            data-testid={kpi.testId}
            className={`${CARD_SURFACE_CLASS} p-3.5 space-y-1.5`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wide text-ink-muted dark:text-gray-400">
                {kpi.label}
              </span>
              <AppIcon icon={kpi.icon} size={15} className={`shrink-0 ${kpi.iconClass}`} />
            </div>
            <p className="text-2xl font-semibold tabular-nums text-ink-primary dark:text-gray-100">
              {kpi.value}
            </p>
            {kpi.hint && (
              <p className="text-[11px] text-ink-muted dark:text-gray-400 leading-snug">
                {kpi.hint}
              </p>
            )}
          </div>
        ))}
      </div>

      {isSimpleMode ? (
        <p
          data-testid="tracker-stats-simple-hint"
          className="text-xs text-ink-muted dark:text-gray-400 px-1"
        >
          {t.simpleModeHint}
        </p>
      ) : (
        <>
          <p className="text-[11px] text-ink-muted dark:text-gray-400 px-1 leading-snug">
            {t.responseRateNote}
          </p>

          {/* Funnel */}
          <div className={`${CARD_SURFACE_CLASS} p-4 space-y-3`} data-testid="tracker-stats-funnel">
            <div className="flex items-center gap-2">
              <AppIcon icon={ListChecks} size={15} className="text-ink-muted dark:text-gray-400" />
              <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">
                {t.funnelTitle}
              </h3>
            </div>
            <ol className="space-y-3">
              {stats.funnel.map((stage) => {
                const width = clampPercent((stage.count / maxFunnelCount) * 100);
                const label = funnelLabel(stage.key);
                return (
                  <li key={stage.key} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-medium text-ink-secondary dark:text-gray-300">
                        {label}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        {stage.conversionPercent !== null && (
                          <span
                            data-testid={`tracker-stats-funnel-conversion-${stage.key}`}
                            className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 tabular-nums"
                          >
                            {t.funnelConversionLabel.replace(
                              '{rate}',
                              String(stage.conversionPercent)
                            )}
                          </span>
                        )}
                        <span className="tabular-nums font-semibold text-ink-primary dark:text-gray-100">
                          {stage.count}
                        </span>
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={width}
                      aria-label={`${label}: ${stage.count}`}
                      className="h-2 w-full rounded-full bg-surface-subtle dark:bg-gray-800 overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full ${FUNNEL_BAR_CLASS[stage.key]}`}
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="text-[11px] text-ink-muted dark:text-gray-400">{t.funnelDraftNote}</p>
          </div>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {renderBreakdown(
              'tracker-stats-contract-breakdown',
              t.breakdownContractTitle,
              stats.contractBreakdown,
              (key) => breakdownLabel('contract', key)
            )}
            {renderBreakdown(
              'tracker-stats-company-breakdown',
              t.breakdownCompanyTitle,
              stats.companyTypeBreakdown,
              (key) => breakdownLabel('company', key)
            )}
            {renderBreakdown(
              'tracker-stats-resume-breakdown',
              t.breakdownResumeTitle,
              stats.resumeVersionBreakdown,
              (key) => t.resumeVersionLabel.replace('{id}', key)
            )}

            {/* Timing */}
            <div className={`${CARD_SURFACE_CLASS} p-4 space-y-3`} data-testid="tracker-stats-timing">
              <div className="flex items-center gap-2">
                <AppIcon icon={Clock} size={15} className="text-ink-muted dark:text-gray-400" />
                <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">
                  {t.timingTitle}
                </h3>
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-secondary dark:text-gray-300">{t.avgPendingAgeLabel}</dt>
                  <dd className="tabular-nums font-semibold text-ink-primary dark:text-gray-100 shrink-0">
                    {stats.averagePendingAgeDays === null
                      ? '—'
                      : t.timingDaysValue.replace(
                          '{days}',
                          String(stats.averagePendingAgeDays)
                        )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-secondary dark:text-gray-300">
                    {t.avgNextFollowUpLabel}
                  </dt>
                  <dd className="tabular-nums font-semibold text-ink-primary dark:text-gray-100 shrink-0">
                    {stats.averageDaysToNextFollowUp === null
                      ? '—'
                      : t.timingDaysValue.replace(
                          '{days}',
                          String(stats.averageDaysToNextFollowUp)
                        )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-secondary dark:text-gray-300">
                    {t.rejectedWithoutInterviewLabel}
                  </dt>
                  <dd className="tabular-nums font-semibold text-ink-primary dark:text-gray-100 shrink-0">
                    {stats.rejectedWithoutInterview}
                  </dd>
                </div>
              </dl>
              {stats.averagePendingAgeDays === null && stats.averageDaysToNextFollowUp === null && (
                <p className="text-[11px] text-ink-muted dark:text-gray-400">{t.timingNoData}</p>
              )}
            </div>
          </div>

          {/* Monthly volume */}
          <div className={`${CARD_SURFACE_CLASS} p-4 space-y-3`} data-testid="tracker-stats-monthly">
            <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">
              {t.monthlyTitle}
            </h3>
            <div className="flex items-end gap-2 sm:gap-3">
              {stats.monthlyVolume.map((item) => {
                const heightPercent = clampPercent((item.count / maxMonthlyCount) * 100);
                const monthLabel = formatMonthLabel(item.month);
                return (
                  <div key={item.month} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                    <span className="text-[11px] tabular-nums text-ink-muted dark:text-gray-400 h-4">
                      {item.count > 0 ? item.count : ''}
                    </span>
                    <div
                      role="img"
                      aria-label={t.monthlyBarAria
                        .replace('{month}', monthLabel)
                        .replace('{count}', String(item.count))}
                      className="w-full max-w-10 h-24 flex items-end"
                    >
                      <div
                        className="w-full rounded-t bg-accent dark:bg-indigo-400"
                        style={{ height: `${heightPercent}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-ink-secondary dark:text-gray-300 truncate max-w-full">
                      {monthLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Skill Gap across targeted offers (US-F66 — Pro) */}
          {skillGap &&
            (!canUseSkillGap ? (
              <div
                className={`${CARD_SURFACE_CLASS} p-4 space-y-3`}
                data-testid="tracker-stats-skill-gap-locked"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <AppIcon
                        icon={Target}
                        size={15}
                        className="text-accent dark:text-indigo-300 shrink-0"
                      />
                      <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">
                        {t.skillGapTitle}
                      </h3>
                      <ProBadge />
                      {skillGap.analyzedOffersCount > 0 && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-300 tabular-nums">
                          {t.skillGapOffersReady.replace(
                            '{count}',
                            String(skillGap.analyzedOffersCount)
                          )}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted dark:text-gray-400">
                      {t.skillGapProLockedDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="skill-gap-unlock-pro"
                    onClick={() => openUpgradeModal('skill_gap_analysis')}
                    className="btn-press inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[var(--radius-control)] bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-950/70 transition-colors duration-[var(--duration-fast)] cursor-pointer shrink-0 self-start sm:self-center"
                  >
                    <AppIcon icon={Crown} size={14} />
                    <span>{t.skillGapUnlockPro}</span>
                  </button>
                </div>
              </div>
            ) : (
            <div className={`${CARD_SURFACE_CLASS} p-4 space-y-4`} data-testid="tracker-stats-skill-gap">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <AppIcon icon={Target} size={15} className="text-accent dark:text-indigo-300 shrink-0" />
                    <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">
                      {t.skillGapTitle}
                    </h3>
                    <span
                      data-testid="skill-gap-analyzed-count"
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-300 tabular-nums"
                    >
                      {t.skillGapAnalyzedCount.replace('{count}', String(skillGap.analyzedOffersCount))}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted dark:text-gray-400">
                    {t.skillGapSubtitle}
                  </p>
                </div>

                {/* Scope filter pills */}
                <div
                  role="group"
                  aria-label={t.skillGapTitle}
                  className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700 shrink-0 self-start"
                >
                  {(
                    [
                      { key: 'all', label: t.skillGapFilterAll },
                      { key: 'active', label: t.skillGapFilterActive },
                      { key: 'wishlist', label: t.skillGapFilterWishlist },
                    ] as const
                  ).map((option) => {
                    const isSelected = skillGapScope === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        data-testid={`skill-gap-filter-${option.key}`}
                        aria-pressed={isSelected}
                        onClick={() => setSkillGapScope(option.key)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-[calc(var(--radius-control)-2px)] transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                          isSelected
                            ? 'bg-white dark:bg-gray-900 text-ink-primary dark:text-gray-100 shadow-xs'
                            : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {skillGap.analyzedOffersCount === 0 || skillGap.items.length === 0 ? (
                <p
                  data-testid="skill-gap-empty"
                  className="text-xs text-ink-muted dark:text-gray-400 py-2"
                >
                  {t.skillGapEmpty}
                </p>
              ) : (
                <ul className="space-y-3" data-testid="skill-gap-list">
                  {skillGap.items.map((item) => {
                    const width = clampPercent(item.frequencyPct);
                    const visibleSources = item.sources.slice(0, 3);
                    const remainingSourcesCount = item.sources.length - visibleSources.length;
                    const sourcesTitle = item.sources.join(', ');
                    return (
                      <li
                        key={item.keyword}
                        data-testid={`skill-gap-item-${item.keyword}`}
                        className="space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-ink-primary dark:text-gray-100">
                            {item.keyword}
                          </span>
                          <div className="inline-flex items-center gap-2 shrink-0">
                            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-300 tabular-nums">
                              {t.skillGapMissingIn
                                .replace('{count}', String(item.count))
                                .replace('{total}', String(item.totalOffers))}
                            </span>
                            <span className="text-xs font-semibold tabular-nums text-ink-primary dark:text-gray-100 w-9 text-right">
                              {item.frequencyPct}%
                            </span>
                          </div>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={width}
                          aria-label={`${item.keyword}: ${item.frequencyPct}%`}
                          className="h-1.5 w-full rounded-full bg-surface-subtle dark:bg-gray-800 overflow-hidden"
                        >
                          <div
                            className="h-full rounded-full bg-status-warning dark:bg-amber-400"
                            style={{ width: `${width}%` }}
                          />
                        </div>
                        {visibleSources.length > 0 && (
                          <p
                            title={sourcesTitle}
                            className="text-[11px] text-ink-muted dark:text-gray-400 truncate"
                          >
                            {visibleSources.join(', ')}
                            {remainingSourcesCount > 0 ? ` +${remainingSourcesCount}` : ''}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {(onNavigateToEditor || onNavigateToAts) && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle dark:border-gray-800">
                  {onNavigateToEditor && (
                    <button
                      type="button"
                      data-testid="skill-gap-go-editor"
                      onClick={onNavigateToEditor}
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[var(--radius-control)] bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white transition-colors duration-[var(--duration-fast)] cursor-pointer"
                    >
                      <AppIcon icon={FileEdit} size={14} />
                      <span>{t.skillGapGoEditor}</span>
                    </button>
                  )}
                  {onNavigateToAts && (
                    <button
                      type="button"
                      data-testid="skill-gap-go-ats"
                      onClick={onNavigateToAts}
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[var(--radius-control)] bg-accent text-white hover:bg-accent/90 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors duration-[var(--duration-fast)] cursor-pointer"
                    >
                      <AppIcon icon={Sparkles} size={14} />
                      <span>{t.skillGapGoAts}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            ))}
        </>
      )}
    </section>
  );
}

export default TrackerStats;
