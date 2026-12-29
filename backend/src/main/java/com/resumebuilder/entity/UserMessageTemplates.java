package com.resumebuilder.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "user_message_templates")
public class UserMessageTemplates {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "templates_fr", nullable = false)
    private List<Object> templatesFr = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "templates_en", nullable = false)
    private List<Object> templatesEn = new ArrayList<>();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public UserMessageTemplates() {}

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public List<Object> getTemplatesFr() {
        return templatesFr;
    }

    public void setTemplatesFr(List<Object> templatesFr) {
        this.templatesFr = templatesFr != null ? new ArrayList<>(templatesFr) : new ArrayList<>();
    }

    public List<Object> getTemplatesEn() {
        return templatesEn;
    }

    public void setTemplatesEn(List<Object> templatesEn) {
        this.templatesEn = templatesEn != null ? new ArrayList<>(templatesEn) : new ArrayList<>();
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(OffsetDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
