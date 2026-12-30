import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import {
  Calendar,
  CloudOff,
  Copy,
  Info,
  Link2,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { JobApplication } from '../../types/tracker';
import type { ResumeData } from '../../types/resume';
import type { ToastInput } from '../../utils/toastQueue';
import { getTranslation } from '../../i18n/translations';
import {
  MESSAGE_TEMPLATE_CATEGORIES,
  buildMessageContextFromApplication,
  buildMessageFromTemplate,
  createCustomMessageTemplate,
  deleteMessageTemplate,
  findLinkedContactForApplication,
  formatMessageForClipboard,
  getMessageCategoryLabel,
  loadMessageTemplates,
  resetMessageTemplates,
  saveMessageTemplates,
  selectRelevantInterviewStep,
  upsertMessageTemplate,
  type MessageContactOption,
  type MessageTemplate,
  type MessageTemplateCategory,
} from '../../utils/messageLibrary';
import {
  TOOLKIT_SYNCED_EVENT,
  pushMessageTemplatesToCloud,
} from '../../utils/toolkitSync';
import { apiService } from '../../utils/apiService';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import { AppIcon } from '../Common/AppIcon';
import { EmptyState } from '../Common/EmptyState';
import {
  MODAL_INPUT_CLASS,
  MODAL_LABEL_CLASS,
  MODAL_PRIMARY_BTN_CLASS,
  MODAL_SECONDARY_BTN_CLASS,
  MODAL_TEXTAREA_CLASS,
} from '../Common/Modal';

interface Props {
  applications: JobApplication[];
  activeResumeData: ResumeData;
  language: 'en' | 'fr';
  contacts?: MessageContactOption[];
  pushToast?: (input: ToastInput) => string;
}

interface LocalNotice {
  message: string;
  variant: 'success' | 'error' | 'info';
}

const CARD_SURFACE_CLASS =
  'bg-surface-card dark:bg-gray-900 border border-border-subtle dark:border-gray-800 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)]';

const SECONDARY_BUTTON_CLASS =
  'btn-press inline-flex items-center gap-1.5 text-xs bg-surface-card dark:bg-gray-850 text-ink-secondary dark:text-gray-200 border border-border-default dark:border-gray-700 px-3 py-1.5 rounded-[var(--radius-control)] hover:bg-surface-subtle dark:hover:bg-gray-800 hover:text-ink-primary dark:hover:text-white font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';

const DANGER_BUTTON_CLASS =
  'btn-press inline-flex items-center gap-1.5 text-xs bg-surface-card dark:bg-gray-850 text-status-danger border border-status-danger/30 dark:border-rose-500/40 px-3 py-1.5 rounded-[var(--radius-control)] hover:bg-status-danger-subtle dark:hover:bg-rose-950/40 font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-status-danger';

const SELECT_CLASS =
  'w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 border border-border-default dark:border-gray-700 rounded-[var(--radius-control)] focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition-colors duration-[var(--duration-fast)] cursor-pointer';

const BADGE_CLASS =
  'inline-flex items-center rounded-full bg-surface-subtle px-2 py-0.5 text-caption font-medium text-ink-secondary dark:bg-gray-800 dark:text-gray-300';

const DEFAULT_BADGE_CLASS =
  'inline-flex items-center rounded-full bg-accent-subtle px-2 py-0.5 text-caption font-medium text-accent dark:bg-indigo-950/60 dark:text-indigo-300';

const CUSTOM_BADGE_CLASS =
  'inline-flex items-center rounded-full bg-status-info-subtle px-2 py-0.5 text-caption font-medium text-status-info';

/**
 * Les constantes partagées n'incluent pas la catégorie `custom` : on la complète
 * localement pour proposer les 6 catégories dans le sélecteur d'édition.
 */
const CATEGORY_OPTIONS: MessageTemplateCategory[] = [
  ...MESSAGE_TEMPLATE_CATEGORIES,
  ...(MESSAGE_TEMPLATE_CATEGORIES.includes('custom')
    ? []
    : (['custom'] as MessageTemplateCategory[])),
];

/**
 * Vue « Messages » du tracker (US-F55) : bibliothèque de modèles de messages
 * professionnels bilingues, personnalisables par candidature et contact,
 * copiables dans le presse-papiers et éditables/créables/supprimables avec
 * persistance locale (`localStorage`).
 */
export default function MessageLibraryView({
  applications,
  activeResumeData,
  language,
  contacts,
  pushToast,
}: Props) {
  const t = getTranslation(language).messageLibrary;
  const toolkitSyncT = getTranslation(language).toolkitSync;
  const { freemiumEnabled, canUseFeature, openUpgradeModal } = useEntitlements();
  const isToolkitSyncLocked =
    freemiumEnabled && !canUseFeature('toolkit_cloud_sync') && apiService.isLoggedIn();
  const baseId = useId();

  const [templates, setTemplates] = useState<MessageTemplate[]>(() =>
    loadMessageTemplates(language)
  );
  const [selectedId, setSelectedId] = useState<string>(() => templates[0]?.id ?? '');
  const [loadedLanguage, setLoadedLanguage] = useState<'en' | 'fr'>(language);
  const [selectedAppId, setSelectedAppId] = useState<string>(
    () => applications[0]?.id ?? ''
  );
  const [selectedContactId, setSelectedContactId] = useState<string>(() => {
    const initialApp = applications[0] ?? null;
    return findLinkedContactForApplication(initialApp, contacts)?.id ?? '';
  });
  const [isContactAutoLinked, setIsContactAutoLinked] = useState<boolean>(() => {
    const initialApp = applications[0] ?? null;
    return Boolean(findLinkedContactForApplication(initialApp, contacts));
  });
  const [selectedStepId, setSelectedStepId] = useState<string>(() => {
    const initialApp = applications[0] ?? null;
    return selectRelevantInterviewStep(initialApp)?.id ?? '';
  });
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [draft, setDraft] = useState<MessageTemplate | null>(null);
  const [formError, setFormError] = useState('');
  const [localNotice, setLocalNotice] = useState<LocalNotice | null>(null);

  if (loadedLanguage !== language) {
    const nextTemplates = loadMessageTemplates(language);
    setLoadedLanguage(language);
    setTemplates(nextTemplates);
    setSelectedId((prev) =>
      nextTemplates.some((item) => item.id === prev)
        ? prev
        : nextTemplates[0]?.id ?? ''
    );
    setIsFormOpen(false);
    setDraft(null);
    setFormError('');
  }

  useEffect(() => {
    const handleSynced = () => {
      const nextTemplates = loadMessageTemplates(language);
      setTemplates(nextTemplates);
      setSelectedId((prev) =>
        nextTemplates.some((item) => item.id === prev)
          ? prev
          : nextTemplates[0]?.id ?? ''
      );
    };
    window.addEventListener(TOOLKIT_SYNCED_EVENT, handleSynced);
    return () => window.removeEventListener(TOOLKIT_SYNCED_EVENT, handleSynced);
  }, [language]);

  const selectedTemplate = useMemo(
    () => templates.find((item) => item.id === selectedId) ?? templates[0] ?? null,
    [templates, selectedId]
  );
  const activeTemplateId = selectedTemplate?.id ?? '';
  const selectedApplication =
    applications.find((application) => application.id === selectedAppId) ?? null;
  const selectedContact =
    contacts?.find((contact) => contact.id === selectedContactId) ?? null;
  const selectedStep =
    selectedApplication?.interviewSteps.find((step) => step.id === selectedStepId) ??
    null;

  const builtMessage = useMemo(() => {
    if (!selectedTemplate) return null;
    const context = buildMessageContextFromApplication(
      selectedApplication,
      activeResumeData,
      language,
      {
        contactName: selectedContact?.name,
        contactRole: selectedContact?.role,
        interviewStep: selectedStep,
      }
    );
    return buildMessageFromTemplate(selectedTemplate, context);
  }, [
    selectedTemplate,
    selectedApplication,
    activeResumeData,
    language,
    selectedContact,
    selectedStep,
  ]);

  const notify = (message: string, variant: LocalNotice['variant'] = 'success') => {
    if (pushToast) {
      pushToast({ message, variant });
      return;
    }
    setLocalNotice({ message, variant });
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setDraft(null);
    setFormError('');
  };

  const handleApplicationChange = (nextAppId: string) => {
    setSelectedAppId(nextAppId);
    const nextApp =
      applications.find((application) => application.id === nextAppId) ?? null;
    const linkedContact = findLinkedContactForApplication(nextApp, contacts);
    setSelectedContactId(linkedContact?.id ?? '');
    setIsContactAutoLinked(Boolean(linkedContact));
    setSelectedStepId(selectRelevantInterviewStep(nextApp)?.id ?? '');
  };

  const handleContactChange = (nextContactId: string) => {
    setSelectedContactId(nextContactId);
    setIsContactAutoLinked(false);
  };

  const handleSelectTemplate = (templateId: string) => {
    setSelectedId(templateId);
    setLocalNotice(null);
    if (isFormOpen) closeForm();
  };

  const handleNewTemplate = () => {
    setDraft(createCustomMessageTemplate());
    setFormError('');
    setLocalNotice(null);
    setIsFormOpen(true);
  };

  const handleEditTemplate = () => {
    if (!selectedTemplate) return;
    setDraft({ ...selectedTemplate });
    setFormError('');
    setLocalNotice(null);
    setIsFormOpen(true);
  };

  const handleDraftChange = (patch: Partial<MessageTemplate>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    if (!draft.name.trim() || !draft.body.trim()) {
      setFormError(t.requiredNameBody);
      return;
    }

    const templateToSave: MessageTemplate = {
      ...draft,
      name: draft.name.trim(),
      subject: draft.subject.trim(),
      updatedAt: new Date().toISOString(),
    };
    const nextTemplates = upsertMessageTemplate(language, templateToSave);
    setTemplates(nextTemplates);
    pushMessageTemplatesToCloud(language, nextTemplates);
    setSelectedId(templateToSave.id);
    closeForm();
    notify(t.savedToast, 'success');
  };

  const handleDeleteTemplate = () => {
    if (!selectedTemplate) return;
    const target = selectedTemplate;
    const snapshot = templates.map((item) => ({ ...item }));
    const nextTemplates = deleteMessageTemplate(language, target.id);
    setTemplates(nextTemplates);
    pushMessageTemplatesToCloud(language, nextTemplates);
    setSelectedId(
      nextTemplates.some((item) => item.id === selectedId)
        ? selectedId
        : nextTemplates[0]?.id ?? ''
    );
    if (isFormOpen) closeForm();
    setLocalNotice(null);

    if (pushToast) {
      pushToast({
        message: t.deletedToast,
        variant: 'success',
        undoLabel: t.undo,
        onUndo: () => {
          saveMessageTemplates(language, snapshot);
          const restored = loadMessageTemplates(language);
          setTemplates(restored);
          pushMessageTemplatesToCloud(language, restored);
          setSelectedId(target.id);
        },
      });
    } else {
      setLocalNotice({ message: t.deletedToast, variant: 'success' });
    }
  };

  const handleResetDefaults = () => {
    resetMessageTemplates(language);
    const nextTemplates = loadMessageTemplates(language);
    setTemplates(nextTemplates);
    pushMessageTemplatesToCloud(language, nextTemplates);
    setSelectedId((prev) =>
      nextTemplates.some((item) => item.id === prev)
        ? prev
        : nextTemplates[0]?.id ?? ''
    );
    closeForm();
    setLocalNotice(null);
    notify(t.resetDone, 'success');
  };

  const handleCopy = async () => {
    if (!builtMessage) return;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(formatMessageForClipboard(builtMessage));
      notify(t.copied, 'success');
    } catch {
      notify(t.copyError, 'error');
    }
  };

  const isEditingExisting = Boolean(draft && templates.some((item) => item.id === draft.id));

  return (
    <section data-testid="message-library" className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-page-title font-semibold tracking-tight text-ink-primary dark:text-gray-100">
            {t.title}
          </h2>
          <p className="max-w-3xl text-body text-ink-secondary dark:text-gray-300">
            {t.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className={SECONDARY_BUTTON_CLASS}
          >
            <AppIcon icon={RotateCcw} size={15} />
            <span>{t.resetDefaults}</span>
          </button>
          <button
            type="button"
            onClick={handleNewTemplate}
            className={MODAL_PRIMARY_BTN_CLASS}
          >
            <AppIcon icon={Plus} size={15} />
            <span>{t.newTemplate}</span>
          </button>
        </div>
      </header>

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

      {localNotice && (
        <div
          role={localNotice.variant === 'error' ? 'alert' : 'status'}
          className={
            localNotice.variant === 'error'
              ? 'rounded-[var(--radius-control)] border border-status-danger/30 bg-status-danger-subtle px-3 py-2 text-caption font-medium text-status-danger'
              : 'rounded-[var(--radius-control)] border border-status-success/30 bg-status-success-subtle px-3 py-2 text-caption font-medium text-status-success'
          }
        >
          {localNotice.message}
        </div>
      )}

      {templates.length === 0 && !isFormOpen ? (
        <EmptyState
          icon={Mail}
          lang={language}
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={{ label: t.newTemplate, icon: Plus, onClick: handleNewTemplate }}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
          <aside className={`${CARD_SURFACE_CLASS} space-y-3 p-4`}>
            <p className="text-caption font-medium uppercase tracking-wide text-ink-muted dark:text-gray-400">
              {t.templatesCount.replace('{count}', String(templates.length))}
            </p>
            {templates.length === 0 ? (
              <EmptyState
                compact
                icon={Mail}
                lang={language}
                title={t.emptyTitle}
                description={t.emptyDescription}
              />
            ) : (
              <div className="space-y-2">
                {templates.map((template) => {
                  const isActive = template.id === activeTemplateId;
                  return (
                    <button
                      key={template.id}
                      type="button"
                      aria-pressed={isActive}
                      data-testid={`message-template-${template.id}`}
                      onClick={() => handleSelectTemplate(template.id)}
                      className={`w-full rounded-[var(--radius-control)] border px-3 py-2.5 text-left transition-colors duration-[var(--duration-fast)] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer ${
                        isActive
                          ? 'border-accent bg-accent-subtle text-ink-primary dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-gray-100'
                          : 'border-border-subtle bg-surface-card text-ink-primary hover:bg-surface-subtle dark:border-gray-800 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800'
                      }`}
                    >
                      <span className="block truncate text-body font-medium">
                        {template.name}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className={BADGE_CLASS}>
                          {getMessageCategoryLabel(template.category, t)}
                        </span>
                        <span
                          className={
                            template.isDefault
                              ? DEFAULT_BADGE_CLASS
                              : CUSTOM_BADGE_CLASS
                          }
                        >
                          {template.isDefault ? t.defaultBadge : t.customBadge}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          <div className={`${CARD_SURFACE_CLASS} p-4 sm:p-5`}>
            {isFormOpen && draft ? (
              <form onSubmit={handleSave} noValidate className="space-y-4">
                <h3 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
                  {isEditingExisting ? t.edit : t.newTemplate}
                </h3>

                <div>
                  <label htmlFor={`${baseId}-name`} className={MODAL_LABEL_CLASS}>
                    {t.templateName}
                    <span aria-hidden="true" className="ml-0.5 text-status-danger">
                      *
                    </span>
                  </label>
                  <input
                    id={`${baseId}-name`}
                    type="text"
                    required
                    value={draft.name}
                    onChange={(event) =>
                      handleDraftChange({ name: event.target.value })
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-category`} className={MODAL_LABEL_CLASS}>
                    {t.category}
                  </label>
                  <select
                    id={`${baseId}-category`}
                    value={draft.category}
                    onChange={(event) =>
                      handleDraftChange({
                        category: event.target.value as MessageTemplateCategory,
                      })
                    }
                    className={SELECT_CLASS}
                  >
                    {CATEGORY_OPTIONS.map((category) => (
                      <option key={category} value={category}>
                        {getMessageCategoryLabel(category, t)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor={`${baseId}-subject`} className={MODAL_LABEL_CLASS}>
                    {t.subject}
                  </label>
                  <input
                    id={`${baseId}-subject`}
                    type="text"
                    value={draft.subject}
                    onChange={(event) =>
                      handleDraftChange({ subject: event.target.value })
                    }
                    className={MODAL_INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor={`${baseId}-body`} className={MODAL_LABEL_CLASS}>
                    {t.body}
                    <span aria-hidden="true" className="ml-0.5 text-status-danger">
                      *
                    </span>
                  </label>
                  <textarea
                    id={`${baseId}-body`}
                    rows={10}
                    required
                    value={draft.body}
                    onChange={(event) =>
                      handleDraftChange({ body: event.target.value })
                    }
                    className={MODAL_TEXTAREA_CLASS}
                  />
                </div>

                {formError && (
                  <p
                    role="alert"
                    className="text-caption font-medium text-status-danger"
                  >
                    {formError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeForm}
                    className={MODAL_SECONDARY_BTN_CLASS}
                  >
                    {t.cancel}
                  </button>
                  <button type="submit" className={MODAL_PRIMARY_BTN_CLASS}>
                    {t.save}
                  </button>
                </div>
              </form>
            ) : selectedTemplate && builtMessage ? (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`${baseId}-application`}
                      className={MODAL_LABEL_CLASS}
                    >
                      {t.applicationLabel}
                    </label>
                    <select
                      id={`${baseId}-application`}
                      value={selectedAppId}
                      onChange={(event) =>
                        handleApplicationChange(event.target.value)
                      }
                      className={SELECT_CLASS}
                    >
                      <option value="">{t.applicationNone}</option>
                      {applications.map((application) => (
                        <option key={application.id} value={application.id}>
                          {[application.companyName, application.roleTitle]
                            .filter(Boolean)
                            .join(' — ') || '—'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {contacts && contacts.length > 0 && (
                    <div>
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={`${baseId}-contact`}
                          className="block text-xs font-medium text-ink-secondary dark:text-gray-300"
                        >
                          {t.contactLabel}
                        </label>
                        {isContactAutoLinked && selectedContact && (
                          <span
                            data-testid="linked-contact-badge"
                            className={`${DEFAULT_BADGE_CLASS} gap-1`}
                          >
                            <AppIcon icon={Link2} size={11} />
                            <span>{t.linkedContactBadge}</span>
                          </span>
                        )}
                      </div>
                      <select
                        id={`${baseId}-contact`}
                        value={selectedContactId}
                        onChange={(event) =>
                          handleContactChange(event.target.value)
                        }
                        className={SELECT_CLASS}
                      >
                        <option value="">{t.contactNone}</option>
                        {contacts.map((contact) => (
                          <option key={contact.id} value={contact.id}>
                            {contact.role
                              ? `${contact.name} (${contact.role})`
                              : contact.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedApplication &&
                    selectedApplication.interviewSteps.length > 0 && (
                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`${baseId}-step`}
                          className={MODAL_LABEL_CLASS}
                        >
                          {t.interviewStepLabel}
                        </label>
                        <select
                          id={`${baseId}-step`}
                          value={selectedStepId}
                          onChange={(event) =>
                            setSelectedStepId(event.target.value)
                          }
                          className={SELECT_CLASS}
                        >
                          <option value="">{t.interviewStepNone}</option>
                          {selectedApplication.interviewSteps.map((step) => (
                            <option key={step.id} value={step.id}>
                              {[step.title, step.date]
                                .filter(Boolean)
                                .join(' — ') || '—'}
                            </option>
                          ))}
                        </select>
                        {selectedStep && (
                          <p className="mt-1 flex items-center gap-1 text-caption text-ink-muted dark:text-gray-400">
                            <AppIcon
                              icon={Calendar}
                              size={12}
                              className="shrink-0"
                            />
                            <span>{t.autoStepHint}</span>
                          </p>
                        )}
                      </div>
                    )}
                </div>

                <div className="rounded-[var(--radius-control)] border border-border-subtle bg-surface-subtle/60 p-4 dark:border-gray-800 dark:bg-gray-850/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-section-title font-semibold text-ink-primary dark:text-gray-100">
                      {t.previewTitle}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleEditTemplate}
                        className={SECONDARY_BUTTON_CLASS}
                      >
                        <AppIcon icon={Pencil} size={14} />
                        <span>{t.edit}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteTemplate}
                        className={DANGER_BUTTON_CLASS}
                      >
                        <AppIcon icon={Trash2} size={14} />
                        <span>{t.delete}</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 space-y-3">
                    <div>
                      <p className="text-caption font-medium uppercase tracking-wide text-ink-muted dark:text-gray-400">
                        {t.subject}
                      </p>
                      <p
                        data-testid="message-preview-subject"
                        className="mt-1 whitespace-pre-wrap text-body font-medium text-ink-primary dark:text-gray-100"
                      >
                        {builtMessage.subject}
                      </p>
                    </div>
                    <div>
                      <p className="text-caption font-medium uppercase tracking-wide text-ink-muted dark:text-gray-400">
                        {t.body}
                      </p>
                      <p
                        data-testid="message-preview-body"
                        className="mt-1 whitespace-pre-wrap text-body leading-relaxed text-ink-primary dark:text-gray-100"
                      >
                        {builtMessage.body}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="flex max-w-lg items-start gap-1.5 text-caption text-ink-muted dark:text-gray-400">
                      <AppIcon icon={Info} size={14} className="mt-0.5 shrink-0" />
                      <span>{t.generateHint}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopy();
                      }}
                      className={MODAL_PRIMARY_BTN_CLASS}
                    >
                      <AppIcon icon={Copy} size={15} />
                      <span>{t.copy}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={Mail}
                lang={language}
                title={t.emptyTitle}
                description={t.emptyDescription}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
