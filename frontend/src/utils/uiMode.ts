export type UiMode = 'simple' | 'advanced';

export const UI_MODE_STORAGE_KEY = 'ats_ui_mode';
export const UI_MODE_CHANGED_EVENT = 'ats_ui_mode_changed';
export const DEFAULT_UI_MODE: UiMode = 'advanced';

/**
 * Normalizes any persisted or user-supplied value into a valid UiMode.
 */
export function normalizeUiMode(value: unknown): UiMode {
  return value === 'simple' ? 'simple' : 'advanced';
}

/**
 * Reads the persisted UI mode from localStorage, falling back to DEFAULT_UI_MODE.
 */
export function getUiMode(): UiMode {
  if (typeof localStorage === 'undefined') {
    return DEFAULT_UI_MODE;
  }
  try {
    const raw = localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (!raw) return DEFAULT_UI_MODE;
    return normalizeUiMode(raw);
  } catch {
    return DEFAULT_UI_MODE;
  }
}

/**
 * Persists the UI mode in localStorage and broadcasts a change event so mounted views sync cleanly.
 */
export function setUiMode(mode: UiMode): UiMode {
  const normalized = normalizeUiMode(mode);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(UI_MODE_STORAGE_KEY, normalized);
    } catch (e) {
      console.warn('Unable to persist UI mode in localStorage:', e);
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent(UI_MODE_CHANGED_EVENT, { detail: normalized }));
    } catch {
      // Ignore event dispatch errors in restricted test environments
    }
  }
  return normalized;
}
