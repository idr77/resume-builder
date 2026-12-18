package com.resumebuilder.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Builds the HttpOnly refresh-token cookie.
 *
 * <p>Attributes: HttpOnly, SameSite=Lax, Path=/api/auth, Secure driven by
 * {@code app.auth.refresh-cookie-secure} (default false for local HTTP dev).</p>
 */
@Component
public class RefreshCookieService {

    public static final String REFRESH_COOKIE_NAME = "ats_refresh_token";
    public static final String REFRESH_COOKIE_PATH = "/api/auth";

    private final boolean secure;
    private final long maxAgeSeconds;

    public RefreshCookieService(
            @Value("${app.auth.refresh-cookie-secure:false}") boolean secure,
            @Value("${app.auth.refresh-expiration-days:30}") long expirationDays
    ) {
        this.secure = secure;
        this.maxAgeSeconds = Math.max(0L, expirationDays) * 24L * 60L * 60L;
    }

    public ResponseCookie createRefreshCookie(String rawToken) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, rawToken == null ? "" : rawToken)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path(REFRESH_COOKIE_PATH)
                .maxAge(Duration.ofSeconds(maxAgeSeconds))
                .build();
    }

    public ResponseCookie clearRefreshCookie() {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path(REFRESH_COOKIE_PATH)
                .maxAge(Duration.ZERO)
                .build();
    }
}
