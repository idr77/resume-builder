package com.resumebuilder.controller;

import com.resumebuilder.service.PlanEntitlementsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

@RestController
@RequestMapping("/api/health")
public class HealthController {

    private final PlanEntitlementsService entitlementsService;

    public HealthController(PlanEntitlementsService entitlementsService) {
        this.entitlementsService = entitlementsService;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> healthCheck() {
        return ResponseEntity.ok(Map.of(
                "status", "UP",
                "message", "Resume Builder Server is running smoothly.",
                "freemiumEnabled", entitlementsService.isFreemiumEnabled(),
                "stripeConfigured", entitlementsService.isStripeConfigured()
        ));
    }
}
