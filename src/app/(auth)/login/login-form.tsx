"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";

import { FormMessage } from "@/components/auth/form-message";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { signIn } from "@/lib/actions/auth";
import { initialFormState } from "@/lib/actions/types";
import type { OAuthProvider } from "@/lib/validation/auth";

const URL_ERRORS: Record<string, string> = {
  auth_callback_failed: "That sign-in link is invalid or has expired. Please try again.",
  oauth_failed: "Could not start sign-in with that provider. Please try again.",
  unsupported_provider: "That sign-in provider is not supported.",
  link_expired: "That link has expired. Request a new one.",
};

export function LoginForm({ providers }: { providers: OAuthProvider[] }) {
  const params = useSearchParams();
  const next = params.get("next") ?? undefined;
  const urlError = URL_ERRORS[params.get("error") ?? ""];
  const [state, action] = useActionState(signIn, initialFormState);
  const shown = state.status === "idle" && urlError ? { status: "error" as const, message: urlError } : state;

  return (
    <div className="space-y-4">
      <OAuthButtons providers={providers} next={next} />
      <form action={action} className="space-y-4" noValidate>
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <FormMessage state={shown} />
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
          errors={state.fieldErrors?.email}
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          errors={state.fieldErrors?.password}
          labelAside={
            <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground">
              Forgot password?
            </Link>
          }
        />
        <SubmitButton className="h-9 w-full" pendingLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        New to Nexora?{" "}
        <Link href="/signup" className="font-medium text-foreground underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
