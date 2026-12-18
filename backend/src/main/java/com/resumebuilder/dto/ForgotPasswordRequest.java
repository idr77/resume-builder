package com.resumebuilder.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record ForgotPasswordRequest(
        @NotBlank(message = "L'adresse e-mail est requise.")
        @Email(message = "Adresse e-mail invalide.")
        String email,

        String language) {}
