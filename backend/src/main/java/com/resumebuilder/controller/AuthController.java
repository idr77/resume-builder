package com.resumebuilder.controller;

import com.resumebuilder.config.JwtUtils;
import com.resumebuilder.dto.AuthRequest;
import com.resumebuilder.dto.AuthResponse;
import com.resumebuilder.dto.ForgotPasswordRequest;
import com.resumebuilder.dto.ResetPasswordRequest;
import com.resumebuilder.dto.ValidateResetTokenRequest;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import com.resumebuilder.service.PasswordResetService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final UserTokensQuotaRepository quotaRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtils jwtUtils;
    private final PasswordResetService passwordResetService;

    public AuthController(UserRepository userRepository, 
                          UserTokensQuotaRepository quotaRepository,
                          PasswordEncoder passwordEncoder, 
                          JwtUtils jwtUtils,
                          PasswordResetService passwordResetService) {
        this.userRepository = userRepository;
        this.quotaRepository = quotaRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtils = jwtUtils;
        this.passwordResetService = passwordResetService;
    }

    @PostMapping("/signup")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<?> registerUser(@RequestBody AuthRequest signupRequest) {
        User existing = userRepository.findByEmail(signupRequest.email()).orElse(null);
        if (existing != null) {
            if (passwordEncoder.matches(signupRequest.password(), existing.getPasswordHash())) {
                if (quotaRepository.findByUserId(existing.getId()).isEmpty()) {
                    quotaRepository.save(new UserTokensQuota(existing, 50000, "FREE"));
                }
                String token = jwtUtils.generateToken(existing.getEmail(), existing.getId());
                return ResponseEntity.ok(new AuthResponse(token, existing.getId(), existing.getEmail()));
            }
            return ResponseEntity.badRequest().body(Map.of("error", "Cet email est déjà utilisé."));
        }

        // Create user
        User user = new User(signupRequest.email(), passwordEncoder.encode(signupRequest.password()));
        User savedUser = userRepository.save(user);

        // Initialize free quota (50k tokens)
        UserTokensQuota quota = new UserTokensQuota(savedUser, 50000, "FREE");
        quotaRepository.save(quota);

        // Generate JWT
        String token = jwtUtils.generateToken(savedUser.getEmail(), savedUser.getId());
        return ResponseEntity.ok(new AuthResponse(token, savedUser.getId(), savedUser.getEmail()));
    }

    @PostMapping("/login")
    public ResponseEntity<?> authenticateUser(@RequestBody AuthRequest loginRequest) {
        User user = userRepository.findByEmail(loginRequest.email())
                .orElse(null);

        if (user == null || !passwordEncoder.matches(loginRequest.password(), user.getPasswordHash())) {
            return ResponseEntity.status(401).body(Map.of("error", "Email ou mot de passe incorrect."));
        }

        String token = jwtUtils.generateToken(user.getEmail(), user.getId());
        return ResponseEntity.ok(new AuthResponse(token, user.getId(), user.getEmail()));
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
}
