/**
 * One-time Stripe setup for a test-mode account:
 *   - creates (or reuses) a Product and monthly Price per paid plan, found by lookup key
 *   - creates a customer portal configuration that allows plan changes and cancellation
 *
 * Usage: STRIPE_SECRET_KEY=sk_test_... pnpm stripe:setup
 * Safe to re-run. Refuses live keys.
 */
import Stripe from "stripe";
import { PLAN_LIST, type Plan } from "../src/lib/billing/plans";

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error("Set STRIPE_SECRET_KEY (a test key, sk_test_...) first.");
  process.exit(1);
}
if (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) {
  console.error("This script only runs against Stripe test mode. Use an sk_test_ key.");
  process.exit(1);
}

const stripe = new Stripe(key, { apiVersion: "2026-12-16.endive" });

async function ensurePrice(plan: Plan): Promise<Stripe.Price> {
  const lookupKey = plan.lookupKey!;
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, expand: ["data.product"], limit: 1 });
  const found = existing.data[0];
  if (found && found.unit_amount === plan.priceCents && found.recurring?.interval === "month") {
    console.log(`✓ ${plan.name}: reusing ${found.id}`);
    return found;
  }

  const productId =
    found && typeof found.product !== "string"
      ? found.product.id
      : (await stripe.products.create({ name: `Nexora ${plan.name}`, description: plan.tagline, metadata: { plan: plan.id } })).id;

  // transfer_lookup_key moves the key from an old price if the amount changed.
  const price = await stripe.prices.create({
    product: productId,
    currency: "usd",
    unit_amount: plan.priceCents,
    recurring: { interval: "month" },
    lookup_key: lookupKey,
    transfer_lookup_key: true,
    metadata: { plan: plan.id },
  });
  if (found) await stripe.prices.update(found.id, { active: false });
  console.log(`+ ${plan.name}: created ${price.id}`);
  return price;
}

async function main() {
  const paid = PLAN_LIST.filter((p) => p.lookupKey);
  const prices = [];
  for (const plan of paid) prices.push(await ensurePrice(plan));

  const portal = await stripe.billingPortal.configurations.create({
    business_profile: { headline: "Manage your Nexora subscription" },
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "address", "name", "tax_id"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end", cancellation_reason: { enabled: true, options: ["too_expensive", "missing_features", "switched_service", "unused", "other"] } },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "create_prorations",
        products: prices.map((p) => ({
          product: typeof p.product === "string" ? p.product : p.product.id,
          prices: [p.id],
        })),
      },
    },
  });

  console.log("\nAdd this to .env.local:\n");
  console.log(`STRIPE_PORTAL_CONFIGURATION_ID=${portal.id}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
