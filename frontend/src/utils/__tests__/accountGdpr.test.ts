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
    blob: async () => new Blob([JSON.stringify(body)], { type: 'application/json' }),
    headers: new Headers({ 'content-type': 'application/json' }),
  };
}

function fetchUrl(call: unknown[]): string {
  return String(call[0]);
}

function fetchInit(call: unknown[]): RequestInit {
  return (call[1] ?? {}) as RequestInit;
}

describe('apiService account GDPR endpoints', () => {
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

  it('exportAccount performs an authenticated GET and returns a Blob', async () => {
    localStorage.setItem('ats_backend_jwt', 'jwt-token');
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(200, { user: { email: 'jane@example.com' }, apiKeys: [] })
    );
    vi.stubGlobal('fetch', fetchMock);

    const blob = await apiService.exportAccount();

    expect(blob).toBeInstanceOf(Blob);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [call] = fetchMock.mock.calls;
    expect(fetchUrl(call)).toContain('/account/export');
    expect(fetchInit(call).method).toBe('GET');
    expect(fetchInit(call).credentials).toBe('include');
    expect(fetchInit(call).headers).toMatchObject({ Authorization: 'Bearer jwt-token' });
  });

  it('exportAccount retries after a 401 using the refreshed access token', async () => {
    localStorage.setItem('ats_backend_jwt', 'expired-jwt');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, { error: 'Unauthorized' }))
      .mockResolvedValueOnce(jsonResponse(200, { token: 'fresh-jwt', email: 'jane@example.com' }))
      .mockResolvedValueOnce(jsonResponse(200, { user: { email: 'jane@example.com' } }));
    vi.stubGlobal('fetch', fetchMock);

    const blob = await apiService.exportAccount();

    expect(blob).toBeInstanceOf(Blob);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchUrl(fetchMock.mock.calls[1])).toContain('/auth/refresh');
    expect(fetchUrl(fetchMock.mock.calls[2])).toContain('/account/export');
    const retryHeaders = fetchInit(fetchMock.mock.calls[2]).headers as Headers;
    expect(retryHeaders.get('Authorization')).toBe('Bearer fresh-jwt');
  });

  it('exportAccount surfaces the server error message', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(500, { error: 'Erreur export' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiService.exportAccount()).rejects.toThrow('Erreur export');
  });

  it('deleteAccount sends DELETE with the password and clears the local session on success', async () => {
    localStorage.setItem('ats_backend_jwt', 'jwt-token');
    localStorage.setItem('ats_backend_email', 'jane@example.com');
    localStorage.setItem('ats_backend_role', 'ROLE_USER');

    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(200, { message: 'Compte supprimé définitivement.' }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiService.deleteAccount('Secret123!');

    expect(result.message).toContain('Compte supprimé');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [call] = fetchMock.mock.calls;
    expect(fetchUrl(call)).toContain('/account');
    expect(fetchInit(call).method).toBe('DELETE');
    expect(fetchInit(call).credentials).toBe('include');
    expect(JSON.parse(String(fetchInit(call).body))).toEqual({ password: 'Secret123!' });
    expect(localStorage.getItem('ats_backend_jwt')).toBeNull();
    expect(localStorage.getItem('ats_backend_email')).toBeNull();
    expect(localStorage.getItem('ats_backend_role')).toBeNull();
    expect(apiService.isLoggedIn()).toBe(false);
    const authEvents = dispatchEvent.mock.calls.filter(
      ([evt]) => (evt as Event)?.type === 'ats_auth_changed'
    );
    expect(authEvents.length).toBeGreaterThan(0);
  });

  it('deleteAccount rejects a wrong password without clearing the session', async () => {
    localStorage.setItem('ats_backend_jwt', 'jwt-token');
    localStorage.setItem('ats_backend_email', 'jane@example.com');

    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(400, { error: 'Mot de passe incorrect.' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiService.deleteAccount('WrongPassword')).rejects.toThrow('Mot de passe incorrect.');

    expect(localStorage.getItem('ats_backend_jwt')).toBe('jwt-token');
    expect(apiService.isLoggedIn()).toBe(true);
  });
});
