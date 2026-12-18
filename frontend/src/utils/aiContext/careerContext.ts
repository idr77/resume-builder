import type { JobApplication } from '../../types/tracker';
import {
  getApplicationStatusMeta,
  getFollowUpStatus,
  getInterviewStepSummary,
} from '../trackerHelpers';
import {
  PORTFOLIO_MAX_APPLICATIONS,
  STANDALONE_CAREER_TRACKING_ID,
  STANDALONE_CAREER_TRACKING_STORAGE_KEY,
} from './types';

/**
 * Formats post-hire career tracking data for an accepted `JobApplication` into a structured
 * context block for AI chat conversations (career coaching, skill gaps, salary renegotiation).
 */
export const buildCareerTrackingContext = (
  application: JobApplication | null | undefined,
  language: 'en' | 'fr' = 'fr'
): string => {
  if (!application || application.status !== 'accepted' || !application.careerTracking) {
    return '';
  }

  const ct = application.careerTracking;
  const hasDeveloped = Array.isArray(ct.developedSkills) && ct.developedSkills.length > 0;
  const hasToDevelop = Array.isArray(ct.skillsToDevelop) && ct.skillsToDevelop.length > 0;
  const hasGoals = Array.isArray(ct.goals) && ct.goals.length > 0;
  const hasAchievements = Boolean(ct.achievements?.trim());
  const hasNegNotes = Boolean(ct.salaryNegotiationNotes?.trim());
  const hasReviewDate = Boolean(ct.nextReviewDate?.trim());
  const hasLastReviewDate = Boolean(ct.lastReviewDate?.trim());
  const hasReviewSummary = Boolean(ct.aiReviewSummary?.trim());
  const hasAdvice = Boolean(ct.aiNegotiationAdvice?.trim());

  if (
    !hasDeveloped &&
    !hasToDevelop &&
    !hasGoals &&
    !hasAchievements &&
    !hasNegNotes &&
    !hasReviewDate &&
    !hasLastReviewDate &&
    !hasReviewSummary &&
    !hasAdvice
  ) {
    return '';
  }

  const isFr = language === 'fr';
  const isStandalone = application.id === STANDALONE_CAREER_TRACKING_ID;
  const lines: string[] = [
    isStandalone
      ? isFr
        ? '[SUIVI DE CARRIÈRE GÉNÉRAL - SANS CANDIDATURE LIÉE]'
        : '[GENERAL CAREER TRACKING - NOT LINKED TO AN APPLICATION]'
      : isFr
      ? `[SUIVI DE CARRIÈRE - POSTE ACCEPTÉ : ${application.roleTitle || 'Poste'} chez ${application.companyName || 'Entreprise'}]`
      : `[CAREER TRACKING - ACCEPTED ROLE: ${application.roleTitle || 'Role'} at ${application.companyName || 'Company'}]`,
  ];

  if (application.contractType === 'freelance' && application.tjmOffer) {
    lines.push(isFr ? `- TJM actuel : ${application.tjmOffer} €/jour` : `- Current TJM: ${application.tjmOffer} €/day`);
  } else if (application.salaryOffer) {
    lines.push(isFr ? `- Salaire actuel : ${application.salaryOffer} € brut/an` : `- Current Salary: ${application.salaryOffer} € gross/year`);
  }

  if (hasReviewDate) {
    lines.push(isFr ? `- Prochaine échéance / bilan : ${ct.nextReviewDate}` : `- Next review date: ${ct.nextReviewDate}`);
  }
  if (hasLastReviewDate) {
    lines.push(isFr ? `- Dernier bilan effectué : ${ct.lastReviewDate}` : `- Last review completed: ${ct.lastReviewDate}`);
  }
  if (hasGoals) {
    lines.push(
      isFr
        ? `- Objectifs de carrière : ${ct.goals!.join(', ')}`
        : `- Career goals: ${ct.goals!.join(', ')}`
    );
  }
  if (hasDeveloped) {
    lines.push(
      isFr
        ? `- Compétences développées en poste : ${ct.developedSkills.join(', ')}`
        : `- Skills developed in role: ${ct.developedSkills.join(', ')}`
    );
  }
  if (hasToDevelop) {
    lines.push(
      isFr
        ? `- Compétences à développer / objectifs : ${ct.skillsToDevelop.join(', ')}`
        : `- Skills to develop / goals: ${ct.skillsToDevelop.join(', ')}`
    );
  }
  if (hasAchievements) {
    lines.push(
      isFr
        ? `- Réalisations clés & impact :\n${ct.achievements!.trim()}`
        : `- Key achievements & impact:\n${ct.achievements!.trim()}`
    );
  }
  if (hasNegNotes) {
    lines.push(
      isFr
        ? `- Notes & arguments de renégociation salariale :\n${ct.salaryNegotiationNotes!.trim()}`
        : `- Salary renegotiation notes & arguments:\n${ct.salaryNegotiationNotes!.trim()}`
    );
  }
  if (hasReviewSummary) {
    lines.push(
      isFr
        ? `- Dernier bilan de carrière IA :\n${ct.aiReviewSummary!.trim()}`
        : `- Latest AI career review:\n${ct.aiReviewSummary!.trim()}`
    );
  }
  if (hasAdvice) {
    lines.push(
      isFr
        ? `- Plan de renégociation IA existant :\n${ct.aiNegotiationAdvice!.trim()}`
        : `- Existing AI renegotiation plan:\n${ct.aiNegotiationAdvice!.trim()}`
    );
  }

  return lines.join('\n');
};

/**
 * Lit le suivi de carrière général (non lié à une candidature) depuis `localStorage`
 * et le formate en pseudo-candidature utilisable par `buildCareerTrackingContext`.
 */
export const readStandaloneCareerTrackingApplication = (): JobApplication | null => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STANDALONE_CAREER_TRACKING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const ct = parsed as JobApplication['careerTracking'];
    const hasContent =
      Array.isArray(ct?.developedSkills) && ct!.developedSkills.length > 0 ||
      Array.isArray(ct?.skillsToDevelop) && ct!.skillsToDevelop!.length > 0 ||
      Array.isArray(ct?.goals) && ct!.goals!.length > 0 ||
      Boolean(ct?.achievements?.trim()) ||
      Boolean(ct?.salaryNegotiationNotes?.trim()) ||
      Boolean(ct?.nextReviewDate?.trim()) ||
      Boolean(ct?.lastReviewDate?.trim()) ||
      Boolean(ct?.aiReviewSummary?.trim()) ||
      Boolean(ct?.aiNegotiationAdvice?.trim());
    if (!hasContent || !ct) return null;
    return {
      id: STANDALONE_CAREER_TRACKING_ID,
      companyName: '',
      roleTitle: '',
      jobDescription: '',
      appliedDate: '',
      status: 'accepted',
      interviewSteps: [],
      careerTracking: ct,
    };
  } catch {
    return null;
  }
};

/**
 * Construit un bloc compact « portefeuille de candidatures » (statut, dates, relances,
 * avancement des étapes) pour permettre à l'assistant de répondre aux questions globales
 * (« où j'en suis », « quelles relances », « où concentrer mon énergie »). Les statuts
 * terminaux sont placés après les candidatures actives et la liste est tronquée.
 */
export const buildPortfolioContext = (
  applications: JobApplication[],
  language: 'en' | 'fr' = 'fr',
  now: Date = new Date(),
  options?: { maxApplications?: number }
): string => {
  if (!Array.isArray(applications) || applications.length === 0) {
    return '';
  }
  const maxApps = options?.maxApplications ?? PORTFOLIO_MAX_APPLICATIONS;
  const isFr = language === 'fr';
  const statusRank = (status: JobApplication['status']): number => {
    if (status === 'interviewing' || status === 'offer') return 0;
    if (status === 'applied' || status === 'draft') return 1;
    return 2;
  };
  const sorted = [...applications].sort((a, b) => {
    const rankDiff = statusRank(a.status) - statusRank(b.status);
    if (rankDiff !== 0) return rankDiff;
    return (b.appliedDate || '').localeCompare(a.appliedDate || '');
  });
  const shown = sorted.slice(0, maxApps);

  const lines: string[] = [
    isFr
      ? `=== PORTEFEUILLE DE CANDIDATURES (${applications.length}) ===`
      : `=== APPLICATIONS PORTFOLIO (${applications.length}) ===`,
  ];

  for (const app of shown) {
    const statusLabel = getApplicationStatusMeta(app.status, language).localizedLabel;
    const parts: string[] = [
      `${app.companyName || (isFr ? 'Entreprise non renseignée' : 'Unnamed company')} — ${
        app.roleTitle || (isFr ? 'Poste non renseigné' : 'Unnamed role')
      }`,
      isFr ? `statut : ${statusLabel}` : `status: ${statusLabel}`,
    ];
    if (app.appliedDate?.trim()) {
      parts.push(isFr ? `candidaté le : ${app.appliedDate.trim()}` : `applied: ${app.appliedDate.trim()}`);
    }
    const followUp = getFollowUpStatus(app, now, language);
    if (followUp.date) {
      parts.push(
        isFr
          ? `prochaine relance : ${followUp.date} (${followUp.label})`
          : `next follow-up: ${followUp.date} (${followUp.label})`
      );
    }
    if (app.lastContactDate?.trim()) {
      parts.push(isFr ? `dernier contact : ${app.lastContactDate.trim()}` : `last contact: ${app.lastContactDate.trim()}`);
    }
    const stepSummary = getInterviewStepSummary(app.interviewSteps || []);
    if (stepSummary.total > 0) {
      parts.push(
        isFr
          ? `étapes : ${stepSummary.completed}/${stepSummary.total} terminées`
          : `steps: ${stepSummary.completed}/${stepSummary.total} completed`
      );
    }
    lines.push(`- ${parts.join(' | ')}`);
  }

  if (sorted.length > shown.length) {
    lines.push(
      isFr
        ? `- … et ${sorted.length - shown.length} autre(s) candidature(s) non listée(s).`
        : `- … and ${sorted.length - shown.length} more application(s) not listed.`
    );
  }

  return lines.join('\n');
};
