import type { FormEvent } from 'react';
import {
  X,
  Trash2,
  Key,
  Bot,
  AlertCircle,
  MessageSquare,
  Wand2,
} from 'lucide-react';
import type { AiChatMode } from '../../../utils/aiChatActionService';
import { getLlmProviderInfo, type LlmProviderId } from '../../../utils/llmApiService';
import { AppIcon } from '../../Common/AppIcon';
import type { ChatSessionSummary, WidgetSuggestion } from './chatWidgetTypes';

interface ChatToolbarProps {
  isFr: boolean;
  hasApiKey: boolean;
  isSimpleMode: boolean;
  contextBadge: string;
  messagesCount: number;
  confirmClear: boolean;
  onRequestClear: () => void;
  onCancelClear: () => void;
  onClearHistory: () => void;
  onOpenSettings?: () => void;
  onToggleKeyInput: () => void;
  onClose: () => void;
  chatMode: AiChatMode;
  onToggleChatMode: (nextMode: AiChatMode) => void;
  isLoggedIn: boolean;
  chatSessions: ChatSessionSummary[];
  activeSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
  onNewChatSession: () => void;
  showKeyInput: boolean;
  llmProvider: LlmProviderId;
  keyDraft: string;
  onKeyDraftChange: (value: string) => void;
  onSaveInlineApiKey: (e: FormEvent) => void;
  suggestions: WidgetSuggestion[];
  loading: boolean;
  onSendPrompt: (prompt: string) => void;
}

export function ChatToolbar({
  isFr,
  hasApiKey,
  isSimpleMode,
  contextBadge,
  messagesCount,
  confirmClear,
  onRequestClear,
  onCancelClear,
  onClearHistory,
  onOpenSettings,
  onToggleKeyInput,
  onClose,
  chatMode,
  onToggleChatMode,
  isLoggedIn,
  chatSessions,
  activeSessionId,
  onSelectSession,
  onNewChatSession,
  showKeyInput,
  llmProvider,
  keyDraft,
  onKeyDraftChange,
  onSaveInlineApiKey,
  suggestions,
  loading,
  onSendPrompt,
}: ChatToolbarProps) {
  return (
    <>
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
          {messagesCount > 0 &&
            (confirmClear ? (
              <div className="anim-section-enter flex items-center gap-1 bg-surface-subtle dark:bg-gray-800 border border-border-subtle dark:border-gray-700 rounded-[var(--radius-control)] px-1.5 py-0.5">
                <span className="text-[10px] font-medium text-ink-secondary dark:text-gray-300 px-1">
                  {isFr ? 'Effacer ?' : 'Clear?'}
                </span>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-status-danger-subtle text-status-danger hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {isFr ? 'Oui' : 'Yes'}
                </button>
                <button
                  type="button"
                  onClick={onCancelClear}
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium text-ink-muted dark:text-gray-400 hover:text-ink-primary dark:hover:text-gray-200 transition-colors cursor-pointer"
                >
                  {isFr ? 'Non' : 'No'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequestClear}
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
                else onToggleKeyInput();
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
            onClick={onClose}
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
            onClick={() => onToggleChatMode('coach')}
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
            onClick={() => onToggleChatMode('action')}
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
      {isLoggedIn && (
        <div className="px-3 py-1.5 bg-surface-subtle/70 dark:bg-gray-900/70 border-b border-border-subtle dark:border-gray-800 flex items-center gap-2 shrink-0">
          <select
            value={activeSessionId || ''}
            onChange={(e) => {
              if (e.target.value) {
                onSelectSession(e.target.value);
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
            onClick={onNewChatSession}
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
          <form onSubmit={onSaveInlineApiKey} className="flex gap-2">
            <input
              type="password"
              placeholder={
                isFr
                  ? `Collez votre clé API ${getLlmProviderInfo(llmProvider).shortName} (${getLlmProviderInfo(llmProvider).keyPlaceholder})`
                  : `Paste your ${getLlmProviderInfo(llmProvider).shortName} API key (${getLlmProviderInfo(llmProvider).keyPlaceholder})`
              }
              value={keyDraft}
              onChange={(e) => onKeyDraftChange(e.target.value)}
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
            onClick={() => onSendPrompt(sug.prompt)}
            disabled={loading}
            className="btn-press flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-surface-card dark:bg-gray-800 border border-border-subtle dark:border-gray-700 text-ink-secondary dark:text-gray-200 hover:bg-accent-subtle dark:hover:bg-indigo-950/50 hover:text-accent dark:hover:text-indigo-300 hover:border-accent-border dark:hover:border-indigo-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <AppIcon icon={sug.icon} size={12} className="text-accent dark:text-indigo-400 shrink-0" />
            <span>{sug.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
