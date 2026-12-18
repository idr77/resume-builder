import React, { useState, useEffect, useRef } from 'react';
import { Sparkles } from 'lucide-react';
import { buildChatContextBadge, buildWidgetSuggestions } from './widget/chatSuggestions';
import type { ResumeData } from '../../types/resume';
import type { JobApplication } from '../../types/tracker';
import type { OptimizationResult } from '../../utils/atsOptimizer';
import {
  AI_ECO_MODE_CHANGED_EVENT,
  ECO_MODE_HISTORY_LIMIT,
  getAiEcoMode,
  restoreClearedChatMessages,
  sendAiChatMessage,
  setAiEcoMode,
  toChatMessageAttachment,
  type ChatMessage,
} from '../../utils/aiChatService';
import {
  applyApplicationActionPatch,
  applyResumeActionPatch,
  getAiChatMode,
  parseChatActionResponse,
  setAiChatMode,
  type AiChatMode,
  type AppliedActionSummaryItem,
  type ChatActionResultMeta,
} from '../../utils/aiChatActionService';
import {
  getLlmApiKey,
  getLlmModel,
  getSelectedLlmProvider,
  setLlmApiKey,
  setLlmModel,
  setSelectedLlmProvider,
  LLM_SETTINGS_CHANGED_EVENT,
  type LlmProviderId,
} from '../../utils/llmApiService';
import { AppIcon } from '../Common/AppIcon';
import { BillingApiError } from '../../types/billing';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import { apiService } from '../../utils/apiService';
import { UNDO_TOAST_DURATION_MS } from '../../utils/toastQueue';
import { useAnimatedPresence } from '../../utils/useAnimatedPresence';
import { createTimestampId } from '../../utils/idHelpers';
import type { UiMode } from '../../utils/uiMode';
import { ChatToolbar } from './widget/ChatToolbar';
import { ChatMessageList } from './widget/ChatMessageList';
import { ChatInputArea } from './widget/ChatInputArea';
import { useChatAttachments } from './widget/useChatAttachments';
interface Props {
  resumeData: ResumeData;
  selectedApplication?: JobApplication | null;
  atsResult?: OptimizationResult | null;
  onUpdateResumeData?: (nextResume: ResumeData) => void;
  onUpdateApplication?: (nextApp: JobApplication) => Promise<void> | void;
  onOpenSettings?: () => void;
  defaultOpen?: boolean;
  initialError?: string | null;
  uiMode?: UiMode;
}

const STORAGE_KEY = 'ats_ai_chat_session_history';
export default function AIChatWidget({
  resumeData,
  selectedApplication,
  atsResult,
  onUpdateResumeData,
  onUpdateApplication,
  onOpenSettings,
  defaultOpen = false,
  initialError = null,
  uiMode = 'advanced',
}: Props) {
  const isFr = resumeData.language !== 'en';
  const isSimpleMode = uiMode === 'simple';
  const { canUseFeature, canUseModel, openUpgradeModal } = useEntitlements();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse saved chat messages:', e);
    }
    return [];
  });
  const [inputMessage, setInputMessage] = useState('');
  const [lastUserPrompt, setLastUserPrompt] = useState('');
  const [loadingSessions, setLoadingSessions] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(initialError);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [llmProvider, setCurrentProvider] = useState<LlmProviderId>(() => getSelectedLlmProvider());
  const [apiKey, setApiKey] = useState<string>(() => getLlmApiKey(getSelectedLlmProvider()));
  const [currentModel, setCurrentModel] = useState<string>(() => getLlmModel(getSelectedLlmProvider()));
  const [ecoMode, setEcoMode] = useState<boolean>(() => getAiEcoMode());
  const [chatMode, setChatMode] = useState<AiChatMode>(() => getAiChatMode());
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [chatSessions, setChatSessions] = useState<Array<{ id: string; title: string; updatedAt: string }>>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const loading = Boolean(loadingSessions[activeSessionId ?? '__local__']);

  const { toasts, pushToast, dismissToast, isHosted } = useScopedToast();
  const {
    shouldRender: shouldRenderChatWindow,
    isClosing: isChatClosing,
  } = useAnimatedPresence(isOpen, 140);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const {
    pendingAttachments,
    setPendingAttachments,
    attaching,
    attachmentError,
    setAttachmentError,
    fileInputRef,
    handleFilesSelected,
    handleRemoveAttachment,
    handlePaste,
  } = useChatAttachments({
    isFr,
    language: resumeData.language,
    ecoMode,
    pushToast,
  });
  // Sync API Key, Provider, Model & Eco Mode from localStorage / events
  useEffect(() => {
    const syncSettings = () => {
      const selectedProvider = getSelectedLlmProvider();
      setCurrentProvider(selectedProvider);
      setApiKey(getLlmApiKey(selectedProvider));
      setCurrentModel(getLlmModel(selectedProvider));
      setEcoMode(getAiEcoMode());
    };
    window.addEventListener('storage', syncSettings);
    window.addEventListener('gemini_model_changed', syncSettings);
    window.addEventListener(LLM_SETTINGS_CHANGED_EVENT, syncSettings);
    window.addEventListener(AI_ECO_MODE_CHANGED_EVENT, syncSettings);
    return () => {
      window.removeEventListener('storage', syncSettings);
      window.removeEventListener('gemini_model_changed', syncSettings);
      window.removeEventListener(LLM_SETTINGS_CHANGED_EVENT, syncSettings);
      window.removeEventListener(AI_ECO_MODE_CHANGED_EVENT, syncSettings);
    };
  }, []);

  // Load persisted cloud chat sessions when authenticated
  useEffect(() => {
    if (!apiService.isLoggedIn()) return;
    let cancelled = false;
    apiService
      .listChatSessions()
      .then(async (sessions) => {
        if (cancelled) return;
        setChatSessions(sessions);
        if (sessions.length > 0) {
          const firstId = sessions[0].id;
          activeSessionIdRef.current = firstId;
          setActiveSessionId(firstId);
          const serverMsgs = await apiService.getChatMessages(firstId);
          if (!cancelled && activeSessionIdRef.current === firstId && serverMsgs.length > 0) {
            setMessages(
              serverMsgs.map((m) => ({
                id: m.id,
                role: m.role === 'assistant' ? 'assistant' : 'user',
                content: m.content,
                timestamp: m.createdAt,
              }))
            );
          }
        }
      })
      .catch((err) => {
        console.warn('Could not load cloud chat sessions:', err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectSession = async (sessionId: string) => {
    activeSessionIdRef.current = sessionId;
    setActiveSessionId(sessionId);
    setError(null);
    setConfirmClear(false);
    try {
      const serverMsgs = await apiService.getChatMessages(sessionId);
      if (activeSessionIdRef.current !== sessionId) return;
      setMessages(
        serverMsgs.map((m) => ({
          id: m.id,
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
          timestamp: m.createdAt,
        }))
      );
    } catch (err) {
      console.warn('Could not load session messages:', err);
    }
  };

  const handleNewChatSession = async () => {
    activeSessionIdRef.current = null;
    setActiveSessionId(null);
    setError(null);
    setConfirmClear(false);
    setMessages([]);
    sessionStorage.removeItem(STORAGE_KEY);
    if (!apiService.isLoggedIn()) {
      return;
    }
    try {
      const created = await apiService.createChatSession();
      setChatSessions((prev) => [created, ...prev]);
      if (activeSessionIdRef.current === null) {
        activeSessionIdRef.current = created.id;
        setActiveSessionId(created.id);
      }
    } catch (err) {
      console.warn('Could not create new chat session:', err);
    }
  };

  // Save messages to sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch (e) {
      console.warn('Could not save chat messages to sessionStorage:', e);
    }
  }, [messages]);

  // Scroll to bottom when messages update or widget opens
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, loading]);

  // Auto-resize textarea for comfortable multi-line editing (Shift+Enter)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 144; // max-h-36 (~6-7 lines)
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [inputMessage, isOpen]);

  // Close chat drawer on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setIsOpen(false);
        setConfirmClear(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [isOpen]);

  const hasApiKey = Boolean(apiKey.trim()) || apiService.isLoggedIn();

  const handleSendMessage = async (customPrompt?: string) => {
    const attachmentsToSend = customPrompt ? [] : pendingAttachments;
    const rawText = (customPrompt || inputMessage).trim();
    if ((!rawText && attachmentsToSend.length === 0) || loading || attaching) return;

    const textToSend =
      rawText ||
      (isFr
        ? 'Analyse la pièce jointe par rapport à mon CV.'
        : 'Analyze the attached file against my resume.');

    if (!hasApiKey) {
      setShowKeyInput(true);
      setError('missing_api_key');
      return;
    }

    setLastUserPrompt(textToSend);

    const messageAttachments =
      attachmentsToSend.length > 0
        ? attachmentsToSend.map(toChatMessageAttachment)
        : undefined;

    const userMsg: ChatMessage = {
      id: createTimestampId('user'),
      role: 'user',
      content: textToSend,
      timestamp: new Date().toISOString(),
      ...(messageAttachments ? { attachments: messageAttachments } : {}),
    };

    const historyBeforeSend = messages;
    const newHistory = [...historyBeforeSend, userMsg];
    setMessages(newHistory);
    setInputMessage('');
    if (!customPrompt) {
      setPendingAttachments([]);
      setAttachmentError(null);
    }
    setError(null);
    setConfirmClear(false);

    const isCloud = apiService.isLoggedIn();
    let targetSessionId = activeSessionIdRef.current;

    if (isCloud && !targetSessionId) {
      try {
        const created = await apiService.createChatSession();
        targetSessionId = created.id;
        setChatSessions((prev) => [created, ...prev]);
        if (activeSessionIdRef.current === null) {
          activeSessionIdRef.current = targetSessionId;
          setActiveSessionId(targetSessionId);
        }
      } catch (createErr) {
        console.warn('Could not create chat session before sending:', createErr);
      }
    }

    const targetKey = targetSessionId ?? '__local__';
    setLoadingSessions((prev) => ({ ...prev, [targetKey]: true }));

    try {
      if (isCloud && targetSessionId) {
        try {
          await apiService.appendChatMessage(targetSessionId, 'user', textToSend);
        } catch (syncErr) {
          console.warn('Could not persist user chat message to cloud:', syncErr);
        }
      }

      const isActionMode = chatMode === 'action';
      const reply = await sendAiChatMessage({
        resumeData,
        application: selectedApplication,
        atsResult,
        history: historyBeforeSend,
        userMessage: textToSend,
        attachments: attachmentsToSend,
        apiKey: apiKey.trim(),
        model: currentModel,
        provider: llmProvider,
        isCloudConnected: isCloud,
        ecoMode,
        actionMode: isActionMode,
      });

      let displayReply = reply;
      let actionMeta: ChatActionResultMeta | undefined;

      if (isActionMode) {
        const plan = parseChatActionResponse(reply);
        displayReply = plan.reply || reply;

        const changes: AppliedActionSummaryItem[] = [];
        let resumeSnapshotBefore: ResumeData | undefined;
        let resumeSnapshotAfter: ResumeData | undefined;
        let applicationSnapshotBefore: JobApplication | null | undefined;
        let applicationSnapshotAfter: JobApplication | null | undefined;

        if (plan.resumePatch && onUpdateResumeData) {
          const { nextResume, changes: resumeChanges } = applyResumeActionPatch(
            resumeData,
            plan.resumePatch,
            resumeData.language
          );
          if (resumeChanges.length > 0) {
            resumeSnapshotBefore = resumeData;
            resumeSnapshotAfter = nextResume;
            onUpdateResumeData(nextResume);
            changes.push(...resumeChanges);
          }
        }

        if (plan.applicationPatch && selectedApplication && onUpdateApplication) {
          const { nextApplication, changes: appChanges } = applyApplicationActionPatch(
            selectedApplication,
            plan.applicationPatch,
            resumeData.language
          );
          if (appChanges.length > 0) {
            applicationSnapshotBefore = selectedApplication;
            applicationSnapshotAfter = nextApplication;
            await onUpdateApplication(nextApplication);
            changes.push(...appChanges);
          }
        }

        if (changes.length > 0) {
          actionMeta = {
            applied: true,
            undone: false,
            changes,
            resumeSnapshotBefore,
            resumeSnapshotAfter,
            applicationSnapshotBefore,
            applicationSnapshotAfter,
          };

          const msgId = createTimestampId('assistant');
          pushToast({
            variant: 'success',
            message: isFr
              ? `${changes.length} modification(s) appliquée(s) par l'IA`
              : `${changes.length} update(s) applied by AI`,
            description: changes.map((c) => c.label).slice(0, 2).join(' · '),
            durationMs: UNDO_TOAST_DURATION_MS,
            onUndo: () => {
              if (resumeSnapshotBefore && onUpdateResumeData) {
                onUpdateResumeData(resumeSnapshotBefore);
              }
              if (applicationSnapshotBefore && onUpdateApplication) {
                void onUpdateApplication(applicationSnapshotBefore);
              }
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === msgId && m.actionMeta
                    ? { ...m, actionMeta: { ...m.actionMeta, undone: true } }
                    : m
                )
              );
            },
          });

          const assistantMsg: ChatMessage = {
            id: msgId,
            role: 'assistant',
            content: displayReply,
            timestamp: new Date().toISOString(),
            actionMeta,
          };

          if (activeSessionIdRef.current === targetSessionId) {
            setMessages([...newHistory, assistantMsg]);
          }

          if (isCloud && targetSessionId) {
            try {
              await apiService.appendChatMessage(targetSessionId, 'assistant', displayReply);
              const refreshed = await apiService.listChatSessions();
              setChatSessions(refreshed);
            } catch (syncErr) {
              console.warn('Could not persist assistant chat message to cloud:', syncErr);
            }
          }
          return;
        }
      }

      const assistantMsg: ChatMessage = {
        id: createTimestampId('assistant'),
        role: 'assistant',
        content: displayReply,
        timestamp: new Date().toISOString(),
        ...(actionMeta ? { actionMeta } : {}),
      };

      if (activeSessionIdRef.current === targetSessionId) {
        setMessages([...newHistory, assistantMsg]);
      }

      if (isCloud && targetSessionId) {
        try {
          await apiService.appendChatMessage(targetSessionId, 'assistant', displayReply);
          const refreshed = await apiService.listChatSessions();
          setChatSessions(refreshed);
        } catch (syncErr) {
          console.warn('Could not persist assistant chat message to cloud:', syncErr);
        }
      }
    } catch (err: unknown) {
      if (err instanceof BillingApiError) {
        openUpgradeModal(
          err.code === 'FEATURE_REQUIRES_PRO' ? 'chat_multimodal' : null,
          err.message
        );
      }
      if (activeSessionIdRef.current === targetSessionId) {
        setError(
          (err instanceof Error ? err.message : null) ||
            (isFr
              ? "Une erreur est survenue lors de l'appel IA."
              : 'An error occurred while calling the AI.')
        );
      }
    } finally {
      setLoadingSessions((prev) => {
        const next = { ...prev };
        delete next[targetKey];
        return next;
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleClearHistory = () => {
    const previousMessages = messages;
    setMessages([]);
    setError(null);
    setConfirmClear(false);
    sessionStorage.removeItem(STORAGE_KEY);

    if (previousMessages.length > 0) {
      pushToast({
        variant: 'warning',
        message: isFr ? 'Conversation effacée' : 'Conversation cleared',
        description: isFr
          ? `${previousMessages.length} message(s) supprimé(s).`
          : `${previousMessages.length} message(s) removed.`,
        durationMs: UNDO_TOAST_DURATION_MS,
        onUndo: () => {
          setMessages((prev) => {
            const restored = restoreClearedChatMessages(prev, previousMessages);
            try {
              sessionStorage.setItem(STORAGE_KEY, JSON.stringify(restored));
            } catch (e) {
              console.warn('Could not restore chat messages to sessionStorage:', e);
            }
            return restored;
          });
          setIsOpen(true);
        },
      });
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      pushToast({
        variant: 'success',
        message: isFr ? 'Réponse copiée dans le presse-papiers' : 'Reply copied to clipboard',
      });
    } catch {
      pushToast({
        variant: 'error',
        message: isFr ? 'Impossible de copier la réponse.' : 'Could not copy reply.',
      });
    }
  };

  const handleToggleEcoMode = () => {
    const next = !ecoMode;
    setEcoMode(next);
    setAiEcoMode(next);
    pushToast({
      variant: 'info',
      message: next
        ? isFr
          ? `Mode Éco activé (${ECO_MODE_HISTORY_LIMIT} derniers messages + résumés)`
          : `Eco Mode enabled (last ${ECO_MODE_HISTORY_LIMIT} messages + summaries)`
        : isFr
          ? 'Mode Éco désactivé (historique étendu)'
          : 'Eco Mode disabled (extended history)',
    });
  };

  const handleToggleChatMode = (nextMode: AiChatMode) => {
    if (nextMode === chatMode) return;
    setChatMode(nextMode);
    setAiChatMode(nextMode);
  };

  const handleToggleActionUndo = (msgId: string) => {
    const target = messages.find((m) => m.id === msgId);
    const meta = target?.actionMeta;
    if (!meta) return;

    const shouldUndo = !meta.undone;
    if (shouldUndo) {
      if (meta.resumeSnapshotBefore && onUpdateResumeData) {
        onUpdateResumeData(meta.resumeSnapshotBefore);
      }
      if (meta.applicationSnapshotBefore && onUpdateApplication) {
        void onUpdateApplication(meta.applicationSnapshotBefore);
      }
      pushToast({
        variant: 'info',
        message: isFr ? 'Modifications annulées' : 'Updates undone',
      });
    } else {
      if (meta.resumeSnapshotAfter && onUpdateResumeData) {
        onUpdateResumeData(meta.resumeSnapshotAfter);
      }
      if (meta.applicationSnapshotAfter && onUpdateApplication) {
        void onUpdateApplication(meta.applicationSnapshotAfter);
      }
      pushToast({
        variant: 'success',
        message: isFr ? 'Modifications réappliquées' : 'Updates reapplied',
      });
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.actionMeta
          ? { ...m, actionMeta: { ...m.actionMeta, undone: shouldUndo } }
          : m
      )
    );
  };

  const handleSaveInlineApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyDraft.trim()) return;
    setLlmApiKey(llmProvider, keyDraft.trim());
    setApiKey(keyDraft.trim());
    setShowKeyInput(false);
    setKeyDraft('');
    setError(null);
    pushToast({
      variant: 'success',
      message: isFr ? "Clé API enregistrée" : 'API key saved',
    });
  };

  const suggestions = buildWidgetSuggestions(chatMode, isFr, selectedApplication);
  const contextBadge = buildChatContextBadge(isFr, selectedApplication, resumeData);

  const handleProviderChange = (nextProvider: LlmProviderId) => {
    setSelectedLlmProvider(nextProvider);
    setCurrentProvider(nextProvider);
    setApiKey(getLlmApiKey(nextProvider));
    setCurrentModel(getLlmModel(nextProvider));
  };

  const handleModelChange = (nextModel: string) => {
    setCurrentModel(nextModel);
    setLlmModel(llmProvider, nextModel);
  };

  return (
    <>
      {/* Floating Action Button */}
      <div className="fixed bottom-16 right-4 lg:bottom-6 lg:right-6 z-40 flex items-center">
        {!isOpen && !shouldRenderChatWindow && (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            data-testid="ai-chat-fab"
            className="btn-press anim-section-enter group relative flex items-center gap-2 bg-accent hover:bg-accent-hover text-accent-foreground pl-3.5 pr-4 py-2.5 rounded-full shadow-[var(--shadow-popover)] ring-1 ring-black/5 dark:ring-white/10 hover:-translate-y-0.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-950"
            title={isFr ? "Ouvrir l'assistant IA Carrière" : 'Open Career AI Assistant'}
            aria-label={isFr ? 'Assistant IA Carrière' : 'Career AI Assistant'}
          >
            <div className="relative flex items-center justify-center">
              <AppIcon icon={Sparkles} size={17} />
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-accent"
              />
            </div>
            <span className="text-xs font-semibold tracking-tight hidden sm:inline">
              {isFr ? 'Assistant IA' : 'AI Assistant'}
            </span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/18 text-white">
              {selectedApplication ? (isFr ? 'Candidature' : 'Job') : 'CV'}
            </span>
          </button>
        )}
      </div>

      {shouldRenderChatWindow && (
        <div
          role="dialog"
          aria-label={isFr ? 'Assistant IA Carrière' : 'Career AI Assistant'}
          data-testid="ai-chat-window"
          data-chat-state={isChatClosing ? 'closing' : 'open'}
          className={`fixed bottom-16 right-3 sm:right-6 lg:bottom-6 z-40 w-[calc(100vw-24px)] sm:w-[420px] md:w-[460px] h-[540px] max-h-[82vh] flex flex-col rounded-[var(--radius-modal)] shadow-[var(--shadow-modal)] border border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900 text-ink-primary dark:text-gray-100 overflow-hidden origin-bottom-right ${
            isChatClosing ? 'anim-modal-out pointer-events-none' : 'anim-modal-in'
          }`}
        >
          <ChatToolbar
            isFr={isFr}
            hasApiKey={hasApiKey}
            isSimpleMode={isSimpleMode}
            contextBadge={contextBadge}
            messagesCount={messages.length}
            confirmClear={confirmClear}
            onRequestClear={() => setConfirmClear(true)}
            onCancelClear={() => setConfirmClear(false)}
            onClearHistory={handleClearHistory}
            onOpenSettings={onOpenSettings}
            onToggleKeyInput={() => setShowKeyInput((prev) => !prev)}
            onClose={() => {
              setIsOpen(false);
              setConfirmClear(false);
            }}
            chatMode={chatMode}
            onToggleChatMode={handleToggleChatMode}
            isLoggedIn={apiService.isLoggedIn()}
            chatSessions={chatSessions}
            activeSessionId={activeSessionId}
            onSelectSession={handleSelectSession}
            onNewChatSession={handleNewChatSession}
            showKeyInput={showKeyInput}
            llmProvider={llmProvider}
            keyDraft={keyDraft}
            onKeyDraftChange={setKeyDraft}
            onSaveInlineApiKey={handleSaveInlineApiKey}
            suggestions={suggestions}
            loading={loading}
            onSendPrompt={handleSendMessage}
          />

          <ChatMessageList
            isFr={isFr}
            language={resumeData.language}
            messages={messages}
            copiedId={copiedId}
            onCopyMessage={handleCopyMessage}
            onToggleActionUndo={handleToggleActionUndo}
            loading={loading}
            chatMode={chatMode}
            error={error}
            lastUserPrompt={lastUserPrompt}
            hasApiKey={hasApiKey}
            suggestions={suggestions}
            onSendPrompt={handleSendMessage}
            onOpenSettings={onOpenSettings}
            onShowKeyInput={() => setShowKeyInput(true)}
            onDismissError={() => setError(null)}
            messagesEndRef={messagesEndRef}
          />

          <ChatInputArea
            isFr={isFr}
            isSimpleMode={isSimpleMode}
            language={resumeData.language}
            attachmentError={attachmentError}
            onDismissAttachmentError={() => setAttachmentError(null)}
            pendingAttachments={pendingAttachments}
            attaching={attaching}
            onRemoveAttachment={handleRemoveAttachment}
            fileInputRef={fileInputRef}
            onFilesSelected={handleFilesSelected}
            canAttachDocuments={canUseFeature('chat_multimodal')}
            onRequestAttachUpgrade={() => openUpgradeModal('chat_multimodal')}
            textareaRef={textareaRef}
            inputMessage={inputMessage}
            onInputMessageChange={setInputMessage}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            chatMode={chatMode}
            loading={loading}
            onSend={() => handleSendMessage()}
            ecoMode={ecoMode}
            onToggleEcoMode={handleToggleEcoMode}
            llmProvider={llmProvider}
            onProviderChange={handleProviderChange}
            currentModel={currentModel}
            onModelChange={handleModelChange}
            canUseModel={canUseModel}
            onRequestAdvancedModelsUpgrade={() => openUpgradeModal('advanced_ai_models')}
          />
        </div>
      )}
      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={resumeData.language} />}
    </>
  );
}
