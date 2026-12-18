import { useState } from 'react';
import type { ScopedToastResult } from '../../Common/ToastContext';

interface Args {
  coverLetterText: string;
  isFrench: boolean;
  pushToast: ScopedToastResult['pushToast'];
}

export function useCoverLetterCopy({ coverLetterText, isFrench, pushToast }: Args) {
  const [copiedCoverLetter, setCopiedCoverLetter] = useState(false);

  const handleCopyCoverLetter = async () => {
    if (!coverLetterText.trim()) return;
    try {
      await navigator.clipboard.writeText(coverLetterText);
      setCopiedCoverLetter(true);
      setTimeout(() => setCopiedCoverLetter(false), 2000);
      pushToast({
        variant: 'success',
        message: isFrench ? 'Lettre de motivation copiée' : 'Cover letter copied',
      });
    } catch {
      pushToast({
        variant: 'error',
        message: isFrench
          ? 'Impossible de copier la lettre dans le presse-papiers.'
          : 'Could not copy cover letter to clipboard.',
      });
    }
  };

  return { copiedCoverLetter, setCopiedCoverLetter, handleCopyCoverLetter };
}
