package com.resumebuilder.config;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class JwtUtilsTest {

    private JwtUtils jwtUtils;

    @BeforeEach
    void setUp() {
        jwtUtils = new JwtUtils();
        ReflectionTestUtils.setField(
                jwtUtils,
                "jwtSecret",
                "dGhpcy1pcy1hLXNlY3VyZS1hbmQtc3VwZXItc2VjcmV0LWtleS1mb3ItanctdG9rZW5zLW9mLXJlc3VtZS1idWlsZGVyLWxvY2FsLWRldg=="
        );
        ReflectionTestUtils.setField(jwtUtils, "jwtExpirationMs", 3600000);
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
}
