package com.resumebuilder.dto;

public record ResetPasswordRequest(String token, String newPassword) {}
