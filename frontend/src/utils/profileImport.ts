import { strFromU8, unzipSync } from 'fflate';
import type { AiExtractedDocument } from './aiDocumentImportService';

export type ProfileImportErrorCode =
  | 'fileTooLarge'
  | 'unsupportedFile'
  | 'emptyFile'
  | 'invalidZip'
  | 'noLinkedInData'
  | 'githubNotFound'
  | 'githubRateLimit'
  | 'githubNetwork'
  | 'fetchFailed';

/**
 * Erreur typée du module d'import de profil en ligne (LinkedIn / GitHub).
 * Le code permet à l'interface d'afficher un message pédagogique localisé.
 */
export class ProfileImportError extends Error {
  code: ProfileImportErrorCode;

  constructor(code: ProfileImportErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'ProfileImportError';
    this.code = code;
  }
}

export const MAX_PROFILE_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

interface CsvTable {
  headers: string[];
  rows: string[][];
}

const emptyDocument = (): AiExtractedDocument => ({
  documentType: 'cv',
  personalInfo: {},
  summary: '',
  skills: [],
  dossierSkills: [],
  functionalSkills: [],
  experiences: [],
  projects: [],
  education: [],
  languages: [],
  interests: [],
});

const normalizeHeader = (value: string): string =>
  value
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const normalizeKey = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const cleanValue = (value?: string): string => (value ?? '').replace(/\s+/g, ' ').trim();

/**
 * Parseur CSV local robuste : gère le BOM, les guillemets, les virgules
 * internes, les guillemets échappés (`""`) et les retours à la ligne inclus.
 */
export function parseCsv(text: string): CsvTable {
  const input = text.replace(/^\uFEFF/, '');
  const allRows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushRow = () => {
    currentRow.push(field);
    field = '';
    if (currentRow.some((cell) => cell.trim() !== '') || currentRow.length > 1) {
      allRows.push(currentRow);
    }
    currentRow = [];
  };

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') {
        i += 1;
      }
      pushRow();
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || currentRow.length > 0) {
    pushRow();
  }

  if (allRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = allRows[0].map(normalizeHeader);
  const rows = allRows.slice(1).map((row) => {
    const padded = [...row];
    while (padded.length < headers.length) padded.push('');
    return padded;
  });

  return { headers, rows };
}

const getCell = (
  table: CsvTable,
  row: string[],
  candidates: string[]
): string => {
  for (const candidate of candidates) {
    const idx = table.headers.indexOf(normalizeHeader(candidate));
    if (idx >= 0) {
      const value = cleanValue(row[idx]);
      if (value) return value;
    }
  }
  return '';
};

const hasAnyHeader = (table: CsvTable, candidates: string[]): boolean =>
  candidates.some((candidate) => table.headers.includes(normalizeHeader(candidate)));

const isCurrentPosition = (finishedOn: string): boolean => {
  const normalized = normalizeKey(finishedOn);
  return (
    !normalized ||
    normalized === 'present' ||
    normalized === 'current' ||
    normalized === 'now' ||
    normalized === 'today' ||
    normalized === 'presente' ||
    normalized === 'aujourd hui'
  );
};

const mapProfileRow = (doc: AiExtractedDocument, table: CsvTable, row: string[]) => {
  const firstName = getCell(table, row, ['First Name', 'Prénom']);
  const lastName = getCell(table, row, ['Last Name', 'Nom']);
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
  const headline = getCell(table, row, ['Headline', 'Titre']);
  const location = getCell(table, row, ['Geo Location', 'Location', 'Localisation']);
  const summary = getCell(table, row, ['Summary', 'Résumé']);
  const email = getCell(table, row, ['Email Address', 'Email']);
  const phone = getCell(table, row, ['Phone Numbers', 'Phone Number', 'Phone', 'Mobile Phone']);
  const linkedin = getCell(table, row, ['Public Profile URL', 'LinkedIn']);

  if (fullName) doc.personalInfo.fullName = fullName;
  if (headline) doc.personalInfo.jobTitle = headline;
  if (location) doc.personalInfo.location = location;
  if (summary) doc.summary = summary;
  if (email) doc.personalInfo.email = email;
  if (phone) doc.personalInfo.phone = phone;
  if (linkedin) doc.personalInfo.linkedin = linkedin;
};

const mapPositionsRows = (doc: AiExtractedDocument, table: CsvTable) => {
  for (const row of table.rows) {
    const company = getCell(table, row, ['Company Name', 'Company']);
    const role = getCell(table, row, ['Title', 'Position', 'Role']);
    const location = getCell(table, row, ['Location']);
    const startedOn = getCell(table, row, ['Started On', 'Start Date']);
    const finishedOn = getCell(table, row, ['Finished On', 'End Date']);
    const description = getCell(table, row, ['Description']);

    if (!company && !role) continue;

    const current = isCurrentPosition(finishedOn);
    doc.experiences.push({
      company,
      role,
      location: location || undefined,
      startDate: startedOn,
      endDate: finishedOn,
      current,
      description,
      detailedDescription: '',
      missions: [],
    });
  }
};

const mapEducationRows = (doc: AiExtractedDocument, table: CsvTable) => {
  for (const row of table.rows) {
    const school = getCell(table, row, ['School Name', 'School']);
    const degree =
      getCell(table, row, ['Degree Name', 'Degree']) ||
      getCell(table, row, ['Field Of Study', 'Field of Study']);
    const startDate = getCell(table, row, ['Start Date', 'Started On']);
    const endDate = getCell(table, row, ['End Date', 'Finished On']);
    const description =
      getCell(table, row, ['Description', 'Notes']) ||
      getCell(table, row, ['Activities and Societies']);

    if (!school && !degree) continue;

    doc.education.push({
      school,
      degree,
      startDate,
      endDate,
      description,
    });
  }
};

const mapSkillsRows = (doc: AiExtractedDocument, table: CsvTable) => {
  for (const row of table.rows) {
    const name = getCell(table, row, ['Name', 'Skill']);
    if (!name) continue;
    doc.skills.push(name);
    doc.dossierSkills.push(name);
  }
};

const mapLanguagesRows = (doc: AiExtractedDocument, table: CsvTable) => {
  for (const row of table.rows) {
    const name = getCell(table, row, ['Name', 'Language']);
    if (!name) continue;
    doc.languages.push({ name, level: 2 });
  }
};

const dedupeStrings = (values: string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = normalizeKey(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
};

const finalizeDocument = (doc: AiExtractedDocument): AiExtractedDocument => {
  const skills = dedupeStrings(doc.skills);
  const dossierSkills = dedupeStrings(doc.dossierSkills.length > 0 ? doc.dossierSkills : skills);
  const seenLangs = new Set<string>();
  const languages = doc.languages.filter((lang) => {
    const key = normalizeKey(lang.name);
    if (!key || seenLangs.has(key)) return false;
    seenLangs.add(key);
    return true;
  });

  return {
    ...doc,
    personalInfo: { ...doc.personalInfo },
    skills,
    dossierSkills,
    languages,
  };
};

const hasUsableData = (doc: AiExtractedDocument): boolean => {
  const info = doc.personalInfo;
  const hasProfile =
    Boolean(info.fullName) ||
    Boolean(info.jobTitle) ||
    Boolean(info.location) ||
    Boolean(info.email) ||
    Boolean(info.phone) ||
    Boolean(info.linkedin) ||
    Boolean(info.portfolio) ||
    Boolean(doc.summary?.trim());
  return (
    hasProfile ||
    doc.experiences.length > 0 ||
    doc.education.length > 0 ||
    doc.skills.length > 0 ||
    doc.languages.length > 0
  );
};

type LinkedInCsvKind = 'positions' | 'profile' | 'skills' | 'education' | 'languages';

const detectCsvKind = (table: CsvTable): LinkedInCsvKind | null => {
  if (table.headers.length === 0) return null;

  if (
    hasAnyHeader(table, ['Company Name']) ||
    (hasAnyHeader(table, ['Title']) &&
      hasAnyHeader(table, ['Started On', 'Finished On', 'Start Date', 'End Date']))
  ) {
    return 'positions';
  }

  if (
    hasAnyHeader(table, ['First Name', 'Last Name', 'Headline', 'Geo Location']) &&
    !hasAnyHeader(table, ['Company Name'])
  ) {
    return 'profile';
  }

  if (hasAnyHeader(table, ['School Name', 'Degree Name', 'Field Of Study'])) {
    return 'education';
  }

  if (hasAnyHeader(table, ['Proficiency'])) {
    return 'languages';
  }

  if (table.headers.length === 1 && table.headers[0] === 'name') {
    return 'skills';
  }

  return null;
};

const applyTableByKind = (
  doc: AiExtractedDocument,
  kind: LinkedInCsvKind,
  table: CsvTable
) => {
  switch (kind) {
    case 'positions':
      mapPositionsRows(doc, table);
      break;
    case 'profile':
      if (table.rows.length > 0) mapProfileRow(doc, table, table.rows[0]);
      break;
    case 'skills':
      mapSkillsRows(doc, table);
      break;
    case 'education':
      mapEducationRows(doc, table);
      break;
    case 'languages':
      mapLanguagesRows(doc, table);
      break;
  }
};

const detectKindFromFileName = (fileName: string): LinkedInCsvKind | null => {
  const base = fileName
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    ?.toLowerCase()
    .replace(/\.csv$/, '') ?? '';
  if (base === 'positions') return 'positions';
  if (base === 'profile') return 'profile';
  if (base === 'skills') return 'skills';
  if (base === 'education') return 'education';
  if (base === 'languages') return 'languages';
  return null;
};

const KNOWN_LINKEDIN_FILES: LinkedInCsvKind[] = [
  'positions',
  'profile',
  'skills',
  'education',
  'languages',
];

/**
 * Extrait un `AiExtractedDocument` depuis une archive ZIP d'export LinkedIn.
 * Seuls `Positions.csv`, `Profile.csv`, `Skills.csv`, `Education.csv` et
 * `Languages.csv` sont lus (recherche insensible à la casse dans le chemin).
 */
export function parseLinkedInZip(buffer: ArrayBuffer): AiExtractedDocument {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(buffer));
  } catch {
    throw new ProfileImportError('invalidZip');
  }

  const doc = emptyDocument();

  for (const [path, data] of Object.entries(entries)) {
    const normalizedPath = path.replace(/\\/g, '/').toLowerCase();
    if (!normalizedPath.endsWith('.csv')) continue;
    const baseName = normalizedPath.split('/').pop() ?? '';
    const kind = KNOWN_LINKEDIN_FILES.find((candidate) => `${candidate}.csv` === baseName);
    if (!kind) continue;

    const text = strFromU8(data);
    const table = parseCsv(text);
    applyTableByKind(doc, kind, table);
  }

  const finalized = finalizeDocument(doc);
  if (!hasUsableData(finalized)) {
    throw new ProfileImportError('noLinkedInData');
  }
  return finalized;
}

/**
 * Extrait un `AiExtractedDocument` depuis un fichier CSV LinkedIn unique
 * (Positions, Profile, Skills, Education ou Languages).
 */
export function parseLinkedInCsv(fileName: string, text: string): AiExtractedDocument {
  const table = parseCsv(text);
  if (table.headers.length === 0) {
    throw new ProfileImportError('unsupportedFile');
  }

  const kind = detectCsvKind(table) ?? detectKindFromFileName(fileName);
  if (!kind) {
    throw new ProfileImportError('unsupportedFile');
  }

  const doc = emptyDocument();
  applyTableByKind(doc, kind, table);

  const finalized = finalizeDocument(doc);
  if (!hasUsableData(finalized)) {
    throw new ProfileImportError('unsupportedFile');
  }
  return finalized;
}

/**
 * Charge un export LinkedIn (.zip ou .csv), vérifie sa taille/extension
 * puis délègue le parsing au format détecté.
 */
export async function parseLinkedInExportFile(
  file: File,
  _language?: 'fr' | 'en'
): Promise<AiExtractedDocument> {
  void _language;
  if (!file) {
    throw new ProfileImportError('emptyFile');
  }
  if (file.size > MAX_PROFILE_IMPORT_FILE_BYTES) {
    throw new ProfileImportError('fileTooLarge');
  }
  if (file.size === 0) {
    throw new ProfileImportError('emptyFile');
  }

  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  if (ext === 'zip') {
    let buffer: ArrayBuffer;
    try {
      buffer = await file.arrayBuffer();
    } catch {
      throw new ProfileImportError('invalidZip');
    }
    return parseLinkedInZip(buffer);
  }
  if (ext === 'csv') {
    const text = await file.text();
    return parseLinkedInCsv(file.name, text);
  }

  throw new ProfileImportError('unsupportedFile');
}

/**
 * Délègue l'import d'un fichier de profil (export LinkedIn ZIP/CSV).
 */
export async function importProfileFromFile(file: File): Promise<AiExtractedDocument> {
  return parseLinkedInExportFile(file);
}

interface GitHubUserResponse {
  login?: string;
  name?: string | null;
  bio?: string | null;
  location?: string | null;
  blog?: string | null;
  company?: string | null;
  html_url?: string;
  [key: string]: unknown;
}

interface GitHubRepoResponse {
  name?: string;
  description?: string | null;
  html_url?: string;
  fork?: boolean;
  language?: string | null;
  topics?: string[];
  stargazers_count?: number;
  updated_at?: string;
  created_at?: string;
  [key: string]: unknown;
}

/**
 * Normalise un pseudo GitHub saisi : retire `@`, une éventuelle URL
 * `https://github.com/...` et les segments de chemin superflus.
 */
export function normalizeGitHubUsername(input: string): string {
  let value = input.trim();
  if (!value) return '';
  value = value.replace(/^@+/, '');
  value = value.replace(/^https?:\/\/(www\.)?github\.com\//i, '');
  value = value.replace(/^(www\.)?github\.com\//i, '');
  value = value.split(/[/?#]/)[0];
  return value.trim();
}

const fetchGitHubJson = async <T>(url: string): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });
  } catch {
    throw new ProfileImportError('githubNetwork');
  }

  if (response.status === 404) {
    throw new ProfileImportError('githubNotFound');
  }
  if (response.status === 403 || response.status === 429) {
    throw new ProfileImportError('githubRateLimit');
  }
  if (!response.ok) {
    throw new ProfileImportError('fetchFailed');
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ProfileImportError('fetchFailed');
  }
};

const normalizeWebsiteUrl = (value?: string | null): string | undefined => {
  const trimmed = cleanValue(value ?? '');
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
};

const getRepoYear = (repo: GitHubRepoResponse): string =>
  (repo.updated_at || repo.created_at || '').slice(0, 4);

/**
 * Récupère un profil GitHub public (profil + dépôts) via l'API publique
 * sans authentification et le convertit en `AiExtractedDocument`.
 */
export async function fetchGitHubProfile(username: string): Promise<AiExtractedDocument> {
  const normalized = normalizeGitHubUsername(username);
  if (!normalized) {
    throw new ProfileImportError('githubNotFound');
  }

  const encoded = encodeURIComponent(normalized);
  const user = await fetchGitHubJson<GitHubUserResponse>(
    `https://api.github.com/users/${encoded}`
  );
  const reposRaw = await fetchGitHubJson<unknown>(
    `https://api.github.com/users/${encoded}/repos?per_page=100&sort=updated`
  );
  const repos = Array.isArray(reposRaw) ? (reposRaw as GitHubRepoResponse[]) : [];

  const ownRepos = repos.filter((repo) => repo && typeof repo === 'object' && !repo.fork);

  // Compétences : langages triés par fréquence (top 12) + topics dédupliqués.
  const languageCounts = new Map<string, { label: string; count: number }>();
  for (const repo of ownRepos) {
    const language = cleanValue(repo.language ?? '');
    if (!language) continue;
    const key = normalizeKey(language);
    const existing = languageCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      languageCounts.set(key, { label: language, count: 1 });
    }
  }

  const topLanguages = Array.from(languageCounts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 12)
    .map((entry) => entry.label);

  const seenSkillKeys = new Set(topLanguages.map(normalizeKey));
  const skillValues = [...topLanguages];
  for (const repo of ownRepos) {
    const topics = Array.isArray(repo.topics) ? repo.topics : [];
    for (const topic of topics) {
      const label = cleanValue(String(topic ?? ''));
      const key = normalizeKey(label);
      if (!label || seenSkillKeys.has(key)) continue;
      seenSkillKeys.add(key);
      skillValues.push(label);
    }
  }

  const sortedProjects = [...ownRepos]
    .sort((a, b) => {
      const starsDiff = (b.stargazers_count ?? 0) - (a.stargazers_count ?? 0);
      if (starsDiff !== 0) return starsDiff;
      return (b.updated_at ?? '').localeCompare(a.updated_at ?? '');
    })
    .slice(0, 6);

  const projects = sortedProjects
    .filter((repo) => Boolean(cleanValue(repo.name ?? '')))
    .map((repo) => {
      const language = cleanValue(repo.language ?? '');
      const topics = Array.isArray(repo.topics)
        ? repo.topics.map((topic) => cleanValue(String(topic ?? ''))).filter(Boolean)
        : [];
      const tech = language || topics.join(', ');
      return {
        name: cleanValue(repo.name ?? ''),
        period: getRepoYear(repo) || undefined,
        description: cleanValue(repo.description ?? ''),
        technicalEnvironment: tech || undefined,
        functionalEnvironment: undefined,
        link: cleanValue(repo.html_url ?? '') || undefined,
      };
    });

  const fullName = cleanValue(user.name ?? '') || cleanValue(user.login ?? '') || normalized;
  const location = cleanValue(user.location ?? '');
  const bio = cleanValue(user.bio ?? '');
  const portfolio = normalizeWebsiteUrl(user.blog);

  const document: AiExtractedDocument = {
    documentType: 'cv',
    personalInfo: {
      fullName,
      jobTitle: '',
      location: location || undefined,
      linkedin: undefined,
      portfolio,
    },
    summary: bio,
    skills: skillValues,
    dossierSkills: [...skillValues],
    functionalSkills: [],
    experiences: [],
    projects,
    education: [],
    languages: [],
    interests: [],
  };

  return document;
}
