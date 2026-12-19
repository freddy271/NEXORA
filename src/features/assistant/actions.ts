"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, fromDbError, ok, type ActionResult } from "../shared/action-result";
import { getModuleContext } from "../shared/context";
import { idSchema } from "../shared/validation";

/** Delete one of the user's own conversations and its messages. Allowed on every plan. */
export async function deleteConversation(id: string): Promise<ActionResult<null>> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return fail("Invalid conversation.");
  const ctx = await getModuleContext();
  const { error, count } = await ctx.supabase
    .from("ai_conversations")
    .delete({ count: "exact" })
    .eq("id", parsed.data)
    .eq("workspace_id", ctx.workspaceId)
    .eq("user_id", ctx.userId);
  if (error) return fromDbError(error, "conversation");
  if (!count) return fail("This conversation was not found.");
  revalidatePath("/assistant");
  return ok(null);
}

const titleSchema = z.string().trim().min(1, { error: "Enter a title" }).max(200, { error: "Must be 200 characters or fewer" });

export async function renameConversation(id: string, title: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  const parsedTitle = titleSchema.safeParse(title);
  if (!parsedId.success) return fail("Invalid conversation.");
  if (!parsedTitle.success) return fail(parsedTitle.error.issues[0]!.message);
  const ctx = await getModuleContext();
  const { error, count } = await ctx.supabase
    .from("ai_conversations")
    .update({ title: parsedTitle.data }, { count: "exact" })
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .eq("user_id", ctx.userId);
  if (error) return fromDbError(error, "conversation");
  if (!count) return fail("This conversation was not found.");
  revalidatePath("/assistant");
  return ok(null);
}
