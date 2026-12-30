import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  Banknote,
  BookmarkPlus,
  Briefcase,
  Building2,
  CheckCircle2,
  CloudOff,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Send,
  Target,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import type { ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import type { ToastInput } from '../../utils/toastQueue';
import { UNDO_TOAST_DURATION_MS, restoreItemAtIndex } from '../../utils/toastQueue';
import { normalizeText } from '../../utils/atsOptimizer';
import {
  computeWishlistAtsGap,
  createWishlistOffer,
  deleteWishlistOffer,
  filterWishlistOffers,
  loadWishlistOffers,
  saveWishlistOffers,
  sortWishlistOffers,
  upsertWishlistOffer,
  type WishlistAtsGap,
  type WishlistOffer,
  type WishlistRemote,
} from '../../utils/wishlist';
import { getTranslation } from '../../i18n/translations';
import { apiService } from '../../utils/apiService';
import { TOOLKIT_SYNCED_EVENT, pushWishlistToCloud } from '../../utils/toolkitSync';
import { classifyErrorPreset } from '../../utils/errorHelpers';
import {
  applyJobOfferToWishlistDraft,
  normalizeJobOfferUrl,
  resolveJobOfferImportErrorMessage,
} from '../../utils/jobOfferImport';
import { AppIcon } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import { ErrorState } from '../Common/ErrorState';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import {
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
  MODAL_TEXTAREA_CLASS,
} from '../Common/Modal';

export interface WishlistViewProps {
  activeResumeData: ResumeData;
  applications: JobApplication[];
  language: 'en' | 'fr';
  onConvertToApplication: (offer: WishlistOffer) => void | Promise<void>;
  pushToast?: (input: ToastInput) => string;
  /** Callback optionnel déclenché par l'action « Ouvrir les candidatures » du toast de conversion. */
  onOpenApplications?: () => void;
}

interface WishlistFormState {
  companyName: string;
  roleTitle: string;
  location: string;
  contractType: '' | 'cdi' | 'freelance';
  remote: WishlistRemote;
  salary: string;
  sourceUrl: string;
  notes: string;
  jobDescription: string;
}

const EMPTY_FORM: WishlistFormState = {
  companyName: '',
  roleTitle: '',
  location: '',
  contractType: '',
  remote: '',
  salary: '',
  sourceUrl: '',
  notes: '',
  jobDescription: '',
};

const CARD_SURFACE_CLASS =
  'bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]';

const SEARCH_INPUT_CLASS =
  'w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]';

const DANGER_BUTTON_CLASS =
  'btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-control)] border border-rose-200 dark:border-rose-900/70 bg-surface-card dark:bg-gray-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors duration-[var(--duration-fast)] focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 disabled:cursor-not-allowed';

const SCORE_TONES = {
  high: {
    badge:
      'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
    bar: 'bg-emerald-500',
  },
  medium: {
    badge:
      'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300',
    bar: 'bg-amber-500',
  },
  low: {
    badge:
      'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300',
    bar: 'bg-rose-500',
  },
} as const;

const getScoreTone = (score: number) => {
  if (score >= 75) return SCORE_TONES.high;
  if (score >= 50) return SCORE_TONES.medium;
  return SCORE_TONES.low;
};

/** Normalise une URL d'offre et n'autorise que les protocoles http(s). */
const getSafeUrl = (raw?: string): string | null => {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
};

const formatLinkLabel = (safeUrl: string): string => {
  try {
    return new URL(safeUrl).hostname.replace(/^www\./i, '');
  } catch {
    return safeUrl;
  }
};

const buildExcerpt = (text: string, maxLength: number): string => {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength).trimEnd()}…`;
};

const offerApplicationKey = (companyName: string, roleTitle: string): string =>
  `${normalizeText(companyName).trim()}|${normalizeText(roleTitle).trim()}`;

function MetaBadge({ icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-border-subtle dark:border-gray-700 bg-surface-subtle dark:bg-gray-800 px-2 py-0.5 text-[11px] font-medium text-ink-secondary dark:text-gray-300">
      <AppIcon icon={icon} size={12} className="shrink-0" />
      <span className="truncate">{children}</span>
    </span>
  );
}

const formFromOffer = (offer: WishlistOffer): WishlistFormState => ({
  companyName: offer.companyName,
  roleTitle: offer.roleTitle,
  location: offer.location ?? '',
  contractType: offer.contractType ?? '',
  remote: offer.remote ?? '',
  salary: offer.salary ?? '',
  sourceUrl: offer.sourceUrl ?? '',
  notes: offer.notes ?? '',
  jobDescription: offer.jobDescription ?? '',
});

/**
 * Vue « Veille d'offres » du Tracker (US-F54) :
 * liste d'offres mises de côté, écart ATS local sur le CV actif,
 * conversion explicite en candidature et suppression réversible.
 */
export default function WishlistView({
  activeResumeData,
  applications,
  language,
  onConvertToApplication,
  pushToast,
  onOpenApplications,
}: WishlistViewProps) {
  const t = getTranslation(language).wishlist;
  const toolkitSyncT = getTranslation(language).toolkitSync;
  const atsT = getTranslation(language).preview.optimization;
  const comparatorT = getTranslation(language).offerComparator;
  const { freemiumEnabled, canUseFeature, openUpgradeModal } = useEntitlements();
  const isToolkitSyncLocked =
    freemiumEnabled && !canUseFeature('toolkit_cloud_sync') && apiService.isLoggedIn();
  const formId = useId();

  const [offers, setOffers] = useState<WishlistOffer[]>(() =>
    sortWishlistOffers(loadWishlistOffers())
  );
  const offersRef = useRef(offers);
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingOffer, setEditingOffer] = useState<WishlistOffer | null>(null);
  const [form, setForm] = useState<WishlistFormState>(EMPTY_FORM);
  const formRef = useRef(form);
  useEffect(() => {
    formRef.current = form;
  }, [form]);
  const [formError, setFormError] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [isImportingOffer, setIsImportingOffer] = useState(false);
  const [importError, setImportError] = useState('');
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const applyOffers = (next: WishlistOffer[]) => {
    const sorted = sortWishlistOffers(next);
    offersRef.current = sorted;
    setOffers(sorted);
    saveWishlistOffers(sorted);
    pushWishlistToCloud(sorted);
  };

  useEffect(() => {
    const handleSynced = () => {
      const latest = sortWishlistOffers(loadWishlistOffers());
      offersRef.current = latest;
      setOffers(latest);
    };
    window.addEventListener(TOOLKIT_SYNCED_EVENT, handleSynced);
    return () => window.removeEventListener(TOOLKIT_SYNCED_EVENT, handleSynced);
  }, []);

  const visibleOffers = useMemo(
    () => filterWishlistOffers(offers, searchQuery),
    [offers, searchQuery]
  );

  const atsGaps = useMemo(() => {
    const map = new Map<string, WishlistAtsGap>();
    offers.forEach((offer) => {
      map.set(offer.id, computeWishlistAtsGap(offer, activeResumeData));
    });
    return map;
  }, [offers, activeResumeData]);

  const existingApplicationKeys = useMemo(() => {
    const keys = new Set<string>();
    applications.forEach((app) => {
      keys.add(offerApplicationKey(app.companyName, app.roleTitle));
    });
    return keys;
  }, [applications]);

  function updateField<K extends keyof WishlistFormState>(
    field: K,
    value: WishlistFormState[K]
  ) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  const resetFormState = () => {
    setShowForm(false);
    setEditingOffer(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setImportUrl('');
    setImportError('');
  };

  const handleOpenAdd = () => {
    setEditingOffer(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setImportUrl('');
    setImportError('');
    setShowForm(true);
  };

  const handleOpenEdit = (offer: WishlistOffer) => {
    setEditingOffer(offer);
    setForm(formFromOffer(offer));
    setFormError('');
    setImportUrl(offer.sourceUrl ?? '');
    setImportError('');
    setShowForm(true);
  };

  const handleImportOffer = async () => {
    setImportError('');
    const normalizedUrl = normalizeJobOfferUrl(importUrl);
    if (!normalizedUrl) {
      setImportError(atsT.importFromUrlInvalid);
      return;
    }

    const online = await apiService.checkHealth();
    const isCloudConnected = online && apiService.isLoggedIn();
    if (!isCloudConnected) {
      setImportError(atsT.importFromUrlCloudOnly);
      return;
    }

    setIsImportingOffer(true);
    try {
      const offer = await apiService.extractJobOffer(normalizedUrl);
      const previousSnapshot = formRef.current;
      setForm((prev) => applyJobOfferToWishlistDraft(prev, offer));
      const offerSummary = [offer.title, offer.company].filter(Boolean).join(' — ');
      pushToast?.({
        variant: 'success',
        message: atsT.importFromUrlSuccess,
        description: offerSummary || atsT.importFromUrlSuccessDesc,
        onUndo: () => {
          setForm((current) => ({
            ...current,
            companyName: previousSnapshot.companyName,
            roleTitle: previousSnapshot.roleTitle,
            location: previousSnapshot.location,
            sourceUrl: previousSnapshot.sourceUrl,
            jobDescription: previousSnapshot.jobDescription,
          }));
        },
      });
    } catch (err: unknown) {
      setImportError(
        resolveJobOfferImportErrorMessage(err, {
          generic: atsT.genericError,
          emptyResult: atsT.importFromUrlEmpty,
          manualFallback: atsT.importFromUrlManualFallback,
        })
      );
    } finally {
      setIsImportingOffer(false);
    }
  };

  const resolvedImportError = importError
    ? {
        preset: classifyErrorPreset(importError, 'general'),
        title: atsT.importFromUrlErrorTitle,
        description: importError,
      }
    : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const companyName = form.companyName.trim();
    const roleTitle = form.roleTitle.trim();
    if (!companyName || !roleTitle) {
      setFormError(t.requiredFields);
      return;
    }

    const isEditing = editingOffer !== null;
    const offer = createWishlistOffer({
      id: editingOffer?.id,
      createdAt: editingOffer?.createdAt,
      companyName,
      roleTitle,
      location: form.location.trim(),
      contractType: form.contractType,
      remote: form.remote,
      salary: form.salary.trim(),
      sourceUrl: form.sourceUrl.trim(),
      notes: form.notes.trim(),
      jobDescription: form.jobDescription,
    });

    applyOffers(upsertWishlistOffer(offersRef.current, offer));
    resetFormState();
    pushToast?.({
      variant: 'success',
      message: isEditing ? t.updatedToast : t.savedToast,
    });
  };

  const handleDelete = (offer: WishlistOffer) => {
    const current = offersRef.current;
    const deletedIndex = current.findIndex((item) => item.id === offer.id);
    if (deletedIndex === -1) return;

    applyOffers(deleteWishlistOffer(current, offer.id));
    if (editingOffer?.id === offer.id) {
      resetFormState();
    }
    if (!pushToast) return;

    pushToast({
      variant: 'warning',
      message: t.deletedToast,
      undoLabel: t.undo,
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: () => {
        const latest = loadWishlistOffers();
        const restored = restoreItemAtIndex(latest, offer, deletedIndex, (item) => item.id);
        applyOffers(restored);
      },
    });
  };

  const handleConvert = async (offer: WishlistOffer) => {
    if (convertingId) return;
    setConvertingId(offer.id);
    try {
      await onConvertToApplication(offer);
      applyOffers(deleteWishlistOffer(offersRef.current, offer.id));
      if (editingOffer?.id === offer.id) {
        resetFormState();
      }
      pushToast?.({
        variant: 'success',
        message: t.convertedToast,
        action: {
          label: t.convertedAction,
          onClick: () => {
            onOpenApplications?.();
          },
        },
      });
    } catch {
      // En cas d'échec de conversion, l'offre reste dans la veille.
    } finally {
      setConvertingId(null);
    }
  };

  const renderOfferCard = (offer: WishlistOffer) => {
    const gap = atsGaps.get(offer.id) ?? {
      score: 0,
      foundKeywords: [],
      missingKeywords: [],
    };
    const hasDescription = Boolean(offer.jobDescription?.trim());
    const safeUrl = getSafeUrl(offer.sourceUrl);
    const isConverting = convertingId === offer.id;
    const alreadyApplied = existingApplicationKeys.has(
      offerApplicationKey(offer.companyName, offer.roleTitle)
    );
    const contractLabel =
      offer.contractType === 'cdi'
        ? t.contractCdi
        : offer.contractType === 'freelance'
          ? t.contractFreelance
          : '';
    const remoteLabel =
      offer.remote === 'onsite'
        ? t.remoteOnsite
        : offer.remote === 'hybrid'
          ? t.remoteHybrid
          : offer.remote === 'remote'
            ? t.remoteFull
            : '';
    const tone = getScoreTone(gap.score);
    const hasMeta = Boolean(offer.location || contractLabel || remoteLabel || offer.salary);
    const notes = offer.notes?.trim() ?? '';
    const description = offer.jobDescription?.trim() ?? '';

    return (
      <article
        key={offer.id}
        data-testid={`wishlist-offer-${offer.id}`}
        className={`${CARD_SURFACE_CLASS} flex flex-col gap-3 p-4`}
      >
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted dark:text-gray-400">
              <AppIcon icon={Building2} size={14} className="shrink-0" />
              <span className="truncate">{offer.companyName}</span>
            </div>
            <h3 className="mt-1 break-words text-base font-semibold text-ink-primary dark:text-gray-100">
              {offer.roleTitle}
            </h3>
          </div>
          {alreadyApplied && (
            <span
              title={comparatorT.sourceApplication}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
            >
              <AppIcon icon={CheckCircle2} size={12} />
              <span>{comparatorT.sourceApplication}</span>
            </span>
          )}
        </header>

        {hasMeta && (
          <div className="flex flex-wrap items-center gap-1.5">
            {offer.location && (
              <MetaBadge icon={MapPin}>{offer.location}</MetaBadge>
            )}
            {contractLabel && (
              <MetaBadge icon={Briefcase}>{contractLabel}</MetaBadge>
            )}
            {remoteLabel && (
              <MetaBadge icon={Building2}>{remoteLabel}</MetaBadge>
            )}
            {offer.salary && (
              <MetaBadge icon={Banknote}>{offer.salary}</MetaBadge>
            )}
          </div>
        )}

        {notes && (
          <p className="whitespace-pre-line break-words text-sm text-ink-secondary dark:text-gray-300">
            {notes}
          </p>
        )}

        {description && (
          <p className="whitespace-pre-line text-xs text-ink-muted dark:text-gray-400">
            {buildExcerpt(description, 180)}
          </p>
        )}

        {safeUrl && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-accent hover:underline dark:text-indigo-300"
          >
            <AppIcon icon={ExternalLink} size={14} className="shrink-0" />
            <span className="max-w-[16rem] truncate">{formatLinkLabel(safeUrl)}</span>
          </a>
        )}

        <div className="rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-subtle dark:bg-gray-950/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary dark:text-gray-300">
              <AppIcon icon={Target} size={14} />
              {t.atsGapTitle}
            </span>
            {hasDescription && (
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone.badge}`}
              >
                {t.atsScore.replace('{score}', String(gap.score))}
              </span>
            )}
          </div>

          {hasDescription ? (
            <>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted dark:bg-gray-800">
                <div
                  className={`h-full rounded-full ${tone.bar} transition-[width] duration-[var(--duration-fast)]`}
                  style={{ width: `${Math.min(100, Math.max(0, gap.score))}%` }}
                />
              </div>
              {gap.missingKeywords.length > 0 ? (
                <div className="mt-2.5">
                  <p className="text-[11px] font-medium text-ink-muted dark:text-gray-400">
                    {t.atsMissing}
                  </p>
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {gap.missingKeywords.map((keyword) => (
                      <li
                        key={keyword}
                        className="rounded-full border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300"
                      >
                        {keyword}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">
                  {t.atsNoMissing}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs text-ink-muted dark:text-gray-400">
              {t.atsNoDescription}
            </p>
          )}
        </div>

        <footer className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleConvert(offer)}
            disabled={isConverting}
            className={MODAL_PRIMARY_BTN_CLASS}
          >
            {isConverting ? (
              <AppIcon icon={Loader2} size={14} className="animate-spin" />
            ) : (
              <AppIcon icon={Send} size={14} />
            )}
            <span>{t.convertToApplication}</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenEdit(offer)}
            className={MODAL_SECONDARY_BTN_CLASS}
          >
            <AppIcon icon={Pencil} size={14} />
            <span>{t.edit}</span>
          </button>
          <button
            type="button"
            onClick={() => handleDelete(offer)}
            className={DANGER_BUTTON_CLASS}
          >
            <AppIcon icon={Trash2} size={14} />
            <span>{t.delete}</span>
          </button>
        </footer>
      </article>
    );
  };

  return (
    <section data-testid="wishlist-view" className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
            {t.title}
          </h2>
          <p className="mt-1 text-body text-ink-secondary dark:text-gray-300">{t.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className={`${MODAL_PRIMARY_BTN_CLASS} shrink-0`}
        >
          <AppIcon icon={Plus} size={16} />
          <span>{t.addOffer}</span>
        </button>
      </div>

      {isToolkitSyncLocked && (
        <div
          data-testid="toolkit-cloud-sync-pro-banner"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/70 dark:bg-gray-900/70 text-xs text-ink-secondary dark:text-gray-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AppIcon icon={CloudOff} size={14} className="text-ink-muted dark:text-gray-400 shrink-0" />
            <span className="leading-snug">{toolkitSyncT.localOnlyHint}</span>
            <ProBadge className="shrink-0" />
          </div>
          <button
            type="button"
            onClick={() => openUpgradeModal('toolkit_cloud_sync')}
            className="btn-press inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-control)] border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/70 cursor-pointer shrink-0 self-start sm:self-center"
          >
            {toolkitSyncT.unlockCloudSync}
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className={`${CARD_SURFACE_CLASS} space-y-4 p-4 sm:p-5`}
        >
          <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100">
            {editingOffer ? t.formTitleEdit : t.formTitleAdd}
          </h3>

          {formError && (
            <p
              role="alert"
              className="rounded-[var(--radius-control)] border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
            >
              {formError}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Import from a URL (Cloud mode, server-side fetch — US-F63) */}
            <div className="sm:col-span-2 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/50 dark:bg-gray-850/60 p-3">
              <label
                htmlFor={`${formId}-import-url`}
                className="block text-xs font-semibold text-ink-secondary dark:text-gray-200 mb-1.5"
              >
                {atsT.importFromUrlLabel}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id={`${formId}-import-url`}
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  aria-describedby={`${formId}-import-url-hint`}
                  className="flex-1 min-w-0 px-3 py-2 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 font-sans transition-colors"
                  placeholder={atsT.importFromUrlPlaceholder}
                  value={importUrl}
                  onChange={(event) => {
                    if (importError) setImportError('');
                    setImportUrl(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      if (!isImportingOffer && importUrl.trim()) {
                        void handleImportOffer();
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleImportOffer()}
                  disabled={isImportingOffer || !importUrl.trim()}
                  aria-busy={isImportingOffer}
                  className="btn-press inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[var(--radius-control)] border border-accent-border dark:border-indigo-800 bg-accent-subtle/60 dark:bg-indigo-950/50 text-accent dark:text-indigo-300 hover:bg-accent-subtle dark:hover:bg-indigo-950 disabled:bg-surface-muted dark:disabled:bg-gray-800 disabled:text-ink-muted dark:disabled:text-gray-500 disabled:border-border-subtle dark:disabled:border-gray-800 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <AppIcon
                    icon={isImportingOffer ? Loader2 : Link2}
                    size={14}
                    className={isImportingOffer ? 'animate-spin' : undefined}
                  />
                  <span>{isImportingOffer ? atsT.importingFromUrl : atsT.importFromUrlButton}</span>
                </button>
              </div>
              <p
                id={`${formId}-import-url-hint`}
                className="mt-1.5 text-caption text-ink-muted dark:text-gray-400"
              >
                {atsT.importFromUrlHint}
              </p>
              {resolvedImportError && (
                <div className="mt-2">
                  <ErrorState
                    compact
                    lang={language}
                    preset={resolvedImportError.preset}
                    title={resolvedImportError.title}
                    description={resolvedImportError.description}
                    onDismiss={() => setImportError('')}
                  />
                </div>
              )}
            </div>

            <div>
              <label htmlFor={`${formId}-company`} className={MODAL_LABEL_CLASS}>
                {t.company}
              </label>
              <input
                id={`${formId}-company`}
                type="text"
                required
                value={form.companyName}
                onChange={(event) => updateField('companyName', event.target.value)}
                className={MODAL_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor={`${formId}-role`} className={MODAL_LABEL_CLASS}>
                {t.roleTitle}
              </label>
              <input
                id={`${formId}-role`}
                type="text"
                required
                value={form.roleTitle}
                onChange={(event) => updateField('roleTitle', event.target.value)}
                className={MODAL_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor={`${formId}-location`} className={MODAL_LABEL_CLASS}>
                {t.location}
              </label>
              <input
                id={`${formId}-location`}
                type="text"
                value={form.location}
                onChange={(event) => updateField('location', event.target.value)}
                className={MODAL_INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${formId}-contract`} className={MODAL_LABEL_CLASS}>
                  {t.contractType}
                </label>
                <select
                  id={`${formId}-contract`}
                  value={form.contractType}
                  onChange={(event) =>
                    updateField('contractType', event.target.value as WishlistFormState['contractType'])
                  }
                  className={MODAL_INPUT_CLASS}
                >
                  <option value="">{t.contractNone}</option>
                  <option value="cdi">{t.contractCdi}</option>
                  <option value="freelance">{t.contractFreelance}</option>
                </select>
              </div>

              <div>
                <label htmlFor={`${formId}-remote`} className={MODAL_LABEL_CLASS}>
                  {t.remote}
                </label>
                <select
                  id={`${formId}-remote`}
                  value={form.remote}
                  onChange={(event) =>
                    updateField('remote', event.target.value as WishlistRemote)
                  }
                  className={MODAL_INPUT_CLASS}
                >
                  <option value="">{t.remoteNone}</option>
                  <option value="onsite">{t.remoteOnsite}</option>
                  <option value="hybrid">{t.remoteHybrid}</option>
                  <option value="remote">{t.remoteFull}</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor={`${formId}-salary`} className={MODAL_LABEL_CLASS}>
                {t.salary}
              </label>
              <input
                id={`${formId}-salary`}
                type="text"
                value={form.salary}
                onChange={(event) => updateField('salary', event.target.value)}
                className={MODAL_INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor={`${formId}-url`} className={MODAL_LABEL_CLASS}>
                {t.sourceUrl}
              </label>
              <input
                id={`${formId}-url`}
                type="url"
                value={form.sourceUrl}
                onChange={(event) => updateField('sourceUrl', event.target.value)}
                className={MODAL_INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor={`${formId}-notes`} className={MODAL_LABEL_CLASS}>
                {t.notes}
              </label>
              <textarea
                id={`${formId}-notes`}
                rows={2}
                value={form.notes}
                onChange={(event) => updateField('notes', event.target.value)}
                className={MODAL_TEXTAREA_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor={`${formId}-description`} className={MODAL_LABEL_CLASS}>
                {t.jobDescription}
              </label>
              <textarea
                id={`${formId}-description`}
                rows={5}
                value={form.jobDescription}
                onChange={(event) => updateField('jobDescription', event.target.value)}
                placeholder={t.jobDescriptionPlaceholder}
                className={MODAL_TEXTAREA_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetFormState}
              className={MODAL_SECONDARY_BTN_CLASS}
            >
              {t.cancel}
            </button>
            <button type="submit" className={MODAL_PRIMARY_BTN_CLASS}>
              <AppIcon icon={CheckCircle2} size={16} />
              <span>{t.save}</span>
            </button>
          </div>
        </form>
      )}

      {offers.length > 0 && (
        <div className="relative max-w-md">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-muted dark:text-gray-500">
            <AppIcon icon={Search} size={16} />
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className={SEARCH_INPUT_CLASS}
          />
        </div>
      )}

      {offers.length === 0 ? (
        <EmptyState
          icon={BookmarkPlus}
          title={t.emptyTitle}
          description={t.emptyDescription}
          lang={language}
          action={{ label: t.addOffer, onClick: handleOpenAdd, icon: Plus }}
        />
      ) : visibleOffers.length === 0 ? (
        <EmptyState
          compact
          icon={Search}
          title={t.noMatches}
          description=""
          lang={language}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">{visibleOffers.map(renderOfferCard)}</div>
      )}
    </section>
  );
}
