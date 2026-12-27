package com.resumebuilder.service.llm;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import java.util.*;
import java.util.Locale;

@Component("GEMINI")
public class GeminiLlmClient implements LlmClient {

    private final RestClient restClient = RestClient.create();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Override
    public String generateResponse(String systemPrompt, String userPrompt, String apiKey) {
        return generateResponse(systemPrompt, userPrompt, apiKey, "gemini-4-hydrogen");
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
        String url = "https://generativelanguage.googleapis.com/v1beta/models/" + activeModel + ":generateContent?key=" + apiKey;
        
        try {
            String jsonPayload = buildGeminiPayload(systemPrompt, userPrompt, attachments);

            String rawResponse = restClient.post()
                .uri(url)
                .header("Content-Type", "application/json")
                .body(jsonPayload)
                .retrieve()
                .body(String.class);

            // Extract the generated text from Gemini's nested response structure:
            // candidates[0].content.parts[0].text
            Map<String, Object> responseMap = objectMapper.readValue(rawResponse, Map.class);
            List<Map<String, Object>> candidates = (List<Map<String, Object>>) responseMap.get("candidates");
            if (candidates != null && !candidates.isEmpty()) {
                Map<String, Object> candidate = candidates.get(0);
                Map<String, Object> content = (Map<String, Object>) candidate.get("content");
                if (content != null) {
                    List<Map<String, Object>> respParts = (List<Map<String, Object>>) content.get("parts");
                    if (respParts != null && !respParts.isEmpty()) {
                        return (String) respParts.get(0).get("text");
                    }
                }
            }
            return rawResponse; // Return raw as fallback
        } catch (Exception ex) {
            throw new RuntimeException("Gemini API call failed: " + ex.getMessage(), ex);
        }
    }

    String buildGeminiPayload(
            String systemPrompt,
            String userPrompt,
            List<LlmAttachment> attachments
    ) throws Exception {
        Map<String, Object> requestBody = new HashMap<>();

        List<Map<String, Object>> contents = new ArrayList<>();
        Map<String, Object> contentMap = new HashMap<>();
        List<Map<String, Object>> parts = new ArrayList<>();

        Map<String, Object> partMap = new HashMap<>();
        partMap.put("text", userPrompt != null ? userPrompt : "");
        parts.add(partMap);

        if (attachments != null) {
            for (LlmAttachment attachment : attachments) {
                if (attachment != null
                        && attachment.mimeType() != null && !attachment.mimeType().isBlank()
                        && attachment.data() != null && !attachment.data().isBlank()) {
                    Map<String, Object> inlineData = new HashMap<>();
                    inlineData.put("mimeType", attachment.mimeType());
                    inlineData.put("data", attachment.data());
                    Map<String, Object> mediaPart = new HashMap<>();
                    mediaPart.put("inlineData", inlineData);
                    parts.add(mediaPart);
                }
            }
        }

        contentMap.put("parts", parts);
        contents.add(contentMap);
        requestBody.put("contents", contents);

        if (systemPrompt != null && !systemPrompt.trim().isEmpty()) {
            Map<String, Object> systemInstruction = new HashMap<>();
            List<Map<String, Object>> sysParts = new ArrayList<>();
            Map<String, Object> sysPartMap = new HashMap<>();
            sysPartMap.put("text", systemPrompt);
            sysParts.add(sysPartMap);
            systemInstruction.put("parts", sysParts);
            requestBody.put("systemInstruction", systemInstruction);
        }

        return objectMapper.writeValueAsString(requestBody);
    }

    String resolveModel(String requestedModel) {
        if (requestedModel == null || requestedModel.isBlank()) {
            return "gemini-4-hydrogen";
        }
        String trimmed = requestedModel.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);
        // Guard against an OpenAI/Groq/Anthropic model ID being forwarded to Gemini.
        if (lower.startsWith("gpt-")
                || lower.startsWith("o1")
                || lower.startsWith("o3")
                || lower.startsWith("claude-")
                || lower.startsWith("llama-")) {
            return "gemini-4-hydrogen";
        }
        return trimmed;
    }

    private static final List<String> EXCLUDED_GEMINI_TOKENS = List.of(
            "embedding", "imagen", "veo", "tts", "aqa", "robotics", "computer-use", "audio"
    );

    @Override
    public List<LlmModelInfo> listModels(String apiKey) {
        if (apiKey == null || apiKey.isBlank()) {
            return List.of();
        }
        try {
            List<LlmModelInfo> result = new ArrayList<>();
            Set<String> seen = new LinkedHashSet<>();
            String pageToken = null;
            for (int page = 0; page < 2; page++) {
                String url = "https://generativelanguage.googleapis.com/v1beta/models?key=" + apiKey.trim() + "&pageSize=100";
                if (pageToken != null && !pageToken.isBlank()) {
                    url += "&pageToken=" + pageToken;
                }
                String rawResponse = restClient.get()
                        .uri(url)
                        .retrieve()
                        .body(String.class);
                if (rawResponse == null || rawResponse.isBlank()) {
                    break;
                }
                Map<String, Object> parsed = objectMapper.readValue(rawResponse, Map.class);
                for (LlmModelInfo info : parseGeminiModelsMap(parsed)) {
                    if (seen.add(info.id())) {
                        result.add(info);
                    }
                }
                Object nextToken = parsed.get("nextPageToken");
                pageToken = nextToken instanceof String s ? s : null;
                if (pageToken == null || pageToken.isBlank()) {
                    break;
                }
            }
            return result;
        } catch (Exception ex) {
            throw new RuntimeException("Impossible de récupérer les modèles Gemini.", ex);
        }
    }

    @SuppressWarnings("unchecked")
    List<LlmModelInfo> parseModelsResponse(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return List.of();
        }
        try {
            Map<String, Object> parsed = objectMapper.readValue(rawJson, Map.class);
            return parseGeminiModelsMap(parsed);
        } catch (Exception ex) {
            return List.of();
        }
    }

    @SuppressWarnings("unchecked")
    private List<LlmModelInfo> parseGeminiModelsMap(Map<String, Object> responseMap) {
        if (responseMap == null) {
            return List.of();
        }
        Object rawModels = responseMap.get("models");
        if (!(rawModels instanceof List<?> models)) {
            return List.of();
        }
        List<LlmModelInfo> result = new ArrayList<>();
        for (Object item : models) {
            if (!(item instanceof Map<?, ?> map)) {
                continue;
            }
            Object rawName = map.get("name");
            if (!(rawName instanceof String name) || name.isBlank()) {
                continue;
            }
            Object rawMethods = map.get("supportedGenerationMethods");
            if (!(rawMethods instanceof List<?> methods) || !methods.contains("generateContent")) {
                continue;
            }
            String id = name.startsWith("models/") ? name.substring("models/".length()) : name;
            String lower = id.toLowerCase(Locale.ROOT);
            if (!lower.startsWith("gemini-")) {
                continue;
            }
            boolean excluded = EXCLUDED_GEMINI_TOKENS.stream().anyMatch(lower::contains);
            if (excluded) {
                continue;
            }
            String displayName = map.get("displayName") instanceof String dn && !dn.isBlank() ? dn.trim() : id;
            String description = map.get("description") instanceof String d ? d.trim() : "";
            result.add(new LlmModelInfo(id, displayName, description));
        }
        return result;
    }

    public String getDefaultModel() {
        return "gemini-4-hydrogen";
    }

    @Override
    public int estimateTokenCost(String input, String output) {
        // Safe character-based fallback (1 token ~ 4 characters in English/French)
        return (input.length() + output.length()) / 4;
    }
}
