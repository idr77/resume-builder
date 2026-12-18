/**
 * Comparaison pure de deux versions de CV (`ResumeData`) produisant un résumé
 * structuré et lisible : sections ordonnées avec compteurs et entrées
 * `{ kind: 'added' | 'removed' | 'modified', label, detail? }`.
 *
 * - Aucune dépendance React ni i18n : les libellés de champs sont injectables
 *   via `options.fieldLabels` (repli : clés anglaises).
 * - Les valeurs `undefined`/`null`, les tableaux vides et l'ordre des entrées
 *   sont gérés de façon déterministe.
 */

import type { ResumeData } from '../types/resume';

export type DiffKind = 'added' | 'removed' | 'modified';

export interface DiffEntry {
  kind: DiffKind;
  label: string;
  detail?: string;
}

export interface DiffSection {
  id: string;
  entries: DiffEntry[];
  count: number;
}

export interface VersionDiffResult {
  sections: DiffSection[];
  totalChanges: number;
  hasChanges: boolean;
}

export interface VersionDiffOptions {
  /** Libellés localisés des champs (clé = nom du champ ResumeData). */
  fieldLabels?: Record<string, string>;
}

export const DEFAULT_DIFF_FIELD_LABELS: Record<string, string> = {
  fullName: 'Full name',
  jobTitle: 'Job title',
  email: 'Email',
  phone: 'Phone',
  location: 'Location',
  linkedin: 'LinkedIn',
  portfolio: 'Portfolio',
  yearsOfExperience: 'Years of experience',
  summary: 'Professional summary',
  role: 'Role',
  company: 'Company',
  startDate: 'Start date',
  endDate: 'End date',
  current: 'Current position',
  description: 'Description',
  detailedDescription: 'Detailed description',
  technicalEnvironment: 'Technical environment',
  functionalEnvironment: 'Functional environment',
  missions: 'Missions',
  showInCv: 'Show in CV',
  degree: 'Degree',
  school: 'School',
  name: 'Name',
  level: 'Level',
  period: 'Period',
  link: 'Link',
  targetJobTitle: 'Target job title',
  targetJobDescription: 'Target job description',
};

const IDENTITY_FIELDS = [
  'fullName',
  'jobTitle',
  'email',
  'phone',
  'location',
  'linkedin',
  'portfolio',
  'yearsOfExperience',
] as const;

const EXPERIENCE_FIELDS = [
  'role',
  'company',
  'startDate',
  'endDate',
  'current',
  'location',
  'description',
  'detailedDescription',
  'technicalEnvironment',
  'functionalEnvironment',
  'missions',
  'showInCv',
] as const;

const EDUCATION_FIELDS = [
  'degree',
  'school',
  'startDate',
  'endDate',
  'description',
  'showInCv',
] as const;

const PROJECT_FIELDS = [
  'name',
  'period',
  'description',
  'technicalEnvironment',
  'functionalEnvironment',
  'link',
] as const;

const LANGUAGE_FIELDS = ['name', 'level'] as const;

const ARROW = '→';

function asText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function normalizeKey(value: unknown): string {
  return asText(value).toLowerCase();
}

function countWords(value: unknown): number {
  const text = asText(value);
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

function truncateValue(value: string, max = 80): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function displayValue(value: unknown): string {
  const text = asText(value);
  return text ? truncateValue(text) : '—';
}

export function countSummaryWords(value: unknown): number {
  return countWords(value);
}

export function formatWordCountDelta(before: unknown, after: unknown): string {
  const from = countWords(before);
  const to = countWords(after);
  const delta = to - from;
  const signed = `${delta >= 0 ? '+' : ''}${delta}`;
  return `${from} ${ARROW} ${to} (${signed})`;
}

function normalizeScalar(value: unknown): unknown {
  if (typeof value === 'string') return value.trim();
  if (value === undefined) return null;
  return value;
}

function isEqualValue(a: unknown, b: unknown): boolean {
  const normalizedA = normalizeScalar(a);
  const normalizedB = normalizeScalar(b);
  if (normalizedA === normalizedB) return true;
  if (normalizedA === null || normalizedB === null) return false;
  if (typeof normalizedA === 'object' && typeof normalizedB === 'object') {
    return JSON.stringify(normalizedA) === JSON.stringify(normalizedB);
  }
  return false;
}

function fieldLabel(labels: Record<string, string>, key: string): string {
  return labels[key] ?? DEFAULT_DIFF_FIELD_LABELS[key] ?? key;
}

function changedFieldKeys<T extends object>(
  a: T | undefined | null,
  b: T | undefined | null,
  fields: readonly string[]
): string[] {
  const recordA = (a ?? {}) as Record<string, unknown>;
  const recordB = (b ?? {}) as Record<string, unknown>;
  return fields.filter((key) => !isEqualValue(recordA[key], recordB[key]));
}

function listDiffByName<T>(
  aItems: T[],
  bItems: T[],
  getName: (item: T) => unknown
): { added: T[]; removed: T[] } {
  const remaining = bItems.map((item) => ({ item, used: false }));
  const removed: T[] = [];
  for (const itemA of aItems) {
    const key = normalizeKey(getName(itemA));
    const match = key
      ? remaining.find((r) => !r.used && normalizeKey(getName(r.item)) === key)
      : undefined;
    if (match) {
      match.used = true;
    } else {
      removed.push(itemA);
    }
  }
  const added = remaining.filter((r) => !r.used).map((r) => r.item);
  return { added, removed };
}

interface MatchResult<T> {
  matched: Array<{ a: T; b: T }>;
  added: T[];
  removed: T[];
}

/**
 * Apparie les entrées de deux listes : d'abord par `id`, puis par clé de repli
 * (ex. poste + entreprise). Les entrées non appariées sont ajoutées/supprimées.
 */
function matchItems<T extends { id?: string }>(
  aItems: T[],
  bItems: T[],
  fallbackKey: (item: T) => string
): MatchResult<T> {
  const remaining = bItems.map((item, index) => ({ item, index, used: false }));
  const matchedByAIndex = new Map<number, T>();
  const unmatchedA: Array<{ item: T; index: number }> = [];

  aItems.forEach((item, index) => {
    const byId = item.id
      ? remaining.find((r) => !r.used && r.item.id === item.id)
      : undefined;
    if (byId) {
      byId.used = true;
      matchedByAIndex.set(index, byId.item);
    } else {
      unmatchedA.push({ item, index });
    }
  });

  const removed: T[] = [];
  for (const { item, index } of unmatchedA) {
    const key = normalizeKey(fallbackKey(item));
    const byKey = key
      ? remaining.find((r) => !r.used && normalizeKey(fallbackKey(r.item)) === key)
      : undefined;
    if (byKey) {
      byKey.used = true;
      matchedByAIndex.set(index, byKey.item);
    } else {
      removed.push(item);
    }
  }

  const matched: Array<{ a: T; b: T }> = [];
  aItems.forEach((item, index) => {
    const b = matchedByAIndex.get(index);
    if (b !== undefined) matched.push({ a: item, b });
  });

  const added = remaining
    .filter((r) => !r.used)
    .sort((x, y) => x.index - y.index)
    .map((r) => r.item);

  return { matched, added, removed };
}

function pushSection(
  sections: DiffSection[],
  id: string,
  entries: DiffEntry[]
): void {
  if (entries.length === 0) return;
  sections.push({ id, entries, count: entries.length });
}

function safeArray<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
}

function diffIdentity(a: ResumeData, b: ResumeData, labels: Record<string, string>): DiffEntry[] {
  const entries: DiffEntry[] = [];
  const infoA = (a.personalInfo ?? {}) as unknown as Record<string, unknown>;
  const infoB = (b.personalInfo ?? {}) as unknown as Record<string, unknown>;
  for (const key of IDENTITY_FIELDS) {
    if (isEqualValue(infoA[key], infoB[key])) continue;
    entries.push({
      kind: 'modified',
      label: fieldLabel(labels, key),
      detail: `${displayValue(infoA[key])} ${ARROW} ${displayValue(infoB[key])}`,
    });
  }
  return entries;
}

function diffSummary(a: ResumeData, b: ResumeData, labels: Record<string, string>): DiffEntry[] {
  if (isEqualValue(a.summary, b.summary)) return [];
  return [
    {
      kind: 'modified',
      label: fieldLabel(labels, 'summary'),
      detail: formatWordCountDelta(a.summary, b.summary),
    },
  ];
}

function experienceLabel(exp: { role?: string; company?: string }): string {
  const role = asText(exp.role);
  const company = asText(exp.company);
  if (role && company) return `${role} — ${company}`;
  return role || company || '—';
}

function diffExperience(a: ResumeData, b: ResumeData, labels: Record<string, string>): DiffEntry[] {
  const entries: DiffEntry[] = [];
  const itemsA = safeArray(a.experience);
  const itemsB = safeArray(b.experience);
  const { matched, added, removed } = matchItems(
    itemsA,
    itemsB,
    (exp) => `${normalizeKey(exp.role)}|${normalizeKey(exp.company)}`
  );
  for (const exp of added) {
    entries.push({ kind: 'added', label: experienceLabel(exp) });
  }
  for (const exp of removed) {
    entries.push({ kind: 'removed', label: experienceLabel(exp) });
  }
  for (const { a: before, b: after } of matched) {
    const changed = changedFieldKeys(before, after, EXPERIENCE_FIELDS);
    if (changed.length === 0) continue;
    entries.push({
      kind: 'modified',
      label: experienceLabel(before),
      detail: changed.map((key) => fieldLabel(labels, key)).join(' · '),
    });
  }
  return entries;
}

function educationLabel(edu: { degree?: string; school?: string }): string {
  const degree = asText(edu.degree);
  const school = asText(edu.school);
  if (degree && school) return `${degree} — ${school}`;
  return degree || school || '—';
}

function diffEducation(a: ResumeData, b: ResumeData, labels: Record<string, string>): DiffEntry[] {
  const entries: DiffEntry[] = [];
  const itemsA = safeArray(a.education);
  const itemsB = safeArray(b.education);
  const { matched, added, removed } = matchItems(
    itemsA,
    itemsB,
    (edu) => `${normalizeKey(edu.degree)}|${normalizeKey(edu.school)}`
  );
  for (const edu of added) {
    entries.push({ kind: 'added', label: educationLabel(edu) });
  }
  for (const edu of removed) {
    entries.push({ kind: 'removed', label: educationLabel(edu) });
  }
  for (const { a: before, b: after } of matched) {
    const changed = changedFieldKeys(before, after, EDUCATION_FIELDS);
    if (changed.length === 0) continue;
    entries.push({
      kind: 'modified',
      label: educationLabel(before),
      detail: changed.map((key) => fieldLabel(labels, key)).join(' · '),
    });
  }
  return entries;
}

function diffSkills(a: ResumeData, b: ResumeData): DiffEntry[] {
  const entries: DiffEntry[] = [];
  const { added, removed } = listDiffByName(
    safeArray(a.skills),
    safeArray(b.skills),
    (skill) => skill?.name
  );
  for (const skill of added) {
    entries.push({ kind: 'added', label: asText(skill?.name) || '—' });
  }
  for (const skill of removed) {
    entries.push({ kind: 'removed', label: asText(skill?.name) || '—' });
  }
  return entries;
}

function diffLanguages(a: ResumeData, b: ResumeData, labels: Record<string, string>): DiffEntry[] {
  const entries: DiffEntry[] = [];
  const { matched, added, removed } = matchItems(
    safeArray(a.resumeLanguages),
    safeArray(b.resumeLanguages),
    (lang) => normalizeKey(lang.name)
  );
  for (const lang of added) {
    entries.push({ kind: 'added', label: asText(lang.name) || '—' });
  }
  for (const lang of removed) {
    entries.push({ kind: 'removed', label: asText(lang.name) || '—' });
  }
  for (const { a: before, b: after } of matched) {
    const changed = changedFieldKeys(before, after, LANGUAGE_FIELDS);
    if (changed.length === 0) continue;
    const detail = changed
      .map(
        (key) =>
          `${fieldLabel(labels, key)}: ${displayValue((before as unknown as Record<string, unknown>)[key])} ${ARROW} ${displayValue((after as unknown as Record<string, unknown>)[key])}`
      )
      .join(' · ');
    entries.push({
      kind: 'modified',
      label: asText(before.name) || asText(after.name) || '—',
      detail,
    });
  }
  return entries;
}

function diffProjects(a: ResumeData, b: ResumeData, labels: Record<string, string>): DiffEntry[] {
  const entries: DiffEntry[] = [];
  const itemsA = safeArray(a.projects);
  const itemsB = safeArray(b.projects);
  const { matched, added, removed } = matchItems(
    itemsA,
    itemsB,
    (project) => normalizeKey(project.name)
  );
  const projectLabel = (project: { name?: string }) => asText(project.name) || '—';
  for (const project of added) {
    entries.push({ kind: 'added', label: projectLabel(project) });
  }
  for (const project of removed) {
    entries.push({ kind: 'removed', label: projectLabel(project) });
  }
  for (const { a: before, b: after } of matched) {
    const changed = changedFieldKeys(before, after, PROJECT_FIELDS);
    if (changed.length === 0) continue;
    entries.push({
      kind: 'modified',
      label: projectLabel(before),
      detail: changed.map((key) => fieldLabel(labels, key)).join(' · '),
    });
  }
  return entries;
}

function diffInterests(a: ResumeData, b: ResumeData): DiffEntry[] {
  const entries: DiffEntry[] = [];
  const { added, removed } = listDiffByName(
    safeArray(a.interests),
    safeArray(b.interests),
    (interest) => interest?.name
  );
  for (const interest of added) {
    entries.push({ kind: 'added', label: asText(interest?.name) || '—' });
  }
  for (const interest of removed) {
    entries.push({ kind: 'removed', label: asText(interest?.name) || '—' });
  }
  return entries;
}

function diffTargetJob(a: ResumeData, b: ResumeData, labels: Record<string, string>): DiffEntry[] {
  const entries: DiffEntry[] = [];
  if (!isEqualValue(a.targetJobTitle, b.targetJobTitle)) {
    entries.push({
      kind: 'modified',
      label: fieldLabel(labels, 'targetJobTitle'),
      detail: `${displayValue(a.targetJobTitle)} ${ARROW} ${displayValue(b.targetJobTitle)}`,
    });
  }
  if (!isEqualValue(a.targetJobDescription, b.targetJobDescription)) {
    entries.push({
      kind: 'modified',
      label: fieldLabel(labels, 'targetJobDescription'),
      detail: formatWordCountDelta(a.targetJobDescription, b.targetJobDescription),
    });
  }
  return entries;
}

function safeResume(data: ResumeData | undefined | null): ResumeData {
  return (data ?? {}) as ResumeData;
}

/**
 * Compare deux versions de CV (`a` = référence/ancienne, `b` = nouvelle) et
 * retourne les sections de différences dans un ordre stable.
 */
export function diffResumeVersions(
  aInput: ResumeData | undefined | null,
  bInput: ResumeData | undefined | null,
  options: VersionDiffOptions = {}
): VersionDiffResult {
  const a = safeResume(aInput);
  const b = safeResume(bInput);
  const labels = options.fieldLabels ?? {};

  const sections: DiffSection[] = [];
  pushSection(sections, 'identity', diffIdentity(a, b, labels));
  pushSection(sections, 'summary', diffSummary(a, b, labels));
  pushSection(sections, 'experience', diffExperience(a, b, labels));
  pushSection(sections, 'education', diffEducation(a, b, labels));
  pushSection(sections, 'skills', diffSkills(a, b));
  pushSection(sections, 'languages', diffLanguages(a, b, labels));
  pushSection(sections, 'projects', diffProjects(a, b, labels));
  pushSection(sections, 'interests', diffInterests(a, b));
  pushSection(sections, 'targetJob', diffTargetJob(a, b, labels));

  const totalChanges = sections.reduce((sum, section) => sum + section.count, 0);
  return { sections, totalChanges, hasChanges: totalChanges > 0 };
}
