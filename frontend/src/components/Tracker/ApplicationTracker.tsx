import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CareerTrackingData, JobApplication } from '../../types/tracker';
import type { ResumeData } from '../../types/resume';
import {
  Activity,
  Bell,
  BookmarkPlus,
  Briefcase,
  Calendar,
  CalendarPlus,
  CheckSquare,
  ChevronDown,
  Cloud,
  Database,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  MoreVertical,
  Plus,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import { CareerTrackingCard } from './CareerTrackingCard';
import { TrackerStats } from './TrackerStats';
import WishlistView from './WishlistView';
import OfferComparatorView from './OfferComparatorView';
import ContactsView from './ContactsView';
import MessageLibraryView from './MessageLibraryView';
import { buildComparableOffers } from '../../utils/offerComparator';
import {
  buildApplicationSeedFromWishlist,
  loadWishlistOffers,
  type WishlistOffer,
} from '../../utils/wishlist';
import { loadContacts } from '../../utils/contactCrm';
import { useFollowUpReminders } from './useFollowUpReminders';
import {
  buildCalendarEvents,
  buildIcsFromApplications,
  downloadIcsFile,
} from '../../utils/icsExport';
import { apiService } from '../../utils/apiService';
import { markApplicationPending, upsertLocalApplication } from '../../utils/syncHelpers';
import { BillingApiError } from '../../types/billing';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { UNDO_TOAST_DURATION_MS, restoreItemAtIndex } from '../../utils/toastQueue';
import {
  computeTrackerStatusCounts,
  filterApplications,
  getApplicationStatusMeta,
  getCareerReviewStatus,
  getDueFollowUpApplications,
  getFollowUpStatus,
  getInterviewStepSummary,
  resolveEffectiveTrackerFilter,
  type TrackerFilter,
} from '../../utils/trackerHelpers';
import { AppIcon } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import { ErrorState } from '../Common/ErrorState';
import {
  Modal,
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
  MODAL_TEXTAREA_CLASS,
} from '../Common/Modal';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import type { UiMode } from '../../utils/uiMode';
import { getTranslation } from '../../i18n/translations';

interface Props {
  activeResumeData: ResumeData;
  onSelectApplication: (app: JobApplication) => void;
  language: 'en' | 'fr';
  /** Liste initiale optionnelle (utile notamment pour le rendu serveur et les tests). */
  initialApplications?: JobApplication[];
  uiMode?: UiMode;
  /** Redirige vers l'éditeur de CV depuis la vue Statistiques / Skill Gap. */
  onNavigateToEditor?: () => void;
  /** Redirige vers l'analyse ATS depuis la vue Statistiques / Skill Gap. */
  onNavigateToAts?: () => void;
}

const CARD_SURFACE_CLASS =
  'bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]';

const SECONDARY_BUTTON_CLASS =
  'inline-flex items-center gap-1.5 text-xs bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 px-3 py-1.5 rounded-[var(--radius-control)] hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

const readLocalApplications = (): JobApplication[] => {
  if (typeof window === 'undefined') return [];
  try {
    const stored = localStorage.getItem('ats_applications_tracker');
    return stored ? (JSON.parse(stored) as JobApplication[]) : [];
  } catch {
    return [];
  }
};

export default function ApplicationTracker({
  activeResumeData,
  onSelectApplication,
  language,
  initialApplications = [],
  uiMode = 'advanced',
  onNavigateToEditor,
  onNavigateToAts,
}: Props) {
  const t = getTranslation(language).tracker;
  const statsT = getTranslation(language).trackerStats;
  const isSimpleMode = uiMode === 'simple';
  const { entitlements, freemiumEnabled, isPro, openUpgradeModal } = useEntitlements();
  const [applications, setApplications] = useState<JobApplication[]>(() => {
    if (initialApplications.length > 0) return initialApplications;
    if (apiService.isLoggedIn()) {
      return apiService.getCachedApplicationsSummary() ?? [];
    }
    return readLocalApplications();
  });
  const [filter, setFilter] = useState<TrackerFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showMobileTools, setShowMobileTools] = useState(false);
  const [trackerView, setTrackerView] = useState<
    'applications' | 'career' | 'stats' | 'wishlist' | 'comparator' | 'contacts' | 'messages'
  >('applications');
  const [standaloneCareerData, setStandaloneCareerData] = useState<CareerTrackingData>(() => {
    try {
      const saved = localStorage.getItem('ats_standalone_career_tracking');
      return saved ? JSON.parse(saved) : { developedSkills: [], skillsToDevelop: [] };
    } catch {
      return { developedSkills: [], skillsToDevelop: [] };
    }
  });
  const [isCloud, setIsCloud] = useState(() =>
    apiService.isLoggedIn() && apiService.getCachedApplicationsSummary() !== null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [loadingAppId, setLoadingAppId] = useState<string | null>(null);
  const [trackerError, setTrackerError] = useState('');
  const [openMenuAppId, setOpenMenuAppId] = useState<string | null>(null);
  const [pendingImportApps, setPendingImportApps] = useState<JobApplication[] | null>(null);

  // New Application Form State
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [jobDescription, setJobDescription] = useState(activeResumeData.targetJobDescription || '');

  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const pendingCloudDeletesRef = useRef<Set<string>>(new Set());

  const isFrench = language === 'fr';

  // Close open card action menu on outside click or Escape
  useEffect(() => {
    if (!openMenuAppId) return;

    const handleClickOutside = () => setOpenMenuAppId(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuAppId(null);
      }
    };

    document.addEventListener('click', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuAppId]);

  const loadApplications = async () => {
    setIsLoading(true);
    setTrackerError('');

    if (apiService.isLoggedIn()) {
      try {
        const cloudApps = await apiService.fetchApplicationsSummary();
        const visibleApps = cloudApps.filter((a) => !pendingCloudDeletesRef.current.has(a.id));
        apiService.setCachedApplicationsSummary(visibleApps);
        setApplications(visibleApps);
        setIsCloud(true);
        setIsLoading(false);
        return;
      } catch (e) {
        console.warn(
          'Backend server offline or unauthenticated. Falling back to local applications tracker.',
          e
        );
      }
    }

    // Local Storage Fallback
    setIsCloud(false);
    try {
      const stored = localStorage.getItem('ats_applications_tracker');
      if (stored) {
        setApplications(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Error loading applications tracker', e);
      setTrackerError(
        t.unableLoadLocallySavedApplications
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Chargement initial différé d'un tick pour éviter les rendus en cascade.
    const timer = window.setTimeout(() => {
      void loadApplications();
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chargement initial unique (données stables au montage)
  }, []);

  const handleOpenApplication = async (app: JobApplication) => {
    if (!isCloud || !apiService.isLoggedIn() || app.jobDescription !== undefined) {
      onSelectApplication(app);
      return;
    }

    const cachedDetail = apiService.getCachedApplicationDetail(app.id);
    if (cachedDetail) {
      onSelectApplication(cachedDetail);
      return;
    }

    setLoadingAppId(app.id);
    try {
      const fullApp = await apiService.fetchApplicationById(app.id);
      onSelectApplication(fullApp);
    } catch {
      pushToast({
        variant: 'error',
        message: t.unableLoadApplicationDetails,
      });
    } finally {
      setLoadingAppId((prev) => (prev === app.id ? null : prev));
    }
  };

  const persistLocalApplications = (updated: JobApplication[]): boolean => {
    try {
      localStorage.setItem('ats_applications_tracker', JSON.stringify(updated));
      return true;
    } catch (e: unknown) {
      console.error('Error saving applications tracker', e);
      const err = e as { name?: string; code?: number };
      if (err?.name === 'QuotaExceededError' || err?.code === 22 || err?.code === 1014) {
        pushToast({
          variant: 'error',
          message: t.localStorageFull,
          description: t.pleaseFreeUpSpaceDeletingOlderCvVersions,
        });
      } else {
        pushToast({
          variant: 'error',
          message: t.errorSavingApplicationsLocally,
        });
      }
      return false;
    }
  };

  const saveApplications = (updated: JobApplication[]) => {
    persistLocalApplications(updated);
    setApplications(updated);
  };

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !roleTitle.trim()) return;

    if (freemiumEnabled && !isPro && entitlements.maxApplications > 0 && applications.length >= entitlements.maxApplications) {
      openUpgradeModal('unlimited_applications');
      return;
    }

    const createdCompany = companyName.trim();
    const newApp: JobApplication = {
      id: Date.now().toString(),
      companyName: createdCompany,
      roleTitle: roleTitle.trim(),
      jobDescription: jobDescription.trim(),
      appliedDate: new Date().toLocaleDateString(isFrench ? 'fr-FR' : 'en-US'),
      status: 'draft',
      interviewSteps: [],
      resumeDataUsed: activeResumeData,
    };

    if (isCloud) {
      setIsLoading(true);
      try {
        const savedApp = await apiService.saveApplication(newApp);
        const cloudApps = await apiService.fetchApplicationsSummary();
        const visibleApps = cloudApps.filter((a) => !pendingCloudDeletesRef.current.has(a.id));
        apiService.setCachedApplicationsSummary(visibleApps);
        setApplications(visibleApps);
        setCompanyName('');
        setRoleTitle('');
        setJobDescription('');
        setShowAddForm(false);
        pushToast({
          variant: 'success',
          message: t.applicationAdded.replace('{createdCompany}', String(createdCompany)),
          action: {
            label: t.openDetails,
            onClick: () => handleOpenApplication(savedApp),
          },
        });
      } catch (err) {
        if (err instanceof BillingApiError) {
          openUpgradeModal('unlimited_applications', err.message);
        } else {
          // Cloud unreachable: never lose the new application, keep it locally and queue a sync.
          upsertLocalApplication(newApp);
          markApplicationPending(newApp.id);
          setApplications((prev) => [newApp, ...prev]);
          setTrackerError('');
          setCompanyName('');
          setRoleTitle('');
          setJobDescription('');
          setShowAddForm(false);
          pushToast({
            variant: 'warning',
            message: t.applicationSavedOffline.replace('{createdCompany}', String(createdCompany)),
            description: t.syncAutomaticallyWhenConnectionReturns,
          });
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Local Save
    const updated = [newApp, ...applications];
    saveApplications(updated);
    if (apiService.isLoggedIn()) {
      markApplicationPending(newApp.id);
    }
    setCompanyName('');
    setRoleTitle('');
    setJobDescription('');
    setShowAddForm(false);
    pushToast({
      variant: 'success',
      message: t.applicationAdded.replace('{createdCompany}', String(createdCompany)),
      action: {
        label: t.openDetails,
        onClick: () => onSelectApplication(newApp),
      },
    });
  };

  // Convert a saved watchlist offer into a real tracker application (US-F54).
  const handleConvertWishlistOffer = async (offer: WishlistOffer) => {
    if (
      freemiumEnabled &&
      !isPro &&
      entitlements.maxApplications > 0 &&
      applications.length >= entitlements.maxApplications
    ) {
      openUpgradeModal('unlimited_applications');
      throw new Error('Application limit reached');
    }

    const seed = buildApplicationSeedFromWishlist(offer);
    if (!seed.companyName || !seed.roleTitle) {
      throw new Error('Invalid watchlist offer');
    }

    const newApp: JobApplication = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      companyName: seed.companyName,
      roleTitle: seed.roleTitle,
      jobDescription: seed.jobDescription,
      appliedDate: new Date().toLocaleDateString(isFrench ? 'fr-FR' : 'en-US'),
      status: 'draft',
      interviewSteps: [],
      resumeDataUsed: activeResumeData,
      location: seed.location || undefined,
      contractType: seed.contractType || undefined,
      notes: seed.notes || undefined,
    };

    if (isCloud) {
      try {
        await apiService.saveApplication(newApp);
        const cloudApps = await apiService.fetchApplicationsSummary();
        const visibleApps = cloudApps.filter(
          (a) => !pendingCloudDeletesRef.current.has(a.id)
        );
        apiService.setCachedApplicationsSummary(visibleApps);
        setApplications(visibleApps);
        return;
      } catch (err) {
        if (err instanceof BillingApiError) {
          openUpgradeModal('unlimited_applications', err.message);
          throw err;
        }
        upsertLocalApplication(newApp);
        markApplicationPending(newApp.id);
        setApplications((prev) => [newApp, ...prev]);
        return;
      }
    }

    saveApplications([newApp, ...applications]);
    if (apiService.isLoggedIn()) {
      markApplicationPending(newApp.id);
    }
  };

  const handleDeleteApplication = (id: string) => {
    const deletedIndex = applications.findIndex((app) => app.id === id);
    if (deletedIndex === -1) return;

    const deletedApp = applications[deletedIndex];
    const nextApps = applications.filter((app) => app.id !== id);
    setOpenMenuAppId(null);
    setApplications(nextApps);

    if (!isCloud) {
      persistLocalApplications(nextApps);
    } else {
      pendingCloudDeletesRef.current.add(id);
    }

    pushToast({
      variant: 'warning',
      message: t.applicationDeleted.replace('{company}', String(deletedApp.companyName)),
      description: t.clickUndoRestoreApplication,
      durationMs: UNDO_TOAST_DURATION_MS,
      onUndo: () => {
        pendingCloudDeletesRef.current.delete(id);

        if (!isCloud) {
          let baseList = nextApps;
          try {
            const stored = localStorage.getItem('ats_applications_tracker');
            if (stored) {
              baseList = JSON.parse(stored) as JobApplication[];
            }
          } catch {
            // Fallback to nextApps snapshot
          }
          const restoredLocal = restoreItemAtIndex(
            baseList,
            deletedApp,
            deletedIndex,
            (a) => a.id
          );
          persistLocalApplications(restoredLocal);
        }

        setApplications((prev) =>
          restoreItemAtIndex(prev, deletedApp, deletedIndex, (a) => a.id)
        );
      },
      onCommit: isCloud
        ? async () => {
            pendingCloudDeletesRef.current.delete(id);
            try {
              const ok = await apiService.deleteApplication(id);
              if (!ok) {
                throw new Error('Cloud delete failed');
              }
            } catch {
              setApplications((prev) =>
                restoreItemAtIndex(prev, deletedApp, deletedIndex, (a) => a.id)
              );
              pushToast({
                variant: 'error',
                message: t.cloudDeletionFailedApplicationRestored,
              });
            }
          }
        : undefined,
    });
  };

  // Import / Export JSON Logic
  const handleExportData = async () => {
    let exportApps = applications;
    if (isCloud && apiService.isLoggedIn()) {
      try {
        exportApps = await apiService.fetchApplications();
      } catch {
        // Fallback to currently loaded list
      }
    }
    const dataStr = encodeURIComponent(JSON.stringify(exportApps, null, 2));
    const a = document.createElement('a');
    a.href = 'data:text/json;charset=utf-8,' + dataStr;
    a.download = 'job_applications_tracker.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    pushToast({
      variant: 'success',
      message: t.jsonExportDownloaded,
      description: t.applicationExported.replace('{count}', String(exportApps.length)),
    });
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          setPendingImportApps(parsed as JobApplication[]);
        } else {
          pushToast({
            variant: 'error',
            message: t.invalidJsonFormatFileMustContainArray,
          });
        }
      } catch {
        pushToast({
          variant: 'error',
          message: t.errorReadingJsonFile,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmImportData = async () => {
    if (!pendingImportApps) return;
    const imported = pendingImportApps;
    setPendingImportApps(null);

    if (isCloud) {
      setIsLoading(true);
      try {
        await apiService.syncApplications(imported);
        const cloudApps = await apiService.fetchApplicationsSummary();
        apiService.setCachedApplicationsSummary(cloudApps);
        setApplications(cloudApps);
        pushToast({
          variant: 'success',
          message: t.applicationImported.replace('{count}', String(cloudApps.length)),
        });
      } catch {
        setTrackerError(
          t.cloudSyncFailedDuringImport
        );
      } finally {
        setIsLoading(false);
      }
    } else {
      saveApplications(imported);
      pushToast({
        variant: 'success',
        message: t.applicationImported.replace('{count}', String(imported.length)),
      });
    }
  };

  const statusCounts = useMemo(() => computeTrackerStatusCounts(applications), [applications]);
  const effectiveFilter = resolveEffectiveTrackerFilter(uiMode, filter);
  const filteredApps = useMemo(
    () => filterApplications(applications, effectiveFilter, searchQuery),
    [applications, effectiveFilter, searchQuery]
  );

  const dueFollowUps = useMemo(
    () => getDueFollowUpApplications(applications, new Date(), language),
    [applications, language]
  );

  const reminderTexts = getTranslation(language).followUpReminders;
  const { enabled: remindersEnabled, notice: remindersNotice, toggleReminders } =
    useFollowUpReminders(applications, language);

  const comparatorOffers = useMemo(() => {
    if (trackerView !== 'comparator') return [];
    return buildComparableOffers(loadWishlistOffers(), applications);
  }, [trackerView, applications]);

  const messageContacts = useMemo(() => {
    if (trackerView !== 'messages') return [];
    return loadContacts().map((contact) => ({
      id: contact.id,
      name: contact.name,
      role: contact.role || undefined,
      company: contact.company || undefined,
      linkedApplicationId: contact.linkedApplicationId || undefined,
    }));
  }, [trackerView]);

  const handleExportIcs = () => {
    const now = new Date();
    const events = buildCalendarEvents(applications, language, now);
    if (events.length === 0) {
      pushToast({ variant: 'info', message: reminderTexts.icsNoEvents });
      return;
    }
    const content = buildIcsFromApplications(applications, language, now);
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}`;
    downloadIcsFile(`resumebuilder-relances-${stamp}.ics`, content);
  };

  const counterItems: Array<{
    id: TrackerFilter;
    label: string;
    count: number;
    dotClass?: string;
  }> = [
    {
      id: 'all',
      label: t.total,
      count: statusCounts.total,
    },
    {
      id: 'in_progress',
      label: t.progress,
      count: statusCounts.inProgress,
      dotClass: 'bg-status-warning',
    },
    {
      id: 'offer',
      label: t.offers,
      count: statusCounts.offers,
      dotClass: 'bg-status-success',
    },
    {
      id: 'rejected',
      label: t.rejected,
      count: statusCounts.rejected,
      dotClass: 'bg-status-danger',
    },
  ];

  const handleCounterClick = (targetFilter: TrackerFilter) => {
    if (targetFilter === 'all') {
      setFilter('all');
      return;
    }
    setFilter((prev) => (prev === targetFilter ? 'all' : targetFilter));
  };

  const acceptedApplications = applications.filter((app) => app.status === 'accepted');

  // Hydrate the standalone career tracking from the cloud when signed in
  useEffect(() => {
    if (!apiService.isLoggedIn()) return;
    let cancelled = false;
    apiService
      .getCareerTrackingProfile()
      .then((data) => {
        if (!cancelled && data) {
          setStandaloneCareerData({
            ...data,
            developedSkills: data.developedSkills || [],
            skillsToDevelop: data.skillsToDevelop || [],
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const secondaryActionButtons = (
    <>
      <button
        type="button"
        onClick={handleExportData}
        disabled={isLoading}
        className={`${SECONDARY_BUTTON_CLASS} justify-center sm:justify-start`}
        title={t.exportJson}
      >
        <AppIcon icon={Download} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
        <span>{t.export}</span>
      </button>

      <label className={`${SECONDARY_BUTTON_CLASS} justify-center sm:justify-start`}>
        <AppIcon icon={Upload} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
        <span>{t.import}</span>
        <input
          type="file"
          accept=".json"
          onChange={handleImportData}
          className="hidden"
          disabled={isLoading}
        />
      </label>

      <button
        type="button"
        onClick={handleExportIcs}
        disabled={isLoading}
        className={`${SECONDARY_BUTTON_CLASS} justify-center sm:justify-start`}
        title={reminderTexts.addToCalendar}
      >
        <AppIcon icon={CalendarPlus} size={13} className="text-ink-muted dark:text-gray-400 shrink-0" />
        <span>{reminderTexts.addToCalendar}</span>
      </button>

      <button
        type="button"
        onClick={toggleReminders}
        aria-pressed={remindersEnabled}
        aria-label={reminderTexts.remindersAriaLabel}
        title={reminderTexts.remindersAriaLabel}
        className={`${SECONDARY_BUTTON_CLASS} justify-center sm:justify-start ${
          remindersEnabled
            ? 'border-accent-border dark:border-indigo-900/60 text-accent dark:text-indigo-300'
            : ''
        }`}
      >
        <AppIcon icon={Bell} size={13} className="shrink-0" />
        <span>
          {remindersEnabled ? reminderTexts.remindersEnabled : reminderTexts.remindersDisabled}
        </span>
      </button>
    </>
  );

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-6">
      {/* Applications / Career view switcher */}
      <div
        role="tablist"
        aria-label={t.trackingView}
        className="flex max-w-full items-center gap-1 overflow-x-auto scrollbar-none p-1 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-900 shadow-[var(--shadow-card)] sm:flex-wrap sm:overflow-visible"
      >
        <button
          type="button"
          role="tab"
          aria-selected={trackerView === 'applications'}
          onClick={() => setTrackerView('applications')}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
            trackerView === 'applications'
              ? 'bg-accent text-accent-foreground'
              : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
          }`}
        >
          <AppIcon icon={Briefcase} size={13} />
          <span>{t.applications}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={trackerView === 'career'}
          onClick={() => setTrackerView('career')}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
            trackerView === 'career'
              ? 'bg-emerald-600 text-white'
              : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
          }`}
        >
          <AppIcon icon={TrendingUp} size={13} />
          <span>{t.career}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={trackerView === 'stats'}
          onClick={() => setTrackerView('stats')}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
            trackerView === 'stats'
              ? 'bg-accent text-accent-foreground'
              : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
          }`}
        >
          <AppIcon icon={Activity} size={13} />
          <span>{statsT.tabLabel}</span>
        </button>
        {!isSimpleMode && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={trackerView === 'wishlist'}
              onClick={() => setTrackerView('wishlist')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
                trackerView === 'wishlist'
                  ? 'bg-accent text-accent-foreground'
                  : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
              }`}
            >
              <AppIcon icon={BookmarkPlus} size={13} />
              <span>{getTranslation(language).wishlist.tabLabel}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={trackerView === 'comparator'}
              onClick={() => setTrackerView('comparator')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
                trackerView === 'comparator'
                  ? 'bg-accent text-accent-foreground'
                  : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
              }`}
            >
              <AppIcon icon={Scale} size={13} />
              <span>{getTranslation(language).offerComparator.tabLabel}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={trackerView === 'contacts'}
              onClick={() => setTrackerView('contacts')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
                trackerView === 'contacts'
                  ? 'bg-accent text-accent-foreground'
                  : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
              }`}
            >
              <AppIcon icon={Users} size={13} />
              <span>{getTranslation(language).contactsCrm.tabLabel}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={trackerView === 'messages'}
              onClick={() => setTrackerView('messages')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer ${
                trackerView === 'messages'
                  ? 'bg-accent text-accent-foreground'
                  : 'text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800'
              }`}
            >
              <AppIcon icon={Mail} size={13} />
              <span>{getTranslation(language).messageLibrary.tabLabel}</span>
            </button>
          </>
        )}
      </div>

      {trackerView === 'applications' && (
        <>
      {/* Tracker Top Controls */}
      <div className={`${CARD_SURFACE_CLASS} p-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3`}>
        {!isSimpleMode ? (
          <div className="hidden sm:flex flex-wrap items-center gap-2">
            {secondaryActionButtons}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs font-medium text-ink-secondary dark:text-gray-300">
            <AppIcon icon={Briefcase} size={14} className="text-accent shrink-0" />
            <span>
              {t.application.replace('{count}', String(applications.length))}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {isLoading && <AppIcon icon={Loader2} size={15} className="animate-spin text-accent" />}

            {!isSimpleMode && (
              <div
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 sm:px-2.5 py-1 rounded-full border ${
                  isCloud
                    ? 'bg-status-success-subtle text-status-success border-emerald-200 dark:border-emerald-900/60'
                    : 'bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 border-border-subtle dark:border-gray-700'
                }`}
              >
                <AppIcon icon={isCloud ? Cloud : Database} size={12} />
                <span>{isCloud ? 'Cloud' : 'Local'}</span>
              </div>
            )}

            {!isSimpleMode && (
              <button
                type="button"
                onClick={() => setShowMobileTools((prev) => !prev)}
                aria-expanded={showMobileTools}
                aria-controls="tracker-mobile-tools"
                title={t.tools}
                className="btn-press sm:hidden inline-flex items-center gap-1 text-xs font-medium bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 px-2.5 py-1.5 rounded-[var(--radius-control)] hover:bg-surface-subtle dark:hover:bg-gray-800 cursor-pointer"
              >
                <AppIcon icon={SlidersHorizontal} size={13} className="shrink-0" />
                <span>{t.tools}</span>
                <AppIcon
                  icon={ChevronDown}
                  size={12}
                  className={`shrink-0 transition-transform duration-[var(--duration-fast)] ${
                    showMobileTools ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {freemiumEnabled && !isPro && entitlements.maxApplications > 0 && (
              <button
                type="button"
                onClick={() => openUpgradeModal('unlimited_applications')}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80 hover:bg-amber-100 dark:hover:bg-amber-900/60 cursor-pointer"
              >
                <span>
                  {t.free.replace('{count}', String(applications.length)).replace('{maxApplications}', String(entitlements.maxApplications))}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              disabled={isLoading}
              aria-expanded={showAddForm}
              className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-foreground px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold shadow-2xs transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-50"
            >
              <AppIcon icon={Plus} size={14} />
              <span>{t.newApplication}</span>
            </button>
          </div>
        </div>

        {!isSimpleMode && showMobileTools && (
          <div
            id="tracker-mobile-tools"
            className="sm:hidden anim-section-enter grid grid-cols-2 gap-2 w-full"
          >
            {secondaryActionButtons}
          </div>
        )}
      </div>

      {!isSimpleMode && remindersNotice && (
        <div
          role="status"
          className="flex items-start gap-2 text-xs px-3.5 py-2.5 rounded-[var(--radius-card)] border bg-surface-subtle dark:bg-gray-900 text-ink-secondary dark:text-gray-300 border-border-subtle dark:border-gray-800"
        >
          <AppIcon icon={Bell} size={14} className="text-ink-muted dark:text-gray-400 shrink-0 mt-0.5" />
          <span>
            {remindersNotice === 'denied'
              ? reminderTexts.remindersDenied
              : reminderTexts.remindersUnsupported}
          </span>
        </div>
      )}

      {trackerError && (() => {
        const resolved = formatPedagogicalError(trackerError, language, isCloud ? 'sync' : 'storage');
        return (
          <ErrorState
            compact
            lang={language}
            preset={resolved.preset}
            title={resolved.title}
            description={resolved.description}
            onRetry={loadApplications}
            onDismiss={() => setTrackerError('')}
          />
        );
      })()}

      {/* Quick Add Application Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateApplication}
          className={`${CARD_SURFACE_CLASS} p-4 sm:p-5 space-y-3.5 border-accent-border dark:border-indigo-900/60`}
        >
          <div className="flex items-center justify-between border-b border-border-subtle dark:border-gray-800 pb-2.5">
            <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100 flex items-center gap-2">
              <AppIcon icon={Briefcase} size={15} className="text-accent" />
              <span>{t.addNewApplication}</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="tracker-new-company" className={MODAL_LABEL_CLASS}>
                {t.company}
              </label>
              <input
                id="tracker-new-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Google, Stripe..."
                className={MODAL_INPUT_CLASS}
                required
              />
            </div>

            <div>
              <label htmlFor="tracker-new-role" className={MODAL_LABEL_CLASS}>
                {t.roleTitle}
              </label>
              <input
                id="tracker-new-role"
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Senior React Developer..."
                className={MODAL_INPUT_CLASS}
                required
              />
            </div>
          </div>

          {!isSimpleMode && (
            <div>
              <label htmlFor="tracker-new-jd" className={MODAL_LABEL_CLASS}>
                {t.jobDescription}
              </label>
              <textarea
                id="tracker-new-jd"
                rows={3}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder={t.pasteJobDescriptionHere}
                className={`${MODAL_TEXTAREA_CLASS} resize-y`}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className={MODAL_SECONDARY_BTN_CLASS}
            >
              {t.cancel}
            </button>
            <button type="submit" className={MODAL_PRIMARY_BTN_CLASS}>
              <AppIcon icon={Plus} size={14} />
              <span>{t.addApplication}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search Bar & Clickable Status Counters */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <AppIcon
              icon={Search}
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={t.searchApplications}
              placeholder={t.searchCompanyJob}
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-surface-card dark:bg-gray-900 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]"
            />
          </div>

          {!isSimpleMode && (
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as TrackerFilter)}
              aria-label={t.filterStatus}
              className="w-auto max-w-[45%] sm:max-w-none shrink-0 px-2.5 sm:px-3 py-2 text-xs sm:text-sm bg-surface-card dark:bg-gray-900 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 shadow-[var(--shadow-card)] cursor-pointer transition-colors duration-[var(--duration-fast)]"
            >
              <option value="all">{t.allStatuses}</option>
              <option value="in_progress">{t.progressActive}</option>
              <option value="draft">{t.draft}</option>
              <option value="applied">{t.applied}</option>
              <option value="interviewing">{t.interviewing}</option>
              <option value="offer">{t.offerReceived}</option>
              <option value="accepted">{t.accepted}</option>
              <option value="rejected">{t.rejected2}</option>
            </select>
          )}
        </div>

        {/* Clickable Status Counters Bar (Advanced Mode) */}
        {!isSimpleMode && (
        <div
          role="group"
          data-testid="tracker-status-counters"
          aria-label={t.statusCounters}
          className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          {counterItems.map((item) => {
            const isActive = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleCounterClick(item.id)}
                className={`inline-flex shrink-0 items-center justify-start gap-2 whitespace-nowrap px-3 py-1.5 rounded-[var(--radius-control)] border text-xs font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                  isActive
                    ? 'bg-accent-subtle dark:bg-indigo-950/60 border-accent-border dark:border-indigo-700 text-accent dark:text-indigo-300 font-semibold'
                    : 'bg-surface-card dark:bg-gray-900 border-border-subtle dark:border-gray-800 text-ink-secondary dark:text-gray-300 hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-gray-100'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {item.dotClass && (
                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${item.dotClass}`} />
                  )}
                  <span>{item.label}</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] leading-none tabular-nums font-semibold ${
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-surface-subtle dark:bg-gray-800 text-ink-primary dark:text-gray-200'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
        )}
      </div>

      {/* Due Follow-ups ("À faire") */}
      {!isSimpleMode && dueFollowUps.length > 0 && (
        <section
          data-testid="tracker-due-follow-ups"
          className={`${CARD_SURFACE_CLASS} p-4 space-y-2.5 border-l-[3px] border-l-amber-500`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-status-warning dark:text-amber-300">
            <AppIcon icon={Calendar} size={14} />
            <span>
              {t.followUpsDue.replace('{count}', String(dueFollowUps.length))}
            </span>
          </div>
          <ul className="space-y-1.5">
            {dueFollowUps.map(({ application: app, status }) => (
              <li key={app.id}>
                <button
                  type="button"
                  onClick={() => handleOpenApplication(app)}
                  className="w-full flex flex-wrap items-center justify-between gap-2 text-left text-xs px-2.5 py-1.5 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900 hover:bg-surface-subtle dark:hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  <span className="font-medium text-ink-primary dark:text-gray-100 truncate">
                    {app.companyName} — {app.roleTitle}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                      status.state === 'overdue'
                        ? 'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60'
                        : 'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60'
                    }`}
                  >
                    {status.label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Applications Responsive Grid */}
      {isLoading && applications.length === 0 ? (
        <div
          data-testid="tracker-loading-skeleton"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
          aria-busy="true"
          aria-label={t.loadingApplications}
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className={`${CARD_SURFACE_CLASS} p-4 space-y-3 animate-pulse`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-2/3 rounded bg-surface-subtle dark:bg-gray-800" />
                  <div className="h-3 w-1/2 rounded bg-surface-subtle dark:bg-gray-800" />
                </div>
                <div className="h-5 w-16 rounded-full bg-surface-subtle dark:bg-gray-800" />
              </div>
              <div className="h-3 w-3/4 rounded bg-surface-subtle dark:bg-gray-800" />
              <div className="h-3 w-1/3 rounded bg-surface-subtle dark:bg-gray-800" />
            </div>
          ))}
        </div>
      ) : applications.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          lang={language}
          title={t.noApplicationsYet}
          description={
            t.trackJobApplicationsManageInterviewSteps
          }
          action={{
            label: t.newApplication,
            icon: Plus,
            onClick: () => setShowAddForm(true),
          }}
        />
      ) : filteredApps.length === 0 ? (
        <EmptyState
          compact
          icon={Search}
          lang={language}
          title={t.noMatchingApplications}
          description={
            t.noApplicationMatchesCurrentSearchQueryStatus
          }
          action={{
            label: t.resetFilters,
            icon: RotateCcw,
            onClick: () => {
              setFilter('all');
              setSearchQuery('');
            },
          }}
        />
      ) : (
        <div
          data-testid="tracker-applications-grid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
        >
          {filteredApps.map((app) => {
            const statusMeta = getApplicationStatusMeta(app.status, language);
            const followUp = getFollowUpStatus(app, new Date(), language);
            const showFollowUpBadge =
              !isSimpleMode && (followUp.state === 'overdue' || followUp.state === 'due_soon');
            const steps = app.interviewSteps || [];
            const stepSummary = getInterviewStepSummary(steps);
            const isMenuOpen = openMenuAppId === app.id;
            const hasSavedResume = Boolean(
              app.hasResumeDataUsed ||
                (app.resumeDataUsed && Object.keys(app.resumeDataUsed).length > 0)
            );
            const isOpeningThisCard = loadingAppId === app.id;

            return (
              <article
                key={app.id}
                data-testid={`tracker-card-${app.id}`}
                onClick={() => handleOpenApplication(app)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenApplication(app);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-busy={isOpeningThisCard}
                aria-label={`${app.companyName} — ${app.roleTitle}`}
                className={`${CARD_SURFACE_CLASS} border-l-[3px] ${statusMeta.stripeClass} p-4 flex flex-col justify-between gap-3.5 cursor-pointer hover:border-border-strong dark:hover:border-gray-600 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent relative group ${
                  isOpeningThisCard ? 'opacity-70 pointer-events-none' : ''
                }`}
              >
                {/* Header: Company, Role, Status Pill & Protected Action Menu */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-ink-primary dark:text-gray-100 truncate group-hover:text-accent transition-colors duration-[var(--duration-fast)]">
                      {app.companyName}
                    </h3>
                    <p className="text-xs text-ink-secondary dark:text-gray-400 truncate mt-0.5">
                      {app.roleTitle}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border rounded-full ${statusMeta.badgeClass}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                      />
                      <span>{statusMeta.localizedLabel}</span>
                    </span>

                    {/* Protected Action Menu */}
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        aria-label={
                          t.actions.replace('{company}', String(app.companyName))
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuAppId((prev) => (prev === app.id ? null : app.id));
                        }}
                        className="p-1 rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 transition-colors duration-[var(--duration-fast)] cursor-pointer"
                      >
                        <AppIcon icon={MoreVertical} size={15} />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 mt-1 w-40 rounded-[var(--radius-card)] border border-border-default dark:border-gray-700 bg-surface-elevated dark:bg-gray-850 shadow-[var(--shadow-popover)] py-1 z-20"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuAppId(null);
                              handleOpenApplication(app);
                            }}
                            className="w-full px-3 py-1.5 text-left text-xs font-medium text-ink-primary dark:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 flex items-center gap-2 cursor-pointer"
                          >
                            <AppIcon icon={ExternalLink} size={13} className="text-ink-muted dark:text-gray-400" />
                            <span>{t.openDetails}</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteApplication(app.id);
                            }}
                            disabled={isLoading}
                            className="w-full px-3 py-1.5 text-left text-xs font-medium text-status-danger hover:bg-status-danger-subtle dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            <AppIcon icon={Trash2} size={13} />
                            <span>{t.delete}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Date & Fine Metadata (Advanced Mode) */}
                <div className="pt-2.5 border-t border-border-subtle dark:border-gray-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted dark:text-gray-400">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <AppIcon icon={Calendar} size={12} />
                      <span>{app.appliedDate}</span>
                    </span>

                    {showFollowUpBadge && (
                      <span
                        data-testid={`tracker-follow-up-badge-${app.id}`}
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${
                          followUp.state === 'overdue'
                            ? 'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60'
                            : 'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60'
                        }`}
                      >
                        {followUp.label}
                      </span>
                    )}

                    {!isSimpleMode && hasSavedResume && (
                      <span
                        className="inline-flex items-center gap-1 text-ink-secondary dark:text-gray-300 shrink-0"
                        title={t.associatedCv}
                      >
                        <AppIcon icon={FileText} size={12} className="text-accent" />
                        <span>CV</span>
                      </span>
                    )}
                  </div>

                  {!isSimpleMode && (stepSummary.total > 0 ? (
                    <div className="inline-flex items-center gap-2 shrink-0">
                      {/* Mini Step Timeline Dots */}
                      <div className="flex items-center gap-1" aria-hidden="true">
                        {steps.slice(0, 6).map((step) => (
                          <span
                            key={step.id}
                            className={`h-1.5 w-1.5 rounded-full ${
                              step.status === 'completed'
                                ? 'bg-status-success'
                                : step.status === 'failed'
                                ? 'bg-status-danger'
                                : 'bg-status-warning'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 text-accent dark:text-indigo-300 font-medium bg-accent-subtle dark:bg-indigo-950/50 px-2 py-0.5 rounded-full">
                        <AppIcon icon={CheckSquare} size={11} />
                        <span className="tabular-nums">
                          {stepSummary.completed}/{stepSummary.total}
                        </span>
                        <span>{t.interviews}</span>
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-ink-muted dark:text-gray-500">
                      {t.noStepsYet}
                    </span>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Career view: global tracking (accepted applications link to their detail page) */}
      {trackerView === 'career' && (
        <section className="space-y-4" data-testid="tracker-career-view">
          {acceptedApplications.length > 0 && (
            <div className={`${CARD_SURFACE_CLASS} p-4 space-y-2`}>
              <h3 className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                {t.acceptedRoles}
              </h3>
              <ul className="space-y-1.5">
                {acceptedApplications.map((acceptedApp) => {
                  const reviewStatus = getCareerReviewStatus(
                    acceptedApp.careerTracking?.nextReviewDate,
                    new Date(),
                    language
                  );
                  return (
                    <li key={acceptedApp.id}>
                      <button
                        type="button"
                        onClick={() => handleOpenApplication(acceptedApp)}
                        className="w-full flex flex-wrap items-center justify-between gap-2 text-left text-xs px-3 py-2 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900 hover:bg-surface-subtle dark:hover:bg-gray-800 transition-colors cursor-pointer"
                      >
                        <span className="font-medium text-ink-primary dark:text-gray-100">
                          {acceptedApp.roleTitle} — {acceptedApp.companyName}
                        </span>
                        <span className="inline-flex items-center gap-2">
                          {reviewStatus.state !== 'none' && (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                reviewStatus.state === 'overdue'
                                  ? 'bg-status-danger-subtle text-status-danger border-rose-200 dark:border-rose-900/60'
                                  : reviewStatus.state === 'due_soon'
                                  ? 'bg-status-warning-subtle text-status-warning border-amber-200 dark:border-amber-900/60'
                                  : 'bg-surface-subtle dark:bg-gray-800 text-ink-muted dark:text-gray-400 border-border-subtle dark:border-gray-700'
                              }`}
                            >
                              {reviewStatus.label}
                            </span>
                          )}
                          <span className="text-accent dark:text-indigo-300 font-medium">
                            {t.openTracking}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="px-1">
              <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                {t.myCareerGeneralTracking}
              </span>
              <p className="text-xs text-ink-muted dark:text-gray-400 mt-0.5">
                {t.skillsGoalsReviewsNotLinkedAnyApplication}
              </p>
            </div>
            <CareerTrackingCard
              application={{
                id: 'standalone-career-tracking',
                companyName: t.currentRole,
                roleTitle:
                  activeResumeData.personalInfo?.jobTitle || (t.myProfile),
                jobDescription: '',
                appliedDate: '',
                status: 'accepted',
                interviewSteps: [],
                careerTracking: standaloneCareerData,
              }}
              resumeData={activeResumeData}
              isFrench={isFrench}
              onUpdateCareerTracking={(next) => {
                setStandaloneCareerData(next);
                try {
                  localStorage.setItem('ats_standalone_career_tracking', JSON.stringify(next));
                } catch {
                  // Ignore storage quota errors
                }
                if (isCloud) {
                  apiService.saveCareerTrackingProfile(next).catch(() => {});
                }
              }}
            />
          </div>
        </section>
      )}

      {/* Statistics view: KPIs, funnel, breakdowns and monthly volume */}
      {trackerView === 'stats' && (
        <TrackerStats
          applications={applications}
          language={language}
          uiMode={uiMode}
          activeResumeData={activeResumeData}
          onNavigateToEditor={onNavigateToEditor}
          onNavigateToAts={onNavigateToAts}
          onAddApplication={() => {
            setTrackerView('applications');
            setShowAddForm(true);
          }}
        />
      )}

      {/* Watchlist view (US-F54) */}
      {trackerView === 'wishlist' && (
        <WishlistView
          activeResumeData={activeResumeData}
          applications={applications}
          language={language}
          onConvertToApplication={handleConvertWishlistOffer}
          pushToast={pushToast}
          onOpenApplications={() => setTrackerView('applications')}
        />
      )}

      {/* Offer comparator view (US-F52) */}
      {trackerView === 'comparator' && (
        <OfferComparatorView
          offers={comparatorOffers}
          activeResumeData={activeResumeData}
          language={language}
        />
      )}

      {/* Contacts CRM view (US-F53) */}
      {trackerView === 'contacts' && (
        <ContactsView
          applications={applications}
          language={language}
          pushToast={pushToast}
        />
      )}

      {/* Message library view (US-F55) */}
      {trackerView === 'messages' && (
        <MessageLibraryView
          applications={applications}
          activeResumeData={activeResumeData}
          language={language}
          contacts={messageContacts}
          pushToast={pushToast}
        />
      )}

      {/* Import Overwrite Confirmation Modal */}
      <Modal
        isOpen={pendingImportApps !== null}
        onClose={() => setPendingImportApps(null)}
        title={t.confirmImport}
        icon={Upload}
        size="md"
        language={language}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingImportApps(null)}
              className={MODAL_SECONDARY_BTN_CLASS}
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={confirmImportData}
              className={MODAL_PRIMARY_BTN_CLASS}
            >
              {t.importReplace}
            </button>
          </>
        }
      >
        <p className="text-body text-ink-secondary dark:text-gray-300 leading-relaxed">
          {t.aboutImportApplicationReplaceCurrentList.replace('{count}', String(pendingImportApps?.length ?? 0))}
        </p>
      </Modal>

      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={language} />}
    </div>
  );
}
