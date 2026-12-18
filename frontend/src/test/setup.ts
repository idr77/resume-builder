import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Le projet n'active pas `globals: true` dans Vitest : le nettoyage automatique
// de Testing Library doit donc être enregistré explicitement.
afterEach(() => {
  cleanup();
});
