import { useState } from 'react';
import type { ScopedToastResult } from '../../Common/ToastContext';
import { getTranslation } from '../../../i18n/translations';

interface Args {
  coverLetterText: string;
  isFrench: boolean;
  pushToast: ScopedToastResult['pushToast'];
}

export function useCoverLetterCopy({ coverLetterText, isFrench, pushToast }: Args) {
  const t = getTranslation(isFrench ? 'fr' : 'en').trackerDetail;
  const [copiedCoverLetter, setCopiedCoverLetter] = useState(false);

  const handleCopyCoverLetter = async () => {
    if (!coverLetterText.trim()) return;
    try {
      await navigator.clipboard.writeText(coverLetterText);
      setCopiedCoverLetter(true);
      setTimeout(() => setCopiedCoverLetter(false), 2000);
      pushToast({
        variant: 'success',
        message: t.coverLetterCopied,
      });
    } catch {
      pushToast({
        variant: 'error',
        message: t.couldNotCopyCoverLetterClipboard,
      });
    }
  };

  return { copiedCoverLetter, setCopiedCoverLetter, handleCopyCoverLetter };
}
