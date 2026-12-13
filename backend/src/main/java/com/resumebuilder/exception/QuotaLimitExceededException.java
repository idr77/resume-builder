package com.resumebuilder.exception;

public class QuotaLimitExceededException extends RuntimeException {
    private final String code;

    public QuotaLimitExceededException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
