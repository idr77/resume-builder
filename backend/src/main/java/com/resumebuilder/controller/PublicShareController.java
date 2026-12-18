package com.resumebuilder.controller;

import com.resumebuilder.exception.RateLimitExceededException;
import com.resumebuilder.exception.ShareLinkNotFoundException;
import com.resumebuilder.service.RateLimitService;
import com.resumebuilder.service.ResumeShareLinkService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Public (unauthenticated) read-only endpoint for shared resume versions (lot 15).
 * No account data is ever returned, only the shared CV snapshot.
 */
@RestController
@RequestMapping("/api/public/shared-resumes")
public class PublicShareController {

    private final ResumeShareLinkService shareLinkService;
    private final RateLimitService rateLimitService;

    public PublicShareController(ResumeShareLinkService shareLinkService,
                                 RateLimitService rateLimitService) {
        this.shareLinkService = shareLinkService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping("/{token}")
    public ResponseEntity<?> getSharedResume(@PathVariable String token, HttpServletRequest request) {
        try {
            rateLimitService.checkPublicShareRateLimit(resolveClientKey(request));
        } catch (RateLimitExceededException ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error", ex.getMessage()));
        }
        try {
            return ResponseEntity.ok(shareLinkService.resolvePublicShare(token));
        } catch (ShareLinkNotFoundException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", ex.getMessage()));
        }
    }

    private String resolveClientKey(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
