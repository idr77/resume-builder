package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.PasswordResetService;
import com.resumebuilder.service.PlanEntitlementsService;
import com.resumebuilder.service.RateLimitService;
import com.resumebuilder.service.RefreshCookieService;
import com.resumebuilder.service.RefreshTokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.filter.ForwardedHeaderFilter;

import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {HealthController.class, AuthController.class})
@Import({SecurityConfig.class, JwtFilter.class, RefreshCookieService.class, ForwardedHeaderFilter.class})
class HealthAndAuthWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private UserRepository userRepository;

    @MockitoBean
    private PlanEntitlementsService entitlementsService;

    @MockitoBean
    private RateLimitService rateLimitService;

    @MockitoBean
    private JwtUtils jwtUtils;

    @MockitoBean
    private PasswordResetService passwordResetService;

    @MockitoBean
    private RefreshTokenService refreshTokenService;

    @Test
    void healthEndpointShouldReturnUpWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    void signupShouldCreateUserAndReturnToken() throws Exception {
        UUID userId = UUID.randomUUID();
        when(userRepository.findByEmail("new@example.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(userId);
            return u;
        });
        when(entitlementsService.syncAdminBootstrapIfNeeded(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(entitlementsService.getOrCreateQuota(any(User.class))).thenReturn(new UserTokensQuota());
        when(jwtUtils.generateToken("new@example.com", userId, "ROLE_USER")).thenReturn("mock-jwt-token");
        when(refreshTokenService.issueToken(any(User.class), nullable(String.class), nullable(String.class)))
                .thenReturn("raw-refresh-token");

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"new@example.com\",\"password\":\"StrongPass123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("mock-jwt-token"))
                .andExpect(jsonPath("$.email").value("new@example.com"));
    }

    @Test
    void signupShouldRejectDuplicateEmailWithWrongPassword() throws Exception {
        User existing = new User("dup@example.com", passwordEncoder.encode("RightPass123!"));
        existing.setId(UUID.randomUUID());
        when(userRepository.findByEmail("dup@example.com")).thenReturn(Optional.of(existing));

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"dup@example.com\",\"password\":\"WrongPass!\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Cet email est déjà utilisé."));
    }

    @Test
    void signupShouldNotAutoLoginExistingEmailEvenWithCorrectPassword() throws Exception {
        User existing = new User("existing@example.com", passwordEncoder.encode("RightPass123!"));
        existing.setId(UUID.randomUUID());
        when(userRepository.findByEmail("existing@example.com")).thenReturn(Optional.of(existing));

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"existing@example.com\",\"password\":\"RightPass123!\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Cet email est déjà utilisé."))
                .andExpect(jsonPath("$.token").doesNotExist());
    }

    @Test
    void signupShouldRejectInvalidEmailAndShortPassword() throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"not-an-email\",\"password\":\"StrongPass123!\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"valid@example.com\",\"password\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"valid@example.com\",\"password\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void loginShouldReturnTokenOnValidCredentialsAnd401OnInvalid() throws Exception {
        UUID userId = UUID.randomUUID();
        User existing = new User("jane@example.com", passwordEncoder.encode("Secret123!"));
        existing.setId(userId);
        when(userRepository.findByEmail("jane@example.com")).thenReturn(Optional.of(existing));
        when(entitlementsService.syncAdminBootstrapIfNeeded(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(entitlementsService.getOrCreateQuota(any(User.class))).thenReturn(new UserTokensQuota());
        when(jwtUtils.generateToken("jane@example.com", userId, "ROLE_USER")).thenReturn("valid-jwt");
        when(refreshTokenService.issueToken(any(User.class), nullable(String.class), nullable(String.class)))
                .thenReturn("raw-refresh-token");

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"jane@example.com\",\"password\":\"Secret123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("valid-jwt"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"jane@example.com\",\"password\":\"BadPassword\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void forgotPasswordShouldReturnGenericSuccessOr400OnInvalidEmail() throws Exception {
        doNothing().when(passwordResetService).requestPasswordReset("jane@example.com", "fr");

        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"jane@example.com\",\"language\":\"fr\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").exists());

        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"invalid\",\"language\":\"fr\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void validateAndResetPasswordEndpointsShouldWorkWithoutJwt() throws Exception {
        when(passwordResetService.isTokenValid("good-token")).thenReturn(true);
        when(passwordResetService.isTokenValid("bad-token")).thenReturn(false);
        doNothing().when(passwordResetService).resetPassword("good-token", "NewStrongPass123!");
        doThrow(new IllegalArgumentException("Ce jeton de réinitialisation est invalide, expiré ou déjà utilisé."))
                .when(passwordResetService).resetPassword("bad-token", "NewStrongPass123!");

        mockMvc.perform(post("/api/auth/reset-password/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"good-token\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true));

        mockMvc.perform(post("/api/auth/reset-password/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"bad-token\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.valid").value(false));

        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"good-token\",\"newPassword\":\"NewStrongPass123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").exists());

        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"bad-token\",\"newPassword\":\"NewStrongPass123!\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void resetPasswordShouldRejectShortPasswordAndBlankTokenBeforeServiceCall() throws Exception {
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"good-token\",\"newPassword\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"\",\"newPassword\":\"NewStrongPass123!\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        verify(passwordResetService, never()).resetPassword(any(), any());
    }

    @Test
    void corsPreflightShouldAllowLocalDevOriginsIncludingLoopbackIp() throws Exception {
        for (String origin : new String[]{
                "http://localhost:5173",
                "http://localhost:3081",
                "http://127.0.0.1:5173",
                "http://127.0.0.1:3081"
        }) {
            mockMvc.perform(options("/api/auth/login")
                            .header("Origin", origin)
                            .header("Access-Control-Request-Method", "POST")
                            .header("Access-Control-Request-Headers", "content-type"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Access-Control-Allow-Origin", origin))
                    .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
        }
    }

    @Test
    void corsPreflightShouldRejectUnknownOrigin() throws Exception {
        mockMvc.perform(options("/api/auth/login")
                        .header("Origin", "http://evil.example.com")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type"))
                .andExpect(status().isForbidden());
    }

    @Test
    void sameOriginLoginBehindTlsProxyShouldNotBeRejectedAsCors() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .header("Origin", "https://app.example.com")
                        .header("X-Forwarded-Proto", "https")
                        .header("X-Forwarded-Host", "app.example.com")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"jane@example.com\",\"password\":\"Secret123!\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginShouldRejectInvalidEmailFormatAndShortPassword() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"not-an-email\",\"password\":\"Secret123!\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"jane@example.com\",\"password\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }
}
