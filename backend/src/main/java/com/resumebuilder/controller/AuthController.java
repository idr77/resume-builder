package com.resumebuilder.controller;

import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.dto.AuthRequest;
import com.resumebuilder.dto.AuthResponse;
import com.resumebuilder.dto.ForgotPasswordRequest;
import com.resumebuilder.dto.ResetPasswordRequest;
import com.resumebuilder.dto.ValidateResetTokenRequest;
import com.resumebuilder.entity.User;
import com.resumebuilder.exception.RateLimitExceededException;
import com.resumebuilder.exception.RefreshTokenException;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.PasswordResetService;
import com.resumebuilder.service.PlanEntitlementsService;
import com.resumebuilder.service.RateLimitService;
import com.resumebuilder.service.RefreshCookieService;
import com.resumebuilder.service.RefreshTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtils jwtUtils;
    private final PasswordResetService passwordResetService;
    private final PlanEntitlementsService entitlementsService;
    private final RateLimitService rateLimitService;
    private final RefreshTokenService refreshTokenService;
    private final RefreshCookieService refreshCookieService;

    public AuthController(UserRepository userRepository,
                          PasswordEncoder passwordEncoder,
                          JwtUtils jwtUtils,
                          PasswordResetService passwordResetService,
                          PlanEntitlementsService entitlementsService,
                          RateLimitService rateLimitService,
                          RefreshTokenService refreshTokenService,
                          RefreshCookieService refreshCookieService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtils = jwtUtils;
        this.passwordResetService = passwordResetService;
        this.entitlementsService = entitlementsService;
        this.rateLimitService = rateLimitService;
        this.refreshTokenService = refreshTokenService;
        this.refreshCookieService = refreshCookieService;
    }

    @PostMapping("/signup")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<?> registerUser(@Valid @RequestBody AuthRequest signupRequest, HttpServletRequest request) {
        try {
            rateLimitService.checkSignupRateLimit(extractClientIp(request));
        } catch (RateLimitExceededException ex) {
            return ResponseEntity.status(429).body(Map.of(
                    "error", ex.getMessage(),
                    "code", "RATE_LIMIT_EXCEEDED"
            ));
        }

        User existing = userRepository.findByEmail(signupRequest.email()).orElse(null);
        if (existing != null) {
            // Ne jamais authentifier implicitement un compte existant : l'utilisateur doit passer par /login.
            return ResponseEntity.badRequest().body(Map.of("error", "Cet email est déjà utilisé."));
        }

        User user = new User(signupRequest.email(), passwordEncoder.encode(signupRequest.password()));
        User savedUser = userRepository.save(user);
        savedUser = entitlementsService.syncAdminBootstrapIfNeeded(savedUser);
        entitlementsService.getOrCreateQuota(savedUser);

        return authenticatedResponse(savedUser, request);
    }

    @PostMapping("/login")
    public ResponseEntity<?> authenticateUser(@Valid @RequestBody AuthRequest loginRequest, HttpServletRequest request) {
        User user = userRepository.findByEmail(loginRequest.email())
                .orElse(null);

        if (user == null || !passwordEncoder.matches(loginRequest.password(), user.getPasswordHash())) {
            return ResponseEntity.status(401).body(Map.of("error", "Email ou mot de passe incorrect."));
        }

        user = entitlementsService.syncAdminBootstrapIfNeeded(user);
        entitlementsService.getOrCreateQuota(user);

        return authenticatedResponse(user, request);
    }

    /**
     * Rotates the HttpOnly refresh token cookie and returns a new short-lived access token.
     */
    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(
            @CookieValue(name = RefreshCookieService.REFRESH_COOKIE_NAME, required = false) String refreshToken,
            HttpServletRequest request) {
        ResponseCookie clearCookie = refreshCookieService.clearRefreshCookie();
        if (refreshToken == null || refreshToken.isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.SET_COOKIE, clearCookie.toString())
                    .body(Map.of(
                            "error", "Session expirée, veuillez vous reconnecter.",
                            "code", "REFRESH_TOKEN_MISSING"
                    ));
        }
        try {
            RefreshTokenService.RotationResult rotation = refreshTokenService.rotate(
                    refreshToken,
                    extractUserAgent(request),
                    extractClientIp(request)
            );
            User user = rotation.user();
            String accessToken = jwtUtils.generateToken(user.getEmail(), user.getId(), user.getRole());
            ResponseCookie cookie = refreshCookieService.createRefreshCookie(rotation.rawToken());
            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, cookie.toString())
                    .body(new AuthResponse(accessToken, user.getId(), user.getEmail(), user.getRole()));
        } catch (RefreshTokenException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.SET_COOKIE, clearCookie.toString())
                    .body(Map.of(
                            "error", "Session expirée, veuillez vous reconnecter.",
                            "code", "REFRESH_TOKEN_INVALID"
                    ));
        }
    }

    /**
     * Revokes the current refresh token and clears the cookie.
     */
    @PostMapping("/logout")
    public ResponseEntity<?> logout(
            @CookieValue(name = RefreshCookieService.REFRESH_COOKIE_NAME, required = false) String refreshToken) {
        if (refreshToken != null && !refreshToken.isBlank()) {
            try {
                refreshTokenService.revoke(refreshToken);
            } catch (RuntimeException ex) {
                // Cookie is still cleared even if revocation fails.
            }
        }
        ResponseCookie clearCookie = refreshCookieService.clearRefreshCookie();
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie.toString())
                .body(Map.of("message", "Déconnecté."));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        try {
            passwordResetService.requestPasswordReset(request.email(), request.language());
            return ResponseEntity.ok(Map.of(
                    "message",
                    "Si un compte correspond à cette adresse e-mail, un lien de réinitialisation vient d'être envoyé."
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/reset-password/validate")
    public ResponseEntity<?> validateResetToken(@RequestBody ValidateResetTokenRequest request) {
        if (request.token() == null || request.token().isBlank() || !passwordResetService.isTokenValid(request.token())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "valid", false,
                    "error", "Ce jeton de réinitialisation est invalide, expiré ou déjà utilisé."
            ));
        }
        return ResponseEntity.ok(Map.of("valid", true));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        try {
            passwordResetService.resetPassword(request.token(), request.newPassword());
            return ResponseEntity.ok(Map.of(
                    "message",
                    "Votre mot de passe a été réinitialisé avec succès."
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * Returns the access token (JSON, backward compatible) and sets the HttpOnly refresh cookie.
     */
    private ResponseEntity<AuthResponse> authenticatedResponse(User user, HttpServletRequest request) {
        String token = jwtUtils.generateToken(user.getEmail(), user.getId(), user.getRole());
        String refreshToken = refreshTokenService.issueToken(
                user,
                extractUserAgent(request),
                extractClientIp(request)
        );
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookieService.createRefreshCookie(refreshToken).toString())
                .body(new AuthResponse(token, user.getId(), user.getEmail(), user.getRole()));
    }

    private String extractUserAgent(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        return request.getHeader("User-Agent");
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
