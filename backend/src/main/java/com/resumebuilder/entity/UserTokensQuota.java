package com.resumebuilder.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "user_tokens_quota")
public class UserTokensQuota {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "token_balance", nullable = false)
    private Integer tokenBalance = 30000;

    @Column(name = "subscription_status", nullable = false, length = 50)
    private String subscriptionStatus = "FREE";

    @Column(name = "plan_tier", nullable = false, length = 30)
    private String planTier = "FREE";

    @Column(name = "billing_cycle", nullable = false, length = 30)
    private String billingCycle = "NONE";

    @Column(name = "monthly_token_limit", nullable = false)
    private Integer monthlyTokenLimit = 30000;

    @Column(name = "quota_reset_at")
    private OffsetDateTime quotaResetAt;

    @Column(name = "stripe_customer_id", length = 255)
    private String stripeCustomerId;

    @Column(name = "stripe_subscription_id", length = 255)
    private String stripeSubscriptionId;

    @Column(name = "cancel_at_period_end", nullable = false)
    private Boolean cancelAtPeriodEnd = false;

    @Column(name = "granted_by_admin", nullable = false)
    private Boolean grantedByAdmin = false;

    @Column(name = "subscription_ends_at")
    private OffsetDateTime subscriptionEndsAt;

    @Column(name = "updated_at")
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public UserTokensQuota() {}

    public UserTokensQuota(User user, Integer tokenBalance, String subscriptionStatus) {
        this.userId = user.getId();
        this.tokenBalance = tokenBalance;
        this.monthlyTokenLimit = tokenBalance;
        this.subscriptionStatus = subscriptionStatus;
        this.planTier = "PRO".equalsIgnoreCase(subscriptionStatus) ? "PRO" : "FREE";
        this.billingCycle = "NONE";
        this.cancelAtPeriodEnd = false;
        this.grantedByAdmin = false;
        this.updatedAt = OffsetDateTime.now();
    }

    /**
     * Returns true if this quota currently grants active PRO entitlements at the given timestamp.
     */
    public boolean isEffectivePro(OffsetDateTime now) {
        boolean tierIsPro = "PRO".equalsIgnoreCase(planTier) || "PRO".equalsIgnoreCase(subscriptionStatus);
        if (!tierIsPro) {
            return false;
        }
        if ("PAST_DUE".equalsIgnoreCase(subscriptionStatus)) {
            return false;
        }
        if (subscriptionEndsAt != null && subscriptionEndsAt.isBefore(now)) {
            return false;
        }
        return true;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public Integer getTokenBalance() {
        return tokenBalance;
    }

    public void setTokenBalance(Integer tokenBalance) {
        this.tokenBalance = tokenBalance;
    }

    public String getSubscriptionStatus() {
        return subscriptionStatus;
    }

    public void setSubscriptionStatus(String subscriptionStatus) {
        this.subscriptionStatus = subscriptionStatus;
    }

    public String getPlanTier() {
        return planTier;
    }

    public void setPlanTier(String planTier) {
        this.planTier = planTier;
    }

    public String getBillingCycle() {
        return billingCycle;
    }

    public void setBillingCycle(String billingCycle) {
        this.billingCycle = billingCycle;
    }

    public Integer getMonthlyTokenLimit() {
        return monthlyTokenLimit;
    }

    public void setMonthlyTokenLimit(Integer monthlyTokenLimit) {
        this.monthlyTokenLimit = monthlyTokenLimit;
    }

    public OffsetDateTime getQuotaResetAt() {
        return quotaResetAt;
    }

    public void setQuotaResetAt(OffsetDateTime quotaResetAt) {
        this.quotaResetAt = quotaResetAt;
    }

    public String getStripeCustomerId() {
        return stripeCustomerId;
    }

    public void setStripeCustomerId(String stripeCustomerId) {
        this.stripeCustomerId = stripeCustomerId;
    }

    public String getStripeSubscriptionId() {
        return stripeSubscriptionId;
    }

    public void setStripeSubscriptionId(String stripeSubscriptionId) {
        this.stripeSubscriptionId = stripeSubscriptionId;
    }

    public Boolean getCancelAtPeriodEnd() {
        return cancelAtPeriodEnd;
    }

    public void setCancelAtPeriodEnd(Boolean cancelAtPeriodEnd) {
        this.cancelAtPeriodEnd = cancelAtPeriodEnd;
    }

    public Boolean getGrantedByAdmin() {
        return grantedByAdmin;
    }

    public void setGrantedByAdmin(Boolean grantedByAdmin) {
        this.grantedByAdmin = grantedByAdmin;
    }

    public OffsetDateTime getSubscriptionEndsAt() {
        return subscriptionEndsAt;
    }

    public void setSubscriptionEndsAt(OffsetDateTime subscriptionEndsAt) {
        this.subscriptionEndsAt = subscriptionEndsAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(OffsetDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
