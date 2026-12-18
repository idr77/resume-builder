import type { Language, ResumeData } from '../types/resume';
import { getTranslation } from '../i18n/translations';

/** Public share link metadata returned by `GET /api/resumes/share-links`. */
export interface ShareLink {
  id: string;
  resumeVersionId: string | null;
  versionName: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  viewCount: number;
  lastViewedAt: string | null;
}

/** Response of `POST /api/resumes/share-links` — the clear token is only returned once. */
export interface CreatedShareLink {
  id: string;
  token: string;
  url: string;
  expiresAt: string | null;
  createdAt: string;
}

/** Read-only payload returned by the public endpoint. */
export interface PublicSharedResume {
  name: string;
  language: string;
  resumeData: ResumeData;
  expiresAt: string | null;
  updatedAt: string;
}

/** Error thrown by `apiService.fetchPublicResume` (status 404/410 = link unavailable). */
export class PublicShareError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'PublicShareError';
    this.status = status;
    this.code = code;
  }
}

/** URL-safe tokens are 43 chars (32 random bytes, base64url without padding). */
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

export function isValidShareToken(token: string | null | undefined): token is string {
  return typeof token === 'string' && SHARE_TOKEN_PATTERN.test(token);
}

/**
 * Returns the raw `?share=` query value when present, or `null` when the URL is a normal app URL.
 * An empty string is returned when the parameter exists but has no value (shown as an error page).
 */
export function extractShareTokenFromSearch(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  if (!params.has('share')) return null;
  return params.get('share') ?? '';
}

/**
 * Builds the public share URL (origin + pathname + `?share=<token>`), dropping any
 * existing query string or hash so the link always points to a clean public page.
 */
export function buildShareUrl(token: string, baseUrl?: string): string {
  const fallbackBase =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'http://localhost:5173/';
  const rawBase = baseUrl && baseUrl.trim() ? baseUrl.trim() : fallbackBase;
  const base = rawBase.replace(/[?#].*$/, '');
  return `${base}?share=${encodeURIComponent(token)}`;
}

export function isShareExpired(expiresAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!expiresAt) return false;
  const timestamp = Date.parse(expiresAt);
  if (Number.isNaN(timestamp)) return false;
  return timestamp <= now.getTime();
}

export function formatShareDate(iso: string | null | undefined, language: Language): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Translated expiry label for a share link: "Never expires", "Expires on ..." or "Expired".
 */
export function formatShareExpiry(
  expiresAt: string | null | undefined,
  language: Language,
  now: Date = new Date()
): string {
  const t = getTranslation(language).publicShare;
  if (!expiresAt) return t.neverExpires;
  if (isShareExpired(expiresAt, now)) return t.expired;
  return t.expiresOn.replace('{date}', formatShareDate(expiresAt, language));
}

/**
 * Picks the UI language for the public page: the shared resume language when supported,
 * otherwise the browser language (FR when it starts with `fr`, EN otherwise).
 */
export function resolvePublicShareLanguage(
  resumeLanguage?: string | null,
  browserLanguage?: string | null
): Language {
  const normalizedResume = (resumeLanguage ?? '').trim().toLowerCase();
  if (normalizedResume === 'fr' || normalizedResume === 'en') {
    return normalizedResume;
  }
  const normalizedBrowser = (browserLanguage ?? '').trim().toLowerCase();
  if (normalizedBrowser.startsWith('fr')) return 'fr';
  return 'en';
}
