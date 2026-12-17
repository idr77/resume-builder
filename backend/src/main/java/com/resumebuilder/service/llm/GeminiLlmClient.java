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

    public String getDefaultModel() {
        return "gemini-4-hydrogen";
    }

    @Override
    public int estimateTokenCost(String input, String output) {
        // Safe character-based fallback (1 token ~ 4 characters in English/French)
        return (input.length() + output.length()) / 4;
    }
}
