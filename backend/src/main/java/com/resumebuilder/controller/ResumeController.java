package com.resumebuilder.controller;

import com.resumebuilder.entity.Resume;
import com.resumebuilder.entity.ResumeVersion;
import com.resumebuilder.entity.User;
import com.resumebuilder.exception.FeatureLockedException;
import com.resumebuilder.repository.ResumeRepository;
import com.resumebuilder.repository.ResumeVersionRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.service.PlanEntitlementsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@RestController
@RequestMapping("/api/resumes")
public class ResumeController {

    private final ResumeRepository resumeRepository;
    private final ResumeVersionRepository versionRepository;
    private final UserRepository userRepository;
    private final PlanEntitlementsService entitlementsService;

    public ResumeController(ResumeRepository resumeRepository,
                            ResumeVersionRepository versionRepository,
                            UserRepository userRepository,
                            PlanEntitlementsService entitlementsService) {
        this.resumeRepository = resumeRepository;
        this.versionRepository = versionRepository;
        this.userRepository = userRepository;
        this.entitlementsService = entitlementsService;
    }

    private UUID getAuthenticatedUserId() {
        String userIdStr = (String) SecurityContextHolder.getContext().getAuthentication().getCredentials();
        return UUID.fromString(userIdStr);
    }

    private OffsetDateTime effectiveUpdatedAt(ResumeVersion version) {
        if (version.getUpdatedAt() != null) {
            return version.getUpdatedAt();
        }
        return version.getCreatedAt() != null ? version.getCreatedAt() : OffsetDateTime.now();
    }

    private int effectiveRevision(ResumeVersion version) {
        return version.getRevision() != null ? version.getRevision() : 1;
    }

    /**
     * Serializes a resume version for the frontend. `updatedAt` is an ISO-8601 timestamp
     * (reliable for merge/concurrency) and `revision` is the optimistic-lock counter.
     */
    private Map<String, Object> versionToMap(ResumeVersion v) {
        DateTimeFormatter formatter = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
        OffsetDateTime updatedAt = effectiveUpdatedAt(v);
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", v.getId().toString());
        map.put("name", v.getVersionName());
        map.put("updatedAt", updatedAt.toString());
        map.put("updatedAtIso", updatedAt.toString());
        map.put("updatedAtDisplay", updatedAt.format(formatter));
        map.put("revision", effectiveRevision(v));
        map.put("data", v.getResumeData());
        map.put("isLocked", Boolean.TRUE.equals(v.getIsLocked()));
        return map;
    }

    private Map<String, Object> versionConflictBody(ResumeVersion serverVersion) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", "La version a été modifiée sur le serveur depuis votre dernière synchronisation.");
        body.put("code", "VERSION_CONFLICT");
        body.put("server", versionToMap(serverVersion));
        return body;
    }

    private Integer toInteger(Object value) {
        if (value instanceof Number n) {
            return n.intValue();
        }
        if (value instanceof String s && !s.isBlank()) {
            try {
                return Integer.parseInt(s.trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private OffsetDateTime parseIsoDate(Object value) {
        if (!(value instanceof String s) || s.isBlank()) {
            return null;
        }
        try {
            return OffsetDateTime.parse(s.trim());
        } catch (Exception ignored) {
            return null;
        }
    }

    // GET /api/resumes/versions - returns all resume versions formatted to match the frontend SavedVersion interface
    @GetMapping("/versions")
    public ResponseEntity<List<Map<String, Object>>> getVersions() {
        UUID userId = getAuthenticatedUserId();
        List<ResumeVersion> versions = versionRepository.findByResumeUser_Id(userId);

        // Sort descending by creation date (newest first)
        versions.sort((a, b) -> {
            OffsetDateTime da = a.getCreatedAt() != null ? a.getCreatedAt() : OffsetDateTime.MIN;
            OffsetDateTime db = b.getCreatedAt() != null ? b.getCreatedAt() : OffsetDateTime.MIN;
            return db.compareTo(da);
        });

        List<Map<String, Object>> result = new ArrayList<>();
        for (ResumeVersion v : versions) {
            result.add(versionToMap(v));
        }

        return ResponseEntity.ok(result);
    }

    // POST /api/resumes/versions - saves a new resume version, auto-creating a main Resume record if none exists
    @PostMapping("/versions")
    public ResponseEntity<?> saveVersion(@RequestBody Map<String, Object> payload) {
        UUID userId = getAuthenticatedUserId();
        String versionName = (String) payload.get("versionName");
        Map<String, Object> resumeData = (Map<String, Object>) payload.get("resumeData");

        if (versionName == null || resumeData == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Les champs versionName et resumeData sont obligatoires."));
        }

        Integer baseRevision = toInteger(payload.get("baseRevision"));

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));

        // Fetch or create a primary resume metadata record for this user
        List<Resume> userResumes = resumeRepository.findByUserId(userId);
        Resume resume;
        if (userResumes.isEmpty()) {
            resume = new Resume();
            resume.setUser(user);
            resume.setTitle("Mon CV Principal");
            resume.setLanguage("fr");
            resume.setStyleSettings(new HashMap<>());
            resume = resumeRepository.save(resume);
        } else {
            resume = userResumes.get(0);
        }

        // Check if a version with the same name already exists to overwrite it, otherwise create new
        List<ResumeVersion> existingList = versionRepository.findAllByUserIdAndVersionName(userId, versionName);
        ResumeVersion version;
        boolean isNew = false;
        if (!existingList.isEmpty()) {
            version = existingList.get(0);
            if (baseRevision != null && baseRevision != effectiveRevision(version)) {
                return ResponseEntity.status(409).body(versionConflictBody(version));
            }
            if (existingList.size() > 1) {
                versionRepository.deleteAll(existingList.subList(1, existingList.size()));
            }
        } else {
            try {
                long existingCount = versionRepository.countByUserId(userId);
                entitlementsService.assertCanCreateVersion(userId, existingCount);
            } catch (FeatureLockedException ex) {
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("error", ex.getMessage());
                body.put("code", ex.getCode());
                body.put("feature", ex.getFeature());
                if (ex.getLimit() != null) {
                    body.put("limit", ex.getLimit());
                }
                return ResponseEntity.status(403).body(body);
            }
            version = new ResumeVersion();
            version.setResume(resume);
            version.setVersionName(versionName);
            isNew = true;
        }

        version.setResumeData(resumeData);
        if (payload.get("isLocked") instanceof Boolean isLocked) {
            version.setIsLocked(isLocked);
        } else if (version.getIsLocked() == null) {
            version.setIsLocked(false);
        }
        OffsetDateTime now = OffsetDateTime.now();
        version.setRevision(isNew ? 1 : effectiveRevision(version) + 1);
        version.setUpdatedAt(now);
        // Force update timestamp for overwritten versions (legacy ordering relies on created_at)
        version.setCreatedAt(now);

        ResumeVersion saved = versionRepository.save(version);

        return ResponseEntity.ok(versionToMap(saved));
    }

    // DELETE /api/resumes/versions/{id}
    @DeleteMapping("/versions/{id}")
    public ResponseEntity<?> deleteVersion(@PathVariable UUID id) {
        UUID userId = getAuthenticatedUserId();
        Optional<ResumeVersion> versionOpt = versionRepository.findByResumeUser_IdAndId(userId, id);

        if (versionOpt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Version introuvable ou non autorisée."));
        }

        versionRepository.delete(versionOpt.get());
        return ResponseEntity.ok(Map.of("success", true, "message", "Version supprimée avec succès."));
    }

    // POST /api/resumes/sync - Bulk import local storage resumes history into backend DB.
    // Never overwrites a cloud version that is newer than the provided local version.
    @PostMapping("/sync")
    public ResponseEntity<?> syncLocalVersions(@RequestBody List<Map<String, Object>> localVersions) {
        UUID userId = getAuthenticatedUserId();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));

        List<Resume> userResumes = resumeRepository.findByUserId(userId);
        Resume resume;
        if (userResumes.isEmpty()) {
            resume = new Resume();
            resume.setUser(user);
            resume.setTitle("Mon CV Principal");
            resume.setLanguage("fr");
            resume.setStyleSettings(new HashMap<>());
            resume = resumeRepository.save(resume);
        } else {
            resume = userResumes.get(0);
        }

        final Resume activeResume = resume;
        OffsetDateTime baseTime = OffsetDateTime.now().minusSeconds(localVersions.size());
        for (int i = localVersions.size() - 1; i >= 0; i--) {
            Map<String, Object> localVer = localVersions.get(i);
            String name = (String) localVer.get("name");
            Map<String, Object> data = (Map<String, Object>) localVer.get("data");
            if (name == null || data == null) continue;

            OffsetDateTime localUpdated = parseIsoDate(localVer.get("updatedAtIso"));
            if (localUpdated == null) {
                localUpdated = parseIsoDate(localVer.get("updatedAt"));
            }
            Integer localBaseRevision = toInteger(localVer.get("baseRevision"));

            List<ResumeVersion> existingList = versionRepository.findAllByUserIdAndVersionName(userId, name);
            ResumeVersion version;
            if (!existingList.isEmpty()) {
                version = existingList.get(0);
                // Protect against overwriting a real Cloud CV with the default "Jane Doe" placeholder template
                if (isDefaultPlaceholderResume(data) && !isDefaultPlaceholderResume(version.getResumeData())) {
                    continue;
                }
                if (Objects.equals(version.getResumeData(), data)) {
                    continue;
                }
                // Never silently overwrite a cloud version that is newer (or of unknown age) unless the
                // caller explicitly proves it edited the exact revision it is based on.
                OffsetDateTime cloudUpdated = effectiveUpdatedAt(version);
                boolean baseMatches = localBaseRevision != null && localBaseRevision == effectiveRevision(version);
                boolean localIsNewer = localUpdated != null
                        && (cloudUpdated == null || localUpdated.isAfter(cloudUpdated));
                if (!baseMatches && !localIsNewer) {
                    continue;
                }
                version.setRevision(effectiveRevision(version) + 1);
                version.setUpdatedAt(localUpdated != null ? localUpdated : OffsetDateTime.now());
                if (existingList.size() > 1) {
                    versionRepository.deleteAll(existingList.subList(1, existingList.size()));
                }
            } else {
                version = new ResumeVersion();
                version.setResume(activeResume);
                version.setVersionName(name);
                version.setRevision(1);
                OffsetDateTime createdAt = baseTime.plusSeconds(localVersions.size() - i);
                version.setUpdatedAt(localUpdated != null ? localUpdated : createdAt);
            }
            version.setResumeData(data);
            if (localVer.get("isLocked") instanceof Boolean isLocked) {
                version.setIsLocked(isLocked);
            } else if (version.getIsLocked() == null) {
                version.setIsLocked(false);
            }
            version.setCreatedAt(baseTime.plusSeconds(localVersions.size() - i));
            versionRepository.save(version);
        }

        return ResponseEntity.ok(Map.of("success", true, "message", "Historique de CV synchronisé avec le cloud."));
    }

    @SuppressWarnings("unchecked")
    private boolean isDefaultPlaceholderResume(Map<String, Object> resumeData) {
        if (resumeData == null) return true;
        Object personalInfoObj = resumeData.get("personalInfo");
        if (personalInfoObj instanceof Map<?, ?> personalInfo) {
            Object fullName = personalInfo.get("fullName");
            Object email = personalInfo.get("email");
            return "Jane Doe".equals(fullName) && "jane.doe@example.com".equals(email);
        }
        return false;
    }
}
