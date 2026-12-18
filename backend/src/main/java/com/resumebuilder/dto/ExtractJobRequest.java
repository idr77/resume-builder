package com.resumebuilder.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Payload for importing a job offer from a public URL.
 */
public record ExtractJobRequest(
        @NotBlank(message = "L'URL de l'offre est requise.")
        String url
) {}
