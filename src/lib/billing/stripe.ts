import "server-only";
import Stripe from "stripe";

/**
 * Server-only Stripe client. Pinned to the API version of the installed SDK so
 * webhook payload shapes match the TypeScript types.
 */
let client: Stripe | null = null;

export function getStripe(): Stripe {
  if (client) return client;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not set. Add your Stripe test key to .env.local.");
  }
  if (process.env.NODE_ENV !== "production" && key.startsWith("sk_live_")) {
    throw new Error("Refusing to use a live Stripe key outside production.");
  }
  client = new Stripe(key, {
    apiVersion: "2026-12-16.endive",
    appInfo: { name: "Nexora" },
    typescript: true,
  });
  return client;
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}
