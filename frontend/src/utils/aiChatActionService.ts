import type {
  Education,
  Experience,
  Mission,
  Project,
  ResumeData,
  ResumeLanguage,
} from '../types/resume';
import type {
  ApplicationStatus,
  CareerTrackingData,
  InterviewStep,
  JobApplication,
} from '../types/tracker';

export type AiChatMode = 'coach' | 'action';

export const AI_CHAT_MODE_STORAGE_KEY = 'ats_ai_chat_mode';
export const AI_APPLICATIONS_UPDATED_EVENT = 'ats_applications_updated';

export interface ExperiencePatch {
  id?: string;
  matchCompany?: string;
  matchRole?: string;
  company?: string;
  role?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  current?: boolean;
  description?: string;
  detailedDescription?: string;
  technicalEnvironment?: string;
  functionalEnvironment?: string;
  showInCv?: boolean;
  addMissions?: Array<{
    title: string;
    period?: string;
    description: string;
    technicalEnvironment?: string;
    functionalEnvironment?: string;
    tasks?: Array<{
      title: string;
      subtasks?: string[];
    }>;
  }>;
}

export interface NewExperienceInput {
  company: string;
  role: string;
  location?: string;
  startDate: string;
  endDate: string;
  current?: boolean;
  description: string;
  detailedDescription?: string;
  technicalEnvironment?: string;
  functionalEnvironment?: string;
  showInCv?: boolean;
}

export interface EducationPatch {
  id?: string;
  matchSchool?: string;
  matchDegree?: string;
  school?: string;
  degree?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
  showInCv?: boolean;
}

export interface NewEducationInput {
  school: string;
  degree: string;
  startDate: string;
  endDate: string;
  description?: string;
  showInCv?: boolean;
}

export interface ProjectPatch {
  id?: string;
  matchName?: string;
  name?: string;
  period?: string;
  description?: string;
  technicalEnvironment?: string;
  functionalEnvironment?: string;
  link?: string;
}

export interface NewProjectInput {
  name: string;
  period?: string;
  description: string;
  technicalEnvironment?: string;
  functionalEnvironment?: string;
  link?: string;
}

export interface ResumeActionPatch {
  language?: 'fr' | 'en';
  personalInfo?: Partial<{
    fullName: string;
    jobTitle: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    portfolio: string;
    yearsOfExperience: string;
  }>;
  summary?: string;
  targetJobDescription?: string;
  coverLetter?: string;
  addSkills?: string[];
  removeSkills?: string[];
  replaceSkills?: string[];
  addDossierSkills?: string[];
  removeDossierSkills?: string[];
  addFunctionalSkills?: string[];
  removeFunctionalSkills?: string[];
  addInterests?: string[];
  removeInterests?: string[];
  upsertLanguages?: Array<{ name: string; level: 1 | 2 | 3 }>;
  removeLanguages?: string[];
  updateExperiences?: ExperiencePatch[];
  addExperiences?: NewExperienceInput[];
  removeExperienceIds?: string[];
  updateEducations?: EducationPatch[];
  addEducations?: NewEducationInput[];
  updateProjects?: ProjectPatch[];
  addProjects?: NewProjectInput[];
}

export interface InterviewStepPatch {
  id?: string;
  matchTitle?: string;
  title?: string;
  date?: string;
  status?: 'pending' | 'completed' | 'failed';
  notes?: string;
  appendNotes?: string;
}

export interface NewInterviewStepInput {
  title: string;
  date?: string;
  status?: 'pending' | 'completed' | 'failed';
  notes?: string;
}

export interface ApplicationActionPatch {
  companyName?: string;
  roleTitle?: string;
  status?: ApplicationStatus;
  appliedDate?: string;
  nextFollowUpDate?: string;
  lastContactDate?: string;
  companyType?: 'startup' | 'scaleup' | 'pme' | 'esn' | 'grand_groupe' | '';
  location?: string;
  contractType?: 'cdi' | 'freelance' | '';
  salaryExpectation?: number;
  salaryOffer?: number;
  tjmExpectation?: number;
  tjmOffer?: number;
  jobDescription?: string;
  skillsDossierText?: string;
  notes?: string;
  appendNotes?: string;
  coverLetterText?: string;
  addInterviewSteps?: NewInterviewStepInput[];
  updateInterviewSteps?: InterviewStepPatch[];
  careerTracking?: {
    addDevelopedSkills?: string[];
    addSkillsToDevelop?: string[];
    addGoals?: string[];
    removeGoals?: string[];
    goals?: string[];
    achievements?: string;
    salaryNegotiationNotes?: string;
    nextReviewDate?: string;
    lastReviewDate?: string;
    aiReviewSummary?: string;
  };
}

export interface ChatActionPlan {
  reply: string;
  resumePatch?: ResumeActionPatch;
  applicationPatch?: ApplicationActionPatch;
}

export interface AppliedActionSummaryItem {
  scope: 'cv' | 'dc' | 'application';
  label: string;
}

export interface ChatActionResultMeta {
  applied: boolean;
  undone: boolean;
  changes: AppliedActionSummaryItem[];
  resumeSnapshotBefore?: ResumeData;
  resumeSnapshotAfter?: ResumeData;
  applicationSnapshotBefore?: JobApplication | null;
  applicationSnapshotAfter?: JobApplication | null;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VALID_APPLICATION_STATUSES = new Set<ApplicationStatus>([
  'draft',
  'applied',
  'interviewing',
  'offer',
  'accepted',
  'rejected',
]);

const VALID_COMPANY_TYPES = new Set([
  'startup',
  'scaleup',
  'pme',
  'esn',
  'grand_groupe',
  '',
]);

const VALID_CONTRACT_TYPES = new Set(['cdi', 'freelance', '']);
const VALID_STEP_STATUSES = new Set(['pending', 'completed', 'failed']);

const makeId = (prefix: string): string =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const normalizeKey = (value: string): string => value.trim().toLowerCase();

export const getAiChatMode = (): AiChatMode => {
  try {
    if (typeof localStorage === 'undefined') return 'coach';
    return localStorage.getItem(AI_CHAT_MODE_STORAGE_KEY) === 'action' ? 'action' : 'coach';
  } catch {
    return 'coach';
  }
};

export const setAiChatMode = (mode: AiChatMode): void => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AI_CHAT_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage quota / private mode issues
  }
};

/**
 * Builds the strict Action Mode instructions appended to the AI Chat system prompt
 * so the model returns a deterministic JSON payload with `reply`, `resumePatch`, and/or `applicationPatch`.
 */
export const buildActionModeSystemInstructions = (
  resumeData: ResumeData,
  application?: JobApplication | null
): string => {
  const isFr = resumeData.language !== 'en';
  const expRefs = (resumeData.experience || [])
    .slice(0, 12)
    .map((e) => `  - id="${e.id}" | company="${e.company}" | role="${e.role}"`)
    .join('\n');
  const eduRefs = (resumeData.education || [])
    .slice(0, 8)
    .map((e) => `  - id="${e.id}" | school="${e.school}" | degree="${e.degree}"`)
    .join('\n');
  const projRefs = (resumeData.projects || [])
    .slice(0, 8)
    .map((p) => `  - id="${p.id}" | name="${p.name}"`)
    .join('\n');
  const stepRefs = (application?.interviewSteps || [])
    .slice(0, 10)
    .map((s) => `  - id="${s.id}" | title="${s.title}" | status="${s.status}"`)
    .join('\n');

  return `
=== MODE ACTION ACTIVÉ (ÉDITION DIRECTE DE L'APPLICATION) ===
L'utilisateur est en MODE ACTION. Il te demande de modifier directement des champs de son CV, de son Dossier de Compétences (DC) et/ou de sa Candidature active.
Tu DOIS répondre EXCLUSIVEMENT avec un objet JSON valide (sans texte avant ni après, ou dans un bloc \`\`\`json ... \`\`\`) respectant strictement ce schéma :

{
  "reply": "Explication concise en Markdown (${isFr ? 'en français' : 'in English'}) des modifications effectuées (ou réponse normale si aucune modification n'est demandée).",
  "resumePatch": {
    "language": "fr" | "en",
    "personalInfo": {
      "fullName": "...", "jobTitle": "...", "email": "...", "phone": "...",
      "location": "...", "linkedin": "...", "portfolio": "...", "yearsOfExperience": "..."
    },
    "summary": "Nouveau résumé professionnel",
    "targetJobDescription": "...",
    "coverLetter": "...",
    "addSkills": ["Compétence 1"],
    "removeSkills": ["Compétence à retirer"],
    "replaceSkills": ["Uniquement si remplacement total demandé"],
    "addDossierSkills": ["Compétence technique DC"],
    "removeDossierSkills": ["..."],
    "addFunctionalSkills": ["Compétence fonctionnelle DC"],
    "removeFunctionalSkills": ["..."],
    "addInterests": ["..."],
    "removeInterests": ["..."],
    "upsertLanguages": [{ "name": "Anglais", "level": 3 }],
    "removeLanguages": ["..."],
    "updateExperiences": [
      {
        "id": "id existant si connu",
        "matchCompany": "nom entreprise si id inconnu",
        "matchRole": "intitulé si id inconnu",
        "company": "...", "role": "...", "location": "...", "startDate": "...", "endDate": "...", "current": true,
        "description": "Description concise CV",
        "detailedDescription": "Contexte Dossier de compétences (DC)",
        "technicalEnvironment": "Outils & Environnement (ex: React, Docker)",
        "functionalEnvironment": "Contexte fonctionnel",
        "showInCv": true,
        "addMissions": [
          {
            "title": "Titre mission", "period": "...", "description": "...",
            "technicalEnvironment": "...", "functionalEnvironment": "...",
            "tasks": [{ "title": "Tâche", "subtasks": ["Sous-tâche"] }]
          }
        ]
      }
    ],
    "addExperiences": [
      { "company": "...", "role": "...", "location": "...", "startDate": "...", "endDate": "...", "current": false, "description": "...", "detailedDescription": "...", "technicalEnvironment": "...", "functionalEnvironment": "...", "showInCv": true }
    ],
    "removeExperienceIds": ["id"],
    "updateEducations": [{ "id": "...", "matchSchool": "...", "matchDegree": "...", "school": "...", "degree": "...", "startDate": "...", "endDate": "...", "description": "...", "showInCv": true }],
    "addEducations": [{ "school": "...", "degree": "...", "startDate": "...", "endDate": "...", "description": "...", "showInCv": true }],
    "updateProjects": [{ "id": "...", "matchName": "...", "name": "...", "period": "...", "description": "...", "technicalEnvironment": "...", "functionalEnvironment": "...", "link": "..." }],
    "addProjects": [{ "name": "...", "period": "...", "description": "...", "technicalEnvironment": "...", "functionalEnvironment": "...", "link": "..." }]
  },
  "applicationPatch": {
    "companyName": "...",
    "roleTitle": "...",
    "status": "draft" | "applied" | "interviewing" | "offer" | "accepted" | "rejected",
    "appliedDate": "YYYY-MM-DD",
    "nextFollowUpDate": "YYYY-MM-DD (prochaine relance planifiée, ou "" pour effacer)",
    "lastContactDate": "YYYY-MM-DD (date du dernier échange avec l'entreprise)",
    "companyType": "startup" | "scaleup" | "pme" | "esn" | "grand_groupe" | "",
    "location": "...",
    "contractType": "cdi" | "freelance" | "",
    "salaryExpectation": 65000,
    "salaryOffer": 68000,
    "tjmExpectation": 600,
    "tjmOffer": 620,
    "jobDescription": "...",
    "skillsDossierText": "...",
    "notes": "Remplace les notes",
    "appendNotes": "Ajoute aux notes existantes",
    "coverLetterText": "...",
    "addInterviewSteps": [{ "title": "Entretien technique", "date": "YYYY-MM-DD", "status": "pending", "notes": "..." }],
    "updateInterviewSteps": [{ "id": "...", "matchTitle": "...", "title": "...", "date": "...", "status": "completed", "notes": "...", "appendNotes": "..." }],
    "careerTracking": {
      "addDevelopedSkills": ["..."],
      "addSkillsToDevelop": ["..."],
      "addGoals": ["..."],
      "removeGoals": ["..."],
      "goals": ["Remplace la liste complète des objectifs si explicitement demandé"],
      "achievements": "...",
      "salaryNegotiationNotes": "...",
      "nextReviewDate": "YYYY-MM-DD",
      "lastReviewDate": "YYYY-MM-DD"
    }
  }
}

RÈGLES IMPÉRATIVES :
1. N'inclus dans "resumePatch" et "applicationPatch" QUE les champs explicitement demandés ou nécessaires à la demande. Omets les clés non modifiées (ou omets "resumePatch" / "applicationPatch" entièrement s'il n'y a rien à modifier).
2. Ne modifie JAMAIS "photoUrl" et n'invente jamais de statuts artificiels ou de placeholders entre crochets ([Nom], [Date]).
2bis. Les dates (appliedDate, nextFollowUpDate, lastContactDate, nextReviewDate, lastReviewDate) doivent être au format strict YYYY-MM-DD et correspondre à une date explicitement demandée par l'utilisateur ou à aujourd'hui. Ne planifie jamais une relance sans date précise demandée. Pour effacer nextFollowUpDate ou lastContactDate, envoie une chaîne vide "".
3. Si aucune candidature n'est ouverte (${application ? `Candidature ouverte : ${application.companyName} — ${application.roleTitle}` : 'AUCUNE candidature ouverte actuellement'}), n'inclus pas "applicationPatch" sauf si tu dois expliquer à l'utilisateur d'ouvrir une candidature d'abord.
4. Références existantes pour cibler précisément les éléments :
Expériences du CV :
${expRefs || '  (aucune)'}
Formations du CV :
${eduRefs || '  (aucune)'}
Projets du CV/DC :
${projRefs || '  (aucun)'}
${application ? `Étapes d'entretien de la candidature :\n${stepRefs || '  (aucune)'}` : ''}
`.trim();
};

/**
 * Extracts and parses a `ChatActionPlan` from raw LLM output.
 * Gracefully falls back to `{ reply: rawText }` if the output is plain text or invalid JSON.
 */
export const parseChatActionResponse = (rawText: string): ChatActionPlan => {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return { reply: '' };
  }

  const candidates: string[] = [];
  const fencedRegex = /```(?:json)?\s*\n?([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fencedRegex.exec(trimmed)) !== null) {
    if (match[1]?.trim()) {
      candidates.push(match[1].trim());
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const hasPatch =
          (parsed.resumePatch && typeof parsed.resumePatch === 'object') ||
          (parsed.applicationPatch && typeof parsed.applicationPatch === 'object');
        const reply =
          typeof parsed.reply === 'string' && parsed.reply.trim()
            ? parsed.reply.trim()
            : hasPatch
              ? 'Modifications appliquées.'
              : trimmed;

        return {
          reply,
          resumePatch:
            parsed.resumePatch && typeof parsed.resumePatch === 'object' && !Array.isArray(parsed.resumePatch)
              ? (parsed.resumePatch as ResumeActionPatch)
              : undefined,
          applicationPatch:
            parsed.applicationPatch &&
            typeof parsed.applicationPatch === 'object' &&
            !Array.isArray(parsed.applicationPatch)
              ? (parsed.applicationPatch as ApplicationActionPatch)
              : undefined,
        };
      }
    } catch {
      // Try next JSON candidate
    }
  }

  return { reply: trimmed };
};

const mergeStringList = (
  existing: string[],
  toAdd?: string[],
  toRemove?: string[]
): { next: string[]; added: number; removed: number } => {
  const removeSet = new Set((toRemove || []).map(normalizeKey).filter(Boolean));
  let removed = 0;
  const filtered = existing.filter((item) => {
    if (removeSet.has(normalizeKey(item))) {
      removed += 1;
      return false;
    }
    return true;
  });

  const seen = new Set(filtered.map(normalizeKey));
  let added = 0;
  for (const raw of toAdd || []) {
    const clean = typeof raw === 'string' ? raw.trim() : '';
    if (!clean) continue;
    const key = normalizeKey(clean);
    if (!seen.has(key)) {
      seen.add(key);
      filtered.push(clean);
      added += 1;
    }
  }

  return { next: filtered, added, removed };
};

/**
 * Applies a `ResumeActionPatch` immutably to `ResumeData` and returns the updated object
 * alongside a human-readable list of applied changes.
 */
export const applyResumeActionPatch = (
  current: ResumeData,
  patch: ResumeActionPatch,
  language: 'fr' | 'en' = 'fr'
): { nextResume: ResumeData; changes: AppliedActionSummaryItem[] } => {
  const isFr = language === 'fr';
  const changes: AppliedActionSummaryItem[] = [];
  const next: ResumeData = {
    ...current,
    personalInfo: { ...current.personalInfo },
    experience: current.experience.map((e) => ({ ...e })),
    education: current.education.map((e) => ({ ...e })),
    skills: current.skills.map((s) => ({ ...s })),
    resumeLanguages: current.resumeLanguages.map((l) => ({ ...l })),
    interests: current.interests.map((i) => ({ ...i })),
    dossierSkills: current.dossierSkills ? [...current.dossierSkills] : undefined,
    functionalSkills: current.functionalSkills ? [...current.functionalSkills] : undefined,
    projects: current.projects ? current.projects.map((p) => ({ ...p })) : undefined,
  };

  if (patch.language === 'fr' || patch.language === 'en') {
    if (patch.language !== current.language) {
      next.language = patch.language;
      changes.push({
        scope: 'cv',
        label: isFr ? `Langue du CV → ${patch.language.toUpperCase()}` : `CV language → ${patch.language.toUpperCase()}`,
      });
    }
  }

  if (patch.personalInfo && typeof patch.personalInfo === 'object') {
    const allowedKeys = [
      'fullName',
      'jobTitle',
      'email',
      'phone',
      'location',
      'linkedin',
      'portfolio',
      'yearsOfExperience',
    ] as const;
    const updatedFields: string[] = [];
    for (const key of allowedKeys) {
      const val = patch.personalInfo[key];
      if (typeof val === 'string') {
        next.personalInfo[key] = val.trim();
        updatedFields.push(key);
      }
    }
    if (updatedFields.length > 0) {
      changes.push({
        scope: 'cv',
        label: isFr
          ? `Informations personnelles (${updatedFields.join(', ')})`
          : `Personal info (${updatedFields.join(', ')})`,
      });
    }
  }

  if (typeof patch.summary === 'string') {
    next.summary = patch.summary.trim();
    changes.push({
      scope: 'cv',
      label: isFr ? 'Résumé professionnel mis à jour' : 'Professional summary updated',
    });
  }

  if (typeof patch.targetJobDescription === 'string') {
    next.targetJobDescription = patch.targetJobDescription.trim();
    changes.push({
      scope: 'cv',
      label: isFr ? 'Offre ciblée mise à jour' : 'Target job description updated',
    });
  }

  if (typeof patch.coverLetter === 'string') {
    next.coverLetter = patch.coverLetter.trim();
    changes.push({
      scope: 'cv',
      label: isFr ? 'Lettre de motivation mise à jour' : 'Cover letter updated',
    });
  }

  // Skills
  if (Array.isArray(patch.replaceSkills)) {
    const clean = Array.from(
      new Set(patch.replaceSkills.map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean))
    );
    next.skills = clean.map((name) => ({ id: makeId('sk'), name }));
    changes.push({
      scope: 'cv',
      label: isFr ? `Compétences remplacées (${clean.length})` : `Skills replaced (${clean.length})`,
    });
  } else if (patch.addSkills?.length || patch.removeSkills?.length) {
    const removeSet = new Set((patch.removeSkills || []).map(normalizeKey).filter(Boolean));
    let removed = 0;
    const kept = next.skills.filter((sk) => {
      if (removeSet.has(normalizeKey(sk.name))) {
        removed += 1;
        return false;
      }
      return true;
    });
    const seen = new Set(kept.map((sk) => normalizeKey(sk.name)));
    let added = 0;
    for (const raw of patch.addSkills || []) {
      const clean = typeof raw === 'string' ? raw.trim() : '';
      if (!clean) continue;
      if (!seen.has(normalizeKey(clean))) {
        seen.add(normalizeKey(clean));
        kept.push({ id: makeId('sk'), name: clean });
        added += 1;
      }
    }
    next.skills = kept;
    if (added > 0 || removed > 0) {
      changes.push({
        scope: 'cv',
        label: isFr
          ? `Compétences CV (+${added} / -${removed})`
          : `CV skills (+${added} / -${removed})`,
      });
    }
  }

  // Dossier skills
  if (patch.addDossierSkills?.length || patch.removeDossierSkills?.length) {
    const res = mergeStringList(
      next.dossierSkills || [],
      patch.addDossierSkills,
      patch.removeDossierSkills
    );
    next.dossierSkills = res.next;
    if (res.added > 0 || res.removed > 0) {
      changes.push({
        scope: 'dc',
        label: isFr
          ? `Compétences techniques DC (+${res.added} / -${res.removed})`
          : `Dossier technical skills (+${res.added} / -${res.removed})`,
      });
    }
  }

  // Functional skills
  if (patch.addFunctionalSkills?.length || patch.removeFunctionalSkills?.length) {
    const res = mergeStringList(
      next.functionalSkills || [],
      patch.addFunctionalSkills,
      patch.removeFunctionalSkills
    );
    next.functionalSkills = res.next;
    if (res.added > 0 || res.removed > 0) {
      changes.push({
        scope: 'dc',
        label: isFr
          ? `Compétences fonctionnelles DC (+${res.added} / -${res.removed})`
          : `Dossier functional skills (+${res.added} / -${res.removed})`,
      });
    }
  }

  // Interests
  if (patch.addInterests?.length || patch.removeInterests?.length) {
    const res = mergeStringList(
      next.interests.map((i) => i.name),
      patch.addInterests,
      patch.removeInterests
    );
    const existingByName = new Map(next.interests.map((i) => [normalizeKey(i.name), i]));
    next.interests = res.next.map(
      (name) => existingByName.get(normalizeKey(name)) || { id: makeId('int'), name }
    );
    if (res.added > 0 || res.removed > 0) {
      changes.push({
        scope: 'cv',
        label: isFr
          ? `Centres d'intérêt (+${res.added} / -${res.removed})`
          : `Interests (+${res.added} / -${res.removed})`,
      });
    }
  }

  // Languages
  if (patch.upsertLanguages?.length || patch.removeLanguages?.length) {
    const removeSet = new Set((patch.removeLanguages || []).map(normalizeKey).filter(Boolean));
    const langs: ResumeLanguage[] = next.resumeLanguages.filter(
      (l) => !removeSet.has(normalizeKey(l.name))
    );
    for (const item of patch.upsertLanguages || []) {
      const name = typeof item?.name === 'string' ? item.name.trim() : '';
      if (!name) continue;
      const level = item.level === 1 || item.level === 2 || item.level === 3 ? item.level : 2;
      const idx = langs.findIndex((l) => normalizeKey(l.name) === normalizeKey(name));
      if (idx >= 0) {
        langs[idx] = { ...langs[idx], name, level };
      } else {
        langs.push({ id: makeId('lang'), name, level });
      }
    }
    next.resumeLanguages = langs;
    changes.push({
      scope: 'cv',
      label: isFr ? 'Langues mises à jour' : 'Languages updated',
    });
  }

  // Remove experiences
  if (Array.isArray(patch.removeExperienceIds) && patch.removeExperienceIds.length > 0) {
    const ids = new Set(patch.removeExperienceIds);
    const beforeLen = next.experience.length;
    next.experience = next.experience.filter((e) => !ids.has(e.id));
    if (next.experience.length !== beforeLen) {
      changes.push({
        scope: 'cv',
        label: isFr
          ? `${beforeLen - next.experience.length} expérience(s) supprimée(s)`
          : `${beforeLen - next.experience.length} experience(s) removed`,
      });
    }
  }

  // Update experiences
  for (const expPatch of patch.updateExperiences || []) {
    const idx = next.experience.findIndex((e) => {
      if (expPatch.id && e.id === expPatch.id) return true;
      if (
        expPatch.matchCompany &&
        normalizeKey(e.company).includes(normalizeKey(expPatch.matchCompany))
      ) {
        if (expPatch.matchRole) {
          return normalizeKey(e.role).includes(normalizeKey(expPatch.matchRole));
        }
        return true;
      }
      if (expPatch.matchRole && normalizeKey(e.role).includes(normalizeKey(expPatch.matchRole))) {
        return true;
      }
      return false;
    });
    if (idx === -1) continue;

    const existing = next.experience[idx];
    const updated: Experience = { ...existing };
    if (typeof expPatch.company === 'string') updated.company = expPatch.company.trim();
    if (typeof expPatch.role === 'string') updated.role = expPatch.role.trim();
    if (typeof expPatch.location === 'string') updated.location = expPatch.location.trim();
    if (typeof expPatch.startDate === 'string') updated.startDate = expPatch.startDate.trim();
    if (typeof expPatch.endDate === 'string') updated.endDate = expPatch.endDate.trim();
    if (typeof expPatch.current === 'boolean') updated.current = expPatch.current;
    if (typeof expPatch.description === 'string') updated.description = expPatch.description.trim();
    if (typeof expPatch.detailedDescription === 'string') {
      updated.detailedDescription = expPatch.detailedDescription.trim();
    }
    if (typeof expPatch.technicalEnvironment === 'string') {
      updated.technicalEnvironment = expPatch.technicalEnvironment.trim();
    }
    if (typeof expPatch.functionalEnvironment === 'string') {
      updated.functionalEnvironment = expPatch.functionalEnvironment.trim();
    }
    if (typeof expPatch.showInCv === 'boolean') updated.showInCv = expPatch.showInCv;

    if (Array.isArray(expPatch.addMissions) && expPatch.addMissions.length > 0) {
      const existingMissions = updated.missions ? [...updated.missions] : [];
      const addedMissions: Mission[] = expPatch.addMissions
        .filter((m) => typeof m?.title === 'string' && m.title.trim())
        .map((m) => ({
          id: makeId('mis'),
          title: m.title.trim(),
          period: m.period?.trim() || undefined,
          description: (m.description || '').trim(),
          technicalEnvironment: m.technicalEnvironment?.trim() || undefined,
          functionalEnvironment: m.functionalEnvironment?.trim() || undefined,
          tasks: Array.isArray(m.tasks)
            ? m.tasks
                .filter((t) => typeof t?.title === 'string' && t.title.trim())
                .map((t) => ({
                  id: makeId('task'),
                  title: t.title.trim(),
                  subtasks: Array.isArray(t.subtasks)
                    ? t.subtasks.map((st) => st.trim()).filter(Boolean)
                    : undefined,
                }))
            : undefined,
        }));
      updated.missions = [...existingMissions, ...addedMissions];
    }

    next.experience[idx] = updated;
    const isDcField =
      typeof expPatch.detailedDescription === 'string' ||
      typeof expPatch.technicalEnvironment === 'string' ||
      typeof expPatch.functionalEnvironment === 'string' ||
      Boolean(expPatch.addMissions?.length);
    changes.push({
      scope: isDcField ? 'dc' : 'cv',
      label: isFr
        ? `Expérience « ${updated.company || updated.role} » modifiée`
        : `Experience "${updated.company || updated.role}" updated`,
    });
  }

  // Add experiences
  for (const expInput of patch.addExperiences || []) {
    if (!expInput?.company && !expInput?.role) continue;
    const newExp: Experience = {
      id: makeId('exp'),
      company: (expInput.company || '').trim(),
      role: (expInput.role || '').trim(),
      location: expInput.location?.trim() || undefined,
      startDate: (expInput.startDate || '').trim(),
      endDate: (expInput.endDate || '').trim(),
      current: Boolean(expInput.current),
      description: (expInput.description || '').trim(),
      detailedDescription: expInput.detailedDescription?.trim() || undefined,
      technicalEnvironment: expInput.technicalEnvironment?.trim() || undefined,
      functionalEnvironment: expInput.functionalEnvironment?.trim() || undefined,
      showInCv: expInput.showInCv ?? true,
    };
    next.experience.unshift(newExp);
    changes.push({
      scope: 'cv',
      label: isFr
        ? `Expérience ajoutée : ${newExp.role || newExp.company}`
        : `Experience added: ${newExp.role || newExp.company}`,
    });
  }

  // Update educations
  for (const eduPatch of patch.updateEducations || []) {
    const idx = next.education.findIndex((e) => {
      if (eduPatch.id && e.id === eduPatch.id) return true;
      if (eduPatch.matchSchool && normalizeKey(e.school).includes(normalizeKey(eduPatch.matchSchool))) {
        return true;
      }
      if (eduPatch.matchDegree && normalizeKey(e.degree).includes(normalizeKey(eduPatch.matchDegree))) {
        return true;
      }
      return false;
    });
    if (idx === -1) continue;
    const existing = next.education[idx];
    const updated: Education = { ...existing };
    if (typeof eduPatch.school === 'string') updated.school = eduPatch.school.trim();
    if (typeof eduPatch.degree === 'string') updated.degree = eduPatch.degree.trim();
    if (typeof eduPatch.startDate === 'string') updated.startDate = eduPatch.startDate.trim();
    if (typeof eduPatch.endDate === 'string') updated.endDate = eduPatch.endDate.trim();
    if (typeof eduPatch.description === 'string') updated.description = eduPatch.description.trim();
    if (typeof eduPatch.showInCv === 'boolean') updated.showInCv = eduPatch.showInCv;
    next.education[idx] = updated;
    changes.push({
      scope: 'cv',
      label: isFr
        ? `Formation « ${updated.degree || updated.school} » modifiée`
        : `Education "${updated.degree || updated.school}" updated`,
    });
  }

  // Add educations
  for (const eduInput of patch.addEducations || []) {
    if (!eduInput?.school && !eduInput?.degree) continue;
    const newEdu: Education = {
      id: makeId('edu'),
      school: (eduInput.school || '').trim(),
      degree: (eduInput.degree || '').trim(),
      startDate: (eduInput.startDate || '').trim(),
      endDate: (eduInput.endDate || '').trim(),
      description: (eduInput.description || '').trim(),
      showInCv: eduInput.showInCv ?? true,
    };
    next.education.unshift(newEdu);
    changes.push({
      scope: 'cv',
      label: isFr
        ? `Formation ajoutée : ${newEdu.degree || newEdu.school}`
        : `Education added: ${newEdu.degree || newEdu.school}`,
    });
  }

  // Update projects
  for (const projPatch of patch.updateProjects || []) {
    const projects = next.projects ? [...next.projects] : [];
    const idx = projects.findIndex((p) => {
      if (projPatch.id && p.id === projPatch.id) return true;
      if (projPatch.matchName && normalizeKey(p.name).includes(normalizeKey(projPatch.matchName))) {
        return true;
      }
      return false;
    });
    if (idx === -1) continue;
    const updated: Project = { ...projects[idx] };
    if (typeof projPatch.name === 'string') updated.name = projPatch.name.trim();
    if (typeof projPatch.period === 'string') updated.period = projPatch.period.trim();
    if (typeof projPatch.description === 'string') updated.description = projPatch.description.trim();
    if (typeof projPatch.technicalEnvironment === 'string') {
      updated.technicalEnvironment = projPatch.technicalEnvironment.trim();
    }
    if (typeof projPatch.functionalEnvironment === 'string') {
      updated.functionalEnvironment = projPatch.functionalEnvironment.trim();
    }
    if (typeof projPatch.link === 'string') updated.link = projPatch.link.trim();
    projects[idx] = updated;
    next.projects = projects;
    changes.push({
      scope: 'dc',
      label: isFr ? `Projet « ${updated.name} » modifié` : `Project "${updated.name}" updated`,
    });
  }

  // Add projects
  for (const projInput of patch.addProjects || []) {
    if (!projInput?.name) continue;
    const projects = next.projects ? [...next.projects] : [];
    const newProj: Project = {
      id: makeId('proj'),
      name: projInput.name.trim(),
      period: projInput.period?.trim() || undefined,
      description: (projInput.description || '').trim(),
      technicalEnvironment: projInput.technicalEnvironment?.trim() || undefined,
      functionalEnvironment: projInput.functionalEnvironment?.trim() || undefined,
      link: projInput.link?.trim() || undefined,
    };
    projects.push(newProj);
    next.projects = projects;
    changes.push({
      scope: 'dc',
      label: isFr ? `Projet ajouté : ${newProj.name}` : `Project added: ${newProj.name}`,
    });
  }

  return { nextResume: next, changes };
};

/**
 * Applies an `ApplicationActionPatch` immutably to a `JobApplication` and returns the updated
 * application alongside a human-readable list of applied changes.
 */
export const applyApplicationActionPatch = (
  current: JobApplication,
  patch: ApplicationActionPatch,
  language: 'fr' | 'en' = 'fr'
): { nextApplication: JobApplication; changes: AppliedActionSummaryItem[] } => {
  const isFr = language === 'fr';
  const changes: AppliedActionSummaryItem[] = [];
  const next: JobApplication = {
    ...current,
    interviewSteps: current.interviewSteps.map((s) => ({ ...s })),
    careerTracking: current.careerTracking
      ? {
          ...current.careerTracking,
          developedSkills: [...current.careerTracking.developedSkills],
          skillsToDevelop: [...current.careerTracking.skillsToDevelop],
          ...(current.careerTracking.goals ? { goals: [...current.careerTracking.goals] } : {}),
        }
      : undefined,
  };

  if (typeof patch.companyName === 'string' && patch.companyName.trim()) {
    next.companyName = patch.companyName.trim();
    changes.push({
      scope: 'application',
      label: isFr ? `Entreprise → ${next.companyName}` : `Company → ${next.companyName}`,
    });
  }

  if (typeof patch.roleTitle === 'string' && patch.roleTitle.trim()) {
    next.roleTitle = patch.roleTitle.trim();
    changes.push({
      scope: 'application',
      label: isFr ? `Poste → ${next.roleTitle}` : `Role → ${next.roleTitle}`,
    });
  }

  if (patch.status && VALID_APPLICATION_STATUSES.has(patch.status)) {
    next.status = patch.status;
    changes.push({
      scope: 'application',
      label: isFr ? `Statut → ${patch.status}` : `Status → ${patch.status}`,
    });
  }

  if (typeof patch.appliedDate === 'string' && patch.appliedDate.trim()) {
    next.appliedDate = patch.appliedDate.trim();
    changes.push({
      scope: 'application',
      label: isFr ? `Date → ${next.appliedDate}` : `Date → ${next.appliedDate}`,
    });
  }

  if (typeof patch.nextFollowUpDate === 'string') {
    const followUpValue = patch.nextFollowUpDate.trim();
    if (followUpValue === '' || ISO_DATE_PATTERN.test(followUpValue)) {
      next.nextFollowUpDate = followUpValue;
      changes.push({
        scope: 'application',
        label: isFr
          ? `Prochaine relance → ${followUpValue || 'aucune'}`
          : `Next follow-up → ${followUpValue || 'none'}`,
      });
    }
  }

  if (typeof patch.lastContactDate === 'string') {
    const contactValue = patch.lastContactDate.trim();
    if (contactValue === '' || ISO_DATE_PATTERN.test(contactValue)) {
      next.lastContactDate = contactValue;
      changes.push({
        scope: 'application',
        label: isFr
          ? `Dernier contact → ${contactValue || 'aucun'}`
          : `Last contact → ${contactValue || 'none'}`,
      });
    }
  }

  if (typeof patch.companyType === 'string' && VALID_COMPANY_TYPES.has(patch.companyType)) {
    next.companyType = patch.companyType as JobApplication['companyType'];
    changes.push({
      scope: 'application',
      label: isFr
        ? `Type d'entreprise → ${patch.companyType || '—'}`
        : `Company type → ${patch.companyType || '—'}`,
    });
  }

  if (typeof patch.location === 'string') {
    next.location = patch.location.trim();
    changes.push({
      scope: 'application',
      label: isFr ? `Localisation → ${next.location}` : `Location → ${next.location}`,
    });
  }

  if (typeof patch.contractType === 'string' && VALID_CONTRACT_TYPES.has(patch.contractType)) {
    next.contractType = patch.contractType as JobApplication['contractType'];
    changes.push({
      scope: 'application',
      label: isFr
        ? `Contrat → ${patch.contractType || '—'}`
        : `Contract → ${patch.contractType || '—'}`,
    });
  }

  if (typeof patch.salaryExpectation === 'number' && Number.isFinite(patch.salaryExpectation)) {
    next.salaryExpectation = patch.salaryExpectation;
    changes.push({
      scope: 'application',
      label: isFr
        ? `Prétentions salariales → ${patch.salaryExpectation} €`
        : `Salary expectation → €${patch.salaryExpectation}`,
    });
  }

  if (typeof patch.salaryOffer === 'number' && Number.isFinite(patch.salaryOffer)) {
    next.salaryOffer = patch.salaryOffer;
    changes.push({
      scope: 'application',
      label: isFr
        ? `Salaire proposé → ${patch.salaryOffer} €`
        : `Salary offer → €${patch.salaryOffer}`,
    });
  }

  if (typeof patch.tjmExpectation === 'number' && Number.isFinite(patch.tjmExpectation)) {
    next.tjmExpectation = patch.tjmExpectation;
    changes.push({
      scope: 'application',
      label: isFr
        ? `TJM souhaité → ${patch.tjmExpectation} €/j`
        : `Target daily rate → €${patch.tjmExpectation}/d`,
    });
  }

  if (typeof patch.tjmOffer === 'number' && Number.isFinite(patch.tjmOffer)) {
    next.tjmOffer = patch.tjmOffer;
    changes.push({
      scope: 'application',
      label: isFr
        ? `TJM proposé → ${patch.tjmOffer} €/j`
        : `Offered daily rate → €${patch.tjmOffer}/d`,
    });
  }

  if (typeof patch.jobDescription === 'string') {
    next.jobDescription = patch.jobDescription.trim();
    changes.push({
      scope: 'application',
      label: isFr ? "Description de l'offre mise à jour" : 'Job description updated',
    });
  }

  if (typeof patch.skillsDossierText === 'string') {
    next.skillsDossierText = patch.skillsDossierText.trim();
    changes.push({
      scope: 'application',
      label: isFr
        ? 'Dossier de compétences candidature mis à jour'
        : 'Application skills dossier updated',
    });
  }

  if (typeof patch.notes === 'string') {
    next.notes = patch.notes.trim();
    changes.push({
      scope: 'application',
      label: isFr ? 'Notes de candidature mises à jour' : 'Application notes updated',
    });
  } else if (typeof patch.appendNotes === 'string' && patch.appendNotes.trim()) {
    const existingNotes = (next.notes || '').trim();
    next.notes = existingNotes
      ? `${existingNotes}\n\n${patch.appendNotes.trim()}`
      : patch.appendNotes.trim();
    changes.push({
      scope: 'application',
      label: isFr ? 'Notes de candidature enrichies' : 'Application notes appended',
    });
  }

  if (typeof patch.coverLetterText === 'string') {
    next.coverLetterText = patch.coverLetterText.trim();
    changes.push({
      scope: 'application',
      label: isFr ? 'Lettre de motivation candidature mise à jour' : 'Application cover letter updated',
    });
  }

  // Update interview steps
  for (const stepPatch of patch.updateInterviewSteps || []) {
    const idx = next.interviewSteps.findIndex((s) => {
      if (stepPatch.id && s.id === stepPatch.id) return true;
      if (stepPatch.matchTitle && normalizeKey(s.title).includes(normalizeKey(stepPatch.matchTitle))) {
        return true;
      }
      return false;
    });
    if (idx === -1) continue;
    const updatedStep: InterviewStep = { ...next.interviewSteps[idx] };
    if (typeof stepPatch.title === 'string' && stepPatch.title.trim()) {
      updatedStep.title = stepPatch.title.trim();
    }
    if (typeof stepPatch.date === 'string') {
      updatedStep.date = stepPatch.date.trim();
    }
    if (stepPatch.status && VALID_STEP_STATUSES.has(stepPatch.status)) {
      updatedStep.status = stepPatch.status;
    }
    if (typeof stepPatch.notes === 'string') {
      updatedStep.notes = stepPatch.notes.trim();
    } else if (typeof stepPatch.appendNotes === 'string' && stepPatch.appendNotes.trim()) {
      const prev = (updatedStep.notes || '').trim();
      updatedStep.notes = prev
        ? `${prev}\n\n${stepPatch.appendNotes.trim()}`
        : stepPatch.appendNotes.trim();
    }
    next.interviewSteps[idx] = updatedStep;
    changes.push({
      scope: 'application',
      label: isFr
        ? `Étape « ${updatedStep.title} » mise à jour`
        : `Step "${updatedStep.title}" updated`,
    });
  }

  // Add interview steps
  for (const stepInput of patch.addInterviewSteps || []) {
    if (!stepInput?.title?.trim()) continue;
    const newStep: InterviewStep = {
      id: makeId('step'),
      title: stepInput.title.trim(),
      date: stepInput.date?.trim() || undefined,
      status:
        stepInput.status && VALID_STEP_STATUSES.has(stepInput.status)
          ? stepInput.status
          : 'pending',
      notes: (stepInput.notes || '').trim(),
    };
    next.interviewSteps.push(newStep);
    changes.push({
      scope: 'application',
      label: isFr
        ? `Étape ajoutée : ${newStep.title}`
        : `Interview step added: ${newStep.title}`,
    });
  }

  // Career tracking
  if (patch.careerTracking && typeof patch.careerTracking === 'object') {
    const ct: CareerTrackingData = next.careerTracking || {
      developedSkills: [],
      skillsToDevelop: [],
    };
    if (patch.careerTracking.addDevelopedSkills?.length) {
      ct.developedSkills = mergeStringList(
        ct.developedSkills,
        patch.careerTracking.addDevelopedSkills
      ).next;
    }
    if (patch.careerTracking.addSkillsToDevelop?.length) {
      ct.skillsToDevelop = mergeStringList(
        ct.skillsToDevelop,
        patch.careerTracking.addSkillsToDevelop
      ).next;
    }
    const currentGoals = Array.isArray(ct.goals) ? ct.goals : [];
    ct.goals = Array.isArray(patch.careerTracking.goals)
      ? patch.careerTracking.goals.map((g) => g.trim()).filter(Boolean)
      : currentGoals;
    if (patch.careerTracking.addGoals?.length) {
      ct.goals = mergeStringList(ct.goals, patch.careerTracking.addGoals).next;
    }
    if (patch.careerTracking.removeGoals?.length) {
      const toRemove = new Set(patch.careerTracking.removeGoals);
      ct.goals = ct.goals.filter((g) => !toRemove.has(g));
    }
    if (typeof patch.careerTracking.achievements === 'string') {
      ct.achievements = patch.careerTracking.achievements.trim();
    }
    if (typeof patch.careerTracking.salaryNegotiationNotes === 'string') {
      ct.salaryNegotiationNotes = patch.careerTracking.salaryNegotiationNotes.trim();
    }
    if (typeof patch.careerTracking.nextReviewDate === 'string') {
      ct.nextReviewDate = patch.careerTracking.nextReviewDate.trim();
    }
    if (
      typeof patch.careerTracking.lastReviewDate === 'string' &&
      ISO_DATE_PATTERN.test(patch.careerTracking.lastReviewDate.trim())
    ) {
      ct.lastReviewDate = patch.careerTracking.lastReviewDate.trim();
    }
    if (typeof patch.careerTracking.aiReviewSummary === 'string') {
      ct.aiReviewSummary = patch.careerTracking.aiReviewSummary.trim();
    }
    next.careerTracking = ct;
    changes.push({
      scope: 'application',
      label: isFr ? 'Suivi de carrière mis à jour' : 'Career tracking updated',
    });
  }

  return { nextApplication: next, changes };
};
