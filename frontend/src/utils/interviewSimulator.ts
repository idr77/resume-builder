import type { ResumeData } from '../types/resume';
import { analyzeResumeMatch, deduplicateSynonyms, extractJDKeywords, normalizeText } from './atsOptimizer';
import { callFeatureLlm } from './aiFeatureClient';
import { cleanResumeForAiPrompt } from './aiContextBuilder';

export type SimulatorQuestionCategory =
  | 'motivation'
  | 'technical'
  | 'behavioral'
  | 'situational'
  | 'role';

export interface SimulatorQuestion {
  id: string;
  question: string;
  category: SimulatorQuestionCategory;
  hint?: string;
}

export type StarDimensionKey = 'situation' | 'task' | 'action' | 'result';

export interface StarDimension {
  key: StarDimensionKey;
  label: string;
  satisfied: boolean;
  score: 0 | 1;
  feedback: string;
}

export interface StarFeedback {
  score: 0 | 1 | 2 | 3 | 4;
  maxScore: 4;
  dimensions: StarDimension[];
  strengths: string[];
  suggestions: string[];
}

export interface SimulatorSession {
  questions: SimulatorQuestion[];
  answers: Record<string, string>;
  feedbacks: Record<string, StarFeedback>;
  source: 'ai' | 'local';
  updatedAt: string;
}

export interface SimulatorInput {
  companyName: string;
  roleTitle: string;
  jobDescription: string;
  resumeData: ResumeData;
  stepTitle?: string;
  language: 'fr' | 'en';
  count?: number;
}

export const INTERVIEW_SIMULATOR_STORAGE_KEY = 'ats_interview_simulator_sessions_v1';

const MIN_QUESTIONS = 5;
const MAX_QUESTIONS = 7;

const clampCount = (count?: number): number => {
  if (typeof count !== 'number' || !Number.isFinite(count)) return 6;
  return Math.min(MAX_QUESTIONS, Math.max(MIN_QUESTIONS, Math.round(count)));
};

const KEYWORD_DISPLAY: Record<string, string> = {
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  react: 'React',
  'react.js': 'React.js',
  'node.js': 'Node.js',
  nodejs: 'Node.js',
  'next.js': 'Next.js',
  'vue.js': 'Vue.js',
  sql: 'SQL',
  'ci/cd': 'CI/CD',
  api: 'API',
  rest: 'REST',
  restful: 'RESTful',
  aws: 'AWS',
  gcp: 'GCP',
  html: 'HTML',
  css: 'CSS',
  qa: 'QA',
  tdd: 'TDD',
  bdd: 'BDD',
  llm: 'LLM',
  ai: 'AI',
  'c++': 'C++',
  'c#': 'C#',
  '.net': '.NET',
};

const formatKeyword = (keyword: string): string => {
  const trimmed = keyword.trim();
  if (!trimmed) return '';
  const mapped = KEYWORD_DISPLAY[trimmed.toLowerCase()];
  if (mapped) return mapped;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
};

const isTechnicalStep = (stepTitle: string, roleTitle: string, keywords: string[]): boolean => {
  const normalizedStep = normalizeText(stepTitle || '');
  const normalizedRole = normalizeText(roleTitle || '');
  const hrPattern =
    /\b(rh|hr|human resources|ressources humaines|recrutement|recruiter|talent|culture|fit|motivation)\b/;
  const technicalPattern =
    /\b(tech|technique|technical|coding|code|dev|developer|developpeur|engineer|ingenieur|architecture|system design|data|devops|qa|test|live)\b/;

  if (hrPattern.test(normalizedStep) && !technicalPattern.test(normalizedStep)) {
    return false;
  }
  if (technicalPattern.test(normalizedStep)) {
    return true;
  }
  if (
    /\b(dev|developer|developpeur|engineer|ingenieur|software|data|devops|architect|architecte|qa|test|analyst|analyste)\b/.test(
      normalizedRole
    )
  ) {
    return true;
  }
  return keywords.length > 0;
};

/**
 * Generates 5 to 7 deterministic interview questions grounded in the job offer keywords,
 * role/company metadata, resume facts and interview step type. No fact is invented and
 * no bracket placeholder is ever emitted.
 */
export function generateLocalInterviewQuestions(input: SimulatorInput): SimulatorQuestion[] {
  const isFr = input.language === 'fr';
  const targetCount = clampCount(input.count);
  const company = (input.companyName || '').trim();
  const role =
    (input.roleTitle || '').trim() ||
    (input.resumeData?.personalInfo?.jobTitle || '').trim() ||
    (isFr ? 'ce poste' : 'this role');

  const keywords = deduplicateSynonyms(extractJDKeywords(input.jobDescription || ''));
  const topKeywords = keywords.slice(0, 4).map(formatKeyword).filter(Boolean);

  const resumeSkills = (input.resumeData?.skills || [])
    .map((skill) => (skill?.name || '').trim())
    .filter(Boolean);
  const matchingSkills = resumeSkills.filter((skill) => {
    const normalizedSkill = normalizeText(skill);
    if (!normalizedSkill) return false;
    const normalizedJd = normalizeText(input.jobDescription || '');
    return (
      normalizedJd.includes(normalizedSkill) ||
      keywords.some((keyword) => normalizeText(keyword) === normalizedSkill)
    );
  });
  const displaySkills = (matchingSkills.length > 0 ? matchingSkills : resumeSkills)
    .slice(0, 2)
    .map(formatKeyword);
  const firstExperience = (input.resumeData?.experience || []).find(
    (exp) => (exp?.company || '').trim() && (exp?.role || '').trim()
  );

  const technical = isTechnicalStep(input.stepTitle || '', role, keywords);

  const draft: Array<Omit<SimulatorQuestion, 'id'>> = [];
  const addQuestion = (
    question: string,
    category: SimulatorQuestionCategory,
    hint?: string
  ): void => {
    const trimmed = question.trim();
    if (!trimmed) return;
    if (draft.some((item) => item.question.toLowerCase() === trimmed.toLowerCase())) return;
    draft.push({ question: trimmed, category, hint });
  };

  const starHint = isFr
    ? 'Structurez votre réponse avec la méthode STAR : Situation, Tâche, Action, Résultat.'
    : 'Structure your answer with the STAR method: Situation, Task, Action, Result.';

  if (isFr) {
    addQuestion(
      company
        ? `Pourquoi souhaitez-vous rejoindre ${company} en tant que ${role} ?`
        : `Pourquoi ce poste de ${role} vous intéresse-t-il ?`,
      'motivation',
      "Reliez votre motivation à des éléments concrets de l'offre et de votre parcours."
    );

    if (topKeywords.length > 0) {
      const pair =
        topKeywords.length > 1
          ? `${topKeywords[0]} et ${topKeywords[1]}`
          : topKeywords[0];
      addQuestion(
        `Pouvez-vous décrire une expérience concrète où vous avez utilisé ${pair} ?`,
        technical ? 'technical' : 'role',
        starHint
      );
    } else if (displaySkills.length > 0) {
      addQuestion(
        `Pouvez-vous décrire une expérience concrète où vous avez mobilisé ${displaySkills.join(' et ')} ?`,
        technical ? 'technical' : 'role',
        starHint
      );
    }

    if (technical && topKeywords.length > 2) {
      addQuestion(
        `Comment aborderiez-vous un problème de conception ou de qualité impliquant ${topKeywords[2]} dans un contexte de production ?`,
        'technical',
        'Expliquez votre démarche étape par étape, les compromis envisagés et les critères de validation.'
      );
    }

    if (firstExperience) {
      addQuestion(
        `Dans votre expérience chez ${firstExperience.company.trim()} en tant que ${firstExperience.role.trim()}, quelle réalisation a eu le plus d'impact et comment l'avez-vous obtenue ?`,
        'behavioral',
        starHint
      );
    } else {
      addQuestion(
        "Donnez un exemple concret de réalisation professionnelle dont vous êtes fier et expliquez comment vous l'avez menée.",
        'behavioral',
        starHint
      );
    }

    addQuestion(
      'Racontez une situation où vous avez dû résoudre un problème complexe sous contrainte de délai. Quelle a été votre démarche ?',
      'situational',
      starHint
    );

    if (technical) {
      const techLabel = topKeywords[0] ? ` utilisant ${topKeywords[0]}` : ' technique';
      addQuestion(
        `Comment vérifieriez-vous la qualité et la maintenabilité d'une solution${techLabel} ?`,
        'technical',
        'Évoquez les tests, la revue de code, la documentation et le suivi en production.'
      );
    } else {
      addQuestion(
        'Comment gérez-vous un désaccord technique ou organisationnel avec un collègue ?',
        'behavioral',
        starHint
      );
    }

    addQuestion(
      `Comment mesurez-vous votre réussite dans un poste comme celui de ${role}${company ? ` chez ${company}` : ''} ?`,
      'role',
      "Appuyez-vous sur des indicateurs concrets et sur les attentes décrites dans l'offre."
    );

    addQuestion(
      'Comment gérez-vous les priorités lorsque plusieurs demandes urgentes arrivent en même temps ?',
      'situational',
      starHint
    );
  } else {
    addQuestion(
      company
        ? `Why do you want to join ${company} as a ${role}?`
        : `Why are you interested in this ${role} role?`,
      'motivation',
      'Connect your motivation to concrete elements of the job offer and your background.'
    );

    if (topKeywords.length > 0) {
      const pair =
        topKeywords.length > 1
          ? `${topKeywords[0]} and ${topKeywords[1]}`
          : topKeywords[0];
      addQuestion(
        `Can you describe a concrete experience where you used ${pair}?`,
        technical ? 'technical' : 'role',
        starHint
      );
    } else if (displaySkills.length > 0) {
      addQuestion(
        `Can you describe a concrete experience where you relied on ${displaySkills.join(' and ')}?`,
        technical ? 'technical' : 'role',
        starHint
      );
    }

    if (technical && topKeywords.length > 2) {
      addQuestion(
        `How would you approach a design or quality challenge involving ${topKeywords[2]} in a production environment?`,
        'technical',
        'Walk through your approach step by step, the trade-offs you would consider and your validation criteria.'
      );
    }

    if (firstExperience) {
      addQuestion(
        `In your role as ${firstExperience.role.trim()} at ${firstExperience.company.trim()}, which achievement had the greatest impact and how did you deliver it?`,
        'behavioral',
        starHint
      );
    } else {
      addQuestion(
        'Give a concrete example of a professional achievement you are proud of and explain how you delivered it.',
        'behavioral',
        starHint
      );
    }

    addQuestion(
      'Tell me about a time when you had to solve a complex problem under a tight deadline. How did you approach it?',
      'situational',
      starHint
    );

    if (technical) {
      const techLabel = topKeywords[0] ? ` using ${topKeywords[0]}` : '';
      addQuestion(
        `How would you ensure the quality and maintainability of a technical solution${techLabel}?`,
        'technical',
        'Mention testing, code reviews, documentation and production monitoring.'
      );
    } else {
      addQuestion(
        'How do you handle a technical or organisational disagreement with a colleague?',
        'behavioral',
        starHint
      );
    }

    addQuestion(
      `How do you measure success in a ${role} role${company ? ` at ${company}` : ''}?`,
      'role',
      'Rely on concrete indicators and on the expectations described in the job offer.'
    );

    addQuestion(
      'How do you prioritise when several urgent requests arrive at the same time?',
      'situational',
      starHint
    );
  }

  // Safety net: guarantee at least MIN_QUESTIONS even with sparse inputs.
  const fallbackPool = isFr
    ? [
        {
          question: `Quelles compétences souhaitez-vous mettre en avant dans ce poste de ${role} ?`,
          category: 'role' as const,
          hint: starHint,
        },
        {
          question: 'Décrivez une collaboration réussie avec une équipe pluridisciplinaire.',
          category: 'behavioral' as const,
          hint: starHint,
        },
        {
          question: 'Comment vous organisez-vous pour apprendre rapidement un nouvel outil ou une nouvelle méthode ?',
          category: 'situational' as const,
          hint: starHint,
        },
      ]
    : [
        {
          question: `Which skills would you highlight for this ${role} role?`,
          category: 'role' as const,
          hint: starHint,
        },
        {
          question: 'Describe a successful collaboration with a cross-functional team.',
          category: 'behavioral' as const,
          hint: starHint,
        },
        {
          question: 'How do you organise yourself to quickly learn a new tool or method?',
          category: 'situational' as const,
          hint: starHint,
        },
      ];

  for (const item of fallbackPool) {
    if (draft.length >= targetCount) break;
    addQuestion(item.question, item.category, item.hint);
  }

  return draft.slice(0, targetCount).map((item, index) => ({
    id: `sim-q-${index + 1}`,
    question: item.question,
    category: item.category,
    ...(item.hint ? { hint: item.hint } : {}),
  }));
}

const buildInterviewQuestionsPrompt = (
  input: SimulatorInput,
  count: number
): { systemPrompt: string; userPrompt: string } => {
  const isFr = input.language === 'fr';
  const cleanedResume = cleanResumeForAiPrompt(input.resumeData);
  const keywords = deduplicateSynonyms(extractJDKeywords(input.jobDescription || '')).slice(0, 10);

  const systemPrompt = isFr
    ? "Vous êtes un coach en entretien d'embauche expert. Vous préparez des questions d'entretien réalistes, ciblées et strictement fidèles au CV et à l'offre fournis."
    : 'You are an expert interview coach. You prepare realistic, targeted interview questions strictly grounded in the provided resume and job description.';

  const userPrompt = `
Task: Generate ${count} interview questions for the candidate.

Language: Write every question and hint entirely in ${isFr ? 'French' : 'English'}.
Target company: ${input.companyName?.trim() || (isFr ? 'Non précisée' : 'Not specified')}
Target role: ${input.roleTitle?.trim() || (isFr ? 'Non précisé' : 'Not specified')}
Interview step: ${input.stepTitle?.trim() || (isFr ? 'Entretien général' : 'General interview')}
Key job keywords: ${keywords.length > 0 ? keywords.join(', ') : isFr ? 'Aucun mot-clé détecté' : 'No keyword detected'}

Job description:
${(input.jobDescription || '').trim().slice(0, 4000) || (isFr ? 'Non précisée' : 'Not specified')}

Candidate resume (JSON):
${JSON.stringify(cleanedResume)}

Constraints:
1. Return ONLY a raw valid JSON array of exactly ${count} objects with this shape: [{"question":"...","category":"motivation|technical|behavioral|situational|role","hint":"..."}].
2. No markdown code fences, no introductory text, no trailing commentary.
3. Ground every question in the actual job description and resume. Never invent facts, employers, dates or metrics.
4. Never output bracket placeholders such as [Name] or [Company], and never add artificial status labels.
5. Include a mix of motivation, behavioral/situational (STAR-friendly) and role/technical questions adapted to the step.
`.trim();

  return { systemPrompt, userPrompt };
};

const VALID_CATEGORIES: SimulatorQuestionCategory[] = [
  'motivation',
  'technical',
  'behavioral',
  'situational',
  'role',
];

const PLACEHOLDER_REGEX = /\[[^\]\r\n]+\]/;

const normalizeCategory = (value: unknown): SimulatorQuestionCategory => {
  if (typeof value === 'string') {
    const normalized = normalizeText(value).trim() as SimulatorQuestionCategory;
    if (VALID_CATEGORIES.includes(normalized)) return normalized;
  }
  return 'behavioral';
};

/**
 * Robustly parses the LLM response into simulator questions.
 * Accepts raw JSON arrays, markdown-fenced JSON, `{ questions: [...] }` wrappers,
 * and items given either as plain strings or objects with `question`/`q`/`text`.
 * Returns `null` when no valid question can be extracted.
 */
const parseAiQuestionsResponse = (raw: string, maxCount: number): SimulatorQuestion[] | null => {
  if (typeof raw !== 'string' || !raw.trim()) return null;

  const cleaned = raw
    .replace(/^\uFEFF/, '')
    .replace(/```(?:json)?/gi, '')
    .trim();

  let parsed: unknown;
  const firstBracket = cleaned.indexOf('[');
  const lastBracket = cleaned.lastIndexOf(']');
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');

  try {
    parsed = JSON.parse(cleaned);
  } catch {
    try {
      if (firstBracket !== -1 && lastBracket > firstBracket) {
        parsed = JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
      } else if (firstBrace !== -1 && lastBrace > firstBrace) {
        parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }

  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { questions?: unknown }).questions)
      ? ((parsed as { questions: unknown[] }).questions)
      : [];

  const questions: SimulatorQuestion[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    let questionText = '';
    let category: SimulatorQuestionCategory = 'behavioral';
    let hint: string | undefined;

    if (typeof item === 'string') {
      questionText = item.trim();
    } else if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const rawQuestion = record.question ?? record.q ?? record.text;
      if (typeof rawQuestion === 'string') questionText = rawQuestion.trim();
      category = normalizeCategory(record.category);
      if (typeof record.hint === 'string' && record.hint.trim()) {
        hint = record.hint.trim();
      }
    }

    if (!questionText) continue;
    if (PLACEHOLDER_REGEX.test(questionText)) continue;
    const dedupeKey = questionText.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    questions.push({
      id: `sim-q-${questions.length + 1}`,
      question: questionText,
      category,
      ...(hint ? { hint } : {}),
    });

    if (questions.length >= maxCount) break;
  }

  return questions.length > 0 ? questions : null;
};

/**
 * Generates interview questions with AI when available, otherwise (or on any failure)
 * falls back to the deterministic local generator. Never throws.
 */
export async function generateInterviewQuestions(
  input: SimulatorInput
): Promise<{ questions: SimulatorQuestion[]; source: 'ai' | 'local' }> {
  const targetCount = clampCount(input.count);
  try {
    const { systemPrompt, userPrompt } = buildInterviewQuestionsPrompt(input, targetCount);
    const raw = await callFeatureLlm(systemPrompt, userPrompt, {
      temperature: 0.5,
      responseMimeType: 'application/json',
      feature: 'INTERVIEW_SIMULATOR',
    });
    const parsed = parseAiQuestionsResponse(raw, targetCount);
    if (parsed && parsed.length > 0) {
      return { questions: parsed, source: 'ai' };
    }
  } catch {
    // Fall through to the deterministic local fallback below.
  }

  return { questions: generateLocalInterviewQuestions(input), source: 'local' };
}

interface StarCopy {
  labels: Record<StarDimensionKey, string>;
  satisfiedFeedback: Record<StarDimensionKey, string>;
  missingFeedback: Record<StarDimensionKey, string>;
  strengths: Record<StarDimensionKey, string>;
  suggestions: Record<StarDimensionKey, string>;
  polishSuggestion: string;
  shortAnswerSuggestion: string;
}

const STAR_COPY: Record<'fr' | 'en', StarCopy> = {
  fr: {
    labels: {
      situation: 'Situation',
      task: 'Tâche',
      action: 'Action',
      result: 'Résultat',
    },
    satisfiedFeedback: {
      situation: 'Le contexte est posé et compréhensible.',
      task: "La tâche ou l'objectif personnel est clair.",
      action: 'Les actions que vous avez menées sont identifiables.',
      result: 'Le résultat obtenu est explicité.',
    },
    missingFeedback: {
      situation:
        "Précisez le contexte : où, quand, avec qui et dans quel cadre l'action s'est déroulée.",
      task: "Indiquez la tâche ou l'objectif qui vous était confié et votre responsabilité.",
      action:
        'Détaillez les actions concrètes réalisées et votre implication personnelle avec des verbes d\'action.',
      result:
        'Terminez par le résultat obtenu : chiffres, pourcentage, impact ou gain concret.',
    },
    strengths: {
      situation: 'Vous avez posé un contexte clair.',
      task: 'Vous avez explicité votre objectif ou votre responsabilité.',
      action: 'Vous décrivez des actions concrètes et personnelles.',
      result: 'Vous mettez en avant un résultat concret.',
    },
    suggestions: {
      situation: 'Ajoutez une phrase de contexte (lieu, équipe, période) pour ancrer votre exemple.',
      task: "Précisez l'objectif ou la responsabilité qui vous incombait.",
      action: 'Développez les actions concrètes menées en utilisant des verbes d\'action.',
      result: 'Quantifiez le résultat (pourcentage, délai, budget, impact) pour renforcer votre réponse.',
    },
    polishSuggestion: 'Réponse STAR complète : entraînez-vous à la restituer en deux minutes maximum.',
    shortAnswerSuggestion: 'Étoffez votre réponse avec un exemple concret et structuré.',
  },
  en: {
    labels: {
      situation: 'Situation',
      task: 'Task',
      action: 'Action',
      result: 'Result',
    },
    satisfiedFeedback: {
      situation: 'The context is clearly set.',
      task: 'The task or personal objective is clear.',
      action: 'Your actions are identifiable.',
      result: 'The outcome is clearly stated.',
    },
    missingFeedback: {
      situation:
        'Describe the context: where, when, with whom and in what setting the situation took place.',
      task: 'State the task or objective you were assigned and your responsibility.',
      action:
        'Detail the concrete actions you took and your personal contribution using strong action verbs.',
      result: 'End with the result you achieved: figures, percentage, impact or concrete gain.',
    },
    strengths: {
      situation: 'You set a clear context.',
      task: 'You clarified your objective or responsibility.',
      action: 'You describe concrete, personal actions.',
      result: 'You highlight a concrete outcome.',
    },
    suggestions: {
      situation: 'Add a short context sentence (place, team, timeframe) to ground your example.',
      task: 'Clarify the objective or responsibility you were given.',
      action: 'Expand on the concrete actions you took using strong action verbs.',
      result: 'Quantify the result (percentage, time saved, budget, impact) to strengthen your answer.',
    },
    polishSuggestion: 'Complete STAR answer: practice delivering it in under two minutes.',
    shortAnswerSuggestion: 'Expand your answer with a concrete, structured example.',
  },
};

const SITUATION_PATTERN =
  /\b(situation|contexte|context|background|lorsque|quand|when|while|pendant|durant|lors de|dans le cadre|chez|au sein|precedemment|previously|initialement|a l'epoque|at the time|entreprise|company|equipe|team|projet|project|client|customer|stage|internship)\b/;

const TASK_PATTERN =
  /\b(tache|task|objectif|objective|goal|mission|responsabilite|responsibility|responsable|responsible|devais|devait|devoir|charge|chargee|assigne|assigned|demande|asked|but|consistait|il fallait|had to|needed to|my role|mon role|en charge|mettre en place|set up)\b/;

const ACTION_MARKER_PATTERN =
  /\b(j'ai|j ai|nous avons|on a|je me suis|i have|i led|i built|i implemented|i developed|i created|i managed|i organized|i coordinated|i designed|i improved|i reduced|i increased|mis en place|mise en place|pris en charge|prise en charge|collabore|participe|contribue)\b/;

const RESULT_KEYWORD_PATTERN =
  /\b(resultat|resultats|result|results|impact|impacts|gain|gains|economie|economies|saving|savings|augmente|augmentation|increased|increase|reduit|reduction|reduced|decrease|decreased|ameliore|amelioration|improved|improvement|succes|success|livre|livraison|delivered|delivery|atteint|achieved|roi|performance|productivite|productivity|delai|delais|deadline|kpi)\b/;

const RESULT_METRIC_PATTERN =
  /(?:\d+(?:[.,]\d+)?\s*%)|(?:[€$£]\s*\d+(?:[.,]\d+)?)|(?:\d+(?:[.,]\d+)?\s*(?:€|\$|£))|(?:\b\d+(?:[.,]\d+)?\s*(?:k|m|x)\b)|(?:\b\d+\s*(?:heures?|hours?|jours?|days?|semaines?|weeks?|mois|months?|ans?|years?|points?|clients?|utilisateurs?|users?|projets?|projects?)\b)/;

/**
 * Local structured STAR evaluation (Situation, Task, Action, Result).
 * Each dimension is scored 0 or 1 for a total out of 4, with localized feedback,
 * strengths and actionable suggestions.
 */
export function evaluateStarAnswer(answer: string, language: 'fr' | 'en'): StarFeedback {
  const copy = STAR_COPY[language];
  const trimmed = (answer || '').trim();

  if (!trimmed) {
    const dimensions: StarDimension[] = (
      ['situation', 'task', 'action', 'result'] as StarDimensionKey[]
    ).map((key) => ({
      key,
      label: copy.labels[key],
      satisfied: false,
      score: 0,
      feedback: copy.missingFeedback[key],
    }));

    return {
      score: 0,
      maxScore: 4,
      dimensions,
      strengths: [],
      suggestions: [
        copy.suggestions.situation,
        copy.suggestions.task,
        copy.suggestions.action,
        copy.suggestions.result,
      ],
    };
  }

  const normalized = normalizeText(trimmed);
  const words = normalized.split(/\s+/).filter(Boolean);

  // Reuse the atsOptimizer action verb dictionaries through analyzeResumeMatch
  // by wrapping the answer in a minimal synthetic resume.
  const syntheticResume: ResumeData = {
    language,
    personalInfo: {
      fullName: '',
      jobTitle: '',
      email: '',
      phone: '',
      location: '',
    },
    summary: '',
    experience: [
      {
        id: 'star-answer',
        company: '',
        role: '',
        startDate: '',
        endDate: '',
        current: false,
        description: trimmed,
      },
    ],
    education: [],
    skills: [],
    resumeLanguages: [],
    interests: [],
    targetJobDescription: '',
  };
  const foundVerbs = analyzeResumeMatch(syntheticResume, []).actionVerbsAnalysis.foundVerbs;

  const flags: Record<StarDimensionKey, boolean> = {
    situation: SITUATION_PATTERN.test(normalized),
    task: TASK_PATTERN.test(normalized),
    action: foundVerbs.length > 0 || ACTION_MARKER_PATTERN.test(normalized),
    result:
      RESULT_METRIC_PATTERN.test(normalized) || RESULT_KEYWORD_PATTERN.test(normalized),
  };

  const dimensions: StarDimension[] = (
    ['situation', 'task', 'action', 'result'] as StarDimensionKey[]
  ).map((key) => {
    const satisfied = flags[key];
    return {
      key,
      label: copy.labels[key],
      satisfied,
      score: satisfied ? 1 : 0,
      feedback: satisfied ? copy.satisfiedFeedback[key] : copy.missingFeedback[key],
    };
  });

  const rawScore = dimensions.reduce<number>((total, dim) => total + dim.score, 0);
  const score = Math.min(4, Math.max(0, rawScore)) as StarFeedback['score'];

  const strengths: string[] = [];
  const suggestions: string[] = [];

  for (const key of ['situation', 'task', 'action', 'result'] as StarDimensionKey[]) {
    if (flags[key]) {
      strengths.push(copy.strengths[key]);
    } else {
      suggestions.push(copy.suggestions[key]);
    }
  }

  if (score === 4) {
    suggestions.push(copy.polishSuggestion);
  } else if (words.length < 10) {
    suggestions.push(copy.shortAnswerSuggestion);
  }

  return {
    score,
    maxScore: 4,
    dimensions,
    strengths,
    suggestions,
  };
}

export function buildSimulatorSessionKey(applicationId: string, stepId?: string | null): string {
  return `${applicationId}::${stepId || 'general'}`;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getLocalStorage = (): Storage | null => {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // Storage can throw in restricted privacy modes.
  }
  return null;
};

const readStoreMap = (): Record<string, unknown> => {
  const storage = getLocalStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(INTERVIEW_SIMULATOR_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const sanitizeQuestions = (raw: unknown): SimulatorQuestion[] => {
  if (!Array.isArray(raw)) return [];
  const result: SimulatorQuestion[] = [];
  raw.forEach((item, index) => {
    if (!isRecord(item) || typeof item.question !== 'string') return;
    const questionText = item.question.trim();
    if (!questionText) return;
    const id =
      typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `sim-q-${index + 1}`;
    result.push({
      id,
      question: questionText,
      category: normalizeCategory(item.category),
      ...(typeof item.hint === 'string' && item.hint.trim() ? { hint: item.hint.trim() } : {}),
    });
  });
  return result;
};

const sanitizeFeedbacks = (raw: unknown): Record<string, StarFeedback> => {
  if (!isRecord(raw)) return {};
  const result: Record<string, StarFeedback> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!isRecord(value)) continue;
    if (typeof value.score !== 'number' || value.score < 0 || value.score > 4) continue;
    if (!Array.isArray(value.dimensions) || value.dimensions.length !== 4) continue;
    if (!Array.isArray(value.strengths) || !Array.isArray(value.suggestions)) continue;
    const dimensions: StarDimension[] = [];
    for (const dim of value.dimensions) {
      if (!isRecord(dim)) continue;
      const dimKey = dim.key;
      if (
        dimKey !== 'situation' &&
        dimKey !== 'task' &&
        dimKey !== 'action' &&
        dimKey !== 'result'
      ) {
        continue;
      }
      const satisfied = Boolean(dim.satisfied);
      dimensions.push({
        key: dimKey,
        label: typeof dim.label === 'string' ? dim.label : dimKey,
        satisfied,
        score: dim.score === 1 && satisfied ? 1 : 0,
        feedback: typeof dim.feedback === 'string' ? dim.feedback : '',
      });
    }
    if (dimensions.length !== 4) continue;
    result[key] = {
      score: Math.round(value.score) as StarFeedback['score'],
      maxScore: 4,
      dimensions,
      strengths: value.strengths.filter((s): s is string => typeof s === 'string'),
      suggestions: value.suggestions.filter((s): s is string => typeof s === 'string'),
    };
  }
  return result;
};

/**
 * Loads a simulator session from localStorage for the given application/step key.
 * Returns null when absent, malformed or when storage is unavailable.
 */
export function loadSimulatorSession(key: string): SimulatorSession | null {
  if (!key || !getLocalStorage()) return null;
  try {
    const map = readStoreMap();
    const candidate = map[key];
    if (!isRecord(candidate)) return null;
    const questions = sanitizeQuestions(candidate.questions);
    if (questions.length === 0) return null;

    const answers: Record<string, string> = {};
    if (isRecord(candidate.answers)) {
      for (const [answerKey, value] of Object.entries(candidate.answers)) {
        if (typeof value === 'string') answers[answerKey] = value;
      }
    }

    return {
      questions,
      answers,
      feedbacks: sanitizeFeedbacks(candidate.feedbacks),
      source: candidate.source === 'ai' ? 'ai' : 'local',
      updatedAt:
        typeof candidate.updatedAt === 'string' && candidate.updatedAt
          ? candidate.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Persists a simulator session in localStorage under the given application/step key.
 * Silently ignores storage errors (quota, privacy mode, SSR).
 */
export function saveSimulatorSession(key: string, session: SimulatorSession): void {
  const storage = getLocalStorage();
  if (!key || !storage) return;
  try {
    const map = readStoreMap();
    map[key] = {
      ...session,
      updatedAt: session.updatedAt || new Date().toISOString(),
    };
    storage.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / privacy mode failures.
  }
}

/**
 * Removes a simulator session for the given application/step key from localStorage.
 */
export function clearSimulatorSession(key: string): void {
  const storage = getLocalStorage();
  if (!key || !storage) return;
  try {
    const map = readStoreMap();
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      delete map[key];
    }
    storage.setItem(INTERVIEW_SIMULATOR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage failures.
  }
}
