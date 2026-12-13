import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  BillingApiError,
  DEFAULT_FREE_GUEST_ENTITLEMENTS,
  DEFAULT_OFFLINE_ENTITLEMENTS,
  isEntitlementErrorCode,
} from '../../types/billing';
import { ProBadge } from '../../components/Billing/ProBadge';
import { UpgradeModal } from '../../components/Billing/UpgradeModal';
import { AdminUsersSection } from '../../components/Billing/AdminUsersSection';
import { AdminDashboardModal } from '../../components/Billing/AdminDashboardModal';

describe('Freemium billing types & helpers', () => {
  it('recognizes all backend entitlement error codes', () => {
    expect(isEntitlementErrorCode('FEATURE_REQUIRES_PRO')).toBe(true);
    expect(isEntitlementErrorCode('VERSION_LIMIT_REACHED')).toBe(true);
    expect(isEntitlementErrorCode('APPLICATION_LIMIT_REACHED')).toBe(true);
    expect(isEntitlementErrorCode('QUOTA_EXCEEDED')).toBe(true);
    expect(isEntitlementErrorCode('FREE_AI_KEY_REQUIRED')).toBe(true);
    expect(isEntitlementErrorCode('GLOBAL_AI_CAP_REACHED')).toBe(true);
    expect(isEntitlementErrorCode('UNKNOWN_ERROR')).toBe(false);
    expect(isEntitlementErrorCode(undefined)).toBe(false);
  });

  it('constructs BillingApiError with structured metadata', () => {
    const err = new BillingApiError('Limite atteinte', 403, 'VERSION_LIMIT_REACHED', 'unlimited_versions', 2);
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(BillingApiError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('VERSION_LIMIT_REACHED');
    expect(err.feature).toBe('unlimited_versions');
    expect(err.limit).toBe(2);
  });

  it('preserves full offline functionality by default (ADR-01)', () => {
    expect(DEFAULT_OFFLINE_ENTITLEMENTS.freemiumEnabled).toBe(false);
    expect(DEFAULT_OFFLINE_ENTITLEMENTS.effectivePro).toBe(true);
    expect(DEFAULT_OFFLINE_ENTITLEMENTS.allowedTemplates).toContain('classic');
    expect(DEFAULT_OFFLINE_ENTITLEMENTS.allowedTemplates).toContain('modern');
    expect(DEFAULT_OFFLINE_ENTITLEMENTS.allowedTemplates).toContain('executive');
  });

  it('enforces Free tier limits for offline guests on a freemium-enabled SaaS host (Option 1)', () => {
    expect(DEFAULT_FREE_GUEST_ENTITLEMENTS.freemiumEnabled).toBe(true);
    expect(DEFAULT_FREE_GUEST_ENTITLEMENTS.effectivePro).toBe(false);
    expect(DEFAULT_FREE_GUEST_ENTITLEMENTS.allowedTemplates).toEqual(['classic']);
    expect(DEFAULT_FREE_GUEST_ENTITLEMENTS.allowedColors).toEqual(['slate', 'navy']);
    expect(DEFAULT_FREE_GUEST_ENTITLEMENTS.maxVersions).toBe(2);
    expect(DEFAULT_FREE_GUEST_ENTITLEMENTS.maxApplications).toBe(5);
    expect(DEFAULT_FREE_GUEST_ENTITLEMENTS.features.templates_premium).toBe(false);
  });
});

describe('Freemium UI components (Light/Dark + FR/EN)', () => {
  it('renders ProBadge with paired light/dark classes', () => {
    const lockedHtml = renderToStaticMarkup(React.createElement(ProBadge, { locked: true }));
    expect(lockedHtml).toContain('Pro');
    expect(lockedHtml).toContain('dark:bg-amber-950/50');
    expect(lockedHtml).toContain('dark:text-amber-300');

    const activeHtml = renderToStaticMarkup(React.createElement(ProBadge, { locked: false }));
    expect(activeHtml).toContain('dark:bg-indigo-950/60');
  });

  it('renders UpgradeModal in French and English with contextual feature reason', () => {
    const frHtml = renderToStaticMarkup(
      React.createElement(UpgradeModal, {
        isOpen: true,
        onClose: () => {},
        language: 'fr',
        triggeredFeature: 'templates_premium',
      })
    );
    expect(frHtml).toContain('Passer à ResumeBuilder Pro');
    expect(frHtml).toContain('Modern et Executive');
    expect(frHtml).toContain('Pass 3 mois');
    expect(frHtml).toContain('24,99 €');
    expect(frHtml).toContain('Export PDF ATS Classic toujours 100 % gratuit');

    const enHtml = renderToStaticMarkup(
      React.createElement(UpgradeModal, {
        isOpen: true,
        onClose: () => {},
        language: 'en',
        triggeredFeature: 'interview_prep',
      })
    );
    expect(enHtml).toContain('Upgrade to ResumeBuilder Pro');
    expect(enHtml).toContain('AI interview preparation');
    expect(enHtml).toContain('3-Month Pass');
  });

  it('renders AdminUsersSection with dark mode contrast classes', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminUsersSection, { language: 'fr' })
    );
    expect(html).toContain('Administration Freemium');
    expect(html).toContain('dark:bg-gray-850');
    expect(html).toContain('dark:text-gray-100');
  });

  it('hides AdminDashboardModal completely for non-admin users', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminDashboardModal, {
        isOpen: true,
        onClose: () => {},
        language: 'fr',
      })
    );
    expect(html).toBe('');
  });
});
