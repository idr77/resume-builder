import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { EntitlementsProvider } from './components/Billing/EntitlementsContext';
import PublicSharedResumePage from './components/PublicShare/PublicSharedResumePage';
import { extractShareTokenFromSearch } from './utils/publicShare';

const root = createRoot(document.getElementById('root')!);
const shareToken = extractShareTokenFromSearch(window.location.search);

if (shareToken !== null) {
  // Public read-only share mode: no providers, no auth bootstrap, no health-check, no entitlement fetch.
  root.render(
    <StrictMode>
      <PublicSharedResumePage token={shareToken} />
    </StrictMode>
  );
} else {
  root.render(
    <StrictMode>
      <EntitlementsProvider>
        <App />
      </EntitlementsProvider>
    </StrictMode>
  );
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration failed silently
    });
  });
}
