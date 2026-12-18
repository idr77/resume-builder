package com.resumebuilder.service;

import com.resumebuilder.entity.RefreshToken;
import com.resumebuilder.entity.User;
import com.resumebuilder.exception.RefreshTokenException;
import com.resumebuilder.repository.RefreshTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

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
class RefreshTokenServiceTest {

    @Mock
    private RefreshTokenRepository tokenRepository;

    private Instant fixedNow;
    private OffsetDateTime now;
    private RefreshTokenService service;
    private User user;

    @BeforeEach
    void setUp() {
        fixedNow = Instant.parse("2026-12-18T10:00:00Z");
        now = OffsetDateTime.ofInstant(fixedNow, ZoneOffset.UTC);
        Clock fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC);
        service = new RefreshTokenService(tokenRepository, 30, fixedClock);
        user = new User("camille@example.com", "hash");
        user.setId(UUID.randomUUID());
    }

    @Test
    void issueTokenShouldStoreHashOnlyAndLongLivedExpiry() {
        when(tokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        String rawToken = service.issueToken(user, "Mozilla/5.0", "127.0.0.1");

        assertThat(rawToken).isNotBlank();
        ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(tokenRepository).save(captor.capture());
        RefreshToken saved = captor.getValue();

        assertThat(saved.getTokenHash()).hasSize(64);
        assertThat(saved.getTokenHash()).isNotEqualTo(rawToken);
        assertThat(saved.getTokenHash()).isEqualTo(RefreshTokenService.hashToken(rawToken));
        assertThat(saved.getExpiresAt()).isEqualTo(now.plusDays(30));
        assertThat(saved.getCreatedAt()).isEqualTo(now);
        assertThat(saved.getRevokedAt()).isNull();
        assertThat(saved.getUser()).isSameAs(user);
        assertThat(saved.getUserAgent()).isEqualTo("Mozilla/5.0");
        assertThat(saved.getIpAddress()).isEqualTo("127.0.0.1");
    }

    @Test
    void rotateShouldRevokeOldTokenAndIssueNewOne() {
        String oldRaw = "old-refresh-token";
        RefreshToken existing = new RefreshToken(user, RefreshTokenService.hashToken(oldRaw), now.plusDays(5), now.minusDays(1));
        when(tokenRepository.findByTokenHash(RefreshTokenService.hashToken(oldRaw))).thenReturn(Optional.of(existing));
        when(tokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        RefreshTokenService.RotationResult result = service.rotate(oldRaw, "Agence", "10.0.0.1");

        assertThat(result.user()).isSameAs(user);
        assertThat(result.rawToken()).isNotBlank().isNotEqualTo(oldRaw);
        assertThat(existing.getRevokedAt()).isEqualTo(now);
        assertThat(existing.getLastUsedAt()).isEqualTo(now);

        ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(tokenRepository, times(2)).save(captor.capture());
        RefreshToken newToken = captor.getAllValues().get(1);
        assertThat(newToken.getTokenHash()).isEqualTo(RefreshTokenService.hashToken(result.rawToken()));
        assertThat(newToken.getTokenHash()).isNotEqualTo(existing.getTokenHash());
        assertThat(newToken.getExpiresAt()).isEqualTo(now.plusDays(30));
        assertThat(newToken.getRevokedAt()).isNull();
        verify(tokenRepository, never()).findAllByUserIdAndRevokedAtIsNull(any());
    }

    @Test
    void rotateShouldRejectRevokedTokenAndRevokeWholeFamily() {
        String raw = "reused-token";
        RefreshToken revoked = new RefreshToken(user, RefreshTokenService.hashToken(raw), now.plusDays(5), now.minusDays(2));
        revoked.setRevokedAt(now.minusDays(1));
        RefreshToken active1 = new RefreshToken(user, "hash-active-1", now.plusDays(10), now.minusDays(1));
        RefreshToken active2 = new RefreshToken(user, "hash-active-2", now.plusDays(10), now.minusDays(1));

        when(tokenRepository.findByTokenHash(RefreshTokenService.hashToken(raw))).thenReturn(Optional.of(revoked));
        when(tokenRepository.findAllByUserIdAndRevokedAtIsNull(user.getId())).thenReturn(List.of(active1, active2));

        assertThatThrownBy(() -> service.rotate(raw, "UA", "IP"))
                .isInstanceOf(RefreshTokenException.class)
                .hasMessageContaining("révoqué");

        assertThat(active1.getRevokedAt()).isEqualTo(now);
        assertThat(active2.getRevokedAt()).isEqualTo(now);
        verify(tokenRepository).saveAll(List.of(active1, active2));
        verify(tokenRepository, never()).save(any(RefreshToken.class));
    }

    @Test
    void rotateShouldRejectExpiredToken() {
        String raw = "expired-token";
        RefreshToken expired = new RefreshToken(user, RefreshTokenService.hashToken(raw), now.minusMinutes(1), now.minusDays(30));
        when(tokenRepository.findByTokenHash(RefreshTokenService.hashToken(raw))).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> service.rotate(raw, "UA", "IP"))
                .isInstanceOf(RefreshTokenException.class)
                .hasMessageContaining("expiré");

        assertThat(expired.getRevokedAt()).isEqualTo(now);
        verify(tokenRepository).save(expired);
        verify(tokenRepository, never()).saveAll(any());
    }

    @Test
    void rotateShouldRejectUnknownOrBlankToken() {
        when(tokenRepository.findByTokenHash(RefreshTokenService.hashToken("unknown"))).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.rotate("unknown", null, null))
                .isInstanceOf(RefreshTokenException.class);
        assertThatThrownBy(() -> service.rotate("  ", null, null))
                .isInstanceOf(RefreshTokenException.class);

        verify(tokenRepository, never()).save(any());
    }

    @Test
    void revokeShouldRevokeActiveTokenAndIgnoreUnknownOrAlreadyRevokedOnes() {
        RefreshToken active = new RefreshToken(user, RefreshTokenService.hashToken("active"), now.plusDays(5), now);
        when(tokenRepository.findByTokenHash(RefreshTokenService.hashToken("active"))).thenReturn(Optional.of(active));
        RefreshToken alreadyRevoked = new RefreshToken(user, RefreshTokenService.hashToken("already"), now.plusDays(5), now);
        alreadyRevoked.setRevokedAt(now.minusDays(1));
        when(tokenRepository.findByTokenHash(RefreshTokenService.hashToken("already"))).thenReturn(Optional.of(alreadyRevoked));
        when(tokenRepository.findByTokenHash(RefreshTokenService.hashToken("unknown"))).thenReturn(Optional.empty());

        assertThat(service.revoke("active")).isTrue();
        assertThat(active.getRevokedAt()).isEqualTo(now);
        assertThat(active.getLastUsedAt()).isEqualTo(now);
        verify(tokenRepository).save(active);

        assertThat(service.revoke("already")).isTrue();
        verify(tokenRepository, times(1)).save(any(RefreshToken.class));
        assertThat(service.revoke("unknown")).isFalse();
        assertThat(service.revoke(null)).isFalse();
        assertThat(service.revoke("  ")).isFalse();
    }

    @Test
    void revokeAllForUserShouldRevokeEveryActiveToken() {
        RefreshToken active1 = new RefreshToken(user, "h1", now.plusDays(5), now);
        RefreshToken active2 = new RefreshToken(user, "h2", now.plusDays(5), now);
        when(tokenRepository.findAllByUserIdAndRevokedAtIsNull(user.getId())).thenReturn(List.of(active1, active2));

        service.revokeAllForUser(user.getId());

        assertThat(active1.getRevokedAt()).isEqualTo(now);
        assertThat(active2.getRevokedAt()).isEqualTo(now);
        verify(tokenRepository).saveAll(List.of(active1, active2));
    }

    @Test
    void revokeAllForUserShouldNoopOnNullUserIdOrNoActiveTokens() {
        service.revokeAllForUser(null);
        verify(tokenRepository, never()).findAllByUserIdAndRevokedAtIsNull(any());

        when(tokenRepository.findAllByUserIdAndRevokedAtIsNull(user.getId())).thenReturn(List.of());
        service.revokeAllForUser(user.getId());
        verify(tokenRepository, never()).saveAll(any());
    }
}
