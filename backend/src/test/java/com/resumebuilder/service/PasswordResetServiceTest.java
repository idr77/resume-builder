package com.resumebuilder.service;

import com.resumebuilder.entity.PasswordResetToken;
import com.resumebuilder.entity.User;
import com.resumebuilder.repository.PasswordResetTokenRepository;
import com.resumebuilder.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordResetTokenRepository tokenRepository;

    @Mock
    private RefreshTokenService refreshTokenService;

    @Mock
    private JavaMailSender mailSender;

    private PasswordEncoder passwordEncoder;
    private Instant fixedNow;
    private Clock fixedClock;
    private PasswordResetService service;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        fixedNow = Instant.parse("2026-12-13T10:00:00Z");
        fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC);
        service = new PasswordResetService(
                userRepository,
                tokenRepository,
                refreshTokenService,
                passwordEncoder,
                mailSender,
                fixedClock,
                30,
                8,
                "https://example.com/resume-builder",
                "noreply@resumebuilder.local",
                "smtp.example.com"
        );
    }

    @Test
    void requestPasswordResetShouldDoNothingSilentlyForUnknownEmail() {
        when(userRepository.findByEmailIgnoreCase("unknown@example.com")).thenReturn(Optional.empty());

        service.requestPasswordReset("Unknown@example.com", "fr");

        verify(tokenRepository, never()).save(any());
        verify(mailSender, never()).send(any(SimpleMailMessage.class));
    }

    @Test
    void requestPasswordResetShouldStoreHashedTokenAndSendEmail() {
        UUID userId = UUID.randomUUID();
        User user = new User("camille@example.com", passwordEncoder.encode("OldPass123!"));
        user.setId(userId);

        PasswordResetToken oldToken = new PasswordResetToken(
                user,
                "oldhash",
                OffsetDateTime.ofInstant(fixedNow, ZoneOffset.UTC).plusMinutes(10),
                OffsetDateTime.ofInstant(fixedNow, ZoneOffset.UTC).minusMinutes(20)
        );

        when(userRepository.findByEmailIgnoreCase("camille@example.com")).thenReturn(Optional.of(user));
        when(tokenRepository.findAllByUserIdAndUsedAtIsNull(userId)).thenReturn(List.of(oldToken));
        when(tokenRepository.save(any(PasswordResetToken.class))).thenAnswer(inv -> inv.getArgument(0));

        service.requestPasswordReset("  Camille@Example.com ", "fr");

        // Old token invalidated
        assertThat(oldToken.getUsedAt()).isNotNull();

        ArgumentCaptor<PasswordResetToken> tokenCaptor = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(tokenRepository).save(tokenCaptor.capture());
        PasswordResetToken savedToken = tokenCaptor.getValue();

        assertThat(savedToken.getTokenHash()).hasSize(64);
        assertThat(savedToken.getExpiresAt())
                .isEqualTo(OffsetDateTime.ofInstant(fixedNow, ZoneOffset.UTC).plusMinutes(30));
        assertThat(savedToken.getUsedAt()).isNull();

        ArgumentCaptor<SimpleMailMessage> mailCaptor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(mailCaptor.capture());
        SimpleMailMessage sentMail = mailCaptor.getValue();

        assertThat(sentMail.getTo()).containsExactly("camille@example.com");
        assertThat(sentMail.getText()).contains("https://example.com/resume-builder/?resetToken=");
    }

    @Test
    void resetPasswordShouldUpdatePasswordHashAndPreventTokenReuse() {
        UUID userId = UUID.randomUUID();
        User user = new User("camille@example.com", passwordEncoder.encode("OldPass123!"));
        user.setId(userId);

        String rawToken = "my-secret-reset-token";
        String tokenHash = PasswordResetService.hashToken(rawToken);
        OffsetDateTime now = OffsetDateTime.ofInstant(fixedNow, ZoneOffset.UTC);

        PasswordResetToken token = new PasswordResetToken(user, tokenHash, now.plusMinutes(15), now);
        when(tokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(token));
        when(tokenRepository.findAllByUserIdAndUsedAtIsNull(userId)).thenReturn(List.of());

        assertThat(service.isTokenValid(rawToken)).isTrue();

        service.resetPassword(rawToken, "NewSecurePass99!");
        verify(refreshTokenService).revokeAllForUser(userId);

        assertThat(passwordEncoder.matches("NewSecurePass99!", user.getPasswordHash())).isTrue();
        assertThat(token.getUsedAt()).isEqualTo(now);
        assertThat(service.isTokenValid(rawToken)).isFalse();

        assertThatThrownBy(() -> service.resetPassword(rawToken, "AnotherPass99!"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("utilisé");
    }

    @Test
    void resetPasswordShouldRejectExpiredTokenAndShortPassword() {
        User user = new User("camille@example.com", passwordEncoder.encode("OldPass123!"));
        user.setId(UUID.randomUUID());

        String rawToken = "expired-token";
        String tokenHash = PasswordResetService.hashToken(rawToken);
        OffsetDateTime now = OffsetDateTime.ofInstant(fixedNow, ZoneOffset.UTC);

        PasswordResetToken expired = new PasswordResetToken(user, tokenHash, now.minusMinutes(1), now.minusMinutes(31));
        when(tokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(expired));

        assertThat(service.isTokenValid(rawToken)).isFalse();

        assertThatThrownBy(() -> service.resetPassword(rawToken, "NewSecurePass99!"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("expiré");

        assertThatThrownBy(() -> service.resetPassword(rawToken, "short"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("8");
    }
}
