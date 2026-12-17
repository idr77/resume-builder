package com.resumebuilder.service;

import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationContext;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class AiGatewayServerProviderTest {

    private AiGatewayService createService() {
        return new AiGatewayService(
                mock(ApplicationContext.class),
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        );
    }

    @Test
    void usesConfiguredServerProviderWhenItsKeyIsPresent() {
        AiGatewayService service = createService();
        ReflectionTestUtils.setField(service, "globalGeminiKey", "gemini-key");
        ReflectionTestUtils.setField(service, "globalGroqKey", "groq-key");
        ReflectionTestUtils.setField(service, "serverProvider", "GROQ");

        assertEquals("GROQ", service.getActiveServerProvider());
        assertTrue(service.isServerKeyConfigured());
    }

    @Test
    void fallsBackToAvailableServerKeyWhenConfiguredProviderHasNoKey() {
        AiGatewayService service = createService();
        ReflectionTestUtils.setField(service, "globalGeminiKey", "");
        ReflectionTestUtils.setField(service, "globalGroqKey", "groq-key");
        ReflectionTestUtils.setField(service, "serverProvider", "GEMINI");

        assertEquals("GROQ", service.getActiveServerProvider());
        assertTrue(service.isServerKeyConfigured());
    }

    @Test
    void forcesFlashLiteModelForFreeAccountsUsingServerGeminiKey() {
        AiGatewayService service = createService();
        ReflectionTestUtils.setField(service, "geminiFreeServerModel", "gemini-3.5-flash-lite");

        assertEquals(
                "gemini-3.5-flash-lite",
                service.resolveServerModel("GEMINI", "gemini-4-hydrogen", false)
        );
        assertEquals(
                "gemini-3.5-flash-lite",
                service.resolveServerModel("GEMINI", "gemini-4-argon", false)
        );
        // Pro accounts keep the requested model
        assertEquals(
                "gemini-4-hydrogen",
                service.resolveServerModel("GEMINI", "gemini-4-hydrogen", true)
        );
        // Non-Gemini providers are handled by their own client model resolution
        assertEquals(
                "llama-3.3-70b-versatile",
                service.resolveServerModel("GROQ", "llama-3.3-70b-versatile", false)
        );
    }

    @Test
    void fallsBackToFlashLiteWhenFreeServerModelIsBlank() {
        AiGatewayService service = createService();
        ReflectionTestUtils.setField(service, "geminiFreeServerModel", " ");

        assertEquals(
                "gemini-3.5-flash-lite",
                service.resolveServerModel("GEMINI", "gemini-4-hydrogen", false)
        );
    }

    @Test
    void reportsNoServerKeyWhenAllKeysAreEmpty() {
        AiGatewayService service = createService();
        ReflectionTestUtils.setField(service, "globalGeminiKey", "");
        ReflectionTestUtils.setField(service, "globalGroqKey", "");
        ReflectionTestUtils.setField(service, "globalOpenAiKey", "");
        ReflectionTestUtils.setField(service, "globalAnthropicKey", "");

        assertFalse(service.isServerKeyConfigured());
        assertEquals("GEMINI", service.getActiveServerProvider());
    }
}
