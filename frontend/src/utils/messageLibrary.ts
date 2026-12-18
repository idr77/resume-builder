import type { JobApplication } from '../types/tracker';
import type { ResumeData } from '../types/resume';

export type MessageTemplateCategory =
  | 'thank_you'
  | 'follow_up'
  | 'acceptance'
  | 'refusal'
  | 'negotiation'
  | 'custom';

export interface MessageTemplate {
  id: string;
  name: string;
  category: MessageTemplateCategory;
  subject: string;
  body: string;
  isDefault?: boolean;
  updatedAt?: string;
}

export interface MessageBuildContext {
  candidateName?: string;
  companyName?: string;
  roleTitle?: string;
  contactName?: string;
  interviewDate?: string;
  startDate?: string;
  salary?: string;
  language: 'fr' | 'en';
}

export interface BuiltMessage {
  subject: string;
  body: string;
}

export const MESSAGE_LIBRARY_PREFIX = 'ats_message_library_v1';

const categoryIds: MessageTemplateCategory[] = [
  'thank_you',
  'follow_up',
  'acceptance',
  'refusal',
  'negotiation',
];

const defaultTemplateIds: Record<MessageTemplateCategory, string> = {
  thank_you: 'default-thank-you',
  follow_up: 'default-follow-up',
  acceptance: 'default-acceptance',
  refusal: 'default-refusal',
  negotiation: 'default-negotiation',
  custom: '',
};

export function getMessageLibraryStorageKey(language: 'fr' | 'en'): string {
  return `${MESSAGE_LIBRARY_PREFIX}_${language}`;
}

function createDefaultTemplates(language: 'fr' | 'en'): MessageTemplate[] {
  const fr = language === 'fr';
  return [
    {
      id: defaultTemplateIds.thank_you,
      name: fr ? 'Remerciement post-entretien' : 'Post-interview thank you',
      category: 'thank_you',
      isDefault: true,
      subject: fr
        ? 'Merci pour notre échange — {{roleTitle}}'
        : 'Thank you for our conversation — {{roleTitle}}',
      body: fr
        ? `Bonjour {{contactName}},

Je vous remercie pour le temps accordé lors de notre entretien pour le poste de {{roleTitle}} chez {{companyName}}. Nos échanges ont confirmé mon intérêt pour ce rôle et pour votre équipe.

Je reste à votre disposition pour tout complément d'information.

Bien cordialement,
{{candidateName}}`
        : `Hello {{contactName}},

Thank you for taking the time to speak with me about the {{roleTitle}} role at {{companyName}}. Our conversation confirmed my interest in this position and in your team.

I remain available should you need any further information.

Best regards,
{{candidateName}}`,
    },
    {
      id: defaultTemplateIds.follow_up,
      name: fr ? 'Relance candidature' : 'Application follow-up',
      category: 'follow_up',
      isDefault: true,
      subject: fr
        ? 'Relance — candidature {{roleTitle}}'
        : 'Follow-up — {{roleTitle}} application',
      body: fr
        ? `Bonjour {{contactName}},

Je me permets de revenir vers vous concernant ma candidature pour le poste de {{roleTitle}} chez {{companyName}}. Je reste très motivé par cette opportunité et je serais ravi d'échanger de nouveau si besoin.

Je vous remercie par avance pour votre retour.

Bien cordialement,
{{candidateName}}`
        : `Hello {{contactName}},

I am following up on my application for the {{roleTitle}} role at {{companyName}}. I remain very interested in this opportunity and would be glad to discuss it further if helpful.

Thank you in advance for your feedback.

Best regards,
{{candidateName}}`,
    },
    {
      id: defaultTemplateIds.acceptance,
      name: fr ? 'Acceptation d\'offre' : 'Offer acceptance',
      category: 'acceptance',
      isDefault: true,
      subject: fr
        ? 'Acceptation de l\'offre — {{roleTitle}}'
        : 'Offer acceptance — {{roleTitle}}',
      body: fr
        ? `Bonjour {{contactName}},

Je vous confirme avec plaisir mon acceptation de l'offre pour le poste de {{roleTitle}} chez {{companyName}}. Je suis impatient de rejoindre l'équipe et de commencer cette nouvelle collaboration.

Je reste disponible pour les prochaines étapes administratives.

Bien cordialement,
{{candidateName}}`
        : `Hello {{contactName}},

I am pleased to confirm my acceptance of the offer for the {{roleTitle}} role at {{companyName}}. I look forward to joining the team and starting this new collaboration.

I am available for the next administrative steps.

Best regards,
{{candidateName}}`,
    },
    {
      id: defaultTemplateIds.refusal,
      name: fr ? 'Refus d\'offre' : 'Offer refusal',
      category: 'refusal',
      isDefault: true,
      subject: fr
        ? 'Déclin de l\'offre — {{roleTitle}}'
        : 'Declining the offer — {{roleTitle}}',
      body: fr
        ? `Bonjour {{contactName}},

Je vous remercie sincèrement pour l'offre pour le poste de {{roleTitle}} chez {{companyName}} et pour la qualité de nos échanges. Après réflexion, je ne donnerai pas suite à cette opportunité.

Je vous souhaite une excellente continuation et reste ouvert à de futurs échanges.

Bien cordialement,
{{candidateName}}`
        : `Hello {{contactName}},

Thank you sincerely for the offer for the {{roleTitle}} role at {{companyName}} and for the quality of our conversations. After careful consideration, I have decided not to move forward with this opportunity.

I wish you all the best and remain open to future conversations.

Best regards,
{{candidateName}}`,
    },
    {
      id: defaultTemplateIds.negotiation,
      name: fr ? 'Négociation salariale' : 'Salary negotiation',
      category: 'negotiation',
      isDefault: true,
      subject: fr
        ? 'Échange sur la rémunération — {{roleTitle}}'
        : 'Discussion about compensation — {{roleTitle}}',
      body: fr
        ? `Bonjour {{contactName}},

Je vous remercie pour l'offre pour le poste de {{roleTitle}} chez {{companyName}}. Je suis très enthousiaste à l'idée de rejoindre l'équipe.

Au vu de mon expérience et des responsabilités du poste, je souhaiterais échanger sur la rémunération afin de trouver un accord équilibré pour nous deux. Je reste bien entendu disponible pour en discuter de vive voix.

Bien cordialement,
{{candidateName}}`
        : `Hello {{contactName}},

Thank you for the offer for the {{roleTitle}} role at {{companyName}}. I am very enthusiastic about joining the team.

Given my experience and the responsibilities of the role, I would like to discuss the compensation to find an agreement that works for both of us. I remain available to talk it through.

Best regards,
{{candidateName}}`,
    },
  ];
}

export function getDefaultMessageTemplates(language: 'fr' | 'en'): MessageTemplate[] {
  return createDefaultTemplates(language);
}

export function getDefaultTemplateByCategory(
  category: MessageTemplateCategory,
  language: 'fr' | 'en'
): MessageTemplate | undefined {
  if (category === 'custom') return undefined;
  return createDefaultTemplates(language).find((template) => template.category === category);
}

function safeRead(language: 'fr' | 'en'): MessageTemplate[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getMessageLibraryStorageKey(language));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MessageTemplate =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as MessageTemplate).id === 'string' &&
            typeof (item as MessageTemplate).name === 'string' &&
            typeof (item as MessageTemplate).body === 'string'
        )
    );
  } catch {
    return [];
  }
}

/**
 * Charge les modèles par défaut de la langue, surchargés par les modèles sauvegardés,
 * puis complétés par les modèles personnalisés.
 */
export function loadMessageTemplates(language: 'fr' | 'en'): MessageTemplate[] {
  const defaults = createDefaultTemplates(language);
  const stored = safeRead(language);
  const storedById = new Map(stored.map((template) => [template.id, template]));

  const mergedDefaults = defaults.map((template) => {
    const override = storedById.get(template.id);
    if (!override) return template;
    return { ...template, ...override, isDefault: true };
  });

  const defaultIdSet = new Set(defaults.map((template) => template.id));
  const custom = stored.filter(
    (template) => !defaultIdSet.has(template.id) && template.category !== undefined
  );

  return [...mergedDefaults, ...custom];
}

export function saveMessageTemplates(
  language: 'fr' | 'en',
  templates: MessageTemplate[]
): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(getMessageLibraryStorageKey(language), JSON.stringify(templates));
    return true;
  } catch {
    return false;
  }
}

export function resetMessageTemplates(language: 'fr' | 'en'): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getMessageLibraryStorageKey(language));
  } catch {
    // ignore storage errors
  }
}

export function upsertMessageTemplate(
  language: 'fr' | 'en',
  template: MessageTemplate
): MessageTemplate[] {
  const current = loadMessageTemplates(language);
  const next = current.some((item) => item.id === template.id)
    ? current.map((item) => (item.id === template.id ? template : item))
    : [...current, template];
  saveMessageTemplates(language, next);
  return next;
}

export function deleteMessageTemplate(
  language: 'fr' | 'en',
  templateId: string
): MessageTemplate[] {
  let next = loadMessageTemplates(language).filter((item) => item.id !== templateId);
  // Deleting a default template restores a fresh default copy rather than removing it.
  const isDefaultId = Object.values(defaultTemplateIds).includes(templateId);
  if (isDefaultId) {
    const fresh = createDefaultTemplates(language).find((item) => item.id === templateId);
    if (fresh) next = [...next, fresh];
  }
  saveMessageTemplates(language, next);
  return next;
}

export function createCustomMessageTemplate(): MessageTemplate {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `custom-${crypto.randomUUID()}`
      : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    name: '',
    category: 'custom',
    subject: '',
    body: '',
    isDefault: false,
    updatedAt: new Date().toISOString(),
  };
}

function cleanValue(value: string | undefined, fallback: string): string {
  const trimmed = (value || '').trim();
  return trimmed || fallback;
}

/**
 * Remplace les jetons `{{...}}` par des valeurs réelles.
 * Si une donnée est absente, un libellé naturel est utilisé : jamais de placeholder entre crochets.
 */
export function buildMessageFromTemplate(
  template: Pick<MessageTemplate, 'subject' | 'body'>,
  context: MessageBuildContext
): BuiltMessage {
  const fr = context.language === 'fr';
  const candidateName = cleanValue(context.candidateName, fr ? 'Candidat' : 'Candidate');
  const companyName = cleanValue(context.companyName, fr ? 'votre entreprise' : 'your company');
  const roleTitle = cleanValue(context.roleTitle, fr ? 'ce poste' : 'this role');
  const contactName = cleanValue(
    context.contactName,
    fr ? 'Madame, Monsieur' : 'Hiring Team'
  );
  const interviewDate = cleanValue(context.interviewDate, fr ? 'récemment' : 'recently');
  const startDate = cleanValue(context.startDate, fr ? 'la date convenue' : 'the agreed date');
  const salary = cleanValue(
    context.salary,
    fr ? 'la rémunération proposée' : 'the proposed compensation'
  );

  const replacements: Record<string, string> = {
    '{{candidateName}}': candidateName,
    '{{companyName}}': companyName,
    '{{roleTitle}}': roleTitle,
    '{{contactName}}': contactName,
    '{{interviewDate}}': interviewDate,
    '{{startDate}}': startDate,
    '{{salary}}': salary,
  };

  const apply = (text: string): string => {
    let result = text;
    for (const [token, value] of Object.entries(replacements)) {
      result = result.split(token).join(value);
    }
    // Remove any unresolved custom token with a neutral fallback (never leave brackets).
    result = result.replace(/\{\{[^{}]*\}\}/g, '');
    return result.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  };

  const greeting = fr ? 'Bonjour' : 'Hello';
  let body = apply(template.body);
  if (context.contactName && body.startsWith(`${greeting} ,`)) {
    body = body.replace(`${greeting} ,`, `${greeting} ${context.contactName},`);
  }
  if (!context.contactName) {
    body = body.replace(`${greeting} ,`, fr ? 'Bonjour,' : 'Hello,');
  }

  return {
    subject: apply(template.subject),
    body,
  };
}

export function buildMessageContextFromApplication(
  application: JobApplication | null | undefined,
  resumeData: ResumeData | null | undefined,
  language: 'fr' | 'en',
  overrides: Partial<MessageBuildContext> = {}
): MessageBuildContext {
  const fullName = resumeData?.personalInfo?.fullName?.trim();
  const salary =
    application?.salaryOffer !== undefined
      ? String(application.salaryOffer)
      : application?.tjmOffer !== undefined
      ? String(application.tjmOffer)
      : undefined;
  return {
    candidateName: fullName,
    companyName: application?.companyName,
    roleTitle: application?.roleTitle || resumeData?.targetJobTitle,
    interviewDate: application?.lastContactDate || application?.appliedDate,
    salary,
    language,
    ...overrides,
  };
}

export function formatMessageForClipboard(message: BuiltMessage): string {
  if (message.subject.trim()) {
    return `${message.subject.trim()}\n\n${message.body.trim()}`;
  }
  return message.body.trim();
}

export function getMessageCategoryLabel(
  category: MessageTemplateCategory,
  labels: {
    categoryThankYou: string;
    categoryFollowUp: string;
    categoryAcceptance: string;
    categoryRefusal: string;
    categoryNegotiation: string;
    categoryCustom: string;
  }
): string {
  switch (category) {
    case 'thank_you':
      return labels.categoryThankYou;
    case 'follow_up':
      return labels.categoryFollowUp;
    case 'acceptance':
      return labels.categoryAcceptance;
    case 'refusal':
      return labels.categoryRefusal;
    case 'negotiation':
      return labels.categoryNegotiation;
    default:
      return labels.categoryCustom;
  }
}

export { categoryIds as MESSAGE_TEMPLATE_CATEGORIES };
