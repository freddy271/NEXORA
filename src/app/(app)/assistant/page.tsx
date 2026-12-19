import type { Metadata } from "next";
import { Suspense } from "react";

import { PlanGate } from "@/components/billing/plan-gate";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { findNavItem } from "@/config/navigation";
import { AssistantView } from "@/features/assistant/components/assistant-view";
import { countRequestsThisMonth, getConversation, getMessages, listConversations } from "@/features/assistant/queries";
import { activeProvider, getProvider } from "@/features/assistant/providers";
import { toolLabel } from "@/features/assistant/tools";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getCurrentBilling } from "@/lib/billing/server";
import { idSchema } from "@/features/shared/validation";

const item = findNavItem("/assistant");

export const metadata: Metadata = { title: item.title };

type SearchParams = Promise<{ c?: string | string[] }>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlanGate feature="aiAssistant" page={{ title: item.title, description: item.description }}>
        <AssistantContent searchParams={searchParams} />
      </PlanGate>
    </Suspense>
  );
}

async function AssistantContent({ searchParams }: { searchParams: SearchParams }) {
  const [{ c }, ctx, billing] = await Promise.all([searchParams, getModuleContext(), getCurrentBilling()]);
  const requestedId = idSchema.safeParse(Array.isArray(c) ? c[0] : c);

  const [conversations, used, active] = await Promise.all([
    listConversations(ctx),
    countRequestsThisMonth(ctx),
    requestedId.success ? getConversation(ctx, requestedId.data) : Promise.resolve(null),
  ]);
  const stored = active ? getProvider(active.provider) : null;
  const messages = active && stored ? stored.toChatItems(await getMessages(ctx, active.id), toolLabel) : [];
  const current = activeProvider();
  // An old conversation can be read, but only continued if its AI service is still set up.
  const configured = active ? Boolean(stored?.isConfigured()) : Boolean(current);

  return (
    <AssistantView
      // Remount the chat when switching conversations so state never leaks between them.
      key={active?.id ?? "new"}
      conversations={conversations}
      activeId={active?.id ?? null}
      initialMessages={messages}
      missingConversation={requestedId.success && !active}
      configured={configured}
      providerMissing={Boolean(active) && !configured && Boolean(current)}
      canWrite={canWrite(ctx.role)}
      usage={{ used, limit: billing.entitlements.limits.aiRequestsPerMonth }}
      userName={billing.user.fullName}
    />
  );
}
