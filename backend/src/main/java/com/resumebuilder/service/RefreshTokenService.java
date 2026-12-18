package com.resumebuilder.service;

import com.resumebuilder.entity.RefreshToken;
import com.resumebuilder.entity.User;
import com.resumebuilder.exception.RefreshTokenException;
import com.resumebuilder.repository.RefreshTokenRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Issues, rotates and revokes opaque refresh tokens.
 *
 * <p>Only the SHA-256 hash of a token is persisted; the raw value never touches the database.
 * Rotation revokes the presented token and issues a fresh one. Presenting an already revoked
 * token is treated as theft and revokes every active token of the user (token family).</p>
 */
@Service
public class RefreshTokenService {

    private static final int TOKEN_BYTE_LENGTH = 32;
    private static final int MAX_USER_AGENT_LENGTH = 512;
    private static final int MAX_IP_LENGTH = 64;

    private final RefreshTokenRepository tokenRepository;
    private final long expirationDays;
    private final Clock clock;
    private final SecureRandom secureRandom;

    @Autowired
    public RefreshTokenService(
            RefreshTokenRepository tokenRepository,
            @Value("${app.auth.refresh-expiration-days:30}") long expirationDays
    ) {
        this(tokenRepository, expirationDays, Clock.systemUTC());
    }

    RefreshTokenService(RefreshTokenRepository tokenRepository, long expirationDays, Clock clock) {
        this.tokenRepository = tokenRepository;
        this.expirationDays = expirationDays;
        this.clock = clock;
        this.secureRandom = new SecureRandom();
    }

    public record RotationResult(User user, String rawToken) {}

    /**
     * Issues a new refresh token for the user and returns its raw value (to be sent as an HttpOnly cookie).
     */
    @Transactional
    public String issueToken(User user, String userAgent, String ipAddress) {
        OffsetDateTime now = OffsetDateTime.now(clock);
        return issueTokenInternal(user, now, userAgent, ipAddress);
    }

    private String issueTokenInternal(User user, OffsetDateTime now, String userAgent, String ipAddress) {
        String rawToken = generateRawToken();
        RefreshToken token = new RefreshToken(
                user,
                hashToken(rawToken),
                now.plusDays(expirationDays),
                now
        );
        token.setUserAgent(truncate(userAgent, MAX_USER_AGENT_LENGTH));
        token.setIpAddress(truncate(ipAddress, MAX_IP_LENGTH));
        tokenRepository.save(token);
        return rawToken;
    }

    /**
     * Validates the presented refresh token, revokes it and issues a new one (rotation).
     *
     * @throws RefreshTokenException if the token is missing, unknown, expired, or already revoked
     *         (in which case the whole token family of the user is revoked).
     */
    @Transactional
    public RotationResult rotate(String rawToken, String userAgent, String ipAddress) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new RefreshTokenException("Jeton de rafraîchissement absent.");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        RefreshToken existing = tokenRepository.findByTokenHash(hashToken(rawToken))
                .orElseThrow(() -> new RefreshTokenException("Jeton de rafraîchissement invalide."));

        if (existing.isRevoked()) {
            // Reuse of an already rotated/revoked token: possible theft, revoke the whole family.
            revokeActiveTokensForUser(existing.getUser().getId(), now);
            throw new RefreshTokenException("Réutilisation d'un jeton de rafraîchissement révoqué.");
        }
        if (existing.isExpired(now)) {
            existing.setRevokedAt(now);
            tokenRepository.save(existing);
            throw new RefreshTokenException("Jeton de rafraîchissement expiré.");
        }

        existing.setRevokedAt(now);
        existing.setLastUsedAt(now);
        tokenRepository.save(existing);

        User user = existing.getUser();
        String newRawToken = issueTokenInternal(user, now, userAgent, ipAddress);
        return new RotationResult(user, newRawToken);
    }

    /**
     * Revokes a single refresh token (logout). Silently ignores unknown or already revoked tokens.
     */
    @Transactional
    public boolean revoke(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return false;
        }
        Optional<RefreshToken> found = tokenRepository.findByTokenHash(hashToken(rawToken));
        if (found.isEmpty()) {
            return false;
        }
        RefreshToken token = found.get();
        if (!token.isRevoked()) {
            OffsetDateTime now = OffsetDateTime.now(clock);
            token.setRevokedAt(now);
            token.setLastUsedAt(now);
            tokenRepository.save(token);
        }
        return true;
    }

    /**
     * Revokes every active refresh token of a user (e.g. password reset).
     */
    @Transactional
    public void revokeAllForUser(UUID userId) {
        if (userId == null) {
            return;
        }
        revokeActiveTokensForUser(userId, OffsetDateTime.now(clock));
    }

    private void revokeActiveTokensForUser(UUID userId, OffsetDateTime now) {
        List<RefreshToken> activeTokens = tokenRepository.findAllByUserIdAndRevokedAtIsNull(userId);
        if (activeTokens.isEmpty()) {
            return;
        }
        for (RefreshToken active : activeTokens) {
            active.setRevokedAt(now);
        }
        tokenRepository.saveAll(activeTokens);
    }

    private String generateRawToken() {
        byte[] randomBytes = new byte[TOKEN_BYTE_LENGTH];
        secureRandom.nextBytes(randomBytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        return trimmed.length() <= maxLength ? trimmed : trimmed.substring(0, maxLength);
    }

    static String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }
}
