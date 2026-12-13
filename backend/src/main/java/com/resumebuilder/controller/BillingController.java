package com.resumebuilder.controller;

import com.resumebuilder.dto.EntitlementsResponse;
import com.resumebuilder.service.BillingService;
import com.resumebuilder.service.PlanEntitlementsService;
import com.stripe.exception.StripeException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/billing")
public class BillingController {

    private final PlanEntitlementsService entitlementsService;
    private final BillingService billingService;

    public BillingController(PlanEntitlementsService entitlementsService, BillingService billingService) {
        this.entitlementsService = entitlementsService;
        this.billingService = billingService;
    }

    private UUID getAuthenticatedUserId() {
        String userIdStr = (String) SecurityContextHolder.getContext().getAuthentication().getCredentials();
        return UUID.fromString(userIdStr);
    }

    @GetMapping("/entitlements")
    public ResponseEntity<EntitlementsResponse> getEntitlements() {
        UUID userId = getAuthenticatedUserId();
        return ResponseEntity.ok(entitlementsService.getEntitlements(userId));
    }

    @PostMapping("/checkout-session")
    public ResponseEntity<?> createCheckoutSession(@RequestBody(required = false) Map<String, String> payload) {
        UUID userId = getAuthenticatedUserId();
        String cycle = (payload != null && payload.get("billingCycle") != null)
                ? payload.get("billingCycle")
                : "MONTHLY";
        try {
            String url = billingService.createCheckoutSession(userId, cycle);
            return ResponseEntity.ok(Map.of("url", url));
        } catch (IllegalStateException ex) {
            if ("BILLING_NOT_CONFIGURED".equals(ex.getMessage())) {
                return ResponseEntity.status(503).body(Map.of(
                        "code", "BILLING_NOT_CONFIGURED",
                        "error", "Le paiement en ligne Stripe n'est pas encore activé sur cette instance."
                ));
            }
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (StripeException ex) {
            return ResponseEntity.status(502).body(Map.of("error", "Erreur Stripe : " + ex.getMessage()));
        }
    }

    @PostMapping("/portal-session")
    public ResponseEntity<?> createPortalSession() {
        UUID userId = getAuthenticatedUserId();
        try {
            String url = billingService.createCustomerPortalSession(userId);
            return ResponseEntity.ok(Map.of("url", url));
        } catch (IllegalStateException ex) {
            if ("BILLING_NOT_CONFIGURED".equals(ex.getMessage())) {
                return ResponseEntity.status(503).body(Map.of(
                        "code", "BILLING_NOT_CONFIGURED",
                        "error", "Le portail de facturation Stripe n'est pas configuré sur cette instance."
                ));
            }
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (StripeException ex) {
            return ResponseEntity.status(502).body(Map.of("error", "Erreur Stripe : " + ex.getMessage()));
        }
    }
}
