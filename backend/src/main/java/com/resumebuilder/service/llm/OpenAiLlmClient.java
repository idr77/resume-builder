package com.resumebuilder.service.llm;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * OpenAI provider (also compatible with any OpenAI Chat Completions endpoint
 * configured through {@code OPENAI_BASE_URL}).
 */
@Component("OPENAI")
public class OpenAiLlmClient extends OpenAiCompatibleLlmClient {

    public OpenAiLlmClient(
            @Value("${app.ai.openai-base-url:https://api.openai.com/v1}") String baseUrl,
            @Value("${app.ai.openai-default-model:gpt-4o-mini}") String defaultModel
    ) {
        super("OpenAI", baseUrl, defaultModel);
    }
}
