import { initialResumeState, type ResumeData } from '../types/resume';
import type { InterviewStep } from '../types/tracker';
import { deduplicateSynonyms, type OptimizationResult } from './atsOptimizer';
import {
  buildCoverLetterPrompt,
  buildExtractKeywordsPrompt,
  buildInterviewPrepPrompt,
} from './aiContextBuilder';

export interface GeminiModelOption {
  id: string;
  name: string;
  badge: string;
  description: string;
}

export const AVAILABLE_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    badge: 'Recommandé',
    description: 'Modèle de nouvelle génération, ultra performant, rapide et optimisé pour le texte de CV et l’ATS.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    badge: 'Ultra rapide',
    description: 'Modèle ultra rapide, économique et réactif.',
  },
  {
    id: 'gemini-4-argon',
    name: 'Gemini 4 Argon',
    badge: 'Avancé',
    description: 'Raisonnement supérieur pour analyses de poste pointues.',
  },
];

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export const getSelectedGeminiModel = (): string => {
  return localStorage.getItem('gemini_model') || DEFAULT_GEMINI_MODEL;
};

export const setSelectedGeminiModel = (modelId: string): void => {
  localStorage.setItem('gemini_model', modelId.trim());
  window.dispatchEvent(new Event('gemini_model_changed'));
};

export const getGeminiApiEndpoint = (apiKey: string, modelOverride?: string): string => {
  const model = modelOverride || getSelectedGeminiModel();
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
};

const MAX_REWRITE_JD_CHARS = 1200;

/**
 * Compacts a target job description to a concise maximum length for rewrite prompts.
 */
const compactTargetJobDescription = (jobDescription?: string): string => {
  const trimmed = (jobDescription || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= MAX_REWRITE_JD_CHARS) return trimmed;
  return `${trimmed.slice(0, MAX_REWRITE_JD_CHARS - 1).trimEnd()}…`;
};

/**
 * Formats an optional `Target Context` section for experience/skills rewrite prompts
 * when at least one non-empty context field is provided.
 */
const buildRewriteTargetContextSection = (context?: {
  jobTitle?: string;
  targetJobDescription?: string;
  role?: string;
  company?: string;
}): string => {
  if (!context) return '';
  const lines: string[] = [];
  const jobTitle = context.jobTitle?.trim();
  const role = context.role?.trim();
  const company = context.company?.trim();
  const jd = compactTargetJobDescription(context.targetJobDescription);

  if (jobTitle) {
    lines.push(`- Candidate Target Role: ${jobTitle}`);
  }
  if (role) {
    lines.push(`- Experience Role: ${role}`);
  }
  if (company) {
    lines.push(`- Experience Company: ${company}`);
  }
  if (jd) {
    lines.push(`- Target Job Description: ${jd}`);
  }

  return lines.length > 0 ? `\nTarget Context:\n${lines.join('\n')}\n` : '';
};

/**
 * Rewrites a resume experience description using Gemini, optionally enriched with
 * candidate target job title, experience role/company, and trimmed target job description.
 */
export const rewriteExperienceWithGemini = async (
  apiKey: string,
  originalText: string,
  missingKeywords: string[],
  tone: string,
  language: 'en' | 'fr',
  customDirectives?: string,
  context?: {
    jobTitle?: string;
    targetJobDescription?: string;
    role?: string;
    company?: string;
  }
): Promise<string> => {
  if (!apiKey) {
    throw new Error('Gemini API Key is missing. Please add it in settings.');
  }

  // Using configured dynamic model
  const endpoint = getGeminiApiEndpoint(apiKey);

  const langInstruction = language === 'fr' 
    ? 'Write the response entirely in French.' 
    : 'Write the response entirely in English.';

  const keywordsInstruction = missingKeywords.length > 0 
    ? missingKeywords.join(', ') 
    : 'None';

  const directivesInstruction = customDirectives && customDirectives.trim()
    ? `8. CRITICAL Directives: Adapt the content STRICTLY following these user instructions: "${customDirectives.trim()}". Maintain the exact tone, bullet points constraints, and facts while applying these custom requests.`
    : '';

  const targetContextSection = buildRewriteTargetContextSection(context);

  const prompt = `
Role: You are an expert recruitment consultant.
Task: Rewrite the following professional experience bullet points.
Tone: ${tone}

Constraints:
1. Incorporate the following missing keywords naturally if relevant to the context: [${keywordsInstruction}]. Do not force them if they make no sense.
2. Use impactful action verbs (e.g., Managed, Developed, Accelerated).
3. Maintain the exact original meaning and facts (do not invent metrics).
4. STRICT: Do NOT add any invisible text, fake labels, or "hack" phrases. The output must be 100% human-readable and professional.
5. Length: Keep it concise and format the output strictly as a Markdown bullet list using dashes (-). Do NOT use bullet points (•) or dot points. Do NOT add introductory phrases like "Here is your rewrite". Just output the bullet points.
6. IMPORTANT: If the original text contains titles in bold before bullet lists (e.g. **Title:**), keep these titles exactly unmodified and positioned before the bullet lists they introduce.
7. ${langInstruction}
${directivesInstruction}
${targetContextSection}
Original Text:
${originalText}
  `;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: prompt
          }]
        }],
        generationConfig: {
          temperature: 0.7,
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || 'Failed to generate content from Gemini API');
    }

    const data = await response.json();
    const generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    return generatedText.trim();
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};

/**
 * Rewrites and consolidates resume skills using Gemini as a strict comma-separated list,
 * optionally enriched with candidate target role and trimmed target job description.
 */
export const rewriteSkillsWithGemini = async (
  apiKey: string,
  originalSkills: string,
  missingKeywords: string[],
  language: 'en' | 'fr',
  customDirectives?: string,
  context?: {
    jobTitle?: string;
    targetJobDescription?: string;
  }
): Promise<string> => {
  if (!apiKey) {
    throw new Error('Gemini API Key is missing. Please add it in settings.');
  }

  const endpoint = getGeminiApiEndpoint(apiKey);

  const langInstruction = language === 'fr' 
    ? 'Write the response entirely in French.' 
    : 'Write the response entirely in English.';

  const keywordsInstruction = missingKeywords.length > 0 
    ? missingKeywords.join(', ') 
    : 'None';

  const directivesInstruction = customDirectives && customDirectives.trim()
    ? `5. CRITICAL Directives: Consolidate and select skills STRICTLY following these user instructions: "${customDirectives.trim()}". Maintain standard professional terms and comma-separated format.`
    : '';

  const targetContextSection = buildRewriteTargetContextSection(context);

  const prompt = `
Role: You are an expert recruitment consultant.
Task: Improve and consolidate the following list of professional skills.

Constraints:
1. Incorporate the following missing keywords naturally into the list if they are relevant skills: [${keywordsInstruction}].
2. Format the output STRICTLY as a single comma-separated list of skills. Do not add any bullet points, categories, or introductory phrases.
3. Remove redundancies and use professional terminology.
4. ${langInstruction}
${directivesInstruction}
${targetContextSection}
Original Skills:
${originalSkills}
  `;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: prompt
          }]
        }],
        generationConfig: {
          temperature: 0.7,
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || 'Failed to generate content from Gemini API');
    }

    const data = await response.json();
    const generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    return generatedText.trim();
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};

export const translateResumeWithGemini = async (
  apiKey: string,
  resumeDataJson: string,
  targetLanguage: 'en' | 'fr'
): Promise<string> => {
  if (!apiKey) {
    throw new Error('Gemini API Key is missing. Please add it in settings.');
  }

  // Using a stable fast model
  const endpoint = getGeminiApiEndpoint(apiKey);

  const langInstruction = targetLanguage === 'fr' 
    ? 'Translate ALL content into rigorous professional French.' 
    : 'Translate ALL content into rigorous professional English.';

  const prompt = `
Role: You are an expert multilingual recruitment consultant.
Task: Translate the following JSON resume into the target language.
${langInstruction}

Constraints:
1. ONLY return the raw valid JSON object. Do not add markdown blocks like \`\`\`json. Do not add introductions or conversational text.
2. DO NOT modify any structural keys, IDs, or structural arrays. Keep the exact schema perfectly intact. Only translate the textual values.
3. Keep the "personalInfo.fullName", phone numbers, emails, school names, and locations as they natively are.
4. Translate all narrative text, bullets, summary, titles, descriptions, skills and languages accurately.
5. Make sure the output is strictly valid JSON format.

Resume JSON:
${resumeDataJson}
  `;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: prompt
          }]
        }],
        generationConfig: {
          temperature: 0.1, // Low temperature for deterministic precise translation
        }
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error?.message || 'Failed to generate translation from Gemini API');
    }

    const data = await response.json();
    let generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    // Safety cleanup for markdown JSON blocks if the AI includes them anyway
    generatedText = generatedText.replace(/^```json\n?/i, '').replace(/\n?```$/i, '').trim();
    
    return generatedText;
  } catch (error: any) {
    console.error("Gemini Translation Error:", error);
    throw error;
  }
};

export const generateSkillsFromExperienceWithGemini = async (
  apiKey: string,
  experiences: { role: string; company: string; description: string }[],
  language: 'en' | 'fr'
): Promise<string> => {
  if (!apiKey) throw new Error('Gemini API Key is missing. Please add it in settings.');
  if (experiences.length === 0) return '';
  
  const endpoint = getGeminiApiEndpoint(apiKey);
  const langInstruction = language === 'fr' ? 'French' : 'English';
  
  const expText = experiences.map(e => `Role: ${e.role}\nCompany: ${e.company}\nDescription: ${e.description}`).join('\n\n');

  const prompt = `
Role: You are an expert recruiter.
Task: Analyze the following professional experiences and extract a highly relevant, curated list of technical and soft skills.

CONSTRAINTS & RULES (CRITICAL):
1. **Target Size**: Extract between 10 and 20 core skills max. Never exceed 25 skills.
2. **High-Level Core Skills Only**: List only the main technologies, frameworks, methodologies, or primary soft skills. Strictly avoid granular sub-features, libraries, or sub-topics.
   - YES: "Java", "React", "Node.js", "CI/CD", "Docker", "SQL", "Gestion de projet", "Scrum"
   - NO: "Java Streams", "Java Lambdas", "Java Multithreading", "React state", "React Hooks", "React Router", "Git branching", "API Restful"
3. **Strict Consolidation & Deduplication**: Identify when multiple skills represent the same underlying competency or tools of the same category, and MERGE them. Do NOT output duplicates or near-duplicates.
   - Examples of synonyms & concepts that MUST be merged into a SINGLE high-level term (do NOT output multiple of these):
     - Merge "CI", "CD", "CI/CD", "Intégration continue", "Déploiement continu", "Continuous Integration" -> Use only "CI/CD" (or "CI/CD / Intégration continue").
     - Merge "Qualité logicielle", "Quality assurance", "SonarQube", "Sonar", "Software quality" -> Use only "Qualité logicielle" (or "Software Quality").
     - Merge "Agile", "Scrum", "Méthodologie agile" -> Use only "Méthodologie Agile" or "Scrum".
     - Merge "Base de données", "SQL", "Database" -> Use only "Bases de données SQL".
     - Merge "Docker", "Containers", "Conteneurs" -> Use only "Docker / Conteneurs".
     - Merge "Kubernetes", "K8s" -> Use only "Kubernetes".
4. **Formatting**: Format the output STRICTLY as a single comma-separated list of skills (e.g. React, TypeScript, Node.js). Do NOT add bullet points, numbering, subcategories, or introductory text.
5. **Language**: The skills must be in ${langInstruction}.

Experiences:
${expText}
  `;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7 } })
    });
    if (!response.ok) throw new Error('Failed to generate skills');
    const rawText = (await response.json()).candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    if (!rawText) return '';
    
    // Split by comma, deduplicate using our synonym group engine, and rejoin
    const skillsArray = rawText.split(',').map((s: string) => s.trim()).filter(Boolean);
    const dedupedArray = deduplicateSynonyms(skillsArray);
    return dedupedArray.join(', ');
  } catch (error: any) {
    console.error("Gemini API Error in generateSkills:", error);
    throw error;
  }
};

export const extractKeywordsWithGemini = async (
  apiKey: string,
  jobDescription: string,
  language: 'en' | 'fr'
): Promise<string[]> => {
  if (!apiKey) throw new Error('Gemini API Key is missing.');
  if (!jobDescription) return [];

  const endpoint = getGeminiApiEndpoint(apiKey);
  const { systemPrompt, userPrompt } = buildExtractKeywordsPrompt(jobDescription, language);
  const prompt = `${systemPrompt}\n\n${userPrompt}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1 },
      }),
    });
    if (!response.ok) throw new Error('Failed to extract keywords');
    const responseData = await response.json();
    const text = responseData.candidates?.[0]?.content?.parts?.[0]?.text || '[]';

    // Robust parsing: Find the first '[' and last ']' to extract the JSON array safely
    const startIdx = text.indexOf('[');
    const endIdx = text.lastIndexOf(']');
    let keywords: string[] = [];
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      const cleanJson = text.slice(startIdx, endIdx + 1);
      keywords = JSON.parse(cleanJson);
    } else {
      const cleaned = text.replace(/^```json\n?|```$/g, '').trim();
      keywords = JSON.parse(cleaned);
    }
    return deduplicateSynonyms(keywords);
  } catch (error: unknown) {
    console.error('Gemini API Error in extractKeywords:', error);
    return [];
  }
};

/**
 * Optimizes the resume's summary and experience sections against a detailed master document
 * and optional target job description, missing ATS keywords, and read-only current skills.
 */
export const globalOptimizeResumeWithGemini = async (
  apiKey: string,
  resumeJson: string,
  detailedDocument: string,
  jobDescription: string,
  language: 'en' | 'fr',
  missingKeywords?: string[],
  currentSkills?: string[]
): Promise<string> => {
  if (!apiKey) throw new Error('Gemini API Key is missing.');

  const endpoint = getGeminiApiEndpoint(apiKey);
  const langInstruction = language === 'fr' ? 'French' : 'English';

  const cleanCurrentSkills = (currentSkills || []).map((s) => s.trim()).filter(Boolean);
  const cleanMissingKeywords = (missingKeywords || []).map((k) => k.trim()).filter(Boolean);

  const currentSkillsSection =
    cleanCurrentSkills.length > 0
      ? `\nCurrent Skills (read-only reference — keep the exact Original Resume JSON schema intact without adding new top-level keys):\n${cleanCurrentSkills.join(', ')}\n`
      : '';

  const missingKeywordsSection =
    cleanMissingKeywords.length > 0
      ? `\nMissing ATS Keywords to integrate naturally when relevant (ONLY when genuinely supported by the detailed experiences document; zero fabricated claims or hidden text):\n${cleanMissingKeywords.join(', ')}\n`
      : '';

  const prompt = `
Role: You are an expert recruiter and resume writer.
Task: Improve the provided JSON resume's 'experience' and 'summary' sections using the detailed experiences document.
Context:
- The user has provided a raw, detailed document about their past experiences.
- (Optional) A target Job Description is provided to emphasize the right skills and achievements.
- Language: output must be in ${langInstruction}.

Constraints:
1. ONLY return the raw valid JSON object for the resume. Do not add markdown blocks like \`\`\`json.
2. DO NOT modify any structural keys or IDs. Keep the exact schema perfectly intact. Only improve the narrative text, bullets, summary, and descriptions.
3. Incorporate facts and metrics from the detailed document.
4. Align the tone and highlighted skills with the Job Description if provided.
5. Strict JSON format output.

Target Job Description (if any):
${jobDescription || 'None provided'}
${currentSkillsSection}${missingKeywordsSection}
Detailed Experiences Document:
${detailedDocument}

Original Resume JSON:
${resumeJson}
  `;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7 } })
    });
    if (!response.ok) throw new Error('Failed to generate optimized resume');
    let text = (await response.json()).candidates?.[0]?.content?.parts?.[0]?.text || '';
    text = text.replace(/^```json\n?/i, '').replace(/\n?```$/i, '').trim();
    return text;
  } catch (error: unknown) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};

const parseResumeJsonSafely = (
  resumeJson: string,
  fallbackLanguage?: 'en' | 'fr'
): ResumeData => {
  const defaultLanguage: 'en' | 'fr' =
    fallbackLanguage ?? initialResumeState.language;

  try {
    const parsed = JSON.parse(resumeJson);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const resolvedLanguage: 'en' | 'fr' =
        parsed.language === 'fr' || parsed.language === 'en'
          ? parsed.language
          : defaultLanguage;

      const parsedPersonalInfo =
        parsed.personalInfo &&
        typeof parsed.personalInfo === 'object' &&
        !Array.isArray(parsed.personalInfo)
          ? parsed.personalInfo
          : null;

      return {
        ...initialResumeState,
        ...parsed,
        language: resolvedLanguage,
        personalInfo: parsedPersonalInfo
          ? {
              fullName:
                typeof parsedPersonalInfo.fullName === 'string'
                  ? parsedPersonalInfo.fullName
                  : '',
              jobTitle:
                typeof parsedPersonalInfo.jobTitle === 'string'
                  ? parsedPersonalInfo.jobTitle
                  : '',
              email:
                typeof parsedPersonalInfo.email === 'string'
                  ? parsedPersonalInfo.email
                  : '',
              phone:
                typeof parsedPersonalInfo.phone === 'string'
                  ? parsedPersonalInfo.phone
                  : '',
              location:
                typeof parsedPersonalInfo.location === 'string'
                  ? parsedPersonalInfo.location
                  : '',
              ...(typeof parsedPersonalInfo.linkedin === 'string'
                ? { linkedin: parsedPersonalInfo.linkedin }
                : {}),
              ...(typeof parsedPersonalInfo.portfolio === 'string'
                ? { portfolio: parsedPersonalInfo.portfolio }
                : {}),
              ...(typeof parsedPersonalInfo.photoUrl === 'string'
                ? { photoUrl: parsedPersonalInfo.photoUrl }
                : {}),
            }
          : { ...initialResumeState.personalInfo },
        summary:
          typeof parsed.summary === 'string'
            ? parsed.summary
            : initialResumeState.summary,
        experience: Array.isArray(parsed.experience)
          ? parsed.experience
          : initialResumeState.experience,
        education: Array.isArray(parsed.education)
          ? parsed.education
          : initialResumeState.education,
        skills: Array.isArray(parsed.skills)
          ? parsed.skills
          : initialResumeState.skills,
        resumeLanguages: Array.isArray(parsed.resumeLanguages)
          ? parsed.resumeLanguages
          : initialResumeState.resumeLanguages,
        interests: Array.isArray(parsed.interests)
          ? parsed.interests
          : initialResumeState.interests,
      };
    }
  } catch (error: unknown) {
    console.warn('Failed to parse resume JSON in geminiApiService', error);
  }

  return {
    ...initialResumeState,
    language: defaultLanguage,
  };
};

export const generateCoverLetterWithGemini = async (
  apiKey: string,
  resumeJson: string,
  jobDescription: string,
  language: 'en' | 'fr',
  companyName?: string,
  roleTitle?: string,
  skillsDossierText?: string,
  extraContext?: {
    companyType?: string;
    contractType?: string;
    location?: string;
    applicationNotes?: string;
    interviewSteps?: InterviewStep[];
    atsResult?: OptimizationResult | null;
  }
): Promise<string> => {
  if (!apiKey) throw new Error('Gemini API Key is missing.');

  const endpoint = getGeminiApiEndpoint(apiKey);
  const resumeData = parseResumeJsonSafely(resumeJson, language);

  const { systemPrompt, userPrompt } = buildCoverLetterPrompt({
    resumeData,
    jobDescription,
    language,
    companyName,
    roleTitle,
    companyType: extraContext?.companyType,
    contractType: extraContext?.contractType,
    location: extraContext?.location,
    skillsDossierText,
    applicationNotes: extraContext?.applicationNotes,
    interviewSteps: extraContext?.interviewSteps,
    atsResult: extraContext?.atsResult,
  });

  const prompt = `${systemPrompt}\n\n${userPrompt}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7 },
      }),
    });
    if (!response.ok) throw new Error('Failed to generate cover letter');
    return (await response.json()).candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
  } catch (error: unknown) {
    console.error('Gemini API Error:', error);
    throw error;
  }
};

export const generateInterviewPrepWithGemini = async (
  apiKey: string,
  resumeJson: string,
  jobDescription: string,
  stepTitle: string,
  skillsDossierText?: string,
  applicationNotes?: string,
  companyName?: string,
  roleTitle?: string,
  extraContext?: {
    stepId?: string | null;
    language?: 'en' | 'fr';
    companyType?: string;
    contractType?: string;
    location?: string;
    status?: string;
    interviewSteps?: InterviewStep[];
  }
): Promise<string> => {
  if (!apiKey) throw new Error('Gemini API Key is missing.');

  const endpoint = getGeminiApiEndpoint(apiKey);
  const resumeData = parseResumeJsonSafely(resumeJson, extraContext?.language);

  const { systemPrompt, userPrompt } = buildInterviewPrepPrompt({
    resumeData,
    jobDescription,
    stepTitle,
    focusStepId: extraContext?.stepId,
    language: extraContext?.language,
    companyName,
    roleTitle,
    companyType: extraContext?.companyType,
    contractType: extraContext?.contractType,
    location: extraContext?.location,
    status: extraContext?.status,
    skillsDossierText,
    applicationNotes,
    interviewSteps: extraContext?.interviewSteps,
  });

  const prompt = `${systemPrompt}\n\n${userPrompt}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7 },
      }),
    });
    if (!response.ok) throw new Error('Failed to generate interview prep from Gemini API');
    return (await response.json()).candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
  } catch (error: unknown) {
    console.error('Gemini Interview Prep Error:', error);
    throw error;
  }
};

export const generateAtsAdviceWithGemini = async (
  apiKey: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> => {
  if (!apiKey) throw new Error('Gemini API Key is missing.');
  const endpoint = getGeminiApiEndpoint(apiKey);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          { role: 'user', parts: [{ text: systemPrompt + "\n\n" + userPrompt }] }
        ],
        generationConfig: { temperature: 0.5 }
      })
    });
    if (!response.ok) throw new Error('Failed to generate ATS advice from Gemini API');
    return (await response.json()).candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
  } catch (error: any) {
    console.error("Gemini ATS Advice Error:", error);
    throw error;
  }
};
