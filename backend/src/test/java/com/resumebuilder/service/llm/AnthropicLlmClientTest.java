package com.resumebuilder.service.llm;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class AnthropicLlmClientTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @SuppressWarnings("unchecked")
    void buildAnthropicPayloadIncludesSystemTextAndImageBlocks() throws Exception {
        AnthropicLlmClient client = new AnthropicLlmClient(
                "https://api.anthropic.com/v1/messages",
                "claude-sonnet-4-5"
        );
        String json = client.buildAnthropicPayload(
                "System prompt",
                "Analyse cette offre",
                null,
                List.of(new LlmAttachment("image/png", "ZmFrZS1wbmc=", "offre.png"))
        );

        Map<String, Object> body = objectMapper.readValue(json, Map.class);
        assertEquals("claude-sonnet-4-5", body.get("model"));
        assertEquals(4096, body.get("max_tokens"));
        assertEquals("System prompt", body.get("system"));

        List<Map<String, Object>> messages = (List<Map<String, Object>>) body.get("messages");
        assertEquals(1, messages.size());
        assertEquals("user", messages.get(0).get("role"));

        List<Map<String, Object>> content = (List<Map<String, Object>>) messages.get(0).get("content");
        assertEquals(2, content.size());
        assertEquals("text", content.get(0).get("type"));
        assertEquals("Analyse cette offre", content.get(0).get("text"));

        assertEquals("image", content.get(1).get("type"));
        Map<String, Object> source = (Map<String, Object>) content.get(1).get("source");
        assertEquals("base64", source.get("type"));
        assertEquals("image/png", source.get("media_type"));
        assertEquals("ZmFrZS1wbmc=", source.get("data"));
    }

    @Test
    void anthropicClientRemapsForeignModelIds() {
        AnthropicLlmClient client = new AnthropicLlmClient(null, null);
        assertEquals("claude-sonnet-4-5", client.resolveModel(null));
        assertEquals("claude-sonnet-4-5", client.resolveModel("gemini-4-hydrogen"));
        assertEquals("claude-sonnet-4-5", client.resolveModel("gpt-4o"));
        assertEquals("claude-haiku-4-5", client.resolveModel("claude-haiku-4-5"));
    }

    @Test
    void parseModelsResponseExtractsIdAndDisplayName() {
        AnthropicLlmClient client = new AnthropicLlmClient(null, null);
        String json = """
                {
                  "data": [
                    { "id": "claude-sonnet-4-5", "display_name": "Claude Sonnet 4.5" },
                    { "id": "claude-opus-4-6" }
                  ]
                }
                """;
        List<LlmModelInfo> models = client.parseModelsResponse(json);
        assertEquals(2, models.size());
        assertEquals("claude-sonnet-4-5", models.get(0).id());
        assertEquals("Claude Sonnet 4.5", models.get(0).name());
        assertEquals("claude-opus-4-6", models.get(1).id());
        assertEquals("claude-opus-4-6", models.get(1).name());
    }
}
