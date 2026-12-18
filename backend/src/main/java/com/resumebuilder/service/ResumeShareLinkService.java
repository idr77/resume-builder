package com.resumebuilder.service;

import com.resumebuilder.entity.ResumeShareLink;
import com.resumebuilder.entity.ResumeVersion;
import com.resumebuilder.entity.User;
import com.resumebuilder.exception.ShareLinkNotFoundException;
import com.resumebuilder.repository.ResumeShareLinkRepository;
import com.resumebuilder.repository.ResumeVersionRepository;
import com.resumebuilder.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Business logic for public read-only resume share links (lot 15).
 *
 * Security model:
 * - The clear token is generated server-side (32 random bytes, URL-safe Base64 without padding)
 *   and returned only once at creation time.
 * - Only its SHA-256 hex digest is stored (CHAR(64)); lookups hash the presented token.
 * - Unknown / revoked / expired tokens all produce the same generic 404 answer.
 */
@Service
public class ResumeShareLinkService {

    public static final int MAX_EXPIRY_DAYS = 3650;
    public static final String GENERIC_NOT_FOUND_MESSAGE =
            "Ce lien de partage est introuvable ou n'est plus actif.";

    private static final int TOKEN_BYTES = 32;
    private static final Pattern TOKEN_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{32,128}$");
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final ResumeShareLinkRepository shareLinkRepository;
    private final ResumeVersionRepository versionRepository;
    private final UserRepository userRepository;
    private final PlanEntitlementsService entitlementsService;
    private final String publicBaseUrl;

    public ResumeShareLinkService(ResumeShareLinkRepository shareLinkRepository,
                                  ResumeVersionRepository versionRepository,
                                  UserRepository userRepository,
                                  PlanEntitlementsService entitlementsService,
                                  @Value("${app.public-base-url:}") String publicBaseUrl) {
        this.shareLinkRepository = shareLinkRepository;
        this.versionRepository = versionRepository;
        this.userRepository = userRepository;
        this.entitlementsService = entitlementsService;
        this.publicBaseUrl = publicBaseUrl;
    }

    /** Generates a URL-safe random token (32 bytes => 43 characters, no padding). */
    public static String generateToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** Returns the lowercase SHA-256 hex digest (64 chars) of a token. */
    public static String hashToken(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(token.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                sb.append(Character.forDigit((b >> 4) & 0xF, 16));
                sb.append(Character.forDigit(b & 0xF, 16));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }

    public static boolean isValidTokenFormat(String token) {
        return token != null && TOKEN_PATTERN.matcher(token).matches();
    }

    @Transactional
    public Map<String, Object> createShareLink(UUID userId, UUID resumeVersionId, Integer expiresInDays) {
        if (resumeVersionId == null) {
            throw new IllegalArgumentException("Le champ resumeVersionId est obligatoire.");
        }
        Integer days = expiresInDays;
        if (days != null && days <= 0) {
            days = null;
        }
        if (days != null && days > MAX_EXPIRY_DAYS) {
            throw new IllegalArgumentException("La durée de validité du lien est trop longue.");
        }

        entitlementsService.assertCanUsePublicShare(userId);

        ResumeVersion version = versionRepository.findByResumeUser_IdAndId(userId, resumeVersionId)
                .orElseThrow(() -> new ShareLinkNotFoundException("Version introuvable ou non autorisée."));

        OffsetDateTime now = OffsetDateTime.now();
        String token = generateToken();

        ResumeShareLink link = new ResumeShareLink();
        User user = userRepository.getReferenceById(userId);
        link.setUser(user);
        link.setResumeVersion(version);
        link.setTokenHash(hashToken(token));
        link.setCreatedAt(now);
        link.setExpiresAt(days != null ? now.plusDays(days) : null);
        link.setViewCount(0);

        ResumeShareLink saved = shareLinkRepository.save(link);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", saved.getId() != null ? saved.getId().toString() : null);
        body.put("token", token);
        body.put("url", buildShareUrl(token));
        body.put("expiresAt", saved.getExpiresAt() != null ? saved.getExpiresAt().toString() : null);
        body.put("createdAt", now.toString());
        return body;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listActiveLinks(UUID userId) {
        OffsetDateTime now = OffsetDateTime.now();
        List<ResumeShareLink> links = shareLinkRepository.findActiveByUserId(userId, now);
        List<Map<String, Object>> result = new ArrayList<>();
        for (ResumeShareLink link : links) {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("id", link.getId() != null ? link.getId().toString() : null);
            ResumeVersion version = link.getResumeVersion();
            map.put("resumeVersionId", version != null && version.getId() != null ? version.getId().toString() : null);
            map.put("versionName", version != null ? version.getVersionName() : null);
            map.put("createdAt", link.getCreatedAt() != null ? link.getCreatedAt().toString() : null);
            map.put("expiresAt", link.getExpiresAt() != null ? link.getExpiresAt().toString() : null);
            map.put("viewCount", link.getViewCount());
            map.put("lastViewedAt", link.getLastViewedAt() != null ? link.getLastViewedAt().toString() : null);
            result.add(map);
        }
        return result;
    }

    @Transactional
    public boolean revokeLink(UUID userId, UUID linkId) {
        Optional<ResumeShareLink> opt = shareLinkRepository.findByIdAndUserId(linkId, userId);
        if (opt.isEmpty()) {
            return false;
        }
        ResumeShareLink link = opt.get();
        if (link.getRevokedAt() == null) {
            link.setRevokedAt(OffsetDateTime.now());
            shareLinkRepository.save(link);
        }
        return true;
    }

    /**
     * Resolves a public token to read-only resume data, then increments the view counter
     * atomically. Throws a generic {@link ShareLinkNotFoundException} when the token is
     * malformed, unknown, revoked or expired.
     */
    @Transactional
    public Map<String, Object> resolvePublicShare(String rawToken) {
        if (!isValidTokenFormat(rawToken)) {
            throw new ShareLinkNotFoundException(GENERIC_NOT_FOUND_MESSAGE);
        }
        OffsetDateTime now = OffsetDateTime.now();
        ResumeShareLink link = shareLinkRepository.findByTokenHash(hashToken(rawToken))
                .orElseThrow(() -> new ShareLinkNotFoundException(GENERIC_NOT_FOUND_MESSAGE));
        if (!link.isActive(now)) {
            throw new ShareLinkNotFoundException(GENERIC_NOT_FOUND_MESSAGE);
        }
        ResumeVersion version = link.getResumeVersion();
        if (version == null) {
            throw new ShareLinkNotFoundException(GENERIC_NOT_FOUND_MESSAGE);
        }

        Map<String, Object> resumeData = version.getResumeData();
        String language = resolveLanguage(resumeData, version);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", version.getVersionName());
        body.put("language", language);
        body.put("resumeData", resumeData);
        body.put("expiresAt", link.getExpiresAt() != null ? link.getExpiresAt().toString() : null);
        OffsetDateTime updatedAt = version.getUpdatedAt() != null ? version.getUpdatedAt() : version.getCreatedAt();
        body.put("updatedAt", updatedAt != null ? updatedAt.toString() : now.toString());

        // Short atomic UPDATE: no long-lived lock, safe under concurrent readers.
        shareLinkRepository.recordView(link.getId(), now);
        return body;
    }

    private String resolveLanguage(Map<String, Object> resumeData, ResumeVersion version) {
        if (resumeData != null && resumeData.get("language") instanceof String lang) {
            if ("fr".equals(lang) || "en".equals(lang)) {
                return lang;
            }
        }
        if (version.getResume() != null && version.getResume().getLanguage() != null) {
            String lang = version.getResume().getLanguage().trim().toLowerCase();
            if ("fr".equals(lang) || "en".equals(lang)) {
                return lang;
            }
        }
        return "fr";
    }

    private String buildShareUrl(String token) {
        String base = publicBaseUrl == null ? "" : publicBaseUrl.trim();
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base + "/?share=" + token;
    }
}
