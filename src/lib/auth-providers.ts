import { OAUTH_PROVIDERS, type OAuthProvider } from "@/lib/validation/auth";

/**
 * OAuth providers to show on the sign-in pages. A provider only works once it
 * is enabled in Supabase (Authentication > Providers), so the buttons are
 * opt-in via NEXT_PUBLIC_AUTH_PROVIDERS, e.g. "google,github".
 */
export function getEnabledOAuthProviders(): OAuthProvider[] {
  const raw = process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "";
  const wanted = raw.split(",").map((p) => p.trim().toLowerCase());
  return OAUTH_PROVIDERS.filter((p) => wanted.includes(p));
}
