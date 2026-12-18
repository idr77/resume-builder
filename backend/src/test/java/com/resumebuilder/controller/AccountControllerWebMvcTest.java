package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.service.AccountService;
import com.resumebuilder.service.RefreshCookieService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AccountController.class)
@Import({SecurityConfig.class, JwtFilter.class, RefreshCookieService.class})
class AccountControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AccountService accountService;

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
    void exportReturnsAttachmentJsonForCurrentUser() throws Exception {
        UUID userId = UUID.randomUUID();
        when(accountService.exportAccountData(userId)).thenReturn(Map.of(
                "user", Map.of("email", "user@example.com"),
                "apiKeys", List.of()
        ));

        mockMvc.perform(get("/api/account/export").with(authentication(authFor(userId))))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        containsString("attachment; filename=\"resumebuilder-export-")))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString(".json\"")))
                .andExpect(jsonPath("$.user.email").value("user@example.com"))
                .andExpect(jsonPath("$.apiKeys").isArray());

        verify(accountService).exportAccountData(userId);
    }

    @Test
    void exportRequiresAuthentication() throws Exception {
        mockMvc.perform(get("/api/account/export"))
                .andExpect(status().isForbidden());
    }

    @Test
    void deleteWithValidPasswordReturnsOkAndClearsRefreshCookie() throws Exception {
        UUID userId = UUID.randomUUID();
        doNothing().when(accountService).deleteAccount(userId, "Secret123!");

        mockMvc.perform(delete("/api/account")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"Secret123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").exists())
                .andExpect(header().string(HttpHeaders.SET_COOKIE,
                        containsString("ats_refresh_token=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
    }

    @Test
    void deleteWithWrongPasswordReturns400WithError() throws Exception {
        UUID userId = UUID.randomUUID();
        doThrow(new IllegalArgumentException("Mot de passe incorrect."))
                .when(accountService).deleteAccount(eq(userId), any());

        mockMvc.perform(delete("/api/account")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"Wrong\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Mot de passe incorrect."));
    }

    @Test
    void deleteWithBlankPasswordReturns400WithError() throws Exception {
        UUID userId = UUID.randomUUID();

        mockMvc.perform(delete("/api/account")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void deleteRequiresAuthentication() throws Exception {
        mockMvc.perform(delete("/api/account")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"Secret123!\"}"))
                .andExpect(status().isForbidden());
    }
}
