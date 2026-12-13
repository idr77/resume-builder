import type { ErrorStatePreset } from '../components/Common/ErrorState';
import type { Language } from '../types/resume';
import { getTranslation } from '../i18n/translations';

export type ErrorContext = 'ai' | 'auth' | 'sync' | 'storage' | 'general';

export interface PedagogicalErrorInfo {
  preset: ErrorStatePreset;
  title: string;
  description: string;
}

const RAW_TECHNICAL_PATTERNS: RegExp[] = [
  /failed to fetch/i,
  /networkerror/i,
  /load failed/i,
  /unexpected end of json/i,
  /unexpected token/i,
  /syntaxerror/i,
  /typeerror/i,
  /err_network/i,
  /econnrefused/i,
  /abort/i,
  /http \d{3}/i,
  /status code \d{3}/i,
  /failed to generate content from gemini api/i,
];

/**
 * Classifie un message d'erreur brut vers un préréglage pédagogique `ErrorStatePreset`.
 */
export function classifyErrorPreset(
  message: string,
  context: ErrorContext = 'general'
): ErrorStatePreset {
  const lower = (message || '').toLowerCase();

  if (
    lower.includes('clé api') ||
    lower.includes('api key') ||
    lower.includes('api_key') ||
    lower.includes('apikey') ||
    lower.includes('missing gemini') ||
    lower.includes('aizasy')
  ) {
    return 'missingApiKey';
  }

  if (
    lower.includes('quota') ||
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('too many requests') ||
    lower.includes('trop de requêtes') ||
    lower.includes('mémoire locale') ||
    lower.includes('local storage is full')
  ) {
    return 'quota';
  }

  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('unauthorized') ||
    lower.includes('forbidden') ||
    lower.includes('identifiant') ||
    lower.includes('invalid credentials') ||
    lower.includes('mot de passe') ||
    lower.includes('password') ||
    lower.includes('token') ||
    lower.includes('session') ||
    lower.includes('authentification') ||
    lower.includes('authentication') ||
    lower.includes('already exists') ||
    lower.includes('déjà utilisé') ||
    lower.includes('inscription') ||
    lower.includes('jeton') ||
    lower.includes('expiré') ||
    lower.includes('expired') ||
    lower.includes('réinitialis') ||
    lower.includes('reset')
  ) {
    return 'auth';
  }

  if (
    lower.includes('network') ||
    lower.includes('réseau') ||
    lower.includes('failed to fetch') ||
    lower.includes('load failed') ||
    lower.includes('econnrefused') ||
    lower.includes('timeout') ||
    lower.includes('offline') ||
    lower.includes('hors ligne') ||
    lower.includes('hors-ligne') ||
    lower.includes('cloud') ||
    lower.includes('serveur') ||
    lower.includes('server') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('json')
  ) {
    return 'network';
  }

  if (context === 'auth') {
    return 'auth';
  }

  return 'generic';
}

function isRawTechnicalMessage(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed) return true;
  return RAW_TECHNICAL_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Transforme une erreur technique brute en message pédagogique et rassurant en FR/EN.
 */
export function formatPedagogicalError(
  rawError: unknown,
  lang: Language = 'fr',
  context: ErrorContext = 'general'
): PedagogicalErrorInfo {
  const rawMessage =
    rawError instanceof Error
      ? rawError.message
      : typeof rawError === 'string'
      ? rawError
      : '';

  const preset = classifyErrorPreset(rawMessage, context);
  const t = getTranslation(lang).errorState;

  const titleByPreset: Record<ErrorStatePreset, string> = {
    generic: t.defaultTitle,
    missingApiKey: t.missingApiKeyTitle,
    quota: t.quotaTitle,
    network: t.networkTitle,
    auth: t.authTitle,
  };

  const descriptionByPreset: Record<ErrorStatePreset, string> = {
    generic: t.defaultDescription,
    missingApiKey: t.missingApiKeyDescription,
    quota: t.quotaDescription,
    network: t.networkDescription,
    auth: t.authDescription,
  };

  const trimmed = rawMessage.trim();
  const isFr = lang === 'fr';

  if (preset === 'missingApiKey') {
    return {
      preset,
      title: titleByPreset.missingApiKey,
      description: t.missingApiKeyDescription,
    };
  }

  if (preset === 'quota') {
    const isStorageQuota =
      trimmed.toLowerCase().includes('local') || trimmed.toLowerCase().includes('mémoire');
    return {
      preset,
      title: isStorageQuota
        ? isFr
          ? 'Stockage navigateur saturé'
          : 'Browser storage full'
        : titleByPreset.quota,
      description: isStorageQuota ? trimmed : t.quotaDescription,
    };
  }

  if (preset === 'network') {
    return {
      preset,
      title: titleByPreset.network,
      description:
        context === 'sync'
          ? isFr
            ? 'Le serveur Cloud est momentanément inaccessible. Vos données locales restent intactes et vous pouvez réessayer.'
            : 'The Cloud server is temporarily unreachable. Your local data remains safe and you can try again.'
          : t.networkDescription,
    };
  }

  if (preset === 'auth') {
    const cleanLower = trimmed.toLowerCase();
    const isTechnical = isRawTechnicalMessage(trimmed);
    if (!isTechnical && trimmed.length <= 160 && !cleanLower.includes('http ')) {
      return {
        preset,
        title: titleByPreset.auth,
        description: trimmed,
      };
    }
    return {
      preset,
      title: titleByPreset.auth,
      description: t.authDescription,
    };
  }

  if (!isRawTechnicalMessage(trimmed) && trimmed.length <= 220) {
    return {
      preset,
      title: titleByPreset.generic,
      description: trimmed,
    };
  }

  return {
    preset,
    title: titleByPreset.generic,
    description: descriptionByPreset.generic,
  };
}
