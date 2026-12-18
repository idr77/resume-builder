import '@testing-library/jest-dom/vitest';

// Node 26 exposes an experimental global `localStorage` getter that resolves to
// `undefined` unless `--localstorage-file` is provided. This shadows the jsdom
// implementation and breaks component tests calling `localStorage.clear()`.
// Install a small in-memory Storage fallback only when no usable implementation exists.
const hasUsableLocalStorage = (() => {
  try {
    const storage = globalThis.localStorage;
    return Boolean(storage && typeof storage.getItem === 'function');
  } catch {
    return false;
  }
})();

if (!hasUsableLocalStorage) {
  const store = new Map<string, string>();
  const memoryStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value));
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
  if (typeof window !== 'undefined' && window !== (globalThis as unknown)) {
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  }
}
