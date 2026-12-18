package com.resumebuilder.controller;

import com.resumebuilder.dto.DeleteAccountRequest;
import com.resumebuilder.service.AccountService;
import com.resumebuilder.service.RefreshCookieService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.UUID;

/**
 * Authenticated RGPD account endpoints (export + irreversible deletion).
 */
@RestController
@RequestMapping("/api/account")
public class AccountController {

    private final AccountService accountService;
    private final RefreshCookieService refreshCookieService;

    public AccountController(AccountService accountService,
                             RefreshCookieService refreshCookieService) {
        this.accountService = accountService;
        this.refreshCookieService = refreshCookieService;
    }

    private UUID getAuthenticatedUserId() {
        String userIdStr = (String) SecurityContextHolder.getContext().getAuthentication().getCredentials();
        return UUID.fromString(userIdStr);
    }

    @GetMapping("/export")
    public ResponseEntity<Map<String, Object>> exportAccount(HttpServletResponse response) {
        UUID userId = getAuthenticatedUserId();
        Map<String, Object> export = accountService.exportAccountData(userId);
        String date = LocalDate.now(ZoneOffset.UTC).format(DateTimeFormatter.ISO_LOCAL_DATE);
        String filename = "resumebuilder-export-" + date + ".json";
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .body(export);
    }

    @DeleteMapping
    public ResponseEntity<?> deleteAccount(@Valid @RequestBody DeleteAccountRequest request) {
        UUID userId = getAuthenticatedUserId();
        try {
            accountService.deleteAccount(userId, request.password());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
        ResponseCookie clearCookie = refreshCookieService.clearRefreshCookie();
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearCookie.toString())
                .body(Map.of("message", "Compte supprimé définitivement."));
    }
}
