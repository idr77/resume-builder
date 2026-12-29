import type { JobApplication } from '../../types/tracker';
import { loadContacts, type ContactRecord } from '../contactCrm';
import {
  getApplicationStatusMeta,
  getDaysUntilIsoDate,
  getFollowUpStatus,
  getInterviewStepSummary,
} from '../trackerHelpers';
import { loadWishlistOffers, sortWishlistOffers, type WishlistOffer } from '../wishlist';
import {
  PORTFOLIO_MAX_APPLICATIONS,
  STANDALONE_CAREER_TRACKING_ID,
  STANDALONE_CAREER_TRACKING_STORAGE_KEY,
} from './types';

const CONTACT_FOLLOW_UP_LOOKAHEAD_DAYS = 7;

const truncateInline = (value: string, maxLength: number): string => {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
};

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
 * Construit un résumé compact des offres en veille (poste @ entreprise, contrat/salaire)
 * pour le contexte du Coach IA (compatible Eco Mode). Retourne `''` si la liste est vide.
 */
export const buildWishlistSummaryContext = (
  offers: WishlistOffer[],
  language: 'en' | 'fr' = 'fr',
  maxOffers = 5
): string => {
  if (!Array.isArray(offers) || offers.length === 0 || maxOffers <= 0) {
    return '';
  }

  const isFr = language === 'fr';
  const sorted = sortWishlistOffers(offers);
  const shown = sorted.slice(0, maxOffers);
  const lines: string[] = [
    isFr ? `[VEILLE D'OFFRES]` : `[WISHLIST]`,
  ];

  for (const offer of shown) {
    const role = truncateInline(
      offer.roleTitle || (isFr ? 'Poste non renseigné' : 'Unnamed role'),
      60
    );
    const company = truncateInline(
      offer.companyName || (isFr ? 'Entreprise non renseignée' : 'Unnamed company'),
      50
    );
    const details: string[] = [];
    if (offer.contractType === 'cdi') details.push('CDI');
    else if (offer.contractType === 'freelance') details.push('Freelance');
    if (offer.salary?.trim()) {
      details.push(truncateInline(offer.salary, 36));
    }
    const suffix = details.length > 0 ? ` | ${details.join(' | ')}` : '';
    lines.push(`- ${role} @ ${company}${suffix}`);
  }

  if (sorted.length > shown.length) {
    lines.push(
      isFr
        ? `- … (+${sorted.length - shown.length} offre(s))`
        : `- … (+${sorted.length - shown.length} more)`
    );
  }

  return lines.join('\n');
};

/**
 * Construit un résumé compact des contacts CRM dont la relance est en retard, prévue
 * aujourd'hui ou dans les 7 prochains jours, triés par urgence. Retourne `''` si aucun.
 */
export const buildContactsFollowUpContext = (
  contacts: ContactRecord[],
  language: 'en' | 'fr' = 'fr',
  now: Date = new Date(),
  maxContacts = 5
): string => {
  if (!Array.isArray(contacts) || contacts.length === 0 || maxContacts <= 0) {
    return '';
  }

  const urgent: Array<{ contact: ContactRecord; date: string; daysUntil: number }> = [];
  for (const contact of contacts) {
    const rawDate = contact.nextFollowUpDate?.trim();
    if (!rawDate) continue;
    const daysUntil = getDaysUntilIsoDate(rawDate, now);
    if (daysUntil === null || daysUntil > CONTACT_FOLLOW_UP_LOOKAHEAD_DAYS) continue;
    urgent.push({ contact, date: rawDate, daysUntil });
  }

  if (urgent.length === 0) return '';

  urgent.sort((a, b) => a.daysUntil - b.daysUntil || a.contact.id.localeCompare(b.contact.id));
  const shown = urgent.slice(0, maxContacts);
  const isFr = language === 'fr';
  const lines: string[] = [
    isFr ? `[CONTACTS CRM À RELANCER]` : `[CRM CONTACTS DUE]`,
  ];

  for (const item of shown) {
    const name = truncateInline(
      item.contact.name || (isFr ? 'Contact sans nom' : 'Unnamed contact'),
      45
    );
    const metaParts: string[] = [];
    if (item.contact.role?.trim()) metaParts.push(truncateInline(item.contact.role, 35));
    if (item.contact.company?.trim()) metaParts.push(truncateInline(item.contact.company, 35));
    const who = metaParts.length > 0 ? `${name} (${metaParts.join(' @ ')})` : name;

    const statusLabel =
      item.daysUntil < 0
        ? isFr
          ? `en retard de ${Math.abs(item.daysUntil)} j`
          : `${Math.abs(item.daysUntil)}d overdue`
        : item.daysUntil === 0
        ? isFr
          ? "aujourd'hui"
          : 'today'
        : isFr
        ? `dans ${item.daysUntil} j`
        : `in ${item.daysUntil}d`;

    lines.push(`- ${who} | ${item.date} (${statusLabel})`);
  }

  if (urgent.length > shown.length) {
    lines.push(
      isFr
        ? `- … (+${urgent.length - shown.length} contact(s))`
        : `- … (+${urgent.length - shown.length} more)`
    );
  }

  return lines.join('\n');
};

/**
 * Construit un bloc compact « portefeuille de candidatures » (statut, dates, relances,
 * avancement des étapes), enrichi par la veille d'offres et les contacts CRM à relancer,
 * pour permettre à l'assistant de répondre aux questions globales (« où j'en suis »,
 * « quelles relances », « où concentrer mon énergie »).
 */
export const buildPortfolioContext = (
  applications: JobApplication[],
  language: 'en' | 'fr' = 'fr',
  now: Date = new Date(),
  options?: {
    maxApplications?: number;
    wishlistOffers?: WishlistOffer[];
    contacts?: ContactRecord[];
    includeWishlistAndContacts?: boolean;
  }
): string => {
  const sections: string[] = [];

  if (Array.isArray(applications) && applications.length > 0) {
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

    sections.push(lines.join('\n'));
  }

  if (options?.includeWishlistAndContacts !== false) {
    const wishlistOffers = options?.wishlistOffers ?? loadWishlistOffers();
    const contacts = options?.contacts ?? loadContacts();
    const wishlistBlock = buildWishlistSummaryContext(wishlistOffers, language);
    if (wishlistBlock) sections.push(wishlistBlock);
    const contactsBlock = buildContactsFollowUpContext(contacts, language, now);
    if (contactsBlock) sections.push(contactsBlock);
  }

  return sections.join('\n\n');
};
