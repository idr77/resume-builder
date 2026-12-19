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
