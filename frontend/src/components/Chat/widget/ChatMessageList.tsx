import type { RefObject } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Key,
  Bot,
  FileText,
  Wand2,
  Undo2,
  RotateCcw,
} from 'lucide-react';
import type { ChatMessage } from '../../../utils/aiChatService';
import type { AiChatMode } from '../../../utils/aiChatActionService';
import { formatFileSize } from '../../../utils/chatAttachmentService';
import { formatPedagogicalError } from '../../../utils/errorHelpers';
import MarkdownRenderer from '../../Common/MarkdownRenderer';
import { AppIcon } from '../../Common/AppIcon';
import { EmptyState } from '../../Common/EmptyState';
import { ErrorState } from '../../Common/ErrorState';
import type { WidgetSuggestion } from './chatWidgetTypes';

interface ChatMessageListProps {
  isFr: boolean;
  language: 'fr' | 'en' | undefined;
  messages: ChatMessage[];
  copiedId: string | null;
  onCopyMessage: (id: string, text: string) => void;
  onToggleActionUndo: (msgId: string) => void;
  loading: boolean;
  chatMode: AiChatMode;
  error: string | null;
  lastUserPrompt: string;
  hasApiKey: boolean;
  suggestions: WidgetSuggestion[];
  onSendPrompt: (prompt: string) => void;
  onOpenSettings?: () => void;
  onShowKeyInput: () => void;
  onDismissError: () => void;
  messagesEndRef: RefObject<HTMLDivElement | null>;
}

export function ChatMessageList({
  isFr,
  language,
  messages,
  copiedId,
  onCopyMessage,
  onToggleActionUndo,
  loading,
  chatMode,
  error,
  lastUserPrompt,
  hasApiKey,
  suggestions,
  onSendPrompt,
  onOpenSettings,
  onShowKeyInput,
  onDismissError,
  messagesEndRef,
}: ChatMessageListProps) {
  return (
    <>
      {/* Message History */}
      <div className="flex-1 p-3.5 overflow-y-auto space-y-3 text-xs bg-surface-canvas/70 dark:bg-gray-950/60">
        {messages.length === 0 && (
          <div className="h-full flex items-center justify-center p-2">
            <EmptyState
              compact
              icon={Sparkles}
              lang={language}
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
                      onClick: () => onSendPrompt(suggestions[0].prompt),
                    }
                  : {
                      label: isFr ? 'Configurer la clé API' : 'Configure API Key',
                      icon: Key,
                      onClick: () => (onOpenSettings ? onOpenSettings() : onShowKeyInput()),
                    }
              }
              secondaryAction={
                hasApiKey
                  ? {
                      label: suggestions[1].label,
                      icon: suggestions[1].icon,
                      onClick: () => onSendPrompt(suggestions[1].prompt),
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
                        onClick={() => onCopyMessage(msg.id, msg.content)}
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
                              onClick={() => onToggleActionUndo(msg.id)}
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
                              ({formatFileSize(att.processedBytes || att.originalBytes, language)})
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
          const resolved = formatPedagogicalError(error, language, 'ai');
          return (
            <div className="anim-section-enter">
              <ErrorState
                compact
                lang={language}
                preset={resolved.preset}
                title={resolved.title}
                description={resolved.description}
                onRetry={
                  lastUserPrompt && resolved.preset !== 'missingApiKey'
                    ? () => onSendPrompt(lastUserPrompt)
                    : undefined
                }
                action={
                  resolved.preset === 'missingApiKey'
                    ? {
                        label: isFr ? 'Configurer la clé API' : 'Configure API Key',
                        icon: Key,
                        onClick: () =>
                          onOpenSettings ? onOpenSettings() : onShowKeyInput(),
                      }
                    : undefined
                }
                onDismiss={onDismissError}
              />
            </div>
          );
        })()}

        <div ref={messagesEndRef} />
      </div>
    </>
  );
}
