import type { Experience } from '../../types/resume';

interface ParsedDateToken {
  year: number;
  month: number | null; // 1-12 when explicit, null when year-only
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  janv: 1,
  janvier: 1,
  january: 1,
  feb: 2,
  febr: 2,
  february: 2,
  fev: 2,
  fevr: 2,
  fevrier: 2,
  mar: 3,
  march: 3,
  mars: 3,
  apr: 4,
  april: 4,
  avr: 4,
  avril: 4,
  may: 5,
  mai: 5,
  jun: 6,
  june: 6,
  juin: 6,
  jul: 7,
  july: 7,
  juil: 7,
  juillet: 7,
  aug: 8,
  august: 8,
  aout: 8,
  sep: 9,
  sept: 9,
  september: 9,
  septembre: 9,
  oct: 10,
  october: 10,
  octobre: 10,
  nov: 11,
  november: 11,
  novembre: 11,
  dec: 12,
  december: 12,
  decembre: 12,
};

const PRESENT_TOKENS = new Set([
  'present',
  'actuel',
  'actuelle',
  'actuellement',
  'en cours',
  'encours',
  "aujourd'hui",
  'aujourdhui',
  'now',
  'today',
  'current',
  'currently',
  'maintenant',
  'a ce jour',
  'ce jour',
]);

const stripAccents = (value: string): string =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const normalizeWhitespace = (value?: string | null): string =>
  (value || '').replace(/\s+/g, ' ').trim();

const isPresentDateString = (raw?: string | null): boolean => {
  if (!raw) return false;
  const normalized = stripAccents(raw)
    .toLowerCase()
    .replace(/[.,;:!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return PRESENT_TOKENS.has(normalized);
};

const parseResumeDate = (raw?: string | null): ParsedDateToken | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Year only: YYYY
  const yearOnly = trimmed.match(/^(\d{4})$/);
  if (yearOnly) {
    const year = Number(yearOnly[1]);
    if (year >= 1950 && year <= 2100) {
      return { year, month: null };
    }
    return null;
  }

  // 2. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  // 3. YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = trimmed.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  // 4. MM/YYYY, MM-YYYY, MM.YYYY
  const myMatch = trimmed.match(/^(\d{1,2})[./-](\d{4})$/);
  if (myMatch) {
    const month = Number(myMatch[1]);
    const year = Number(myMatch[2]);
    if (month >= 1 && month <= 12 && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  // 5. YYYY-MM or YYYY/MM
  const ymMatch = trimmed.match(/^(\d{4})[./-](\d{1,2})$/);
  if (ymMatch) {
    const year = Number(ymMatch[1]);
    const month = Number(ymMatch[2]);
    if (month >= 1 && month <= 12 && year >= 1950 && year <= 2100) {
      return { year, month };
    }
    return null;
  }

  // 6. Month name + Year (FR & EN, e.g. "Jan 2020", "mars 2021", "févr. 2022", "Sept 2023", "15 mars 2021")
  const tokens = stripAccents(trimmed)
    .toLowerCase()
    .replace(/[.,;/\-()]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let foundYear: number | null = null;
  let foundMonth: number | null = null;

  for (const token of tokens) {
    if (/^\d{4}$/.test(token)) {
      const y = Number(token);
      if (y >= 1950 && y <= 2100) {
        foundYear = y;
      }
    } else if (MONTH_NAME_MAP[token] !== undefined) {
      foundMonth = MONTH_NAME_MAP[token];
    }
  }

  if (foundYear !== null) {
    return { year: foundYear, month: foundMonth };
  }

  return null;
};

/**
 * Estimates total non-overlapping professional experience in years from a list of CV experiences.
 *
 * - Parses diverse date formats (`YYYY`, `MM/YYYY`, `YYYY-MM`, `DD/MM/YYYY`, FR & EN month names).
 * - Resolves `current === true` and present-date keywords (`Present`, `Présent`, `Actuel`, `En cours`,
 *   `Aujourd'hui`, `Now`, `Today`) against `referenceYear ?? new Date().getFullYear()`.
 * - Merges overlapping month intervals so concurrent roles are not double-counted.
 * - Returns years rounded to the nearest 0.5 (integer when exact), or `null` if no valid interval exists.
 */
export const estimateYearsOfExperience = (
  experiences: Experience[],
  referenceYear?: number
): number | null => {
  if (!Array.isArray(experiences) || experiences.length === 0) {
    return null;
  }

  const targetRefYear = referenceYear ?? new Date().getFullYear();
  const intervals: Array<[number, number]> = [];

  for (const exp of experiences) {
    if (!exp) continue;
    const startParsed = parseResumeDate(exp.startDate);
    if (!startParsed) continue;

    const startIdx = startParsed.year * 12 + (startParsed.month !== null ? startParsed.month - 1 : 0);
    const isPresent = exp.current === true || isPresentDateString(exp.endDate);

    let endIdx: number;
    if (isPresent) {
      const defaultPresentIdx = targetRefYear * 12;
      if (startIdx >= defaultPresentIdx && startParsed.year === targetRefYear) {
        // Role started within the reference year itself: count through end of referenceYear
        endIdx = targetRefYear * 12 + 12;
      } else {
        endIdx = defaultPresentIdx;
      }
    } else {
      const endParsed = parseResumeDate(exp.endDate);
      if (!endParsed) continue;

      if (endParsed.month !== null) {
        // Inclusive of the explicit end month
        endIdx = endParsed.year * 12 + endParsed.month;
      } else if (endParsed.year === startParsed.year) {
        // Same-year role without explicit end month
        endIdx = endParsed.year * 12 + 12;
      } else {
        endIdx = endParsed.year * 12;
      }
    }

    if (endIdx > startIdx) {
      intervals.push([startIdx, endIdx]);
    }
  }

  if (intervals.length === 0) {
    return null;
  }

  intervals.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));

  const merged: Array<[number, number]> = [];
  for (const [start, end] of intervals) {
    if (merged.length === 0) {
      merged.push([start, end]);
    } else {
      const last = merged[merged.length - 1];
      if (start <= last[1]) {
        last[1] = Math.max(last[1], end);
      } else {
        merged.push([start, end]);
      }
    }
  }

  const totalMonths = merged.reduce((sum, [start, end]) => sum + (end - start), 0);
  if (totalMonths <= 0) {
    return null;
  }

  return Math.round((totalMonths / 12) * 2) / 2;
};
