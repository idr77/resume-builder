import type { ResumeData } from '../types/resume';
import type { JobApplication } from '../types/tracker';
import { BillingApiError } from '../types/billing';
import { apiService, type SavedVersion } from './apiService';
import { callFeatureLlm } from './aiFeatureClient';
import { buildCoverLetterPrompt } from './aiContext/jobPrompts';
import { extractTargetCompany } from './appHelpers';
import {
  buildMessageFromTemplate,
  getDefaultTemplateByCategory,
  type BuiltMessage,
} from './messageLibrary';
import {
  markApplicationPending,
  markVersionPending,
  readLocalApplications,
  readLocalVersions,
  upsertLocalApplication,
  writeLocalApplications,
  writeLocalVersions,
  type SyncableVersion,
} from './syncHelpers';

export interface QuickApplyInput {
  companyName: string;
  roleTitle: string;
  location?: string;
  contractType?: 'cdi' | 'freelance' | '';
  salary?: string;
  createVersion: boolean;
  versionName?: string;
}

export interface QuickApplyLetterResult {
  letter: string;
  usedAi: boolean;
}

export interface QuickApplyResult {
  application: JobApplication;
  version?: SavedVersion;
  letter: string;
  followUpMessage: BuiltMessage;
  usedAi: boolean;
  cloudSaved: boolean;
}

/** Erreur de validation métier (entreprise ou poste manquant). */
export class QuickApplyValidationError extends Error {
  constructor(message = 'VALIDATION') {
    super(message);
    this.name = 'QuickApplyValidationError';
  }
}

/** Nettoie un fragment de texte : supprime crochets/placeholders et normalise les espaces. */
function sanitizeInline(value: string | undefined | null): string {
  return (value || '')
    .replace(/[[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function deepCloneResumeData(resumeData: ResumeData): ResumeData {
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(resumeData);
    }
  } catch {
    // Fallback JSON ci-dessous pour les objets non clonables.
  }
  return JSON.parse(JSON.stringify(resumeData)) as ResumeData;
}

function parseCompensationAmount(value: string | undefined): number | undefined {
  const raw = (value || '').trim();
  if (!raw) return undefined;
  let cleaned = raw
    .replace(/(?:€|eur|usd|\$)/gi, '')
    .trim()
    .replace(/\s/g, '');
  // Retire les séparateurs de milliers (55,000 / 55.000) avant de gérer la décimale.
  cleaned = cleaned.replace(/(\d)[,.](?=\d{3}(?:\D|$))/g, '$1');
  cleaned = cleaned.replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return undefined;
  const amount = Number(cleaned);
  return Number.isFinite(amount) && amount > 0 ? amount : undefined;
}

/** Retourne la date locale au format ISO `YYYY-MM-DD`. */
export function todayIso(): string {
  return formatLocalIsoDate(new Date());
}

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Ajoute `days` jours à une date ISO `YYYY-MM-DD` (calcul en date locale). */
export function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map((part) => Number(part));
  const date = new Date(year || 1970, (month || 1) - 1, day || 1);
  date.setDate(date.getDate() + days);
  return formatLocalIsoDate(date);
}

/**
 * Construit les valeurs par défaut du formulaire de candidature en 1 clic
 * à partir du CV actif et de l'offre cible (sans appel IA).
 */
export function buildQuickApplyDefaults(
  resumeData: ResumeData,
  language: 'fr' | 'en'
): QuickApplyInput {
  // La langue est conservée dans le contrat pour préparer un nom de version localisé côté appelant.
  void language;
  let companyName = '';
  try {
    companyName = sanitizeInline(
      extractTargetCompany(resumeData?.targetJobDescription || '')
    );
  } catch {
    companyName = '';
  }
  return {
    companyName,
    roleTitle: sanitizeInline(resumeData?.targetJobTitle),
    location: '',
    contractType: '',
    salary: '',
    createVersion: true,
    versionName: '',
  };
}

/**
 * Construit un nom de version lisible et borné pour la candidature dédiée.
 * `roleTitle — companyName (Candidature|Application)`, tronqué proprement.
 */
export function buildQuickApplyVersionName(
  input: Pick<QuickApplyInput, 'roleTitle' | 'companyName'>,
  language: 'fr' | 'en'
): string {
  const suffix = language === 'fr' ? ' (Candidature)' : ' (Application)';
  const role =
    sanitizeInline(input.roleTitle) || (language === 'fr' ? 'Poste' : 'Role');
  const company =
    sanitizeInline(input.companyName) || (language === 'fr' ? 'Entreprise' : 'Company');
  const maxBaseLength = Math.max(16, 80 - suffix.length);
  let base = `${role} — ${company}`;
  if (base.length > maxBaseLength) {
    base = base.slice(0, maxBaseLength).trimEnd();
    const lastSpace = base.lastIndexOf(' ');
    if (lastSpace > maxBaseLength * 0.6) {
      base = base.slice(0, lastSpace).trimEnd();
    }
    base = base.replace(/[\s—–,;:-]+$/, '').trimEnd();
  }
  return `${base}${suffix}`;
}

/**
 * Copie profonde défensive du CV avec la cible mise à jour pour la candidature.
 * Toutes les sections existantes sont préservées ; le titre du CV n'est pas inventé.
 */
export function buildDedicatedResumeData(
  resumeData: ResumeData,
  input: QuickApplyInput
): ResumeData {
  const cloned = deepCloneResumeData(resumeData);
  const roleTitle = sanitizeInline(input.roleTitle);
  return {
    ...cloned,
    targetJobDescription: resumeData.targetJobDescription || '',
    targetJobTitle: roleTitle || resumeData.targetJobTitle,
    personalInfo: {
      ...cloned.personalInfo,
      jobTitle: cloned.personalInfo?.jobTitle || '',
    },
  };
}

/**
 * Génère une lettre de motivation locale (corps uniquement) fondée sur le CV réel.
 * Aucun en-tête, aucune markdown, aucun placeholder entre crochets, aucun statut artificiel.
 */
export function buildLocalCoverLetter(
  resumeData: ResumeData,
  input: QuickApplyInput,
  language: 'fr' | 'en'
): string {
  const fr = language === 'fr';
  const name =
    sanitizeInline(resumeData?.personalInfo?.fullName) || (fr ? 'Candidat' : 'Candidate');
  const currentTitle = sanitizeInline(resumeData?.personalInfo?.jobTitle);
  const roleTitle =
    sanitizeInline(input.roleTitle) ||
    sanitizeInline(resumeData?.targetJobTitle) ||
    currentTitle;
  const companyName = sanitizeInline(input.companyName);
  const location = sanitizeInline(input.location);
  const contractType = input.contractType;

  const skills = (resumeData?.skills || [])
    .map((skill) => sanitizeInline(skill?.name))
    .filter(Boolean)
    .slice(0, 4);

  const experiences = (resumeData?.experience || [])
    .filter((exp) => exp && exp.showInCv !== false)
    .map((exp) => ({
      company: sanitizeInline(exp.company),
      role: sanitizeInline(exp.role),
    }))
    .filter((exp) => exp.company || exp.role)
    .slice(0, 2);

  const greeting = fr ? 'Madame, Monsieur,' : 'Dear Hiring Team,';
  const paragraphs: string[] = [];

  // Paragraphe 1 : accroche contextualisée entreprise / poste / titre actuel.
  if (fr) {
    if (roleTitle && companyName) {
      paragraphs.push(
        `Votre offre pour le poste de ${roleTitle} chez ${companyName} a retenu mon attention.`
      );
    } else if (companyName) {
      paragraphs.push(`Votre entreprise ${companyName} a retenu mon attention pour une nouvelle collaboration.`);
    } else if (roleTitle) {
      paragraphs.push(`Votre offre pour le poste de ${roleTitle} a retenu mon attention.`);
    } else {
      paragraphs.push('Votre entreprise a retenu mon attention pour une nouvelle collaboration.');
    }
  } else {
    if (roleTitle && companyName) {
      paragraphs.push(
        `I am writing to apply for the ${roleTitle} role at ${companyName}.`
      );
    } else if (companyName) {
      paragraphs.push(`I am interested in joining ${companyName} for a new collaboration.`);
    } else if (roleTitle) {
      paragraphs.push(`I am writing to apply for the ${roleTitle} role.`);
    } else {
      paragraphs.push('I am interested in joining your team for a new collaboration.');
    }
  }

  // Paragraphe 2 : expériences et compétences réelles du CV.
  let experienceSentence = '';
  if (experiences.length > 0) {
    const first = experiences[0];
    const where = first.company
      ? first.role
        ? fr
          ? `chez ${first.company} en tant que ${first.role}`
          : `at ${first.company} as ${first.role}`
        : fr
        ? `chez ${first.company}`
        : `at ${first.company}`
      : fr
      ? `en tant que ${first.role}`
      : `as ${first.role}`;
    experienceSentence = fr
      ? `Mon expérience ${where} m'a permis de consolider des compétences concrètes que je souhaite mettre à profit.`
      : `My experience ${where} has allowed me to build practical skills that I am eager to bring to your team.`;
  } else if (currentTitle) {
    experienceSentence = fr
      ? `J'exerce actuellement comme ${currentTitle} et je souhaite poursuivre mon évolution dans ce domaine.`
      : `I currently work as ${currentTitle} and want to continue growing in this field.`;
  } else if (skills.length === 0) {
    experienceSentence = fr
      ? "Mon parcours m'a permis de développer une réelle capacité d'adaptation et un goût pour le travail bien fait."
      : 'My background has helped me develop strong adaptability and a commitment to doing quality work.';
  }

  let skillsSentence = '';
  if (skills.length > 0) {
    skillsSentence = fr
      ? `Je maîtrise notamment ${skills.join(', ')}.`
      : `My core skills include ${skills.join(', ')}.`;
  }

  const background = [experienceSentence, skillsSentence].filter(Boolean).join(' ');
  if (background) {
    paragraphs.push(background);
  }

  // Paragraphe 3 : disponibilité / échange, avec lieu et type de contrat si fournis.
  if (fr) {
    const locationPart = location ? ` pour ce poste basé à ${location}` : '';
    const contractPart =
      contractType === 'freelance'
        ? ' dans le cadre d’une mission freelance'
        : contractType === 'cdi'
        ? ' dans le cadre d’un CDI'
        : '';
    paragraphs.push(
      `Un échange avec votre équipe me permettrait de présenter plus en détail ma motivation${locationPart}${contractPart}.`
    );
  } else {
    const locationPart = location ? ` for this role based in ${location}` : '';
    const contractPart =
      contractType === 'freelance'
        ? ' on a freelance basis'
        : contractType === 'cdi'
        ? ' as a permanent employee'
        : '';
    paragraphs.push(
      `I would welcome the opportunity to discuss my motivation${locationPart}${contractPart} and how I could contribute to your team.`
    );
  }

  const closing = fr
    ? "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées."
    : 'Sincerely,';

  return `${greeting}\n\n${paragraphs.join('\n\n')}\n\n${closing}\n\n${name}`;
}

function cleanLlmLetter(raw: string): string {
  let text = (raw || '').trim();
  text = text.replace(/^```[a-zA-Z0-9_-]*\s*\n?/, '').replace(/\n?```$/, '').trim();
  return text;
}

/**
 * Tente de générer la lettre via le pipeline IA unifié puis bascule sur le modèle local
 * en cas d'absence de clé, de mode hors-ligne ou de toute erreur. Ne lève jamais.
 */
export async function generateQuickApplyLetter(
  resumeData: ResumeData,
  input: QuickApplyInput,
  language: 'fr' | 'en'
): Promise<QuickApplyLetterResult> {
  try {
    const { systemPrompt, userPrompt } = buildCoverLetterPrompt({
      resumeData,
      jobDescription: resumeData.targetJobDescription || '',
      language,
      companyName: input.companyName,
      roleTitle: input.roleTitle,
      location: input.location,
      contractType: input.contractType,
    });
    const raw = await callFeatureLlm(systemPrompt, userPrompt, {
      feature: 'COVER_LETTER',
    });
    const letter = cleanLlmLetter(raw);
    if (letter) {
      return { letter, usedAi: true };
    }
    return {
      letter: buildLocalCoverLetter(resumeData, input, language),
      usedAi: false,
    };
  } catch {
    return {
      letter: buildLocalCoverLetter(resumeData, input, language),
      usedAi: false,
    };
  }
}

/**
 * Construit le message de relance par défaut depuis la bibliothèque de messages,
 * prérempli avec les données réelles du candidat et de la candidature.
 */
export function buildQuickApplyFollowUpMessage(
  resumeData: ResumeData,
  applicationLike: Pick<JobApplication, 'companyName' | 'roleTitle'>,
  language: 'fr' | 'en'
): BuiltMessage {
  const template = getDefaultTemplateByCategory('follow_up', language);
  const context = {
    candidateName: resumeData?.personalInfo?.fullName?.trim() || undefined,
    companyName: applicationLike?.companyName?.trim() || undefined,
    roleTitle:
      applicationLike?.roleTitle?.trim() || resumeData?.targetJobTitle?.trim() || undefined,
    language,
  };
  if (!template) {
    const fr = language === 'fr';
    return {
      subject: fr
        ? `Relance — candidature ${context.roleTitle || 'ce poste'}`
        : `Follow-up — ${context.roleTitle || 'this role'} application`,
      body: fr
        ? `Bonjour,\n\nJe me permets de revenir vers vous concernant ma candidature pour le poste de ${
            context.roleTitle || 'ce poste'
          } chez ${context.companyName || 'votre entreprise'}.\n\nBien cordialement,\n${
            context.candidateName || 'Candidat'
          }`
        : `Hello,\n\nI am following up on my application for the ${
            context.roleTitle || 'this role'
          } role at ${context.companyName || 'your company'}.\n\nBest regards,\n${
            context.candidateName || 'Candidate'
          }`,
    };
  }
  return buildMessageFromTemplate(template, context);
}

/**
 * Orchestrateur « Candidature en 1 clic » :
 * version de CV dédiée (locale + Cloud si connecté), lettre (fournie ou IA/repli local),
 * candidature locale (+ API si connecté) et message de relance.
 */
export async function createQuickApply(
  input: QuickApplyInput,
  resumeData: ResumeData,
  language: 'fr' | 'en',
  options?: { coverLetterText?: string }
): Promise<QuickApplyResult> {
  const companyName = sanitizeInline(input.companyName);
  const roleTitle = sanitizeInline(input.roleTitle);
  if (!companyName || !roleTitle) {
    throw new QuickApplyValidationError('VALIDATION');
  }

  const normalizedInput: QuickApplyInput = {
    ...input,
    companyName,
    roleTitle,
    location: sanitizeInline(input.location),
    contractType: input.contractType || '',
    salary: (input.salary || '').trim(),
    versionName: input.versionName?.trim() || undefined,
  };

  const dedicatedResumeData = buildDedicatedResumeData(resumeData, normalizedInput);
  const isLoggedIn = Boolean(apiService.isLoggedIn());
  let cloudSaved = false;

  let version: SavedVersion | undefined;
  if (normalizedInput.createVersion) {
    const nowIso = new Date().toISOString();
    const tempId = `quick-apply-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const name =
      normalizedInput.versionName ||
      buildQuickApplyVersionName(normalizedInput, language);
    const localVersion: SyncableVersion = {
      id: tempId,
      name,
      updatedAt: nowIso,
      updatedAtIso: nowIso,
      data: dedicatedResumeData,
      isLocked: false,
      pendingSync: false,
    };
    const existingVersions = readLocalVersions();
    writeLocalVersions([localVersion, ...existingVersions]);
    version = localVersion;

    if (isLoggedIn) {
      try {
        const saved = await apiService.saveVersion(name, dedicatedResumeData);
        const currentVersions = readLocalVersions();
        const updatedVersions = currentVersions.map((entry) =>
          entry.id === tempId
            ? {
                ...saved,
                isLocked: saved.isLocked ?? false,
                pendingSync: false,
              }
            : entry
        );
        writeLocalVersions(updatedVersions);
        version = saved;
      } catch (error) {
        if (error instanceof BillingApiError) {
          throw error;
        }
        const currentVersions = readLocalVersions();
        const pendingVersions = currentVersions.map((entry) =>
          entry.id === tempId ? { ...entry, pendingSync: true } : entry
        );
        writeLocalVersions(pendingVersions);
        try {
          markVersionPending(tempId);
        } catch {
          // La persistance locale reste fonctionnelle même si le marquage échoue.
        }
        const pendingVersion: SyncableVersion = { ...localVersion, pendingSync: true };
        version = pendingVersion;
      }
    }
  }

  let letterResult: QuickApplyLetterResult;
  const providedLetter = options?.coverLetterText?.trim();
  if (providedLetter) {
    letterResult = { letter: providedLetter, usedAi: false };
  } else {
    letterResult = await generateQuickApplyLetter(
      resumeData,
      normalizedInput,
      language
    );
  }

  const appliedDate = todayIso();
  const nextFollowUpDate = addDaysIso(appliedDate, 7);
  const salaryAmount = parseCompensationAmount(normalizedInput.salary);
  const contractType = normalizedInput.contractType || '';
  const notes =
    normalizedInput.salary && salaryAmount === undefined
      ? language === 'fr'
        ? `Rémunération visée : ${normalizedInput.salary}`
        : `Target compensation: ${normalizedInput.salary}`
      : undefined;

  const applicationDraft: JobApplication = {
    id: Date.now().toString(),
    companyName,
    roleTitle,
    jobDescription: resumeData.targetJobDescription || '',
    appliedDate,
    status: 'applied',
    interviewSteps: [],
    resumeDataUsed: dedicatedResumeData,
    resumeVersionId: version?.id || 'active',
    coverLetterText: letterResult.letter,
    location: normalizedInput.location || undefined,
    contractType: contractType || undefined,
    nextFollowUpDate,
    lastContactDate: appliedDate,
    ...(salaryAmount !== undefined && contractType === 'cdi'
      ? { salaryExpectation: salaryAmount }
      : {}),
    ...(salaryAmount !== undefined && contractType === 'freelance'
      ? { tjmExpectation: salaryAmount }
      : {}),
    ...(notes ? { notes } : {}),
  };

  upsertLocalApplication(applicationDraft);
  let application = applicationDraft;

  if (isLoggedIn) {
    try {
      const saved = await apiService.saveApplication(applicationDraft);
      const localApps = readLocalApplications();
      const index = localApps.findIndex((item) => item.id === applicationDraft.id);
      if (index === -1) {
        localApps.unshift(saved);
      } else {
        localApps[index] = saved;
      }
      writeLocalApplications(localApps);
      application = saved;
      cloudSaved = true;
    } catch (error) {
      if (error instanceof BillingApiError) {
        throw error;
      }
      try {
        markApplicationPending(applicationDraft.id);
      } catch {
        // Persistance locale conservée.
      }
    }
  }

  const followUpMessage = buildQuickApplyFollowUpMessage(
    resumeData,
    application,
    language
  );

  return {
    application,
    version,
    letter: letterResult.letter,
    followUpMessage,
    usedAi: letterResult.usedAi,
    cloudSaved,
  };
}
