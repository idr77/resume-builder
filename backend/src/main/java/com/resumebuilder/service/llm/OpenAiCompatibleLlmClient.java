package com.resumebuilder.service.llm;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Shared implementation for OpenAI-compatible Chat Completions providers
 * (OpenAI, Groq, or any endpoint exposing POST {baseUrl}/chat/completions).
 */
public abstract class OpenAiCompatibleLlmClient implements LlmClient {

    private final RestClient restClient = RestClient.create();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String providerLabel;
    private final String baseUrl;
    private final String defaultModel;

    protected OpenAiCompatibleLlmClient(String providerLabel, String baseUrl, String defaultModel) {
        this.providerLabel = providerLabel;
        this.baseUrl = stripTrailingSlash(baseUrl);
        this.defaultModel = defaultModel;
    }

    private static String stripTrailingSlash(String value) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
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
        String activeModel = resolveModel(model);
        String url = baseUrl + "/chat/completions";

        try {
            String jsonPayload = buildChatPayload(systemPrompt, userPrompt, activeModel, attachments);

            String rawResponse = restClient.post()
                    .uri(url)
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .body(jsonPayload)
                    .retrieve()
                    .body(String.class);

            Map<String, Object> responseMap = objectMapper.readValue(rawResponse, Map.class);
            List<Map<String, Object>> choices = asMapList(responseMap.get("choices"));
            if (choices != null && !choices.isEmpty()) {
                Map<String, Object> message = asMap(choices.get(0).get("message"));
                if (message != null) {
                    String content = extractContent(message.get("content"));
                    if (content != null) {
                        return content;
                    }
                }
            }
            return rawResponse;
        } catch (Exception ex) {
            throw new RuntimeException(providerLabel + " API call failed: " + ex.getMessage(), ex);
        }
    }

    String buildChatPayload(
            String systemPrompt,
            String userPrompt,
            String model,
            List<LlmAttachment> attachments
    ) throws Exception {
        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("model", resolveModel(model));

        List<Map<String, Object>> messages = new ArrayList<>();

        if (systemPrompt != null && !systemPrompt.trim().isEmpty()) {
            Map<String, Object> systemMessage = new HashMap<>();
            systemMessage.put("role", "system");
            systemMessage.put("content", systemPrompt);
            messages.add(systemMessage);
        }

        Map<String, Object> userMessage = new HashMap<>();
        userMessage.put("role", "user");

        List<LlmAttachment> imageAttachments = validImageAttachments(attachments);
        if (imageAttachments.isEmpty()) {
            userMessage.put("content", userPrompt != null ? userPrompt : "");
        } else {
            List<Map<String, Object>> contentParts = new ArrayList<>();
            Map<String, Object> textPart = new HashMap<>();
            textPart.put("type", "text");
            textPart.put("text", userPrompt != null ? userPrompt : "");
            contentParts.add(textPart);

            for (LlmAttachment attachment : imageAttachments) {
                Map<String, Object> imageUrl = new HashMap<>();
                imageUrl.put("url", "data:" + attachment.mimeType() + ";base64," + attachment.data());

                Map<String, Object> imagePart = new HashMap<>();
                imagePart.put("type", "image_url");
                imagePart.put("image_url", imageUrl);
                contentParts.add(imagePart);
            }
            userMessage.put("content", contentParts);
        }

        messages.add(userMessage);
        requestBody.put("messages", messages);
        requestBody.put("temperature", 0.7);

        return objectMapper.writeValueAsString(requestBody);
    }

    String resolveModel(String requestedModel) {
        if (requestedModel == null || requestedModel.isBlank()) {
            return defaultModel;
        }
        String trimmed = requestedModel.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);
        // Guard against a Gemini/Anthropic model ID being forwarded to an OpenAI-compatible provider.
        if (lower.startsWith("gemini-") || lower.startsWith("claude-")) {
            return defaultModel;
        }
        return trimmed;
    }

    private static final List<String> EXCLUDED_OPENAI_TOKENS = List.of(
            "whisper", "tts", "dall-e", "embedding", "text-embedding",
            "babbage", "davinci", "moderation", "omni-moderation",
            "audio", "realtime", "transcribe", "image", "sora",
            "playai", "guard", "safeguard", "orpheus", "prompt-guard"
    );

    @Override
    public List<LlmModelInfo> listModels(String apiKey) {
        if (apiKey == null || apiKey.isBlank()) {
            return List.of();
        }
        String url = baseUrl + "/models";
        try {
            String rawResponse = restClient.get()
                    .uri(url)
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .retrieve()
                    .body(String.class);
            return parseModelsResponse(rawResponse);
        } catch (Exception ex) {
            throw new RuntimeException("Impossible de récupérer les modèles " + providerLabel + ".", ex);
        }
    }

    @SuppressWarnings("unchecked")
    List<LlmModelInfo> parseModelsResponse(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return List.of();
        }
        try {
            Map<String, Object> responseMap = objectMapper.readValue(rawJson, Map.class);
            List<Map<String, Object>> data = asMapList(responseMap.get("data"));
            if (data == null) {
                return List.of();
            }
            boolean isOfficialHost = baseUrl.contains("api.openai.com") || baseUrl.contains("api.groq.com");
            List<LlmModelInfo> result = new ArrayList<>();
            java.util.Set<String> seen = new java.util.LinkedHashSet<>();
            for (Map<String, Object> item : data) {
                if (item == null || !(item.get("id") instanceof String id) || id.isBlank()) {
                    continue;
                }
                if (Boolean.FALSE.equals(item.get("active"))) {
                    continue;
                }
                String trimmedId = id.trim();
                String lower = trimmedId.toLowerCase(Locale.ROOT);
                if (isOfficialHost && EXCLUDED_OPENAI_TOKENS.stream().anyMatch(lower::contains)) {
                    continue;
                }
                if (seen.add(trimmedId)) {
                    result.add(new LlmModelInfo(trimmedId, trimmedId, ""));
                }
            }
            result.sort(java.util.Comparator.comparing(LlmModelInfo::id));
            return result;
        } catch (Exception ex) {
            return List.of();
        }
    }

    public String getDefaultModel() {
        return defaultModel;
    }

    private static List<LlmAttachment> validImageAttachments(List<LlmAttachment> attachments) {
        List<LlmAttachment> valid = new ArrayList<>();
        if (attachments == null) {
            return valid;
        }
        for (LlmAttachment attachment : attachments) {
            if (attachment != null
                    && attachment.mimeType() != null
                    && attachment.mimeType().startsWith("image/")
                    && attachment.data() != null
                    && !attachment.data().isBlank()) {
                valid.add(attachment);
            }
        }
        return valid;
    }

    private String extractContent(Object content) {
        if (content instanceof String s) {
            return s;
        }
        if (content instanceof List<?> parts) {
            StringBuilder sb = new StringBuilder();
            for (Object part : parts) {
                if (part instanceof Map<?, ?> map && map.get("text") instanceof String text) {
                    if (sb.length() > 0) {
                        sb.append('\n');
                    }
                    sb.append(text);
                }
            }
            return sb.length() > 0 ? sb.toString() : null;
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> asMapList(Object value) {
        return value instanceof List<?> list ? (List<Map<String, Object>>) list : null;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return value instanceof Map<?, ?> map ? (Map<String, Object>) map : null;
    }

    @Override
    public int estimateTokenCost(String input, String output) {
        return (input.length() + output.length()) / 4;
    }
}
