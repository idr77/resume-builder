import type {
  Education,
  Experience,
  Interest,
  Language,
  Mission,
  Project,
  ResumeData,
  ResumeLanguage,
  Skill,
} from '../types/resume';
import { BillingApiError } from '../types/billing';
import { apiService } from './apiService';
import {
  cleanAndCompactExtractedText,
  extractTextFromDocxBuffer,
  extractTextFromPdfBuffer,
  getFileExtension,
} from './chatAttachmentService';
import { getGeminiApiEndpoint, getSelectedGeminiModel } from './geminiApiService';
import { compressImage } from './imageCompressor';

export const IMPORT_FILE_ACCEPT = '.pdf,.docx,.md,.txt,.json,application/pdf,text/markdown,text/plain,application/json';
export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMPORT_AI_CHARS = 35000;

export type ImportMergeMode = 'merge' | 'replace';

export interface AiExtractedDocument {
  documentType: 'cv' | 'dossier' | 'mixed';
  personalInfo: {
    fullName?: string;
    jobTitle?: string;
    yearsOfExperience?: string;
    email?: string;
    phone?: string;
    location?: string;
    linkedin?: string;
    portfolio?: string;
  };
  summary?: string;
  skills: string[];
  dossierSkills: string[];
  functionalSkills: string[];
  experiences: Array<{
    company: string;
    role: string;
    location?: string;
    startDate: string;
    endDate: string;
    current: boolean;
    description: string;
    detailedDescription: string;
    technicalEnvironment?: string;
    functionalEnvironment?: string;
    missions: Array<{
      title: string;
      period?: string;
      description: string;
      tasks: Array<{
        title: string;
        subtasks: string[];
      }>;
      technicalEnvironment?: string;
      functionalEnvironment?: string;
    }>;
  }>;
  projects: Array<{
    name: string;
    period?: string;
    description: string;
    technicalEnvironment?: string;
    functionalEnvironment?: string;
    link?: string;
  }>;
  education: Array<{
    school: string;
    degree: string;
    startDate: string;
    endDate: string;
    description: string;
  }>;
  languages: Array<{
    name: string;
    level: number;
  }>;
  interests: string[];
}

export interface DocumentImportStats {
  experiencesUpdated: number;
  experiencesAdded: number;
  missionsAdded: number;
  skillsAdded: number;
  dossierSkillsAdded: number;
  functionalSkillsAdded: number;
  projectsAdded: number;
  educationAdded: number;
  languagesAdded: number;
  interestsAdded: number;
  summaryUpdated: boolean;
  yearsUpdated: boolean;
  personalInfoUpdated: boolean;
}

const makeId = (prefix: string): string =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const normKey = (value?: string): string =>
  (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const isFuzzyMatch = (a?: string, b?: string): boolean => {
  const na = normKey(a);
  const nb = normKey(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
};

/**
 * Extracts readable text from an uploaded CV or Dossier de Compétences file
 * (.pdf, .docx, .md, .txt, .json).
 */
export async function extractTextFromImportFile(
  file: File,
  language: Language = 'fr'
): Promise<string> {
  const isFr = language === 'fr';
  if (!file || file.size === 0) {
    throw new Error(isFr ? 'Le fichier sélectionné est vide.' : 'The selected file is empty.');
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error(
      isFr
        ? 'Le fichier dépasse la taille maximale autorisée (10 Mo).'
        : 'File exceeds the maximum allowed size (10 MB).'
    );
  }

  const ext = getFileExtension(file.name);
  if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    const raw = await extractTextFromPdfBuffer(buffer);
    const cleaned = cleanAndCompactExtractedText(raw, { maxChars: MAX_IMPORT_AI_CHARS, language }).text;
    if (!cleaned.trim()) {
      throw new Error(
        isFr
          ? 'Aucun texte exploitable extrait de ce PDF (PDF scanné ou protégé).'
          : 'No readable text could be extracted from this PDF.'
      );
    }
    return cleaned;
  }

  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const raw = extractTextFromDocxBuffer(buffer);
    const cleaned = cleanAndCompactExtractedText(raw, { maxChars: MAX_IMPORT_AI_CHARS, language }).text;
    if (!cleaned.trim()) {
      throw new Error(
        isFr
          ? 'Aucun texte exploitable extrait de ce document Word (.docx).'
          : 'No readable text could be extracted from this Word (.docx) file.'
      );
    }
    return cleaned;
  }

  if (ext === 'md' || ext === 'txt' || ext === 'json') {
    const raw = await file.text();
    if (!raw.trim()) {
      throw new Error(isFr ? 'Le fichier texte est vide.' : 'The text file is empty.');
    }
    return ext === 'json' ? raw.trim() : cleanAndCompactExtractedText(raw, { maxChars: MAX_IMPORT_AI_CHARS, language }).text;
  }

  throw new Error(
    isFr
      ? 'Format non pris en charge. Utilisez un fichier PDF, Word (.docx), Markdown (.md), Texte (.txt) ou JSON.'
      : 'Unsupported format. Please use PDF, Word (.docx), Markdown (.md), Text (.txt), or JSON.'
  );
}

/**
 * Checks whether raw text is a valid ResumeData JSON export and returns a hydrated ResumeData object.
 */
export async function tryParseResumeJsonImport(
  rawText: string,
  currentResume: ResumeData
): Promise<ResumeData | null> {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{')) return null;

  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || !parsed.personalInfo) {
      return null;
    }

    let photoUrl = parsed.personalInfo.photoUrl;
    if (photoUrl && typeof photoUrl === 'string' && photoUrl.startsWith('data:image/') && photoUrl.length > 70000) {
      try {
        photoUrl = await compressImage(photoUrl);
      } catch {
        // Keep original photoUrl if compression fails
      }
    }

    return {
      ...currentResume,
      ...parsed,
      personalInfo: {
        ...currentResume.personalInfo,
        ...parsed.personalInfo,
        photoUrl: photoUrl ?? currentResume.personalInfo.photoUrl,
      },
      language: currentResume.language,
    };
  } catch {
    return null;
  }
}

/**
 * Builds the system and user prompts for AI-powered CV / Dossier de Compétences extraction.
 */
export function buildDocumentImportPrompts(rawText: string, language: Language): {
  systemPrompt: string;
  userPrompt: string;
} {
  const compactText =
    rawText.length > MAX_IMPORT_AI_CHARS
      ? `${rawText.slice(0, MAX_IMPORT_AI_CHARS - 1).trimEnd()}…`
      : rawText;

  const systemPrompt = `You are a precision CV and French "Dossier de Compétences" (DC) structured data extractor.
Your job is to extract EVERY piece of information faithfully from the provided document into a single strict JSON object matching the exact schema below.

CRITICAL RULES:
1. Return ONLY raw valid JSON (no markdown \`\`\`json fences, no commentary).
2. Preserve the original language of the document content (do NOT translate experiences/skills).
3. Never invent or hallucinate data not present in the document. Use "" or [] for missing fields.
4. Distinguish clearly between:
   - "description": concise CV bullet points summarizing the role (if it's a CV or short summary). Leave "" if the document is a detailed DC with missions.
   - "detailedDescription": the CONTEXT paragraph of an experience (team size, department, project overview/stakes, e.g. "Au sein du département IHM... Le projet visait à..."). Do NOT duplicate the mission bullet list here.
   - "missions": detailed sub-missions/projects within an experience (very common in consulting/ESN Dossiers de Compétences, e.g. "Mission chez Airbus...", "Mise en place d'interacteurs..."). Each mission has:
     - "title": mission title
     - "period": mission dates if specified (e.g. "Janv 2026 – Mar 2026")
     - "description": optional short mission intro
     - "tasks": array of { "title": string, "subtasks": string[] } for bullet points and nested sub-bullets
     - "technicalEnvironment": comma-separated technologies, languages, frameworks, tools, OS, DB, CI, methods for that mission
     - "functionalEnvironment": functional context / business domain for that mission
   - Experience-level "technicalEnvironment" and "functionalEnvironment" when listed at the experience level.
5. Technical skills:
   - "skills": concise list of top 8-15 core skills for a 1-page CV.
   - "dossierSkills": exhaustive flat list of ALL technical skills, languages, software, frameworks, OS, databases, and methodologies mentioned in the skills section.
   - "functionalSkills": functional / soft skills (e.g. "Agile", "Chiffrages", "Résolution de problèmes", "Esprit d'équipe"...).
6. Projects: extract personal projects and university/student projects into "projects" with "name", "period", "description", "technicalEnvironment", "functionalEnvironment".
7. Languages: level must be 1 (Notions/Basic), 2 (Intermédiaire/Intermediate), or 3 (Courant/Bilingue/Fluent/Native).
8. Output language hint for fallback labels: ${language === 'fr' ? 'French' : 'English'}.

EXACT JSON SCHEMA:
{
  "documentType": "cv" | "dossier" | "mixed",
  "personalInfo": {
    "fullName": string,
    "jobTitle": string,
    "yearsOfExperience": string,
    "email": string,
    "phone": string,
    "location": string,
    "linkedin": string,
    "portfolio": string
  },
  "summary": string,
  "skills": string[],
  "dossierSkills": string[],
  "functionalSkills": string[],
  "experiences": [
    {
      "company": string,
      "role": string,
      "location": string,
      "startDate": string,
      "endDate": string,
      "current": boolean,
      "description": string,
      "detailedDescription": string,
      "technicalEnvironment": string,
      "functionalEnvironment": string,
      "missions": [
        {
          "title": string,
          "period": string,
          "description": string,
          "tasks": [
            {
              "title": string,
              "subtasks": string[]
            }
          ],
          "technicalEnvironment": string,
          "functionalEnvironment": string
        }
      ]
    }
  ],
  "projects": [
    {
      "name": string,
      "period": string,
      "description": string,
      "technicalEnvironment": string,
      "functionalEnvironment": string,
      "link": string
    }
  ],
  "education": [
    {
      "school": string,
      "degree": string,
      "startDate": string,
      "endDate": string,
      "description": string
    }
  ],
  "languages": [
    {
      "name": string,
      "level": 1 | 2 | 3
    }
  ],
  "interests": string[]
}`;

  const userPrompt = `Extract all structured CV / Dossier de Compétences fields from the following document:\n\n${compactText}`;

  return { systemPrompt, userPrompt };
}

/**
 * Parses and normalizes raw JSON text returned by the LLM into a safe `AiExtractedDocument`.
 */
export function normalizeAiExtractedDocument(rawJsonResponse: string): AiExtractedDocument {
  const cleaned = rawJsonResponse
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const jsonStart = cleaned.indexOf('{');
  const jsonEnd = cleaned.lastIndexOf('}');
  const slice = jsonStart >= 0 && jsonEnd > jsonStart ? cleaned.slice(jsonStart, jsonEnd + 1) : cleaned;

  const parsed = JSON.parse(slice) as Record<string, unknown>;
  const asString = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
  const asStringArray = (v: unknown): string[] =>
    Array.isArray(v)
      ? v.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
      : [];

  const rawPersonal =
    parsed.personalInfo && typeof parsed.personalInfo === 'object'
      ? (parsed.personalInfo as Record<string, unknown>)
      : {};

  const docType =
    parsed.documentType === 'cv' || parsed.documentType === 'dossier' || parsed.documentType === 'mixed'
      ? parsed.documentType
      : 'mixed';

  const rawExps = Array.isArray(parsed.experiences) ? parsed.experiences : [];
  const experiences = rawExps
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((exp) => {
      const rawMissions = Array.isArray(exp.missions) ? exp.missions : [];
      const missions = rawMissions
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .map((m) => {
          const rawTasks = Array.isArray(m.tasks) ? m.tasks : [];
          const tasks = rawTasks
            .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
            .map((t) => ({
              title: asString(t.title),
              subtasks: asStringArray(t.subtasks),
            }))
            .filter((t) => Boolean(t.title));

          return {
            title: asString(m.title),
            period: asString(m.period) || undefined,
            description: asString(m.description),
            tasks,
            technicalEnvironment: asString(m.technicalEnvironment) || undefined,
            functionalEnvironment: asString(m.functionalEnvironment) || undefined,
          };
        })
        .filter((m) => Boolean(m.title || m.description || m.tasks.length > 0));

      return {
        company: asString(exp.company),
        role: asString(exp.role),
        location: asString(exp.location) || undefined,
        startDate: asString(exp.startDate),
        endDate: asString(exp.endDate),
        current: Boolean(exp.current),
        description: asString(exp.description),
        detailedDescription: asString(exp.detailedDescription),
        technicalEnvironment: asString(exp.technicalEnvironment) || undefined,
        functionalEnvironment: asString(exp.functionalEnvironment) || undefined,
        missions,
      };
    })
    .filter((exp) => Boolean(exp.company || exp.role || exp.missions.length > 0 || exp.detailedDescription));

  const rawProjects = Array.isArray(parsed.projects) ? parsed.projects : [];
  const projects = rawProjects
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p) => ({
      name: asString(p.name),
      period: asString(p.period) || undefined,
      description: asString(p.description),
      technicalEnvironment: asString(p.technicalEnvironment) || undefined,
      functionalEnvironment: asString(p.functionalEnvironment) || undefined,
      link: asString(p.link) || undefined,
    }))
    .filter((p) => Boolean(p.name));

  const rawEdu = Array.isArray(parsed.education) ? parsed.education : [];
  const education = rawEdu
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .map((e) => ({
      school: asString(e.school),
      degree: asString(e.degree),
      startDate: asString(e.startDate),
      endDate: asString(e.endDate),
      description: asString(e.description),
    }))
    .filter((e) => Boolean(e.degree || e.school));

  const rawLangs = Array.isArray(parsed.languages) ? parsed.languages : [];
  const languages = rawLangs
    .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
    .map((l) => {
      const numLevel = typeof l.level === 'number' ? Math.round(l.level) : 2;
      return {
        name: asString(l.name),
        level: Math.min(3, Math.max(1, numLevel)),
      };
    })
    .filter((l) => Boolean(l.name));

  return {
    documentType: docType,
    personalInfo: {
      fullName: asString(rawPersonal.fullName) || undefined,
      jobTitle: asString(rawPersonal.jobTitle) || undefined,
      yearsOfExperience: asString(rawPersonal.yearsOfExperience) || undefined,
      email: asString(rawPersonal.email) || undefined,
      phone: asString(rawPersonal.phone) || undefined,
      location: asString(rawPersonal.location) || undefined,
      linkedin: asString(rawPersonal.linkedin) || undefined,
      portfolio: asString(rawPersonal.portfolio) || undefined,
    },
    summary: asString(parsed.summary) || undefined,
    skills: asStringArray(parsed.skills),
    dossierSkills: asStringArray(parsed.dossierSkills),
    functionalSkills: asStringArray(parsed.functionalSkills),
    experiences,
    projects,
    education,
    languages,
    interests: asStringArray(parsed.interests),
  };
}

/**
 * Calls the configured LLM (Cloud proxy when authenticated, or direct Gemini BYOK)
 * to extract a structured CV / Dossier de Compétences from raw text.
 */
export async function parseDocumentWithAi(
  rawText: string,
  language: Language = 'fr'
): Promise<AiExtractedDocument> {
  const isFr = language === 'fr';
  if (!rawText.trim()) {
    throw new Error(isFr ? 'Aucun texte à analyser.' : 'No text to analyze.');
  }

  const { systemPrompt, userPrompt } = buildDocumentImportPrompts(rawText, language);
  const activeModel = getSelectedGeminiModel();
  const localApiKey = localStorage.getItem('gemini_api_key')?.trim() || '';

  let isCloudConnected = false;
  try {
    isCloudConnected = (await apiService.checkHealth()) && apiService.isLoggedIn();
  } catch {
    isCloudConnected = false;
  }

  let responseText = '';

  if (isCloudConnected) {
    try {
      responseText = await apiService.proxyLlm(
        systemPrompt,
        userPrompt,
        'GEMINI',
        activeModel,
        undefined,
        'CV_IMPORT'
      );
    } catch (cloudErr) {
      if (cloudErr instanceof BillingApiError) {
        throw cloudErr;
      }
      if (!localApiKey) {
        throw cloudErr;
      }
    }
  }

  if (!responseText) {
    if (!localApiKey) {
      throw new Error(
        isFr
          ? 'Clé API Gemini introuvable. Renseignez votre clé API dans les Paramètres ou connectez-vous au Cloud.'
          : 'Gemini API Key missing. Please add it in Settings or sign in to Cloud.'
      );
    }

    const endpoint = getGeminiApiEndpoint(localApiKey, activeModel);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\n---\n\n${userPrompt}` }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const msg = errorData?.error?.message || `HTTP ${response.status}`;
      throw new Error(
        isFr
          ? `Erreur lors de l'analyse IA : ${msg}`
          : `AI extraction failed: ${msg}`
      );
    }

    const data = await response.json();
    responseText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }

  if (!responseText.trim()) {
    throw new Error(
      isFr
        ? "L'IA n'a renvoyé aucune donnée exploitable."
        : 'AI returned an empty response.'
    );
  }

  try {
    return normalizeAiExtractedDocument(responseText);
  } catch {
    throw new Error(
      isFr
        ? "La réponse de l'IA n'est pas un JSON valide. Veuillez réessayer."
        : 'AI response was not valid JSON. Please try again.'
    );
  }
}

/**
 * Applies an AI-extracted CV or Dossier de Compétences onto `currentResume`
 * either by merging non-destructively (`merge`) or replacing profile sections (`replace`).
 */
export function applyImportedDocumentToResume(
  current: ResumeData,
  extracted: AiExtractedDocument,
  mode: ImportMergeMode = 'merge'
): { next: ResumeData; stats: DocumentImportStats } {
  const stats: DocumentImportStats = {
    experiencesUpdated: 0,
    experiencesAdded: 0,
    missionsAdded: 0,
    skillsAdded: 0,
    dossierSkillsAdded: 0,
    functionalSkillsAdded: 0,
    projectsAdded: 0,
    educationAdded: 0,
    languagesAdded: 0,
    interestsAdded: 0,
    summaryUpdated: false,
    yearsUpdated: false,
    personalInfoUpdated: false,
  };

  const toMissionObjects = (
    missions: AiExtractedDocument['experiences'][number]['missions']
  ): Mission[] =>
    missions.map((m) => ({
      id: makeId('mission-ai'),
      title: m.title,
      period: m.period,
      description: m.description,
      tasks: m.tasks.map((t) => ({
        id: makeId('task-ai'),
        title: t.title,
        subtasks: t.subtasks.length > 0 ? t.subtasks : undefined,
      })),
      technicalEnvironment: m.technicalEnvironment,
      functionalEnvironment: m.functionalEnvironment,
    }));

  if (mode === 'replace') {
    const nextPersonalInfo = {
      ...current.personalInfo,
      fullName: extracted.personalInfo.fullName || current.personalInfo.fullName,
      jobTitle: extracted.personalInfo.jobTitle || current.personalInfo.jobTitle,
      yearsOfExperience: extracted.personalInfo.yearsOfExperience || current.personalInfo.yearsOfExperience,
      email: extracted.personalInfo.email || current.personalInfo.email,
      phone: extracted.personalInfo.phone || current.personalInfo.phone,
      location: extracted.personalInfo.location || current.personalInfo.location,
      linkedin: extracted.personalInfo.linkedin || current.personalInfo.linkedin,
      portfolio: extracted.personalInfo.portfolio || current.personalInfo.portfolio,
    };
    stats.personalInfoUpdated = true;
    stats.yearsUpdated = Boolean(extracted.personalInfo.yearsOfExperience);

    const nextSummary = extracted.summary || current.summary;
    stats.summaryUpdated = Boolean(extracted.summary);

    const cvSkillsSource =
      extracted.skills.length > 0
        ? extracted.skills
        : extracted.dossierSkills.slice(0, 12);
    const nextSkills: Skill[] = cvSkillsSource.map((name) => ({
      id: makeId('sk-ai'),
      name,
    }));
    stats.skillsAdded = nextSkills.length;

    const nextDossierSkills =
      extracted.dossierSkills.length > 0 ? extracted.dossierSkills : extracted.skills;
    stats.dossierSkillsAdded = nextDossierSkills.length;
    stats.functionalSkillsAdded = extracted.functionalSkills.length;

    const nextExperiences: Experience[] = extracted.experiences.map((exp) => {
      const missions = toMissionObjects(exp.missions);
      stats.missionsAdded += missions.length;
      return {
        id: makeId('exp-ai'),
        company: exp.company || 'Entreprise',
        role: exp.role || 'Consultant',
        location: exp.location || '',
        startDate: exp.startDate,
        endDate: exp.endDate,
        current: exp.current,
        description: exp.description,
        detailedDescription: exp.detailedDescription || undefined,
        technicalEnvironment: exp.technicalEnvironment,
        functionalEnvironment: exp.functionalEnvironment,
        missions: missions.length > 0 ? missions : undefined,
        showInCv: true,
      };
    });
    stats.experiencesAdded = nextExperiences.length;

    const nextProjects: Project[] = extracted.projects.map((p) => ({
      id: makeId('proj-ai'),
      name: p.name,
      period: p.period,
      description: p.description,
      technicalEnvironment: p.technicalEnvironment,
      functionalEnvironment: p.functionalEnvironment,
      link: p.link,
    }));
    stats.projectsAdded = nextProjects.length;

    const nextEducation: Education[] = extracted.education.map((e) => ({
      id: makeId('edu-ai'),
      school: e.school,
      degree: e.degree,
      startDate: e.startDate,
      endDate: e.endDate,
      description: e.description,
      showInCv: true,
    }));
    stats.educationAdded = nextEducation.length;

    const nextLanguages: ResumeLanguage[] = extracted.languages.map((l) => ({
      id: makeId('lang-ai'),
      name: l.name,
      level: l.level,
    }));
    stats.languagesAdded = nextLanguages.length;

    const nextInterests: Interest[] = extracted.interests.map((name) => ({
      id: makeId('int-ai'),
      name,
    }));
    stats.interestsAdded = nextInterests.length;

    return {
      next: {
        ...current,
        personalInfo: nextPersonalInfo,
        summary: nextSummary,
        skills: nextSkills.length > 0 ? nextSkills : current.skills,
        dossierSkills: nextDossierSkills,
        functionalSkills: extracted.functionalSkills,
        experience: nextExperiences.length > 0 ? nextExperiences : current.experience,
        projects: nextProjects,
        education: nextEducation.length > 0 ? nextEducation : current.education,
        resumeLanguages: nextLanguages.length > 0 ? nextLanguages : current.resumeLanguages,
        interests: nextInterests.length > 0 ? nextInterests : current.interests,
      },
      stats,
    };
  }

  // MERGE MODE (non-destructive)
  const nextPersonalInfo = { ...current.personalInfo };
  const fillIfEmpty = (
    key: 'fullName' | 'jobTitle' | 'email' | 'phone' | 'location' | 'linkedin' | 'portfolio',
    incoming?: string
  ) => {
    if (incoming && !nextPersonalInfo[key]?.trim()) {
      nextPersonalInfo[key] = incoming;
      stats.personalInfoUpdated = true;
    }
  };
  fillIfEmpty('fullName', extracted.personalInfo.fullName);
  fillIfEmpty('jobTitle', extracted.personalInfo.jobTitle);
  fillIfEmpty('email', extracted.personalInfo.email);
  fillIfEmpty('phone', extracted.personalInfo.phone);
  fillIfEmpty('location', extracted.personalInfo.location);
  fillIfEmpty('linkedin', extracted.personalInfo.linkedin);
  fillIfEmpty('portfolio', extracted.personalInfo.portfolio);

  if (extracted.personalInfo.yearsOfExperience && !nextPersonalInfo.yearsOfExperience?.trim()) {
    nextPersonalInfo.yearsOfExperience = extracted.personalInfo.yearsOfExperience;
    stats.yearsUpdated = true;
  }

  let nextSummary = current.summary;
  if (extracted.summary && !current.summary?.trim()) {
    nextSummary = extracted.summary;
    stats.summaryUpdated = true;
  }

  // Merge CV skills (only if extracted.skills is provided and document is CV/mixed)
  const existingSkillKeys = new Set(current.skills.map((s) => normKey(s.name)));
  const addedSkills: Skill[] = [];
  if (extracted.documentType !== 'dossier') {
    for (const s of extracted.skills) {
      const k = normKey(s);
      if (k && !existingSkillKeys.has(k)) {
        existingSkillKeys.add(k);
        addedSkills.push({ id: makeId('sk-ai'), name: s });
      }
    }
  }
  stats.skillsAdded = addedSkills.length;

  // Merge exhaustive dossierSkills
  const currentDossierSkills = current.dossierSkills || [];
  const existingDossierKeys = new Set(currentDossierSkills.map(normKey));
  const addedDossierSkills: string[] = [];
  const dossierSource =
    extracted.dossierSkills.length > 0 ? extracted.dossierSkills : extracted.skills;
  for (const s of dossierSource) {
    const k = normKey(s);
    if (k && !existingDossierKeys.has(k)) {
      existingDossierKeys.add(k);
      addedDossierSkills.push(s);
    }
  }
  stats.dossierSkillsAdded = addedDossierSkills.length;

  // Merge functionalSkills
  const currentFunc = current.functionalSkills || [];
  const existingFuncKeys = new Set(currentFunc.map(normKey));
  const addedFunc: string[] = [];
  for (const f of extracted.functionalSkills) {
    const k = normKey(f);
    if (k && !existingFuncKeys.has(k)) {
      existingFuncKeys.add(k);
      addedFunc.push(f);
    }
  }
  stats.functionalSkillsAdded = addedFunc.length;

  // Merge experiences
  const nextExperiences: Experience[] = current.experience.map((exp) => ({ ...exp }));
  for (const parsedExp of extracted.experiences) {
    const matchIdx = nextExperiences.findIndex((existing) => {
      if (parsedExp.company && existing.company && isFuzzyMatch(existing.company, parsedExp.company)) {
        return true;
      }
      if (parsedExp.role && existing.role && isFuzzyMatch(existing.role, parsedExp.role)) {
        return true;
      }
      return false;
    });

    if (matchIdx >= 0) {
      const target = nextExperiences[matchIdx];
      let changed = false;
      if (parsedExp.detailedDescription && !target.detailedDescription?.trim()) {
        target.detailedDescription = parsedExp.detailedDescription;
        changed = true;
      }
      if (parsedExp.description && !target.description?.trim()) {
        target.description = parsedExp.description;
        changed = true;
      }
      if (parsedExp.technicalEnvironment && !target.technicalEnvironment?.trim()) {
        target.technicalEnvironment = parsedExp.technicalEnvironment;
        changed = true;
      }
      if (parsedExp.functionalEnvironment && !target.functionalEnvironment?.trim()) {
        target.functionalEnvironment = parsedExp.functionalEnvironment;
        changed = true;
      }
      if (parsedExp.missions.length > 0) {
        const existingMissions = target.missions || [];
        const existingTitles = new Set(existingMissions.map((m) => normKey(m.title)));
        const incomingMissions = toMissionObjects(
          parsedExp.missions.filter((m) => {
            const k = normKey(m.title);
            if (!k || existingTitles.has(k)) return false;
            existingTitles.add(k);
            return true;
          })
        );
        if (incomingMissions.length > 0) {
          target.missions = [...existingMissions, ...incomingMissions];
          stats.missionsAdded += incomingMissions.length;
          changed = true;
        }
      }
      if (changed) stats.experiencesUpdated += 1;
    } else {
      const missions = toMissionObjects(parsedExp.missions);
      stats.missionsAdded += missions.length;
      nextExperiences.push({
        id: makeId('exp-ai'),
        company: parsedExp.company || 'Entreprise',
        role: parsedExp.role || 'Consultant',
        location: parsedExp.location || '',
        startDate: parsedExp.startDate || '',
        endDate: parsedExp.endDate || '',
        current: parsedExp.current,
        description: parsedExp.description,
        detailedDescription: parsedExp.detailedDescription || undefined,
        technicalEnvironment: parsedExp.technicalEnvironment,
        functionalEnvironment: parsedExp.functionalEnvironment,
        missions: missions.length > 0 ? missions : undefined,
        showInCv: current.experience.length === 0 || extracted.documentType === 'cv',
      });
      stats.experiencesAdded += 1;
    }
  }

  // Merge projects
  const currentProjects = current.projects || [];
  const existingProjKeys = new Set(currentProjects.map((p) => normKey(p.name)));
  const addedProjects: Project[] = [];
  for (const p of extracted.projects) {
    const k = normKey(p.name);
    if (k && !existingProjKeys.has(k)) {
      existingProjKeys.add(k);
      addedProjects.push({
        id: makeId('proj-ai'),
        name: p.name,
        period: p.period,
        description: p.description,
        technicalEnvironment: p.technicalEnvironment,
        functionalEnvironment: p.functionalEnvironment,
        link: p.link,
      });
    }
  }
  stats.projectsAdded = addedProjects.length;

  // Merge education
  const addedEdu: Education[] = [];
  for (const e of extracted.education) {
    const alreadyExists = current.education.some(
      (existing) =>
        isFuzzyMatch(existing.degree, e.degree) ||
        (Boolean(existing.endDate && e.endDate) &&
          (existing.endDate.includes(e.endDate) || e.endDate.includes(existing.endDate)) &&
          isFuzzyMatch(existing.school, e.school))
    );
    if (!alreadyExists) {
      addedEdu.push({
        id: makeId('edu-ai'),
        school: e.school,
        degree: e.degree,
        startDate: e.startDate,
        endDate: e.endDate,
        description: e.description,
        showInCv: current.education.length === 0 || extracted.documentType === 'cv',
      });
    }
  }
  stats.educationAdded = addedEdu.length;

  // Merge languages
  const existingLangKeys = new Set(current.resumeLanguages.map((l) => normKey(l.name)));
  const addedLangs: ResumeLanguage[] = [];
  for (const l of extracted.languages) {
    const k = normKey(l.name);
    if (k && !existingLangKeys.has(k)) {
      existingLangKeys.add(k);
      addedLangs.push({
        id: makeId('lang-ai'),
        name: l.name,
        level: l.level,
      });
    }
  }
  stats.languagesAdded = addedLangs.length;

  // Merge interests
  const existingInterestKeys = new Set(current.interests.map((i) => normKey(i.name)));
  const addedInterests: Interest[] = [];
  for (const name of extracted.interests) {
    const k = normKey(name);
    if (k && !existingInterestKeys.has(k)) {
      existingInterestKeys.add(k);
      addedInterests.push({ id: makeId('int-ai'), name });
    }
  }
  stats.interestsAdded = addedInterests.length;

  return {
    next: {
      ...current,
      personalInfo: nextPersonalInfo,
      summary: nextSummary,
      skills: [...current.skills, ...addedSkills],
      dossierSkills: [...currentDossierSkills, ...addedDossierSkills],
      functionalSkills: [...currentFunc, ...addedFunc],
      experience: nextExperiences,
      projects: [...currentProjects, ...addedProjects],
      education: [...current.education, ...addedEdu],
      resumeLanguages: [...current.resumeLanguages, ...addedLangs],
      interests: [...current.interests, ...addedInterests],
    },
    stats,
  };
}
