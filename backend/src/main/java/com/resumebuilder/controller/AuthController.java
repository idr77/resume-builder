package com.resumebuilder.controller;

import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.dto.AuthRequest;
import com.resumebuilder.dto.AuthResponse;
import com.resumebuilder.dto.ForgotPasswordRequest;
import com.resumebuilder.dto.ResetPasswordRequest;
import com.resumebuilder.dto.ValidateResetTokenRequest;
import com.resumebuilder.entity.User;
import com.resumebuilder.exception.RateLimitExceededException;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.PasswordResetService;
import com.resumebuilder.service.PlanEntitlementsService;
import com.resumebuilder.service.RateLimitService;
import jakarta.servlet.http.HttpServletRequest;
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

    public AuthController(UserRepository userRepository,
                          PasswordEncoder passwordEncoder,
                          JwtUtils jwtUtils,
                          PasswordResetService passwordResetService,
                          PlanEntitlementsService entitlementsService,
                          RateLimitService rateLimitService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtils = jwtUtils;
        this.passwordResetService = passwordResetService;
        this.entitlementsService = entitlementsService;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping("/signup")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<?> registerUser(@RequestBody AuthRequest signupRequest, HttpServletRequest request) {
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
            if (passwordEncoder.matches(signupRequest.password(), existing.getPasswordHash())) {
                existing = entitlementsService.syncAdminBootstrapIfNeeded(existing);
                entitlementsService.getOrCreateQuota(existing);
                String token = jwtUtils.generateToken(existing.getEmail(), existing.getId(), existing.getRole());
                return ResponseEntity.ok(new AuthResponse(token, existing.getId(), existing.getEmail(), existing.getRole()));
            }
            return ResponseEntity.badRequest().body(Map.of("error", "Cet email est déjà utilisé."));
        }

        User user = new User(signupRequest.email(), passwordEncoder.encode(signupRequest.password()));
        User savedUser = userRepository.save(user);
        savedUser = entitlementsService.syncAdminBootstrapIfNeeded(savedUser);
        entitlementsService.getOrCreateQuota(savedUser);

        String token = jwtUtils.generateToken(savedUser.getEmail(), savedUser.getId(), savedUser.getRole());
        return ResponseEntity.ok(new AuthResponse(token, savedUser.getId(), savedUser.getEmail(), savedUser.getRole()));
    }

    @PostMapping("/login")
    public ResponseEntity<?> authenticateUser(@RequestBody AuthRequest loginRequest) {
        User user = userRepository.findByEmail(loginRequest.email())
                .orElse(null);

        if (user == null || !passwordEncoder.matches(loginRequest.password(), user.getPasswordHash())) {
            return ResponseEntity.status(401).body(Map.of("error", "Email ou mot de passe incorrect."));
        }

        user = entitlementsService.syncAdminBootstrapIfNeeded(user);
        entitlementsService.getOrCreateQuota(user);

        String token = jwtUtils.generateToken(user.getEmail(), user.getId(), user.getRole());
        return ResponseEntity.ok(new AuthResponse(token, user.getId(), user.getEmail(), user.getRole()));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody ForgotPasswordRequest request) {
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
    public ResponseEntity<?> resetPassword(@RequestBody ResetPasswordRequest request) {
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
