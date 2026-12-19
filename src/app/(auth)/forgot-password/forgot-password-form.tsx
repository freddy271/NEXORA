"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormMessage } from "@/components/auth/form-message";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { requestPasswordReset } from "@/lib/actions/auth";
import { initialFormState } from "@/lib/actions/types";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, initialFormState);
  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4" noValidate>
        <FormMessage state={state} />
        <FormField id="email" label="Email" type="email" autoComplete="email" placeholder="you@company.com" required errors={state.fieldErrors?.email} />
        <SubmitButton className="h-9 w-full" pendingLabel="Sending…">
          Send reset link
        </SubmitButton>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
