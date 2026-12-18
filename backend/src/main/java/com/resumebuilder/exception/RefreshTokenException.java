package com.resumebuilder.exception;

/**
 * Thrown when a refresh token is missing, unknown, expired, or reused after revocation.
 */
public class RefreshTokenException extends RuntimeException {
    public RefreshTokenException(String message) {
        super(message);
    }
}
