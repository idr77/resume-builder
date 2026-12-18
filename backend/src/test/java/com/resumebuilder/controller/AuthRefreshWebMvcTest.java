package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.exception.RefreshTokenException;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.PasswordResetService;
import com.resumebuilder.service.PlanEntitlementsService;
import com.resumebuilder.service.RateLimitService;
import com.resumebuilder.service.RefreshCookieService;
import com.resumebuilder.service.RefreshTokenService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AuthController.class)
@Import({SecurityConfig.class, JwtFilter.class, RefreshCookieService.class})
class AuthRefreshWebMvcTest {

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
    void loginShouldSetHttpOnlyRefreshCookieInAdditionToJsonAccessToken() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = new User("jane@example.com", passwordEncoder.encode("Secret123!"));
        user.setId(userId);

        when(userRepository.findByEmail("jane@example.com")).thenReturn(Optional.of(user));
        when(entitlementsService.syncAdminBootstrapIfNeeded(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(entitlementsService.getOrCreateQuota(any(User.class))).thenReturn(new UserTokensQuota());
        when(jwtUtils.generateToken("jane@example.com", userId, "ROLE_USER")).thenReturn("short-access-jwt");
        when(refreshTokenService.issueToken(eq(user), any(), any())).thenReturn("raw-refresh-token");

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"jane@example.com\",\"password\":\"Secret123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("short-access-jwt"))
                .andExpect(jsonPath("$.email").value("jane@example.com"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("ats_refresh_token=raw-refresh-token")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Lax")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Path=/api/auth")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=2592000")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, not(containsString("Secure"))));
    }

    @Test
    void signupShouldSetHttpOnlyRefreshCookie() throws Exception {
        UUID userId = UUID.randomUUID();
        when(userRepository.findByEmail("new@example.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(userId);
            return u;
        });
        when(entitlementsService.syncAdminBootstrapIfNeeded(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(entitlementsService.getOrCreateQuota(any(User.class))).thenReturn(new UserTokensQuota());
        when(jwtUtils.generateToken("new@example.com", userId, "ROLE_USER")).thenReturn("access-jwt");
        when(refreshTokenService.issueToken(any(User.class), any(), any())).thenReturn("raw-signup-refresh");

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"new@example.com\",\"password\":\"StrongPass123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("access-jwt"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("ats_refresh_token=raw-signup-refresh")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Lax")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Path=/api/auth")));
    }

    @Test
    void refreshShouldRotateCookieAndReturnNewAccessToken() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = new User("jane@example.com", "hash");
        user.setId(userId);

        when(refreshTokenService.rotate(eq("old-refresh"), nullable(String.class), nullable(String.class)))
                .thenReturn(new RefreshTokenService.RotationResult(user, "new-refresh"));
        when(jwtUtils.generateToken("jane@example.com", userId, "ROLE_USER")).thenReturn("fresh-access-jwt");

        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(new Cookie("ats_refresh_token", "old-refresh")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("fresh-access-jwt"))
                .andExpect(jsonPath("$.email").value("jane@example.com"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("ats_refresh_token=new-refresh")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=2592000")));
    }

    @Test
    void refreshShouldReturn401AndClearCookieWhenTokenIsRejected() throws Exception {
        when(refreshTokenService.rotate(eq("revoked-refresh"), nullable(String.class), nullable(String.class)))
                .thenThrow(new RefreshTokenException("Réutilisation d'un jeton de rafraîchissement révoqué."));

        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(new Cookie("ats_refresh_token", "revoked-refresh")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").exists())
                .andExpect(jsonPath("$.code").value("REFRESH_TOKEN_INVALID"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("ats_refresh_token=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
    }

    @Test
    void refreshWithoutCookieShouldReturn401() throws Exception {
        mockMvc.perform(post("/api/auth/refresh"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("REFRESH_TOKEN_MISSING"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));

        verify(refreshTokenService, never()).rotate(any(), any(), any());
    }

    @Test
    void logoutShouldRevokeCurrentRefreshTokenAndClearCookie() throws Exception {
        mockMvc.perform(post("/api/auth/logout")
                        .cookie(new Cookie("ats_refresh_token", "current-refresh")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").exists())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("ats_refresh_token=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Path=/api/auth")));

        verify(refreshTokenService).revoke("current-refresh");
    }

    @Test
    void logoutWithoutCookieShouldStillClearCookie() throws Exception {
        mockMvc.perform(post("/api/auth/logout"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));

        verify(refreshTokenService, never()).revoke(any());
    }
}
