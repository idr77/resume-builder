// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PublicShareError,
  buildShareUrl,
  extractShareTokenFromSearch,
  formatShareExpiry,
  isShareExpired,
  isValidShareToken,
  resolvePublicShareLanguage,
} from '../publicShare';
import { apiService } from '../apiService';
import { BillingApiError } from '../../types/billing';

const VALID_TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';

describe('publicShare helpers', () => {
  it('builds a clean share URL from origin + pathname, dropping existing query and hash', () => {
    expect(buildShareUrl(VALID_TOKEN, 'https://app.example.com/resume-builder/?billing=success#top')).toBe(
      `https://app.example.com/resume-builder/?share=${VALID_TOKEN}`
    );
    expect(buildShareUrl(VALID_TOKEN, 'https://app.example.com/')).toBe(
      `https://app.example.com/?share=${VALID_TOKEN}`
    );
  });

  it('encodes the token in the built URL', () => {
    expect(buildShareUrl('abc def', 'https://x.test/')).toBe('https://x.test/?share=abc%20def');
  });

  it('extracts the raw ?share= value only when present', () => {
    expect(extractShareTokenFromSearch(`?share=${VALID_TOKEN}`)).toBe(VALID_TOKEN);
    expect(extractShareTokenFromSearch(`?foo=1&share=${VALID_TOKEN}&bar=2`)).toBe(VALID_TOKEN);
    expect(extractShareTokenFromSearch('?billing=success')).toBeNull();
    expect(extractShareTokenFromSearch('?share=')).toBe('');
    expect(extractShareTokenFromSearch('')).toBeNull();
  });

  it('validates URL-safe token format', () => {
    expect(isValidShareToken(VALID_TOKEN)).toBe(true);
    expect(isValidShareToken('a'.repeat(32))).toBe(true);
    expect(isValidShareToken(null)).toBe(false);
    expect(isValidShareToken(undefined)).toBe(false);
    expect(isValidShareToken('')).toBe(false);
    expect(isValidShareToken('too-short')).toBe(false);
    expect(isValidShareToken('a'.repeat(43) + '/')).toBe(false);
    expect(isValidShareToken('a'.repeat(43) + '!')).toBe(false);
  });

  it('detects expiry dates', () => {
    const now = new Date('2026-12-18T10:00:00Z');
    expect(isShareExpired(null, now)).toBe(false);
    expect(isShareExpired(undefined, now)).toBe(false);
    expect(isShareExpired('not-a-date', now)).toBe(false);
    expect(isShareExpired('2026-12-17T10:00:00Z', now)).toBe(true);
    expect(isShareExpired('2026-12-18T10:00:00Z', now)).toBe(true);
    expect(isShareExpired('2026-12-19T10:00:00Z', now)).toBe(false);
  });

  it('formats expiry labels in FR and EN', () => {
    const now = new Date('2026-12-18T10:00:00Z');
    expect(formatShareExpiry(null, 'en', now)).toBe('Never expires');
    expect(formatShareExpiry(null, 'fr', now)).toBe('N’expire jamais');
    expect(formatShareExpiry('2026-12-17T10:00:00Z', 'en', now)).toBe('Expired');
    expect(formatShareExpiry('2026-12-17T10:00:00Z', 'fr', now)).toBe('Expiré');
    expect(formatShareExpiry('2026-12-25T10:00:00Z', 'en', now)).toMatch(/^Expires on Dec 25, 2026$/);
    expect(formatShareExpiry('2026-12-25T10:00:00Z', 'fr', now)).toMatch(/^Expire le .*2026$/);
  });

  it('resolves the page language from the resume then the browser', () => {
    expect(resolvePublicShareLanguage('fr', 'en-US')).toBe('fr');
    expect(resolvePublicShareLanguage('en', 'fr-FR')).toBe('en');
    expect(resolvePublicShareLanguage('DE', 'fr-FR')).toBe('fr');
    expect(resolvePublicShareLanguage(null, 'fr-CA')).toBe('fr');
    expect(resolvePublicShareLanguage(undefined, 'de-DE')).toBe('en');
    expect(resolvePublicShareLanguage(null, null)).toBe('en');
  });
});

describe('apiService public share methods', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  it('fetchPublicResume calls the public endpoint without Authorization or cookies', async () => {
    localStorage.setItem('ats_backend_jwt', 'secret-jwt');
    fetchMock.mockResolvedValue(
      jsonResponse({
        name: 'CV Public',
        language: 'fr',
        resumeData: { language: 'fr', personalInfo: { fullName: 'Ada Lovelace' } },
        expiresAt: null,
        updatedAt: '2026-12-18T10:00:00Z',
      })
    );

    const data = await apiService.fetchPublicResume(VALID_TOKEN);
    expect(data.name).toBe('CV Public');
    expect(data.resumeData.personalInfo.fullName).toBe('Ada Lovelace');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain(`/public/shared-resumes/${VALID_TOKEN}`);
    const headers = new Headers((init as RequestInit).headers);
    expect(headers.get('Authorization')).toBeNull();
    expect((init as RequestInit).credentials).toBe('omit');
  });

  it('fetchPublicResume maps 404 and 410 to a SHARE_NOT_FOUND PublicShareError', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: 'Ce lien de partage est introuvable ou n’est plus actif.' }, 404)
    );
    await expect(apiService.fetchPublicResume(VALID_TOKEN)).rejects.toMatchObject({
      name: 'PublicShareError',
      status: 404,
      code: 'SHARE_NOT_FOUND',
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Gone' }, 410));
    const err = await apiService.fetchPublicResume(VALID_TOKEN).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PublicShareError);
    expect((err as PublicShareError).status).toBe(410);
    expect((err as PublicShareError).code).toBe('SHARE_NOT_FOUND');
  });

  it('fetchPublicResume maps network failures to SHARE_NETWORK_ERROR', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(apiService.fetchPublicResume(VALID_TOKEN)).rejects.toMatchObject({
      code: 'SHARE_NETWORK_ERROR',
      status: 0,
    });
  });

  it('createShareLink posts versionId + expiry and returns the clear token once', async () => {
    localStorage.setItem('ats_backend_jwt', 'secret-jwt');
    fetchMock.mockResolvedValue(
      jsonResponse({
        id: 'link-1',
        token: VALID_TOKEN,
        url: `https://app.example.com/?share=${VALID_TOKEN}`,
        expiresAt: '2026-12-25T10:00:00Z',
        createdAt: '2026-12-18T10:00:00Z',
      })
    );

    const created = await apiService.createShareLink('version-42', 7);
    expect(created.token).toBe(VALID_TOKEN);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/resumes/share-links');
    expect((init as RequestInit).method).toBe('POST');
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      resumeVersionId: 'version-42',
      expiresInDays: 7,
    });
    const headers = new Headers((init as RequestInit).headers);
    expect(headers.get('Authorization')).toBe('Bearer secret-jwt');
  });

  it('createShareLink omits expiresInDays for a never-expiring link', async () => {
    localStorage.setItem('ats_backend_jwt', 'secret-jwt');
    fetchMock.mockResolvedValue(
      jsonResponse({ id: 'link-2', token: VALID_TOKEN, url: 'u', expiresAt: null, createdAt: 'c' })
    );
    await apiService.createShareLink('version-42', null);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ resumeVersionId: 'version-42' });
  });

  it('createShareLink throws BillingApiError on FEATURE_REQUIRES_PRO', async () => {
    localStorage.setItem('ats_backend_jwt', 'secret-jwt');
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: "Le partage public d'une version de CV est réservé au plan Pro.",
          code: 'FEATURE_REQUIRES_PRO',
          feature: 'public_share',
        },
        403
      )
    );
    const err = await apiService.createShareLink('version-42', 7).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BillingApiError);
    expect((err as BillingApiError).code).toBe('FEATURE_REQUIRES_PRO');
    expect((err as BillingApiError).feature).toBe('public_share');
  });

  it('listShareLinks and revokeShareLink target the authenticated endpoints', async () => {
    localStorage.setItem('ats_backend_jwt', 'secret-jwt');
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          id: 'link-1',
          resumeVersionId: 'v1',
          versionName: 'CV Pro',
          createdAt: '2026-12-18T10:00:00Z',
          expiresAt: null,
          viewCount: 5,
          lastViewedAt: null,
        },
      ])
    );
    const links = await apiService.listShareLinks();
    expect(links).toHaveLength(1);
    expect(links[0].versionName).toBe('CV Pro');
    expect(links[0].viewCount).toBe(5);

    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true }));
    const revoked = await apiService.revokeShareLink('link-1');
    expect(revoked).toBe(true);
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toContain('/resumes/share-links/link-1');
    expect((init as RequestInit).method).toBe('DELETE');
  });
});
