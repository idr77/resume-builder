package com.resumebuilder.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AuthRequest(
        @NotBlank(message = "L'adresse e-mail est requise.")
        @Email(message = "Adresse e-mail invalide.")
        String email,

        @NotBlank(message = "Le mot de passe est requis.")
        @Size(min = 8, max = 200, message = "Le mot de passe doit contenir entre 8 et 200 caractères.")
        String password) {}
