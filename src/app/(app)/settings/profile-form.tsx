"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { initialFormState } from "@/lib/actions/types";
import { updateProfile } from "@/lib/actions/workspace";

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const [state, action] = useActionState(updateProfile, initialFormState);

  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    else if (state.status === "error" && !state.fieldErrors) toast.error(state.message);
  }, [state]);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2" noValidate>
      <FormField id="fullName" label="Full name" defaultValue={fullName} autoComplete="name" required errors={state.fieldErrors?.fullName} />
      <FormField id="email" label="Email" value={email} readOnly disabled hint="Your sign-in email." />
      <div className="sm:col-span-2">
        <SubmitButton size="sm" pendingLabel="Saving…">Save profile</SubmitButton>
      </div>
    </form>
  );
}
