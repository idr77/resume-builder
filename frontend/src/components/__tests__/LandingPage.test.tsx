// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LandingPage from '../Landing/LandingPage';

describe('Landing/LandingPage — page marketing publique', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.lang = 'en';
    document.title = 'ResumeT3ch - AI Editor & Interview Coach';
    vi.spyOn(Navigator.prototype, 'language', 'get').mockReturnValue('en-US');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('affiche le hero, les sections et les CTA vers l’authentification existante', () => {
    render(<LandingPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: /A resume that passes the ATS/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'The whole application journey in one workspace' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Documents ready to send, not mockups' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Start free, upgrade to Pro when volume picks up' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Frequently asked questions' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /ResumeBuilder app preview/i })).toBeInTheDocument();

    const signupLinks = screen.getAllByRole('link', { name: /start for free/i });
    expect(signupLinks.length).toBeGreaterThan(0);
    for (const link of signupLinks) {
      expect(link).toHaveAttribute('href', '/?auth=signup');
    }

    const loginLinks = screen.getAllByRole('link', { name: 'Log in' });
    expect(loginLinks.length).toBeGreaterThan(0);
    for (const link of loginLinks) {
      expect(link).toHaveAttribute('href', '/?auth=login');
    }

    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toContain('ATS resume builder');
  });

  it('expose le tarif Free et les trois formules Pro réelles (mensuel, trimestriel, annuel)', () => {
    render(<LandingPage />);

    expect(screen.getAllByText('€0').length).toBeGreaterThan(0);

    const billingGroup = screen.getByRole('group', { name: 'Pro billing cycle' });
    const quarterly = within(billingGroup).getByRole('button', { name: /3 months/ });
    const monthly = within(billingGroup).getByRole('button', { name: /Monthly/ });
    const yearly = within(billingGroup).getByRole('button', { name: /Yearly/ });

    expect(quarterly).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByText('€24.99').length).toBeGreaterThan(1);

    fireEvent.click(monthly);
    expect(monthly).toHaveAttribute('aria-pressed', 'true');
    expect(quarterly).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getAllByText('€9.99').length).toBeGreaterThan(1);

    fireEvent.click(yearly);
    expect(yearly).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByText('€79.00').length).toBeGreaterThan(1);
    expect(screen.getByText('€6.58 / month')).toBeInTheDocument();
  });

  it('bascule la langue en français et met à jour le document', () => {
    render(<LandingPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Passer en français' }));

    expect(
      screen.getByRole('heading', { level: 1, name: /Un CV qui passe les ATS/ })
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('fr');
    expect(document.title).toContain('CV compatible ATS');

    const signupLinks = screen.getAllByRole('link', { name: /Commencer gratuitement/i });
    expect(signupLinks.length).toBeGreaterThan(0);
    expect(signupLinks[0]).toHaveAttribute('href', '/?auth=signup');
    expect(screen.getByRole('button', { name: 'Switch to English' })).toBeInTheDocument();
  });

  it('bascule le thème sombre et persiste le choix dans localStorage', () => {
    render(<LandingPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));

    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('app_theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.getItem('app_theme')).toBe('light');
  });

  it('présente la FAQ accessible et les informations de compte', () => {
    render(<LandingPage />);

    expect(screen.getByText('Can I use ResumeBuilder without an account?')).toBeInTheDocument();
    expect(screen.getByText('Do I need to bring my own AI API key?')).toBeInTheDocument();
    expect(
      screen.getByText('© 2026 ResumeBuilder. All rights reserved.')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the editor' })).toHaveAttribute('href', '/');
  });
});
