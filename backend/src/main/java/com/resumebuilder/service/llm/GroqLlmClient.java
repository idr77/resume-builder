package com.resumebuilder.service.llm;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Groq provider (OpenAI-compatible API offering free-tier models, suitable as
 * the server-funded fallback for Free users).
 */
@Component("GROQ")
public class GroqLlmClient extends OpenAiCompatibleLlmClient {

    public GroqLlmClient(
            @Value("${app.ai.groq-base-url:https://api.groq.com/openai/v1}") String baseUrl,
            @Value("${app.ai.groq-default-model:llama-3.3-70b-versatile}") String defaultModel
    ) {
        super("Groq", baseUrl, defaultModel);
    }
}
