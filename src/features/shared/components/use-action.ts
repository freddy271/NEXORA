"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";

import type { ActionResult, FieldErrors } from "../action-result";

/**
 * Run a server action with pending state, field errors and toasts.
 * Returns the data on success, or `undefined` on failure.
 */
export function useAction<A extends unknown[], T>(
  action: (...args: A) => Promise<ActionResult<T>>,
  { success }: { success?: string | ((data: T) => string) } = {},
) {
  const [pending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const run = useCallback(
    (...args: A) =>
      new Promise<T | undefined>((resolve) => {
        startTransition(async () => {
          try {
            const result = await action(...args);
            if (result.ok) {
              setFieldErrors({});
              if (success) toast.success(typeof success === "function" ? success(result.data) : success);
              resolve(result.data);
            } else {
              setFieldErrors(result.fieldErrors ?? {});
              toast.error(result.error);
              resolve(undefined);
            }
          } catch (error) {
            console.error(error);
            toast.error("Something went wrong. Check your connection and try again.");
            resolve(undefined);
          }
        });
      }),
    [action, success],
  );

  return { run, pending, fieldErrors, setFieldErrors };
}
