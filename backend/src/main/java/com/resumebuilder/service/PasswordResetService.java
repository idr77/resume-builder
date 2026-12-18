package com.resumebuilder.service;

import com.resumebuilder.entity.PasswordResetToken;
import com.resumebuilder.entity.User;
import com.resumebuilder.repository.PasswordResetTokenRepository;
import com.resumebuilder.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final int TOKEN_BYTE_LENGTH = 32;
    private static final int MAX_PASSWORD_LENGTH = 128;

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final RefreshTokenService refreshTokenService;
    private final PasswordEncoder passwordEncoder;
    private final JavaMailSender mailSender;
    private final SecureRandom secureRandom;
    private final Clock clock;

    private final long expirationMinutes;
    private final int minPasswordLength;
    private final String frontendBaseUrl;
    private final String mailFrom;
    private final String mailHost;

    @Autowired
    public PasswordResetService(
            UserRepository userRepository,
            PasswordResetTokenRepository tokenRepository,
            RefreshTokenService refreshTokenService,
            PasswordEncoder passwordEncoder,
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${app.auth.reset-token-expiration-minutes:30}") long expirationMinutes,
            @Value("${app.auth.reset-min-password-length:8}") int minPasswordLength,
            @Value("${app.auth.frontend-base-url:http://localhost:5173}") String frontendBaseUrl,
            @Value("${app.auth.mail-from:noreply@resumebuilder.local}") String mailFrom,
            @Value("${spring.mail.host:}") String mailHost
    ) {
        this(
                userRepository,
                tokenRepository,
                refreshTokenService,
                passwordEncoder,
                mailSenderProvider.getIfAvailable(),
                Clock.systemUTC(),
                expirationMinutes,
                minPasswordLength,
                frontendBaseUrl,
                mailFrom,
                mailHost
        );
    }

    PasswordResetService(
            UserRepository userRepository,
            PasswordResetTokenRepository tokenRepository,
            RefreshTokenService refreshTokenService,
            PasswordEncoder passwordEncoder,
            JavaMailSender mailSender,
            Clock clock,
            long expirationMinutes,
            int minPasswordLength,
            String frontendBaseUrl,
            String mailFrom,
            String mailHost
    ) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.refreshTokenService = refreshTokenService;
        this.passwordEncoder = passwordEncoder;
        this.mailSender = mailSender;
        this.secureRandom = new SecureRandom();
        this.clock = clock;
        this.expirationMinutes = expirationMinutes;
        this.minPasswordLength = minPasswordLength;
        this.frontendBaseUrl = frontendBaseUrl;
        this.mailFrom = mailFrom;
        this.mailHost = mailHost;
    }

    /**
     * Initiates a password reset request. Always completes silently for unknown emails
     * to prevent account enumeration, while issuing and delivering a single-use token
     * when a matching user exists.
     */
    public void requestPasswordReset(String email, String language) {
        String normalizedEmail = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        if (normalizedEmail.isEmpty() || !EMAIL_PATTERN.matcher(normalizedEmail).matches()) {
            throw new IllegalArgumentException("Adresse e-mail invalide.");
        }

        Optional<User> userOpt = userRepository.findByEmailIgnoreCase(normalizedEmail);
        if (userOpt.isEmpty()) {
            return;
        }

        User user = userOpt.get();
        String rawToken = issueTokenForUser(user);
        deliverResetInstructions(user.getEmail(), rawToken, language);
    }

    @Transactional
    protected String issueTokenForUser(User user) {
        OffsetDateTime now = OffsetDateTime.now(clock);
        invalidateActiveTokensForUser(user.getId(), now);

        String rawToken = generateRawToken();
        String tokenHash = hashToken(rawToken);
        PasswordResetToken resetToken = new PasswordResetToken(
                user,
                tokenHash,
                now.plusMinutes(expirationMinutes),
                now
        );
        tokenRepository.save(resetToken);
        return rawToken;
    }

    /**
     * Checks whether a raw reset token exists, has not expired, and has not been used.
     */
    @Transactional(readOnly = true)
    public boolean isTokenValid(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return false;
        }
        String tokenHash = hashToken(rawToken.trim());
        OffsetDateTime now = OffsetDateTime.now(clock);
        return tokenRepository.findByTokenHash(tokenHash)
                .map(token -> token.isValidAt(now))
                .orElse(false);
    }

    /**
     * Validates a single-use reset token, updates the user's password hash,
     * and marks the token (and any other outstanding tokens) as used.
     */
    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new IllegalArgumentException("Jeton de réinitialisation requis.");
        }
        if (newPassword == null || newPassword.length() < minPasswordLength) {
            throw new IllegalArgumentException(
                    "Le nouveau mot de passe doit contenir au moins " + minPasswordLength + " caractères."
            );
        }
        if (newPassword.length() > MAX_PASSWORD_LENGTH) {
            throw new IllegalArgumentException(
                    "Le nouveau mot de passe ne doit pas dépasser " + MAX_PASSWORD_LENGTH + " caractères."
            );
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        String tokenHash = hashToken(rawToken.trim());
        PasswordResetToken resetToken = tokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new IllegalArgumentException("Ce jeton de réinitialisation est invalide ou expiré."));

        if (!resetToken.isValidAt(now)) {
            throw new IllegalArgumentException("Ce jeton de réinitialisation est invalide, expiré ou déjà utilisé.");
        }

        User user = resetToken.getUser();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setUpdatedAt(now);
        userRepository.save(user);

        resetToken.setUsedAt(now);
        tokenRepository.save(resetToken);
        invalidateActiveTokensForUser(user.getId(), now);
        refreshTokenService.revokeAllForUser(user.getId());
    }

    private void invalidateActiveTokensForUser(java.util.UUID userId, OffsetDateTime now) {
        List<PasswordResetToken> activeTokens = tokenRepository.findAllByUserIdAndUsedAtIsNull(userId);
        for (PasswordResetToken active : activeTokens) {
            if (active.getUsedAt() == null) {
                active.setUsedAt(now);
            }
        }
        if (!activeTokens.isEmpty()) {
            tokenRepository.saveAll(activeTokens);
        }
    }

    private void deliverResetInstructions(String recipientEmail, String rawToken, String language) {
        String resetUrl = buildResetUrl(rawToken);
        boolean isEnglish = "en".equalsIgnoreCase(language);

        if (mailSender != null && mailHost != null && !mailHost.isBlank()) {
            try {
                SimpleMailMessage message = new SimpleMailMessage();
                message.setFrom(mailFrom);
                message.setTo(recipientEmail);
                message.setSubject(isEnglish
                        ? "ResumeBuilder — Reset your password"
                        : "ResumeBuilder — Réinitialisation de votre mot de passe");
                message.setText(buildEmailBody(resetUrl, rawToken, isEnglish));
                mailSender.send(message);
                log.info("Password reset email dispatched to {}", recipientEmail);
                return;
            } catch (Exception ex) {
                log.error("Failed to dispatch password reset email to {}: {}", recipientEmail, ex.getMessage());
                return;
            }
        }

        // Self-hosted fallback when SMTP (MAIL_HOST) is not configured: log instructions server-side only
        log.warn(
                "[NO-SMTP] SMTP not configured (MAIL_HOST empty). Password reset requested for {}. Reset URL: {} | Token: {}",
                recipientEmail,
                resetUrl,
                rawToken
        );
    }

    String buildResetUrl(String rawToken) {
        String base = (frontendBaseUrl == null || frontendBaseUrl.isBlank())
                ? "http://localhost:5173"
                : frontendBaseUrl.trim();
        String encodedToken = URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        String separator = base.contains("?") ? "&" : (base.endsWith("/") ? "?" : "/?");
        if (base.contains("?")) {
            return base + separator + "resetToken=" + encodedToken;
        }
        if (base.endsWith("/")) {
            return base + "?resetToken=" + encodedToken;
        }
        return base + "/?resetToken=" + encodedToken;
    }

    private String buildEmailBody(String resetUrl, String rawToken, boolean isEnglish) {
        if (isEnglish) {
            return "Hello,\n\n"
                    + "You requested a password reset for your ResumeBuilder Cloud account.\n\n"
                    + "Open the link below to set a new password (valid for " + expirationMinutes + " minutes):\n"
                    + resetUrl + "\n\n"
                    + "Or paste this single-use reset token into the reset form:\n"
                    + rawToken + "\n\n"
                    + "If you did not request this change, you can safely ignore this email.\n";
        }
        return "Bonjour,\n\n"
                + "Vous avez demandé la réinitialisation du mot de passe de votre compte ResumeBuilder Cloud.\n\n"
                + "Ouvrez le lien ci-dessous pour définir un nouveau mot de passe (valide " + expirationMinutes + " minutes) :\n"
                + resetUrl + "\n\n"
                + "Ou copiez ce jeton à usage unique dans le formulaire de réinitialisation :\n"
                + rawToken + "\n\n"
                + "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.\n";
    }

    private String generateRawToken() {
        byte[] randomBytes = new byte[TOKEN_BYTE_LENGTH];
        secureRandom.nextBytes(randomBytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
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
