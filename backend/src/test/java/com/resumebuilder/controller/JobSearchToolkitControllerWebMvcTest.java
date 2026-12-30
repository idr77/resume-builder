package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.exception.FeatureLockedException;
import com.resumebuilder.service.JobSearchToolkitService;
import com.resumebuilder.service.PlanEntitlementsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = JobSearchToolkitController.class)
@Import({SecurityConfig.class, JwtFilter.class})
class JobSearchToolkitControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JobSearchToolkitService toolkitService;

    @MockitoBean
    private PlanEntitlementsService entitlementsService;

    @MockitoBean
    private JwtUtils jwtUtils;

    private UsernamePasswordAuthenticationToken authFor(UUID userId) {
        return new UsernamePasswordAuthenticationToken(
                "user@example.com",
                userId.toString(),
                Collections.emptyList()
        );
    }

    @Test
    void endpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/toolkit")).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/toolkit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/toolkit/wishlist")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"offers\":[]}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/toolkit/contacts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contacts\":[]}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/toolkit/messages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"fr\",\"templates\":[]}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/toolkit/interview-simulator")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sessions\":{}}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void getToolkitReturnsSnapshot() throws Exception {
        UUID userId = UUID.randomUUID();
        Map<String, Object> updatedAt = new LinkedHashMap<>();
        updatedAt.put("wishlistOffers", "2026-12-29T21:00:00Z");
        updatedAt.put("contacts", null);
        updatedAt.put("messageTemplates", null);
        updatedAt.put("interviewSimulatorSessions", null);

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("wishlistOffers", List.of(Map.of("id", "o1")));
        snapshot.put("contacts", List.of());
        snapshot.put("messageTemplatesFr", List.of());
        snapshot.put("messageTemplatesEn", List.of());
        snapshot.put("interviewSimulatorSessions", Map.of());
        snapshot.put("updatedAt", updatedAt);

        when(toolkitService.getToolkitSnapshot(userId)).thenReturn(snapshot);

        mockMvc.perform(get("/api/toolkit").with(authentication(authFor(userId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.wishlistOffers[0].id").value("o1"))
                .andExpect(jsonPath("$.contacts").isArray())
                .andExpect(jsonPath("$.messageTemplatesFr").isArray())
                .andExpect(jsonPath("$.messageTemplatesEn").isArray())
                .andExpect(jsonPath("$.interviewSimulatorSessions").isMap())
                .andExpect(jsonPath("$.updatedAt.wishlistOffers").value("2026-12-29T21:00:00Z"))
                .andExpect(jsonPath("$.updatedAt.contacts").value(nullValue()));

        verify(toolkitService).getToolkitSnapshot(userId);
    }

    @Test
    void putToolkitDelegatesToBatchSaveAndHandlesInvalidType() throws Exception {
        UUID userId = UUID.randomUUID();
        when(toolkitService.saveToolkitSnapshot(eq(userId), any())).thenReturn(Map.of(
                "wishlistOffers", List.of(Map.of("id", "o1"))
        ));

        mockMvc.perform(put("/api/toolkit")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"wishlistOffers\":[{\"id\":\"o1\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.wishlistOffers[0].id").value("o1"));

        when(toolkitService.saveToolkitSnapshot(eq(userId), any()))
                .thenThrow(new IllegalArgumentException("Field 'contacts' must be a JSON array."));

        mockMvc.perform(put("/api/toolkit")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contacts\":\"invalid\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Field 'contacts' must be a JSON array."));
    }

    @Test
    void putWishlistSavesOffersAndRejectsInvalidPayload() throws Exception {
        UUID userId = UUID.randomUUID();
        when(toolkitService.saveWishlistOffers(eq(userId), any())).thenReturn(Map.of(
                "offers", List.of(Map.of("id", "offer-1")),
                "updatedAt", "2026-12-29T21:00:00Z"
        ));

        mockMvc.perform(put("/api/toolkit/wishlist")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"offers\":[{\"id\":\"offer-1\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.offers[0].id").value("offer-1"))
                .andExpect(jsonPath("$.updatedAt").value("2026-12-29T21:00:00Z"));

        mockMvc.perform(put("/api/toolkit/wishlist")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"offers\":\"not-a-list\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void putContactsSavesContactsAndRejectsInvalidPayload() throws Exception {
        UUID userId = UUID.randomUUID();
        when(toolkitService.saveContacts(eq(userId), any())).thenReturn(Map.of(
                "contacts", List.of(Map.of("id", "c-1")),
                "updatedAt", "2026-12-29T21:00:00Z"
        ));

        mockMvc.perform(put("/api/toolkit/contacts")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contacts\":[{\"id\":\"c-1\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contacts[0].id").value("c-1"))
                .andExpect(jsonPath("$.updatedAt").value("2026-12-29T21:00:00Z"));

        mockMvc.perform(put("/api/toolkit/contacts")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void putMessagesSupportsSingleLanguageAndBothLanguagesAndRejectsInvalid() throws Exception {
        UUID userId = UUID.randomUUID();
        when(toolkitService.saveMessageTemplatesForLanguage(eq(userId), eq("fr"), any())).thenReturn(Map.of(
                "templatesFr", List.of(Map.of("id", "fr-1")),
                "templatesEn", List.of(Map.of("id", "en-existing")),
                "updatedAt", "2026-12-29T21:00:00Z"
        ));
        when(toolkitService.saveMessageTemplatesForLanguage(eq(userId), eq("en"), any())).thenReturn(Map.of(
                "templatesFr", List.of(Map.of("id", "fr-1")),
                "templatesEn", List.of(Map.of("id", "en-1")),
                "updatedAt", "2026-12-29T21:01:00Z"
        ));
        when(toolkitService.saveMessageTemplates(eq(userId), any(), any())).thenReturn(Map.of(
                "templatesFr", List.of(Map.of("id", "fr-2")),
                "templatesEn", List.of(Map.of("id", "en-2")),
                "updatedAt", "2026-12-29T21:02:00Z"
        ));

        mockMvc.perform(put("/api/toolkit/messages")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"fr\",\"templates\":[{\"id\":\"fr-1\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.templatesFr[0].id").value("fr-1"))
                .andExpect(jsonPath("$.templatesEn[0].id").value("en-existing"));

        mockMvc.perform(put("/api/toolkit/messages")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"en\",\"templates\":[{\"id\":\"en-1\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.templatesEn[0].id").value("en-1"));

        mockMvc.perform(put("/api/toolkit/messages")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"templatesFr\":[{\"id\":\"fr-2\"}],\"templatesEn\":[{\"id\":\"en-2\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.templatesFr[0].id").value("fr-2"))
                .andExpect(jsonPath("$.templatesEn[0].id").value("en-2"));

        // Invalid language delegated to service throws IllegalArgumentException -> 400
        when(toolkitService.saveMessageTemplatesForLanguage(eq(userId), eq("de"), any()))
                .thenThrow(new IllegalArgumentException("Unsupported language 'de'. Expected 'fr' or 'en'."));

        mockMvc.perform(put("/api/toolkit/messages")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"de\",\"templates\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Unsupported language 'de'. Expected 'fr' or 'en'."));

        mockMvc.perform(put("/api/toolkit/messages")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        mockMvc.perform(put("/api/toolkit/messages")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":\"fr\",\"templates\":\"bad\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void putInterviewSimulatorSavesSessionsAndRejectsNonMap() throws Exception {
        UUID userId = UUID.randomUUID();
        when(toolkitService.saveInterviewSimulatorSessions(eq(userId), any())).thenReturn(Map.of(
                "sessions", Map.of("app-1", Map.of("score", 88)),
                "updatedAt", "2026-12-29T21:00:00Z"
        ));

        mockMvc.perform(put("/api/toolkit/interview-simulator")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sessions\":{\"app-1\":{\"score\":88}}}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessions.app-1.score").value(88))
                .andExpect(jsonPath("$.updatedAt").value("2026-12-29T21:00:00Z"));

        mockMvc.perform(put("/api/toolkit/interview-simulator")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sessions\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        verify(toolkitService).saveInterviewSimulatorSessions(eq(userId), any());
    }

    @Test
    void putMessagesRejectsNullLanguageWithoutCallingService() throws Exception {
        UUID userId = UUID.randomUUID();
        mockMvc.perform(put("/api/toolkit/messages")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"language\":null,\"templates\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        verifyNoInteractions(toolkitService);
    }

    @Test
    void endpointsReturn403WhenToolkitCloudSyncIsLockedForFreeUser() throws Exception {
        UUID userId = UUID.randomUUID();
        doThrow(new FeatureLockedException(
                "FEATURE_REQUIRES_PRO",
                "toolkit_cloud_sync",
                "La synchronisation Cloud multi-appareils est réservée au plan Pro."
        )).when(entitlementsService).assertCanUseToolkitCloudSync(userId);

        mockMvc.perform(get("/api/toolkit").with(authentication(authFor(userId))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FEATURE_REQUIRES_PRO"))
                .andExpect(jsonPath("$.feature").value("toolkit_cloud_sync"))
                .andExpect(jsonPath("$.error").exists());

        mockMvc.perform(put("/api/toolkit/wishlist")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"offers\":[]}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FEATURE_REQUIRES_PRO"))
                .andExpect(jsonPath("$.feature").value("toolkit_cloud_sync"))
                .andExpect(jsonPath("$.error").exists());

        verifyNoInteractions(toolkitService);
    }
}
