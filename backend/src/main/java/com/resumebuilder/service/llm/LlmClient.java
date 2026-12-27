package com.resumebuilder.service.llm;

import java.util.List;

public interface LlmClient {
    /**
     * Envoie une requête à l'IA spécifiée et retourne sa réponse.
     * @param systemPrompt Instructions système.
     * @param userPrompt Données de l'utilisateur (CV, offre).
     * @param apiKey Clé API à utiliser (système ou utilisateur déchiffrée).
     * @return La réponse générée.
     */
    String generateResponse(String systemPrompt, String userPrompt, String apiKey);
    
    default String generateResponse(String systemPrompt, String userPrompt, String apiKey, String model) {
        return generateResponse(systemPrompt, userPrompt, apiKey);
    }

    default String generateResponse(
            String systemPrompt,
            String userPrompt,
            String apiKey,
            String model,
            List<LlmAttachment> attachments
    ) {
        return generateResponse(systemPrompt, userPrompt, apiKey, model);
    }
    
    /**
     * Récupère dynamiquement la liste des modèles disponibles auprès du fournisseur.
     */
    default List<LlmModelInfo> listModels(String apiKey) {
        return List.of();
    }

    /**
     * Estime le coût en jetons d'une requête/réponse.
     */
    int estimateTokenCost(String input, String output);
}
