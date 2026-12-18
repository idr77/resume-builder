import React, { useEffect, useState } from 'react';
import { Crown, Loader2, RefreshCw, Search, Shield, Users } from 'lucide-react';
import type { AdminUsageSummary, AdminUserRow } from '../../types/billing';
import type { Language } from '../../types/resume';
import { apiService } from '../../utils/apiService';
import { AppIcon } from '../Common/AppIcon';
import { MODAL_INPUT_CLASS, MODAL_SECONDARY_BTN_CLASS } from '../Common/Modal';

interface AdminUsersSectionProps {
  language: Language;
  onPlanUpdated?: () => void;
}

export const AdminUsersSection: React.FC<AdminUsersSectionProps> = ({ language, onPlanUpdated }) => {
  const isFrench = language === 'fr';
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [summary, setSummary] = useState<AdminUsageSummary | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      setError(err instanceof Error ? err.message : (isFrench ? 'Impossible de charger les données admin.' : 'Failed to load admin data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Chargement initial différé d'un tick pour éviter les rendus en cascade.
    const timer = window.setTimeout(() => {
      void loadData('');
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
      setError(err instanceof Error ? err.message : (isFrench ? 'Échec de mise à jour du plan.' : 'Plan update failed.'));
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
      setError(err instanceof Error ? err.message : (isFrench ? 'Échec de mise à jour des tokens.' : 'Token update failed.'));
    } finally {
      setBusyUserId(null);
    }
  };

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
            {isFrench ? 'Administration Freemium & Quotas IA' : 'Freemium & AI Quotas Administration'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => loadData(search)}
          disabled={loading}
          className={`${MODAL_SECONDARY_BTN_CLASS} !px-2.5 !py-1 text-xs`}
        >
          <AppIcon icon={RefreshCw} size={13} className={loading ? 'animate-spin' : ''} />
          <span>{isFrench ? 'Actualiser' : 'Refresh'}</span>
        </button>
      </div>

      {/* Daily Global AI Budget Bar */}
      {summary && (
        <div className="p-3 rounded-[var(--radius-control)] bg-white dark:bg-gray-900 border border-border-subtle dark:border-gray-800 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-secondary dark:text-gray-300">
              {isFrench ? 'Consommation IA globale du jour (clé serveur)' : 'Daily global AI usage (server key)'}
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
              {summary.totalUsers} {isFrench ? 'comptes' : 'users'}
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
              if (e.key === 'Enter') loadData(search);
            }}
            placeholder={isFrench ? 'Rechercher par email...' : 'Search by email...'}
            className={`${MODAL_INPUT_CLASS} !pl-8`}
          />
        </div>
        <button
          type="button"
          onClick={() => loadData(search)}
          className={`${MODAL_SECONDARY_BTN_CLASS} !py-2`}
        >
          {isFrench ? 'Filtrer' : 'Filter'}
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
                    {row.grantedByAdmin ? (isFrench ? ' (Offert)' : ' (Comp)') : ''}
                  </span>
                </div>
                <div className="text-[11px] text-ink-muted dark:text-gray-400">
                  {isFrench ? 'Solde :' : 'Balance:'} {(row.tokenBalance ?? 0).toLocaleString()} tokens
                  {' · '}
                  {isFrench ? 'Auj. :' : 'Today:'} {(row.tokensConsumedToday ?? 0).toLocaleString()}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSetTokens(row, 0)}
                  title={isFrench ? 'Mettre à 0 tokens (tester le blocage quota)' : 'Set to 0 tokens (test quota block)'}
                  className="px-2 py-1 text-[11px] font-mono rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-subtle dark:bg-gray-850 text-ink-secondary dark:text-gray-300 hover:bg-surface-muted dark:hover:bg-gray-800 cursor-pointer disabled:opacity-50"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSetTokens(row, isRowPro ? 500000 : 30000)}
                  title={isFrench ? 'Recharger le quota par défaut' : 'Refill default token quota'}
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
                      ? isFrench
                        ? 'Repasser Free'
                        : 'Set Free'
                      : isFrench
                        ? 'Offrir Pro'
                        : 'Grant Pro'}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
        {!loading && users.length === 0 && (
          <p className="text-xs text-ink-muted dark:text-gray-400 text-center py-3">
            {isFrench ? 'Aucun compte trouvé.' : 'No users found.'}
          </p>
        )}
      </div>
    </div>
  );
};
