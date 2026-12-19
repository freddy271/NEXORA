import "server-only";
import { getStripe } from "./stripe";
import { PLANS, type PaidPlanId } from "./plans";

const cache = new Map<PaidPlanId, string>();

/** Resolves a plan to its Stripe Price id via the price's lookup key. */
export async function getPriceId(plan: PaidPlanId): Promise<string> {
  const hit = cache.get(plan);
  if (hit) return hit;
  const lookupKey = PLANS[plan].lookupKey!;
  const { data } = await getStripe().prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  const price = data[0];
  if (!price) {
    throw new Error(`No active Stripe price with lookup key "${lookupKey}". Run \`pnpm stripe:setup\`.`);
  }
  cache.set(plan, price.id);
  return price.id;
}
