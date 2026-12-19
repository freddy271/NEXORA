import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";

export type FieldErrors = Record<string, string[] | undefined>;

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail(error: string, fieldErrors?: FieldErrors): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

export function fromZodError(error: z.ZodError): ActionResult<never> {
  const flat = z.flattenError(error);
  return fail(flat.formErrors[0] ?? "Please check the highlighted fields.", flat.fieldErrors);
}

/** Map database errors to messages that are safe and useful to show users. */
export function fromDbError(error: PostgrestError, entity = "record"): ActionResult<never> {
  switch (error.code) {
    case "42501":
      return fail(`You don't have permission to change this ${entity}.`);
    case "23503":
      return fail(`A linked item no longer exists or belongs to another workspace.`);
    case "23505":
      return fail(`This ${entity} already exists.`);
    case "23514":
    case "22001":
    case "22P02":
      return fail(`Some values for this ${entity} are invalid.`);
    case "P0001":
      if (error.hint === "plan_limit") return fail(`${error.message}. Upgrade your plan in Settings > Billing.`);
      if (error.hint === "insufficient_stock") return fail(`${error.message}.`);
      console.error(`[db] ${entity}:`, error);
      return fail(`Something went wrong while saving the ${entity}. Please try again.`);
    case "PGRST116":
      return fail(`This ${entity} was not found.`);
    default:
      console.error(`[db] ${entity}:`, error);
      return fail(`Something went wrong while saving the ${entity}. Please try again.`);
  }
}
