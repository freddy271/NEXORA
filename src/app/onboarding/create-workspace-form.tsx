"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/auth/form-message";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { initialFormState } from "@/lib/actions/types";
import { createWorkspace } from "@/lib/actions/workspace";

export function CreateWorkspaceForm() {
  const [state, action] = useActionState(createWorkspace, initialFormState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state.fieldErrors ? { status: "idle" } : state} />
      <FormField
        id="name"
        label="Workspace name"
        placeholder="Acme Inc."
        autoComplete="organization"
        autoFocus
        required
        maxLength={80}
        hint="Usually your company or team name."
        errors={state.fieldErrors?.name}
      />
      <SubmitButton className="h-9 w-full" pendingLabel="Creating workspace…">
        Create workspace
      </SubmitButton>
    </form>
  );
}
