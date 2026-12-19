/**
 * Résolution de route de la landing page publique.
 *
 * Le projet n'utilise pas de routeur externe : les vues publiques sont résolues
 * à partir de l'URL au démarrage (comme `?share=<token>` pour le partage de CV).
 * La landing est servie pour :
 *  - un chemin se terminant par `/landing` (ex. `/resume-builder/landing`, `/landing`) ;
 *  - ou un paramètre de requête `?landing=1` (pratique en hébergement statique).
 */

export type LandingAuthMode = 'login' | 'signup' | 'forgot';

const AUTH_MODES: readonly LandingAuthMode[] = ['login', 'signup', 'forgot'];

function normalizeSearch(search: string): string {
  if (!search) return '';
  return search.startsWith('?') ? search : `?${search}`;
}

function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  // Défensif : un chemin ne doit jamais transporter de query ni de hash.
  const withoutQuery = pathname.split(/[?#]/, 1)[0];
  if (!withoutQuery) return '/';
  return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
}

/**
 * Indique si l'URL courante correspond à la landing page marketing publique.
 */
export function isLandingRoute(pathname: string, search: string): boolean {
  const path = normalizePathname(pathname).replace(/\/+$/, '') || '/';
  if (/\/landing$/i.test(path)) return true;
  const params = new URLSearchParams(normalizeSearch(search));
  if (!params.has('landing')) return false;
  const raw = (params.get('landing') ?? '').trim().toLowerCase();
  return raw !== '0' && raw !== 'false';
}

/**
 * Base de l'application (chemin du workspace avec slash final) à partir de
 * laquelle construire les liens vers l'authentification, quel que soit le
 * mode d'accès à la landing (`/landing` ou `?landing=1`).
 */
export function resolveAppBasePath(pathname: string): string {
  const withoutLanding = normalizePathname(pathname).replace(/\/landing\/?$/i, '');
  if (!withoutLanding) return '/';
  return withoutLanding.endsWith('/') ? withoutLanding : `${withoutLanding}/`;
}

/**
 * Construit le lien vers l'écran d'authentification existant (`CloudLoginPage`)
 * dans le mode demandé. `App` lit `?auth=` pour ouvrir directement le bon onglet.
 */
export function buildAuthHref(pathname: string, mode: LandingAuthMode = 'signup'): string {
  return `${resolveAppBasePath(pathname)}?auth=${mode}`;
}

/**
 * Construit le lien vers l'application (éditeur) sans présélection d'onglet d'authentification.
 */
export function buildAppHref(pathname: string): string {
  return resolveAppBasePath(pathname);
}

/**
 * Lit le paramètre `?auth=login|signup|forgot` utilisé par les CTA de la landing.
 * Retourne `null` si absent ou invalide.
 */
export function extractAuthModeFromSearch(search: string): LandingAuthMode | null {
  if (!search) return null;
  const params = new URLSearchParams(normalizeSearch(search));
  const raw = (params.get('auth') ?? '').trim().toLowerCase();
  return (AUTH_MODES as readonly string[]).includes(raw) ? (raw as LandingAuthMode) : null;
}

/**
 * État minimal de l'application déterminant la vue affichée à la racine `/`.
 * La landing marketing sert d'accueil public uniquement quand le back-end est
 * joignable et qu'aucun utilisateur n'est authentifié ni en train de suivre un
 * parcours d'authentification explicite (`?auth=...` ou `?resetToken=...`).
 */
export interface HomeLandingState {
  cloudState: 'checking' | 'online' | 'offline';
  isLoggedIn: boolean;
  /** L'utilisateur a choisi de continuer hors-ligne depuis CloudLoginPage. */
  offlineBypass: boolean;
  /** Jeton de réinitialisation de mot de passe présent dans l'URL. */
  pendingResetToken: string;
  /**
   * Onglet d'authentification demandé par les CTA (`?auth=login|signup|forgot`)
   * ou imposé par `CloudLoginPage` (`reset` avec jeton).
   */
  pendingAuthMode: LandingAuthMode | 'reset' | null;
}

/**
 * Indique si la racine `/` doit afficher la landing page marketing.
 *
 * Retourne `false` dès qu'un utilisateur authentifié, un parcours
 * d'authentification explicite, le mode hors-ligne ou le mode local doivent
 * primer : l'application normale et `CloudLoginPage` restent alors inchangés.
 */
export function shouldShowLandingHome(state: HomeLandingState): boolean {
  if (state.cloudState !== 'online') return false;
  if (state.isLoggedIn) return false;
  if (state.offlineBypass) return false;
  if (state.pendingResetToken) return false;
  if (state.pendingAuthMode !== null) return false;
  return true;
}
