export type PlanTier = 'FREE' | 'PRO';

export type BillingCycle = 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

export type FeatureKey =
  | 'templates_premium'
  | 'colors_premium'
  | 'unlimited_versions'
  | 'version_locking'
  | 'unlimited_applications'
  | 'global_optimize'
  | 'translate_cv'
  | 'cover_letter'
  | 'ats_advisor'
  | 'interview_prep'
  | 'salary_estimate'
  | 'skills_dossier'
  | 'onenote_export'
  | 'chat_multimodal'
  | 'advanced_ai_models'
  | 'public_share'
  | 'toolkit_cloud_sync'
  | 'skill_gap_analysis';

export interface EntitlementsResponse {
  planTier: PlanTier;
  subscriptionStatus: string;
  billingCycle: string;
  effectivePro: boolean;
  admin: boolean;
  freemiumEnabled: boolean;
  freeGlobalAiEnabled: boolean;
  stripeConfigured: boolean;
  hasPersonalApiKey: boolean;
  grantedByAdmin: boolean;
  cancelAtPeriodEnd: boolean;
  tokenBalance: number;
  monthlyTokenLimit: number;
  quotaResetAt: string | null;
  subscriptionEndsAt: string | null;
  maxVersions: number; // -1 = unlimited
  maxApplications: number; // -1 = unlimited
  allowedTemplates: string[];
  allowedColors: string[];
  allowedModels: string[];
  features: Record<string, boolean>;
}

export interface AdminUserRow {
  userId: string;
  email: string;
  role: string;
  planTier: PlanTier;
  subscriptionStatus: string;
  billingCycle: string;
  grantedByAdmin: boolean;
  tokenBalance: number;
  monthlyTokenLimit: number;
  tokensConsumedToday: number;
  subscriptionEndsAt: string | null;
  createdAt: string | null;
}

export interface AdminUsageSummary {
  tokensConsumedToday: number;
  globalDailyTokenCap: number;
  freemiumEnabled: boolean;
  freeGlobalAiEnabled: boolean;
  stripeConfigured: boolean;
  globalGeminiKeyConfigured?: boolean;
  globalOpenAiKeyConfigured?: boolean;
  globalAnthropicKeyConfigured?: boolean;
  globalGroqKeyConfigured?: boolean;
  serverLlmProvider?: string;
  serverKeyConfigured?: boolean;
  totalUsers: number;
}

export interface AdminUserUsageRow {
  userId: string;
  email: string;
  role: string;
  planTier: PlanTier;
  tokensUsedToday: number;
  tokensUsedMonth: number;
  requestCount: number;
  lastActivity: string | null;
  monthlyTokenLimit: number;
  tokenBalance: number;
  quotaResetAt: string | null;
}

export interface AdminFreemiumSettings {
  freemiumEnabled: boolean;
  freeGlobalAiEnabled: boolean;
  freeTokenAllowance: number;
  proTokenAllowance: number;
  globalDailyTokenCap: number;
  freeMaxVersions: number;
  freeMaxApplications: number;
  proFeatures: FeatureKey[];
  allFeatures: FeatureKey[];
  updatedAt?: string;
}

export const DEFAULT_OFFLINE_ENTITLEMENTS: EntitlementsResponse = {
  planTier: 'FREE',
  subscriptionStatus: 'FREE',
  billingCycle: 'NONE',
  effectivePro: true, // Offline/self-host default preserves full local functionality (ADR-01)
  admin: false,
  freemiumEnabled: false,
  freeGlobalAiEnabled: true,
  stripeConfigured: false,
  hasPersonalApiKey: false,
  grantedByAdmin: false,
  cancelAtPeriodEnd: false,
  tokenBalance: 30000,
  monthlyTokenLimit: 30000,
  quotaResetAt: null,
  subscriptionEndsAt: null,
  maxVersions: -1,
  maxApplications: -1,
  allowedTemplates: ['classic', 'modern', 'executive'],
  allowedColors: ['slate', 'navy', 'emerald', 'indigo', 'burgundy'],
  allowedModels: [
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
    'gemini-4-argon',
    'gpt-4o-mini',
    'gpt-4o',
    'claude-haiku-4-5',
    'claude-sonnet-4-5',
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
  ],
  features: {
    templates_premium: true,
    colors_premium: true,
    unlimited_versions: true,
    version_locking: true,
    unlimited_applications: true,
    global_optimize: true,
    translate_cv: true,
    cover_letter: true,
    ats_advisor: true,
    interview_prep: true,
    salary_estimate: true,
    skills_dossier: true,
    onenote_export: true,
    chat_multimodal: true,
    advanced_ai_models: true,
    public_share: true,
    toolkit_cloud_sync: true,
    skill_gap_analysis: true,
  },
};

/**
 * Applied when a SaaS backend with APP_FREEMIUM_ENABLED=true is reachable,
 * even if the visitor chose "Continue offline" (Option 1: no paywall bypass on SaaS host,
 * while Vercel/local deployments without backend remain fully open for demos).
 */
export const DEFAULT_FREE_GUEST_ENTITLEMENTS: EntitlementsResponse = {
  planTier: 'FREE',
  subscriptionStatus: 'FREE',
  billingCycle: 'NONE',
  effectivePro: false,
  admin: false,
  freemiumEnabled: true,
  freeGlobalAiEnabled: false,
  stripeConfigured: false,
  hasPersonalApiKey: false,
  grantedByAdmin: false,
  cancelAtPeriodEnd: false,
  tokenBalance: 0,
  monthlyTokenLimit: 30000,
  quotaResetAt: null,
  subscriptionEndsAt: null,
  maxVersions: 2,
  maxApplications: 5,
  allowedTemplates: ['classic'],
  allowedColors: ['slate', 'navy'],
  allowedModels: [
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
    'gpt-4o-mini',
    'claude-haiku-4-5',
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
  ],
  features: {
    templates_premium: false,
    colors_premium: false,
    unlimited_versions: false,
    version_locking: false,
    unlimited_applications: false,
    global_optimize: false,
    translate_cv: false,
    cover_letter: false,
    ats_advisor: false,
    interview_prep: false,
    salary_estimate: false,
    skills_dossier: false,
    onenote_export: false,
    chat_multimodal: false,
    advanced_ai_models: false,
    public_share: false,
    toolkit_cloud_sync: false,
    skill_gap_analysis: false,
  },
};

export class BillingApiError extends Error {
  status: number;
  code: string;
  feature?: string;
  limit?: number;

  constructor(message: string, status: number, code: string, feature?: string, limit?: number) {
    super(message);
    this.name = 'BillingApiError';
    this.status = status;
    this.code = code;
    this.feature = feature;
    this.limit = limit;
  }
}

export function isEntitlementErrorCode(code?: string): code is string {
  return (
    code === 'FEATURE_REQUIRES_PRO' ||
    code === 'VERSION_LIMIT_REACHED' ||
    code === 'APPLICATION_LIMIT_REACHED' ||
    code === 'QUOTA_EXCEEDED' ||
    code === 'FREE_AI_KEY_REQUIRED' ||
    code === 'GLOBAL_AI_CAP_REACHED'
  );
}
