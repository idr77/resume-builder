import type { ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import { buildCareerTrackingContext } from './careerContext';
import { cleanResumeForAiPrompt, formatInterviewStepsTimeline } from './profileContext';
import { STANDALONE_CAREER_TRACKING_ID, type AiPromptPair } from './types';

/**
 * Builds prompts for AI-assisted salary/TJM renegotiation preparation on an accepted application.
 */
export const buildCareerNegotiationPrompt = (
  application: JobApplication,
  resumeData: ResumeData,
  language: 'en' | 'fr' = 'fr'
): AiPromptPair => {
  const isFr = language === 'fr';
  const cleanedResume = cleanResumeForAiPrompt(resumeData);
  const careerCtx = buildCareerTrackingContext(application, language);

  const systemPrompt = isFr
    ? 'Vous êtes un coach carrière senior et expert en négociation salariale (CDI et Freelance/TJM) sur le marché tech & cadres.'
    : 'You are a senior career coach and salary/rate negotiation expert for tech and executive roles.';

  const userPrompt = isFr
    ? `Prépare un plan concret de renégociation salariale / bilan annuel pour le poste accepté suivant.

${careerCtx || `Poste : ${application.roleTitle} chez ${application.companyName}`}

Profil résumé (JSON) :
${JSON.stringify(cleanedResume)}

Structure attendue en Markdown :
1. **Positionnement & Fourchette Cible** (augmentation % ou nouveau TJM réaliste selon l'impact et le marché)
2. **Argumentaire Chiffré** (basé uniquement sur les réalisations et compétences développées fournies)
3. **Plan de Montée en Compétences** (comment valoriser les compétences à développer comme levier)
4. **Script d'Entretien & Réponses aux Objections** (phrases concrètes à utiliser en réunion)`
    : `Prepare a concrete salary/rate renegotiation and annual review plan for the following accepted role.

${careerCtx || `Role: ${application.roleTitle} at ${application.companyName}`}

Candidate Resume (JSON):
${JSON.stringify(cleanedResume)}

Expected Markdown structure:
1. **Positioning & Target Range** (realistic % raise or new daily rate based on impact and market)
2. **Quantified Business Case** (strictly grounded in provided achievements and developed skills)
3. **Skill Growth Leverage** (how to frame skills to develop as future ROI)
4. **Meeting Script & Objection Handling** (concrete phrases to use)`;

  return { systemPrompt, userPrompt };
};

/**
 * Builds prompts for estimating a candidate's market value (annual gross salary in CDI and daily rate / TJM in Freelance)
 * from their CV/profile, optionally refined when an ATS target job description is present.
 */
export const buildProfileValueEstimatePrompt = (
  resumeData: ResumeData,
  options: { language?: 'en' | 'fr'; jobDescription?: string } = {}
): AiPromptPair => {
  const language = options.language ?? 'fr';
  const isFr = language === 'fr';
  const cleanedResume = cleanResumeForAiPrompt(resumeData);
  const jobDesc = (options.jobDescription ?? resumeData.targetJobDescription ?? '').trim();

  const systemPrompt = isFr
    ? 'Vous êtes un cabinet de recrutement tech & executive et expert en rémunération (CDI brut annuel et Freelance TJM) sur le marché français et européen.'
    : 'You are a tech & executive compensation specialist estimating annual gross salary (CDI) and freelance daily rate (TJM) in the European/French market.';

  const userPrompt = isFr
    ? `Estime la valeur marché actuelle de ce profil (Salaire annuel brut CDI ET TJM Freelance).
- Offre d'emploi cible (ATS) : ${jobDesc ? 'OUI (affine l\'estimation par rapport à cette offre)' : 'NON (estimation basée uniquement sur le profil CV)'}
${jobDesc ? `\nDescription de l'offre cible :\n${jobDesc}\n` : ''}
CV du candidat (JSON) :
${JSON.stringify(cleanedResume)}

Format de réponse attendu en Markdown concis :
- **Niveau détecté** : (Junior / Confirmé / Senior / Lead / Staff...)
- **Salaire Annuel Brut (CDI)** : Fourchette Basse / Médiane / Haute (en k€)
- **TJM Freelance** : Fourchette Basse / Médiane / Haute (en €/jour)
${jobDesc ? '- **Ajustement Offre ATS** : Écart ou prime liée aux exigences spécifiques de l\'offre\n' : ''}- **3 Leviers pour augmenter cette valeur** : conseils concrets et actionnables`
    : `Estimate the current market value of this profile (Annual Gross Salary AND Freelance Daily Rate / TJM).
- Target ATS Job Description: ${jobDesc ? 'YES (refine the estimate against this job offer)' : 'NO (estimate based on CV profile only)'}
${jobDesc ? `\nTarget Job Description:\n${jobDesc}\n` : ''}
Candidate Resume (JSON):
${JSON.stringify(cleanedResume)}

Expected concise Markdown format:
- **Detected Seniority**: (Junior / Mid / Senior / Lead / Staff...)
- **Annual Gross Salary (CDI)**: Low / Median / High range (in k€)
- **Freelance Daily Rate (TJM)**: Low / Median / High range (in €/day)
${jobDesc ? '- **ATS Job Alignment**: Adjustment or premium based on the specific job requirements\n' : ''}- **3 Levers to Increase Value**: concrete actionable advice`;

  return { systemPrompt, userPrompt };
};


/**
 * Construit un prompt de « bilan de carrière IA » (progression depuis la prise de poste,
 * réalisations à formaliser, feuille de route et arguments pour le prochain bilan).
 * Fonctionne pour une candidature acceptée comme pour le suivi de carrière général.
 */
export const buildCareerReviewPrompt = (
  application: JobApplication,
  resumeData: ResumeData,
  language: 'en' | 'fr' = 'fr'
): AiPromptPair => {
  const isFr = language === 'fr';
  const cleanedResume = cleanResumeForAiPrompt(resumeData);
  const careerCtx = buildCareerTrackingContext(application, language);
  const isStandalone = application.id === STANDALONE_CAREER_TRACKING_ID;

  const systemPrompt = isFr
    ? "Vous êtes un coach de carrière senior. Vous produisez des bilans de carrière structurés, lucides, concrets et strictement fondés sur les faits fournis par le candidat."
    : 'You are a senior career coach. You produce structured, lucid, concrete career reviews strictly grounded in the facts provided by the candidate.';

  const subject = isStandalone
    ? isFr
      ? 'le suivi de carrière général du candidat'
      : "the candidate's general career tracking"
    : isFr
    ? `le poste accepté : ${application.roleTitle || 'Poste'} chez ${application.companyName || 'Entreprise'}`
    : `the accepted role: ${application.roleTitle || 'Role'} at ${application.companyName || 'Company'}`;

  const userPrompt = isFr
    ? `Réalise un bilan de carrière pour ${subject}.

${careerCtx || 'Aucune donnée de suivi de carrière renseignée : appuie-toi uniquement sur le profil CV.'}

Profil résumé (JSON) :
${JSON.stringify(cleanedResume)}

Structure attendue en Markdown :
1. **Bilan de progression** — acquis depuis la prise de poste (uniquement à partir des compétences développées et réalisations fournies)
2. **Impact à formaliser** — comment transformer les réalisations en résultats chiffrés et exemples STAR exploitables
3. **Feuille de route 6-12 mois** — 3 à 5 priorités concrètes pour les compétences à développer et les objectifs
4. **Arguments pour le prochain bilan / la rémunération** — éléments factuels à présenter
5. **Points de vigilance** — risques ou angles morts à surveiller

Règles : ne rien inventer (aucun chiffre, entreprise ou réalisation non fournis), ne jamais injecter de statuts artificiels ni de placeholders entre crochets, rester concis et actionnable.`
    : `Produce a career review for ${subject}.

${careerCtx || 'No career tracking data provided: rely only on the resume profile.'}

Candidate Resume (JSON):
${JSON.stringify(cleanedResume)}

Expected Markdown structure:
1. **Progress Review** — what has been achieved since taking the role (only from the provided developed skills and achievements)
2. **Impact to Formalize** — how to turn achievements into quantified results and reusable STAR stories
3. **6-12 Month Roadmap** — 3 to 5 concrete priorities for skills to develop and goals
4. **Arguments for the Next Review / Compensation** — factual elements to present
5. **Watch-outs** — risks or blind spots to monitor

Rules: invent nothing (no figures, companies or achievements not provided), never inject artificial statuses or bracketed placeholders, stay concise and actionable.`;

  return { systemPrompt, userPrompt };
};

/**
 * Construit un prompt pour rédiger un message de relance (objet + corps d'e-mail) après
 * une candidature restée sans réponse, ou pour réactiver un échange.
 */
export const buildFollowUpMessagePrompt = (
  application: JobApplication,
  resumeData: ResumeData,
  language: 'en' | 'fr' = 'fr'
): AiPromptPair => {
  const isFr = language === 'fr';
  const cleanedResume = cleanResumeForAiPrompt(resumeData);
  const stepsTimeline = formatInterviewStepsTimeline(application.interviewSteps, { language });

  const appLines: string[] = [
    `${isFr ? 'Entreprise' : 'Company'} : ${application.companyName || (isFr ? 'Non spécifiée' : 'Not specified')}`,
    `${isFr ? 'Poste' : 'Role'} : ${application.roleTitle || (isFr ? 'Non spécifié' : 'Not specified')}`,
    `${isFr ? 'Statut actuel' : 'Current status'} : ${application.status}`,
  ];
  if (application.appliedDate?.trim()) {
    appLines.push(`${isFr ? 'Date de candidature' : 'Applied on'} : ${application.appliedDate.trim()}`);
  }
  if (application.lastContactDate?.trim()) {
    appLines.push(`${isFr ? 'Dernier contact' : 'Last contact'} : ${application.lastContactDate.trim()}`);
  }
  if (application.notes?.trim()) {
    appLines.push(`${isFr ? 'Notes personnelles' : 'Personal notes'} :\n${application.notes.trim()}`);
  }
  if (stepsTimeline) {
    appLines.push(`${isFr ? 'Étapes & échanges' : 'Steps & exchanges'} :\n${stepsTimeline}`);
  }
  if (application.jobDescription?.trim()) {
    appLines.push(
      `${isFr ? 'Offre' : 'Job description'} :\n"""\n${application.jobDescription.trim().slice(0, 2500)}\n"""`
    );
  }

  const systemPrompt = isFr
    ? "Vous êtes un expert en communication professionnelle. Vous rédigez des messages de relance de candidature courts, naturels et courtois, sans pression ni formules creuses."
    : 'You are a professional communication expert. You write short, natural, courteous application follow-up messages without pressure or filler.';

  const userPrompt = isFr
    ? `Rédige un message de relance pour la candidature suivante.

${appLines.join('\n')}

Profil résumé (JSON) :
${JSON.stringify(cleanedResume)}

Format attendu :
- **Objet :** une ligne d'objet précise
- **Corps :** un e-mail prêt à envoyer (6 à 10 lignes maximum), au ton professionnel et humain, qui :
  1. rappelle brièvement le poste et la date de candidature/d'échange,
  2. réaffirme l'intérêt avec un argument concret tiré du profil fourni,
  3. propose une suite concrète (disponibilité pour un échange, questions) sans exigence déguisée.

Règles : n'invente aucun fait (ni nom de recruteur, ni date, ni réalisation non fournis) ; si une info manque, reste générique sans placeholder entre crochets ; rédige dans la langue du message (${isFr ? 'français' : 'anglais'}).`
    : `Write a follow-up message for the following application.

${appLines.join('\n')}

Candidate Resume (JSON):
${JSON.stringify(cleanedResume)}

Expected format:
- **Subject:** one precise subject line
- **Body:** a ready-to-send email (6 to 10 lines max), professional and human, which:
  1. briefly recalls the role and the application/exchange date,
  2. reaffirms interest with a concrete argument from the provided profile,
  3. proposes a concrete next step (availability for a chat, questions) without disguised pressure.

Rules: invent no facts (no recruiter name, date or achievement not provided); if information is missing, stay generic without bracketed placeholders; write in ${isFr ? 'French' : 'English'}.`;

  return { systemPrompt, userPrompt };
};
