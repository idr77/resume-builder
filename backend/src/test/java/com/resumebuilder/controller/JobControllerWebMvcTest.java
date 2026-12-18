package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.dto.ExtractedJobOffer;
import com.resumebuilder.exception.JobOfferExtractionException;
import com.resumebuilder.service.RateLimitService;
import com.resumebuilder.service.joboffer.JobOfferExtractionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Collections;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = JobController.class)
@Import({SecurityConfig.class, JwtFilter.class})
class JobControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JobOfferExtractionService extractionService;

    @MockitoBean
    private RateLimitService rateLimitService;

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
    void extractReturnsExtractedOfferForAuthenticatedUser() throws Exception {
        UUID userId = UUID.randomUUID();
        when(extractionService.extract("https://jobs.example.com/offer")).thenReturn(
                new ExtractedJobOffer(
                        "Développeur Full-Stack",
                        "Acme",
                        "Paris",
                        "Description de l'offre",
                        "https://jobs.example.com/offer"
                )
        );

        mockMvc.perform(post("/api/jobs/extract")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://jobs.example.com/offer\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Développeur Full-Stack"))
                .andExpect(jsonPath("$.company").value("Acme"))
                .andExpect(jsonPath("$.location").value("Paris"))
                .andExpect(jsonPath("$.description").value("Description de l'offre"))
                .andExpect(jsonPath("$.sourceUrl").value("https://jobs.example.com/offer"));

        verify(extractionService).extract("https://jobs.example.com/offer");
        verify(rateLimitService).checkJobExtractRateLimit("user:" + userId);
    }

    @Test
    void extractRequiresAuthentication() throws Exception {
        mockMvc.perform(post("/api/jobs/extract")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://jobs.example.com/offer\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void extractRejectsBlankUrlWith400() throws Exception {
        UUID userId = UUID.randomUUID();

        mockMvc.perform(post("/api/jobs/extract")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void extractRejectsInvalidUrlWith400() throws Exception {
        UUID userId = UUID.randomUUID();
        when(extractionService.extract(anyString()))
                .thenThrow(JobOfferExtractionException.invalidUrl("Seuls les URL http et https sont autorisées."));

        mockMvc.perform(post("/api/jobs/extract")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"ftp://jobs.example.com/offer\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Seuls les URL http et https sont autorisées."));
    }

    @Test
    void extractRejectsForbiddenTargetWith400() throws Exception {
        UUID userId = UUID.randomUUID();
        when(extractionService.extract(anyString()))
                .thenThrow(JobOfferExtractionException.forbiddenTarget(
                        "Cette adresse cible un hôte local ou privé, non autorisé."));

        mockMvc.perform(post("/api/jobs/extract")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"http://127.0.0.1/\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Cette adresse cible un hôte local ou privé, non autorisé."));
    }

    @Test
    void extractReturns502WhenRemoteFetchFails() throws Exception {
        UUID userId = UUID.randomUUID();
        when(extractionService.extract(anyString()))
                .thenThrow(JobOfferExtractionException.fetchFailed(
                        "Le site distant n'a pas répondu dans le délai imparti (10 s)."));

        mockMvc.perform(post("/api/jobs/extract")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://jobs.example.com/offer\"}"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void extractReturns415ForUnsupportedContent() throws Exception {
        UUID userId = UUID.randomUUID();
        when(extractionService.extract(anyString()))
                .thenThrow(JobOfferExtractionException.unsupportedContent(
                        "Type de contenu non pris en charge (application/pdf)."));

        mockMvc.perform(post("/api/jobs/extract")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://jobs.example.com/offer.pdf\"}"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void extractReturns429WhenRateLimitExceeded() throws Exception {
        UUID userId = UUID.randomUUID();
        doThrow(new com.resumebuilder.exception.RateLimitExceededException(
                "Trop d'imports d'offres par URL en peu de temps. Veuillez patienter quelques secondes."))
                .when(rateLimitService).checkJobExtractRateLimit(anyString());

        mockMvc.perform(post("/api/jobs/extract")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://jobs.example.com/offer\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error").exists());
    }
}
