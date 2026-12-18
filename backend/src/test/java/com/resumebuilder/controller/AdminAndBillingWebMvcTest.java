package com.resumebuilder.controller;

import com.resumebuilder.config.JwtFilter;
import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.config.SecurityConfig;
import com.resumebuilder.dto.AdminUserUsageRow;
import com.resumebuilder.dto.EntitlementsResponse;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.TokenUsageLogRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import com.resumebuilder.service.AdminUsageService;
import com.resumebuilder.service.BillingService;
import com.resumebuilder.service.FreemiumSettingsService;
import com.resumebuilder.service.PlanEntitlementsService;
import com.resumebuilder.service.RateLimitService;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.model.Event;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {BillingController.class, AdminController.class, StripeWebhookController.class})
@Import({SecurityConfig.class, JwtFilter.class})
class AdminAndBillingWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PlanEntitlementsService entitlementsService;

    @MockitoBean
    private BillingService billingService;

    @MockitoBean
    private UserRepository userRepository;

    @MockitoBean
    private UserTokensQuotaRepository quotaRepository;

    @MockitoBean
    private TokenUsageLogRepository tokenUsageLogRepository;

    @MockitoBean
    private RateLimitService rateLimitService;

    @MockitoBean
    private FreemiumSettingsService freemiumSettingsService;

    @MockitoBean
    private AdminUsageService adminUsageService;

    @MockitoBean
    private JwtUtils jwtUtils;

    private UsernamePasswordAuthenticationToken authFor(UUID userId, String role) {
        return new UsernamePasswordAuthenticationToken(
                "user@example.com",
                userId.toString(),
                List.of(new SimpleGrantedAuthority(role))
        );
    }

    @Test
    void billingEntitlementsShouldReturnCurrentPlanForAuthenticatedUser() throws Exception {
        UUID userId = UUID.randomUUID();
        EntitlementsResponse mockResp = new EntitlementsResponse(
                "FREE", "FREE", "NONE", false, false, true, true, false, false, false, false,
                30000, 30000, null, null, 2, 5,
                List.of("classic"), List.of("slate", "navy"), List.of("gemini-4-hydrogen"),
                Map.of("templates_premium", false)
        );
        when(entitlementsService.getEntitlements(userId)).thenReturn(mockResp);

        mockMvc.perform(get("/api/billing/entitlements")
                        .with(authentication(authFor(userId, "ROLE_USER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planTier").value("FREE"))
                .andExpect(jsonPath("$.maxVersions").value(2))
                .andExpect(jsonPath("$.stripeConfigured").value(false));
    }

    @Test
    void adminRoutesShouldRejectRegularUsersAndAllowAdmins() throws Exception {
        UUID regularUserId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();

        // Regular user gets 403
        mockMvc.perform(get("/api/admin/users")
                        .with(authentication(authFor(regularUserId, "ROLE_USER"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/settings")
                        .with(authentication(authFor(regularUserId, "ROLE_USER"))))
                .andExpect(status().isForbidden());

        // Admin can grant complimentary PRO
        User target = new User("friend@example.com", "hash");
        target.setId(targetUserId);
        UserTokensQuota quota = new UserTokensQuota(target, 30000, "FREE");

        when(userRepository.findById(targetUserId)).thenReturn(Optional.of(target));
        when(entitlementsService.getOrCreateQuota(target)).thenReturn(quota);
        when(entitlementsService.getProTokenAllowance()).thenReturn(500000);
        when(quotaRepository.save(any(UserTokensQuota.class))).thenAnswer(inv -> inv.getArgument(0));

        mockMvc.perform(patch("/api/admin/users/" + targetUserId + "/plan")
                        .with(authentication(authFor(adminId, "ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"planTier\":\"PRO\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void adminUsageUsersShouldRequireAdminRole() throws Exception {
        UUID regularUserId = UUID.randomUUID();
        mockMvc.perform(get("/api/admin/usage/users")
                        .with(authentication(authFor(regularUserId, "ROLE_USER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminUsageUsersShouldReturnPerUserAggregatesForAdmin() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        AdminUserUsageRow row = new AdminUserUsageRow(
                targetId.toString(),
                "alice@example.com",
                "ROLE_USER",
                "PRO",
                1500L,
                12500L,
                7L,
                OffsetDateTime.parse("2026-12-18T09:30:00Z"),
                500000,
                487500,
                OffsetDateTime.parse("2027-01-01T00:00:00Z")
        );
        when(adminUsageService.getUserUsageReport(null, 100)).thenReturn(List.of(row));
        when(adminUsageService.getUserUsageReport("alice", 100)).thenReturn(List.of(row));

        mockMvc.perform(get("/api/admin/usage/users")
                        .with(authentication(authFor(adminId, "ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].userId").value(targetId.toString()))
                .andExpect(jsonPath("$[0].email").value("alice@example.com"))
                .andExpect(jsonPath("$[0].role").value("ROLE_USER"))
                .andExpect(jsonPath("$[0].planTier").value("PRO"))
                .andExpect(jsonPath("$[0].tokensUsedToday").value(1500))
                .andExpect(jsonPath("$[0].tokensUsedMonth").value(12500))
                .andExpect(jsonPath("$[0].requestCount").value(7))
                .andExpect(jsonPath("$[0].lastActivity").exists())
                .andExpect(jsonPath("$[0].monthlyTokenLimit").value(500000))
                .andExpect(jsonPath("$[0].tokenBalance").value(487500));

        mockMvc.perform(get("/api/admin/usage/users")
                        .param("q", "alice")
                        .with(authentication(authFor(adminId, "ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].email").value("alice@example.com"));
    }

    @Test
    void stripeWebhookShouldValidateSignatureWithoutJwt() throws Exception {
        when(billingService.verifyAndConstructEvent("{}", "bad-sig"))
                .thenThrow(new SignatureVerificationException("Invalid signature", "bad-sig"));

        mockMvc.perform(post("/api/webhooks/stripe")
                        .header("Stripe-Signature", "bad-sig")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        Event validEvent = new Event();
        validEvent.setId("evt_123");
        validEvent.setType("invoice.paid");
        when(billingService.verifyAndConstructEvent("{}", "good-sig")).thenReturn(validEvent);
        when(billingService.processStripeEvent(validEvent)).thenReturn(true);

        mockMvc.perform(post("/api/webhooks/stripe")
                        .header("Stripe-Signature", "good-sig")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.received").value(true))
                .andExpect(jsonPath("$.processed").value(true));
    }
}
