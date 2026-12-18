import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiService } from '../apiService';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
    headers: new Headers({ 'content-type': 'application/json' }),
  };
}

function fetchUrl(call: unknown[]): string {
  return String(call[0]);
}

function authChangeEventCount(dispatchEventMock: ReturnType<typeof vi.fn>): number {
  return dispatchEventMock.mock.calls.filter(([evt]) => (evt as Event)?.type === 'ats_auth_changed').length;
}

function fetchInit(call: unknown[]): RequestInit {
  return (call[1] ?? {}) as RequestInit;
}

describe('apiService session refresh & silent renewal', () => {
  let dispatchEvent: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    dispatchEvent = vi.fn();
    vi.stubGlobal('window', { dispatchEvent });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('retries the request once after a 401 using the rotated access token', async () => {
    localStorage.setItem('ats_backend_jwt', 'expired-jwt');
    localStorage.setItem('ats_backend_email', 'jane@example.com');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, { error: 'Unauthorized' }))
      .mockResolvedValueOnce(
        jsonResponse(200, { token: 'fresh-jwt', email: 'jane@example.com', role: 'ROLE_USER' })
      )
      .mockResolvedValueOnce(jsonResponse(200, [{ id: 'v1', name: 'Version Initiale' }]));

    vi.stubGlobal('fetch', fetchMock);

    const versions = await apiService.fetchVersions();

    expect(versions).toEqual([{ id: 'v1', name: 'Version Initiale' }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const [firstCall, refreshCall, retryCall] = fetchMock.mock.calls;
    expect(fetchUrl(firstCall)).toContain('/resumes/versions');
    expect(fetchInit(firstCall).credentials).toBe('include');
    expect(fetchInit(firstCall).headers).toMatchObject({ Authorization: 'Bearer expired-jwt' });

    expect(fetchUrl(refreshCall)).toContain('/auth/refresh');
    expect(fetchInit(refreshCall).method).toBe('POST');
    expect(fetchInit(refreshCall).credentials).toBe('include');

    expect(fetchUrl(retryCall)).toContain('/resumes/versions');
    expect(fetchInit(retryCall).credentials).toBe('include');
    const retryHeaders = fetchInit(retryCall).headers as Headers;
    expect(retryHeaders.get('Authorization')).toBe('Bearer fresh-jwt');
    expect(localStorage.getItem('ats_backend_jwt')).toBe('fresh-jwt');
  });

  it('shares a single refresh request across concurrent 401 responses', async () => {
    localStorage.setItem('ats_backend_jwt', 'expired-jwt');

    let versionsCalls = 0;
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/auth/refresh')) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        return jsonResponse(200, { token: 'fresh-jwt', email: 'jane@example.com', role: 'ROLE_USER' });
      }
      versionsCalls += 1;
      if (versionsCalls <= 2) {
        return jsonResponse(401, { error: 'Unauthorized' });
      }
      return jsonResponse(200, []);
    });

    vi.stubGlobal('fetch', fetchMock);

    const [a, b] = await Promise.all([apiService.fetchVersions(), apiService.fetchVersions()]);

    expect(a).toEqual([]);
    expect(b).toEqual([]);
    const refreshCalls = fetchMock.mock.calls.filter((call) => fetchUrl(call).includes('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);
    expect(localStorage.getItem('ats_backend_jwt')).toBe('fresh-jwt');
  });

  it('purges the local session and notifies the UI when the refresh fails', async () => {
    localStorage.setItem('ats_backend_jwt', 'expired-jwt');
    localStorage.setItem('ats_backend_email', 'jane@example.com');
    localStorage.setItem('ats_backend_role', 'ROLE_USER');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, { error: 'Unauthorized' }))
      .mockResolvedValueOnce(jsonResponse(401, { error: 'Session expirée' }));

    vi.stubGlobal('fetch', fetchMock);

    await expect(apiService.fetchVersions()).rejects.toThrow('Impossible de charger les versions');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchUrl(fetchMock.mock.calls[1])).toContain('/auth/refresh');
    expect(localStorage.getItem('ats_backend_jwt')).toBeNull();
    expect(localStorage.getItem('ats_backend_email')).toBeNull();
    expect(localStorage.getItem('ats_backend_role')).toBeNull();
    expect(authChangeEventCount(dispatchEvent)).toBeGreaterThan(0);
    expect(apiService.isLoggedIn()).toBe(false);
  });

  it('does not attempt a refresh on /auth/login 401 (no loop)', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(401, { error: 'Email ou mot de passe incorrect.' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiService.login('jane@example.com', 'wrong')).rejects.toThrow('Email ou mot de passe incorrect.');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchUrl(fetchMock.mock.calls[0])).toContain('/auth/login');
    expect(fetchInit(fetchMock.mock.calls[0]).credentials).toBe('include');
  });

  it('does not attempt a refresh on /auth/signup errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(400, { error: 'Cet email est déjà utilisé.' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiService.signup('dup@example.com', 'StrongPass123!')).rejects.toThrow(
      'Cet email est déjà utilisé.'
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchUrl(fetchMock.mock.calls[0])).toContain('/auth/signup');
  });

  it('logout posts to /auth/logout with credentials then clears localStorage', async () => {
    localStorage.setItem('ats_backend_jwt', 'jwt');
    localStorage.setItem('ats_backend_email', 'jane@example.com');
    localStorage.setItem('ats_backend_role', 'ROLE_USER');

    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(200, { message: 'Déconnecté.' }));
    vi.stubGlobal('fetch', fetchMock);

    await apiService.logout();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchUrl(fetchMock.mock.calls[0])).toContain('/auth/logout');
    expect(fetchInit(fetchMock.mock.calls[0]).method).toBe('POST');
    expect(fetchInit(fetchMock.mock.calls[0]).credentials).toBe('include');
    expect(localStorage.getItem('ats_backend_jwt')).toBeNull();
    expect(localStorage.getItem('ats_backend_email')).toBeNull();
    expect(localStorage.getItem('ats_backend_role')).toBeNull();
    expect(authChangeEventCount(dispatchEvent)).toBeGreaterThan(0);
  });

  it('still clears the local session when /auth/logout is unreachable', async () => {
    localStorage.setItem('ats_backend_jwt', 'jwt');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('network down')));

    await apiService.logout();

    expect(localStorage.getItem('ats_backend_jwt')).toBeNull();
    expect(apiService.isLoggedIn()).toBe(false);
  });

  it('restoreSession silently refreshes from the HttpOnly cookie when no access token is stored', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, { token: 'restored-jwt', email: 'jane@example.com', role: 'ROLE_USER' })
      );
    vi.stubGlobal('fetch', fetchMock);

    const restored = await apiService.restoreSession();

    expect(restored).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchUrl(fetchMock.mock.calls[0])).toContain('/auth/refresh');
    expect(fetchInit(fetchMock.mock.calls[0]).credentials).toBe('include');
    expect(localStorage.getItem('ats_backend_jwt')).toBe('restored-jwt');
    expect(localStorage.getItem('ats_backend_email')).toBe('jane@example.com');
    expect(apiService.isLoggedIn()).toBe(true);
    expect(authChangeEventCount(dispatchEvent)).toBeGreaterThan(0);
  });

  it('restoreSession returns false and keeps the app usable offline when no cookie is valid', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(401, { error: 'Session expirée' }));
    vi.stubGlobal('fetch', fetchMock);

    const restored = await apiService.restoreSession();

    expect(restored).toBe(false);
    expect(apiService.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('ats_backend_jwt')).toBeNull();
  });

  it('restoreSession short-circuits without network when an access token is already stored', async () => {
    localStorage.setItem('ats_backend_jwt', 'existing-jwt');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const restored = await apiService.restoreSession();

    expect(restored).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
