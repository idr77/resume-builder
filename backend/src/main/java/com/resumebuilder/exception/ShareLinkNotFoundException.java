package com.resumebuilder.exception;

/**
 * Raised when a share link is unknown, revoked, expired or not owned by the caller.
 * Controllers translate it to a generic HTTP 404 (no information leak on the token).
 */
public class ShareLinkNotFoundException extends RuntimeException {
    public ShareLinkNotFoundException(String message) {
        super(message);
    }
}
