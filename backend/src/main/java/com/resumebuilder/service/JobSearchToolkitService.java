package com.resumebuilder.service;

import com.resumebuilder.entity.UserCrmContacts;
import com.resumebuilder.entity.UserInterviewSimulatorSessions;
import com.resumebuilder.entity.UserMessageTemplates;
import com.resumebuilder.entity.UserWishlistOffers;
import com.resumebuilder.repository.UserCrmContactsRepository;
import com.resumebuilder.repository.UserInterviewSimulatorSessionsRepository;
import com.resumebuilder.repository.UserMessageTemplatesRepository;
import com.resumebuilder.repository.UserWishlistOffersRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence service for EPIC-F9 job search toolkit modules (US-F65):
 * wishlist offers, CRM contacts, message templates (FR/EN), and interview simulator sessions.
 */
@Service
public class JobSearchToolkitService {

    private static final String KEY_WISHLIST_OFFERS = "wishlistOffers";
    private static final String KEY_CONTACTS = "contacts";
    private static final String KEY_MESSAGE_TEMPLATES_FR = "messageTemplatesFr";
    private static final String KEY_MESSAGE_TEMPLATES_EN = "messageTemplatesEn";
    private static final String KEY_MESSAGE_TEMPLATES = "messageTemplates";
    private static final String KEY_INTERVIEW_SESSIONS = "interviewSimulatorSessions";

    private final UserWishlistOffersRepository wishlistOffersRepository;
    private final UserCrmContactsRepository crmContactsRepository;
    private final UserMessageTemplatesRepository messageTemplatesRepository;
    private final UserInterviewSimulatorSessionsRepository interviewSessionsRepository;

    public JobSearchToolkitService(UserWishlistOffersRepository wishlistOffersRepository,
                                   UserCrmContactsRepository crmContactsRepository,
                                   UserMessageTemplatesRepository messageTemplatesRepository,
                                   UserInterviewSimulatorSessionsRepository interviewSessionsRepository) {
        this.wishlistOffersRepository = wishlistOffersRepository;
        this.crmContactsRepository = crmContactsRepository;
        this.messageTemplatesRepository = messageTemplatesRepository;
        this.interviewSessionsRepository = interviewSessionsRepository;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getToolkitSnapshot(UUID userId) {
        Optional<UserWishlistOffers> wishlist = wishlistOffersRepository.findById(userId);
        Optional<UserCrmContacts> contacts = crmContactsRepository.findById(userId);
        Optional<UserMessageTemplates> messages = messageTemplatesRepository.findById(userId);
        Optional<UserInterviewSimulatorSessions> sessions = interviewSessionsRepository.findById(userId);

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put(KEY_WISHLIST_OFFERS, sanitizeList(wishlist.map(UserWishlistOffers::getOffers).orElse(null)));
        snapshot.put(KEY_CONTACTS, sanitizeList(contacts.map(UserCrmContacts::getContacts).orElse(null)));
        snapshot.put(KEY_MESSAGE_TEMPLATES_FR, sanitizeList(messages.map(UserMessageTemplates::getTemplatesFr).orElse(null)));
        snapshot.put(KEY_MESSAGE_TEMPLATES_EN, sanitizeList(messages.map(UserMessageTemplates::getTemplatesEn).orElse(null)));
        snapshot.put(KEY_INTERVIEW_SESSIONS, sanitizeMap(sessions.map(UserInterviewSimulatorSessions::getSessions).orElse(null)));

        Map<String, Object> updatedAt = new LinkedHashMap<>();
        updatedAt.put(KEY_WISHLIST_OFFERS, formatTimestamp(wishlist.map(UserWishlistOffers::getUpdatedAt).orElse(null)));
        updatedAt.put(KEY_CONTACTS, formatTimestamp(contacts.map(UserCrmContacts::getUpdatedAt).orElse(null)));
        updatedAt.put(KEY_MESSAGE_TEMPLATES, formatTimestamp(messages.map(UserMessageTemplates::getUpdatedAt).orElse(null)));
        updatedAt.put(KEY_INTERVIEW_SESSIONS, formatTimestamp(sessions.map(UserInterviewSimulatorSessions::getUpdatedAt).orElse(null)));
        snapshot.put("updatedAt", updatedAt);

        return snapshot;
    }

    /**
     * Batch upsert: only updates modules whose key is explicitly present and non-null in {@code payload}.
     * Validates all provided field types before performing any write.
     */
    @Transactional
    public Map<String, Object> saveToolkitSnapshot(UUID userId, Map<String, Object> payload) {
        if (payload == null) {
            return getToolkitSnapshot(userId);
        }

        List<Object> wishlistToSave = extractOptionalList(payload, KEY_WISHLIST_OFFERS);
        List<Object> contactsToSave = extractOptionalList(payload, KEY_CONTACTS);
        List<Object> templatesFrToSave = extractOptionalList(payload, KEY_MESSAGE_TEMPLATES_FR);
        List<Object> templatesEnToSave = extractOptionalList(payload, KEY_MESSAGE_TEMPLATES_EN);
        Map<String, Object> sessionsToSave = extractOptionalMap(payload, KEY_INTERVIEW_SESSIONS);

        if (wishlistToSave != null) {
            persistWishlistOffers(userId, wishlistToSave);
        }
        if (contactsToSave != null) {
            persistContacts(userId, contactsToSave);
        }
        if (templatesFrToSave != null || templatesEnToSave != null) {
            persistMessageTemplates(userId, templatesFrToSave, templatesEnToSave);
        }
        if (sessionsToSave != null) {
            persistInterviewSimulatorSessions(userId, sessionsToSave);
        }

        return getToolkitSnapshot(userId);
    }

    @Transactional
    public Map<String, Object> saveWishlistOffers(UUID userId, List<?> offers) {
        UserWishlistOffers saved = persistWishlistOffers(userId, sanitizeList(offers));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("offers", sanitizeList(saved.getOffers()));
        body.put("updatedAt", formatTimestamp(saved.getUpdatedAt()));
        return body;
    }

    @Transactional
    public Map<String, Object> saveContacts(UUID userId, List<?> contacts) {
        UserCrmContacts saved = persistContacts(userId, sanitizeList(contacts));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("contacts", sanitizeList(saved.getContacts()));
        body.put("updatedAt", formatTimestamp(saved.getUpdatedAt()));
        return body;
    }

    @Transactional
    public Map<String, Object> saveMessageTemplates(UUID userId, List<?> templatesFr, List<?> templatesEn) {
        if (templatesFr == null && templatesEn == null) {
            throw new IllegalArgumentException("At least one of templatesFr or templatesEn must be provided.");
        }
        UserMessageTemplates saved = persistMessageTemplates(
                userId,
                templatesFr != null ? sanitizeList(templatesFr) : null,
                templatesEn != null ? sanitizeList(templatesEn) : null
        );
        return buildMessagesResponse(saved);
    }

    @Transactional
    public Map<String, Object> saveMessageTemplatesForLanguage(UUID userId, String language, List<?> templates) {
        String normalizedLanguage = normalizeLanguage(language);
        List<Object> sanitized = sanitizeList(templates);
        UserMessageTemplates saved = "fr".equals(normalizedLanguage)
                ? persistMessageTemplates(userId, sanitized, null)
                : persistMessageTemplates(userId, null, sanitized);
        return buildMessagesResponse(saved);
    }

    @Transactional
    public Map<String, Object> saveInterviewSimulatorSessions(UUID userId, Map<String, Object> sessions) {
        UserInterviewSimulatorSessions saved = persistInterviewSimulatorSessions(userId, sanitizeMap(sessions));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("sessions", sanitizeMap(saved.getSessions()));
        body.put("updatedAt", formatTimestamp(saved.getUpdatedAt()));
        return body;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> buildGdprExportSections(UUID userId) {
        Optional<UserWishlistOffers> wishlist = wishlistOffersRepository.findById(userId);
        Optional<UserCrmContacts> contacts = crmContactsRepository.findById(userId);
        Optional<UserMessageTemplates> messages = messageTemplatesRepository.findById(userId);
        Optional<UserInterviewSimulatorSessions> sessions = interviewSessionsRepository.findById(userId);

        Map<String, Object> messageTemplates = new LinkedHashMap<>();
        messageTemplates.put("fr", sanitizeList(messages.map(UserMessageTemplates::getTemplatesFr).orElse(null)));
        messageTemplates.put("en", sanitizeList(messages.map(UserMessageTemplates::getTemplatesEn).orElse(null)));

        Map<String, Object> sections = new LinkedHashMap<>();
        sections.put(KEY_WISHLIST_OFFERS, sanitizeList(wishlist.map(UserWishlistOffers::getOffers).orElse(null)));
        sections.put(KEY_CONTACTS, sanitizeList(contacts.map(UserCrmContacts::getContacts).orElse(null)));
        sections.put(KEY_MESSAGE_TEMPLATES, messageTemplates);
        sections.put(KEY_INTERVIEW_SESSIONS, sanitizeMap(sessions.map(UserInterviewSimulatorSessions::getSessions).orElse(null)));
        return sections;
    }

    @Transactional
    public void deleteAllForUser(UUID userId) {
        if (wishlistOffersRepository.existsById(userId)) {
            wishlistOffersRepository.deleteById(userId);
        }
        if (crmContactsRepository.existsById(userId)) {
            crmContactsRepository.deleteById(userId);
        }
        if (messageTemplatesRepository.existsById(userId)) {
            messageTemplatesRepository.deleteById(userId);
        }
        if (interviewSessionsRepository.existsById(userId)) {
            interviewSessionsRepository.deleteById(userId);
        }
    }

    private UserWishlistOffers persistWishlistOffers(UUID userId, List<Object> offers) {
        UserWishlistOffers entity = wishlistOffersRepository.findById(userId)
                .orElseGet(() -> {
                    UserWishlistOffers created = new UserWishlistOffers();
                    created.setUserId(userId);
                    return created;
                });
        entity.setOffers(sanitizeList(offers));
        entity.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return wishlistOffersRepository.save(entity);
    }

    private UserCrmContacts persistContacts(UUID userId, List<Object> contacts) {
        UserCrmContacts entity = crmContactsRepository.findById(userId)
                .orElseGet(() -> {
                    UserCrmContacts created = new UserCrmContacts();
                    created.setUserId(userId);
                    return created;
                });
        entity.setContacts(sanitizeList(contacts));
        entity.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return crmContactsRepository.save(entity);
    }

    private UserMessageTemplates persistMessageTemplates(UUID userId, List<Object> templatesFr, List<Object> templatesEn) {
        UserMessageTemplates entity = messageTemplatesRepository.findById(userId)
                .orElseGet(() -> {
                    UserMessageTemplates created = new UserMessageTemplates();
                    created.setUserId(userId);
                    return created;
                });
        if (templatesFr != null) {
            entity.setTemplatesFr(sanitizeList(templatesFr));
        } else if (entity.getTemplatesFr() == null) {
            entity.setTemplatesFr(new ArrayList<>());
        }
        if (templatesEn != null) {
            entity.setTemplatesEn(sanitizeList(templatesEn));
        } else if (entity.getTemplatesEn() == null) {
            entity.setTemplatesEn(new ArrayList<>());
        }
        entity.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return messageTemplatesRepository.save(entity);
    }

    private UserInterviewSimulatorSessions persistInterviewSimulatorSessions(UUID userId, Map<String, Object> sessions) {
        UserInterviewSimulatorSessions entity = interviewSessionsRepository.findById(userId)
                .orElseGet(() -> {
                    UserInterviewSimulatorSessions created = new UserInterviewSimulatorSessions();
                    created.setUserId(userId);
                    return created;
                });
        entity.setSessions(sanitizeMap(sessions));
        entity.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return interviewSessionsRepository.save(entity);
    }

    private Map<String, Object> buildMessagesResponse(UserMessageTemplates saved) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("templatesFr", sanitizeList(saved.getTemplatesFr()));
        body.put("templatesEn", sanitizeList(saved.getTemplatesEn()));
        body.put("updatedAt", formatTimestamp(saved.getUpdatedAt()));
        return body;
    }

    private List<Object> extractOptionalList(Map<String, Object> payload, String key) {
        if (!payload.containsKey(key) || payload.get(key) == null) {
            return null;
        }
        Object raw = payload.get(key);
        if (!(raw instanceof List<?> list)) {
            throw new IllegalArgumentException("Field '" + key + "' must be a JSON array.");
        }
        return new ArrayList<>(list);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> extractOptionalMap(Map<String, Object> payload, String key) {
        if (!payload.containsKey(key) || payload.get(key) == null) {
            return null;
        }
        Object raw = payload.get(key);
        if (!(raw instanceof Map<?, ?> map)) {
            throw new IllegalArgumentException("Field '" + key + "' must be a JSON object.");
        }
        return new LinkedHashMap<>((Map<String, Object>) map);
    }

    private String normalizeLanguage(String language) {
        if (language == null) {
            throw new IllegalArgumentException("Field 'language' must be 'fr' or 'en'.");
        }
        String normalized = language.trim().toLowerCase(Locale.ROOT);
        if (!"fr".equals(normalized) && !"en".equals(normalized)) {
            throw new IllegalArgumentException("Unsupported language '" + language + "'. Expected 'fr' or 'en'.");
        }
        return normalized;
    }

    private List<Object> sanitizeList(List<?> list) {
        return list != null ? new ArrayList<>(list) : new ArrayList<>();
    }

    private Map<String, Object> sanitizeMap(Map<String, Object> map) {
        return map != null ? new LinkedHashMap<>(map) : new LinkedHashMap<>();
    }

    private String formatTimestamp(OffsetDateTime timestamp) {
        return timestamp != null ? timestamp.toInstant().toString() : null;
    }
}
