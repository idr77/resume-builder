package com.resumebuilder.service.llm;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class OpenAiCompatibleLlmClientTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @SuppressWarnings("unchecked")
    void openAiPayloadIncludesSystemUserAndImageAttachment() throws Exception {
        OpenAiLlmClient client = new OpenAiLlmClient("https://api.openai.com/v1/", "gpt-4o-mini");
        String json = client.buildChatPayload(
                "System prompt",
                "Analyse cette offre",
                "gpt-4o-mini",
                List.of(new LlmAttachment("image/jpeg", "ZmFrZS1pbWFnZQ==", "offre.jpg"))
        );

        Map<String, Object> body = objectMapper.readValue(json, Map.class);
        assertEquals("gpt-4o-mini", body.get("model"));

        List<Map<String, Object>> messages = (List<Map<String, Object>>) body.get("messages");
        assertEquals(2, messages.size());
        assertEquals("system", messages.get(0).get("role"));
        assertEquals("System prompt", messages.get(0).get("content"));
        assertEquals("user", messages.get(1).get("role"));

        List<Map<String, Object>> content = (List<Map<String, Object>>) messages.get(1).get("content");
        assertEquals(2, content.size());
        assertEquals("text", content.get(0).get("type"));
        assertEquals("Analyse cette offre", content.get(0).get("text"));
        assertEquals("image_url", content.get(1).get("type"));
        Map<String, Object> imageUrl = (Map<String, Object>) content.get(1).get("image_url");
        assertEquals("data:image/jpeg;base64,ZmFrZS1pbWFnZQ==", imageUrl.get("url"));
    }

    @Test
    void openAiPayloadUsesPlainStringWhenNoImageAttachments() throws Exception {
        OpenAiLlmClient client = new OpenAiLlmClient("https://api.openai.com/v1", "gpt-4o-mini");
        String json = client.buildChatPayload(null, "Bonjour", "", List.of());

        Map<String, Object> body = objectMapper.readValue(json, Map.class);
        assertEquals("gpt-4o-mini", body.get("model"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> messages = (List<Map<String, Object>>) body.get("messages");
        assertEquals(1, messages.size());
        assertEquals("Bonjour", messages.get(0).get("content"));
    }

    @Test
    void groqClientUsesGroqDefaultsAndRemapsGeminiModelIds() {
        GroqLlmClient client = new GroqLlmClient("https://api.groq.com/openai/v1", "llama-3.3-70b-versatile");
        assertEquals("llama-3.3-70b-versatile", client.resolveModel(null));
        assertEquals("llama-3.3-70b-versatile", client.resolveModel("gemini-4-hydrogen"));
        assertEquals("llama-3.1-8b-instant", client.resolveModel("llama-3.1-8b-instant"));
        assertEquals("llama-3.3-70b-versatile", client.getDefaultModel());
    }

    @Test
    void parseModelsResponseFiltersAudioAndInactiveModelsOnOfficialHosts() {
        GroqLlmClient client = new GroqLlmClient("https://api.groq.com/openai/v1", "llama-3.3-70b-versatile");
        String json = """
                {
                  "data": [
                    { "id": "llama-3.3-70b-versatile", "active": true },
                    { "id": "whisper-large-v3", "active": true },
                    { "id": "deprecated-model", "active": false },
                    { "id": "qwen-qwq-32b", "active": true }
                  ]
                }
                """;
        List<LlmModelInfo> models = client.parseModelsResponse(json);
        assertEquals(2, models.size());
        assertEquals("llama-3.3-70b-versatile", models.get(0).id());
        assertEquals("qwen-qwq-32b", models.get(1).id());
    }

    @Test
    void parseModelsResponseKeepsCustomHostModelsUnfiltered() {
        OpenAiLlmClient client = new OpenAiLlmClient("https://my-ollama.example/v1", "llama3");
        String json = """
                {
                  "data": [
                    { "id": "my-custom-whisper-chat" },
                    { "id": "mistral-small" }
                  ]
                }
                """;
        List<LlmModelInfo> models = client.parseModelsResponse(json);
        assertEquals(2, models.size());
    }
}
