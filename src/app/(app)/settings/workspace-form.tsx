"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { initialFormState } from "@/lib/actions/types";
import { renameWorkspace } from "@/lib/actions/workspace";

export function WorkspaceForm({ name, slug, canManage }: { name: string; slug: string; canManage: boolean }) {
  const [state, action] = useActionState(renameWorkspace, initialFormState);

  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    else if (state.status === "error" && !state.fieldErrors) toast.error(state.message);
  }, [state]);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2" noValidate>
      <FormField id="name" label="Workspace name" defaultValue={name} required disabled={!canManage} errors={state.fieldErrors?.name} />
      <FormField id="slug" label="Workspace ID" value={slug} readOnly disabled hint="Used in links and integrations." />
      {canManage ? (
        <div className="sm:col-span-2">
          <SubmitButton size="sm" pendingLabel="Saving…">Save workspace</SubmitButton>
        </div>
      ) : null}
    </form>
  );
}
