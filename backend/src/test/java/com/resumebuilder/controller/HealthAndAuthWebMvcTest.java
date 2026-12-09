package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {HealthController.class, AuthController.class})
@Import({SecurityConfig.class, JwtFilter.class})
class HealthAndAuthWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private UserRepository userRepository;

    @MockitoBean
    private UserTokensQuotaRepository quotaRepository;

    @MockitoBean
    private JwtUtils jwtUtils;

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
        when(quotaRepository.save(any(UserTokensQuota.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jwtUtils.generateToken("new@example.com", userId)).thenReturn("mock-jwt-token");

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
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void loginShouldReturnTokenOnValidCredentialsAnd401OnInvalid() throws Exception {
        UUID userId = UUID.randomUUID();
        User existing = new User("jane@example.com", passwordEncoder.encode("Secret123!"));
        existing.setId(userId);
        when(userRepository.findByEmail("jane@example.com")).thenReturn(Optional.of(existing));
        when(jwtUtils.generateToken("jane@example.com", userId)).thenReturn("valid-jwt");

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
}
