import { estimateYearsOfExperience } from './dateHelpers';
import {
  cleanResumeForAiPrompt,
  formatAtsDiagnosticSummary,
  formatCompanyTypeLabel,
  formatContractTypeLabel,
  formatInterviewStepsTimeline,
  formatLanguageLevel,
} from './profileContext';
import type {
  AiPromptPair,
  BuildAtsAdvisorPromptOptions,
  BuildCoverLetterPromptOptions,
  BuildInterviewPrepPromptOptions,
  BuildSalaryEstimatePromptOptions,
} from './types';

/**
 * Builds unified Cloud/Direct prompts for a tailored cover letter strictly following
 * body-only formatting compatible with `CoverLetterPDFTemplate.tsx` (zero duplicate sender/recipient/date/subject
 * headers, zero bracket placeholders, relevancy filtering, and anti-AI-cliché rules).
 */
export const buildCoverLetterPrompt = (
  options: BuildCoverLetterPromptOptions
): AiPromptPair => {
  const app = options.application;
  const language: 'fr' | 'en' =
    options.language ?? (options.resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = language === 'fr';
  const langLabel = isFr ? 'French' : 'English';

  const cleanedResume = cleanResumeForAiPrompt(options.resumeData);
  const candidateName =
    cleanedResume.personalInfo?.fullName?.trim() || (isFr ? 'Candidat' : 'Candidate');
  const yearsExp = estimateYearsOfExperience(options.resumeData.experience || []);

  const companyName = (options.companyName ?? app?.companyName ?? '').trim();
  const roleTitle = (options.roleTitle ?? app?.roleTitle ?? '').trim();
  const companyType = options.companyType ?? app?.companyType ?? '';
  const contractType = options.contractType ?? app?.contractType ?? '';
  const location = (options.location ?? app?.location ?? '').trim();
  const jobDescription = (
    options.jobDescription ??
    app?.jobDescription ??
    options.resumeData.targetJobDescription ??
    ''
  ).trim();
  const skillsDossierText = (options.skillsDossierText ?? app?.skillsDossierText ?? '').trim();
  const applicationNotes = (options.applicationNotes ?? app?.notes ?? '').trim();
  const stepsTimeline = formatInterviewStepsTimeline(
    options.interviewSteps ?? app?.interviewSteps,
    { language }
  );
  const atsSummary = formatAtsDiagnosticSummary(options.atsResult, language);

  const systemPrompt = isFr
    ? 'Vous êtes un rédacteur carrière senior et conseiller en recrutement expert. Vous rédigez des lettres de motivation authentiques, humaines, concises et ciblées, uniquement le corps de lettre sans en-têtes ni placeholders.'
    : 'You are a senior professional copywriter and career advisor. You write authentic, human-sounding, concise, and targeted cover letters as strict body-only text without duplicate headers or placeholders.';

  const contextLines: string[] = [];
  if (companyName) contextLines.push(`- Target Company: "${companyName}"`);
  if (roleTitle) contextLines.push(`- Target Role Title: "${roleTitle}"`);
  if (companyType) {
    contextLines.push(`- Company Type: ${formatCompanyTypeLabel(companyType, language)}`);
  }
  if (contractType) {
    contextLines.push(`- Contract Type: ${formatContractTypeLabel(contractType, language)}`);
  }
  if (location) contextLines.push(`- Job Location: ${location}`);
  if (yearsExp !== null) contextLines.push(`- Estimated Candidate Experience: ${yearsExp} years`);

  const extraSections: string[] = [];
  if (atsSummary) {
    extraSections.push(`ATS Diagnostic Context:\n${atsSummary}`);
  }
  if (skillsDossierText) {
    extraSections.push(
      `Candidate Master Background Document (Dossier de compétences):\n${skillsDossierText}`
    );
  }
  if (applicationNotes) {
    extraSections.push(`Application Notes:\n${applicationNotes}`);
  }
  if (stepsTimeline) {
    extraSections.push(`Interview Steps History & Notes:\n${stepsTimeline}`);
  }

  const userPrompt = `
Task: Write a highly personalized, custom cover letter for the candidate that feels 100% human-written, authentic, and naturally persuasive.
Language: Write the entire letter in ${langLabel}.
${contextLines.length > 0 ? `Context:\n${contextLines.join('\n')}` : ''}
${extraSections.length > 0 ? `\n${extraSections.join('\n\n')}` : ''}

CONSTRAINTS & RULES (CRITICAL):

1. **RELEVANCY FILTERING (MANDATORY)**:
   - First, read the Job Description and identify the core technologies, competencies, and primary theme.
   - Scan the Candidate's Resume, Dossier, and Application Context.
   - Only mention and detail experiences, projects, and skills that are DIRECTLY relevant to the Job Description theme.
   - Strictly exclude unrelated experiences. Do not list skills just for the sake of listing them; select 1 or 2 main professional achievements that demonstrate fit and elaborate on them simply.
   - If application notes or interview feedback mention specific priorities, weave them in naturally without fabricating facts.

2. **HUMAN-WRITTEN FEEL & AI DETECTOR EVASION (CRITICAL)**:
   - Avoid AI clichés and marketing hyperbole:
     - Forbidden terms in French: "C'est avec un grand enthousiasme", "C'est avec un réel enthousiasme", "Je suis ravi de", "Je suis particulièrement ravi", "En tant que passionné", "De plus", "En conclusion", "Mon profil correspond parfaitement", "En effet", "Je suis convaincu que", "Fort de mon expérience", "Relever ce défi", "Synergie", "Impact significatif", "Permettez-moi de", "A travers cette lettre", "Au sein de votre".
     - Forbidden terms in English: "It is with great enthusiasm", "I am thrilled to apply", "Furthermore", "In conclusion", "As a passionate", "My background aligns perfectly", "Indeed", "I am confident that", "Leverage", "Significantly impact", "Excited to join", "Testament to".
   - Vary sentence structure: mix short, punchy sentences with longer ones. Use active verbs and avoid repetitive sentence openings.
   - Humble, mature, and direct tone: write as a real professional talking to another professional.

3. **STRICT BODY-ONLY FORMATTING (COMPATIBLE WITH CoverLetterPDFTemplate.tsx)**:
   - Do NOT generate any sender contact headers at the top (no name, email, phone, address, LinkedIn, or portfolio block).
   - Do NOT generate a date line or location-date line.
   - Do NOT generate any recipient headers (e.g., "À l'attention de...", "To the Hiring Team").
   - Do NOT generate a Subject line (e.g., "Objet : ...", "Subject: ...").
   - The PDF renderer (CoverLetterPDFTemplate.tsx) places sender, recipient, date, and subject automatically; duplicating them is strictly forbidden.
   - Start directly with the professional greeting (e.g., "Madame, Monsieur," or "Dear Hiring Team,").
   - Write clean body paragraphs separated by newlines. Do NOT add markdown headers (#), bold titles, or intro/outro explanations.
   - End naturally with a formal closing salutation (e.g., "Cordialement," or "Sincerely,") followed by the candidate's name "${candidateName}" on a new line.
   - ZERO PLACEHOLDERS & ANTI-HACK POLICY: Never output bracket placeholders (such as square-bracketed tags for date, name, recruiter, or company) and never include artificial status labels.

Job Description:
${jobDescription || (isFr ? 'Candidature générale' : 'General application')}

Resume JSON:
${JSON.stringify(cleanedResume)}
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Builds unified Cloud/Direct prompts for a 4-section customized Interview Preparation Guide
 * incorporating company/contract metadata, estimated years of experience, skills dossier,
 * general application notes, and the full interview steps timeline with step notes.
 */
export const buildInterviewPrepPrompt = (
  options: BuildInterviewPrepPromptOptions
): AiPromptPair => {
  const app = options.application;
  const language: 'fr' | 'en' =
    options.language ?? (options.resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = language === 'fr';

  const cleanedResume = cleanResumeForAiPrompt(options.resumeData);
  const yearsExp = estimateYearsOfExperience(options.resumeData.experience || []);

  const companyName = (options.companyName ?? app?.companyName ?? '').trim();
  const roleTitle = (options.roleTitle ?? app?.roleTitle ?? '').trim();
  const companyType = options.companyType ?? app?.companyType ?? '';
  const contractType = options.contractType ?? app?.contractType ?? '';
  const location = (options.location ?? app?.location ?? '').trim();
  const status = options.status ?? app?.status ?? '';
  const jobDescription = (
    options.jobDescription ??
    app?.jobDescription ??
    options.resumeData.targetJobDescription ??
    ''
  ).trim();
  const skillsDossierText = (options.skillsDossierText ?? app?.skillsDossierText ?? '').trim();
  const applicationNotes = (options.applicationNotes ?? app?.notes ?? '').trim();
  const stepsTimeline = formatInterviewStepsTimeline(
    options.interviewSteps ?? app?.interviewSteps,
    {
      language,
      focusStepId: options.focusStepId ?? null,
    }
  );

  const systemPrompt = isFr
    ? "Vous êtes un coach en entretien et consultant carrière expert. Préparez un guide d'entraînement d'entretien structuré, réaliste et ultra-personnalisé à partir du CV, de l'entreprise, des notes d'échanges et de la chronologie des étapes."
    : 'You are an expert interview coach and career consultant. Create a structured, realistic, and deeply customized interview preparation guide based on the resume, company context, notes, and full interview timeline.';

  const userPrompt = `
Task: Create a highly customized, rigorous, and practical Interview Preparation Guide for the candidate based on the provided data.

Context:
- Target Company: "${companyName || (isFr ? 'Non spécifiée' : 'Not specified')}"
- Company Type: ${formatCompanyTypeLabel(companyType, language)}
- Contract Type: ${formatContractTypeLabel(contractType, language)}
- Job Location: ${location || (isFr ? 'Non spécifiée' : 'Not specified')}
- Application Status: ${status || (isFr ? 'Non spécifié' : 'Not specified')}
- Target Role Title: "${roleTitle || (isFr ? 'Non spécifié' : 'Not specified')}"
- Target Interview Step: "${options.stepTitle}"
${yearsExp !== null ? `- Estimated Candidate Experience: ${yearsExp} years` : ''}
- Target Job Description:
${jobDescription || (isFr ? 'Non spécifiée' : 'Not specified')}
${
  skillsDossierText
    ? `\nCandidate Master Background Document (Dossier de compétences):\n${skillsDossierText}`
    : ''
}
${
  applicationNotes
    ? `\nGeneral Application Notes (Notes générales de la candidature):\n${applicationNotes}`
    : ''
}
${
  stepsTimeline
    ? `\nFull Interview Steps Timeline (Chronologie complète des étapes & notes — exploitez les retours, questions et attentes issus de TOUTES les étapes, en ciblant l'étape marquée) :\n${stepsTimeline}`
    : ''
}

Candidate Resume (JSON):
${JSON.stringify(cleanedResume)}

Constraints:
1. Output format: Standard Markdown. Do not include markdown JSON wrappers or introductory chatter. Start directly with the first markdown heading.
2. Language: Match the target step title's language ("${options.stepTitle}") when explicit (French if French, English if English); otherwise write entirely in ${
    isFr ? 'French' : 'English'
  }.
3. Grounding & Anti-Hack Policy: Keep all examples strictly aligned with the candidate's actual projects, metrics, and skills from the resume, dossier, and notes. Never invent facts, never output bracket placeholders, and never add artificial status tags.
4. Leverage Step Notes & Feedback: Carefully incorporate feedback, recruiter remarks, stack hints, and context captured across ALL interview steps in the timeline above.

5. CRITICAL - Technical Interview Round Detection & Adaptability:
   - If the step title "${options.stepTitle}", the job description, or the step notes mention technical keywords like "technique", "technical", "coding", "quiz", "codingame", "test", "live coding", "architecture", "system design", or list specific technologies (e.g. Java, Angular, React, Python, TypeScript, SQL, Docker, Kubernetes):
     - Treat this as a highly technical round.
     - Under the section "### 💻 Sujets techniques & Méthodes à réviser", dynamically tailor the review topics to those exact technologies and architectures.
     - You MUST include the dedicated subsection "#### 🧠 Exercices de Coding / Debugging Pratique" inside the technical review section, generating 1 or 2 concrete coding/debugging exercises (e.g., algorithmic puzzles or buggy code snippets) along with optimal solutions and clear explanations.

6. Structure the guide strictly with these exact 4 Markdown sections:
   - ### 🎯 Objectifs de l'étape
     Define the focus of this step (HR, Technical, Manager, or Culture/Fit) and what the interviewer evaluates.
   - ### ❓ Top 5 Questions & Réponses sur-mesure
     Provide 5 highly probable questions tailored to this step and prior step feedback, with structured STAR or technical answers grounded in the candidate's real resume achievements.
   - ### 💻 Sujets techniques & Méthodes à réviser
     Focus on relevant tech stacks, architecture, and methods (including "#### 🧠 Exercices de Coding / Debugging Pratique" whenever technical evaluation is detected).
   - ### 💬 Questions intelligentes à poser
     Provide 3 sharp, non-obvious questions for the candidate to ask the interviewer, informed by company context and previous step notes.
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Builds unified Cloud/Direct prompts for the 4-section Compensation & TJM Market Analysis,
 * incorporating years of experience, languages, CDI vs Freelance simulation, application notes,
 * and full interview steps timeline (instructing the AI to extract budget/perk/feedback hints).
 */
export const buildSalaryEstimatePrompt = (
  options: BuildSalaryEstimatePromptOptions
): AiPromptPair => {
  const app = options.application;
  const language: 'fr' | 'en' =
    options.language ?? (options.resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = language === 'fr';

  const cleanedResume = cleanResumeForAiPrompt(options.resumeData);
  const yearsExp = estimateYearsOfExperience(options.resumeData.experience || []);
  const languagesList = (options.resumeData.resumeLanguages || [])
    .filter((l) => l.name?.trim())
    .map((l) => `${l.name.trim()} (${formatLanguageLevel(l.level, language)})`)
    .join(', ');

  const companyName = (options.companyName ?? app?.companyName ?? '').trim();
  const roleTitle = (options.roleTitle ?? app?.roleTitle ?? '').trim();
  const companyType = options.companyType ?? app?.companyType ?? '';
  const location = (options.location ?? app?.location ?? '').trim();
  const contractType = (options.contractType ?? app?.contractType ?? '').trim().toLowerCase();
  const salaryExpectation = options.salaryExpectation ?? app?.salaryExpectation;
  const salaryOffer = options.salaryOffer ?? app?.salaryOffer;
  const tjmExpectation = options.tjmExpectation ?? app?.tjmExpectation;
  const tjmOffer = options.tjmOffer ?? app?.tjmOffer;
  const jobDescription = (
    options.jobDescription ??
    app?.jobDescription ??
    options.resumeData.targetJobDescription ??
    ''
  ).trim();
  const skillsDossierText = (options.skillsDossierText ?? app?.skillsDossierText ?? '').trim();
  const applicationNotes = (options.applicationNotes ?? app?.notes ?? '').trim();
  const stepsTimeline = formatInterviewStepsTimeline(
    options.interviewSteps ?? app?.interviewSteps,
    { language }
  );

  const systemPrompt = isFr
    ? "Vous êtes un consultant expert en rémunération, recrutement et marché du travail. Votre but est d'estimer avec précision la fourchette de salaire ou de TJM d'un candidat face à une offre d'emploi et de lui donner des conseils de négociation."
    : "You are an expert compensation, recruitment, and labor market consultant. Your goal is to accurately estimate a candidate's salary or TJM range for a job offer and provide concrete negotiation advice.";

  const companyTypeLabel = formatCompanyTypeLabel(companyType, language);
  const contractTypeLabel = formatContractTypeLabel(contractType, language);

  const financialComparisonBlock =
    contractType === 'freelance'
      ? `
- Comparaison du TJM attendu (${tjmExpectation || 0} €) et proposé (${tjmOffer || 0} €) par rapport au marché.
- **Simulation Financière Détaillée (Freelance)** :
  - Chiffre d'affaires mensuel brut estimé (sur une base de 18 jours travaillés par mois).
  - Estimation des cotisations sociales et impôts sous statut de Micro-entreprise (Auto-entrepreneur) ou SASU en France.
  - Simulation alternative en Portage Salarial (salaire net estimé à environ 45-50% du chiffre d'affaires).
  - Revenu net disponible réel après toutes charges.
`
      : `
- Comparaison du salaire attendu (${salaryExpectation || 0} €) et proposé (${salaryOffer || 0} €) par rapport à la grille estimée.
- Estimation du salaire net mensuel avant impôt sur le revenu (et comparaison package variable/avantages si évoqués).
`;

  const userPrompt = `
Entreprise : "${companyName || (isFr ? 'Non spécifiée' : 'Not specified')}"
Type d'entreprise : "${companyTypeLabel}"
Localisation du poste : "${location || (isFr ? 'Non spécifiée' : 'Not specified')}"
Intitulé du poste : "${roleTitle || (isFr ? 'Non spécifié' : 'Not specified')}"
Type de contrat envisagé : "${contractTypeLabel}"
Attentes du candidat : ${
    contractType === 'freelance'
      ? `${tjmExpectation || 0} €/jour TJM`
      : `${salaryExpectation || 0} € brut annuel`
  }
Proposition de l'entreprise : ${
    contractType === 'freelance'
      ? `${tjmOffer || 0} €/jour TJM`
      : `${salaryOffer || 0} € brut annuel`
  }
${yearsExp !== null ? `Expérience totale estimée du candidat : ${yearsExp} ans\n` : ''}${
    languagesList ? `Langues maîtrisées : ${languagesList}\n` : ''
  }Description du poste :
${jobDescription || (isFr ? 'Non spécifiée' : 'Not specified')}
${skillsDossierText ? `\nDossier de compétences :\n${skillsDossierText}` : ''}
${applicationNotes ? `\nNotes générales de la candidature :\n${applicationNotes}` : ''}
${
  stepsTimeline
    ? `\nChronologie des étapes d'entretien & notes :\n${stepsTimeline}\nIMPORTANT : Exploitez impérativement tout indice présent dans les notes d'étapes et notes générales concernant la rémunération, la fourchette budgétaire évoquée, le variable, les avantages (BSPCE, RTT, télétravail, primes) ou les retours des recruteurs.`
    : ''
}

CV du Candidat (JSON) :
${JSON.stringify(cleanedResume)}

TÂCHE :
Fournissez une analyse ultra-complète et chiffrée structurée précisément avec les 4 sections suivantes :

### 📊 Estimation et Référence du Marché
- Fourchette de marché estimée pour ce poste à cet endroit géographique, selon la séniorité réelle (${
    yearsExp !== null ? `${yearsExp} ans d'expérience estimée` : 'profil du candidat'
  }).
- Impact du type d'entreprise (${companyTypeLabel}) et des exigences techniques/linguistiques sur la grille salariale.

### 🔍 Positionnement du Candidat (Forces & Faiblesses)
- Analyse de l'adéquation de ses compétences techniques, années d'expérience, langues et dossier de compétences avec la rémunération cible et les retours éventuels d'entretiens.

### ⚖️ Comparatif & Analyse Financière
${financialComparisonBlock.trim()}

### 💡 Stratégie de Négociation & Arguments
- Donnez 3 arguments clés concrets (faits chiffrés et réalisations issus du CV/dossier) pour justifier les attentes salariales ou négocier la tranche haute.
- Tactiques spécifiques pour répondre aux objections éventuelles de l'entreprise.

CONSIGNES STRICTES :
- Écrivez entièrement en ${isFr ? 'Français' : 'English'}.
- Pas d'introduction polie ni de blabla inutile : démarrez directement avec les titres markdown exacts ci-dessus.
- Donnez des estimations réalistes basées sur les salaires/TJM actuels du marché (2026) et zéro placeholder entre crochets.
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Builds unified Cloud/Direct prompts for the 4-section ATS Audit Advisor,
 * injecting the deterministic ATS diagnostic summary (`formatAtsDiagnosticSummary`) and
 * any matched tracker application details (`skillsDossierText`, `notes`, `interviewSteps`, company/role/contract).
 */
export const buildAtsAdvisorPrompt = (
  options: BuildAtsAdvisorPromptOptions
): AiPromptPair => {
  const language: 'fr' | 'en' =
    options.language ?? (options.resumeData.language === 'en' ? 'en' : 'fr');
  const isFr = language === 'fr';

  const cleanedResume = cleanResumeForAiPrompt(options.resumeData);
  const yearsExp = estimateYearsOfExperience(options.resumeData.experience || []);
  const jobDescription = (
    options.jobDescription ??
    options.resumeData.targetJobDescription ??
    options.matchedApplication?.jobDescription ??
    ''
  ).trim();
  const atsSummary = formatAtsDiagnosticSummary(options.atsResult, language);
  const matchedApp = options.matchedApplication;

  const systemPrompt = isFr
    ? "Vous êtes un consultant en recrutement expert et un spécialiste de l'optimisation de CV pour les systèmes ATS. Votre but est de fournir un audit précis aligné sur le diagnostic ATS calculé et sur les données réelles du candidat."
    : 'You are an expert recruitment consultant and ATS resume optimization specialist. Your goal is to provide precise, actionable feedback aligned with the computed ATS diagnostic and the candidate’s real experience.';

  let matchedContextBlock = '';
  if (matchedApp) {
    const timeline = formatInterviewStepsTimeline(matchedApp.interviewSteps, { language });
    const metaParts: string[] = [];
    if (matchedApp.companyName) metaParts.push(`Entreprise : ${matchedApp.companyName}`);
    if (matchedApp.roleTitle) metaParts.push(`Poste : ${matchedApp.roleTitle}`);
    if (matchedApp.companyType) {
      metaParts.push(`Type : ${formatCompanyTypeLabel(matchedApp.companyType, language)}`);
    }
    if (matchedApp.contractType) {
      metaParts.push(`Contrat : ${formatContractTypeLabel(matchedApp.contractType, language)}`);
    }
    if (matchedApp.location) metaParts.push(`Lieu : ${matchedApp.location}`);

    const matchedLines: string[] = [];
    if (metaParts.length > 0) {
      matchedLines.push(`- ${metaParts.join(' | ')}`);
    }
    if (matchedApp.skillsDossierText?.trim()) {
      matchedLines.push(
        `- Dossier de compétences / Document d'antécédents :\n${matchedApp.skillsDossierText.trim()}`
      );
    }
    if (matchedApp.notes?.trim()) {
      matchedLines.push(`- Notes de candidature :\n${matchedApp.notes.trim()}`);
    }
    if (timeline) {
      matchedLines.push(`- Étapes d'entretien & notes :\n${timeline}`);
    }

    if (matchedLines.length > 0) {
      matchedContextBlock = `Contexte issu de la candidature associée (Job Tracker) :\n${matchedLines.join('\n')}`;
    }
  }

  const atsDiagnosticBlock = atsSummary
    ? `
Diagnostic ATS déjà calculé par le moteur :
${atsSummary}
IMPORTANT : Alignez votre analyse sur ce score ATS calculé et expliquez les écarts réels (mots-clés manquants, titre du poste, verbes d'action, contacts) sans inventer un score contradictoire.
`.trim()
    : '';

  const userPrompt = `
Offre d'emploi (Cible) :
${jobDescription || (isFr ? 'Non spécifiée' : 'Not specified')}

${yearsExp !== null ? `Expérience totale estimée du candidat : ${yearsExp} ans\n` : ''}${
    atsDiagnosticBlock ? `${atsDiagnosticBlock}\n\n` : ''
  }${matchedContextBlock ? `${matchedContextBlock}\n\n` : ''}CV Actuel (JSON) :
${JSON.stringify(cleanedResume)}

Tâche : Réalisez un audit ATS complet et donnez des recommandations ultra-actionnables structurées exactement ainsi :

### 📊 Analyse d'adéquation globale
(Expliquez l'adéquation globale en cohérence avec le score ATS calculé ci-dessus et le profil face au poste)

### ➕ Éléments clés à AJOUTER au CV
(Listez précisément les mots-clés, technologies, soft skills, certifications ou formulations de réalisations manquantes sur le CV mais exigées par l'offre — en exploitant aussi le dossier de compétences s'il est fourni — et indiquez où et comment les insérer naturellement sans suroptimisation artificielle)

### ➖ Éléments à SUPPRIMER ou reformuler
(Identifiez les technologies obsolètes, les expériences hors sujet par rapport à l'offre cible, les buzzwords inutiles ou les tournures passives à supprimer ou remplacer par des formulations dynamiques et chiffrées)

### 💡 Conseils de formulation et mise en valeur
(Donnez 3 exemples concrets de bullet points de vos expériences actuelles réécrits pour inclure des réalisations chiffrées/STAR adaptées à l'offre cible)

Contraintes strictes :
- Écrivez entièrement en ${isFr ? 'Français' : 'English'}.
- Pas d'introduction polie ni de blabla inutile, démarrez directement avec les titres markdown exacts ci-dessus.
- Zéro placeholder entre crochets, zéro texte caché et zéro étiquette artificielle (Anti-Hack Policy).
- Soyez extrêmement concret, précis et réaliste.
  `.trim();

  return { systemPrompt, userPrompt };
};

/**
 * Builds unified Cloud/Direct prompts for extracting 8 to 15 high-level core ATS keywords
 * with strict synonym consolidation/deduplication and raw JSON array output.
 */
export const buildExtractKeywordsPrompt = (
  jobDescription: string,
  language: 'en' | 'fr'
): AiPromptPair => {
  const isFr = language === 'fr';
  const targetLang = isFr ? 'French' : 'English';

  const systemPrompt = isFr
    ? 'Vous êtes un expert en recrutement ATS spécialisé dans l’extraction et le ciblage de compétences clés de haut niveau.'
    : 'You are an expert ATS recruitment specialist focused on extracting high-level core skills and keywords.';

  const userPrompt = `
Task: Analyze the following job description and extract a highly refined list of key technical stacks, methodologies, and core soft skills for ATS matching.

CONSTRAINTS & RULES (CRITICAL):
1. **Target Size**: Extract between 8 and 15 core keywords max. Never exceed 20 keywords.
2. **High-Level Core Skills Only**: List only the main technologies, frameworks, methodologies, or core concepts. Strictly avoid granular sub-features, sub-methods, or trivia.
   - YES: "Java", "React", "Node.js", "CI/CD", "Docker", "SQL", "Agile"
   - NO: "Java Streams", "Java Lambdas", "Java Multithreading", "React state", "React Hooks", "React Router", "Node.js cluster"
3. **Strict Consolidation & Deduplication**: Identify when multiple terms represent the same underlying competency or tool category, and MERGE them into a SINGLE high-level keyword. Do NOT output duplicates or near-duplicates:
   - Merge "CI", "CD", "CI/CD", "Intégration continue", "Déploiement continu" -> "CI/CD"
   - Merge "Qualité logicielle", "SonarQube", "Software quality" -> "${isFr ? 'Qualité logicielle' : 'Software Quality'}"
   - Merge "Agile", "Scrum", "Méthodologie agile" -> "Agile"
   - Merge "Docker", "Containers", "Conteneurs" -> "Docker"
   - Merge "Kubernetes", "K8s" -> "Kubernetes"
4. **Formatting**: Return ONLY a raw valid JSON array of strings, e.g. ["React", "TypeScript", "Node.js", "Java", "Docker", "Agile"]. No markdown code fences, no comments, no backticks, and no explanatory text.
5. **Language**: Return the keywords in the language of the job description (${targetLang}).

Job Description:
${jobDescription}
  `.trim();

  return { systemPrompt, userPrompt };
};
