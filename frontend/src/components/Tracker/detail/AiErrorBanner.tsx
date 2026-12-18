import { Settings } from 'lucide-react';
import { formatPedagogicalError } from '../../../utils/errorHelpers';
import { ErrorState } from '../../Common/ErrorState';
import { getTranslation } from '../../../i18n/translations';

interface Props {
  aiError: string;
  language: 'en' | 'fr';
  isFrench: boolean;
  onOpenSettings?: () => void;
  setAiError: (value: string) => void;
}

export default function AiErrorBanner({
  aiError,
  language,
  onOpenSettings,
  setAiError,
}: Props) {
  const t = getTranslation(language).trackerDetail;
  if (!aiError) return null;
  const resolved = formatPedagogicalError(aiError, language, 'ai');
  return (
    <ErrorState
      compact
      lang={language}
      preset={resolved.preset}
      title={resolved.title}
      description={resolved.description}
      action={
        resolved.preset === 'missingApiKey' && onOpenSettings
          ? {
              label: t.openSettings,
              icon: Settings,
              onClick: onOpenSettings,
            }
          : undefined
      }
      onDismiss={() => setAiError('')}
    />
  );
}
