"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/auth/form-message";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { updatePassword } from "@/lib/actions/auth";
import { initialFormState } from "@/lib/actions/types";

export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, initialFormState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <FormField
        id="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        hint="At least 8 characters, with a letter and a number."
        errors={state.fieldErrors?.password}
      />
      <FormField id="confirmPassword" label="Confirm password" type="password" autoComplete="new-password" required errors={state.fieldErrors?.confirmPassword} />
      <SubmitButton className="h-9 w-full" pendingLabel="Saving…">
        Save password
      </SubmitButton>
    </form>
  );
}
