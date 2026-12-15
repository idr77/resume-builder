package com.resumebuilder.service;

import com.resumebuilder.entity.AiChatMessage;
import com.resumebuilder.entity.AiChatSession;
import com.resumebuilder.repository.AiChatMessageRepository;
import com.resumebuilder.repository.AiChatSessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AiChatServiceTest {

    private AiChatSessionRepository sessionRepository;
    private AiChatMessageRepository messageRepository;
    private AiChatService service;

    @BeforeEach
    void setUp() {
        sessionRepository = mock(AiChatSessionRepository.class);
        messageRepository = mock(AiChatMessageRepository.class);
        service = new AiChatService(sessionRepository, messageRepository);
    }

    @Test
    void appendMessageAutoTitlesDefaultSessionAndPersists() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();

        AiChatSession session = new AiChatSession();
        session.setId(sessionId);
        session.setUserId(userId);
        session.setTitle("Nouvelle conversation");

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(messageRepository.save(any(AiChatMessage.class))).thenAnswer(inv -> inv.getArgument(0));
        when(sessionRepository.save(any(AiChatSession.class))).thenAnswer(inv -> inv.getArgument(0));

        AiChatMessage saved = service.appendMessage(userId, sessionId, "user", "Peux-tu améliorer mon résumé ?");

        assertEquals("user", saved.getRole());
        assertEquals("Peux-tu améliorer mon résumé ?", session.getTitle());
        verify(messageRepository).save(any(AiChatMessage.class));
        verify(sessionRepository).save(session);
    }

    @Test
    void getMessagesThrowsNotFoundWhenSessionNotOwned() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.empty());

        assertThrows(ResponseStatusException.class, () -> service.getMessages(userId, sessionId));
    }
}
