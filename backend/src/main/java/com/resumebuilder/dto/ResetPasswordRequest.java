package com.resumebuilder.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ResetPasswordRequest(
        @NotBlank(message = "Le jeton de réinitialisation est requis.")
        String token,

        @NotBlank(message = "Le nouveau mot de passe est requis.")
        @Size(min = 8, max = 200, message = "Le mot de passe doit contenir entre 8 et 200 caractères.")
        String newPassword) {}
