// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  cloudState: 'online' as 'checking' | 'online' | 'offline',
  isLoggedIn: false,
  refreshEntitlements: vi.fn(),
}));

vi.mock('../utils/apiService', () => ({
  apiService: {
    isLoggedIn: vi.fn(() => mocks.isLoggedIn),
    checkHealth: vi.fn().mockResolvedValue(true),
    validateResetToken: vi.fn().mockResolvedValue({ valid: true }),
    requestPasswordReset: vi.fn().mockResolvedValue(''),
    resetPassword: vi.fn().mockResolvedValue({ token: 't', email: 'user@example.com', response: '' }),
    login: vi.fn().mockResolvedValue({ token: 't', email: 'user@example.com', response: '' }),
    signup: vi.fn().mockResolvedValue({ token: 't', email: 'user@example.com', response: '' }),
  },
}));

vi.mock('../hooks/useResumeSync', () => ({
  useResumeSync: () => ({
    cloudState: mocks.cloudState,
    syncConflicts: [],
    pendingSyncCount: 0,
    refreshPendingCount: vi.fn(),
    isResolvingConflict: false,
    isSyncingNow: false,
    cvSaveStatus: 'idle',
    initializeData: vi.fn().mockResolvedValue(undefined),
    runPendingSync: vi.fn().mockResolvedValue(undefined),
    autoSaveActive: vi.fn(),
    handleKeepLocalConflict: vi.fn(),
    handleKeepCloudConflict: vi.fn(),
  }),
}));

vi.mock('../components/Billing/EntitlementsContext', () => ({
  useEntitlements: () => ({
    isPro: false,
    isAdmin: false,
    freemiumEnabled: false,
    adminSimulateFree: false,
    setAdminSimulateFree: vi.fn(),
    canUseFeature: () => true,
    refreshEntitlements: mocks.refreshEntitlements,
    upgradeModalOpen: false,
    upgradeModalFeature: null,
    upgradeModalMessage: '',
    openUpgradeModal: vi.fn(),
    closeUpgradeModal: vi.fn(),
  }),
}));

vi.mock('../components/AppShell/AppHeader', () => ({ AppHeader: () => null }));
vi.mock('../components/AppShell/AppMobileNav', () => ({ AppMobileNav: () => null }));
vi.mock('../components/AppShell/AppModals', () => ({ AppModals: () => null }));
vi.mock('../components/AppShell/PdfStudioPane', () => ({ PdfStudioPane: () => null }));
vi.mock('../components/Form/ResumeForm', () => ({ default: () => null }));
vi.mock('../components/Preview/OptimizationDashboard', () => ({ default: () => null }));
vi.mock('../components/Tracker/ApplicationTracker', () => ({ default: () => null }));
vi.mock('../components/Tracker/ApplicationDetail', () => ({ default: () => null }));
vi.mock('../components/Chat/AIChatWidget', () => ({ default: () => null }));
vi.mock('../components/Common/SyncConflictBanner', () => ({ default: () => null }));
vi.mock('../components/PublicShare/PublicSharedResumePage', () => ({ default: () => null }));

import App from '../App';

const LANDING_H1 = /A resume that passes the ATS/;

describe('App — accueil public sur la racine `/`', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.lang = 'en';
    window.history.replaceState({}, '', '/');
    mocks.cloudState = 'online';
    mocks.isLoggedIn = false;
    vi.spyOn(Navigator.prototype, 'language', 'get').mockReturnValue('en-US');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('affiche la landing marketing pour un visiteur non connecté', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: LANDING_H1 })).toBeInTheDocument();
    expect(screen.queryByTestId('cloud-login-page')).not.toBeInTheDocument();
    const signupLinks = screen.getAllByRole('link', { name: /start for free/i });
    expect(signupLinks[0]).toHaveAttribute('href', '/?auth=signup');
  });

  it('conserve l’application normale pour un utilisateur authentifié', () => {
    mocks.isLoggedIn = true;
    const { container } = render(<App />);

    expect(screen.queryByRole('heading', { level: 1, name: LANDING_H1 })).not.toBeInTheDocument();
    expect(screen.queryByTestId('cloud-login-page')).not.toBeInTheDocument();
    expect(container.querySelector('[data-ui-mode]')).not.toBeNull();
  });

  it('ouvre CloudLoginPage quand un CTA ?auth=login est utilisé', () => {
    window.history.replaceState({}, '', '/?auth=login');
    render(<App />);

    expect(screen.getByTestId('cloud-login-page')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: LANDING_H1 })).not.toBeInTheDocument();
  });

  it('conserve CloudLoginPage pour un jeton de réinitialisation', () => {
    window.history.replaceState({}, '', '/?resetToken=abc123');
    render(<App />);

    expect(screen.getByTestId('cloud-login-page')).toBeInTheDocument();
  });
});
