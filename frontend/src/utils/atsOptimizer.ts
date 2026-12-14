import { NormalizedITSkills } from './itSkillsDictionary';
import type { ResumeData } from '../types/resume';

export interface TitleAnalysis {
  match: 'exact' | 'partial' | 'none';
  resumeTitle: string;
  targetTitle: string;
  recommendation: string;
}

export interface ContactAnalysis {
  hasEmail: boolean;
  hasPhone: boolean;
  hasLinkedIn: boolean;
  hasPortfolio: boolean;
  missingCrucial: string[];
  score: number; // 0 to 100
}

export interface ActionVerbsAnalysis {
  foundVerbs: string[];
  count: number;
  score: number; // 0 to 100
  recommendations: string[];
}

export interface WeightedKeyword {
  keyword: string;
  weight?: 1 | 2;
  category?: 'must-have' | 'nice-to-have';
}

export type AtsKeywordInput = string | WeightedKeyword;

export interface OptimizationResult {
  matchScore: number;
  foundKeywords: string[];
  missingKeywords: string[];
  targetKeywords: string[];
  titleAnalysis: TitleAnalysis;
  contactAnalysis: ContactAnalysis;
  actionVerbsAnalysis: ActionVerbsAnalysis;
}

/**
 * Normalizes text by removing diacritics/accents and converting to lowercase.
 */
export const normalizeText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// Action Verbs Dictionaries for ATS scanning
const ACTION_VERBS_FR = [
  'géré', 'piloté', 'développé', 'conçu', 'dirigé', 'optimisé', 'accéléré', 'déployé', 'créé', 
  'élaboré', 'résolu', 'négocié', 'conduit', 'coordonné', 'supervisé', 'analysé', 'implémenté', 
  'administré', 'structuré', 'propulsé', 'augmenté', 'réduit', 'conduit', 'concrétisé', 'dirigé'
];

const ACTION_VERBS_EN = [
  'managed', 'piloted', 'developed', 'designed', 'directed', 'optimized', 'accelerated', 'deployed', 
  'created', 'established', 'resolved', 'negotiated', 'conducted', 'coordinated', 'supervised', 
  'analyzed', 'implemented', 'administered', 'structured', 'spearheaded', 'pioneered', 'improved', 
  'increased', 'reduced', 'led', 'built', 'achieved', 'delivered', 'facilitated', 'maximized'
];

export const extractJDKeywords = (jdText: string): string[] => {
  if (!jdText) return [];
  
  const keywordsFound = new Set<string>();
  const normalizedJd = jdText.toLowerCase();

  NormalizedITSkills.forEach(skill => {
    if (skill.includes(' ')) {
      if (normalizedJd.includes(skill)) {
        keywordsFound.add(skill);
      }
    } else {
      const escapedSkill = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escapedSkill}\\b`, 'i');
      if (regex.test(normalizedJd)) {
        keywordsFound.add(skill);
      }
    }
  });

  return Array.from(keywordsFound);
};

// Heuristic to extract target job title from Job Description
export const extractTargetJobTitle = (jdText: string): string => {
  if (!jdText) return '';
  const lines = jdText.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return '';

  // Look for prefixes like "Title:", "Role:", "Poste:", "Job:"
  const prefixRegex = /^(job\s+)?(title|role|position|poste|intitulé)\s*:\s*(.+)$/i;
  for (const line of lines.slice(0, 5)) {
    const match = line.match(prefixRegex);
    if (match && match[3]) {
      return match[3].trim();
    }
  }

  // Fallback: Use the first short line (under 50 chars) which is likely the title
  for (const line of lines.slice(0, 3)) {
    if (line.length > 3 && line.length < 50) {
      return line;
    }
  }

  return lines[0].slice(0, 40);
};

export const SYNONYM_GROUPS = [
  ['ci', 'cd', 'ci/cd', 'intégration continue', 'déploiement continu', 'continuous integration', 'continuous deployment'],
  ['qualité logicielle', 'quality assurance', 'software quality', 'sonarqube', 'sonar'],
  ['javascript', 'js'],
  ['typescript', 'ts'],
  ['docker', 'containers', 'conteneurs'],
  ['kubernetes', 'k8s'],
  ['agile', 'scrum', 'agilité', 'méthodologie agile'],
  ['react', 'reactjs', 'react.js'],
  ['vue', 'vuejs', 'vue.js'],
  ['angular', 'angularjs'],
  ['node', 'nodejs', 'node.js'],
  ['bdd', 'tdd', 'test driven development', 'behavior driven development', 'tests unitaires', 'unit tests'],
  ['sql', 'relational database', 'base de données relationnelle']
];

export const deduplicateSynonyms = (keywords: string[]): string[] => {
  const result: string[] = [];
  const lowercaseResult = new Set<string>();

  keywords.forEach(keyword => {
    const trimmed = keyword.trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();

    // Check if a synonym of this keyword is already in result
    let hasSynonym = false;
    for (const group of SYNONYM_GROUPS) {
      const isInGroup = group.some(term => term.toLowerCase() === lower);
      if (isInGroup) {
        if (group.some(term => lowercaseResult.has(term.toLowerCase()))) {
          hasSynonym = true;
          break;
        }
      }
    }

    if (!hasSynonym && !lowercaseResult.has(lower)) {
      result.push(trimmed);
      lowercaseResult.add(lower);
    }
  });

  return result;
};

export const analyzeResumeMatch = (resumeData: ResumeData, extraKeywords: AtsKeywordInput[] = []): OptimizationResult => {
  const jdText = resumeData.targetJobDescription || '';
  // Normalize AI-provided keywords (supports both plain strings and WeightedKeyword objects)
  const normalizedInputs = extraKeywords
    .map((item): { keyword: string; weight: 1 | 2 } => {
      if (typeof item === 'string') {
        return { keyword: item.trim(), weight: 1 };
      }
      const weight: 1 | 2 = item.weight === 2 || item.category === 'must-have' ? 2 : 1;
      return { keyword: item.keyword.trim(), weight };
    })
    .filter(item => item.keyword.length > 0);

  const targetKeywords = normalizedInputs.map(item => item.keyword);
  const language = resumeData.language;

  // 1. Title Match Analysis
  const resumeTitle = resumeData.personalInfo.jobTitle || '';
  const targetTitle = extractTargetJobTitle(jdText);
  let titleMatch: 'exact' | 'partial' | 'none' = 'none';
  let titleRec = '';

  if (targetTitle && resumeTitle) {
    const cleanResume = normalizeText(resumeTitle).trim();
    const cleanTarget = normalizeText(targetTitle).trim();
    
    if (cleanResume === cleanTarget) {
      titleMatch = 'exact';
      titleRec = language === 'fr' 
        ? "Parfait ! Le titre de votre CV correspond exactement à l'offre." 
        : "Perfect! Your resume title matches the job offer exactly.";
    } else {
      // Check for partial matches (shared words)
      const resumeWords = cleanResume.split(/\s+/).filter(w => w.length > 3);
      const targetWords = cleanTarget.split(/\s+/).filter(w => w.length > 3);
      const hasIntersection = resumeWords.some(w => targetWords.includes(w));
      
      if (hasIntersection) {
        titleMatch = 'partial';
        titleRec = language === 'fr'
          ? `Correspondance partielle. Envisagez de renommer en "${targetTitle}" pour maximiser le score ATS.`
          : `Partial match. Consider renaming to exact "${targetTitle}" to maximize your ATS indexing.`;
      } else {
        titleMatch = 'none';
        titleRec = language === 'fr'
          ? `Incohérence détectée. Votre titre est "${resumeTitle}" mais l'offre cible "${targetTitle}". Adaptez le titre.`
          : `Mismatch detected. Your title is "${resumeTitle}" but the job targets "${targetTitle}". Align your title.`;
      }
    }
  } else {
    titleRec = language === 'fr'
      ? "Collez une annonce pour comparer le titre de votre CV avec le poste ciblé."
      : "Paste a job description to analyze how well your job title aligns.";
  }

  // 2. Contact Completeness Analysis
  const hasEmail = !!resumeData.personalInfo.email;
  const hasPhone = !!resumeData.personalInfo.phone;
  const hasLinkedIn = !!resumeData.personalInfo.linkedin;
  const hasPortfolio = !!resumeData.personalInfo.portfolio;
  
  const missingCrucial: string[] = [];
  if (!hasEmail) missingCrucial.push(language === 'fr' ? 'Email' : 'Email');
  if (!hasPhone) missingCrucial.push(language === 'fr' ? 'Téléphone' : 'Phone');
  
  let contactScore = 0;
  if (hasEmail) contactScore += 40;
  if (hasPhone) contactScore += 40;
  if (hasLinkedIn) contactScore += 10;
  if (hasPortfolio) contactScore += 10;

  const contactAnalysis: ContactAnalysis = {
    hasEmail,
    hasPhone,
    hasLinkedIn,
    hasPortfolio,
    missingCrucial,
    score: contactScore
  };

  // 3. Action Verbs Analysis (accent-normalized & tolerant to infinitive/plural forms)
  const resumeTextParts = [
    resumeData.personalInfo.jobTitle,
    resumeData.summary,
    ...resumeData.experience.map(e => `${e.role} ${e.company} ${e.description}`),
    ...resumeData.education.map(e => `${e.degree} ${e.school} ${e.description}`),
    ...resumeData.skills.map(s => s.name),
    ...resumeData.resumeLanguages.map(l => l.name)
  ];
  const combinedResumeText = normalizeText(resumeTextParts.join('\n'));
  
  const verbsList = language === 'fr' ? ACTION_VERBS_FR : ACTION_VERBS_EN;
  const foundVerbsSet = new Set<string>();
  
  verbsList.forEach(verb => {
    const normalizedVerb = normalizeText(verb);
    // Strip trailing 'e' / 'ed' to match infinitive, feminine, or plural forms
    const stem = language === 'fr'
      ? normalizedVerb.replace(/e$/, '')
      : normalizedVerb.replace(/ed$/, '');
    const suffixPattern = language === 'fr' ? '(?:e|er|ee|es|ees)?' : '(?:ed|e|es|ing)?';
    const regex = new RegExp(`\\b${stem}${suffixPattern}\\b`, 'i');
    if (regex.test(combinedResumeText)) {
      foundVerbsSet.add(verb);
    }
  });

  const foundVerbs = Array.from(foundVerbsSet);
  const verbCount = foundVerbs.length;
  const verbScore = Math.min(100, Math.round((verbCount / 5) * 100)); // Target at least 5 action verbs
  
  const verbRecs: string[] = [];
  if (verbCount < 3) {
    verbRecs.push(language === 'fr' 
      ? "Utilisez plus de verbes d'action au début de vos puces d'expérience pour dynamiser l'impact robot et recruteur."
      : "Use more strong action verbs at the beginning of your bullet points to maximize dynamic impact.");
  } else {
    verbRecs.push(language === 'fr'
      ? `Excellent ! Vous utilisez ${verbCount} verbes d'action pertinents pour illustrer vos réalisations.`
      : `Excellent! You use ${verbCount} strong action verbs to depict your milestones.`);
  }

  const actionVerbsAnalysis: ActionVerbsAnalysis = {
    foundVerbs,
    count: verbCount,
    score: verbScore,
    recommendations: verbRecs
  };

  // 4. Weighted Keywords Score with Accent Normalization, Plural Tolerance & Synonym Support
  const foundKeywords: string[] = [];
  const missingKeywords: string[] = [];
  let totalWeight = 0;
  let matchedWeight = 0;

  // Helper to check if a single keyword matches in resume (accent-insensitive, plural-tolerant)
  const isKeywordMatched = (kw: string): boolean => {
    const normalizedKw = normalizeText(kw).trim();
    if (!normalizedKw) return false;
    const escaped = normalizedKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const startBoundary = /^\w/.test(normalizedKw) ? '\\b' : '';
    const endBoundary = /\w$/.test(normalizedKw) ? 's?\\b' : '';
    const regex = new RegExp(`${startBoundary}${escaped}${endBoundary}`, 'i');
    return regex.test(combinedResumeText);
  };

  normalizedInputs.forEach(({ keyword, weight }) => {
    totalWeight += weight;

    // 1. Direct match check
    if (isKeywordMatched(keyword)) {
      foundKeywords.push(keyword);
      matchedWeight += weight;
      return;
    }

    // 2. Synonym check
    const lowerKw = normalizeText(keyword).trim();
    let synonymMatched = false;

    for (const group of SYNONYM_GROUPS) {
      if (group.some(term => normalizeText(term) === lowerKw)) {
        if (group.some(term => isKeywordMatched(term))) {
          synonymMatched = true;
          break;
        }
      }
    }

    if (synonymMatched) {
      foundKeywords.push(keyword);
      matchedWeight += weight;
    } else {
      missingKeywords.push(keyword);
    }
  });

  const matchScore = totalWeight === 0 
    ? 0 
    : Math.round((matchedWeight / totalWeight) * 100);

  return {
    matchScore,
    foundKeywords,
    missingKeywords,
    targetKeywords,
    titleAnalysis: {
      match: titleMatch,
      resumeTitle,
      targetTitle,
      recommendation: titleRec
    },
    contactAnalysis,
    actionVerbsAnalysis
  };
};
