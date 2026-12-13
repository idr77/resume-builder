package com.resumebuilder.exception;

public class FeatureLockedException extends RuntimeException {
    private final String code;
    private final String feature;
    private final Integer limit;

    public FeatureLockedException(String code, String feature, String message) {
        this(code, feature, null, message);
    }

    public FeatureLockedException(String code, String feature, Integer limit, String message) {
        super(message);
        this.code = code;
        this.feature = feature;
        this.limit = limit;
    }

    public String getCode() {
        return code;
    }

    public String getFeature() {
        return feature;
    }

    public Integer getLimit() {
        return limit;
    }
}
