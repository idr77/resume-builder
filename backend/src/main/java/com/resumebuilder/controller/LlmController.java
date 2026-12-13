package com.resumebuilder.controller;

import com.resumebuilder.service.AiGatewayService;
import com.resumebuilder.service.llm.LlmAttachment;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/llm")
public class LlmController {

    private static final int MAX_PROXY_ATTACHMENTS = 5;
    private final AiGatewayService aiGatewayService;

    public LlmController(AiGatewayService aiGatewayService) {
        this.aiGatewayService = aiGatewayService;
    }

    private UUID getAuthenticatedUserId() {
        String userIdStr = (String) SecurityContextHolder.getContext().getAuthentication().getCredentials();
        return UUID.fromString(userIdStr);
    }

    private static String asString(Object value) {
        return value instanceof String s ? s : null;
    }

    @SuppressWarnings("unchecked")
    private static List<LlmAttachment> parseAttachments(Object rawAttachments) {
        if (!(rawAttachments instanceof List<?> items)) {
            return List.of();
        }
        List<LlmAttachment> parsed = new ArrayList<>();
        for (Object item : items) {
            if (parsed.size() >= MAX_PROXY_ATTACHMENTS) {
                break;
            }
            if (!(item instanceof Map<?, ?> map)) {
                continue;
            }
            String mimeType = asString(map.get("mimeType"));
            String data = asString(map.get("data"));
            String name = asString(map.get("name"));
            if (mimeType != null && mimeType.startsWith("image/")
                    && data != null && !data.isBlank()) {
                parsed.add(new LlmAttachment(mimeType.trim(), data.trim(), name));
            }
        }
        return parsed;
    }

    @PostMapping("/apikey")
    public ResponseEntity<?> saveApiKey(@RequestBody Map<String, String> payload) {
        UUID userId = getAuthenticatedUserId();
        String apiKey = payload.get("apiKey");
        String provider = payload.getOrDefault("provider", "GEMINI");
        if (apiKey != null && !apiKey.trim().isEmpty()) {
            aiGatewayService.saveUserApiKey(userId, provider, apiKey.trim());
        }
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/proxy")
    public ResponseEntity<?> proxyAiRequest(@RequestBody Map<String, Object> payload) {
        UUID userId = getAuthenticatedUserId();
        String systemPrompt = asString(payload.get("systemPrompt"));
        String userPrompt = asString(payload.get("userPrompt"));
        String rawProvider = asString(payload.get("provider"));
        String provider = (rawProvider != null && !rawProvider.isBlank()) ? rawProvider : "GEMINI";
        String apiKey = asString(payload.get("apiKey"));
        String model = asString(payload.get("model"));
        List<LlmAttachment> attachments = parseAttachments(payload.get("attachments"));

        if ((userPrompt == null || userPrompt.trim().isEmpty()) && attachments.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Le paramètre userPrompt est obligatoire."));
        }

        try {
            if (apiKey != null && !apiKey.trim().isEmpty()) {
                aiGatewayService.saveUserApiKey(userId, provider, apiKey.trim());
            }
            String aiResponse = aiGatewayService.requestAiService(
                userId,
                systemPrompt,
                userPrompt != null ? userPrompt : "",
                provider,
                model,
                attachments
            );
            return ResponseEntity.ok(Map.of("response", aiResponse));
        } catch (IllegalStateException ex) {
            // Insufficient quota (tokens balance exhausted)
            return ResponseEntity.status(402).body(Map.of("error", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.status(500).body(Map.of("error", "L'appel de l'API d'IA a échoué: " + ex.getMessage()));
        }
    }
}
