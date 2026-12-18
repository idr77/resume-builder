import type { Language } from '../types/resume';

const localeFor = (language: Language): string => (language === 'fr' ? 'fr-FR' : 'en-US');

/** Formate un grand nombre de tokens de façon lisible (ex. 12 500 → « 12,5 k » / « 12.5k »). */
export function formatTokenCount(value: number | null | undefined, language: Language): string {
  const safe = Math.max(0, Math.round(Number.isFinite(value) ? (value as number) : 0));
  if (safe < 1000) {
    return safe.toLocaleString(localeFor(language));
  }
  const [divisor, suffix] = safe >= 1_000_000 ? [1_000_000, 'M'] : [1_000, 'k'];
  const rounded = Math.round((safe / divisor) * 10) / 10;
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', language === 'fr' ? ',' : '.');
  return language === 'fr' ? `${text}\u00a0${suffix}` : `${text}${suffix}`;
}

/** Formate une date d'activité ISO en date/heure courte localisée, ou null si absente. */
export function formatLastActivity(iso: string | null | undefined, language: Language): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat(localeFor(language), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Pourcentage de consommation du quota mensuel, borné à [0, 100]. */
export function usagePercent(used: number | null | undefined, limit: number | null | undefined): number {
  if (!limit || limit <= 0) {
    return 0;
  }
  const safeUsed = Math.max(0, used ?? 0);
  return Math.min(100, Math.round((safeUsed / limit) * 100));
}
