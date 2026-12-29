import { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle,
  CloudOff,
  Copy,
  Crown,
  Eye,
  Loader2,
  Share2,
  Trash2,
} from 'lucide-react';
import { getTranslation } from '../../../i18n/translations';
import { BillingApiError } from '../../../types/billing';
import type { Language } from '../../../types/resume';
import { apiService, type SavedVersion } from '../../../utils/apiService';
import {
  buildShareUrl,
  formatShareDate,
  formatShareExpiry,
  type ShareLink,
} from '../../../utils/publicShare';
import type { ToastInput } from '../../../utils/toastQueue';
import { useEntitlements } from '../../Billing/EntitlementsContext';
import { ProBadge } from '../../Billing/ProBadge';
import { AppIcon } from '../../Common/AppIcon';
import {
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
} from '../../Common/Modal';
import { SETTINGS_SECTION_TITLE_CLASS } from './settingsStyles';

export interface PublicShareSettingsSectionProps {
  isOpen: boolean;
  language: Language;
  isServerOnline: boolean;
  isLoggedIn: boolean;
  pushToast: (input: ToastInput) => string;
}

export function PublicShareSettingsSection({
  isOpen,
  language,
  isServerOnline,
  isLoggedIn,
  pushToast,
}: PublicShareSettingsSectionProps) {
  const [shareVersions, setShareVersions] = useState<SavedVersion[]>([]);
  const [shareLinks, setShareLinks] = useState<ShareLink[]>([]);
  const [shareTokens, setShareTokens] = useState<Record<string, string>>({});
  const [shareDataLoading, setShareDataLoading] = useState(false);
  const [shareLoadError, setShareLoadError] = useState(false);
  const [shareVersionId, setShareVersionId] = useState('');
  const [shareDuration, setShareDuration] = useState<'7' | '30' | 'never'>('30');
  const [isCreatingShare, setIsCreatingShare] = useState(false);
  const [revokingShareId, setRevokingShareId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);

  const { canUseFeature, openUpgradeModal } = useEntitlements();
  const tShare = getTranslation(language).publicShare;

  useEffect(() => {
    if (!isOpen) return;
    // Réinitialisation différée d'un tick pour éviter les rendus en cascade dans l'effet.
    const timer = window.setTimeout(() => {
      setShareVersionId('');
      setShareDuration('30');
      setShareLoadError(false);
      setShareDataLoading(false);
      setCopiedShareId(null);
      setRevokingShareId(null);
      setIsCreatingShare(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Public share section (lot 15): load Cloud versions and active share links once connected.
  useEffect(() => {
    if (!isOpen || !isServerOnline || !isLoggedIn) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setShareDataLoading(true);
      setShareLoadError(false);
      void (async () => {
        try {
          const [versions, links] = await Promise.all([
            apiService.fetchVersions(),
            apiService.listShareLinks(),
          ]);
          if (cancelled) return;
          setShareVersions(versions);
          setShareLinks(links);
          setShareVersionId((prev) => prev || (versions[0]?.id ?? ''));
        } catch {
          if (!cancelled) setShareLoadError(true);
        } finally {
          if (!cancelled) setShareDataLoading(false);
        }
      })();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, isServerOnline, isLoggedIn]);

  const handleGenerateShareLink = async () => {
    if (!canUseFeature('public_share')) {
      openUpgradeModal('public_share');
      return;
    }
    if (!shareVersionId) return;
    setIsCreatingShare(true);
    try {
      const expiresInDays = shareDuration === 'never' ? null : Number(shareDuration);
      const created = await apiService.createShareLink(shareVersionId, expiresInDays);
      const version = shareVersions.find((v) => v.id === shareVersionId);
      setShareLinks((prev) => [
        {
          id: created.id,
          resumeVersionId: shareVersionId,
          versionName: version?.name ?? null,
          createdAt: created.createdAt,
          expiresAt: created.expiresAt,
          viewCount: 0,
          lastViewedAt: null,
        },
        ...prev,
      ]);
      setShareTokens((prev) => ({ ...prev, [created.id]: created.token }));
      pushToast({ variant: 'success', message: tShare.linkCreated });
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal('public_share', err.message);
      } else {
        pushToast({
          variant: 'error',
          message: (err instanceof Error ? err.message : null) || tShare.linkCreateError,
        });
      }
    } finally {
      setIsCreatingShare(false);
    }
  };

  const handleCopyShareUrl = async (linkId: string, url: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error('clipboard-unavailable');
      }
      setCopiedShareId(linkId);
      pushToast({ variant: 'success', message: tShare.copied });
      window.setTimeout(() => {
        setCopiedShareId((prev) => (prev === linkId ? null : prev));
      }, 2000);
    } catch {
      pushToast({ variant: 'error', message: tShare.copyError });
    }
  };

  const handleRevokeShareLink = async (linkId: string) => {
    setRevokingShareId(linkId);
    try {
      const revoked = await apiService.revokeShareLink(linkId);
      if (!revoked) {
        throw new Error(tShare.linkRevokeError);
      }
      setShareLinks((prev) => prev.filter((link) => link.id !== linkId));
      setShareTokens((prev) => {
        const next = { ...prev };
        delete next[linkId];
        return next;
      });
      pushToast({ variant: 'success', message: tShare.linkRevoked });
    } catch (err: unknown) {
      pushToast({
        variant: 'error',
        message: (err instanceof Error ? err.message : null) || tShare.linkRevokeError,
      });
    } finally {
      setRevokingShareId(null);
    }
  };

  return (
    <div className="border-t border-border-subtle dark:border-gray-800 pt-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className={SETTINGS_SECTION_TITLE_CLASS}>
          <AppIcon icon={Share2} size={14} className="text-accent" />
          <span>{tShare.shareSectionTitle}</span>
        </h4>
        {!canUseFeature('public_share') && <ProBadge />}
      </div>
      <p className="text-xs text-ink-muted dark:text-gray-400 leading-relaxed">
        {tShare.shareSectionDesc}
      </p>

      {!isServerOnline ? (
        <div className="p-3 bg-surface-subtle/70 dark:bg-gray-850 border border-border-default dark:border-gray-700 rounded-[var(--radius-card)] text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-ink-primary dark:text-gray-100">
            <AppIcon icon={CloudOff} size={14} className="text-ink-muted dark:text-gray-400" />
            <span>{tShare.cloudRequiredTitle}</span>
          </div>
          <p className="leading-relaxed text-ink-secondary dark:text-gray-300">
            {tShare.cloudRequiredDesc}
          </p>
        </div>
      ) : !isLoggedIn ? (
        <div className="p-3 bg-surface-subtle/70 dark:bg-gray-850 border border-border-default dark:border-gray-700 rounded-[var(--radius-card)] text-xs leading-relaxed text-ink-secondary dark:text-gray-300">
          {tShare.loginRequiredDesc}
        </div>
      ) : shareDataLoading ? (
        <div className="flex items-center gap-2 text-xs text-ink-muted dark:text-gray-400" aria-busy="true">
          <AppIcon icon={Loader2} size={14} className="animate-spin" />
          <span>{tShare.loading}</span>
        </div>
      ) : (
        <div className="space-y-3">
          {shareLoadError && (
            <p role="alert" className="text-xs text-status-danger dark:text-rose-300">
              {tShare.loadError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="share-version-select" className={MODAL_LABEL_CLASS}>
                {tShare.versionLabel}
              </label>
              <select
                id="share-version-select"
                value={shareVersionId}
                onChange={(e) => setShareVersionId(e.target.value)}
                disabled={shareVersions.length === 0}
                className={MODAL_INPUT_CLASS}
              >
                {shareVersions.length === 0 ? (
                  <option value="">{tShare.versionPlaceholder}</option>
                ) : (
                  shareVersions.map((version) => (
                    <option key={version.id} value={version.id}>
                      {version.name}
                    </option>
                  ))
                )}
              </select>
              {shareVersions.length === 0 && (
                <p className="text-[11px] text-ink-muted dark:text-gray-400 mt-1 leading-snug">
                  {tShare.noVersions}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="share-duration-select" className={MODAL_LABEL_CLASS}>
                {tShare.durationLabel}
              </label>
              <select
                id="share-duration-select"
                value={shareDuration}
                onChange={(e) => setShareDuration(e.target.value as '7' | '30' | 'never')}
                className={MODAL_INPUT_CLASS}
              >
                <option value="7">{tShare.duration7}</option>
                <option value="30">{tShare.duration30}</option>
                <option value="never">{tShare.durationNever}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="share-generate-btn"
              onClick={handleGenerateShareLink}
              disabled={isCreatingShare || !shareVersionId}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              <AppIcon
                icon={isCreatingShare ? Loader2 : Share2}
                size={14}
                className={isCreatingShare ? 'animate-spin' : ''}
              />
              <span>{isCreatingShare ? tShare.generating : tShare.generate}</span>
            </button>
            {!canUseFeature('public_share') && (
              <span className="text-[11px] text-ink-muted dark:text-gray-400 inline-flex items-center gap-1">
                <AppIcon icon={Crown} size={12} className="text-amber-500 shrink-0" />
                {tShare.requiresPro}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <h5 className="text-xs font-semibold text-ink-secondary dark:text-gray-300">
              {tShare.activeLinksTitle}
            </h5>
            {shareLinks.length === 0 ? (
              <p className="text-xs text-ink-muted dark:text-gray-400">{tShare.noLinks}</p>
            ) : (
              <ul className="space-y-2">
                {shareLinks.map((link) => {
                  const token = shareTokens[link.id];
                  const url = token ? buildShareUrl(token) : '';
                  const isRevoking = revokingShareId === link.id;
                  const isCopied = copiedShareId === link.id;
                  return (
                    <li
                      key={link.id}
                      className="p-2.5 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-700 bg-surface-subtle/60 dark:bg-gray-850/60 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink-primary dark:text-gray-100 truncate">
                          {link.versionName || '—'}
                        </span>
                        <span className="text-[11px] text-ink-muted dark:text-gray-400 whitespace-nowrap">
                          {formatShareExpiry(link.expiresAt, language)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-muted dark:text-gray-400">
                        <span className="inline-flex items-center gap-1">
                          <AppIcon icon={Calendar} size={11} className="shrink-0" />
                          {formatShareDate(link.createdAt, language)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <AppIcon icon={Eye} size={11} className="shrink-0" />
                          {tShare.viewsLabel.replace('{count}', String(link.viewCount ?? 0))}
                        </span>
                      </div>
                      {url ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            readOnly
                            value={url}
                            aria-label={tShare.shareUrlAria}
                            onFocus={(e) => e.currentTarget.select()}
                            className="flex-1 min-w-0 px-2 py-1.5 text-[11px] bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] truncate"
                          />
                          <button
                            type="button"
                            onClick={() => void handleCopyShareUrl(link.id, url)}
                            aria-label={tShare.copyAria}
                            className={`${MODAL_SECONDARY_BTN_CLASS} !px-2.5 !py-1.5`}
                          >
                            <AppIcon icon={isCopied ? CheckCircle : Copy} size={13} />
                            <span className="hidden sm:inline">
                              {isCopied ? tShare.copied : tShare.copy}
                            </span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-ink-muted dark:text-gray-400 leading-snug">
                          {tShare.linkUrlUnavailable}
                        </p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleRevokeShareLink(link.id)}
                          disabled={isRevoking}
                          aria-label={tShare.revokeAria}
                          className="btn-press inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-[var(--radius-control)] border border-status-danger/30 dark:border-rose-900/60 bg-status-danger-subtle/70 dark:bg-rose-950/30 text-status-danger dark:text-rose-300 hover:bg-status-danger-subtle dark:hover:bg-rose-950/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <AppIcon
                            icon={isRevoking ? Loader2 : Trash2}
                            size={12}
                            className={isRevoking ? 'animate-spin' : ''}
                          />
                          <span>{isRevoking ? tShare.revoking : tShare.revoke}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default PublicShareSettingsSection;
