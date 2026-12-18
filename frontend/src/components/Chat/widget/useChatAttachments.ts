import { useRef, useState } from 'react';
import type { ClipboardEvent } from 'react';
import type { ResumeData } from '../../../types/resume';
import type { ToastInput } from '../../../utils/toastQueue';
import {
  AttachmentProcessingError,
  MAX_ATTACHMENTS_PER_MESSAGE,
  processChatAttachment,
  type ProcessedChatAttachment,
} from '../../../utils/chatAttachmentService';

interface UseChatAttachmentsOptions {
  isFr: boolean;
  language: ResumeData['language'];
  ecoMode: boolean;
  pushToast: (input: ToastInput) => string;
}

/**
 * Gère la sélection, la validation, l'extraction et le retrait des pièces jointes
 * du chat IA (fichiers et collage presse-papiers), sans modifier le flux d'envoi.
 */
export function useChatAttachments({
  isFr,
  language,
  ecoMode,
  pushToast,
}: UseChatAttachmentsOptions) {
  const [pendingAttachments, setPendingAttachments] = useState<ProcessedChatAttachment[]>([]);
  const [attaching, setAttaching] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
          language,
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

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = e.clipboardData?.files;
    if (pastedFiles && pastedFiles.length > 0) {
      e.preventDefault();
      void handleFilesSelected(pastedFiles);
    }
  };

  return {
    pendingAttachments,
    setPendingAttachments,
    attaching,
    attachmentError,
    setAttachmentError,
    fileInputRef,
    handleFilesSelected,
    handleRemoveAttachment,
    handlePaste,
  };
}
