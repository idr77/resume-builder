package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.exception.RateLimitExceededException;
import com.resumebuilder.exception.ShareLinkNotFoundException;
import com.resumebuilder.service.RateLimitService;
import com.resumebuilder.service.ResumeShareLinkService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = PublicShareController.class)
@Import({SecurityConfig.class, JwtFilter.class})
class PublicShareControllerWebMvcTest {

    private static final String TOKEN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ResumeShareLinkService shareLinkService;

    @MockitoBean
    private RateLimitService rateLimitService;

    @MockitoBean
    private JwtUtils jwtUtils;

    @Test
    void publicEndpointIsAccessibleWithoutAuthentication() throws Exception {
        doNothing().when(rateLimitService).checkPublicShareRateLimit(anyString());
        when(shareLinkService.resolvePublicShare(TOKEN)).thenReturn(Map.of(
                "name", "CV Public",
                "language", "fr",
                "resumeData", Map.of("personalInfo", Map.of("fullName", "Ada Lovelace")),
                "updatedAt", "2026-12-18T10:00:00Z"));

        mockMvc.perform(get("/api/public/shared-resumes/" + TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("CV Public"))
                .andExpect(jsonPath("$.language").value("fr"))
                .andExpect(jsonPath("$.resumeData.personalInfo.fullName").value("Ada Lovelace"))
                .andExpect(jsonPath("$.expiresAt").doesNotExist());
    }

    @Test
    void unknownOrExpiredOrRevokedTokenReturnsGeneric404() throws Exception {
        doNothing().when(rateLimitService).checkPublicShareRateLimit(anyString());
        when(shareLinkService.resolvePublicShare(anyString()))
                .thenThrow(new ShareLinkNotFoundException(ResumeShareLinkService.GENERIC_NOT_FOUND_MESSAGE));

        mockMvc.perform(get("/api/public/shared-resumes/" + TOKEN))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value(ResumeShareLinkService.GENERIC_NOT_FOUND_MESSAGE));
    }

    @Test
    void rateLimitedPublicRequestsReturn429() throws Exception {
        doThrow(new RateLimitExceededException("Trop de consultations de liens partagés."))
                .when(rateLimitService).checkPublicShareRateLimit(any());

        mockMvc.perform(get("/api/public/shared-resumes/" + TOKEN))
                .andExpect(status().isTooManyRequests());
    }
}
