import { apiService } from './apiService';
import { callLlmDirect, getActiveApiKey, getSelectedLlmProvider } from './llmApiService';

export interface FeatureLlmOptions {
  temperature?: number;
  responseMimeType?: string;
  /** Usage label forwarded to the Cloud AI gateway (e.g. INTERVIEW_SIMULATOR). */
  feature?: string;
}

/**
 * Appelle le LLM pour une fonctionnalité produit :
 * - en mode Cloud connecté : proxy sécurisé `/api/llm/proxy` (quota/plan gérés côté serveur) ;
 * - sinon : appel direct BYOK avec la clé personnelle active.
 * Lève une erreur explicite si aucune clé/Cloud n'est disponible.
 */
export async function callFeatureLlm(
  systemPrompt: string,
  userPrompt: string,
  options: FeatureLlmOptions = {}
): Promise<string> {
  const online = await apiService.checkHealth();
  const isCloudConnected = online && apiService.isLoggedIn();
  const apiKey = getActiveApiKey();

  if (isCloudConnected) {
    return apiService.proxyLlm(
      systemPrompt,
      userPrompt,
      getSelectedLlmProvider(),
      undefined,
      undefined,
      options.feature || 'FEATURE_AI'
    );
  }

  if (!apiKey) {
    throw new Error(
      'AI API key missing. Add a key in Settings or connect to a Cloud account.'
    );
  }

  return callLlmDirect({
    systemPrompt,
    userPrompt,
    apiKey,
    temperature: options.temperature ?? 0.5,
    responseMimeType: options.responseMimeType,
  });
}
