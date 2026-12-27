package com.resumebuilder.service.llm;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class GeminiLlmClientTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @SuppressWarnings("unchecked")
    void buildGeminiPayloadIncludesTextAndInlineImageAttachments() throws Exception {
        GeminiLlmClient client = new GeminiLlmClient();
        String json = client.buildGeminiPayload(
                "System prompt",
                "Analyse cette offre",
                List.of(new LlmAttachment("image/jpeg", "ZmFrZS1pbWFnZQ==", "offre.jpg"))
        );

        Map<String, Object> body = objectMapper.readValue(json, Map.class);
        List<Map<String, Object>> contents = (List<Map<String, Object>>) body.get("contents");
        assertNotNull(contents);
        assertEquals(1, contents.size());

        List<Map<String, Object>> parts = (List<Map<String, Object>>) contents.get(0).get("parts");
        assertEquals(2, parts.size());
        assertEquals("Analyse cette offre", parts.get(0).get("text"));

        Map<String, Object> inlineData = (Map<String, Object>) parts.get(1).get("inlineData");
        assertNotNull(inlineData);
        assertEquals("image/jpeg", inlineData.get("mimeType"));
        assertEquals("ZmFrZS1pbWFnZQ==", inlineData.get("data"));
    }

    @Test
    void parseModelsResponseFiltersOutNonChatAndUnsupportedModels() {
        GeminiLlmClient client = new GeminiLlmClient();
        String json = """
                {
                  "models": [
                    {
                      "name": "models/gemini-4-hydrogen",
                      "displayName": "Gemini 4 Hydrogen",
                      "description": "Fast next-gen model",
                      "supportedGenerationMethods": ["generateContent"]
                    },
                    {
                      "name": "models/gemini-embedding-001",
                      "displayName": "Gemini Embedding",
                      "supportedGenerationMethods": ["embedContent"]
                    },
                    {
                      "name": "models/imagen-3.0-generate-002",
                      "displayName": "Imagen 3",
                      "supportedGenerationMethods": ["generateContent"]
                    },
                    {
                      "name": "models/gemini-5-preview",
                      "displayName": "Gemini 5 Preview",
                      "description": "Future release",
                      "supportedGenerationMethods": ["generateContent", "countTokens"]
                    }
                  ]
                }
                """;

        List<LlmModelInfo> parsed = client.parseModelsResponse(json);
        assertEquals(2, parsed.size());
        assertEquals("gemini-4-hydrogen", parsed.get(0).id());
        assertEquals("Gemini 4 Hydrogen", parsed.get(0).name());
        assertEquals("gemini-5-preview", parsed.get(1).id());
        assertEquals("Gemini 5 Preview", parsed.get(1).name());
    }
}
