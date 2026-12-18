package com.resumebuilder.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Résultat de l'extraction serveur d'une offre d'emploi depuis une URL publique.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ExtractedJobOffer(
        String title,
        String company,
        String location,
        String description,
        String sourceUrl
) {}
