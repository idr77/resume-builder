import { useMemo, useState, type ReactNode } from 'react';
import { Info, Scale, X } from 'lucide-react';
import type { Language, ResumeData } from '../../types/resume';
import type { ApplicationStatus } from '../../types/tracker';
import { getTranslation } from '../../i18n/translations';
import {
  APPLICATION_STATUS_META,
  getApplicationStatusMeta,
} from '../../utils/trackerHelpers';
import {
  computeOfferAts,
  getBestAtsOfferId,
  MAX_COMPARABLE_OFFERS,
  toggleOfferSelection,
  type ComparableOffer,
  type OfferAtsResult,
} from '../../utils/offerComparator';
import { AppIcon } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';

interface Props {
  offers: ComparableOffer[];
  activeResumeData: ResumeData;
  language: Language;
}

const CARD_SURFACE_CLASS =
  'bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-card shadow-card transition-colors duration-fast';

const BEST_COLUMN_CLASS = 'bg-status-success-subtle/60 dark:bg-emerald-950/30';

/**
 * Vue « Comparateur d'offres » du Tracker (US-F52) : sélection de 2 à 3 offres
 * issues de la veille et/ou des candidatures, puis comparaison côte à côte
 * (salaire/TJM, télétravail, contrat, lieu, statut, source, score ATS local et
 * mots-clés manquants). Purement présentationnelle : aucun appel réseau.
 */
export default function OfferComparatorView({ offers, activeResumeData, language }: Props) {
  const translations = getTranslation(language);
  const t = translations.offerComparator;
  const wishlistT = translations.wishlist;

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [maxReached, setMaxReached] = useState(false);

  const atsResults = useMemo(() => {
    const results = new Map<string, OfferAtsResult>();
    offers.forEach((offer) => {
      results.set(offer.id, computeOfferAts(offer, activeResumeData));
    });
    return results;
  }, [offers, activeResumeData]);

  const selectedOffers = useMemo(
    () => offers.filter((offer) => selectedIds.includes(offer.id)),
    [offers, selectedIds]
  );

  const bestOfferId = useMemo(() => {
    if (selectedOffers.length < 2) return null;
    return getBestAtsOfferId(selectedOffers, activeResumeData);
  }, [selectedOffers, activeResumeData]);

  const selectedCount = selectedOffers.length;

  const handleToggle = (offerId: string) => {
    const result = toggleOfferSelection(selectedIds, offerId, MAX_COMPARABLE_OFFERS);
    if (result.rejected === 'max') {
      setMaxReached(true);
      return;
    }
    setMaxReached(false);
    setSelectedIds(result.ids);
  };

  const handleClear = () => {
    setSelectedIds([]);
    setMaxReached(false);
  };

  const sourceLabel = (offer: ComparableOffer): string =>
    offer.source === 'wishlist' ? t.sourceWishlist : t.sourceApplication;

  const remoteLabel = (offer: ComparableOffer): string => {
    switch (offer.remote) {
      case 'onsite':
        return wishlistT.remoteOnsite;
      case 'hybrid':
        return wishlistT.remoteHybrid;
      case 'remote':
        return wishlistT.remoteFull;
      default:
        return t.unknown;
    }
  };

  const contractLabel = (offer: ComparableOffer): string => {
    switch (offer.contractType) {
      case 'cdi':
        return wishlistT.contractCdi;
      case 'freelance':
        return wishlistT.contractFreelance;
      default:
        return t.unknown;
    }
  };

  const statusLabel = (offer: ComparableOffer): string => {
    if (!offer.status) return t.none;
    if (Object.prototype.hasOwnProperty.call(APPLICATION_STATUS_META, offer.status)) {
      return getApplicationStatusMeta(offer.status as ApplicationStatus, language)
        .localizedLabel;
    }
    return offer.status;
  };

  const hasDescription = (offer: ComparableOffer): boolean =>
    Boolean(offer.jobDescription && offer.jobDescription.trim());

  const cellClass = (offerId: string): string =>
    `px-4 py-2.5 align-top text-body text-ink-primary dark:text-gray-100 ${
      offerId === bestOfferId ? BEST_COLUMN_CLASS : ''
    }`;

  const renderRow = (
    key: string,
    label: string,
    renderCell: (offer: ComparableOffer) => ReactNode
  ) => (
    <tr key={key} className="border-t border-border-subtle dark:border-gray-800">
      <th
        scope="row"
        className="sticky left-0 z-10 whitespace-nowrap border-r border-border-subtle bg-surface-subtle px-4 py-2.5 text-left align-top text-caption font-semibold uppercase tracking-wide text-ink-muted dark:border-gray-800 dark:bg-gray-850 dark:text-gray-400"
      >
        {label}
      </th>
      {selectedOffers.map((offer) => (
        <td
          key={offer.id}
          data-testid={`offer-comparator-cell-${key}-${offer.id}`}
          className={cellClass(offer.id)}
        >
          {renderCell(offer)}
        </td>
      ))}
    </tr>
  );

  return (
    <section
      data-testid="offer-comparator"
      aria-label={t.title}
      className="space-y-4"
    >
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <AppIcon
            icon={Scale}
            size={18}
            className="shrink-0 text-accent dark:text-indigo-300"
          />
          <h2 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
            {t.title}
          </h2>
        </div>
        <p className="text-body text-ink-secondary dark:text-gray-300">{t.subtitle}</p>
      </header>

      {offers.length === 0 ? (
        <EmptyState
          icon={Scale}
          lang={language}
          title={t.emptyTitle}
          description={t.emptyDescription}
        />
      ) : (
        <>
          <div
            data-testid="offer-comparator-selection"
            className={`${CARD_SURFACE_CLASS} space-y-3 p-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100">
                {t.selectLabel}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="offer-comparator-count"
                  className="text-caption tabular-nums text-ink-muted dark:text-gray-400"
                >
                  {t.selectedCount.replace('{count}', String(selectedCount))}
                </span>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={selectedCount === 0}
                  data-testid="offer-comparator-clear"
                  className="inline-flex items-center gap-1.5 rounded-control border border-border-default bg-surface-subtle px-2.5 py-1.5 text-caption font-medium text-ink-secondary transition-colors duration-fast hover:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-750"
                >
                  <AppIcon icon={X} size={13} />
                  <span>{t.clearSelection}</span>
                </button>
              </div>
            </div>

            {maxReached && (
              <p
                role="alert"
                data-testid="offer-comparator-max-warning"
                className="rounded-control border border-status-warning/30 bg-status-warning-subtle px-3 py-2 text-caption font-medium text-status-warning dark:border-amber-900/60"
              >
                {t.maxThree}
              </p>
            )}

            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {offers.map((offer) => {
                const checked = selectedIds.includes(offer.id);
                return (
                  <li key={offer.id}>
                    <label
                      className={`flex cursor-pointer items-start gap-2.5 rounded-control border px-3 py-2.5 transition-colors duration-fast focus-within:ring-2 focus-within:ring-accent ${
                        checked
                          ? 'border-accent bg-accent-subtle dark:border-indigo-500 dark:bg-indigo-950/40'
                          : 'border-border-subtle bg-surface-subtle hover:bg-surface-muted dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-750'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggle(offer.id)}
                        data-testid={`offer-comparator-select-${offer.id}`}
                        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-border-default accent-[color:var(--accent-primary)] dark:border-gray-600"
                      />
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-body font-medium text-ink-primary dark:text-gray-100">
                            {offer.companyName}
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center rounded-pill border px-1.5 py-0.5 text-[11px] font-medium ${
                              offer.source === 'wishlist'
                                ? 'border-sky-200 bg-status-info-subtle text-status-info dark:border-sky-900/60'
                                : 'border-accent-border bg-accent-subtle text-accent dark:border-indigo-800 dark:text-indigo-300'
                            }`}
                          >
                            {sourceLabel(offer)}
                          </span>
                        </span>
                        <span className="block truncate text-caption text-ink-secondary dark:text-gray-300">
                          {offer.roleTitle}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>

          {selectedOffers.length < 2 ? (
            <div
              role="status"
              data-testid="offer-comparator-need-two"
              className={`${CARD_SURFACE_CLASS} flex items-center gap-2.5 px-4 py-3 text-body text-ink-secondary dark:text-gray-300`}
            >
              <AppIcon icon={Info} size={16} className="shrink-0 text-status-info" />
              <span>{t.needTwo}</span>
            </div>
          ) : (
            <div
              data-testid="offer-comparator-table-card"
              className={`${CARD_SURFACE_CLASS} overflow-x-auto`}
            >
              <table
                aria-label={t.compareAria}
                className="w-full min-w-max border-collapse text-left"
              >
                <thead>
                  <tr className="bg-surface-subtle dark:bg-gray-850">
                    <th
                      scope="col"
                      className="sticky left-0 z-10 border-r border-border-subtle bg-surface-subtle px-4 py-3 dark:border-gray-800 dark:bg-gray-850"
                    >
                      <span className="sr-only">{t.compareAria}</span>
                    </th>
                    {selectedOffers.map((offer) => {
                      const isBest = offer.id === bestOfferId;
                      return (
                        <th
                          key={offer.id}
                          scope="col"
                          data-testid={`offer-comparator-col-${offer.id}`}
                          className={`min-w-[180px] px-4 py-3 align-top ${
                            isBest ? BEST_COLUMN_CLASS : ''
                          }`}
                        >
                          <div className="text-card-title font-semibold text-ink-primary dark:text-gray-100">
                            {offer.companyName}
                          </div>
                          <div className="mt-0.5 text-caption font-normal text-ink-secondary dark:text-gray-300">
                            {offer.roleTitle}
                          </div>
                          {isBest && (
                            <span
                              data-testid={`offer-comparator-best-${offer.id}`}
                              className="mt-1.5 inline-flex items-center rounded-pill border border-emerald-200 bg-status-success-subtle px-2 py-0.5 text-[11px] font-medium text-status-success dark:border-emerald-900/60"
                            >
                              {t.bestScore}
                            </span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {renderRow('company', t.company, (offer) => offer.companyName)}
                  {renderRow('role', t.role, (offer) => offer.roleTitle)}
                  {renderRow(
                    'salary',
                    t.salary,
                    (offer) => offer.salary?.trim() || t.unknown
                  )}
                  {renderRow('remote', t.remote, remoteLabel)}
                  {renderRow('contract', t.contract, contractLabel)}
                  {renderRow(
                    'location',
                    t.location,
                    (offer) => offer.location?.trim() || t.unknown
                  )}
                  {renderRow('status', t.status, statusLabel)}
                  {renderRow(
                    'source',
                    t.source,
                    (offer) => sourceLabel(offer)
                  )}
                  {renderRow('ats', t.atsScore, (offer) => {
                    const result = atsResults.get(offer.id);
                    const score = result?.score ?? 0;
                    return (
                      <div className="space-y-1">
                        <span
                          data-testid={`offer-comparator-ats-${offer.id}`}
                          className="text-card-title font-semibold tabular-nums text-ink-primary dark:text-gray-100"
                        >
                          {score}%
                        </span>
                        {!hasDescription(offer) && (
                          <p className="text-caption text-ink-muted dark:text-gray-400">
                            {t.noDescription}
                          </p>
                        )}
                      </div>
                    );
                  })}
                  {renderRow('missing', t.atsMissing, (offer) => {
                    const missing = atsResults.get(offer.id)?.missingKeywords ?? [];
                    if (missing.length === 0) {
                      return (
                        <span
                          data-testid={`offer-comparator-missing-${offer.id}`}
                          className="text-caption text-ink-muted dark:text-gray-400"
                        >
                          {t.noMissingKeywords}
                        </span>
                      );
                    }
                    return (
                      <ul
                        data-testid={`offer-comparator-missing-${offer.id}`}
                        className="flex flex-wrap gap-1"
                      >
                        {missing.map((keyword) => (
                          <li
                            key={keyword}
                            className="inline-flex items-center rounded-pill border border-status-danger/30 bg-status-danger-subtle px-2 py-0.5 text-caption text-status-danger dark:border-rose-900/60"
                          >
                            {keyword}
                          </li>
                        ))}
                      </ul>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
