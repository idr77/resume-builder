package com.resumebuilder.service;

import com.resumebuilder.entity.StripeWebhookEvent;
import com.resumebuilder.entity.User;
import com.resumebuilder.entity.UserTokensQuota;
import com.resumebuilder.repository.StripeWebhookEventRepository;
import com.resumebuilder.repository.UserRepository;
import com.resumebuilder.repository.UserTokensQuotaRepository;
import com.stripe.Stripe;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.exception.StripeException;
import com.stripe.model.Customer;
import com.stripe.model.Event;
import com.stripe.model.EventDataObjectDeserializer;
import com.stripe.model.Invoice;
import com.stripe.model.StripeObject;
import com.stripe.model.Subscription;
import com.stripe.model.checkout.Session;
import com.stripe.net.Webhook;
import com.stripe.param.CustomerCreateParams;
import com.stripe.param.checkout.SessionCreateParams;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class BillingService {

    private final UserRepository userRepository;
    private final UserTokensQuotaRepository quotaRepository;
    private final StripeWebhookEventRepository webhookEventRepository;
    private final PlanEntitlementsService entitlementsService;

    @Value("${app.stripe.secret-key:}")
    private String stripeSecretKey;

    @Value("${app.stripe.webhook-secret:}")
    private String stripeWebhookSecret;

    @Value("${app.stripe.price-pro-monthly:}")
    private String priceProMonthly;

    @Value("${app.stripe.price-pro-quarterly:}")
    private String priceProQuarterly;

    @Value("${app.stripe.price-pro-yearly:}")
    private String priceProYearly;

    @Value("${app.stripe.success-url:http://localhost:5173?billing=success}")
    private String successUrl;

    @Value("${app.stripe.cancel-url:http://localhost:5173?billing=cancel}")
    private String cancelUrl;

    public BillingService(UserRepository userRepository,
                          UserTokensQuotaRepository quotaRepository,
                          StripeWebhookEventRepository webhookEventRepository,
                          PlanEntitlementsService entitlementsService) {
        this.userRepository = userRepository;
        this.quotaRepository = quotaRepository;
        this.webhookEventRepository = webhookEventRepository;
        this.entitlementsService = entitlementsService;
    }

    public boolean isStripeConfigured() {
        return stripeSecretKey != null && !stripeSecretKey.trim().isEmpty();
    }

    public String createCheckoutSession(UUID userId, String billingCycle) throws StripeException {
        if (!isStripeConfigured()) {
            throw new IllegalStateException("BILLING_NOT_CONFIGURED");
        }
        String normalizedCycle = (billingCycle != null ? billingCycle.trim().toUpperCase(Locale.ROOT) : "MONTHLY");
        String priceId = resolvePriceId(normalizedCycle);
        if (priceId == null || priceId.isBlank()) {
            throw new IllegalArgumentException("Tarif Stripe non configuré pour le cycle : " + normalizedCycle);
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));
        UserTokensQuota quota = entitlementsService.getOrCreateQuota(user);

        Stripe.apiKey = stripeSecretKey.trim();

        String customerId = quota.getStripeCustomerId();
        if (customerId == null || customerId.isBlank()) {
            CustomerCreateParams customerParams = CustomerCreateParams.builder()
                    .setEmail(user.getEmail())
                    .putMetadata("user_id", user.getId().toString())
                    .build();
            Customer customer = Customer.create(customerParams);
            customerId = customer.getId();
            quota.setStripeCustomerId(customerId);
            quota.setUpdatedAt(OffsetDateTime.now());
            quotaRepository.save(quota);
        }

        SessionCreateParams params = SessionCreateParams.builder()
                .setMode(SessionCreateParams.Mode.SUBSCRIPTION)
                .setCustomer(customerId)
                .setSuccessUrl(successUrl)
                .setCancelUrl(cancelUrl)
                .putMetadata("user_id", user.getId().toString())
                .putMetadata("billing_cycle", normalizedCycle)
                .setSubscriptionData(
                        SessionCreateParams.SubscriptionData.builder()
                                .putMetadata("user_id", user.getId().toString())
                                .putMetadata("billing_cycle", normalizedCycle)
                                .build()
                )
                .addLineItem(
                        SessionCreateParams.LineItem.builder()
                                .setPrice(priceId)
                                .setQuantity(1L)
                                .build()
                )
                .build();

        Session session = Session.create(params);
        return session.getUrl();
    }

    public String createCustomerPortalSession(UUID userId) throws StripeException {
        if (!isStripeConfigured()) {
            throw new IllegalStateException("BILLING_NOT_CONFIGURED");
        }
        UserTokensQuota quota = entitlementsService.getOrCreateQuota(userId);
        if (quota.getStripeCustomerId() == null || quota.getStripeCustomerId().isBlank()) {
            throw new IllegalArgumentException("Aucun profil de facturation Stripe associé à ce compte.");
        }

        Stripe.apiKey = stripeSecretKey.trim();
        com.stripe.param.billingportal.SessionCreateParams params =
                com.stripe.param.billingportal.SessionCreateParams.builder()
                        .setCustomer(quota.getStripeCustomerId())
                        .setReturnUrl(successUrl.replace("?billing=success", ""))
                        .build();
        com.stripe.model.billingportal.Session portalSession =
                com.stripe.model.billingportal.Session.create(params);
        return portalSession.getUrl();
    }

    public Event verifyAndConstructEvent(String payload, String sigHeader) throws SignatureVerificationException {
        if (stripeWebhookSecret == null || stripeWebhookSecret.isBlank()) {
            throw new IllegalStateException("STRIPE_WEBHOOK_SECRET non configuré.");
        }
        return Webhook.constructEvent(payload, sigHeader, stripeWebhookSecret.trim());
    }

    /**
     * Processes a verified Stripe webhook event idempotently.
     * Returns true if newly processed, false if duplicate.
     */
    @Transactional
    public boolean processStripeEvent(Event event) {
        if (event == null || event.getId() == null) {
            return false;
        }
        if (webhookEventRepository.existsById(event.getId())) {
            return false;
        }

        EventDataObjectDeserializer deserializer = event.getDataObjectDeserializer();
        Optional<StripeObject> objectOpt = deserializer.getObject();
        if (objectOpt.isPresent()) {
            StripeObject obj = objectOpt.get();
            switch (event.getType()) {
                case "checkout.session.completed" -> {
                    if (obj instanceof Session session) {
                        handleCheckoutCompleted(session);
                    }
                }
                case "invoice.paid" -> {
                    if (obj instanceof Invoice invoice) {
                        handleInvoicePaid(invoice);
                    }
                }
                case "invoice.payment_failed" -> {
                    if (obj instanceof Invoice invoice) {
                        handleInvoicePaymentFailed(invoice);
                    }
                }
                case "customer.subscription.created", "customer.subscription.updated" -> {
                    if (obj instanceof Subscription subscription) {
                        handleSubscriptionUpdated(subscription);
                    }
                }
                case "customer.subscription.deleted" -> {
                    if (obj instanceof Subscription subscription) {
                        handleSubscriptionDeleted(subscription);
                    }
                }
                default -> {
                    // Ignore unhandled event types cleanly
                }
            }
        }

        webhookEventRepository.save(new StripeWebhookEvent(event.getId(), event.getType()));
        return true;
    }

    private void handleCheckoutCompleted(Session session) {
        UUID userId = parseUserId(session.getMetadata() != null ? session.getMetadata().get("user_id") : null);
        Optional<UserTokensQuota> quotaOpt = findQuota(userId, session.getCustomer(), session.getSubscription());
        if (quotaOpt.isEmpty() && userId != null) {
            quotaOpt = userRepository.findById(userId).map(entitlementsService::getOrCreateQuota);
        }
        quotaOpt.ifPresent(quota -> {
            OffsetDateTime now = OffsetDateTime.now();
            String cycle = session.getMetadata() != null
                    ? session.getMetadata().getOrDefault("billing_cycle", "MONTHLY")
                    : "MONTHLY";
            quota.setStripeCustomerId(session.getCustomer());
            quota.setStripeSubscriptionId(session.getSubscription());
            quota.setPlanTier("PRO");
            quota.setSubscriptionStatus("PRO");
            quota.setBillingCycle(cycle);
            quota.setGrantedByAdmin(false);
            quota.setCancelAtPeriodEnd(false);
            quota.setMonthlyTokenLimit(entitlementsService.getProTokenAllowance());
            quota.setTokenBalance(entitlementsService.getProTokenAllowance());
            quota.setQuotaResetAt(now.plusMonths(1));
            quota.setUpdatedAt(now);
            quotaRepository.save(quota);
        });
    }

    private void handleInvoicePaid(Invoice invoice) {
        findQuota(null, invoice.getCustomer(), invoice.getSubscription()).ifPresent(quota -> {
            OffsetDateTime now = OffsetDateTime.now();
            quota.setPlanTier("PRO");
            quota.setSubscriptionStatus("PRO");
            quota.setMonthlyTokenLimit(entitlementsService.getProTokenAllowance());
            quota.setTokenBalance(entitlementsService.getProTokenAllowance());
            quota.setQuotaResetAt(now.plusMonths(1));
            quota.setUpdatedAt(now);
            quotaRepository.save(quota);
        });
    }

    private void handleInvoicePaymentFailed(Invoice invoice) {
        findQuota(null, invoice.getCustomer(), invoice.getSubscription()).ifPresent(quota -> {
            if (!Boolean.TRUE.equals(quota.getGrantedByAdmin())) {
                quota.setSubscriptionStatus("PAST_DUE");
                quota.setUpdatedAt(OffsetDateTime.now());
                quotaRepository.save(quota);
            }
        });
    }

    private void handleSubscriptionUpdated(Subscription subscription) {
        UUID userId = parseUserId(subscription.getMetadata() != null ? subscription.getMetadata().get("user_id") : null);
        findQuota(userId, subscription.getCustomer(), subscription.getId()).ifPresent(quota -> {
            OffsetDateTime now = OffsetDateTime.now();
            quota.setStripeCustomerId(subscription.getCustomer());
            quota.setStripeSubscriptionId(subscription.getId());
            quota.setCancelAtPeriodEnd(Boolean.TRUE.equals(subscription.getCancelAtPeriodEnd()));
            if (subscription.getCurrentPeriodEnd() != null) {
                quota.setSubscriptionEndsAt(
                        Instant.ofEpochSecond(subscription.getCurrentPeriodEnd()).atOffset(ZoneOffset.UTC)
                );
            }
            String stripeStatus = subscription.getStatus() != null ? subscription.getStatus().toLowerCase(Locale.ROOT) : "";
            if ("active".equals(stripeStatus) || "trialing".equals(stripeStatus)) {
                quota.setPlanTier("PRO");
                quota.setSubscriptionStatus("PRO");
                quota.setMonthlyTokenLimit(entitlementsService.getProTokenAllowance());
            } else if ("past_due".equals(stripeStatus) || "unpaid".equals(stripeStatus)) {
                quota.setSubscriptionStatus("PAST_DUE");
            }
            quota.setUpdatedAt(now);
            quotaRepository.save(quota);
        });
    }

    private void handleSubscriptionDeleted(Subscription subscription) {
        UUID userId = parseUserId(subscription.getMetadata() != null ? subscription.getMetadata().get("user_id") : null);
        findQuota(userId, subscription.getCustomer(), subscription.getId()).ifPresent(quota -> {
            if (Boolean.TRUE.equals(quota.getGrantedByAdmin())) {
                return; // Never downgrade an admin-granted complimentary PRO via Stripe cancellation
            }
            entitlementsService.revokeToFree(quota, null);
            quota.setStripeSubscriptionId(null);
            quotaRepository.save(quota);
        });
    }

    private Optional<UserTokensQuota> findQuota(UUID userId, String customerId, String subscriptionId) {
        if (subscriptionId != null && !subscriptionId.isBlank()) {
            Optional<UserTokensQuota> bySub = quotaRepository.findByStripeSubscriptionId(subscriptionId);
            if (bySub.isPresent()) return bySub;
        }
        if (customerId != null && !customerId.isBlank()) {
            Optional<UserTokensQuota> byCust = quotaRepository.findByStripeCustomerId(customerId);
            if (byCust.isPresent()) return byCust;
        }
        if (userId != null) {
            return quotaRepository.findByUserId(userId);
        }
        return Optional.empty();
    }

    private UUID parseUserId(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return UUID.fromString(raw.trim());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private String resolvePriceId(String cycle) {
        return switch (cycle) {
            case "QUARTERLY" -> priceProQuarterly;
            case "YEARLY" -> priceProYearly;
            default -> priceProMonthly;
        };
    }
}
