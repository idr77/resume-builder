package com.resumebuilder.dto;

import java.util.UUID;

public record AuthResponse(String token, UUID userId, String email, String role) {
    public AuthResponse(String token, UUID userId, String email) {
        this(token, userId, email, "ROLE_USER");
    }
}
