package com.resumebuilder.service;

import com.resumebuilder.entity.AiChatMessage;
import com.resumebuilder.entity.AiChatSession;
import com.resumebuilder.repository.AiChatMessageRepository;
import com.resumebuilder.repository.AiChatSessionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class AiChatService {

    private static final String DEFAULT_TITLE = "Nouvelle conversation";

    private final AiChatSessionRepository sessionRepository;
    private final AiChatMessageRepository messageRepository;

    public AiChatService(AiChatSessionRepository sessionRepository,
                         AiChatMessageRepository messageRepository) {
        this.sessionRepository = sessionRepository;
        this.messageRepository = messageRepository;
    }

    @Transactional(readOnly = true)
    public List<AiChatSession> listSessions(UUID userId) {
        return sessionRepository.findByUserIdOrderByUpdatedAtDesc(userId);
    }

    @Transactional
    public AiChatSession createSession(UUID userId, String title) {
        AiChatSession session = new AiChatSession();
        session.setUserId(userId);
        session.setTitle(normalizeTitle(title));
        return sessionRepository.save(session);
    }

    @Transactional(readOnly = true)
    public List<AiChatMessage> getMessages(UUID userId, UUID sessionId) {
        requireOwnedSession(userId, sessionId);
        return messageRepository.findBySessionIdOrderByCreatedAtAsc(sessionId);
    }

    @Transactional
    public AiChatMessage appendMessage(UUID userId, UUID sessionId, String role, String content) {
        AiChatSession session = requireOwnedSession(userId, sessionId);
        if (content == null || content.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le contenu du message est requis.");
        }
        String normalizedRole = ("assistant".equalsIgnoreCase(role) || "model".equalsIgnoreCase(role))
                ? "assistant"
                : "user";

        AiChatMessage message = new AiChatMessage();
        message.setSessionId(sessionId);
        message.setRole(normalizedRole);
        message.setContent(content);
        AiChatMessage saved = messageRepository.save(message);

        if ("user".equals(normalizedRole) && DEFAULT_TITLE.equals(session.getTitle())) {
            String autoTitle = content.trim().replaceAll("\\s+", " ");
            if (autoTitle.length() > 50) {
                autoTitle = autoTitle.substring(0, 49).trim() + "…";
            }
            if (!autoTitle.isEmpty()) {
                session.setTitle(autoTitle);
            }
        }
        session.setUpdatedAt(OffsetDateTime.now());
        sessionRepository.save(session);

        return saved;
    }

    @Transactional
    public AiChatSession renameSession(UUID userId, UUID sessionId, String title) {
        AiChatSession session = requireOwnedSession(userId, sessionId);
        session.setTitle(normalizeTitle(title));
        session.setUpdatedAt(OffsetDateTime.now());
        return sessionRepository.save(session);
    }

    @Transactional
    public void deleteSession(UUID userId, UUID sessionId) {
        AiChatSession session = requireOwnedSession(userId, sessionId);
        sessionRepository.delete(session);
    }

    private AiChatSession requireOwnedSession(UUID userId, UUID sessionId) {
        return sessionRepository.findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation introuvable."));
    }

    private String normalizeTitle(String title) {
        if (title == null || title.isBlank()) {
            return DEFAULT_TITLE;
        }
        String trimmed = title.trim();
        return trimmed.length() > 160 ? trimmed.substring(0, 160) : trimmed;
    }
}
