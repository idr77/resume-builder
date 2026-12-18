import type { ClipboardEvent, KeyboardEvent, RefObject } from 'react';
import { Paperclip, FileText, X, Send, Leaf } from 'lucide-react';
import { ECO_MODE_HISTORY_LIMIT } from '../../../utils/aiChatService';
import type { AiChatMode } from '../../../utils/aiChatActionService';
import {
  CHAT_ATTACHMENT_ACCEPT,
  formatFileSize,
  type ProcessedChatAttachment,
} from '../../../utils/chatAttachmentService';
import {
  LLM_PROVIDER_IDS,
  getLlmProviderInfo,
  type LlmProviderId,
} from '../../../utils/llmApiService';
import { AppIcon } from '../../Common/AppIcon';
import { ProBadge } from '../../Billing/ProBadge';

interface ChatInputAreaProps {
  isFr: boolean;
  isSimpleMode: boolean;
  language: 'fr' | 'en' | undefined;
  attachmentError: string | null;
  onDismissAttachmentError: () => void;
  pendingAttachments: ProcessedChatAttachment[];
  attaching: boolean;
  onRemoveAttachment: (id: string) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFilesSelected: (files: FileList | File[] | null) => void;
  canAttachDocuments: boolean;
  onRequestAttachUpgrade: () => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  inputMessage: string;
  onInputMessageChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste: (e: ClipboardEvent<HTMLTextAreaElement>) => void;
  chatMode: AiChatMode;
  loading: boolean;
  onSend: () => void;
  ecoMode: boolean;
  onToggleEcoMode: () => void;
  llmProvider: LlmProviderId;
  onProviderChange: (nextProvider: LlmProviderId) => void;
  currentModel: string;
  onModelChange: (nextModel: string) => void;
  canUseModel: (modelId: string) => boolean;
  onRequestAdvancedModelsUpgrade: () => void;
}

export function ChatInputArea({
  isFr,
  isSimpleMode,
  language,
  attachmentError,
  onDismissAttachmentError,
  pendingAttachments,
  attaching,
  onRemoveAttachment,
  fileInputRef,
  onFilesSelected,
  canAttachDocuments,
  onRequestAttachUpgrade,
  textareaRef,
  inputMessage,
  onInputMessageChange,
  onKeyDown,
  onPaste,
  chatMode,
  loading,
  onSend,
  ecoMode,
  onToggleEcoMode,
  llmProvider,
  onProviderChange,
  currentModel,
  onModelChange,
  canUseModel,
  onRequestAdvancedModelsUpgrade,
}: ChatInputAreaProps) {
  return (
    <>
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
              onClick={onDismissAttachmentError}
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
                    {formatFileSize(att.originalBytes, language)}
                    {att.kind === 'image'
                      ? ` → ${formatFileSize(att.processedBytes, language)}`
                      : att.extractedChars
                      ? ` · ${att.extractedChars} ${isFr ? 'car.' : 'chars'}`
                      : ''}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="chat-attachment-remove"
                  onClick={() => onRemoveAttachment(att.id)}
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
            onChange={(e) => { void onFilesSelected(e.target.files); }}
            className="hidden"
          />
          <button
            type="button"
            data-testid="chat-attach-button"
            onClick={() => {
              if (!canAttachDocuments) {
                onRequestAttachUpgrade();
                return;
              }
              fileInputRef.current?.click();
            }}
            disabled={loading || attaching}
            title={
              !canAttachDocuments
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
              !canAttachDocuments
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
            onChange={(e) => onInputMessageChange(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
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
            onClick={onSend}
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
              onClick={onToggleEcoMode}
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
                onProviderChange(e.target.value as LlmProviderId);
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
                  onRequestAdvancedModelsUpgrade();
                  return;
                }
                onModelChange(nextModel);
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
            {!canAttachDocuments && <ProBadge label="Pro" />}
          </div>
        </div>
        )}
      </div>
    </>
  );
}
