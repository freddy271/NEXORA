"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { FormMessage } from "@/components/auth/form-message";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { signUp } from "@/lib/actions/auth";
import { initialFormState } from "@/lib/actions/types";
import type { OAuthProvider } from "@/lib/validation/auth";

export function SignupForm({ providers }: { providers: OAuthProvider[] }) {
  const [state, action] = useActionState(signUp, initialFormState);

  if (state.status === "success") {
    return (
      <div className="rounded-xl border bg-card p-6 text-center">
        <span className="mx-auto mb-4 inline-flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-5" />
        </span>
        <h2 className="font-medium">Check your email</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">{state.message}</p>
        <Link href="/login" className="mt-5 inline-block text-sm font-medium underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <OAuthButtons providers={providers} next="/onboarding" />
      <form action={action} className="space-y-4" noValidate>
        <FormMessage state={state} />
        <FormField id="fullName" label="Full name" autoComplete="name" placeholder="Jane Cooper" required errors={state.fieldErrors?.fullName} />
        <FormField id="email" label="Work email" type="email" autoComplete="email" placeholder="you@company.com" required errors={state.fieldErrors?.email} />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 8 characters, with a letter and a number."
          errors={state.fieldErrors?.password}
        />
        <SubmitButton className="h-9 w-full" pendingLabel="Creating account…">
          Create account
        </SubmitButton>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
