package com.resumebuilder.controller;

import com.resumebuilder.entity.CareerTrackingProfile;
import com.resumebuilder.repository.CareerTrackingProfileRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/career-tracking")
public class CareerTrackingController {

    private final CareerTrackingProfileRepository profileRepository;

    public CareerTrackingController(CareerTrackingProfileRepository profileRepository) {
        this.profileRepository = profileRepository;
    }

    private UUID getAuthenticatedUserId() {
        String userIdStr = (String) SecurityContextHolder.getContext().getAuthentication().getCredentials();
        return UUID.fromString(userIdStr);
    }

    // GET /api/career-tracking - returns the standalone (general) career tracking of the user
    @GetMapping
    public ResponseEntity<Map<String, Object>> getCareerTracking() {
        UUID userId = getAuthenticatedUserId();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put(
                "careerTracking",
                profileRepository.findById(userId)
                        .map(CareerTrackingProfile::getCareerTracking)
                        .orElse(null)
        );
        return ResponseEntity.ok(body);
    }

    // PUT /api/career-tracking - upserts the standalone (general) career tracking of the user
    @PutMapping
    @SuppressWarnings("unchecked")
    public ResponseEntity<Map<String, Object>> saveCareerTracking(@RequestBody Map<String, Object> payload) {
        UUID userId = getAuthenticatedUserId();
        Object raw = payload.get("careerTracking");
        Map<String, Object> data = raw instanceof Map ? (Map<String, Object>) raw : null;

        CareerTrackingProfile profile = profileRepository.findById(userId)
                .orElseGet(() -> {
                    CareerTrackingProfile created = new CareerTrackingProfile();
                    created.setUserId(userId);
                    return created;
                });
        profile.setCareerTracking(data);
        profile.setUpdatedAt(OffsetDateTime.now());
        profileRepository.save(profile);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("careerTracking", data);
        return ResponseEntity.ok(body);
    }
}
