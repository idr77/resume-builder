import type {
  Education,
  Experience,
  Interest,
  Mission,
  MissionTask,
  PersonalInfo,
  Project,
  ResumeData,
  ResumeLanguage,
  Skill,
} from '../types/resume';
import { analyzeResumeMatch, extractJDKeywords, normalizeText } from './atsOptimizer';

export type CvHealthCheckId =
  | 'contactEmail'
  | 'contactPhone'
  | 'contactLinkedIn'
  | 'contactPortfolio'
  | 'jobTitle'
  | 'summary'
  | 'summaryLength'
  | 'experience'
  | 'experienceBullets'
  | 'actionVerbs'
  | 'skills'
  | 'education'
  | 'languages'
  | 'projects'
  | 'keywords'
  | 'length';

export interface CvHealthCheck {
  id: CvHealthCheckId;
  status: 'pass' | 'warn' | 'fail';
  weight: number;
  points: number;
  targetSection?: string;
}

export type CvHealthLevel = 'excellent' | 'good' | 'average' | 'low';

export interface CvHealthResult {
  score: number;
  level: CvHealthLevel;
  checks: CvHealthCheck[];
  strengths: CvHealthCheck[];
  improvements: CvHealthCheck[];
  suggestedKeywords: string[];
}

type CvHealthStatus = CvHealthCheck['status'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Extrait une chaîne trimée ou chaîne vide, sans jamais lever d'erreur. */
const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Retourne un tableau sûr même si la donnée source est absente ou corrompue. */
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const countWords = (text: string): number =>
  text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

/**
 * Normalise une `ResumeData` potentiellement partielle (anciennes données localStorage,
 * tableaux optionnels absents, `personalInfo` incomplet) pour que les analyses existantes
 * (`analyzeResumeMatch`) ne puissent jamais planter.
 */
const normalizeResume = (input: ResumeData): ResumeData => {
  const raw: Record<string, unknown> = isRecord(input) ? input : {};
  const personalRaw = isRecord(raw.personalInfo) ? raw.personalInfo : {};

  const personalInfo: PersonalInfo = {
    fullName: str(personalRaw.fullName),
    jobTitle: str(personalRaw.jobTitle),
    email: str(personalRaw.email),
    phone: str(personalRaw.phone),
    location: str(personalRaw.location),
    linkedin: str(personalRaw.linkedin),
    portfolio: str(personalRaw.portfolio),
    photoUrl: str(personalRaw.photoUrl),
    yearsOfExperience: str(personalRaw.yearsOfExperience),
  };

  const experience: Experience[] = list(raw.experience).map((entry, index) => {
    const e = isRecord(entry) ? entry : {};
    const missions: Mission[] | undefined = Array.isArray(e.missions)
      ? e.missions.map((mission, missionIndex) => {
          const m = isRecord(mission) ? mission : {};
          const tasks: MissionTask[] | undefined = Array.isArray(m.tasks)
            ? m.tasks.map((task, taskIndex) => {
                const t = isRecord(task) ? task : {};
                const subtasks = Array.isArray(t.subtasks)
                  ? t.subtasks.map(str).filter(Boolean)
                  : undefined;
                return {
                  id: str(t.id) || `task-${missionIndex}-${taskIndex}`,
                  title: str(t.title),
                  subtasks,
                };
              })
            : undefined;
          return {
            id: str(m.id) || `mission-${missionIndex}`,
            title: str(m.title),
            period: str(m.period) || undefined,
            description: str(m.description),
            tasks,
            technicalEnvironment: str(m.technicalEnvironment) || undefined,
            functionalEnvironment: str(m.functionalEnvironment) || undefined,
          };
        })
      : undefined;

    return {
      id: str(e.id) || `exp-${index}`,
      company: str(e.company),
      role: str(e.role),
      location: str(e.location) || undefined,
      startDate: str(e.startDate),
      endDate: str(e.endDate),
      current: Boolean(e.current),
      description: str(e.description),
      detailedDescription: str(e.detailedDescription) || undefined,
      technicalEnvironment: str(e.technicalEnvironment) || undefined,
      functionalEnvironment: str(e.functionalEnvironment) || undefined,
      missions,
      showInCv: typeof e.showInCv === 'boolean' ? e.showInCv : undefined,
    };
  });

  const education: Education[] = list(raw.education).map((entry, index) => {
    const e = isRecord(entry) ? entry : {};
    return {
      id: str(e.id) || `edu-${index}`,
      school: str(e.school),
      degree: str(e.degree),
      startDate: str(e.startDate),
      endDate: str(e.endDate),
      description: str(e.description),
      showInCv: typeof e.showInCv === 'boolean' ? e.showInCv : undefined,
    };
  });

  const skills: Skill[] = list(raw.skills).map((entry, index) => {
    const s = isRecord(entry) ? entry : {};
    return { id: str(s.id) || `skill-${index}`, name: str(s.name) };
  });

  const resumeLanguages: ResumeLanguage[] = list(raw.resumeLanguages).map((entry, index) => {
    const l = isRecord(entry) ? entry : {};
    return {
      id: str(l.id) || `lang-${index}`,
      name: str(l.name),
      level: typeof l.level === 'number' ? l.level : 0,
    };
  });

  const projects: Project[] | undefined = Array.isArray(raw.projects)
    ? raw.projects.map((entry, index) => {
        const p = isRecord(entry) ? entry : {};
        return {
          id: str(p.id) || `project-${index}`,
          name: str(p.name),
          period: str(p.period) || undefined,
          description: str(p.description),
          technicalEnvironment: str(p.technicalEnvironment) || undefined,
          functionalEnvironment: str(p.functionalEnvironment) || undefined,
          link: str(p.link) || undefined,
        };
      })
    : undefined;

  const interests: Interest[] = list(raw.interests).map((entry, index) => {
    const i = isRecord(entry) ? entry : {};
    return { id: str(i.id) || `interest-${index}`, name: str(i.name) };
  });

  const dossierSkills = Array.isArray(raw.dossierSkills)
    ? raw.dossierSkills.map(str).filter(Boolean)
    : undefined;
  const functionalSkills = Array.isArray(raw.functionalSkills)
    ? raw.functionalSkills.map(str).filter(Boolean)
    : undefined;

  return {
    language: raw.language === 'fr' ? 'fr' : 'en',
    personalInfo,
    summary: str(raw.summary),
    experience,
    education,
    skills,
    dossierSkills,
    functionalSkills,
    projects,
    resumeLanguages,
    interests,
    targetJobDescription: str(raw.targetJobDescription) || undefined,
    targetJobTitle: str(raw.targetJobTitle) || undefined,
  };
};

/**
 * Construit un contrôle pondéré avec un barème explicite :
 * - `pass` : `weight` points
 * - `warn` : `weight / 2` points
 * - `fail` : `0` point
 */
const createCheck = (
  id: CvHealthCheckId,
  weight: number,
  status: CvHealthStatus,
  targetSection?: string
): CvHealthCheck => ({
  id,
  status,
  weight,
  points: status === 'pass' ? weight : status === 'warn' ? weight / 2 : 0,
  ...(targetSection ? { targetSection } : {}),
});

/**
 * Calcule le score de santé intrinsèque d'un CV (0–100), entièrement local et déterministe.
 *
 * Le calcul est indépendant de toute offre d'emploi : il mesure la complétude du CV
 * (coordonnées, titre, résumé, expériences, puces chiffrées, verbes d'action, compétences,
 * formations, langues, projets, longueur globale). Les analyses de contacts et de verbes
 * d'action sont réutilisées depuis `analyzeResumeMatch` (aucun dictionnaire dupliqué).
 *
 * Si une description de poste est fournie (`options.jobDescription` ou
 * `resumeData.targetJobDescription`), seules les suggestions de mots-clés manquants sont
 * dérivées de `extractJDKeywords` + `analyzeResumeMatch` ; le score reste inchangé.
 *
 * @param resumeData Données du CV (peuvent être partielles ou anciennes).
 * @param options Description de poste optionnelle pour les suggestions de mots-clés.
 * @returns Score 0–100, niveau, contrôles détaillés, forces, améliorations et mots-clés suggérés.
 */
export function computeCvHealthScore(
  resumeData: ResumeData,
  options?: { jobDescription?: string }
): CvHealthResult {
  const safeResume = normalizeResume(resumeData);
  const baseAnalysis = analyzeResumeMatch(safeResume, []);
  const { contactAnalysis, actionVerbsAnalysis } = baseAnalysis;

  // --- Résumé ---
  const summaryWords = countWords(safeResume.summary);
  const summaryLengthStatus: CvHealthStatus =
    summaryWords >= 40 && summaryWords <= 120
      ? 'pass'
      : summaryWords >= 20 && summaryWords <= 200
        ? 'warn'
        : 'fail';

  // --- Expériences & puces ---
  const hasExperience = safeResume.experience.some(
    (e) => Boolean(e.role || e.company || e.description)
  );
  const bulletLines = safeResume.experience
    .flatMap((e) => [e.description, ...(e.missions ?? []).map((m) => m.description)])
    .flatMap((text) => text.split(/\r?\n/))
    .map((line) => line.trim())
    .filter((line) => /^[-•*]/.test(line));
  const quantifiedBullets = bulletLines.filter((line) => /\d|[%€$]/.test(line)).length;
  const bulletsStatus: CvHealthStatus =
    bulletLines.length >= 2 && quantifiedBullets >= 1
      ? 'pass'
      : bulletLines.length >= 1
        ? 'warn'
        : 'fail';

  // --- Verbes d'action (analyse existante réutilisée) ---
  const verbScore = actionVerbsAnalysis.score;
  const verbsStatus: CvHealthStatus = verbScore >= 60 ? 'pass' : verbScore >= 20 ? 'warn' : 'fail';

  // --- Compétences ---
  const distinctSkills = new Set(
    safeResume.skills.map((s) => normalizeText(s.name).trim()).filter(Boolean)
  );
  const skillCount = distinctSkills.size;
  const skillsStatus: CvHealthStatus = skillCount >= 6 ? 'pass' : skillCount >= 1 ? 'warn' : 'fail';

  // --- Formation ---
  const hasEducation = safeResume.education.some((e) => Boolean(e.degree || e.school));

  // --- Langues ---
  const hasLanguage = safeResume.resumeLanguages.some((l) => Boolean(l.name));

  // --- Projets (warn si absents, jamais fail) ---
  const hasProjects = (safeResume.projects ?? []).some((p) => Boolean(p.name || p.description));

  // --- Couverture des mots-clés ---
  const coverageSkillKeys = new Set<string>(distinctSkills);
  (safeResume.dossierSkills ?? []).forEach((skill) => {
    const normalized = normalizeText(skill).trim();
    if (normalized) coverageSkillKeys.add(normalized);
  });
  const jobDescriptionText =
    str(options?.jobDescription) || safeResume.targetJobDescription || '';
  const jdKeywords = jobDescriptionText ? extractJDKeywords(jobDescriptionText) : [];
  const keywordsStatus: CvHealthStatus =
    coverageSkillKeys.size >= 6 || jdKeywords.length >= 4
      ? 'pass'
      : coverageSkillKeys.size >= 1 || jdKeywords.length >= 1
        ? 'warn'
        : 'fail';

  // --- Longueur globale du CV ---
  const contentParts: string[] = [
    safeResume.personalInfo.jobTitle,
    safeResume.summary,
    ...safeResume.experience.flatMap((e) => [
      e.role,
      e.company,
      e.description,
      e.detailedDescription ?? '',
      e.technicalEnvironment ?? '',
      e.functionalEnvironment ?? '',
      ...(e.missions ?? []).flatMap((m) => [
        m.title,
        m.description,
        m.technicalEnvironment ?? '',
        m.functionalEnvironment ?? '',
        ...(m.tasks ?? []).flatMap((t) => [t.title, ...(t.subtasks ?? [])]),
      ]),
    ]),
    ...safeResume.education.flatMap((e) => [e.degree, e.school, e.description]),
    ...safeResume.skills.map((s) => s.name),
    ...safeResume.resumeLanguages.map((l) => l.name),
    ...(safeResume.projects ?? []).flatMap((p) => [
      p.name,
      p.description,
      p.technicalEnvironment ?? '',
    ]),
    ...safeResume.interests.map((i) => i.name),
  ];
  const totalWords = countWords(contentParts.join(' '));
  const lengthStatus: CvHealthStatus =
    totalWords >= 250 && totalWords <= 900
      ? 'pass'
      : totalWords >= 150 && totalWords <= 1200
        ? 'warn'
        : 'fail';

  const checks: CvHealthCheck[] = [
    createCheck(
      'contactEmail',
      8,
      contactAnalysis.hasEmail ? 'pass' : 'fail',
      'personalInfo'
    ),
    createCheck(
      'contactPhone',
      6,
      contactAnalysis.hasPhone ? 'pass' : 'fail',
      'personalInfo'
    ),
    createCheck(
      'contactLinkedIn',
      3,
      contactAnalysis.hasLinkedIn ? 'pass' : 'warn',
      'personalInfo'
    ),
    createCheck(
      'contactPortfolio',
      3,
      contactAnalysis.hasPortfolio ? 'pass' : 'warn',
      'personalInfo'
    ),
    createCheck('jobTitle', 8, safeResume.personalInfo.jobTitle ? 'pass' : 'fail', 'personalInfo'),
    createCheck('summary', 7, safeResume.summary ? 'pass' : 'fail', 'summary'),
    createCheck('summaryLength', 5, summaryLengthStatus, 'summary'),
    createCheck('experience', 10, hasExperience ? 'pass' : 'fail', 'experience'),
    createCheck('experienceBullets', 8, bulletsStatus, 'experience'),
    createCheck('actionVerbs', 8, verbsStatus, 'experience'),
    createCheck('skills', 8, skillsStatus, 'skills'),
    createCheck('education', 6, hasEducation ? 'pass' : 'fail', 'education'),
    createCheck('languages', 4, hasLanguage ? 'pass' : 'warn', 'languages'),
    createCheck('projects', 4, hasProjects ? 'pass' : 'warn', 'projects'),
    createCheck('keywords', 8, keywordsStatus, 'skills'),
    createCheck('length', 6, lengthStatus),
  ];

  const totalWeight = checks.reduce((sum, check) => sum + check.weight, 0);
  const earnedPoints = checks.reduce((sum, check) => sum + check.points, 0);
  const rawScore = totalWeight > 0 ? (earnedPoints / totalWeight) * 100 : 0;
  const score = Math.min(100, Math.max(0, Math.round(rawScore)));

  const level: CvHealthLevel =
    score >= 85 ? 'excellent' : score >= 65 ? 'good' : score >= 40 ? 'average' : 'low';

  const strengths = checks.filter((check) => check.status === 'pass');
  const improvements = checks
    .filter((check) => check.status !== 'pass')
    .sort((a, b) => b.weight - a.weight);

  // --- Suggestions de mots-clés (uniquement si une offre est fournie) ---
  let suggestedKeywords: string[] = [];
  if (jobDescriptionText && jdKeywords.length > 0) {
    const jdAnalysis = analyzeResumeMatch(
      { ...safeResume, targetJobDescription: jobDescriptionText },
      jdKeywords
    );
    const seen = new Set<string>();
    suggestedKeywords = jdAnalysis.missingKeywords.filter((keyword) => {
      const normalized = normalizeText(keyword).trim();
      if (!normalized || seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
  }

  return {
    score,
    level,
    checks,
    strengths,
    improvements,
    suggestedKeywords,
  };
}
