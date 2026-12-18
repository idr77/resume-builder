package com.resumebuilder.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Payload for confirming account deletion with the current password.
 */
public record DeleteAccountRequest(
        @NotBlank(message = "Le mot de passe est requis.")
        String password
) {}
