package com.resumebuilder.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "freemium_settings")
public class FreemiumSettings {

    public static final int SINGLETON_ID = 1;

    @Id
    @Column(name = "id")
    private Integer id = SINGLETON_ID;

    @Column(name = "freemium_enabled", nullable = false)
    private Boolean freemiumEnabled = false;

    @Column(name = "free_global_ai_enabled", nullable = false)
    private Boolean freeGlobalAiEnabled = true;

    @Column(name = "free_token_allowance", nullable = false)
    private Integer freeTokenAllowance = 30000;

    @Column(name = "pro_token_allowance", nullable = false)
    private Integer proTokenAllowance = 500000;

    @Column(name = "global_daily_token_cap", nullable = false)
    private Long globalDailyTokenCap = 500000L;

    @Column(name = "free_max_versions", nullable = false)
    private Integer freeMaxVersions = 2;

    @Column(name = "free_max_applications", nullable = false)
    private Integer freeMaxApplications = 5;

    @Column(name = "pro_features_csv", nullable = false, columnDefinition = "TEXT")
    private String proFeaturesCsv = "";

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public FreemiumSettings() {}

    public Integer getId() {
        return id;
    }

    public void setId(Integer id) {
        this.id = id;
    }

    public Boolean getFreemiumEnabled() {
        return freemiumEnabled;
    }

    public void setFreemiumEnabled(Boolean freemiumEnabled) {
        this.freemiumEnabled = freemiumEnabled;
    }

    public Boolean getFreeGlobalAiEnabled() {
        return freeGlobalAiEnabled;
    }

    public void setFreeGlobalAiEnabled(Boolean freeGlobalAiEnabled) {
        this.freeGlobalAiEnabled = freeGlobalAiEnabled;
    }

    public Integer getFreeTokenAllowance() {
        return freeTokenAllowance;
    }

    public void setFreeTokenAllowance(Integer freeTokenAllowance) {
        this.freeTokenAllowance = freeTokenAllowance;
    }

    public Integer getProTokenAllowance() {
        return proTokenAllowance;
    }

    public void setProTokenAllowance(Integer proTokenAllowance) {
        this.proTokenAllowance = proTokenAllowance;
    }

    public Long getGlobalDailyTokenCap() {
        return globalDailyTokenCap;
    }

    public void setGlobalDailyTokenCap(Long globalDailyTokenCap) {
        this.globalDailyTokenCap = globalDailyTokenCap;
    }

    public Integer getFreeMaxVersions() {
        return freeMaxVersions;
    }

    public void setFreeMaxVersions(Integer freeMaxVersions) {
        this.freeMaxVersions = freeMaxVersions;
    }

    public Integer getFreeMaxApplications() {
        return freeMaxApplications;
    }

    public void setFreeMaxApplications(Integer freeMaxApplications) {
        this.freeMaxApplications = freeMaxApplications;
    }

    public String getProFeaturesCsv() {
        return proFeaturesCsv;
    }

    public void setProFeaturesCsv(String proFeaturesCsv) {
        this.proFeaturesCsv = proFeaturesCsv;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(OffsetDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
