import { getSiteUrl } from "@/lib/env";

/**
 * Absolute URL for Stripe redirects, built from NEXT_PUBLIC_SITE_URL so a
 * spoofed Host header can't steer customers to another domain.
 */
export function appUrl(path: string): string {
  return new URL(path, `${getSiteUrl()}/`).toString();
}
