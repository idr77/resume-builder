import React, { useEffect, useState } from 'react';
import { Clock, Crown, Loader2, RefreshCw, Search, Shield, TrendingUp, Users } from 'lucide-react';
import type { AdminUsageSummary, AdminUserRow, AdminUserUsageRow } from '../../types/billing';
import type { Language } from '../../types/resume';
import { apiService } from '../../utils/apiService';
import { formatLastActivity, formatTokenCount, usagePercent } from '../../utils/adminUsageFormat';
import { AppIcon } from '../Common/AppIcon';
import { MODAL_INPUT_CLASS, MODAL_SECONDARY_BTN_CLASS } from '../Common/Modal';
import { getTranslation } from '../../i18n/translations';

interface AdminUsersSectionProps {
  language: Language;
  onPlanUpdated?: () => void;
}

export const AdminUsersSection: React.FC<AdminUsersSectionProps> = ({ language, onPlanUpdated }) => {
  const t = getTranslation(language).admin;
  const tu = getTranslation(language).adminUsage;
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [summary, setSummary] = useState<AdminUsageSummary | null>(null);
  const [usageRows, setUsageRows] = useState<AdminUserUsageRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [usageLoading, setUsageLoading] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);

  const loadData = async (query = '') => {
    setLoading(true);
    setError(null);
    try {
      const [usersData, summaryData] = await Promise.all([
        apiService.getAdminUsers(query),
        apiService.getAdminUsageSummary(),
      ]);
      setUsers(usersData);
      setSummary(summaryData);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (t.failedLoadAdminData));
    } finally {
      setLoading(false);
    }
  };

  const loadUsage = async (query = '') => {
    setUsageLoading(true);
    setUsageError(null);
    try {
      const rows = await apiService.fetchAdminUserUsage(query);
      setUsageRows(Array.isArray(rows) ? rows : []);
    } catch {
      setUsageError(tu.error);
    } finally {
      setUsageLoading(false);
    }
  };

  const refreshAll = (query = '') => {
    void loadData(query);
    void loadUsage(query);
  };

  useEffect(() => {
    // Chargement initial différé d'un tick pour éviter les rendus en cascade.
    const timer = window.setTimeout(() => {
      void loadData('');
      void loadUsage('');
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const handleTogglePlan = async (row: AdminUserRow) => {
    setBusyUserId(row.userId);
    setError(null);
    try {
      const nextPlan = row.planTier === 'PRO' ? 'FREE' : 'PRO';
      await apiService.updateAdminUserPlan(row.userId, { planTier: nextPlan });
      await loadData(search);
      onPlanUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (t.planUpdateFailed));
    } finally {
      setBusyUserId(null);
    }
  };

  const handleSetTokens = async (row: AdminUserRow, tokenBalance: number) => {
    setBusyUserId(row.userId);
    setError(null);
    try {
      await apiService.updateAdminUserPlan(row.userId, { tokenBalance });
      await loadData(search);
      onPlanUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (t.tokenUpdateFailed));
    } finally {
      setBusyUserId(null);
    }
  };

  const usageDisplay = usageRows.map((row: AdminUserUsageRow) => ({
    row,
    isPro: row.planTier === 'PRO',
    lastLabel: formatLastActivity(row.lastActivity, language),
    pct: usagePercent(row.tokensUsedMonth, row.monthlyTokenLimit),
  }));

  const dailyPct =
    summary && summary.globalDailyTokenCap > 0
      ? Math.min(100, Math.round((summary.tokensConsumedToday / summary.globalDailyTokenCap) * 100))
      : 0;

  return (
    <div className="p-4 rounded-[var(--radius-card)] bg-surface-subtle/60 dark:bg-gray-850 border border-border-default dark:border-gray-700 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AppIcon icon={Shield} size={16} className="text-accent shrink-0" />
          <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">
            {t.freemiumAiQuotasAdministration}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => refreshAll(search)}
          disabled={loading || usageLoading}
          className={`${MODAL_SECONDARY_BTN_CLASS} !px-2.5 !py-1 text-xs`}
        >
          <AppIcon icon={RefreshCw} size={13} className={loading || usageLoading ? 'animate-spin' : ''} />
          <span>{t.refresh}</span>
        </button>
      </div>

      {/* Daily Global AI Budget Bar */}
      {summary && (
        <div className="p-3 rounded-[var(--radius-control)] bg-white dark:bg-gray-900 border border-border-subtle dark:border-gray-800 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-secondary dark:text-gray-300">
              {t.dailyGlobalAiUsageServerKey}
            </span>
            <span className="font-mono text-ink-primary dark:text-gray-100">
              {summary.tokensConsumedToday.toLocaleString()} / {summary.globalDailyTokenCap.toLocaleString()} tokens ({dailyPct}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-subtle dark:bg-gray-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                dailyPct >= 90 ? 'bg-red-500' : dailyPct >= 70 ? 'bg-amber-500' : 'bg-accent'
              }`}
              style={{ width: `${dailyPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted dark:text-gray-400">
            <span className="inline-flex items-center gap-1">
              <AppIcon icon={Users} size={12} />
              {summary.totalUsers} {t.users}
            </span>
            <span>
              Freemium: <strong className="text-ink-primary dark:text-gray-200">{summary.freemiumEnabled ? 'ON' : 'OFF'}</strong>
            </span>
            <span>
              Stripe: <strong className="text-ink-primary dark:text-gray-200">{summary.stripeConfigured ? 'ON' : 'OFF'}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <AppIcon
            icon={Search}
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') refreshAll(search);
            }}
            placeholder={t.searchEmail}
            className={`${MODAL_INPUT_CLASS} !pl-8`}
          />
        </div>
        <button
          type="button"
          onClick={() => refreshAll(search)}
          className={`${MODAL_SECONDARY_BTN_CLASS} !py-2`}
        >
          {t.filter}
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-[var(--radius-control)] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Users list */}
      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
        {users.map((row) => {
          const isRowPro = row.planTier === 'PRO';
          const isBusy = busyUserId === row.userId;
          return (
            <div
              key={row.userId}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-[var(--radius-control)] bg-white dark:bg-gray-900 border border-border-subtle dark:border-gray-800"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-medium text-ink-primary dark:text-gray-100 truncate">
                    {row.email}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${
                      isRowPro
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    {row.planTier}
                    {row.grantedByAdmin ? (t.comp) : ''}
                  </span>
                </div>
                <div className="text-[11px] text-ink-muted dark:text-gray-400">
                  {t.balance} {(row.tokenBalance ?? 0).toLocaleString()} tokens
                  {' · '}
                  {t.today} {(row.tokensConsumedToday ?? 0).toLocaleString()}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSetTokens(row, 0)}
                  title={t.set0TokensTestQuotaBlock}
                  className="px-2 py-1 text-[11px] font-mono rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-subtle dark:bg-gray-850 text-ink-secondary dark:text-gray-300 hover:bg-surface-muted dark:hover:bg-gray-800 cursor-pointer disabled:opacity-50"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSetTokens(row, isRowPro ? 500000 : 30000)}
                  title={t.refillDefaultTokenQuota}
                  className="px-2 py-1 text-[11px] font-mono rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-subtle dark:bg-gray-850 text-ink-secondary dark:text-gray-300 hover:bg-surface-muted dark:hover:bg-gray-800 cursor-pointer disabled:opacity-50"
                >
                  {isRowPro ? '+500k' : '+30k'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleTogglePlan(row)}
                  className={`btn-press inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-control)] border cursor-pointer disabled:opacity-50 shrink-0 ${
                    isRowPro
                      ? 'border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 hover:bg-surface-subtle dark:hover:bg-gray-800'
                      : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                  }`}
                >
                  {isBusy ? (
                    <AppIcon icon={Loader2} size={13} className="animate-spin" />
                  ) : (
                    <AppIcon icon={Crown} size={13} />
                  )}
                  <span>
                    {isRowPro
                      ? t.setFree
                      : t.grantPro}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
        {!loading && users.length === 0 && (
          <p className="text-xs text-ink-muted dark:text-gray-400 text-center py-3">
            {t.noUsersFound}
          </p>
        )}
      </div>

      {/* AI usage per user */}
      <div className="p-4 rounded-[var(--radius-card)] bg-surface-subtle/60 dark:bg-gray-850 border border-border-default dark:border-gray-700 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <AppIcon icon={TrendingUp} size={16} className="text-accent shrink-0" />
              <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100">
                {tu.sectionTitle}
              </h3>
            </div>
            <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-0.5">{tu.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadUsage(search)}
            disabled={usageLoading}
            className={`${MODAL_SECONDARY_BTN_CLASS} !px-2.5 !py-1 text-xs shrink-0`}
          >
            <AppIcon icon={RefreshCw} size={13} className={usageLoading ? 'animate-spin' : ''} />
            <span>{tu.refresh}</span>
          </button>
        </div>

        {usageError && (
          <div className="p-2.5 rounded-[var(--radius-control)] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {usageError}
          </div>
        )}

        {usageLoading && usageRows.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-4 text-xs text-ink-muted dark:text-gray-400" role="status">
            <AppIcon icon={Loader2} size={14} className="animate-spin" />
            <span>{tu.loading}</span>
          </div>
        )}

        {!usageLoading && !usageError && usageDisplay.length === 0 && (
          <p className="text-xs text-ink-muted dark:text-gray-400 text-center py-4">
            {search.trim() ? tu.noResults : tu.empty}
          </p>
        )}

        {usageDisplay.length > 0 && (
          <>
            {/* Mobile cards */}
            <div className="sm:hidden space-y-2">
              {usageDisplay.map(({ row, isPro, lastLabel, pct }) => (
                <div
                  key={row.userId}
                  className="p-2.5 rounded-[var(--radius-control)] bg-white dark:bg-gray-900 border border-border-subtle dark:border-gray-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink-primary dark:text-gray-100 truncate min-w-0">
                      {row.email}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full shrink-0 ${
                        isPro
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {row.planTier}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-ink-muted dark:text-gray-400">
                    <span>
                      {tu.colToday}{' '}
                      <strong className="font-mono text-ink-primary dark:text-gray-200">
                        {formatTokenCount(row.tokensUsedToday, language)}
                      </strong>
                    </span>
                    <span>
                      {tu.colMonth}{' '}
                      <strong className="font-mono text-ink-primary dark:text-gray-200">
                        {formatTokenCount(row.tokensUsedMonth, language)}
                      </strong>{' '}
                      ({pct}%)
                    </span>
                    <span>
                      {tu.colRequests}{' '}
                      <strong className="font-mono text-ink-primary dark:text-gray-200">
                        {row.requestCount.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US')}
                      </strong>
                    </span>
                    <span>
                      {tu.colQuota}{' '}
                      <strong className="font-mono text-ink-primary dark:text-gray-200">
                        {formatTokenCount(row.monthlyTokenLimit, language)}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-ink-muted dark:text-gray-400">
                    <AppIcon icon={Clock} size={12} className="shrink-0" />
                    <span>{lastLabel ?? tu.never}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-ink-muted dark:text-gray-400">
                    <th className="py-1.5 pr-3 font-medium">{tu.colUser}</th>
                    <th className="py-1.5 pr-3 font-medium">{tu.colPlan}</th>
                    <th className="py-1.5 pr-3 font-medium text-right">{tu.colToday}</th>
                    <th className="py-1.5 pr-3 font-medium text-right">{tu.colMonth}</th>
                    <th className="py-1.5 pr-3 font-medium text-right">{tu.colRequests}</th>
                    <th className="py-1.5 pr-3 font-medium">{tu.colLastActivity}</th>
                    <th className="py-1.5 font-medium text-right">{tu.colQuota}</th>
                  </tr>
                </thead>
                <tbody>
                  {usageDisplay.map(({ row, isPro, lastLabel, pct }) => (
                    <tr
                      key={row.userId}
                      className="border-t border-border-subtle dark:border-gray-800 text-ink-secondary dark:text-gray-300"
                    >
                      <td className="py-2 pr-3 max-w-[220px] truncate text-ink-primary dark:text-gray-100">
                        {row.email}
                      </td>
                      <td className="py-2 pr-3">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${
                            isPro
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {row.planTier}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {formatTokenCount(row.tokensUsedToday, language)}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {formatTokenCount(row.tokensUsedMonth, language)}
                        <span
                          className={`ml-1 text-[10px] ${
                            pct >= 90 ? 'text-red-600 dark:text-red-400' : pct >= 70 ? 'text-amber-600 dark:text-amber-400' : 'text-ink-muted dark:text-gray-400'
                          }`}
                        >
                          ({pct}%)
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono">
                        {row.requestCount.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US')}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {lastLabel ? (
                          <span className="inline-flex items-center gap-1">
                            <AppIcon icon={Clock} size={12} className="shrink-0" />
                            {lastLabel}
                          </span>
                        ) : (
                          <span className="text-ink-muted dark:text-gray-400">{tu.never}</span>
                        )}
                      </td>
                      <td className="py-2 text-right font-mono">
                        {formatTokenCount(row.monthlyTokenLimit, language)}
                        <span className="block text-[10px] text-ink-muted dark:text-gray-400">
                          {t.balance} {formatTokenCount(row.tokenBalance, language)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-ink-muted dark:text-gray-400">{tu.showingTopAccounts}</p>
          </>
        )}
      </div>
    </div>
  );
};
