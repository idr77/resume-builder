package com.resumebuilder.exception;

import org.springframework.http.HttpStatus;

/**
 * Exception typée levée lors de l'import d'une offre d'emploi par URL.
 * Porte le statut HTTP attendu : 400 (URL invalide / cible interdite), 415 (contenu non supporté),
 * 502 (échec ou timeout de récupération distante).
 */
public class JobOfferExtractionException extends RuntimeException {

    private final HttpStatus status;

    public JobOfferExtractionException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public static JobOfferExtractionException invalidUrl(String message) {
        return new JobOfferExtractionException(HttpStatus.BAD_REQUEST, message);
    }

    public static JobOfferExtractionException forbiddenTarget(String message) {
        return new JobOfferExtractionException(HttpStatus.BAD_REQUEST, message);
    }

    public static JobOfferExtractionException fetchFailed(String message) {
        return new JobOfferExtractionException(HttpStatus.BAD_GATEWAY, message);
    }

    public static JobOfferExtractionException unsupportedContent(String message) {
        return new JobOfferExtractionException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, message);
    }
}
