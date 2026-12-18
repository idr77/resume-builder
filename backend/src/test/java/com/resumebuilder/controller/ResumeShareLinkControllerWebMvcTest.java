package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.exception.FeatureLockedException;
import com.resumebuilder.exception.ShareLinkNotFoundException;
import com.resumebuilder.service.ResumeShareLinkService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ResumeShareLinkController.class)
@Import({SecurityConfig.class, JwtFilter.class})
class ResumeShareLinkControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ResumeShareLinkService shareLinkService;

    @MockitoBean
    private JwtUtils jwtUtils;

    private UsernamePasswordAuthenticationToken authFor(UUID userId) {
        return new UsernamePasswordAuthenticationToken(
                "pro@example.com", userId.toString(), Collections.emptyList());
    }

    @Test
    void shareLinksRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/resumes/share-links"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/resumes/share-links")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resumeVersionId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void createShareLinkReturnsTokenAndUrl() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        when(shareLinkService.createShareLink(eq(userId), eq(versionId), eq(7)))
                .thenReturn(Map.of(
                        "id", UUID.randomUUID().toString(),
                        "token", "tok_abc",
                        "url", "https://app.example.com/?share=tok_abc",
                        "expiresAt", "2026-12-25T10:00:00Z",
                        "createdAt", "2026-12-18T10:00:00Z"));

        mockMvc.perform(post("/api/resumes/share-links")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resumeVersionId\":\"" + versionId + "\",\"expiresInDays\":7}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("tok_abc"))
                .andExpect(jsonPath("$.url").value("https://app.example.com/?share=tok_abc"));
    }

    @Test
    void createShareLinkReturns403FeatureRequiresProForFreeUsers() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        when(shareLinkService.createShareLink(eq(userId), eq(versionId), any()))
                .thenThrow(new FeatureLockedException("FEATURE_REQUIRES_PRO", "public_share",
                        "Le partage public d'une version de CV est réservé au plan Pro."));

        mockMvc.perform(post("/api/resumes/share-links")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resumeVersionId\":\"" + versionId + "\",\"expiresInDays\":30}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FEATURE_REQUIRES_PRO"))
                .andExpect(jsonPath("$.feature").value("public_share"));
    }

    @Test
    void createShareLinkReturns404WhenVersionNotOwned() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        when(shareLinkService.createShareLink(eq(userId), eq(versionId), any()))
                .thenThrow(new ShareLinkNotFoundException("Version introuvable ou non autorisée."));

        mockMvc.perform(post("/api/resumes/share-links")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resumeVersionId\":\"" + versionId + "\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Version introuvable ou non autorisée."));
    }

    @Test
    void createShareLinkReturns400WhenVersionIdMissing() throws Exception {
        mockMvc.perform(post("/api/resumes/share-links")
                        .with(authentication(authFor(UUID.randomUUID())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void listShareLinksReturnsActiveLinks() throws Exception {
        UUID userId = UUID.randomUUID();
        when(shareLinkService.listActiveLinks(userId)).thenReturn(List.of(Map.of(
                "id", UUID.randomUUID().toString(),
                "resumeVersionId", UUID.randomUUID().toString(),
                "versionName", "CV Pro",
                "viewCount", 3)));

        mockMvc.perform(get("/api/resumes/share-links").with(authentication(authFor(userId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].versionName").value("CV Pro"))
                .andExpect(jsonPath("$[0].viewCount").value(3));
    }

    @Test
    void revokeShareLinkReturns404WhenNotOwner() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID linkId = UUID.randomUUID();
        when(shareLinkService.revokeLink(userId, linkId)).thenReturn(false);

        mockMvc.perform(delete("/api/resumes/share-links/" + linkId).with(authentication(authFor(userId))))
                .andExpect(status().isNotFound());
    }

    @Test
    void revokeShareLinkReturnsOkWhenOwned() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID linkId = UUID.randomUUID();
        when(shareLinkService.revokeLink(userId, linkId)).thenReturn(true);

        mockMvc.perform(delete("/api/resumes/share-links/" + linkId).with(authentication(authFor(userId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }
}
