package com.resumebuilder.controller;

import com.resumebuilder.exception.FeatureLockedException;
import com.resumebuilder.exception.ShareLinkNotFoundException;
import com.resumebuilder.service.ResumeShareLinkService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Authenticated management of public read-only resume share links (lot 15, Pro).
 */
@RestController
@RequestMapping("/api/resumes/share-links")
public class ResumeShareLinkController {

    private final ResumeShareLinkService shareLinkService;

    public ResumeShareLinkController(ResumeShareLinkService shareLinkService) {
        this.shareLinkService = shareLinkService;
    }

    private UUID getAuthenticatedUserId() {
        String userIdStr = (String) SecurityContextHolder.getContext().getAuthentication().getCredentials();
        return UUID.fromString(userIdStr);
    }

    private UUID parseUuid(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return UUID.fromString(value.toString().trim());
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private Integer parseInteger(Object value) {
        if (value == null || (value instanceof String s && s.isBlank())) {
            return null;
        }
        if (value instanceof Number n) {
            return n.intValue();
        }
        try {
            return Integer.parseInt(value.toString().trim());
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("La durée de validité est invalide.");
        }
    }

    @PostMapping
    public ResponseEntity<?> createShareLink(@RequestBody(required = false) Map<String, Object> payload) {
        UUID userId = getAuthenticatedUserId();
        if (payload == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Corps de requête invalide."));
        }
        UUID versionId = parseUuid(payload.get("resumeVersionId"));
        if (versionId == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Le champ resumeVersionId est obligatoire."));
        }
        try {
            Integer expiresInDays = parseInteger(payload.get("expiresInDays"));
            return ResponseEntity.ok(shareLinkService.createShareLink(userId, versionId, expiresInDays));
        } catch (FeatureLockedException ex) {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("error", ex.getMessage());
            body.put("code", ex.getCode());
            body.put("feature", ex.getFeature());
            if (ex.getLimit() != null) {
                body.put("limit", ex.getLimit());
            }
            return ResponseEntity.status(403).body(body);
        } catch (ShareLinkNotFoundException ex) {
            return ResponseEntity.status(404).body(Map.of("error", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    @GetMapping
    public ResponseEntity<?> listShareLinks() {
        UUID userId = getAuthenticatedUserId();
        return ResponseEntity.ok(shareLinkService.listActiveLinks(userId));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> revokeShareLink(@PathVariable String id) {
        UUID userId = getAuthenticatedUserId();
        UUID linkId = parseUuid(id);
        if (linkId == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Identifiant de lien invalide."));
        }
        boolean revoked = shareLinkService.revokeLink(userId, linkId);
        if (!revoked) {
            return ResponseEntity.status(404).body(Map.of("error", "Lien de partage introuvable ou non autorisé."));
        }
        return ResponseEntity.ok(Map.of("success", true));
    }
}
