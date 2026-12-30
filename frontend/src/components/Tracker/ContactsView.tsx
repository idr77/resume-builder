import React, { useEffect, useId, useState } from 'react';
import {
  CalendarClock,
  Clock,
  CloudOff,
  ExternalLink,
  History,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import type { JobApplication } from '../../types/tracker';
import { getTranslation } from '../../i18n/translations';
import { createRandomId } from '../../utils/idHelpers';
import {
  UNDO_TOAST_DURATION_MS,
  restoreItemAtIndex,
  type ToastInput,
} from '../../utils/toastQueue';
import {
  addInteraction,
  createContact,
  deleteContactLocal,
  filterContacts,
  getContactFollowUpStatus,
  getTodayLocalDateString,
  loadContacts,
  parseLocalIsoDate,
  saveContacts,
  sortContacts,
  upsertContactLocal,
  type ContactInteraction,
  type ContactInteractionType,
  type ContactRecord,
  type ContactRelationship,
} from '../../utils/contactCrm';
import { TOOLKIT_SYNCED_EVENT, pushContactsToCloud } from '../../utils/toolkitSync';
import { apiService } from '../../utils/apiService';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import { AppIcon } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';

type ContactsCrmT = ReturnType<typeof getTranslation>['contactsCrm'];

export interface ContactsViewProps {
  applications: JobApplication[];
  language: 'en' | 'fr';
  pushToast?: (input: ToastInput) => string;
}

const CARD_SURFACE_CLASS =
  'bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]';

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)]';

const LABEL_CLASS = 'block text-xs font-medium text-ink-secondary dark:text-gray-300 mb-1.5';

const PRIMARY_BUTTON_CLASS =
  'btn-press inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] bg-accent hover:bg-accent-hover text-accent-foreground shadow-[var(--shadow-card)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-950';

const SECONDARY_BUTTON_CLASS =
  'inline-flex items-center gap-1.5 text-xs bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 px-3 py-1.5 rounded-[var(--radius-control)] hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

const DANGER_BUTTON_CLASS =
  'inline-flex items-center gap-1.5 text-xs bg-surface-card dark:bg-gray-850 text-status-danger border border-border-default dark:border-gray-700 px-3 py-1.5 rounded-[var(--radius-control)] hover:bg-status-danger-subtle dark:hover:bg-rose-950/40 font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer';

const NEUTRAL_BADGE_CLASS =
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium bg-surface-subtle text-ink-secondary border-border-default dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';

const LINK_CLASS =
  'inline-flex items-center gap-1.5 text-sm text-ink-secondary dark:text-gray-300 hover:text-accent dark:hover:text-indigo-300 transition-colors duration-[var(--duration-fast)]';

interface ContactFormState {
  name: string;
  role: string;
  company: string;
  email: string;
  phone: string;
  linkedin: string;
  relationship: ContactRelationship;
  linkedApplicationId: string;
  notes: string;
  lastContactDate: string;
  nextFollowUpDate: string;
}

function createEmptyFormState(): ContactFormState {
  return {
    name: '',
    role: '',
    company: '',
    email: '',
    phone: '',
    linkedin: '',
    relationship: 'recruiter',
    linkedApplicationId: '',
    notes: '',
    lastContactDate: '',
    nextFollowUpDate: '',
  };
}

function contactToFormState(contact: ContactRecord): ContactFormState {
  return {
    name: contact.name,
    role: contact.role,
    company: contact.company,
    email: contact.email,
    phone: contact.phone,
    linkedin: contact.linkedin,
    relationship: contact.relationship,
    linkedApplicationId: contact.linkedApplicationId ?? '',
    notes: contact.notes,
    lastContactDate: contact.lastContactDate ?? '',
    nextFollowUpDate: contact.nextFollowUpDate ?? '',
  };
}

function getRelationshipLabel(relationship: ContactRelationship, t: ContactsCrmT): string {
  switch (relationship) {
    case 'recruiter':
      return t.relationshipRecruiter;
    case 'referral':
      return t.relationshipReferral;
    case 'hiring_manager':
      return t.relationshipHiringManager;
    default:
      return t.relationshipOther;
  }
}

function getInteractionTypeLabel(type: ContactInteractionType, t: ContactsCrmT): string {
  switch (type) {
    case 'email':
      return t.interactionEmail;
    case 'call':
      return t.interactionCall;
    case 'meeting':
      return t.interactionMeeting;
    case 'message':
      return t.interactionMessage;
    default:
      return t.interactionOther;
  }
}

/**
 * Formate une date `YYYY-MM-DD` pour l'affichage localisé sans jamais planter
 * sur une valeur absente ou invalide (retourne la valeur brute ou un tiret).
 */
function formatDisplayDate(raw: string | undefined, language: 'en' | 'fr'): string {
  const value = raw?.trim();
  if (!value) return '—';
  const parsed = parseLocalIsoDate(value);
  if (!parsed) return value;
  const locale = language === 'fr' ? 'fr-FR' : 'en-US';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(parsed);
  } catch {
    return parsed.toLocaleDateString(locale);
  }
}

/** Construit un lien LinkedIn sûr (protocole http/https uniquement). */
function resolveSafeLinkedInUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith('//')) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

interface ContactFormProps {
  initial: ContactFormState;
  isEditing: boolean;
  applications: JobApplication[];
  t: ContactsCrmT;
  onSubmit: (values: ContactFormState) => void;
  onCancel: () => void;
}

const ContactForm: React.FC<ContactFormProps> = ({
  initial,
  isEditing,
  applications,
  t,
  onSubmit,
  onCancel,
}) => {
  const [form, setForm] = useState<ContactFormState>(initial);
  const [nameError, setNameError] = useState('');

  const updateField = <K extends keyof ContactFormState>(field: K, value: ContactFormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === 'name' && nameError) setNameError('');
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setNameError(t.requiredName);
      return;
    }
    onSubmit({
      ...form,
      name: form.name.trim(),
      role: form.role.trim(),
      company: form.company.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      linkedin: form.linkedin.trim(),
      notes: form.notes.trim(),
      lastContactDate: form.lastContactDate.trim(),
      nextFollowUpDate: form.nextFollowUpDate.trim(),
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid="contact-form"
      className={`${CARD_SURFACE_CLASS} p-4 sm:p-5 space-y-4`}
    >
      <div className="flex items-center gap-2">
        <AppIcon icon={isEditing ? Pencil : Plus} size={16} className="text-accent" />
        <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100">
          {isEditing ? t.editContact : t.addContact}
        </h3>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className={LABEL_CLASS}>
            {t.name}
          </label>
          <input
            id="contact-name"
            type="text"
            value={form.name}
            onChange={(event) => updateField('name', event.target.value)}
            className={INPUT_CLASS}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'contact-name-error' : undefined}
          />
          {nameError && (
            <p id="contact-name-error" role="alert" className="mt-1 text-xs text-status-danger">
              {nameError}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="contact-role" className={LABEL_CLASS}>
            {t.role}
          </label>
          <input
            id="contact-role"
            type="text"
            value={form.role}
            onChange={(event) => updateField('role', event.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="contact-company" className={LABEL_CLASS}>
            {t.company}
          </label>
          <input
            id="contact-company"
            type="text"
            value={form.company}
            onChange={(event) => updateField('company', event.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="contact-relationship" className={LABEL_CLASS}>
            {t.relationship}
          </label>
          <select
            id="contact-relationship"
            value={form.relationship}
            onChange={(event) =>
              updateField('relationship', event.target.value as ContactRelationship)
            }
            className={INPUT_CLASS}
          >
            <option value="recruiter">{t.relationshipRecruiter}</option>
            <option value="referral">{t.relationshipReferral}</option>
            <option value="hiring_manager">{t.relationshipHiringManager}</option>
            <option value="other">{t.relationshipOther}</option>
          </select>
        </div>

        <div>
          <label htmlFor="contact-email" className={LABEL_CLASS}>
            {t.email}
          </label>
          <input
            id="contact-email"
            type="email"
            value={form.email}
            onChange={(event) => updateField('email', event.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="contact-phone" className={LABEL_CLASS}>
            {t.phone}
          </label>
          <input
            id="contact-phone"
            type="tel"
            value={form.phone}
            onChange={(event) => updateField('phone', event.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="contact-linkedin" className={LABEL_CLASS}>
            {t.linkedin}
          </label>
          <input
            id="contact-linkedin"
            type="text"
            value={form.linkedin}
            onChange={(event) => updateField('linkedin', event.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="contact-application" className={LABEL_CLASS}>
            {t.linkedApplication}
          </label>
          <select
            id="contact-application"
            value={form.linkedApplicationId}
            onChange={(event) => updateField('linkedApplicationId', event.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">{t.noApplication}</option>
            {applications.map((application) => (
              <option key={application.id} value={application.id}>
                {`${application.companyName} — ${application.roleTitle}`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="contact-last-date" className={LABEL_CLASS}>
            {t.lastContactDate}
          </label>
          <input
            id="contact-last-date"
            type="date"
            value={form.lastContactDate}
            onChange={(event) => updateField('lastContactDate', event.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="contact-follow-up-date" className={LABEL_CLASS}>
            {t.nextFollowUpDate}
          </label>
          <input
            id="contact-follow-up-date"
            type="date"
            value={form.nextFollowUpDate}
            onChange={(event) => updateField('nextFollowUpDate', event.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label htmlFor="contact-notes" className={LABEL_CLASS}>
          {t.notes}
        </label>
        <textarea
          id="contact-notes"
          rows={3}
          value={form.notes}
          onChange={(event) => updateField('notes', event.target.value)}
          className={`${INPUT_CLASS} leading-relaxed`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className={SECONDARY_BUTTON_CLASS}>
          {t.cancel}
        </button>
        <button type="submit" className={PRIMARY_BUTTON_CLASS}>
          <AppIcon icon={Plus} size={16} />
          <span>{t.save}</span>
        </button>
      </div>
    </form>
  );
};

interface ContactInteractionsPanelProps {
  contact: ContactRecord;
  language: 'en' | 'fr';
  t: ContactsCrmT;
  onAddInteraction: (contact: ContactRecord, interaction: ContactInteraction) => void;
}

const ContactInteractionsPanel: React.FC<ContactInteractionsPanelProps> = ({
  contact,
  language,
  t,
  onAddInteraction,
}) => {
  const fieldId = useId();
  const [type, setType] = useState<ContactInteractionType>('email');
  const [date, setDate] = useState(() => getTodayLocalDateString());
  const [summary, setSummary] = useState('');
  const [summaryError, setSummaryError] = useState('');

  const sortedInteractions = [...contact.interactions].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedSummary = summary.trim();
    if (!trimmedSummary) {
      setSummaryError(t.interactionSummary);
      return;
    }
    onAddInteraction(contact, {
      id: createRandomId('interaction'),
      type,
      date: date || getTodayLocalDateString(),
      summary: trimmedSummary,
    });
    setSummary('');
    setSummaryError('');
  };

  return (
    <div
      data-testid={`contact-interactions-${contact.id}`}
      className="mt-1 rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-800 bg-surface-subtle dark:bg-gray-950/60 p-3 sm:p-4 space-y-3"
    >
      {sortedInteractions.length === 0 ? (
        <p className="text-xs text-ink-muted dark:text-gray-400">{t.noInteractions}</p>
      ) : (
        <ul className="space-y-2">
          {sortedInteractions.map((interaction) => (
            <li
              key={interaction.id}
              data-testid={`interaction-${interaction.id}`}
              className="flex flex-col gap-1 rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-surface-card dark:bg-gray-900 p-2.5"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={NEUTRAL_BADGE_CLASS}>
                  {getInteractionTypeLabel(interaction.type, t)}
                </span>
                <span className="text-ink-muted dark:text-gray-400">
                  {formatDisplayDate(interaction.date, language)}
                </span>
              </div>
              <p className="text-sm text-ink-primary dark:text-gray-100 whitespace-pre-line">
                {interaction.summary}
              </p>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,140px)_minmax(0,160px)_minmax(0,1fr)]">
          <div>
            <label htmlFor={`${fieldId}-type`} className={LABEL_CLASS}>
              {t.interactionType}
            </label>
            <select
              id={`${fieldId}-type`}
              value={type}
              onChange={(event) => setType(event.target.value as ContactInteractionType)}
              className={INPUT_CLASS}
            >
              <option value="email">{t.interactionEmail}</option>
              <option value="call">{t.interactionCall}</option>
              <option value="meeting">{t.interactionMeeting}</option>
              <option value="message">{t.interactionMessage}</option>
              <option value="other">{t.interactionOther}</option>
            </select>
          </div>

          <div>
            <label htmlFor={`${fieldId}-date`} className={LABEL_CLASS}>
              {t.interactionDate}
            </label>
            <input
              id={`${fieldId}-date`}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor={`${fieldId}-summary`} className={LABEL_CLASS}>
              {t.interactionSummary}
            </label>
            <input
              id={`${fieldId}-summary`}
              type="text"
              value={summary}
              onChange={(event) => {
                setSummary(event.target.value);
                if (summaryError) setSummaryError('');
              }}
              className={INPUT_CLASS}
              aria-invalid={Boolean(summaryError)}
            />
            {summaryError && (
              <p role="alert" className="mt-1 text-xs text-status-danger">
                {summaryError}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" className={SECONDARY_BUTTON_CLASS}>
            <AppIcon icon={Plus} size={14} />
            <span>{t.addInteraction}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

/**
 * Vue `Contacts` du Tracker (US-F53) : carnet de recruteurs, référents et managers
 * avec coordonnées, candidature liée, notes, historique d'échanges et relances.
 * Persistance locale (`CONTACTS_STORAGE_KEY`) et notifications via `pushToast`.
 */
export default function ContactsView({ applications, language, pushToast }: ContactsViewProps) {
  const t = getTranslation(language).contactsCrm;
  const toolkitSyncT = getTranslation(language).toolkitSync;
  const { freemiumEnabled, canUseFeature, openUpgradeModal } = useEntitlements();
  const isToolkitSyncLocked =
    freemiumEnabled && !canUseFeature('toolkit_cloud_sync') && apiService.isLoggedIn();
  const [contacts, setContacts] = useState<ContactRecord[]>(() => loadContacts());
  const [searchQuery, setSearchQuery] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formInitial, setFormInitial] = useState<ContactFormState>(() => createEmptyFormState());
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const persistAndSet = (next: ContactRecord[]) => {
    setContacts(next);
    saveContacts(next);
    pushContactsToCloud(next);
  };

  useEffect(() => {
    const handleSynced = () => {
      setContacts(loadContacts());
    };
    window.addEventListener(TOOLKIT_SYNCED_EVENT, handleSynced);
    return () => window.removeEventListener(TOOLKIT_SYNCED_EVENT, handleSynced);
  }, []);

  const handleStartCreate = () => {
    setEditingId(null);
    setFormInitial(createEmptyFormState());
    setIsFormOpen(true);
  };

  const handleStartEdit = (contact: ContactRecord) => {
    setEditingId(contact.id);
    setFormInitial(contactToFormState(contact));
    setIsFormOpen(true);
  };

  const handleCancelForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
  };

  const handleSaveForm = (values: ContactFormState) => {
    const fields = {
      name: values.name,
      role: values.role,
      company: values.company,
      email: values.email,
      phone: values.phone,
      linkedin: values.linkedin,
      relationship: values.relationship,
      notes: values.notes,
      lastContactDate: values.lastContactDate || undefined,
      nextFollowUpDate: values.nextFollowUpDate || undefined,
      linkedApplicationId: values.linkedApplicationId || undefined,
    };

    let next: ContactRecord[];
    if (editingId) {
      const existing = contacts.find((contact) => contact.id === editingId);
      if (!existing) {
        setIsFormOpen(false);
        setEditingId(null);
        return;
      }
      const updated: ContactRecord = {
        ...existing,
        ...fields,
        updatedAt: new Date().toISOString(),
      };
      next = upsertContactLocal(contacts, updated);
    } else {
      const created = createContact(fields);
      next = upsertContactLocal(contacts, created);
    }

    persistAndSet(next);
    setIsFormOpen(false);
    setEditingId(null);
    pushToast?.({ message: t.savedToast, variant: 'success' });
  };

  const handleDelete = (contact: ContactRecord) => {
    const deletedIndex = contacts.findIndex((entry) => entry.id === contact.id);
    if (deletedIndex === -1) return;

    const next = deleteContactLocal(contacts, contact.id);
    persistAndSet(next);
    if (editingId === contact.id) {
      setIsFormOpen(false);
      setEditingId(null);
    }

    if (pushToast) {
      pushToast({
        message: t.deletedToast,
        variant: 'warning',
        durationMs: UNDO_TOAST_DURATION_MS,
        undoLabel: t.undo,
        onUndo: () => {
          const latest = loadContacts();
          const restored = restoreItemAtIndex(
            latest,
            contact,
            deletedIndex,
            (entry) => entry.id
          );
          persistAndSet(restored);
        },
      });
    }
  };

  const handleAddInteraction = (contact: ContactRecord, interaction: ContactInteraction) => {
    const updated = addInteraction(contact, interaction);
    const next = upsertContactLocal(contacts, updated);
    persistAndSet(next);
    pushToast?.({ message: t.interactionSaved, variant: 'success' });
  };

  const toggleExpanded = (contactId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(contactId)) {
        next.delete(contactId);
      } else {
        next.add(contactId);
      }
      return next;
    });
  };

  const now = new Date();
  const filteredContacts = filterContacts(contacts, searchQuery);
  const sortedContacts = sortContacts(filteredContacts, now);

  return (
    <section
      data-testid="contacts-view"
      aria-label={t.title}
      className="space-y-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-accent dark:bg-indigo-950/60 dark:text-indigo-300">
            <AppIcon icon={Users} size={20} />
          </div>
          <div>
            <h2 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
              {t.title}
            </h2>
            <p className="mt-1 max-w-2xl text-body text-ink-secondary dark:text-gray-300">
              {t.subtitle}
            </p>
          </div>
        </div>
        <button type="button" onClick={handleStartCreate} className={PRIMARY_BUTTON_CLASS}>
          <AppIcon icon={Plus} size={16} />
          <span>{t.addContact}</span>
        </button>
      </div>

      {isToolkitSyncLocked && (
        <div
          data-testid="toolkit-cloud-sync-pro-banner"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-card)] border border-border-subtle dark:border-gray-800 bg-surface-subtle/70 dark:bg-gray-900/70 text-xs text-ink-secondary dark:text-gray-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AppIcon icon={CloudOff} size={14} className="text-ink-muted dark:text-gray-400 shrink-0" />
            <span className="leading-snug">{toolkitSyncT.localOnlyHint}</span>
            <ProBadge className="shrink-0" />
          </div>
          <button
            type="button"
            onClick={() => openUpgradeModal('toolkit_cloud_sync')}
            className="btn-press inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-control)] border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/70 cursor-pointer shrink-0 self-start sm:self-center"
          >
            {toolkitSyncT.unlockCloudSync}
          </button>
        </div>
      )}

      {isFormOpen && (
        <ContactForm
          key={editingId ?? 'new'}
          initial={formInitial}
          isEditing={Boolean(editingId)}
          applications={applications}
          t={t}
          onSubmit={handleSaveForm}
          onCancel={handleCancelForm}
        />
      )}

      {contacts.length > 0 && (
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted dark:text-gray-400">
            <AppIcon icon={Search} size={16} />
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            data-testid="contacts-search"
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>
      )}

      {contacts.length === 0 && !isFormOpen ? (
        <EmptyState
          icon={Users}
          title={t.emptyTitle}
          description={t.emptyDescription}
          lang={language}
          action={{ label: t.addContact, onClick: handleStartCreate, icon: Plus }}
        />
      ) : contacts.length > 0 && sortedContacts.length === 0 ? (
        <EmptyState icon={Search} title={t.noMatches} lang={language} compact />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {sortedContacts.map((contact) => {
            const linkedApplication = contact.linkedApplicationId
              ? applications.find((application) => application.id === contact.linkedApplicationId)
              : undefined;
            const followUpStatus = getContactFollowUpStatus(contact, now);
            const isExpanded = expandedIds.has(contact.id);
            const linkedInUrl = resolveSafeLinkedInUrl(contact.linkedin);
            const phoneHref = `tel:${contact.phone.replace(/[^\d+]/g, '')}`;

            return (
              <article
                key={contact.id}
                data-testid={`contact-card-${contact.id}`}
                className={`${CARD_SURFACE_CLASS} flex flex-col gap-3 p-4 sm:p-5`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-card-title font-semibold text-ink-primary dark:text-gray-100">
                        {contact.name}
                      </h3>
                      <span className={NEUTRAL_BADGE_CLASS}>
                        {getRelationshipLabel(contact.relationship, t)}
                      </span>
                    </div>
                    {(contact.role || contact.company) && (
                      <p className="mt-1 text-sm text-ink-secondary dark:text-gray-300">
                        {[contact.role, contact.company].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(contact)}
                      className={SECONDARY_BUTTON_CLASS}
                    >
                      <AppIcon icon={Pencil} size={14} />
                      <span>{t.editContact}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(contact)}
                      className={DANGER_BUTTON_CLASS}
                    >
                      <AppIcon icon={Trash2} size={14} />
                      <span>{t.delete}</span>
                    </button>
                  </div>
                </div>

                {(contact.email || contact.phone || linkedInUrl) && (
                  <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    {contact.email && (
                      <li>
                        <a href={`mailto:${contact.email}`} className={LINK_CLASS}>
                          <AppIcon icon={Mail} size={14} />
                          <span>{contact.email}</span>
                        </a>
                      </li>
                    )}
                    {contact.phone && (
                      <li>
                        <a href={phoneHref} className={LINK_CLASS}>
                          <AppIcon icon={Phone} size={14} />
                          <span>{contact.phone}</span>
                        </a>
                      </li>
                    )}
                    {linkedInUrl && (
                      <li>
                        <a
                          href={linkedInUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={LINK_CLASS}
                        >
                          <AppIcon icon={ExternalLink} size={14} />
                          <span>{t.linkedin}</span>
                        </a>
                      </li>
                    )}
                  </ul>
                )}

                {linkedApplication && (
                  <p className="text-sm text-ink-secondary dark:text-gray-300">
                    <span className="font-medium text-ink-primary dark:text-gray-100">
                      {t.linkedApplication}:
                    </span>{' '}
                    {linkedApplication.companyName} — {linkedApplication.roleTitle}
                  </p>
                )}

                {contact.notes && (
                  <p className="whitespace-pre-line text-sm text-ink-secondary dark:text-gray-300">
                    {contact.notes}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {followUpStatus.state === 'overdue' && (
                    <span
                      data-testid="contact-followup-badge"
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-status-danger-subtle px-2 py-0.5 font-medium text-status-danger dark:border-rose-900/60"
                    >
                      <AppIcon icon={Clock} size={12} />
                      {t.followUpOverdue.replace('{days}', String(followUpStatus.days ?? 0))}
                    </span>
                  )}
                  {followUpStatus.state === 'today' && (
                    <span
                      data-testid="contact-followup-badge"
                      className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-status-warning-subtle px-2 py-0.5 font-medium text-status-warning dark:border-amber-900/60"
                    >
                      <AppIcon icon={CalendarClock} size={12} />
                      {t.followUpToday}
                    </span>
                  )}
                  {followUpStatus.state === 'upcoming' && (
                    <span
                      data-testid="contact-followup-badge"
                      className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-status-info-subtle px-2 py-0.5 font-medium text-status-info dark:border-sky-900/60"
                    >
                      <AppIcon icon={CalendarClock} size={12} />
                      {t.nextFollowUpDate}
                      {': '}
                      {formatDisplayDate(contact.nextFollowUpDate, language)}
                    </span>
                  )}
                  {followUpStatus.state === 'none' && (
                    <span
                      data-testid="contact-followup-badge"
                      className="inline-flex items-center gap-1 text-ink-muted dark:text-gray-400"
                    >
                      <AppIcon icon={CalendarClock} size={12} />
                      {t.noFollowUp}
                    </span>
                  )}

                  <span className={NEUTRAL_BADGE_CLASS}>
                    <AppIcon icon={MessageSquare} size={12} />
                    {t.interactionsCount.replace('{count}', String(contact.interactions.length))}
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleExpanded(contact.id)}
                    aria-expanded={isExpanded}
                    className={SECONDARY_BUTTON_CLASS}
                  >
                    <AppIcon icon={History} size={14} />
                    <span>{t.interactionsTitle}</span>
                  </button>
                </div>

                {isExpanded && (
                  <ContactInteractionsPanel
                    contact={contact}
                    language={language}
                    t={t}
                    onAddInteraction={handleAddInteraction}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
