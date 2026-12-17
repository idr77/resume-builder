package com.resumebuilder.service.llm;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Anthropic Claude provider using the Messages API.
 */
@Component("ANTHROPIC")
public class AnthropicLlmClient implements LlmClient {

    private final RestClient restClient = RestClient.create();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String baseUrl;
    private final String defaultModel;

    public AnthropicLlmClient(
            @Value("${app.ai.anthropic-base-url:https://api.anthropic.com/v1/messages}") String baseUrl,
            @Value("${app.ai.anthropic-default-model:claude-sonnet-4-5}") String defaultModel
    ) {
        this.baseUrl = (baseUrl != null && !baseUrl.isBlank())
                ? baseUrl.trim()
                : "https://api.anthropic.com/v1/messages";
        this.defaultModel = (defaultModel != null && !defaultModel.isBlank())
                ? defaultModel.trim()
                : "claude-sonnet-4-5";
    }

    @Override
    public String generateResponse(String systemPrompt, String userPrompt, String apiKey) {
        return generateResponse(systemPrompt, userPrompt, apiKey, defaultModel, List.of());
    }

    @Override
    public String generateResponse(String systemPrompt, String userPrompt, String apiKey, String model) {
        return generateResponse(systemPrompt, userPrompt, apiKey, model, List.of());
    }

    @Override
    public String generateResponse(
            String systemPrompt,
            String userPrompt,
            String apiKey,
            String model,
            List<LlmAttachment> attachments
    ) {
        try {
            String jsonPayload = buildAnthropicPayload(systemPrompt, userPrompt, model, attachments);

            String rawResponse = restClient.post()
                    .uri(baseUrl)
                    .header("x-api-key", apiKey)
                    .header("anthropic-version", "2023-06-01")
                    .header("Content-Type", "application/json")
                    .body(jsonPayload)
                    .retrieve()
                    .body(String.class);

            Map<String, Object> responseMap = objectMapper.readValue(rawResponse, Map.class);
            List<Map<String, Object>> contentBlocks = asMapList(responseMap.get("content"));
            if (contentBlocks != null) {
                StringBuilder sb = new StringBuilder();
                for (Map<String, Object> block : contentBlocks) {
                    if (block != null && "text".equals(block.get("type")) && block.get("text") instanceof String text) {
                        if (sb.length() > 0) {
                            sb.append('\n');
                        }
                        sb.append(text);
                    }
                }
                if (sb.length() > 0) {
                    return sb.toString();
                }
            }
            return rawResponse;
        } catch (Exception ex) {
            throw new RuntimeException("Anthropic API call failed: " + ex.getMessage(), ex);
        }
    }

    String buildAnthropicPayload(
            String systemPrompt,
            String userPrompt,
            String model,
            List<LlmAttachment> attachments
    ) throws Exception {
        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("model", resolveModel(model));
        requestBody.put("max_tokens", 4096);
        requestBody.put("temperature", 0.7);

        if (systemPrompt != null && !systemPrompt.trim().isEmpty()) {
            requestBody.put("system", systemPrompt);
        }

        List<Map<String, Object>> contentBlocks = new ArrayList<>();
        Map<String, Object> textBlock = new HashMap<>();
        textBlock.put("type", "text");
        textBlock.put("text", userPrompt != null ? userPrompt : "");
        contentBlocks.add(textBlock);

        if (attachments != null) {
            for (LlmAttachment attachment : attachments) {
                if (attachment != null
                        && attachment.mimeType() != null
                        && attachment.mimeType().startsWith("image/")
                        && attachment.data() != null
                        && !attachment.data().isBlank()) {
                    Map<String, Object> source = new HashMap<>();
                    source.put("type", "base64");
                    source.put("media_type", attachment.mimeType());
                    source.put("data", attachment.data());

                    Map<String, Object> imageBlock = new HashMap<>();
                    imageBlock.put("type", "image");
                    imageBlock.put("source", source);
                    contentBlocks.add(imageBlock);
                }
            }
        }

        Map<String, Object> userMessage = new HashMap<>();
        userMessage.put("role", "user");
        userMessage.put("content", contentBlocks);
        requestBody.put("messages", List.of(userMessage));

        return objectMapper.writeValueAsString(requestBody);
    }

    String resolveModel(String requestedModel) {
        if (requestedModel == null || requestedModel.isBlank()) {
            return defaultModel;
        }
        String trimmed = requestedModel.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (lower.startsWith("gemini-") || lower.startsWith("gpt-")) {
            return defaultModel;
        }
        return trimmed;
    }

    public String getDefaultModel() {
        return defaultModel;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> asMapList(Object value) {
        return value instanceof List<?> list ? (List<Map<String, Object>>) list : null;
    }

    @Override
    public int estimateTokenCost(String input, String output) {
        return (input.length() + output.length()) / 4;
    }
}
