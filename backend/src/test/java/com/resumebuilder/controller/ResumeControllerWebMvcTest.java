package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.entity.Resume;
import com.resumebuilder.entity.ResumeVersion;
import com.resumebuilder.entity.User;
import com.resumebuilder.repository.ResumeRepository;
import com.resumebuilder.repository.ResumeVersionRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.PlanEntitlementsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ResumeController.class)
@Import({SecurityConfig.class, JwtFilter.class})
class ResumeControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ResumeRepository resumeRepository;

    @MockitoBean
    private ResumeVersionRepository versionRepository;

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

    private ResumeVersion existingVersion(UUID id, String name, int revision, OffsetDateTime updatedAt) {
        ResumeVersion version = new ResumeVersion();
        version.setId(id);
        version.setVersionName(name);
        version.setRevision(revision);
        version.setUpdatedAt(updatedAt);
        version.setCreatedAt(updatedAt);
        version.setIsLocked(false);
        version.setResumeData(Map.of("personalInfo", Map.of("fullName", "Cloud Name")));
        return version;
    }

    @Test
    void saveVersionReturns409WhenBaseRevisionIsStale() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Resume resume = new Resume();
        resume.setId(UUID.randomUUID());
        resume.setUser(user);
        ResumeVersion existing = existingVersion(versionId, "Version Initiale", 3, OffsetDateTime.now());

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(resumeRepository.findByUserId(userId)).thenReturn(List.of(resume));
        when(versionRepository.findAllByUserIdAndVersionName(userId, "Version Initiale"))
                .thenReturn(List.of(existing));

        String body = """
                {"versionName":"Version Initiale","baseRevision":2,
                 "resumeData":{"personalInfo":{"fullName":"Local Name"}}}
                """;

        mockMvc.perform(post("/api/resumes/versions")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERSION_CONFLICT"))
                .andExpect(jsonPath("$.server.id").value(versionId.toString()))
                .andExpect(jsonPath("$.server.revision").value(3))
                .andExpect(jsonPath("$.server.data.personalInfo.fullName").value("Cloud Name"));

        verify(versionRepository, never()).save(any());
    }

    @Test
    void saveVersionSucceedsAndIncrementsRevisionWhenBaseRevisionMatches() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Resume resume = new Resume();
        resume.setId(UUID.randomUUID());
        resume.setUser(user);
        ResumeVersion existing = existingVersion(versionId, "Version Initiale", 3, OffsetDateTime.now());

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(resumeRepository.findByUserId(userId)).thenReturn(List.of(resume));
        when(versionRepository.findAllByUserIdAndVersionName(userId, "Version Initiale"))
                .thenReturn(List.of(existing));
        when(versionRepository.save(any(ResumeVersion.class))).thenAnswer(inv -> inv.getArgument(0));

        String body = """
                {"versionName":"Version Initiale","baseRevision":3,
                 "resumeData":{"personalInfo":{"fullName":"Local Name"}}}
                """;

        mockMvc.perform(post("/api/resumes/versions")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(4))
                .andExpect(jsonPath("$.updatedAt").isString())
                .andExpect(jsonPath("$.updatedAtIso").isString())
                .andExpect(jsonPath("$.data.personalInfo.fullName").value("Local Name"));
    }

    @Test
    void saveVersionWithoutBaseRevisionKeepsLegacyOverwriteBehavior() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Resume resume = new Resume();
        resume.setId(UUID.randomUUID());
        resume.setUser(user);
        ResumeVersion existing = existingVersion(versionId, "Version Initiale", 5, OffsetDateTime.now());

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(resumeRepository.findByUserId(userId)).thenReturn(List.of(resume));
        when(versionRepository.findAllByUserIdAndVersionName(userId, "Version Initiale"))
                .thenReturn(List.of(existing));
        when(versionRepository.save(any(ResumeVersion.class))).thenAnswer(inv -> inv.getArgument(0));

        String body = """
                {"versionName":"Version Initiale",
                 "resumeData":{"personalInfo":{"fullName":"Legacy Client"}}}
                """;

        mockMvc.perform(post("/api/resumes/versions")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(6));
    }

    @Test
    void syncDoesNotOverwriteCloudVersionNewerThanLocal() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Resume resume = new Resume();
        resume.setId(UUID.randomUUID());
        resume.setUser(user);
        ResumeVersion cloud = existingVersion(versionId, "Version Initiale", 4, OffsetDateTime.now());
        cloud.setResumeData(Map.of("personalInfo", Map.of("fullName", "Cloud Name")));

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(resumeRepository.findByUserId(userId)).thenReturn(List.of(resume));
        when(versionRepository.findAllByUserIdAndVersionName(userId, "Version Initiale"))
                .thenReturn(List.of(cloud));

        String olderLocal = OffsetDateTime.now().minusDays(2).toString();
        String body = """
                [{"id":"local-1","name":"Version Initiale","updatedAt":"%s","updatedAtIso":"%s",
                  "data":{"personalInfo":{"fullName":"Old Local Name"}}}]
                """.formatted(olderLocal, olderLocal);

        mockMvc.perform(post("/api/resumes/sync")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());

        verify(versionRepository, never()).save(any());
    }

    @Test
    void syncOverwritesCloudVersionWhenLocalIsNewer() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Resume resume = new Resume();
        resume.setId(UUID.randomUUID());
        resume.setUser(user);
        ResumeVersion cloud = existingVersion(versionId, "Version Initiale", 2, OffsetDateTime.now().minusDays(3));

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(resumeRepository.findByUserId(userId)).thenReturn(List.of(resume));
        when(versionRepository.findAllByUserIdAndVersionName(userId, "Version Initiale"))
                .thenReturn(List.of(cloud));
        when(versionRepository.save(any(ResumeVersion.class))).thenAnswer(inv -> inv.getArgument(0));

        String newerLocal = OffsetDateTime.now().toString();
        String body = """
                [{"id":"local-1","name":"Version Initiale","updatedAt":"%s","updatedAtIso":"%s",
                  "data":{"personalInfo":{"fullName":"New Local Name"}}}]
                """.formatted(newerLocal, newerLocal);

        mockMvc.perform(post("/api/resumes/sync")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());

        verify(versionRepository).save(any(ResumeVersion.class));
    }
}
