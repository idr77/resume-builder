package com.resumebuilder.controller;

import com.resumebuilder.dto.ExtractJobRequest;
import com.resumebuilder.dto.ExtractedJobOffer;
import com.resumebuilder.service.RateLimitService;
import com.resumebuilder.service.joboffer.JobOfferExtractionService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Import d'une offre d'emploi depuis une URL publique (récupération serveur, sans CORS).
 * Endpoint authentifié, limité en débit par utilisateur (repli IP).
 */
@RestController
@RequestMapping("/api/jobs")
public class JobController {

    private final JobOfferExtractionService extractionService;
    private final RateLimitService rateLimitService;

    public JobController(JobOfferExtractionService extractionService, RateLimitService rateLimitService) {
        this.extractionService = extractionService;
        this.rateLimitService = rateLimitService;
    }

    private String resolveClientKey(HttpServletRequest request) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getCredentials() instanceof String userId
                && !userId.isBlank()) {
            return "user:" + userId;
        }
        String forwarded = request != null ? request.getHeader("X-Forwarded-For") : null;
        if (forwarded != null && !forwarded.isBlank()) {
            return "ip:" + forwarded.split(",")[0].trim();
        }
        return "ip:" + (request != null ? request.getRemoteAddr() : "unknown");
    }

    @PostMapping("/extract")
    public ResponseEntity<ExtractedJobOffer> extractJobOffer(
            @Valid @RequestBody ExtractJobRequest request,
            HttpServletRequest httpRequest) {
        rateLimitService.checkJobExtractRateLimit(resolveClientKey(httpRequest));
        ExtractedJobOffer offer = extractionService.extract(request.url());
        return ResponseEntity.ok(offer);
    }
}
