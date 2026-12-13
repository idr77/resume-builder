package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.entity.InterviewStep;
import com.resumebuilder.entity.JobApplication;
import com.resumebuilder.repository.JobApplicationRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.PlanEntitlementsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ApplicationController.class)
@Import({SecurityConfig.class, JwtFilter.class})
class ApplicationControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JobApplicationRepository applicationRepository;

    @MockitoBean
    private UserRepository userRepository;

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
    void getApplicationsSummaryOmitsHeavyPayloads() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID appId = UUID.randomUUID();
        UUID stepId = UUID.randomUUID();

        JobApplication app = new JobApplication();
        app.setId(appId);
        app.setCompanyName("Acme Corp");
        app.setRoleTitle("Lead Engineer");
        app.setAppliedDate("2026-12-01");
        app.setStatus("interviewing");
        app.setJobDescription("Very long job description");
        app.setSkillsDossierText("Huge skills dossier text");
        app.setResumeDataUsed(Map.of("name", "Jean Dupont"));
        app.setCoverLetterText("Long cover letter");
        app.setNotes("Private notes");
        app.setCreatedAt(OffsetDateTime.now());
        app.setUpdatedAt(OffsetDateTime.now());

        InterviewStep step = new InterviewStep();
        step.setId(stepId);
        step.setTitle("Tech Screen");
        step.setStatus("passed");
        step.setNotes("Detailed step notes");
        step.setAiPrep("Long AI prep");
        app.setInterviewSteps(List.of(step));

        when(applicationRepository.findByUserIdOrderByCreatedAtDesc(userId)).thenReturn(List.of(app));

        mockMvc.perform(get("/api/applications?summary=true")
                        .with(authentication(authFor(userId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(appId.toString()))
                .andExpect(jsonPath("$[0].companyName").value("Acme Corp"))
                .andExpect(jsonPath("$[0].hasResumeDataUsed").value(true))
                .andExpect(jsonPath("$[0].jobDescription").doesNotExist())
                .andExpect(jsonPath("$[0].skillsDossierText").doesNotExist())
                .andExpect(jsonPath("$[0].resumeDataUsed").doesNotExist())
                .andExpect(jsonPath("$[0].coverLetterText").doesNotExist())
                .andExpect(jsonPath("$[0].interviewSteps[0].title").value("Tech Screen"))
                .andExpect(jsonPath("$[0].interviewSteps[0].aiPrep").doesNotExist());
    }

    @Test
    void getApplicationByIdReturnsFullDetailsOr404() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID appId = UUID.randomUUID();
        UUID missingId = UUID.randomUUID();

        JobApplication app = new JobApplication();
        app.setId(appId);
        app.setCompanyName("Acme Corp");
        app.setRoleTitle("Lead Engineer");
        app.setJobDescription("Full description");

        when(applicationRepository.findByUserIdAndId(userId, appId)).thenReturn(Optional.of(app));
        when(applicationRepository.findByUserIdAndId(userId, missingId)).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/applications/" + appId)
                        .with(authentication(authFor(userId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.jobDescription").value("Full description"));

        mockMvc.perform(get("/api/applications/" + missingId)
                        .with(authentication(authFor(userId))))
                .andExpect(status().isNotFound());
    }
}
