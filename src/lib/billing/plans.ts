/**
 * Plan catalogue: single source of truth for tiers, prices, limits and features.
 *
 * Prices come from the project brief. The feature and limit split per tier is a
 * first guess and is meant to be tuned: change it here and every gate follows.
 *
 * This file is imported by client and server code, so it must stay free of
 * secrets and server-only imports.
 */

export const PLAN_IDS = ["free", "pro", "business", "enterprise"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type PaidPlanId = Exclude<PlanId, "free">;

export const FEATURES = {
  crm: "CRM: customers, leads and pipelines",
  invoices: "Invoices, estimates and receipts",
  team: "Employee directory, departments and time off",
  inventory: "Inventory and suppliers",
  advancedAnalytics: "Advanced analytics and custom reports",
  aiAssistant: "AI business assistant",
  customRoles: "Custom roles and permissions",
  auditLog: "Audit log",
  apiAccess: "API access",
  prioritySupport: "Priority support",
} as const;
export type Feature = keyof typeof FEATURES;

export type PlanLimits = {
  /** Workspace members, including the owner. `null` means unlimited. */
  members: number | null;
  projects: number | null;
  storageGb: number | null;
  aiRequestsPerMonth: number | null;
};

export type Plan = {
  id: PlanId;
  name: string;
  tagline: string;
  /** Monthly price in cents (USD). */
  priceCents: number;
  /** Stripe Price lookup key. `null` for the free plan (no Stripe price). */
  lookupKey: string | null;
  limits: PlanLimits;
  features: readonly Feature[];
  highlighted?: boolean;
};

const PRO_FEATURES = ["crm", "invoices", "team"] as const satisfies readonly Feature[];
const BUSINESS_FEATURES = [
  ...PRO_FEATURES,
  "inventory",
  "advancedAnalytics",
  "aiAssistant",
  "customRoles",
] as const satisfies readonly Feature[];
const ENTERPRISE_FEATURES = [
  ...BUSINESS_FEATURES,
  "auditLog",
  "apiAccess",
  "prioritySupport",
] as const satisfies readonly Feature[];

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "For trying Nexora on your own.",
    priceCents: 0,
    lookupKey: null,
    limits: { members: 1, projects: 3, storageGb: 1, aiRequestsPerMonth: 0 },
    features: [],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "For freelancers and solo operators.",
    priceCents: 999,
    lookupKey: "nexora_pro_monthly",
    limits: { members: 3, projects: null, storageGb: 10, aiRequestsPerMonth: 100 },
    features: PRO_FEATURES,
  },
  business: {
    id: "business",
    name: "Business",
    tagline: "For small teams running the whole business.",
    priceCents: 1999,
    lookupKey: "nexora_business_monthly",
    limits: { members: 15, projects: null, storageGb: 100, aiRequestsPerMonth: 1000 },
    features: BUSINESS_FEATURES,
    highlighted: true,
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    tagline: "For growing companies that need control.",
    priceCents: 3999,
    lookupKey: "nexora_enterprise_monthly",
    limits: { members: null, projects: null, storageGb: 1000, aiRequestsPerMonth: null },
    features: ENTERPRISE_FEATURES,
  },
};

export const PLAN_LIST: readonly Plan[] = PLAN_IDS.map((id) => PLANS[id]);

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && (PLAN_IDS as readonly string[]).includes(value);
}

export function isPaidPlanId(value: unknown): value is PaidPlanId {
  return isPlanId(value) && value !== "free";
}

export function planFromLookupKey(lookupKey: string | null | undefined): PaidPlanId | null {
  if (!lookupKey) return null;
  const plan = PLAN_LIST.find((p) => p.lookupKey === lookupKey);
  return plan && isPaidPlanId(plan.id) ? plan.id : null;
}

export function planRank(id: PlanId): number {
  return PLAN_IDS.indexOf(id);
}

export function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}
