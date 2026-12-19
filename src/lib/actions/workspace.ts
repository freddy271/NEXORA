"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canManageWorkspace } from "@/lib/workspace/roles";
import { getCurrentWorkspace, listMyWorkspaces, WORKSPACE_COOKIE } from "@/lib/workspace/server";
import {
  createWorkspaceSchema,
  profileSchema,
  renameWorkspaceSchema,
  switchWorkspaceSchema,
} from "@/lib/validation/workspace";

import type { FormState } from "./types";

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

function invalid(error: z.ZodError): FormState {
  return {
    status: "error",
    message: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as FormState["fieldErrors"],
  };
}

export async function createWorkspace(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = createWorkspaceSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_workspace", { p_name: parsed.data.name });
  if (error || !data) {
    const message =
      error?.code === "54000"
        ? "You have reached the maximum number of workspaces."
        : "Could not create the workspace. Please try again.";
    return { status: "error", message };
  }

  (await cookies()).set(WORKSPACE_COOKIE, data.id, COOKIE_OPTIONS);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function switchWorkspace(formData: FormData): Promise<void> {
  const parsed = switchWorkspaceSchema.safeParse({ workspaceId: formData.get("workspaceId") });
  if (!parsed.success) return;

  // Only switch to a workspace the user actually belongs to.
  const memberships = await listMyWorkspaces();
  if (!memberships.some((m) => m.workspace.id === parsed.data.workspaceId)) return;

  (await cookies()).set(WORKSPACE_COOKIE, parsed.data.workspaceId, COOKIE_OPTIONS);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function renameWorkspace(_prev: FormState, formData: FormData): Promise<FormState> {
  const { workspace, role } = await getCurrentWorkspace();
  if (!canManageWorkspace(role)) {
    return { status: "error", message: "Only owners and admins can rename the workspace." };
  }
  const parsed = renameWorkspaceSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .update({ name: parsed.data.name })
    .eq("id", workspace.id)
    .select("id")
    .maybeSingle();

  if (error || !data) return { status: "error", message: "Could not save the workspace name." };

  revalidatePath("/", "layout");
  return { status: "success", message: "Workspace name saved." };
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse({ fullName: formData.get("fullName") });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", user.id);

  if (error) return { status: "error", message: "Could not save your profile." };

  revalidatePath("/", "layout");
  return { status: "success", message: "Profile saved." };
}
