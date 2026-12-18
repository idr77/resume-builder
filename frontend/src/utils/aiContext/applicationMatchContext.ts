import type { JobApplication } from '../../types/tracker';
import { apiService } from '../apiService';
import { TRACKER_LOCAL_STORAGE_KEY, type ResolveMatchingApplicationOptions } from './types';

const MIN_SUBSTRING_MATCH_LENGTH = 40;

const normalizeMatchText = (value?: string | null): string =>
  (value || '').replace(/\s+/g, ' ').trim().toLowerCase();

const computeRichnessScore = (app: JobApplication): number => {
  let score = 0;
  if (app.skillsDossierText?.trim()) score += 4;
  if (app.notes?.trim()) score += 2;
  if (app.interviewSteps && app.interviewSteps.length > 0) {
    score += 2;
    if (app.interviewSteps.some((s) => s.notes?.trim())) {
      score += 1;
    }
  }
  return score;
};

/**
 * Matches a target job description against a list of `JobApplication` entries using whitespace-normalized
 * exact comparison or >= 40-character prefix/substring matching, prioritizing entries that carry
 * `skillsDossierText`, `notes`, or `interviewSteps`.
 */
export const matchJobDescriptionToApplication = (
  targetJobDescription: string,
  apps: JobApplication[]
): JobApplication | null => {
  const normTarget = normalizeMatchText(targetJobDescription);
  if (!normTarget || !Array.isArray(apps) || apps.length === 0) {
    return null;
  }

  interface CandidateMatch {
    app: JobApplication;
    isExact: boolean;
    hasRichContext: boolean;
    richnessScore: number;
    index: number;
  }

  const matches: CandidateMatch[] = [];

  apps.forEach((app, index) => {
    const normAppJd = normalizeMatchText(app?.jobDescription);
    if (!normAppJd) return;

    const isExact = normAppJd === normTarget;
    let isMatch = isExact;

    if (!isMatch) {
      const targetLongEnough = normTarget.length >= MIN_SUBSTRING_MATCH_LENGTH;
      const appLongEnough = normAppJd.length >= MIN_SUBSTRING_MATCH_LENGTH;

      if (targetLongEnough && normAppJd.includes(normTarget)) {
        isMatch = true;
      } else if (appLongEnough && normTarget.includes(normAppJd)) {
        isMatch = true;
      } else if (
        targetLongEnough &&
        appLongEnough &&
        (normTarget.includes(normAppJd.slice(0, MIN_SUBSTRING_MATCH_LENGTH)) ||
          normAppJd.includes(normTarget.slice(0, MIN_SUBSTRING_MATCH_LENGTH)))
      ) {
        isMatch = true;
      }
    }

    if (isMatch) {
      const richnessScore = computeRichnessScore(app);
      matches.push({
        app,
        isExact,
        hasRichContext: richnessScore > 0,
        richnessScore,
        index,
      });
    }
  });

  if (matches.length === 0) {
    return null;
  }

  matches.sort((a, b) => {
    if (a.hasRichContext !== b.hasRichContext) {
      return a.hasRichContext ? -1 : 1;
    }
    if (a.isExact !== b.isExact) {
      return a.isExact ? -1 : 1;
    }
    if (a.richnessScore !== b.richnessScore) {
      return b.richnessScore - a.richnessScore;
    }
    return a.index - b.index;
  });

  return matches[0].app;
};

const readLocalStorageApplications = (): JobApplication[] => {
  try {
    if (typeof localStorage === 'undefined') {
      return [];
    }
    const raw = localStorage.getItem(TRACKER_LOCAL_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as JobApplication[]) : [];
  } catch {
    return [];
  }
};

const mergeApplicationWithCachedDetail = (app: JobApplication): JobApplication => {
  if (!app?.id) return app;
  const cachedDetail = apiService.getCachedApplicationDetail(app.id);
  return cachedDetail ? { ...app, ...cachedDetail } : app;
};

const needsDetailHydration = (app: JobApplication): boolean => {
  if (app.id && apiService.getCachedApplicationDetail(app.id)) {
    return false;
  }
  const hasDossier = Boolean(app.skillsDossierText?.trim());
  const hasNotes = Boolean(app.notes?.trim());
  const hasStepsWithNotes = Boolean(
    app.interviewSteps &&
      app.interviewSteps.length > 0 &&
      app.interviewSteps.some((s) => typeof s.notes === 'string' && s.notes.trim().length > 0)
  );
  const hasIncompleteSteps = Boolean(
    app.interviewSteps && app.interviewSteps.some((s) => s.notes === undefined)
  );

  return (!hasDossier && !hasNotes && !hasStepsWithNotes) || hasIncompleteSteps;
};

/**
 * Synchronously resolves a matching `JobApplication` for `targetJobDescription` from in-memory caches
 * and local storage: checks `selectedApplication`, then `apiService` summary/detail caches, and finally
 * `localStorage.getItem('ats_applications_tracker')`.
 */
export const findCachedMatchingApplication = (
  targetJobDescription: string,
  selectedApplication?: JobApplication | null
): JobApplication | null => {
  if (!normalizeMatchText(targetJobDescription)) {
    return null;
  }

  if (selectedApplication) {
    const mergedSelected = mergeApplicationWithCachedDetail(selectedApplication);
    const matchedSelected = matchJobDescriptionToApplication(targetJobDescription, [mergedSelected]);
    if (matchedSelected) {
      return matchedSelected;
    }
  }

  const cachedSummaries = apiService.getCachedApplicationsSummary();
  if (cachedSummaries && cachedSummaries.length > 0) {
    const mergedCached = cachedSummaries.map(mergeApplicationWithCachedDetail);
    const matchedCached = matchJobDescriptionToApplication(targetJobDescription, mergedCached);
    if (matchedCached) {
      return matchedCached;
    }
  }

  const localApps = readLocalStorageApplications();
  if (localApps.length > 0) {
    return matchJobDescriptionToApplication(targetJobDescription, localApps);
  }

  return null;
};

/**
 * Asynchronously resolves the richest matching `JobApplication` for `targetJobDescription` across
 * `selectedApplication`, in-memory Cloud caches, Cloud summary/detail endpoints (`fetchApplicationsSummary`
 * and `fetchApplicationById` when `skillsDossierText` / `notes` / `interviewSteps` are missing), and
 * `localStorage` fallback. Never throws on network or storage failures.
 */
export const resolveMatchingApplicationForJob = async (
  targetJobDescription: string,
  options: ResolveMatchingApplicationOptions = {}
): Promise<JobApplication | null> => {
  const normTarget = normalizeMatchText(targetJobDescription);
  if (!normTarget) {
    return null;
  }

  const isCloudConnected = options.isCloudConnected ?? apiService.isLoggedIn();

  const hydrateIfNeeded = async (app: JobApplication): Promise<JobApplication> => {
    const merged = mergeApplicationWithCachedDetail(app);
    if (!isCloudConnected || !merged.id || !needsDetailHydration(merged)) {
      return merged;
    }
    try {
      const full = await apiService.fetchApplicationById(merged.id);
      return full ? { ...merged, ...full } : merged;
    } catch {
      return merged;
    }
  };

  const probeUnhydratedSummaries = async (
    summaries: JobApplication[]
  ): Promise<JobApplication | null> => {
    const unhydratedCandidates = summaries.filter((app) => {
      if (app.jobDescription) return false;
      const normCompany = normalizeMatchText(app.companyName);
      const normRole = normalizeMatchText(app.roleTitle);
      return Boolean(
        (normCompany && normTarget.includes(normCompany)) ||
          (normRole && normTarget.includes(normRole))
      );
    });
    if (unhydratedCandidates.length === 0) {
      return null;
    }
    const hydratedList: JobApplication[] = [];
    for (const candidate of unhydratedCandidates.slice(0, 5)) {
      if (!candidate.id) continue;
      try {
        const full = await apiService.fetchApplicationById(candidate.id);
        if (full) hydratedList.push(full);
      } catch {
        // Ignore individual fetch failure and continue
      }
    }
    return matchJobDescriptionToApplication(targetJobDescription, hydratedList);
  };

  try {
    // 1. Check selectedApplication if it matches the target JD
    if (options.selectedApplication) {
      const mergedSelected = mergeApplicationWithCachedDetail(options.selectedApplication);
      const matchedSelected = matchJobDescriptionToApplication(targetJobDescription, [mergedSelected]);
      if (matchedSelected) {
        return await hydrateIfNeeded(matchedSelected);
      }
    }

    // 2. Check existing in-memory Cloud summary + detail caches
    const cachedSummaries = apiService.getCachedApplicationsSummary();
    if (cachedSummaries && cachedSummaries.length > 0) {
      const mergedCached = cachedSummaries.map(mergeApplicationWithCachedDetail);
      const matchedCached = matchJobDescriptionToApplication(targetJobDescription, mergedCached);
      if (matchedCached) {
        return await hydrateIfNeeded(matchedCached);
      }
      if (isCloudConnected) {
        const probedCached = await probeUnhydratedSummaries(mergedCached);
        if (probedCached) {
          return probedCached;
        }
      }
    }

    // 3. If Cloud connected and summary cache is empty, fetch summaries and hydrate matched detail
    if (isCloudConnected && (!cachedSummaries || cachedSummaries.length === 0)) {
      const fetchedSummaries = await apiService.fetchApplicationsSummary();
      if (Array.isArray(fetchedSummaries) && fetchedSummaries.length > 0) {
        const mergedFetched = fetchedSummaries.map(mergeApplicationWithCachedDetail);
        const directMatch = matchJobDescriptionToApplication(targetJobDescription, mergedFetched);
        if (directMatch) {
          return await hydrateIfNeeded(directMatch);
        }
        const probedFetched = await probeUnhydratedSummaries(mergedFetched);
        if (probedFetched) {
          return probedFetched;
        }
      }
    }
  } catch {
    // Fall back gracefully to localStorage below
  }

  // 4. Fallback to localStorage tracker entries
  const localApps = readLocalStorageApplications();
  if (localApps.length > 0) {
    return matchJobDescriptionToApplication(targetJobDescription, localApps);
  }

  return null;
};
