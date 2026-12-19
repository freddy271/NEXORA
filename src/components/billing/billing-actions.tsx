"use client";

import { Loader2 } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { PaidPlanId } from "@/lib/billing/plans";

async function redirectTo(endpoint: string, body: Record<string, unknown>) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!response.ok || !data.url) throw new Error(data.error ?? "Something went wrong. Please try again.");
  window.location.assign(data.url);
}

type ActionButtonProps = Omit<ComponentProps<typeof Button>, "onClick"> & { pendingLabel?: string };

function useRedirectAction(endpoint: string, body: Record<string, unknown>) {
  const [pending, setPending] = useState(false);
  const run = async () => {
    setPending(true);
    try {
      await redirectTo(endpoint, body);
      // Keep the spinner while the browser navigates to Stripe.
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
      setPending(false);
    }
  };
  return { pending, run };
}

/** Starts Checkout for new subscribers, or the portal's plan-change confirmation for existing ones. */
export function ChoosePlanButton({
  plan,
  children,
  pendingLabel = "Redirecting…",
  ...props
}: ActionButtonProps & { plan: PaidPlanId }) {
  const { pending, run } = useRedirectAction("/api/billing/checkout", { plan });
  return (
    <Button {...props} onClick={run} disabled={pending || props.disabled} aria-busy={pending}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {pending ? pendingLabel : children}
    </Button>
  );
}

/** Opens the Stripe customer portal; `flow="cancel"` jumps straight to cancellation. */
export function ManageBillingButton({
  flow,
  children,
  pendingLabel = "Opening…",
  ...props
}: ActionButtonProps & { flow?: "cancel" }) {
  const { pending, run } = useRedirectAction("/api/billing/portal", flow ? { flow } : {});
  return (
    <Button {...props} onClick={run} disabled={pending || props.disabled} aria-busy={pending}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {pending ? pendingLabel : children}
    </Button>
  );
}
