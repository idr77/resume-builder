package com.resumebuilder.config;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtUtilsTest {

    private JwtUtils jwtUtils;

    @BeforeEach
    void setUp() {
        jwtUtils = new JwtUtils();
        ReflectionTestUtils.setField(
                jwtUtils,
                "jwtSecret",
                "test-jwt-secret-for-validation-that-is-at-least-32-bytes"
        );
        ReflectionTestUtils.setField(jwtUtils, "jwtExpirationMs", 3600000);
        jwtUtils.validateJwtSecret();
    }

    @Test
    void generateAndParseTokenShouldPreserveEmailAndUserId() {
        UUID userId = UUID.randomUUID();
        String email = "jane.doe@example.com";

        String token = jwtUtils.generateToken(email, userId);

        assertThat(jwtUtils.validateToken(token)).isTrue();
        assertThat(jwtUtils.getEmailFromToken(token)).isEqualTo(email);
        assertThat(jwtUtils.getUserIdFromToken(token)).isEqualTo(userId.toString());
    }

    @Test
    void validateTokenShouldRejectTamperedOrMalformedToken() {
        assertThat(jwtUtils.validateToken("not.a.valid.jwt")).isFalse();

        String validToken = jwtUtils.generateToken("user@example.com", UUID.randomUUID());
        String tampered = validToken.substring(0, validToken.length() - 4) + "XXXX";
        assertThat(jwtUtils.validateToken(tampered)).isFalse();
    }

    @Test
    void validateJwtSecretShouldRejectShortSecrets() {
        ReflectionTestUtils.setField(jwtUtils, "jwtSecret", "too-short");

        assertThatThrownBy(jwtUtils::validateJwtSecret)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_JWT_SECRET");
    }
}
