import { describe, expect, it } from 'vitest';
import {
  buildAppHref,
  buildAuthHref,
  extractAuthModeFromSearch,
  isLandingRoute,
  resolveAppBasePath,
  shouldShowLandingHome,
} from '../landingRoute';

describe('landingRoute — détection de la route publique', () => {
  it('reconnaît un chemin se terminant par /landing', () => {
    expect(isLandingRoute('/landing', '')).toBe(true);
    expect(isLandingRoute('/landing/', '')).toBe(true);
    expect(isLandingRoute('/resume-builder/landing', '')).toBe(true);
    expect(isLandingRoute('/resume-builder/landing/', '?foo=1')).toBe(true);
    expect(isLandingRoute('landing', '')).toBe(true);
  });

  it('reconnaît le paramètre ?landing=1 sans accepter les valeurs désactivées', () => {
    expect(isLandingRoute('/resume-builder/', '?landing=1')).toBe(true);
    expect(isLandingRoute('/', '?landing')).toBe(true);
    expect(isLandingRoute('/', 'landing=1')).toBe(true);
    expect(isLandingRoute('/', '?landing=0')).toBe(false);
    expect(isLandingRoute('/', '?landing=false')).toBe(false);
  });

  it('ne capture ni l’application, ni le partage public, ni les chemins voisins', () => {
    expect(isLandingRoute('/', '')).toBe(false);
    expect(isLandingRoute('/resume-builder/', '')).toBe(false);
    expect(isLandingRoute('/resume-builder/', '?share=abc')).toBe(false);
    expect(isLandingRoute('/resume-builder/landing-page', '')).toBe(false);
    expect(isLandingRoute('/resume-builder/my-landing', '')).toBe(false);
    expect(isLandingRoute('/resume-builder/landings', '')).toBe(false);
  });
});

describe('landingRoute — base de l’application et liens d’authentification', () => {
  it('retire le segment /landing et conserve le slash final', () => {
    expect(resolveAppBasePath('/resume-builder/landing')).toBe('/resume-builder/');
    expect(resolveAppBasePath('/resume-builder/landing/')).toBe('/resume-builder/');
    expect(resolveAppBasePath('/landing')).toBe('/');
    expect(resolveAppBasePath('/resume-builder/')).toBe('/resume-builder/');
    expect(resolveAppBasePath('/resume-builder')).toBe('/resume-builder/');
    expect(resolveAppBasePath('')).toBe('/');
  });

  it('construit les liens vers CloudLoginPage quel que soit le mode d’accès', () => {
    expect(buildAuthHref('/landing')).toBe('/?auth=signup');
    expect(buildAuthHref('/resume-builder/landing', 'login')).toBe('/resume-builder/?auth=login');
    expect(buildAuthHref('/resume-builder/', 'signup')).toBe('/resume-builder/?auth=signup');
    // Défensif : une query ou un hash égarés dans le chemin sont ignorés.
    expect(buildAuthHref('/resume-builder/?landing=1', 'signup')).toBe(
      '/resume-builder/?auth=signup'
    );
    expect(buildAuthHref('/resume-builder/landing', 'forgot')).toBe('/resume-builder/?auth=forgot');
    expect(buildAppHref('/resume-builder/landing')).toBe('/resume-builder/');
    expect(buildAppHref('/landing')).toBe('/');
  });
});

describe('landingRoute — lecture du paramètre ?auth=', () => {
  it('retourne le mode demandé quand il est valide', () => {
    expect(extractAuthModeFromSearch('?auth=signup')).toBe('signup');
    expect(extractAuthModeFromSearch('?foo=1&auth=login')).toBe('login');
    expect(extractAuthModeFromSearch('auth=forgot')).toBe('forgot');
    expect(extractAuthModeFromSearch('?auth=SignUp')).toBe('signup');
  });

  it('retourne null quand le paramètre est absent ou invalide', () => {
    expect(extractAuthModeFromSearch('')).toBeNull();
    expect(extractAuthModeFromSearch('?share=abc')).toBeNull();
    expect(extractAuthModeFromSearch('?auth=')).toBeNull();
    expect(extractAuthModeFromSearch('?auth=admin')).toBeNull();
  });
});

describe('landingRoute — accueil public sur la racine `/`', () => {
  const baseState = {
    cloudState: 'online' as const,
    isLoggedIn: false,
    offlineBypass: false,
    pendingResetToken: '',
    pendingAuthMode: null,
  };

  it('affiche la landing pour un visiteur non connecté quand le cloud est joignable', () => {
    expect(shouldShowLandingHome(baseState)).toBe(true);
  });

  it('laisse l’application normale aux utilisateurs authentifiés', () => {
    expect(shouldShowLandingHome({ ...baseState, isLoggedIn: true })).toBe(false);
  });

  it('conserve CloudLoginPage pour les parcours d’authentification explicites', () => {
    expect(shouldShowLandingHome({ ...baseState, pendingAuthMode: 'login' })).toBe(false);
    expect(shouldShowLandingHome({ ...baseState, pendingAuthMode: 'signup' })).toBe(false);
    expect(shouldShowLandingHome({ ...baseState, pendingAuthMode: 'forgot' })).toBe(false);
    expect(shouldShowLandingHome({ ...baseState, pendingResetToken: 'token-123' })).toBe(false);
  });

  it('ne capture ni le mode hors-ligne, ni le bypass local, ni l’état de vérification', () => {
    expect(shouldShowLandingHome({ ...baseState, cloudState: 'offline' })).toBe(false);
    expect(shouldShowLandingHome({ ...baseState, cloudState: 'checking' })).toBe(false);
    expect(shouldShowLandingHome({ ...baseState, offlineBypass: true })).toBe(false);
  });
});
