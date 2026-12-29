package com.resumebuilder.controller;

import com.resumebuilder.service.JobSearchToolkitService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * REST endpoints for syncing EPIC-F9 job search toolkit modules (US-F65).
 */
@RestController
@RequestMapping("/api/toolkit")
public class JobSearchToolkitController {

    private final JobSearchToolkitService toolkitService;

    public JobSearchToolkitController(JobSearchToolkitService toolkitService) {
        this.toolkitService = toolkitService;
    }

    private UUID getAuthenticatedUserId() {
        String userIdStr = (String) SecurityContextHolder.getContext().getAuthentication().getCredentials();
        return UUID.fromString(userIdStr);
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getToolkit() {
        return ResponseEntity.ok(toolkitService.getToolkitSnapshot(getAuthenticatedUserId()));
    }

    @PutMapping
    public ResponseEntity<Map<String, Object>> saveToolkit(@RequestBody Map<String, Object> payload) {
        return ResponseEntity.ok(toolkitService.saveToolkitSnapshot(getAuthenticatedUserId(), payload));
    }

    @PutMapping("/wishlist")
    public ResponseEntity<Map<String, Object>> saveWishlist(@RequestBody Map<String, Object> payload) {
        List<?> offers = requireList(payload, "offers");
        return ResponseEntity.ok(toolkitService.saveWishlistOffers(getAuthenticatedUserId(), offers));
    }

    @PutMapping("/contacts")
    public ResponseEntity<Map<String, Object>> saveContacts(@RequestBody Map<String, Object> payload) {
        List<?> contacts = requireList(payload, "contacts");
        return ResponseEntity.ok(toolkitService.saveContacts(getAuthenticatedUserId(), contacts));
    }

    @PutMapping("/messages")
    public ResponseEntity<Map<String, Object>> saveMessages(@RequestBody Map<String, Object> payload) {
        UUID userId = getAuthenticatedUserId();
        if (payload == null) {
            throw new IllegalArgumentException("Request body is required.");
        }

        if (payload.containsKey("language")) {
            Object rawLang = payload.get("language");
            if (!(rawLang instanceof String language)) {
                throw new IllegalArgumentException("Field 'language' must be 'fr' or 'en'.");
            }
            List<?> templates = requireList(payload, "templates");
            return ResponseEntity.ok(toolkitService.saveMessageTemplatesForLanguage(userId, language, templates));
        }

        List<?> templatesFr = optionalList(payload, "templatesFr");
        List<?> templatesEn = optionalList(payload, "templatesEn");
        if (templatesFr == null && templatesEn == null) {
            throw new IllegalArgumentException(
                    "Provide either 'language' and 'templates', or 'templatesFr' and/or 'templatesEn'.");
        }
        return ResponseEntity.ok(toolkitService.saveMessageTemplates(userId, templatesFr, templatesEn));
    }

    @PutMapping("/interview-simulator")
    public ResponseEntity<Map<String, Object>> saveInterviewSimulator(@RequestBody Map<String, Object> payload) {
        Map<String, Object> sessions = requireMap(payload, "sessions");
        return ResponseEntity.ok(toolkitService.saveInterviewSimulatorSessions(getAuthenticatedUserId(), sessions));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleInvalidRequest(IllegalArgumentException ex) {
        String message = ex.getMessage() != null ? ex.getMessage() : "Invalid toolkit payload.";
        return ResponseEntity.badRequest().body(Map.of("error", message));
    }

    private List<?> requireList(Map<String, Object> payload, String key) {
        if (payload == null || !payload.containsKey(key) || !(payload.get(key) instanceof List<?> list)) {
            throw new IllegalArgumentException("Field '" + key + "' must be a JSON array.");
        }
        return list;
    }

    private List<?> optionalList(Map<String, Object> payload, String key) {
        if (payload == null || !payload.containsKey(key) || payload.get(key) == null) {
            return null;
        }
        Object raw = payload.get(key);
        if (!(raw instanceof List<?> list)) {
            throw new IllegalArgumentException("Field '" + key + "' must be a JSON array.");
        }
        return list;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> requireMap(Map<String, Object> payload, String key) {
        if (payload == null || !payload.containsKey(key) || !(payload.get(key) instanceof Map<?, ?> map)) {
            throw new IllegalArgumentException("Field '" + key + "' must be a JSON object.");
        }
        return new LinkedHashMap<>((Map<String, Object>) map);
    }
}
