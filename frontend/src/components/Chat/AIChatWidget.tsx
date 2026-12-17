import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  X,
  Send,
  Trash2,
  Copy,
  Check,
  Key,
  Bot,
  AlertCircle,
  Briefcase,
  Target,
  Coins,
  Leaf,
  Paperclip,
  FileText,
  Wand2,
  Undo2,
  RotateCcw,
  MessageSquare,
} from 'lucide-react';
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
  AttachmentProcessingError,
  CHAT_ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS_PER_MESSAGE,
  formatFileSize,
  processChatAttachment,
  type ProcessedChatAttachment,
} from '../../utils/chatAttachmentService';
import {
  LLM_PROVIDER_IDS,
  LLM_SETTINGS_CHANGED_EVENT,
  getLlmApiKey,
  getLlmModel,
  getLlmProviderInfo,
  getSelectedLlmProvider,
  setLlmApiKey,
  setLlmModel,
  setSelectedLlmProvider,
  type LlmProviderId,
} from '../../utils/llmApiService';
import MarkdownRenderer from '../Common/MarkdownRenderer';
import { AppIcon } from '../Common/AppIcon';
import { BillingApiError } from '../../types/billing';
import { useEntitlements } from '../Billing/EntitlementsContext';
import { ProBadge } from '../Billing/ProBadge';
import { EmptyState } from '../Common/EmptyState';
import { ErrorState } from '../Common/ErrorState';
import { ToastContainer } from '../Common/Toast';
import { useScopedToast } from '../Common/ToastContext';
import { apiService } from '../../utils/apiService';
import { formatPedagogicalError } from '../../utils/errorHelpers';
import { UNDO_TOAST_DURATION_MS } from '../../utils/toastQueue';
import { useAnimatedPresence } from '../../utils/useAnimatedPresence';
import type { UiMode } from '../../utils/uiMode';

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
  const [pendingAttachments, setPendingAttachments] = useState<ProcessedChatAttachment[]>([]);
  const [attaching, setAttaching] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    setAttachmentError(null);

    const remainingSlots = MAX_ATTACHMENTS_PER_MESSAGE - pendingAttachments.length;
    if (remainingSlots <= 0) {
      const msg = isFr
        ? `Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} pièces jointes par message.`
        : `Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per message.`;
      setAttachmentError(msg);
      pushToast({ variant: 'warning', message: msg });
      return;
    }

    const filesToProcess = incoming.slice(0, remainingSlots);
    if (incoming.length > remainingSlots) {
      const msg = isFr
        ? `Seuls les ${remainingSlots} premier(s) fichier(s) ont été conservés (max ${MAX_ATTACHMENTS_PER_MESSAGE}).`
        : `Only the first ${remainingSlots} file(s) were kept (max ${MAX_ATTACHMENTS_PER_MESSAGE}).`;
      pushToast({ variant: 'warning', message: msg });
    }

    setAttaching(true);
    const processed: ProcessedChatAttachment[] = [];
    const errors: string[] = [];

    for (const file of filesToProcess) {
      try {
        const result = await processChatAttachment(file, {
          language: resumeData.language,
          ecoMode,
        });
        processed.push(result);
      } catch (err: unknown) {
        const msg =
          err instanceof AttachmentProcessingError || err instanceof Error
            ? err.message
            : isFr
            ? `Impossible de joindre « ${file.name} ».`
            : `Could not attach "${file.name}".`;
        errors.push(msg);
      }
    }

    if (processed.length > 0) {
      setPendingAttachments((prev) => [...prev, ...processed]);
    }
    if (errors.length > 0) {
      setAttachmentError(errors[0]);
      pushToast({ variant: 'error', message: errors[0] });
    }
    setAttaching(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
    setAttachmentError(null);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = e.clipboardData?.files;
    if (pastedFiles && pastedFiles.length > 0) {
      e.preventDefault();
      void handleFilesSelected(pastedFiles);
    }
  };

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
      id: `user-${Date.now()}`,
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

          const msgId = `assistant-${Date.now()}`;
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
        id: `assistant-${Date.now()}`,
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
    } catch (err: any) {
      if (err instanceof BillingApiError) {
        openUpgradeModal(
          err.code === 'FEATURE_REQUIRES_PRO' ? 'chat_multimodal' : null,
          err.message
        );
      }
      if (activeSessionIdRef.current === targetSessionId) {
        setError(
          err.message ||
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

  // Quick suggestion prompts (adapted to Coach vs Action mode)
  const suggestions =
    chatMode === 'action'
      ? [
          {
            icon: Wand2,
            label: isFr ? 'Améliorer le résumé' : 'Improve summary',
            prompt: isFr
              ? 'Réécris et améliore mon résumé professionnel pour qu’il soit plus percutant et orienté résultats.'
              : 'Rewrite and improve my professional summary to be more impactful and results-oriented.',
          },
          {
            icon: Target,
            label: isFr ? 'Ajouter mots-clés ATS' : 'Add ATS keywords',
            prompt: isFr
              ? 'Ajoute à mes compétences CV et DC les mots-clés pertinents de l’offre ciblée qui me manquent.'
              : 'Add the relevant missing keywords from the target job offer to my CV and Dossier skills.',
          },
          {
            icon: Sparkles,
            label: isFr ? 'Enrichir dernière expérience' : 'Enrich latest experience',
            prompt: isFr
              ? 'Enrichis la description CV et le contexte DC de ma dernière expérience avec des réalisations concrètes.'
              : 'Enrich the CV description and Dossier context of my latest experience with concrete achievements.',
          },
          ...(selectedApplication
            ? [
                {
                  icon: Briefcase,
                  label: isFr ? 'Enrichir notes candidature' : 'Update application notes',
                  prompt: isFr
                    ? 'Ajoute dans les notes de la candidature ouverte une synthèse structurée de mes 3 meilleurs arguments pour ce poste.'
                    : 'Append a structured summary of my top 3 talking points for this role to the open application notes.',
                },
              ]
            : []),
        ]
      : [
          {
            icon: Target,
            label: isFr ? 'Compétences à ajouter' : 'Skills to add',
            prompt:
              'Quelles compétences clés me manquent ou devrais-je valoriser davantage pour correspondre à cette offre ou ce poste ?',
          },
          {
            icon: Coins,
            label: isFr ? 'Estimer salaire / TJM' : 'Salary / Rate estimate',
            prompt:
              'Peux-tu estimer mon salaire de marché réaliste (en CDI brut/net) et mon TJM freelance pour ce profil et cette offre en 2026, avec des arguments de négociation ?',
          },
          {
            icon: Sparkles,
            label: isFr ? 'Forces & Faiblesses' : 'Strengths & Gaps',
            prompt:
              'Fais une analyse rapide de mes points forts et axes d’amélioration par rapport à cette offre/ce rôle.',
          },
          {
            icon: Briefcase,
            label: isFr ? 'Arguments d’entretien' : 'Interview talking points',
            prompt:
              'Quels sont les 3 meilleurs arguments concrets (réalisations chiffrées de mon CV) à préparer pour l’entretien d’embauche ?',
          },
        ];

  // Context subtitle
  const contextBadge = selectedApplication
    ? `${isFr ? 'Candidature' : 'Application'} : ${selectedApplication.companyName || (isFr ? 'En cours' : 'In progress')}`
    : resumeData.targetJobDescription
    ? isFr
      ? 'Offre ciblée définie'
      : 'Target job set'
    : `CV : ${resumeData.personalInfo.fullName || (isFr ? 'Profil général' : 'General profile')}`;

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

      {/* Chat Window */}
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
          {/* Header */}
          <div className="px-4 py-3 bg-surface-card dark:bg-gray-900 border-b border-border-subtle dark:border-gray-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[var(--radius-control)] bg-accent-subtle dark:bg-indigo-950/70 border border-accent-border dark:border-indigo-800/70 text-accent dark:text-indigo-400 flex items-center justify-center shrink-0">
                <AppIcon icon={Bot} size={17} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-semibold text-xs text-ink-primary dark:text-gray-100 truncate">
                    {isFr ? 'Coach & Assistant IA' : 'AI Career Coach'}
                  </h3>
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-status-success shrink-0"
                  />
                </div>
                <p className="text-[11px] text-ink-muted dark:text-gray-400 truncate">
                  {contextBadge}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 &&
                (confirmClear ? (
                  <div className="anim-section-enter flex items-center gap-1 bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700 rounded-[var(--radius-control)] px-1.5 py-0.5">
                    <span className="text-[10px] font-medium text-ink-secondary dark:text-gray-300 px-1">
                      {isFr ? 'Effacer ?' : 'Clear?'}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-status-danger-subtle text-status-danger hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      {isFr ? 'Oui' : 'Yes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-1.5 py-0.5 rounded text-[10px] font-medium text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200 transition-colors cursor-pointer"
                    >
                      {isFr ? 'Non' : 'No'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    title={isFr ? 'Effacer la discussion' : 'Clear conversation'}
                    aria-label={isFr ? 'Effacer la discussion' : 'Clear conversation'}
                    className="h-7 w-7 flex items-center justify-center rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-status-danger hover:bg-status-danger-subtle transition-colors duration-[var(--duration-fast)] cursor-pointer"
                  >
                    <AppIcon icon={Trash2} size={15} />
                  </button>
                ))}

              {(!isSimpleMode || !hasApiKey) && (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenSettings) onOpenSettings();
                    else setShowKeyInput((prev) => !prev);
                  }}
                  title={isFr ? 'Clé API IA' : 'AI API Key'}
                  aria-label={isFr ? 'Clé API IA' : 'AI API Key'}
                  className={`h-7 w-7 flex items-center justify-center rounded-[var(--radius-control)] transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                    hasApiKey
                      ? 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800'
                      : 'bg-status-warning-subtle text-status-warning border border-amber-300/70 dark:border-amber-800/70'
                  }`}
                >
                  <AppIcon icon={Key} size={15} />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setConfirmClear(false);
                }}
                title={isFr ? 'Fermer' : 'Close'}
                aria-label={isFr ? 'Fermer l’assistant' : 'Close assistant'}
                className="h-7 w-7 flex items-center justify-center rounded-[var(--radius-control)] text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-100 hover:bg-surface-subtle dark:hover:bg-gray-800 transition-colors duration-[var(--duration-fast)] cursor-pointer"
              >
                <AppIcon icon={X} size={16} />
              </button>
            </div>
          </div>

          {/* Chat Mode Switcher (Coach vs Action) */}
          <div
            data-testid="ai-chat-mode-bar"
            className="px-3 py-1.5 bg-surface-subtle/50 dark:bg-gray-900/90 border-b border-border-subtle dark:border-gray-800 flex items-center justify-between gap-2 shrink-0"
          >
            <div
              role="group"
              aria-label={isFr ? 'Mode de conversation IA' : 'AI conversation mode'}
              className="inline-flex items-center p-0.5 rounded-[var(--radius-control)] bg-surface-muted/70 dark:bg-gray-800 border border-border-subtle dark:border-gray-700"
            >
              <button
                type="button"
                data-testid="ai-chat-mode-coach"
                aria-pressed={chatMode === 'coach'}
                onClick={() => handleToggleChatMode('coach')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[calc(var(--radius-control)-2px)] text-[11px] font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                  chatMode === 'coach'
                    ? 'bg-white dark:bg-gray-900 text-ink-primary dark:text-gray-100 shadow-xs'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                }`}
              >
                <AppIcon icon={MessageSquare} size={11} />
                <span>{isFr ? 'Conseil' : 'Coach'}</span>
              </button>
              <button
                type="button"
                data-testid="ai-chat-mode-action"
                aria-pressed={chatMode === 'action'}
                onClick={() => handleToggleChatMode('action')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[calc(var(--radius-control)-2px)] text-[11px] font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer ${
                  chatMode === 'action'
                    ? 'bg-accent text-accent-foreground shadow-xs'
                    : 'text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200'
                }`}
              >
                <AppIcon icon={Wand2} size={11} />
                <span>{isFr ? 'Action' : 'Action'}</span>
              </button>
            </div>
            <span className="text-[10px] text-ink-muted dark:text-gray-400 truncate">
              {chatMode === 'action'
                ? isFr
                  ? 'Édite CV, DC & Candidature'
                  : 'Edits CV, Dossier & Job'
                : isFr
                  ? 'Analyse & conseils'
                  : 'Analysis & advice'}
            </span>
          </div>

          {/* Multi-chat session bar (Cloud) */}
          {apiService.isLoggedIn() && (
            <div className="px-3 py-1.5 bg-surface-subtle/70 dark:bg-gray-900/70 border-b border-border-subtle dark:border-gray-800 flex items-center gap-2 shrink-0">
              <select
                value={activeSessionId || ''}
                onChange={(e) => {
                  if (e.target.value) {
                    handleSelectSession(e.target.value);
                  }
                }}
                aria-label={isFr ? 'Sélectionner une conversation' : 'Select conversation'}
                className="flex-1 min-w-0 text-xs px-2 py-1 rounded-[var(--radius-control)] bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-border-subtle dark:border-gray-700 focus:outline-none focus:ring-1 focus:ring-accent"
              >
                {chatSessions.length === 0 ? (
                  <option value="">{isFr ? 'Nouvelle conversation' : 'New conversation'}</option>
                ) : (
                  chatSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={handleNewChatSession}
                title={isFr ? 'Nouveau chat' : 'New chat'}
                className="px-2 py-1 rounded-[var(--radius-control)] text-xs font-medium bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-border-subtle dark:border-gray-700 hover:bg-surface-subtle dark:hover:bg-gray-750 transition-colors cursor-pointer shrink-0"
              >
                + {isFr ? 'Nouveau' : 'New'}
              </button>
            </div>
          )}

          {/* Inline Key Configuration Alert */}
          {(showKeyInput || !hasApiKey) && (
            <div className="anim-section-enter p-3 bg-status-warning-subtle/80 dark:bg-amber-950/35 border-b border-amber-200/80 dark:border-amber-800/70 text-ink-primary dark:text-amber-100 text-xs shrink-0">
              <div className="flex items-start gap-2 mb-2">
                <AppIcon
                  icon={AlertCircle}
                  size={15}
                  className="text-status-warning shrink-0 mt-0.5"
                />
                <div className="flex-1 text-ink-secondary dark:text-amber-100">
                  <span className="font-semibold text-ink-primary dark:text-white">
                    {isFr ? 'Clé API requise :' : 'API Key required:'}
                  </span>{' '}
                  {isFr
                    ? `Pour discuter avec l'assistant, renseignez votre clé API ${getLlmProviderInfo(llmProvider).shortName}.`
                    : `Enter your ${getLlmProviderInfo(llmProvider).shortName} API key to chat with the assistant.`}
                </div>
              </div>
              <form onSubmit={handleSaveInlineApiKey} className="flex gap-2">
                <input
                  type="password"
                  placeholder={
                    isFr
                      ? `Collez votre clé API ${getLlmProviderInfo(llmProvider).shortName} (${getLlmProviderInfo(llmProvider).keyPlaceholder})`
                      : `Paste your ${getLlmProviderInfo(llmProvider).shortName} API key (${getLlmProviderInfo(llmProvider).keyPlaceholder})`
                  }
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-control)] border border-border-default dark:border-gray-700 bg-white dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-accent hover:bg-accent-hover text-accent-foreground rounded-[var(--radius-control)] font-semibold text-xs transition-colors duration-[var(--duration-fast)] cursor-pointer"
                >
                  {isFr ? 'Valider' : 'Save'}
                </button>
              </form>
            </div>
          )}

          {/* Quick Suggestions Pills */}
          <div className="px-3 py-2 border-b border-border-subtle dark:border-gray-800 bg-surface-subtle/60 dark:bg-gray-950/50 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {suggestions.map((sug, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSendMessage(sug.prompt)}
                disabled={loading}
                className="btn-press flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-surface-card dark:bg-gray-800 border border-border-subtle dark:border-gray-700 text-ink-secondary dark:text-gray-200 hover:bg-accent-subtle dark:hover:bg-indigo-950/50 hover:text-accent dark:hover:text-indigo-300 hover:border-accent-border dark:hover:border-indigo-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <AppIcon icon={sug.icon} size={12} className="text-accent dark:text-indigo-400 shrink-0" />
                <span>{sug.label}</span>
              </button>
            ))}
          </div>

          {/* Message History */}
          <div className="flex-1 p-3.5 overflow-y-auto space-y-3 text-xs bg-surface-canvas/70 dark:bg-gray-950/60">
            {messages.length === 0 && (
              <div className="h-full flex items-center justify-center p-2">
                <EmptyState
                  compact
                  icon={Sparkles}
                  lang={resumeData.language}
                  className="w-full"
                  title={isFr ? "Posez vos questions à l'IA" : 'Ask the AI anything'}
                  description={
                    isFr
                      ? "Interrogez l'assistant sur l'adéquation de votre CV avec l'offre ciblée, vos compétences ou une estimation de salaire / TJM."
                      : 'Ask about how your CV matches the target role, missing skills, or salary / daily rate benchmarks.'
                  }
                  action={
                    hasApiKey
                      ? {
                          label: suggestions[0].label,
                          icon: suggestions[0].icon,
                          onClick: () => handleSendMessage(suggestions[0].prompt),
                        }
                      : {
                          label: isFr ? 'Configurer la clé API' : 'Configure API Key',
                          icon: Key,
                          onClick: () => (onOpenSettings ? onOpenSettings() : setShowKeyInput(true)),
                        }
                  }
                  secondaryAction={
                    hasApiKey
                      ? {
                          label: suggestions[1].label,
                          icon: suggestions[1].icon,
                          onClick: () => handleSendMessage(suggestions[1].prompt),
                        }
                      : undefined
                  }
                />
              </div>
            )}

            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`anim-section-enter flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs shadow-[var(--shadow-card)] ${
                      isUser
                        ? 'bg-accent text-accent-foreground rounded-tr-sm'
                        : 'bg-surface-card dark:bg-gray-850 border border-border-subtle dark:border-gray-700/80 text-ink-primary dark:text-gray-100 rounded-tl-sm'
                    }`}
                  >
                    {!isUser ? (
                      <div>
                        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-border-subtle dark:border-gray-700/80 text-[10px] text-ink-muted dark:text-gray-400">
                          <span className="flex items-center gap-1 font-semibold text-accent dark:text-indigo-400">
                            <AppIcon icon={Bot} size={12} />
                            {isFr ? 'Assistant IA' : 'AI Assistant'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                            title={isFr ? 'Copier la réponse' : 'Copy reply'}
                            aria-label={isFr ? 'Copier la réponse' : 'Copy reply'}
                            className="text-ink-muted dark:text-gray-400 hover:text-accent dark:hover:text-indigo-300 transition-colors duration-[var(--duration-fast)] cursor-pointer p-0.5 rounded"
                          >
                            {copiedId === msg.id ? (
                              <AppIcon icon={Check} size={12} className="text-status-success anim-check-pop" />
                            ) : (
                              <AppIcon icon={Copy} size={12} />
                            )}
                          </button>
                        </div>
                        <MarkdownRenderer content={msg.content} />
                        {msg.actionMeta && msg.actionMeta.changes.length > 0 && (
                          <div
                            data-testid="chat-action-summary"
                            className={`mt-2.5 pt-2 border-t border-border-subtle dark:border-gray-700/80 text-[11px] ${
                              msg.actionMeta.undone ? 'opacity-75' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${
                                  msg.actionMeta.undone
                                    ? 'text-ink-muted dark:text-gray-400 line-through'
                                    : 'text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                <AppIcon icon={Wand2} size={11} />
                                {msg.actionMeta.undone
                                  ? isFr
                                    ? 'Modifications annulées'
                                    : 'Updates undone'
                                  : isFr
                                    ? `${msg.actionMeta.changes.length} modification(s) appliquée(s)`
                                    : `${msg.actionMeta.changes.length} update(s) applied`}
                              </span>
                              {(msg.actionMeta.resumeSnapshotBefore ||
                                msg.actionMeta.applicationSnapshotBefore) && (
                                <button
                                  type="button"
                                  data-testid="chat-action-undo-btn"
                                  onClick={() => handleToggleActionUndo(msg.id)}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-control)] text-[10px] font-medium bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700 text-ink-secondary dark:text-gray-200 hover:text-ink-primary dark:hover:text-white cursor-pointer"
                                >
                                  <AppIcon
                                    icon={msg.actionMeta.undone ? RotateCcw : Undo2}
                                    size={10}
                                  />
                                  <span>
                                    {msg.actionMeta.undone
                                      ? isFr
                                        ? 'Réappliquer'
                                        : 'Reapply'
                                      : isFr
                                        ? 'Annuler'
                                        : 'Undo'}
                                  </span>
                                </button>
                              )}
                            </div>
                            <ul className="space-y-1">
                              {msg.actionMeta.changes.map((item, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-center gap-1.5 text-[10px] text-ink-secondary dark:text-gray-300"
                                >
                                  <span className="px-1.5 py-0.2 rounded bg-accent-subtle dark:bg-indigo-950/60 text-accent dark:text-indigo-300 font-semibold uppercase text-[9px] shrink-0">
                                    {item.scope === 'application'
                                      ? isFr
                                        ? 'Cand.'
                                        : 'Job'
                                      : item.scope.toUpperCase()}
                                  </span>
                                  <span className="truncate">{item.label}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div
                            data-testid="chat-message-attachments"
                            className="flex flex-wrap gap-1.5"
                          >
                            {msg.attachments.map((att) => (
                              <span
                                key={att.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-control)] bg-white/15 border border-white/20 text-[10px] font-medium text-white max-w-full"
                                title={att.summary}
                              >
                                <AppIcon icon={FileText} size={11} className="shrink-0" />
                                <span className="truncate max-w-[140px]">{att.name}</span>
                                <span className="opacity-80 shrink-0">
                                  ({formatFileSize(att.processedBytes || att.originalBytes, resumeData.language)})
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="anim-section-enter flex justify-start">
                <div className="anim-ai-shimmer bg-surface-card dark:bg-gray-850 border border-accent-border/70 dark:border-indigo-900/60 text-ink-secondary dark:text-gray-300 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs shadow-[var(--shadow-card)] flex items-center gap-2">
                  <div className="flex items-center gap-1" aria-hidden="true">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot"
                      style={{ animationDelay: '0ms' }}
                    />
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot"
                      style={{ animationDelay: '150ms' }}
                    />
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-accent anim-ai-dot"
                      style={{ animationDelay: '300ms' }}
                    />
                  </div>
                  <span className="text-[11px] text-ink-muted dark:text-gray-400">
                    {chatMode === 'action'
                      ? isFr
                        ? "L'IA prépare les modifications..."
                        : 'AI is preparing the updates...'
                      : isFr
                        ? "L'IA analyse le CV et le marché..."
                        : 'AI is analyzing your CV and market...'}
                  </span>
                </div>
              </div>
            )}

            {error && (() => {
              const resolved = formatPedagogicalError(error, resumeData.language, 'ai');
              return (
                <div className="anim-section-enter">
                  <ErrorState
                    compact
                    lang={resumeData.language}
                    preset={resolved.preset}
                    title={resolved.title}
                    description={resolved.description}
                    onRetry={
                      lastUserPrompt && resolved.preset !== 'missingApiKey'
                        ? () => handleSendMessage(lastUserPrompt)
                        : undefined
                    }
                    action={
                      resolved.preset === 'missingApiKey'
                        ? {
                            label: isFr ? 'Configurer la clé API' : 'Configure API Key',
                            icon: Key,
                            onClick: () =>
                              onOpenSettings ? onOpenSettings() : setShowKeyInput(true),
                          }
                        : undefined
                    }
                    onDismiss={() => setError(null)}
                  />
                </div>
              );
            })()}

            <div ref={messagesEndRef} />
          </div>

          {/* Footer / Input Area */}
          <div className="p-3 border-t border-border-subtle dark:border-gray-800 bg-surface-card dark:bg-gray-900 shrink-0">
            {attachmentError && (
              <div
                role="alert"
                data-testid="chat-attachment-error"
                className="anim-section-enter mb-2 px-2.5 py-1.5 rounded-[var(--radius-control)] bg-status-danger-subtle dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-[11px] text-status-danger dark:text-rose-200 flex items-center justify-between gap-2"
              >
                <span className="leading-snug">{attachmentError}</span>
                <button
                  type="button"
                  onClick={() => setAttachmentError(null)}
                  aria-label={isFr ? 'Fermer l’erreur de pièce jointe' : 'Dismiss attachment error'}
                  className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <AppIcon icon={X} size={12} />
                </button>
              </div>
            )}

            {(pendingAttachments.length > 0 || attaching) && (
              <div
                data-testid="chat-attachments-preview"
                className="anim-section-enter mb-2 flex flex-wrap items-center gap-1.5"
              >
                {pendingAttachments.map((att) => (
                  <div
                    key={att.id}
                    data-testid="chat-attachment-chip"
                    className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-[var(--radius-control)] bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700 text-[11px] text-ink-primary dark:text-gray-100 max-w-full"
                    title={att.summary}
                  >
                    {att.kind === 'image' && att.dataUrl ? (
                      <img
                        src={att.dataUrl}
                        alt={att.name}
                        className="w-6 h-6 rounded object-cover shrink-0 border border-border-subtle dark:border-gray-700"
                      />
                    ) : (
                      <span className="w-5 h-5 rounded bg-accent-subtle dark:bg-indigo-950/70 text-accent dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <AppIcon icon={FileText} size={12} />
                      </span>
                    )}
                    <div className="min-w-0 flex items-center gap-1">
                      <span className="truncate max-w-[120px] font-medium">{att.name}</span>
                      <span className="text-[10px] text-ink-muted dark:text-gray-400 whitespace-nowrap">
                        {formatFileSize(att.originalBytes, resumeData.language)}
                        {att.kind === 'image'
                          ? ` → ${formatFileSize(att.processedBytes, resumeData.language)}`
                          : att.extractedChars
                          ? ` · ${att.extractedChars} ${isFr ? 'car.' : 'chars'}`
                          : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="chat-attachment-remove"
                      onClick={() => handleRemoveAttachment(att.id)}
                      aria-label={isFr ? `Retirer ${att.name}` : `Remove ${att.name}`}
                      title={isFr ? 'Retirer la pièce jointe' : 'Remove attachment'}
                      className="h-5 w-5 flex items-center justify-center rounded text-ink-muted dark:text-gray-400 hover:text-status-danger hover:bg-status-danger-subtle dark:hover:bg-rose-950/50 transition-colors cursor-pointer shrink-0"
                    >
                      <AppIcon icon={X} size={12} />
                    </button>
                  </div>
                ))}
                {attaching && (
                  <span className="text-[11px] text-ink-muted dark:text-gray-400 px-1.5 py-1">
                    {isFr ? 'Extraction & compression…' : 'Extracting & compressing…'}
                  </span>
                )}
              </div>
            )}

            <div className="relative flex items-end">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={CHAT_ATTACHMENT_ACCEPT}
                data-testid="chat-file-input"
                aria-label={
                  isFr
                    ? 'Joindre un document (PDF, DOCX, TXT, MD) ou une image'
                    : 'Attach a document (PDF, DOCX, TXT, MD) or image'
                }
                onChange={(e) => void handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                data-testid="chat-attach-button"
                onClick={() => {
                  if (!canUseFeature('chat_multimodal')) {
                    openUpgradeModal('chat_multimodal');
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                disabled={loading || attaching}
                title={
                  !canUseFeature('chat_multimodal')
                    ? isFr
                      ? 'Pièces jointes réservées au plan Pro'
                      : 'Attachments require Pro plan'
                    : isFr
                      ? 'Joindre une offre (PDF, DOCX, TXT, MD ou image)'
                      : 'Attach job offer (PDF, DOCX, TXT, MD or image)'
                }
                aria-label={
                  isFr
                    ? 'Joindre un document ou une image'
                    : 'Attach document or image'
                }
                className={`btn-press absolute left-1.5 bottom-1.5 p-1.5 rounded-[var(--radius-control)] transition-colors duration-[var(--duration-fast)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  !canUseFeature('chat_multimodal')
                    ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50'
                    : 'text-ink-muted dark:text-gray-400 hover:text-accent dark:hover:text-indigo-300 hover:bg-surface-muted/60 dark:hover:bg-gray-800'
                }`}
              >
                <AppIcon icon={Paperclip} size={15} />
              </button>
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                placeholder={
                  chatMode === 'action'
                    ? isFr
                      ? 'Demandez une modification (CV, Dossier ou Candidature)...'
                      : 'Request an edit (CV, Dossier or Application)...'
                    : isFr
                      ? 'Posez une question ou joignez une offre (PDF, DOCX, image)...'
                      : 'Ask a question or attach a job offer (PDF, DOCX, image)...'
                }
                disabled={loading}
                className="w-full pl-9 pr-10 py-2 text-xs leading-relaxed rounded-[var(--radius-card)] border border-border-default dark:border-gray-700 bg-surface-subtle/60 dark:bg-gray-950 text-ink-primary dark:text-gray-100 placeholder:text-ink-muted dark:placeholder:text-gray-500 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 resize-none max-h-36 transition-colors duration-[var(--duration-fast)] disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => handleSendMessage()}
                disabled={(!inputMessage.trim() && pendingAttachments.length === 0) || loading || attaching}
                className="btn-press absolute right-1.5 bottom-1.5 p-1.5 bg-accent hover:bg-accent-hover disabled:bg-surface-muted dark:disabled:bg-gray-800 disabled:text-ink-muted dark:disabled:text-gray-500 text-accent-foreground rounded-[var(--radius-control)] cursor-pointer disabled:cursor-not-allowed"
                title={isFr ? 'Envoyer (Entrée)' : 'Send (Enter)'}
                aria-label={isFr ? 'Envoyer le message' : 'Send message'}
              >
                <AppIcon icon={Send} size={14} />
              </button>
            </div>
            {!isSimpleMode && (
            <div
              data-testid="chat-advanced-settings"
              className="flex items-center justify-between gap-2 mt-1.5 px-0.5 text-[10px] text-ink-muted dark:text-gray-500"
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={ecoMode}
                  data-testid="ai-eco-mode-toggle"
                  onClick={handleToggleEcoMode}
                  title={
                    isFr
                      ? `Mode Éco (${ecoMode ? 'actif' : 'inactif'}) : limite l'historique API aux ${ECO_MODE_HISTORY_LIMIT} derniers messages et résume les anciens blocs JSON/textes bruts`
                      : `Eco Mode (${ecoMode ? 'on' : 'off'}): limits API history to last ${ECO_MODE_HISTORY_LIMIT} messages and summarizes old JSON/raw texts`
                  }
                  aria-label={isFr ? 'Mode Éco IA' : 'AI Eco Mode'}
                  className={`btn-press inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-control)] border text-[10px] font-medium transition-colors duration-[var(--duration-fast)] cursor-pointer shrink-0 ${
                    ecoMode
                      ? 'bg-status-success-subtle dark:bg-emerald-950/50 text-status-success dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                      : 'bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-300 border-border-subtle dark:border-gray-700 hover:text-ink-primary dark:hover:text-gray-100'
                  }`}
                >
                  <AppIcon icon={Leaf} size={11} />
                  <span>{isFr ? 'Mode Éco' : 'Eco Mode'}</span>
                  <span className="font-semibold">
                    {ecoMode ? (isFr ? 'Actif' : 'On') : isFr ? 'Inactif' : 'Off'}
                  </span>
                </button>
                <span className="hidden md:inline truncate">
                  {isFr
                    ? 'Entrée · Maj+Entrée ↵'
                    : 'Enter · Shift+Enter ↵'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 ml-auto shrink-0">
                <select
                  aria-label={isFr ? 'Fournisseur IA' : 'AI provider'}
                  value={llmProvider}
                  onChange={(e) => {
                    const nextProvider = e.target.value as LlmProviderId;
                    setSelectedLlmProvider(nextProvider);
                    setCurrentProvider(nextProvider);
                    setApiKey(getLlmApiKey(nextProvider));
                    setCurrentModel(getLlmModel(nextProvider));
                  }}
                  className="bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-200 text-[10px] rounded-[var(--radius-control)] px-1.5 py-0.5 border border-border-subtle dark:border-gray-700 focus:outline-none focus:border-accent cursor-pointer font-medium"
                >
                  {LLM_PROVIDER_IDS.map((providerId) => (
                    <option key={providerId} value={providerId}>
                      {getLlmProviderInfo(providerId).shortName}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={isFr ? 'Modèle IA' : 'AI model'}
                  value={currentModel}
                  onChange={(e) => {
                    const nextModel = e.target.value;
                    if (!canUseModel(nextModel)) {
                      openUpgradeModal('advanced_ai_models');
                      return;
                    }
                    setCurrentModel(nextModel);
                    setLlmModel(llmProvider, nextModel);
                  }}
                  className="bg-surface-subtle dark:bg-gray-800 text-ink-secondary dark:text-gray-200 text-[10px] rounded-[var(--radius-control)] px-2 py-0.5 border border-border-subtle dark:border-gray-700 focus:outline-none focus:border-accent cursor-pointer font-medium max-w-[140px]"
                >
                  {getLlmProviderInfo(llmProvider).models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {canUseModel(m.id) ? m.name : `${m.name} (Pro)`}
                    </option>
                  ))}
                  {!getLlmProviderInfo(llmProvider).models.some((m) => m.id === currentModel) && (
                    <option value={currentModel}>{currentModel}</option>
                  )}
                </select>
                {!canUseFeature('chat_multimodal') && <ProBadge label="Pro" />}
              </div>
            </div>
            )}
          </div>
        </div>
      )}
      {!isHosted && <ToastContainer toasts={toasts} onDismiss={dismissToast} lang={resumeData.language} />}
    </>
  );
}
