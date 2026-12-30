import type { ResumeData } from '../types/resume';
import type { CareerTrackingData, JobApplication } from '../types/tracker';
import type { ContactRecord } from './contactCrm';
import type { SimulatorSession } from './interviewSimulator';
import type { MessageTemplate } from './messageLibrary';
import type { WishlistOffer } from './wishlist';
import {
  getLlmApiKey,
  getLlmModel,
  getSelectedLlmProvider,
  normalizeLlmProvider,
} from './llmApiService';
import {
  BillingApiError,
  isEntitlementErrorCode,
  type AdminFreemiumSettings,
  type AdminUsageSummary,
  type AdminUserRow,
  type AdminUserUsageRow,
  type BillingCycle,
  type EntitlementsResponse,
} from '../types/billing';
import { mapExtractedJobOffer, type ExtractedJobOffer } from './jobOfferImport';
import {
  PublicShareError,
  type CreatedShareLink,
  type PublicSharedResume,
  type ShareLink,
} from './publicShare';

const getDefaultApiBaseUrl = (): string => {
  if (typeof window !== 'undefined') {
    if (window.location.pathname.startsWith('/resume-builder')) {
      return '/resume-builder/api';
    }
    if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      return '/api';
    }
  }
  return 'http://localhost:8080/api';
};

const API_BASE_URL = import.meta.env.VITE_API_URL || getDefaultApiBaseUrl();

export interface SavedVersion {
  id: string;
  name: string;
  /** ISO-8601 timestamp returned by the cloud API (legacy/local records may store a display date). */
  updatedAt: string;
  /** Alias ISO-8601 timestamp for reliable merging (returned by recent backends). */
  updatedAtIso?: string;
  /** Monotonic revision for optimistic concurrency (starts at 1). */
  revision?: number;
  data: ResumeData;
  isLocked?: boolean;
}

/** Thrown when POST /resumes/versions detects a stale baseRevision (HTTP 409). */
export class VersionConflictError extends Error {
  readonly code = 'VERSION_CONFLICT';
  readonly server: SavedVersion;
  readonly status = 409;

  constructor(message: string, server: SavedVersion) {
    super(message);
    this.name = 'VersionConflictError';
    this.server = server;
  }
}

export interface ToolkitCloudSnapshot {
  wishlistOffers: WishlistOffer[];
  contacts: ContactRecord[];
  messageTemplatesFr: MessageTemplate[];
  messageTemplatesEn: MessageTemplate[];
  interviewSimulatorSessions: Record<string, SimulatorSession>;
}

const normalizeToolkitSnapshot = (data: unknown): ToolkitCloudSnapshot => {
  const record =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  const sessions = record.interviewSimulatorSessions;
  return {
    wishlistOffers: Array.isArray(record.wishlistOffers)
      ? (record.wishlistOffers as WishlistOffer[])
      : [],
    contacts: Array.isArray(record.contacts) ? (record.contacts as ContactRecord[]) : [],
    messageTemplatesFr: Array.isArray(record.messageTemplatesFr)
      ? (record.messageTemplatesFr as MessageTemplate[])
      : [],
    messageTemplatesEn: Array.isArray(record.messageTemplatesEn)
      ? (record.messageTemplatesEn as MessageTemplate[])
      : [],
    interviewSimulatorSessions:
      sessions && typeof sessions === 'object' && !Array.isArray(sessions)
        ? (sessions as Record<string, SimulatorSession>)
        : {},
  };
};

/** Réponse JSON permissive des endpoints API (les champs connus sont typés, le reste reste `unknown`). */
interface ApiPayload {
  [key: string]: unknown;
  error?: string;
  token: string;
  email: string;
  role?: string;
  code?: string;
  feature?: string;
  limit?: number;
  server?: unknown;
  response: string;
}

class ApiService {
  private applicationsSummaryCache: JobApplication[] | null = null;
  private applicationDetailCache = new Map<string, JobApplication>();
  private serverFreemiumEnabled = false;
  private serverStripeConfigured = false;
  private toolkitCloudSyncLocked = false;

  private refreshPromise: Promise<boolean> | null = null;

  private getHeaders(): HeadersInit {
    const token = localStorage.getItem('ats_backend_jwt');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  private dispatchAuthChanged() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ats_auth_changed'));
    }
  }

  /**
   * Clears the local session (access token + profile hints) without calling the server.
   * Notifies the UI so it can fall back to the Cloud login screen.
   */
  private clearSession() {
    this.invalidateApplicationCaches();
    this.toolkitCloudSyncLocked = false;
    localStorage.removeItem('ats_backend_jwt');
    localStorage.removeItem('ats_backend_email');
    localStorage.removeItem('ats_backend_role');
    this.dispatchAuthChanged();
  }

  private async performRefresh(): Promise<boolean> {
    try {
      const response = await this.apiFetch(`/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) return false;
      const data = await this.parseJsonSafe(response);
      if (!data?.token) return false;
      localStorage.setItem('ats_backend_jwt', data.token);
      if (data.email) localStorage.setItem('ats_backend_email', data.email);
      if (data.role) localStorage.setItem('ats_backend_role', data.role);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Single-flight silent refresh using the HttpOnly refresh cookie.
   * Concurrent 401 responses share the same in-flight refresh request.
   */
  private async tryRefreshSession(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = this.performRefresh().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  /**
   * Restores the Cloud session from the HttpOnly refresh cookie (silent refresh at startup).
   * Preserves the local/offline mode: returns false when no valid cookie is present.
   */
  async restoreSession(): Promise<boolean> {
    if (this.isLoggedIn()) return true;
    const restored = await this.tryRefreshSession();
    if (restored) this.dispatchAuthChanged();
    return restored;
  }

  /**
   * Performs an API call with credentials included. On 401 (for non-auth endpoints),
   * tries a single silent refresh then replays the request once. If refresh fails,
   * the local session is purged so the UI returns to the login screen.
   */
  private async apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
    const requestInit: RequestInit = { ...init, credentials: 'include' };
    const response = await fetch(url, requestInit);
    if (response.status !== 401 || path.startsWith('/auth/')) {
      return response;
    }

    const refreshed = await this.tryRefreshSession();
    if (!refreshed) {
      this.clearSession();
      return response;
    }

    const retryHeaders = new Headers(init.headers ?? undefined);
    const token = localStorage.getItem('ats_backend_jwt');
    if (token) {
      retryHeaders.set('Authorization', `Bearer ${token}`);
    } else {
      retryHeaders.delete('Authorization');
    }
    const retryResponse = await fetch(url, { ...requestInit, headers: retryHeaders });
    if (retryResponse.status === 401) {
      this.clearSession();
    }
    return retryResponse;
  }

  // Fast connection check (strictly validates JSON status=UP to avoid SPA HTML rewrite false positives)
  async checkHealth(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 1500); // 1.5s timeout for fast response

      const response = await this.apiFetch(`/health`, {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(id);
      if (!response.ok) return false;

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return false;

      const body = await response.json();
      const isUp = body?.status === 'UP';
      this.serverFreemiumEnabled = Boolean(isUp && body?.freemiumEnabled === true);
      this.serverStripeConfigured = Boolean(isUp && body?.stripeConfigured === true);
      return isUp;
    } catch {
      this.serverFreemiumEnabled = false;
      this.serverStripeConfigured = false;
      return false;
    }
  }

  isServerFreemiumEnabled(): boolean {
    return this.serverFreemiumEnabled;
  }

  isServerStripeConfigured(): boolean {
    return this.serverStripeConfigured;
  }

  private async parseJsonSafe(response: Response): Promise<ApiPayload> {
    const text = await response.text();
    if (!text) return {} as ApiPayload;
    try {
      return JSON.parse(text) as ApiPayload;
    } catch {
      return { error: text } as ApiPayload;
    }
  }

  private handleAuthFailure(response: Response, errorCode?: string) {
    if (response.status === 401 || (response.status === 403 && !isEntitlementErrorCode(errorCode))) {
      this.clearSession();
    }
  }

  // Auth Methods
  async login(email: string, password: string): Promise<ApiPayload> {
    const response = await this.apiFetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || `Identifiants invalides (HTTP ${response.status})`);
    }
    localStorage.setItem('ats_backend_jwt', data.token);
    localStorage.setItem('ats_backend_email', data.email);
    if (data.role) localStorage.setItem('ats_backend_role', data.role);
    this.toolkitCloudSyncLocked = false;
    this.dispatchAuthChanged();
    return data;
  }

  async signup(email: string, password: string): Promise<ApiPayload> {
    const response = await this.apiFetch('/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || `Erreur lors de l'inscription (HTTP ${response.status})`);
    }
    localStorage.setItem('ats_backend_jwt', data.token);
    localStorage.setItem('ats_backend_email', data.email);
    if (data.role) localStorage.setItem('ats_backend_role', data.role);
    this.toolkitCloudSyncLocked = false;
    this.dispatchAuthChanged();
    return data;
  }

  async logout(): Promise<void> {
    try {
      await this.apiFetch(`/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
    } catch {
      // Server unreachable: still clear the local session below.
    }
    this.clearSession();
  }

  invalidateApplicationCaches() {
    this.applicationsSummaryCache = null;
    this.applicationDetailCache.clear();
  }

  getCachedApplicationsSummary(): JobApplication[] | null {
    return this.applicationsSummaryCache;
  }

  setCachedApplicationsSummary(apps: JobApplication[]): void {
    this.applicationsSummaryCache = apps;
  }

  getCachedApplicationDetail(id: string): JobApplication | null {
    return this.applicationDetailCache.get(id) ?? null;
  }

  setCachedApplicationDetail(app: JobApplication): void {
    if (app?.id) {
      this.applicationDetailCache.set(app.id, app);
    }
    if (this.applicationsSummaryCache) {
      const idx = this.applicationsSummaryCache.findIndex((a) => a.id === app.id);
      if (idx !== -1) {
        this.applicationsSummaryCache = this.applicationsSummaryCache.map((a) =>
          a.id === app.id ? { ...a, ...app } : a
        );
      }
    }
  }

  async requestPasswordReset(email: string, language: 'fr' | 'en' = 'fr'): Promise<{ message: string }> {
    const response = await this.apiFetch(`/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, language }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || `Impossible d'envoyer la demande (HTTP ${response.status})`);
    }
    return data as unknown as { message: string };
  }

  async validateResetToken(token: string): Promise<{ valid: boolean; error?: string }> {
    const response = await this.apiFetch(`/auth/reset-password/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const data = await this.parseJsonSafe(response);
    return {
      valid: response.ok && data?.valid === true,
      error: data?.error,
    };
  }

  async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
    const response = await this.apiFetch(`/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || `Impossible de réinitialiser le mot de passe (HTTP ${response.status})`);
    }
    return data as unknown as { message: string };
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem('ats_backend_jwt');
  }

  getEmail(): string {
    return localStorage.getItem('ats_backend_email') || '';
  }

  // Resume Versions Cloud CRUD
  async fetchVersions(): Promise<SavedVersion[]> {
    const response = await this.apiFetch(`/resumes/versions`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      this.handleAuthFailure(response);
      throw new Error('Impossible de charger les versions');
    }
    return response.json();
  }

  async saveVersion(
    versionName: string,
    resumeData: ResumeData,
    isLocked?: boolean,
    options?: { baseRevision?: number }
  ): Promise<SavedVersion> {
    const body: Record<string, unknown> = { versionName, resumeData, isLocked };
    if (options?.baseRevision !== undefined) {
      body.baseRevision = options.baseRevision;
    }
    const response = await this.apiFetch(`/resumes/versions`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const data = await this.parseJsonSafe(response);
      this.handleAuthFailure(response, data.code);
      if (response.status === 409 && data.code === 'VERSION_CONFLICT') {
        if (data.server && typeof data.server === 'object') {
          throw new VersionConflictError(
            data.error || 'Conflit de version détecté.',
            data.server as SavedVersion
          );
        }
        throw new VersionConflictError(data.error || 'Conflit de version détecté.', {
          id: '',
          name: versionName,
          updatedAt: new Date().toISOString(),
          updatedAtIso: new Date().toISOString(),
          data: resumeData,
        });
      }
      if (isEntitlementErrorCode(data.code)) {
        throw new BillingApiError(
          data.error || 'Limite de versions atteinte',
          response.status,
          data.code,
          data.feature,
          data.limit
        );
      }
      throw new Error(data.error || 'Impossible de sauvegarder la version');
    }
    return response.json();
  }

  async deleteVersion(id: string): Promise<boolean> {
    const response = await this.apiFetch(`/resumes/versions/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!response.ok) this.handleAuthFailure(response);
    return response.ok;
  }

  async syncVersions(localVersions: unknown[]): Promise<boolean> {
    const response = await this.apiFetch(`/resumes/sync`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(localVersions),
    });
    if (!response.ok) this.handleAuthFailure(response);
    return response.ok;
  }

  // Public resume share links (lot 15, Pro)
  async createShareLink(
    resumeVersionId: string,
    expiresInDays?: number | null
  ): Promise<CreatedShareLink> {
    const payload: Record<string, unknown> = { resumeVersionId };
    if (expiresInDays !== undefined && expiresInDays !== null) {
      payload.expiresInDays = expiresInDays;
    }
    const response = await this.apiFetch(`/resumes/share-links`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      if (isEntitlementErrorCode(data.code)) {
        throw new BillingApiError(
          data.error || 'Le partage public est réservé au plan Pro.',
          response.status,
          data.code,
          data.feature,
          data.limit
        );
      }
      throw new Error(data.error || 'Impossible de générer le lien de partage');
    }
    return data as unknown as CreatedShareLink;
  }

  async listShareLinks(): Promise<ShareLink[]> {
    const response = await this.apiFetch(`/resumes/share-links`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, (data as { code?: string }).code);
      throw new Error(data.error || 'Impossible de charger les liens de partage');
    }
    return Array.isArray(data) ? (data as unknown as ShareLink[]) : [];
  }

  async revokeShareLink(id: string): Promise<boolean> {
    const response = await this.apiFetch(`/resumes/share-links/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!response.ok) this.handleAuthFailure(response);
    return response.ok;
  }

  /**
   * Fetches a publicly shared resume by its clear token.
   * Deliberately bypasses `apiFetch`: no Authorization header, no refresh cookie, no auth side effects.
   * A 404/410 is surfaced as `PublicShareError` with code `SHARE_NOT_FOUND`.
   */
  async fetchPublicResume(token: string): Promise<PublicSharedResume> {
    const url = `${API_BASE_URL}/public/shared-resumes/${encodeURIComponent(token)}`;
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'omit',
      });
    } catch {
      throw new PublicShareError(
        'Impossible de contacter le serveur.',
        0,
        'SHARE_NETWORK_ERROR'
      );
    }
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      const notFound = response.status === 404 || response.status === 410;
      throw new PublicShareError(
        data.error ||
          (notFound
            ? 'Ce lien de partage est introuvable ou n’est plus actif.'
            : `Impossible de charger le CV partagé (HTTP ${response.status})`),
        response.status,
        notFound ? 'SHARE_NOT_FOUND' : 'SHARE_ERROR'
      );
    }
    return data as unknown as PublicSharedResume;
  }

  // Job Applications Cloud CRUD
  async fetchApplications(): Promise<JobApplication[]> {
    const response = await this.apiFetch(`/applications`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      this.handleAuthFailure(response);
      throw new Error('Impossible de charger les candidatures');
    }
    const apps: JobApplication[] = await response.json();
    this.applicationsSummaryCache = apps;
    for (const app of apps) {
      this.applicationDetailCache.set(app.id, app);
    }
    return apps;
  }

  async fetchApplicationsSummary(): Promise<JobApplication[]> {
    const response = await this.apiFetch(`/applications?summary=true`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      this.handleAuthFailure(response);
      throw new Error('Impossible de charger les candidatures');
    }
    const summaries: JobApplication[] = await response.json();
    this.applicationsSummaryCache = summaries;
    return summaries;
  }

  async fetchApplicationById(id: string): Promise<JobApplication> {
    const response = await this.apiFetch(`/applications/${encodeURIComponent(id)}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      this.handleAuthFailure(response);
      throw new Error('Impossible de charger le détail de la candidature');
    }
    const fullApp: JobApplication = await response.json();
    this.setCachedApplicationDetail(fullApp);
    return fullApp;
  }

  async saveApplication(app: JobApplication): Promise<JobApplication> {
    const response = await this.apiFetch(`/applications`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(app),
    });
    if (!response.ok) {
      const data = await this.parseJsonSafe(response);
      this.handleAuthFailure(response, data.code);
      if (isEntitlementErrorCode(data.code)) {
        throw new BillingApiError(
          data.error || 'Limite de candidatures atteinte',
          response.status,
          data.code,
          data.feature,
          data.limit
        );
      }
      throw new Error(data.error || 'Impossible d\'enregistrer la candidature');
    }
    const saved: JobApplication = await response.json();
    this.setCachedApplicationDetail(saved);
    return saved;
  }

  // Standalone (general) career tracking profile — stored per user in the cloud
  async getCareerTrackingProfile(): Promise<CareerTrackingData | null> {
    const response = await this.apiFetch(`/career-tracking`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    if (!response.ok) return null;
    const data = await this.parseJsonSafe(response);
    if (!data || typeof data !== 'object' || !('careerTracking' in data)) {
      return null;
    }
    return ((data as unknown as { careerTracking?: CareerTrackingData }).careerTracking ?? null) as
      | CareerTrackingData
      | null;
  }

  async saveCareerTrackingProfile(careerTracking: CareerTrackingData): Promise<boolean> {
    const response = await this.apiFetch(`/career-tracking`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify({ careerTracking }),
    });
    if (!response.ok) {
      this.handleAuthFailure(response);
      throw new Error('Impossible d\'enregistrer le suivi de carrière');
    }
    return true;
  }

  async deleteApplication(id: string): Promise<boolean> {
    const response = await this.apiFetch(`/applications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!response.ok) this.handleAuthFailure(response);
    if (response.ok) {
      this.applicationDetailCache.delete(id);
      if (this.applicationsSummaryCache) {
        this.applicationsSummaryCache = this.applicationsSummaryCache.filter((a) => a.id !== id);
      }
    }
    return response.ok;
  }

  async syncApplications(localApps: JobApplication[]): Promise<boolean> {
    const response = await this.apiFetch(`/applications/sync`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(localApps),
    });
    if (!response.ok) this.handleAuthFailure(response);
    return response.ok;
  }

  // EPIC-F9 Toolkit Cloud Sync (US-F65) — Pro-gated on SaaS, graceful offline/403/5xx handling
  canUseToolkitCloudSync(): boolean {
    return !this.toolkitCloudSyncLocked;
  }

  private async handleToolkitLockedResponse(response: Response): Promise<boolean> {
    if (response.status !== 403) return false;
    const data = await this.parseJsonSafe(response);
    if (data.code === 'FEATURE_REQUIRES_PRO' && data.feature === 'toolkit_cloud_sync') {
      this.toolkitCloudSyncLocked = true;
      return true;
    }
    return false;
  }

  async fetchToolkitSnapshot(): Promise<ToolkitCloudSnapshot | null> {
    if (this.toolkitCloudSyncLocked) return null;
    try {
      const response = await this.apiFetch(`/toolkit`, {
        method: 'GET',
        headers: this.getHeaders(),
      });
      if (!response.ok) {
        await this.handleToolkitLockedResponse(response);
        return null;
      }
      const data = await this.parseJsonSafe(response);
      return normalizeToolkitSnapshot(data);
    } catch {
      return null;
    }
  }

  async syncToolkitSnapshot(snapshot: Partial<ToolkitCloudSnapshot>): Promise<boolean> {
    if (this.toolkitCloudSyncLocked) return false;
    try {
      const response = await this.apiFetch(`/toolkit`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(snapshot),
      });
      if (!response.ok) {
        await this.handleToolkitLockedResponse(response);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async saveWishlistOffersCloud(offers: WishlistOffer[]): Promise<boolean> {
    if (this.toolkitCloudSyncLocked) return false;
    try {
      const response = await this.apiFetch(`/toolkit/wishlist`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify({ offers }),
      });
      if (!response.ok) {
        await this.handleToolkitLockedResponse(response);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async saveContactsCloud(contacts: ContactRecord[]): Promise<boolean> {
    if (this.toolkitCloudSyncLocked) return false;
    try {
      const response = await this.apiFetch(`/toolkit/contacts`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify({ contacts }),
      });
      if (!response.ok) {
        await this.handleToolkitLockedResponse(response);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async saveMessageTemplatesCloud(
    language: 'fr' | 'en',
    templates: MessageTemplate[]
  ): Promise<boolean> {
    if (this.toolkitCloudSyncLocked) return false;
    try {
      const response = await this.apiFetch(`/toolkit/messages`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify({ language, templates }),
      });
      if (!response.ok) {
        await this.handleToolkitLockedResponse(response);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async saveInterviewSimulatorSessionsCloud(
    sessions: Record<string, SimulatorSession>
  ): Promise<boolean> {
    if (this.toolkitCloudSyncLocked) return false;
    try {
      const response = await this.apiFetch(`/toolkit/interview-simulator`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify({ sessions }),
      });
      if (!response.ok) {
        await this.handleToolkitLockedResponse(response);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  // Save Personal API Key to Backend Vault
  async saveApiKey(apiKey: string, provider = 'GEMINI'): Promise<boolean> {
    if (!apiKey.trim()) return false;
    const response = await this.apiFetch(`/llm/apikey`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ apiKey: apiKey.trim(), provider }),
    });
    return response.ok;
  }

  // Fetch available LLM models dynamically via backend (uses BYOK key or server key)
  async fetchLlmModels(
    provider: string
  ): Promise<Array<{ id: string; name?: string; description?: string }>> {
    const response = await this.apiFetch(`/llm/models?provider=${encodeURIComponent(provider)}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || 'Impossible de récupérer la liste des modèles');
    }
    return Array.isArray(data.models)
      ? (data.models as Array<{ id: string; name?: string; description?: string }>)
      : [];
  }

  // Billing & Entitlements
  async getEntitlements(): Promise<EntitlementsResponse> {
    const response = await this.apiFetch(`/billing/entitlements`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || 'Impossible de charger les droits du compte');
    }
    const entitlements = data as unknown as EntitlementsResponse;
    this.toolkitCloudSyncLocked = Boolean(
      entitlements.freemiumEnabled &&
        !entitlements.effectivePro &&
        !entitlements.features?.toolkit_cloud_sync
    );
    return entitlements;
  }

  async createCheckoutSession(billingCycle: BillingCycle): Promise<{ url: string }> {
    const response = await this.apiFetch(`/billing/checkout-session`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ billingCycle }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new BillingApiError(
        data.error || 'Impossible de démarrer le paiement Stripe',
        response.status,
        data.code || 'BILLING_ERROR'
      );
    }
    return data as unknown as { url: string };
  }

  async createPortalSession(): Promise<{ url: string }> {
    const response = await this.apiFetch(`/billing/portal-session`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new BillingApiError(
        data.error || 'Impossible d’ouvrir le portail de facturation',
        response.status,
        data.code || 'BILLING_ERROR'
      );
    }
    return data as unknown as { url: string };
  }

  // Admin Management
  async getAdminUsers(query = ''): Promise<AdminUserRow[]> {
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    const response = await this.apiFetch(`/admin/users${qs}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || 'Impossible de charger la liste des utilisateurs');
    }
    return data as unknown as AdminUserRow[];
  }

  async updateAdminUserPlan(
    userId: string,
    payload: { planTier?: 'FREE' | 'PRO'; tokenBalance?: number }
  ): Promise<ApiPayload> {
    const response = await this.apiFetch(`/admin/users/${encodeURIComponent(userId)}/plan`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || 'Impossible de modifier le plan de cet utilisateur');
    }
    return data;
  }

  async getAdminUsageSummary(): Promise<AdminUsageSummary> {
    const response = await this.apiFetch(`/admin/usage/summary`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || 'Impossible de charger le résumé d’utilisation IA');
    }
    return data as unknown as AdminUsageSummary;
  }

  /**
   * Journal d'usage IA par utilisateur : `GET /api/admin/usage/users?q=...&limit=...`.
   */
  async fetchAdminUserUsage(query = '', limit = 100): Promise<AdminUserUsageRow[]> {
    const params = new URLSearchParams();
    if (query.trim()) {
      params.set('q', query.trim());
    }
    if (Number.isFinite(limit) && limit > 0) {
      params.set('limit', String(Math.min(100, Math.round(limit))));
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    const response = await this.apiFetch(`/admin/usage/users${qs}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || 'Impossible de charger l’usage IA par utilisateur');
    }
    return data as unknown as AdminUserUsageRow[];
  }

  async getAdminSettings(): Promise<AdminFreemiumSettings> {
    const response = await this.apiFetch(`/admin/settings`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || 'Impossible de charger les réglages Freemium');
    }
    return data as unknown as AdminFreemiumSettings;
  }

  async updateAdminSettings(payload: Partial<AdminFreemiumSettings>): Promise<AdminFreemiumSettings> {
    const response = await this.apiFetch(`/admin/settings`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || 'Impossible de sauvegarder les réglages Freemium');
    }
    return data as unknown as AdminFreemiumSettings;
  }

  async resetAdminSettings(): Promise<AdminFreemiumSettings> {
    const response = await this.apiFetch(`/admin/settings/reset`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || 'Impossible de réinitialiser les réglages Freemium');
    }
    return data as unknown as AdminFreemiumSettings;
  }

  // Proxy LLM Service
  async proxyLlm(
    systemPrompt: string,
    userPrompt: string,
    provider?: string,
    model?: string,
    attachments?: Array<{ mimeType: string; data: string; name?: string }>,
    featureUsed?: string
  ): Promise<string> {
    const resolvedProvider = provider
      ? normalizeLlmProvider(provider)
      : getSelectedLlmProvider();
    const localApiKey = getLlmApiKey(resolvedProvider) || undefined;
    const selectedModel = model || getLlmModel(resolvedProvider);
    const payload: Record<string, unknown> = {
      systemPrompt,
      userPrompt,
      provider: resolvedProvider,
      apiKey: localApiKey,
      model: selectedModel,
    };
    if (featureUsed) {
      payload.featureUsed = featureUsed;
    }
    if (attachments && attachments.length > 0) {
      payload.attachments = attachments;
    }
    const response = await this.apiFetch(`/llm/proxy`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      if (isEntitlementErrorCode(data.code)) {
        throw new BillingApiError(
          data.error || 'Cette fonctionnalité nécessite ResumeBuilder Pro.',
          response.status,
          data.code,
          data.feature,
          data.limit
        );
      }
      throw new Error(data.error || 'L\'appel de l\'assistant IA a échoué');
    }
    return data.response;
  }

  async listChatSessions(): Promise<Array<{ id: string; title: string; createdAt: string; updatedAt: string }>> {
    const response = await this.apiFetch(`/chat/sessions`, {
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || 'Impossible de charger les conversations');
    }
    return Array.isArray(data) ? data : [];
  }

  async createChatSession(title?: string): Promise<{ id: string; title: string; createdAt: string; updatedAt: string }> {
    const response = await this.apiFetch(`/chat/sessions`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(title ? { title } : {}),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || 'Impossible de créer la conversation');
    }
    return data as unknown as { id: string; title: string; createdAt: string; updatedAt: string };
  }

  async getChatMessages(sessionId: string): Promise<Array<{ id: string; sessionId: string; role: 'user' | 'assistant'; content: string; createdAt: string }>> {
    const response = await this.apiFetch(`/chat/sessions/${sessionId}/messages`, {
      headers: this.getHeaders(),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || 'Impossible de charger les messages');
    }
    return Array.isArray(data) ? data : [];
  }

  async appendChatMessage(
    sessionId: string,
    role: 'user' | 'assistant',
    content: string
  ): Promise<{ id: string; sessionId: string; role: 'user' | 'assistant'; content: string; createdAt: string }> {
    const response = await this.apiFetch(`/chat/sessions/${sessionId}/messages`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ role, content }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || 'Impossible d\'enregistrer le message');
    }
    return data as unknown as { id: string; sessionId: string; role: 'user' | 'assistant'; content: string; createdAt: string };
  }

  async renameChatSession(sessionId: string, title: string): Promise<{ id: string; title: string; createdAt: string; updatedAt: string }> {
    const response = await this.apiFetch(`/chat/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ title }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || 'Impossible de renommer la conversation');
    }
    return data as unknown as { id: string; title: string; createdAt: string; updatedAt: string };
  }

  async deleteChatSession(sessionId: string): Promise<void> {
    const response = await this.apiFetch(`/chat/sessions/${sessionId}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const data = await this.parseJsonSafe(response);
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || 'Impossible de supprimer la conversation');
    }
  }

  // Account / RGPD
  async exportAccount(): Promise<Blob> {
    const response = await this.apiFetch(`/account/export`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const data = await this.parseJsonSafe(response);
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || `Impossible d'exporter les données du compte (HTTP ${response.status})`);
    }
    return response.blob();
  }

  async deleteAccount(password: string): Promise<{ message?: string }> {
    const response = await this.apiFetch(`/account`, {
      method: 'DELETE',
      headers: this.getHeaders(),
      body: JSON.stringify({ password }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(data.error || `Impossible de supprimer le compte (HTTP ${response.status})`);
    }
    this.clearSession();
    return data as unknown as { message?: string };
  }

  // Job Offer URL import (server-side fetch, Cloud mode)
  async extractJobOffer(url: string): Promise<ExtractedJobOffer> {
    const response = await this.apiFetch(`/jobs/extract`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ url }),
    });
    const data = await this.parseJsonSafe(response);
    if (!response.ok) {
      this.handleAuthFailure(response, data.code);
      throw new Error(
        data.error || `Impossible d'importer l'offre depuis cette URL (HTTP ${response.status})`
      );
    }
    return mapExtractedJobOffer(data, url);
  }
}

export const apiService = new ApiService();
