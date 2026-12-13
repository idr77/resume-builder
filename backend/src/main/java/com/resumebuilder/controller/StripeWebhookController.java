package com.resumebuilder.controller;

import com.resumebuilder.service.BillingService;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.model.Event;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/webhooks")
public class StripeWebhookController {

    private final BillingService billingService;

    public StripeWebhookController(BillingService billingService) {
        this.billingService = billingService;
    }

    @PostMapping("/stripe")
    public ResponseEntity<?> handleStripeWebhook(
            @RequestBody String payload,
            @RequestHeader(value = "Stripe-Signature", required = false) String sigHeader) {
        if (sigHeader == null || sigHeader.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "En-tête Stripe-Signature manquant."));
        }
        try {
            Event event = billingService.verifyAndConstructEvent(payload, sigHeader);
            boolean processed = billingService.processStripeEvent(event);
            return ResponseEntity.ok(Map.of("received", true, "processed", processed));
        } catch (SignatureVerificationException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", "Signature Webhook invalide."));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(503).body(Map.of("error", ex.getMessage()));
        }
    }
}
