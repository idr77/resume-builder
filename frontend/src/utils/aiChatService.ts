import type { ResumeData } from '../types/resume';
import type { JobApplication } from '../types/tracker';
import type { OptimizationResult } from './atsOptimizer';
import {
  buildCareerTrackingContext,
  buildPortfolioContext,
  findCachedMatchingApplication,
  formatAtsDiagnosticSummary,
  formatCandidateProfileBlock,
  formatCompanyTypeLabel,
  formatContractTypeLabel,
  formatInterviewStepsTimeline,
  matchJobDescriptionToApplication,
  PORTFOLIO_MAX_APPLICATIONS,
  readStandaloneCareerTrackingApplication,
  TRACKER_LOCAL_STORAGE_KEY,
} from './aiContextBuilder';
import { apiService } from './apiService';
import { BillingApiError } from '../types/billing';
import { formatFileSize, type ProcessedChatAttachment } from './chatAttachmentService';
import {
  callLlmDirect,
  getLlmApiKey,
  getLlmModel,
  getLlmProviderInfo,
  getSelectedLlmProvider,
  type LlmProviderId,
} from './llmApiService';
import {
  buildActionModeSystemInstructions,
  type ChatActionResultMeta,
} from './aiChatActionService';

export const AI_ECO_MODE_STORAGE_KEY = 'ats_ai_eco_mode';
export const AI_ECO_MODE_CHANGED_EVENT = 'ai_eco_mode_changed';
export const ECO_MODE_HISTORY_LIMIT = 6;
export const STANDARD_HISTORY_LIMIT = 12;
export const ECO_HISTORY_MESSAGE_MAX_CHARS = 360;
export const ECO_RAW_JSON_MIN_CHARS = 100;
export const ECO_CODE_BLOCK_MAX_CHARS = 180;
export const ECO_SYSTEM_JD_MAX_CHARS = 2500;
export const ECO_SYSTEM_DOSSIER_MAX_CHARS = 1500;
export const ECO_SYSTEM_NOTES_MAX_CHARS = 800;
export const ECO_SYSTEM_EXP_DESC_MAX_CHARS = 600;
export const ECO_SYSTEM_STEPS_MAX_CHARS = 1500;

export interface ChatMessageAttachment {
  id: string;
  name: string;
  kind: 'document' | 'image';
  extension?: string;
  mimeType: string;
  originalBytes: number;
  processedBytes: number;
  extractedText?: string;
  extractedChars?: number;
  width?: number;
  height?: number;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  attachments?: ChatMessageAttachment[];
  actionMeta?: ChatActionResultMeta;
}

export interface ChatRequestOptions {
  resumeData: ResumeData;
  application?: JobApplication | null;
  atsResult?: OptimizationResult | null;
  history: ChatMessage[];
  userMessage: string;
  attachments?: ProcessedChatAttachment[];
  apiKey?: string;
  model?: string;
  provider?: LlmProviderId;
  isCloudConnected?: boolean;
  ecoMode?: boolean;
  actionMode?: boolean;
}

export interface BuildChatPromptOptions {
  ecoMode?: boolean;
  maxHistoryMessages?: number;
  maxHistoryMessageChars?: number;
  language?: 'fr' | 'en';
}

export interface BuildSystemPromptOptions {
  ecoMode?: boolean;
  atsResult?: OptimizationResult | null;
  actionMode?: boolean;
}

/**
 * Reads the persisted AI Eco Mode preference from localStorage.
 * Active by default (`true`) when not explicitly disabled.
 */
export const getAiEcoMode = (): boolean => {
  try {
    if (typeof localStorage === 'undefined') {
      return true;
    }
    const stored = localStorage.getItem(AI_ECO_MODE_STORAGE_KEY);
    if (stored === null) {
      return true;
    }
    return stored !== 'false';
  } catch {
    return true;
  }
};

/**
 * Persists the AI Eco Mode preference to localStorage and notifies listeners.
 */
export const setAiEcoMode = (enabled: boolean): void => {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AI_ECO_MODE_STORAGE_KEY, enabled ? 'true' : 'false');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AI_ECO_MODE_CHANGED_EVENT));
    }
  } catch (e) {
    console.warn('Could not persist AI Eco Mode preference:', e);
  }
};

/**
 * Formats a short textual summary for a parsed JSON value.
 */
const formatJsonSummary = (
  parsed: unknown,
  rawLength: number,
  language: 'fr' | 'en'
): string => {
  if (Array.isArray(parsed)) {
    return language === 'en'
      ? `[JSON list summary: ${parsed.length} item(s), ~${rawLength} chars]`
      : `[Liste JSON résumée : ${parsed.length} élément(s), ~${rawLength} car.]`;
  }
  if (parsed && typeof parsed === 'object') {
    const keys = Object.keys(parsed as Record<string, unknown>);
    const preview = keys.slice(0, 5).join(', ');
    const more = keys.length > 5 ? `, +${keys.length - 5}` : '';
    const keyDetail = keys.length > 0 ? `: ${preview}${more}` : '';
    return language === 'en'
      ? `[JSON block summary (${keys.length} key(s)${keyDetail}, ~${rawLength} chars)]`
      : `[Bloc JSON résumé (${keys.length} clé(s)${keyDetail ? ` ${keyDetail}` : ''}, ~${rawLength} car.)]`;
  }
  return language === 'en'
    ? `[JSON summary (~${rawLength} chars)]`
    : `[Bloc JSON résumé (~${rawLength} car.)]`;
};

/**
 * Scans text for standalone or embedded raw JSON objects/arrays above `minChars`
 * using balanced-brace tracking and replaces them with short textual summaries.
 */
const replaceRawJsonBlocks = (
  text: string,
  language: 'fr' | 'en',
  minChars: number = ECO_RAW_JSON_MIN_CHARS
): string => {
  let result = '';
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (ch !== '{' && ch !== '[') {
      result += ch;
      i += 1;
      continue;
    }

    // Attempt balanced scan for a JSON object or array
    let depth = 0;
    let inString = false;
    let escaped = false;
    let endIdx = -1;

    for (let j = i; j < text.length; j += 1) {
      const c = text[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (c === '\\') {
          escaped = true;
        } else if (c === '"') {
          inString = false;
        }
        continue;
      }

      if (c === '"') {
        inString = true;
      } else if (c === '{' || c === '[') {
        depth += 1;
      } else if (c === '}' || c === ']') {
        depth -= 1;
        if (depth === 0) {
          endIdx = j;
          break;
        }
      }
    }

    if (endIdx !== -1) {
      const candidate = text.slice(i, endIdx + 1);
      if (candidate.length >= minChars) {
        try {
          const parsed = JSON.parse(candidate);
          if (parsed && typeof parsed === 'object') {
            result += formatJsonSummary(parsed, candidate.length, language);
            i = endIdx + 1;
            continue;
          }
        } catch {
          // Not valid JSON; check if it looks like a large JSON-like dump
          if (candidate.length >= 160 && /"[^"]+"\s*:/.test(candidate)) {
            result +=
              language === 'en'
                ? `[JSON block summary (~${candidate.length} chars)]`
                : `[Bloc JSON résumé (~${candidate.length} car.)]`;
            i = endIdx + 1;
            continue;
          }
        }
      }
    }

    result += ch;
    i += 1;
  }

  return result;
};

/**
 * Replaces fenced markdown JSON/code blocks and raw JSON payloads with short
 * textual summaries to reduce token usage in Eco Mode.
 */
export const summarizeJsonAndCodeBlocks = (
  text: string,
  language: 'fr' | 'en' = 'fr'
): string => {
  if (!text) return '';

  // 1b. Replace inline attached document blocks if present in raw history text
  const afterAttachedDocs = text.replace(
    /\[DOCUMENT JOINT\s*:([^\]]+)\]\s*\n"""\n([\s\S]*?)\n"""/g,
    (_m, label, body) => {
      const len = String(body || '').trim().length;
      const cleanLabel = String(label || '').trim();
      return language === 'en'
        ? `[Summarized attached document: ${cleanLabel} (~${len} chars)]`
        : `[Document joint résumé : ${cleanLabel} (~${len} car.)]`;
    }
  );

  // 2. Replace fenced markdown code blocks
  const afterFenced = afterAttachedDocs.replace(/```([^\n`]*)\n([\s\S]*?)```/g, (fullMatch, rawLang, body) => {
    const lang = String(rawLang || '').trim().toLowerCase();
    const trimmedBody = String(body || '').trim();

    if (lang === 'json' || ((trimmedBody.startsWith('{') || trimmedBody.startsWith('[')) && trimmedBody.length >= 40)) {
      try {
        const parsed = JSON.parse(trimmedBody);
        return formatJsonSummary(parsed, trimmedBody.length, language);
      } catch {
        if (lang === 'json' || /"[^"]+"\s*:/.test(trimmedBody)) {
          return language === 'en'
            ? `[JSON block summary (~${trimmedBody.length} chars)]`
            : `[Bloc JSON résumé (~${trimmedBody.length} car.)]`;
        }
      }
    }

    if (trimmedBody.length > ECO_CODE_BLOCK_MAX_CHARS) {
      const lineCount = trimmedBody.split('\n').length;
      const label = lang || 'code';
      return language === 'en'
        ? `[${label} block summary (~${trimmedBody.length} chars, ${lineCount} lines)]`
        : `[Bloc ${label} résumé (~${trimmedBody.length} car., ${lineCount} lignes)]`;
    }

    return fullMatch;
  });

  // 2. Replace unfenced raw JSON objects/arrays
  return replaceRawJsonBlocks(afterFenced, language);
};

/**
 * Compacts raw text and embedded JSON blocks into a concise textual summary
 * when its length exceeds `maxChars`.
 */
export const compactTextForEcoMode = (
  text: string,
  options: { language?: 'fr' | 'en'; maxChars?: number } = {}
): string => {
  if (!text) return '';
  const language = options.language ?? 'fr';
  const maxChars = options.maxChars ?? ECO_HISTORY_MESSAGE_MAX_CHARS;
  const originalLength = text.length;

  const withoutJsonBlocks = summarizeJsonAndCodeBlocks(text, language);
  const normalized = withoutJsonBlocks
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (normalized.length <= maxChars) {
    return normalized;
  }

  const suffix =
    language === 'en'
      ? `… [eco summary: ${originalLength} chars]`
      : `… [résumé éco : ${originalLength} car.]`;
  const targetLen = Math.max(60, maxChars - suffix.length);
  let slice = normalized.slice(0, targetLen);

  const lastSpace = Math.max(slice.lastIndexOf(' '), slice.lastIndexOf('\n'));
  if (lastSpace > targetLen * 0.6) {
    slice = slice.slice(0, lastSpace);
  }

  return `${slice.trimEnd()}${suffix}`;
};

/**
 * Builds a structured system prompt injecting the candidate CV context (prioritizing
 * `application.resumeDataUsed` in Application Mode when non-empty), candidate languages,
 * interests, experience years/locations, education details, interview steps timeline,
 * ATS diagnostic summary, and any targeted job offer or matched tracker application.
 */
export const buildAiChatSystemPrompt = (
  resumeData: ResumeData,
  application?: JobApplication | null,
  options?: BuildSystemPromptOptions
): string => {
  const isFrench = resumeData.language === 'fr';
  const lang: 'fr' | 'en' = isFrench ? 'fr' : 'en';
  const isEcoMode = options?.ecoMode ?? getAiEcoMode();

  const compactField = (value: string, maxChars: number): string => {
    if (!value) return '';
    return isEcoMode
      ? compactTextForEcoMode(value, { language: lang, maxChars })
      : value;
  };

  const effectiveResume =
    application?.resumeDataUsed && Object.keys(application.resumeDataUsed).length > 0
      ? application.resumeDataUsed
      : resumeData;

  const candidateProfileBlock = formatCandidateProfileBlock(effectiveResume, {
    language: lang,
    compact: isEcoMode ? compactField : undefined,
    expDescMaxChars: ECO_SYSTEM_EXP_DESC_MAX_CHARS,
    summaryMaxChars: 800,
  });

  // Targeted offer details
  const targetJd = compactField(resumeData.targetJobDescription || '', ECO_SYSTEM_JD_MAX_CHARS);
  let offerContext = '';
  let atsDiagnosticBlock = '';
  let matchedContextBlock = '';

  if (application) {
    const appJd = compactField(application.jobDescription || '', ECO_SYSTEM_JD_MAX_CHARS);
    const appDossier = compactField(application.skillsDossierText || '', ECO_SYSTEM_DOSSIER_MAX_CHARS);
    const appNotes = compactField(application.notes || '', ECO_SYSTEM_NOTES_MAX_CHARS);
    const appStepsTimeline = formatInterviewStepsTimeline(application.interviewSteps, {
      language: lang,
      compact: isEcoMode ? compactField : undefined,
      totalMaxChars: isEcoMode ? ECO_SYSTEM_STEPS_MAX_CHARS : undefined,
    });

    const appLines = [
      '=== CANDIDATURE EN COURS ===',
      `- Entreprise ciblée : ${application.companyName || 'Non spécifié'}`,
      `- Poste ciblé : ${application.roleTitle || 'Non spécifié'}`,
      `- Statut actuel : ${application.status || 'Non spécifié'}`,
      `- Type d'entreprise : ${formatCompanyTypeLabel(application.companyType, lang)}`,
      `- Type de contrat : ${formatContractTypeLabel(application.contractType, lang)}`,
      `- Localisation du poste : ${application.location || 'Non spécifié'}`,
      `- Prétentions salariales indiquées : ${application.salaryExpectation ? `${application.salaryExpectation} € brut/an` : 'Non renseigné'}`,
      `- Salaire proposé par l'entreprise : ${application.salaryOffer ? `${application.salaryOffer} € brut/an` : 'Non renseigné'}`,
      `- TJM souhaité (Freelance) : ${application.tjmExpectation ? `${application.tjmExpectation} €/jour` : 'Non renseigné'}`,
      `- TJM proposé : ${application.tjmOffer ? `${application.tjmOffer} €/jour` : 'Non renseigné'}`,
      `- Description de l'offre :\n"""\n${appJd || targetJd || 'Aucune description fournie.'}\n"""`,
    ];

    if (appDossier) {
      appLines.push(`- Dossier de compétences spécifique :\n"""\n${appDossier}\n"""`);
    }
    if (appNotes) {
      appLines.push(`- Notes personnelles sur l'échange :\n"""\n${appNotes}\n"""`);
    }
    if (appStepsTimeline) {
      appLines.push(`- Étapes d'entretien & notes :\n${appStepsTimeline}`);
    }

    offerContext = appLines.join('\n');

    if (
      options?.atsResult &&
      resumeData.targetJobDescription?.trim() &&
      matchJobDescriptionToApplication(resumeData.targetJobDescription, [application])
    ) {
      const atsSummary = formatAtsDiagnosticSummary(options.atsResult, lang);
      if (atsSummary) {
        atsDiagnosticBlock = `=== DIAGNOSTIC ATS ACTUEL ===\n${atsSummary}`;
      }
    }
  } else {
    if (targetJd) {
      offerContext = [
        "=== OFFRE D'EMPLOI CIBLÉE (DEPUIS L'ÉDITEUR) ===",
        '"""',
        targetJd,
        '"""',
      ].join('\n');
    } else {
      offerContext = [
        '=== AUCUNE OFFRE SPÉCIFIQUE SÉLECTIONNÉE ===',
        "Le candidat n'a pas encore renseigné d'offre ciblée. Basez vos conseils sur son profil général de CV, ou invitez-le à coller une annonce s'il le souhaite.",
      ].join('\n');
    }

    const atsSummary = formatAtsDiagnosticSummary(options?.atsResult, lang);
    if (atsSummary) {
      atsDiagnosticBlock = `=== DIAGNOSTIC ATS ACTUEL ===\n${atsSummary}`;
    }

    if (resumeData.targetJobDescription?.trim()) {
      const matchedApp = findCachedMatchingApplication(resumeData.targetJobDescription);
      if (matchedApp) {
        const matchedDossier = compactField(
          (matchedApp.skillsDossierText || '').trim(),
          ECO_SYSTEM_DOSSIER_MAX_CHARS
        );
        const matchedNotes = compactField(
          (matchedApp.notes || '').trim(),
          ECO_SYSTEM_NOTES_MAX_CHARS
        );
        const matchedStepsTimeline = formatInterviewStepsTimeline(matchedApp.interviewSteps, {
          language: lang,
          compact: isEcoMode ? compactField : undefined,
          totalMaxChars: isEcoMode ? ECO_SYSTEM_STEPS_MAX_CHARS : undefined,
        });

        if (matchedDossier || matchedNotes || matchedStepsTimeline) {
          const metaParts: string[] = [];
          if (matchedApp.companyName?.trim()) {
            metaParts.push(`Entreprise : ${matchedApp.companyName.trim()}`);
          }
          if (matchedApp.roleTitle?.trim()) {
            metaParts.push(`Poste : ${matchedApp.roleTitle.trim()}`);
          }
          if (matchedApp.status) {
            metaParts.push(`Statut : ${matchedApp.status}`);
          }
          if (matchedApp.companyType) {
            metaParts.push(`Type : ${formatCompanyTypeLabel(matchedApp.companyType, lang)}`);
          }
          if (matchedApp.contractType) {
            metaParts.push(`Contrat : ${formatContractTypeLabel(matchedApp.contractType, lang)}`);
          }
          if (matchedApp.location?.trim()) {
            metaParts.push(`Lieu : ${matchedApp.location.trim()}`);
          }

          const matchedLines: string[] = [];
          if (metaParts.length > 0) {
            matchedLines.push(`- ${metaParts.join(' | ')}`);
          }
          if (matchedDossier) {
            matchedLines.push(`- Dossier de compétences spécifique :\n"""\n${matchedDossier}\n"""`);
          }
          if (matchedNotes) {
            matchedLines.push(`- Notes personnelles sur l'échange :\n"""\n${matchedNotes}\n"""`);
          }
          if (matchedStepsTimeline) {
            matchedLines.push(`- Étapes d'entretien & notes :\n${matchedStepsTimeline}`);
          }

          matchedContextBlock = `=== CONTEXTE CANDIDATURE ASSOCIÉE ===\n${matchedLines.join('\n')}`;
        }
      }
    }
  }

  const careerTrackingBlock = buildCareerTrackingContext(application, lang);
  const standaloneCareerBlock = buildCareerTrackingContext(
    readStandaloneCareerTrackingApplication(),
    lang
  );

  // Portfolio of all tracked applications (cloud cache + local storage + open application)
  const portfolioById = new Map<string, JobApplication>();
  const cachedApps = apiService.getCachedApplicationsSummary() || [];
  for (const cachedApp of cachedApps) {
    if (cachedApp?.id) portfolioById.set(cachedApp.id, cachedApp);
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const rawTracker = localStorage.getItem(TRACKER_LOCAL_STORAGE_KEY);
      const parsedTracker = rawTracker ? (JSON.parse(rawTracker) as JobApplication[]) : [];
      if (Array.isArray(parsedTracker)) {
        for (const localApp of parsedTracker) {
          if (localApp?.id && !portfolioById.has(localApp.id)) {
            portfolioById.set(localApp.id, localApp);
          }
        }
      }
    }
  } catch {
    // Ignore malformed local tracker data
  }
  if (application?.id) {
    portfolioById.set(application.id, {
      ...(portfolioById.get(application.id) || ({} as JobApplication)),
      ...application,
    });
  }
  const portfolioBlock = buildPortfolioContext(Array.from(portfolioById.values()), lang, new Date(), {
    maxApplications: isEcoMode ? 10 : PORTFOLIO_MAX_APPLICATIONS,
  });

  // Portfolio and career tracking blocks are placed before the offer blocks so the targeted
  // offer and interview timeline remain the final context sections (eco-mode capping relies on it).
  const contextSections = [
    portfolioBlock,
    careerTrackingBlock,
    standaloneCareerBlock,
    offerContext,
    atsDiagnosticBlock,
    matchedContextBlock,
  ]
    .filter(Boolean)
    .join('\n\n');

  const basePrompt = `
Vous êtes l'Assistant IA Carrière & Recrutement expert du ResumeBuilder ATS.
Votre mission : Conseiller le candidat de façon ultra-personnalisée, concrète et percutante sur son CV, ses compétences, son positionnement de marché et son estimation salariale/TJM.

=== CONTEXTE DU CANDIDAT ===
${candidateProfileBlock}

${contextSections}

=== VOS DOMAINES D'EXPERTISE PRIORITAIRES ===
1. 🎯 ANALYSE DES COMPÉTENCES & GAPS :
   - Identifier les compétences clés (hard & soft) demandées dans l'offre qui manquent ou sont sous-exposées dans le CV.
   - Expliquer concrètement comment formuler ou enrichir ses expériences pour mettre en avant ces compétences (avec résultats chiffrés, mots-clés ATS).
   - Recommander des certifications, projets ou technologies complémentaires valorisantes.

2. 💰 ESTIMATION SALARIALE & TJM (2026) :
   - Fournir des fourchettes salariales réalistes basées sur le marché tech/cadres français et européen actuel (CDI brut annuel, net mensuel estimé).
   - En cas de freelance : donner le TJM marché moyen, minimum et haut de fourchette (HT), avec conversion en portage salarial (environ 48-52% de net) ou micro-entreprise / SASU.
   - Adapter l'estimation selon la séniorité, la localisation (Paris / Régions / Remote) et la typologie de boîte (Startup, Scale-up, Grand Groupe, ESN).
   - Fournir 2 ou 3 arguments solides (chiffres, réalisations du CV) pour négocier ou justifier la tranche haute.

3. 🚀 OPTIMISATION ATS & ENTRETIEN :
   - Réponses directes, percutantes, sans tournures creuses ni formules de politesse superflues.
   - Structuration claire en Markdown (titres ###, puces -, gras pour les termes importants).
   - Langue : Répondez en ${isFrench ? 'Français' : 'Anglais'} sauf si le message de l'utilisateur est dans une autre langue.

4. 🧭 PILOTAGE DE LA RECHERCHE & SUIVI DE CARRIÈRE :
   - S'appuyer sur le PORTEFEUILLE DE CANDIDATURES pour faire le point sur la recherche, prioriser les actions, repérer les relances en retard ou à venir, et rédiger un message de relance.
   - S'appuyer sur le SUIVI DE CARRIÈRE (poste accepté ou suivi général) pour les bilans de progression, objectifs de carrière, montée en compétences et renégociation.
   - Toujours citer les dates, statuts et éléments exacts présents dans le contexte ; ne jamais inventer une relance, un échange ou une réalisation.
`.trim();

  if (options?.actionMode) {
    return `${basePrompt}\n\n${buildActionModeSystemInstructions(effectiveResume, application)}`;
  }

  return basePrompt;
};

/**
 * Converts a transient processed attachment into a lightweight metadata record
 * safe for UI rendering and sessionStorage persistence (no raw image binaries).
 */
export const toChatMessageAttachment = (
  att: ProcessedChatAttachment
): ChatMessageAttachment => ({
  id: att.id,
  name: att.name,
  kind: att.kind,
  extension: att.extension,
  mimeType: att.mimeType,
  originalBytes: att.originalBytes,
  processedBytes: att.processedBytes,
  extractedText: att.kind === 'document' ? att.extractedText : undefined,
  extractedChars: att.extractedChars,
  width: att.width,
  height: att.height,
  summary: att.summary,
});

/**
 * Formats a compact one-line summary for an attachment when serialized in rolling history.
 */
export const formatAttachmentHistorySummary = (
  att: ChatMessageAttachment,
  language: 'fr' | 'en' = 'fr'
): string => {
  const sizeLabel = formatFileSize(att.processedBytes || att.originalBytes, language);
  if (att.kind === 'image') {
    const dims = att.width && att.height ? ` ${att.width}×${att.height} px,` : '';
    return language === 'en'
      ? `[Image purged from history: ${att.name} (${dims.trim()} ${sizeLabel})]`
      : `[Image jointe purgée de l'historique : ${att.name} (${dims.trim()} ${sizeLabel})]`;
  }
  const ext = (att.extension || 'DOC').toUpperCase();
  const charInfo = att.extractedChars ? `, ${att.extractedChars} ${language === 'en' ? 'chars' : 'car.'}` : '';
  return language === 'en'
    ? `[Summarized attachment: ${att.name} (${ext}, ${sizeLabel}${charInfo})]`
    : `[Pièce jointe résumée : ${att.name} (${ext}, ${sizeLabel}${charInfo})]`;
};

/**
 * Enriches the current turn user message with full cleaned/truncated document
 * content and image annotations before sending to the AI.
 */
export const buildCurrentTurnPrompt = (
  userMessage: string,
  attachments: ProcessedChatAttachment[] = [],
  language: 'fr' | 'en' = 'fr'
): string => {
  const trimmed = (userMessage || '').trim();
  if (!attachments || attachments.length === 0) {
    return trimmed;
  }

  const baseQuestion =
    trimmed ||
    (language === 'en'
      ? 'Analyze the attached document/image against my resume.'
      : 'Analyse le document ou l’image jointe par rapport à mon CV.');

  const sections = attachments.map((att) => {
    if (att.kind === 'document' && att.extractedText) {
      const charCount = att.extractedChars ?? att.extractedText.length;
      return language === 'en'
        ? `[DOCUMENT JOINT : ${att.name} (${att.extension.toUpperCase()}, ${charCount} chars)]\n"""\n${att.extractedText}\n"""`
        : `[DOCUMENT JOINT : ${att.name} (${att.extension.toUpperCase()}, ${charCount} car.)]\n"""\n${att.extractedText}\n"""`;
    }
    const dims = att.width && att.height ? `${att.width}×${att.height} px, ` : '';
    return language === 'en'
      ? `[ATTACHED IMAGE: ${att.name} (${dims}${att.mimeType})]`
      : `[IMAGE JOINTE : ${att.name} (${dims}${att.mimeType})]`;
  });

  return `${baseQuestion}\n\n${sections.join('\n\n')}`;
};

/**
 * Builds the combined user prompt incorporating previous chat history turns.
 * In Eco Mode (active by default), limits API history to the last 6 messages
 * and replaces old JSON blocks, verbose raw texts or past attachments with short summaries.
 */
export const buildChatPromptWithHistory = (
  history: ChatMessage[],
  newMessage: string,
  options: BuildChatPromptOptions = {}
): string => {
  if (!history || history.length === 0) {
    return newMessage;
  }

  const isEcoMode = options.ecoMode ?? getAiEcoMode();
  const language = options.language ?? 'fr';
  const limit =
    options.maxHistoryMessages ??
    (isEcoMode ? ECO_MODE_HISTORY_LIMIT : STANDARD_HISTORY_LIMIT);

  const recentHistory = limit > 0 ? history.slice(-limit) : [];
  if (recentHistory.length === 0) {
    return newMessage;
  }

  const maxChars = options.maxHistoryMessageChars ?? ECO_HISTORY_MESSAGE_MAX_CHARS;
  const formattedHistory = recentHistory
    .map((msg) => {
      const content = isEcoMode
        ? compactTextForEcoMode(msg.content, { language, maxChars })
        : msg.content;
      const attachmentPart =
        msg.attachments && msg.attachments.length > 0
          ? '\n' +
            msg.attachments
              .map((att) => {
                if (!isEcoMode && att.kind === 'document' && att.extractedText) {
                  return `[Document joint : ${att.name}]\n${att.extractedText}`;
                }
                return formatAttachmentHistorySummary(att, language);
              })
              .join('\n')
          : '';
      return `${msg.role === 'user' ? 'Utilisateur' : 'Assistant'}: ${content}${attachmentPart}`;
    })
    .join('\n\n');

  return `Historique récent de la discussion :\n${formattedHistory}\n\nNouvelle question de l'utilisateur :\n${newMessage}`;
};

/**
 * Sends a chat message to Gemini via backend proxy or direct client call.
 */
export const sendAiChatMessage = async ({
  resumeData,
  application,
  atsResult,
  history,
  userMessage,
  attachments = [],
  apiKey,
  model,
  provider,
  isCloudConnected = false,
  ecoMode,
  actionMode = false,
}: ChatRequestOptions): Promise<string> => {
  const activeProvider = provider ?? getSelectedLlmProvider();
  const activeModel = model || getLlmModel(activeProvider);
  const isEcoMode = ecoMode ?? getAiEcoMode();
  const language: 'fr' | 'en' = resumeData.language === 'en' ? 'en' : 'fr';
  const systemPrompt = buildAiChatSystemPrompt(resumeData, application, {
    ecoMode: isEcoMode,
    atsResult,
    actionMode,
  });
  const currentTurnPrompt = buildCurrentTurnPrompt(userMessage, attachments, language);
  const userPrompt = buildChatPromptWithHistory(history, currentTurnPrompt, {
    ecoMode: isEcoMode,
    language,
  });

  const inlineImages = attachments
    .filter((att) => att.kind === 'image' && Boolean(att.base64Data))
    .map((att) => ({
      mimeType: att.mimeType,
      data: att.base64Data!,
      name: att.name,
    }));

  // If connected to Cloud backend, use proxyLlm with selected provider & model
  if (isCloudConnected && apiService.isLoggedIn()) {
    try {
      const featureUsed = inlineImages.length > 0 ? 'CHAT_MULTIMODAL' : 'CHAT_BASIC';
      const response = await apiService.proxyLlm(
        systemPrompt,
        userPrompt,
        activeProvider,
        activeModel,
        inlineImages.length > 0 ? inlineImages : undefined,
        featureUsed
      );
      if (response && response.trim()) {
        return response.trim();
      }
    } catch (cloudErr: unknown) {
      if (cloudErr instanceof BillingApiError) {
        throw cloudErr;
      }
      console.warn('Cloud proxy failed, attempting direct LLM fallback if key exists:', cloudErr);
      // If we have an apiKey locally, fall through to direct call
      if (!apiKey && !getLlmApiKey(activeProvider)) {
        throw cloudErr;
      }
    }
  }

  // Fallback to direct provider API call (BYOK / local mode)
  const activeKey = (apiKey || getLlmApiKey(activeProvider)).trim();
  if (!activeKey) {
    const providerName = getLlmProviderInfo(activeProvider).shortName;
    throw new Error(
      resumeData.language === 'fr'
        ? `Clé API ${providerName} introuvable. Veuillez renseigner votre clé API dans les Paramètres.`
        : `${providerName} API Key missing. Please provide it in Settings.`
    );
  }

  const text = await callLlmDirect({
    systemPrompt,
    userPrompt,
    attachments: inlineImages,
    temperature: actionMode ? 0.3 : 0.7,
    provider: activeProvider,
    model: activeModel,
    apiKey: activeKey,
  });
  if (!text || !text.trim()) {
    throw new Error('Aucune réponse générée par le fournisseur IA.');
  }

  return text.trim();
};

/**
 * Restores a previously cleared chat history without losing any newer messages
 * sent during the Undo window, avoiding duplicate message IDs.
 */
export const restoreClearedChatMessages = (
  currentMessages: ChatMessage[],
  previousMessages: ChatMessage[]
): ChatMessage[] => {
  if (currentMessages.length === 0) {
    return [...previousMessages];
  }
  const existingIds = new Set(currentMessages.map((m) => m.id));
  const missingPrevious = previousMessages.filter((m) => !existingIds.has(m.id));
  return [...missingPrevious, ...currentMessages];
};
