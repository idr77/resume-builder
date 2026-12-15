package com.resumebuilder.controller;

import com.resumebuilder.entity.AiChatMessage;
import com.resumebuilder.entity.AiChatSession;
import com.resumebuilder.service.AiChatService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/chat/sessions")
public class AiChatController {

    private final AiChatService aiChatService;

    public AiChatController(AiChatService aiChatService) {
        this.aiChatService = aiChatService;
    }

    private UUID getAuthenticatedUserId() {
        String userIdStr = (String) SecurityContextHolder.getContext().getAuthentication().getCredentials();
        return UUID.fromString(userIdStr);
    }

    @GetMapping
    public ResponseEntity<List<AiChatSession>> listSessions() {
        return ResponseEntity.ok(aiChatService.listSessions(getAuthenticatedUserId()));
    }

    @PostMapping
    public ResponseEntity<AiChatSession> createSession(@RequestBody(required = false) Map<String, String> body) {
        String title = body != null ? body.get("title") : null;
        return ResponseEntity.ok(aiChatService.createSession(getAuthenticatedUserId(), title));
    }

    @GetMapping("/{id}/messages")
    public ResponseEntity<List<AiChatMessage>> getMessages(@PathVariable UUID id) {
        return ResponseEntity.ok(aiChatService.getMessages(getAuthenticatedUserId(), id));
    }

    @PostMapping("/{id}/messages")
    public ResponseEntity<AiChatMessage> appendMessage(@PathVariable UUID id,
                                                       @RequestBody Map<String, String> body) {
        String role = body != null ? body.get("role") : "user";
        String content = body != null ? body.get("content") : null;
        return ResponseEntity.ok(aiChatService.appendMessage(getAuthenticatedUserId(), id, role, content));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<AiChatSession> renameSession(@PathVariable UUID id,
                                                       @RequestBody Map<String, String> body) {
        String title = body != null ? body.get("title") : null;
        return ResponseEntity.ok(aiChatService.renameSession(getAuthenticatedUserId(), id, title));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteSession(@PathVariable UUID id) {
        aiChatService.deleteSession(getAuthenticatedUserId(), id);
        return ResponseEntity.noContent().build();
    }
}
