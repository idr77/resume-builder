import { createRandomId } from './idHelpers';

export type ContactRelationship = 'recruiter' | 'referral' | 'hiring_manager' | 'other';

export type ContactInteractionType = 'email' | 'call' | 'meeting' | 'message' | 'other';

export interface ContactInteraction {
  id: string;
  type: ContactInteractionType;
  /** Date locale au format `YYYY-MM-DD`. */
  date: string;
  summary: string;
}

export interface ContactRecord {
  id: string;
  name: string;
  role: string;
  company: string;
  email: string;
  phone: string;
  linkedin: string;
  relationship: ContactRelationship;
  notes: string;
  /** Date locale `YYYY-MM-DD` du dernier échange connu. */
  lastContactDate?: string;
  /** Date locale `YYYY-MM-DD` de la prochaine relance planifiée. */
  nextFollowUpDate?: string;
  /** Identifiant d'une `JobApplication` liée (optionnel). */
  linkedApplicationId?: string;
  interactions: ContactInteraction[];
  createdAt: string;
  updatedAt: string;
}

export interface ContactFollowUpStatus {
  state: 'none' | 'upcoming' | 'today' | 'overdue';
  /** Jours de retard (overdue) ou jours restants (upcoming/today). */
  days?: number;
}

/** Clé `localStorage` du carnet de contacts (rétrocompatible, versionnée). */
export const CONTACTS_STORAGE_KEY = 'ats_contacts_crm_v1';

const VALID_RELATIONSHIPS: ReadonlyArray<ContactRelationship> = [
  'recruiter',
  'referral',
  'hiring_manager',
  'other',
];

const VALID_INTERACTION_TYPES: ReadonlyArray<ContactInteractionType> = [
  'email',
  'call',
  'meeting',
  'message',
  'other',
];

/** Priorité de tri des relances : retard, aujourd'hui, à venir, aucune. */
const FOLLOW_UP_PRIORITY: Record<ContactFollowUpStatus['state'], number> = {
  overdue: 0,
  today: 1,
  upcoming: 2,
  none: 3,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asId(value: unknown, prefix: string): string {
  return typeof value === 'string' && value.trim() ? value : createRandomId(prefix);
}

function asRelationship(value: unknown): ContactRelationship {
  return typeof value === 'string' &&
    (VALID_RELATIONSHIPS as ReadonlyArray<string>).includes(value)
    ? (value as ContactRelationship)
    : 'other';
}

function asInteractionType(value: unknown): ContactInteractionType {
  return typeof value === 'string' &&
    (VALID_INTERACTION_TYPES as ReadonlyArray<string>).includes(value)
    ? (value as ContactInteractionType)
    : 'other';
}

function normalizeInteraction(raw: unknown): ContactInteraction | null {
  if (!isRecord(raw)) return null;
  return {
    id: asId(raw.id, 'interaction'),
    type: asInteractionType(raw.type),
    date: asString(raw.date),
    summary: asString(raw.summary),
  };
}

/**
 * Normalise une entrée brute (issue de `localStorage` ou d'un formulaire)
 * en `ContactRecord` sûr avec des valeurs par défaut rétrocompatibles.
 */
function normalizeContact(raw: unknown): ContactRecord | null {
  if (!isRecord(raw)) return null;
  const now = new Date().toISOString();
  const interactions = Array.isArray(raw.interactions)
    ? raw.interactions
        .map(normalizeInteraction)
        .filter((item): item is ContactInteraction => item !== null)
    : [];

  const contact: ContactRecord = {
    id: asId(raw.id, 'contact'),
    name: asString(raw.name),
    role: asString(raw.role),
    company: asString(raw.company),
    email: asString(raw.email),
    phone: asString(raw.phone),
    linkedin: asString(raw.linkedin),
    relationship: asRelationship(raw.relationship),
    notes: asString(raw.notes),
    interactions,
    createdAt: asString(raw.createdAt) || now,
    updatedAt: asString(raw.updatedAt) || now,
  };

  const lastContactDate = asString(raw.lastContactDate).trim();
  if (lastContactDate) contact.lastContactDate = lastContactDate;
  const nextFollowUpDate = asString(raw.nextFollowUpDate).trim();
  if (nextFollowUpDate) contact.nextFollowUpDate = nextFollowUpDate;
  const linkedApplicationId = asString(raw.linkedApplicationId).trim();
  if (linkedApplicationId) contact.linkedApplicationId = linkedApplicationId;

  return contact;
}

/**
 * Parse une date locale `YYYY-MM-DD` en `Date` à minuit local.
 * Retourne `null` si la chaîne est absente, mal formée ou n'existe pas au calendrier.
 */
export function parseLocalIsoDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/** Retourne la date locale du jour au format `YYYY-MM-DD`. */
export function getTodayLocalDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Charge le carnet de contacts depuis `localStorage`.
 * Tolère l'absence de stockage, un JSON corrompu ou des entrées invalides (`[]`).
 */
export function loadContacts(): ContactRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const stored = localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeContact)
      .filter((contact): contact is ContactRecord => contact !== null);
  } catch {
    return [];
  }
}

/**
 * Persiste le carnet de contacts dans `localStorage`.
 * Retourne `true` en cas de succès, `false` si le stockage est indisponible ou saturé.
 */
export function saveContacts(contacts: ContactRecord[]): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
    return true;
  } catch {
    return false;
  }
}

/**
 * Crée un nouveau contact avec des valeurs par défaut sûres.
 * L'identifiant est généré via `createRandomId` sauf s'il est fourni.
 */
export function createContact(partial: Partial<ContactRecord> = {}): ContactRecord {
  const normalized = normalizeContact({ ...partial });
  if (normalized) return normalized;

  const now = new Date().toISOString();
  return {
    id: createRandomId('contact'),
    name: '',
    role: '',
    company: '',
    email: '',
    phone: '',
    linkedin: '',
    relationship: 'other',
    notes: '',
    interactions: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Insère ou remplace un contact par identifiant sans muter la liste d'origine.
 * Un contact existant conserve sa position ; un nouveau contact est ajouté en fin de liste.
 */
export function upsertContactLocal(
  contacts: ContactRecord[],
  contact: ContactRecord
): ContactRecord[] {
  const index = contacts.findIndex((entry) => entry.id === contact.id);
  if (index === -1) return [...contacts, contact];
  const next = [...contacts];
  next[index] = contact;
  return next;
}

/** Supprime un contact par identifiant sans muter la liste d'origine. */
export function deleteContactLocal(contacts: ContactRecord[], id: string): ContactRecord[] {
  return contacts.filter((entry) => entry.id !== id);
}

/**
 * Ajoute un échange daté au contact sans le muter.
 * Met à jour `updatedAt` et fait avancer `lastContactDate` uniquement si la date
 * de l'échange est valide et plus récente que la date connue.
 */
export function addInteraction(
  contact: ContactRecord,
  interaction: ContactInteraction
): ContactRecord {
  const normalizedInteraction: ContactInteraction = normalizeInteraction(interaction) ?? {
    id: createRandomId('interaction'),
    type: 'other',
    date: '',
    summary: '',
  };

  const interactionDate = parseLocalIsoDate(normalizedInteraction.date);
  const existingLastContact = parseLocalIsoDate(contact.lastContactDate);
  let lastContactDate = contact.lastContactDate;

  if (
    interactionDate &&
    (!existingLastContact ||
      normalizedInteraction.date.trim() > (contact.lastContactDate ?? '').trim())
  ) {
    lastContactDate = normalizedInteraction.date.trim();
  }

  return {
    ...contact,
    lastContactDate,
    interactions: [...contact.interactions, normalizedInteraction],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Évalue l'état de la prochaine relance d'un contact par rapport au jour local.
 * - `overdue` : `days` = nombre de jours de retard (positif).
 * - `today` : relance due aujourd'hui (`days` = 0).
 * - `upcoming` : `days` = nombre de jours restants (positif).
 * - `none` : aucune date ou date invalide.
 */
export function getContactFollowUpStatus(
  contact: Pick<ContactRecord, 'nextFollowUpDate'>,
  now: Date = new Date()
): ContactFollowUpStatus {
  const target = parseLocalIsoDate(contact.nextFollowUpDate);
  if (!target) return { state: 'none' };

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (diffDays < 0) return { state: 'overdue', days: Math.abs(diffDays) };
  if (diffDays === 0) return { state: 'today', days: 0 };
  return { state: 'upcoming', days: diffDays };
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Filtre les contacts sur nom, entreprise, rôle et email,
 * insensible à la casse et aux accents.
 */
export function filterContacts(contacts: ContactRecord[], query: string): ContactRecord[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [...contacts];
  return contacts.filter((contact) => {
    const haystack = normalizeSearchText(
      [contact.name, contact.company, contact.role, contact.email].join(' ')
    );
    return haystack.includes(normalizedQuery);
  });
}

/**
 * Trie les contacts par urgence de relance puis par nom :
 * 1. relances en retard (`overdue`), 2. relances dues aujourd'hui (`today`),
 * 3. relances à venir (`upcoming`), 4. aucune relance (`none`).
 * À urgence égale, tri alphabétique sur le nom (insensible à la casse/accents),
 * puis par identifiant pour un ordre déterministe.
 */
export function sortContacts(
  contacts: ContactRecord[],
  now: Date = new Date()
): ContactRecord[] {
  return [...contacts].sort((a, b) => {
    const priorityA = FOLLOW_UP_PRIORITY[getContactFollowUpStatus(a, now).state];
    const priorityB = FOLLOW_UP_PRIORITY[getContactFollowUpStatus(b, now).state];
    if (priorityA !== priorityB) return priorityA - priorityB;
    const nameA = normalizeSearchText(a.name);
    const nameB = normalizeSearchText(b.name);
    if (nameA !== nameB) return nameA.localeCompare(nameB);
    return a.id.localeCompare(b.id);
  });
}
