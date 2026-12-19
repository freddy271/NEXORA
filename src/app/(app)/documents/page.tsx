import type { Metadata } from "next";

import { PageContainer, PageHeader } from "@/components/page-header";
import { DocumentsView } from "@/features/documents/components/documents-view";
import { getStorageUsage, listDocuments, listFolders } from "@/features/documents/queries";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getLookups } from "@/features/shared/lookups";
import { idSchema } from "@/features/shared/validation";
import { hasFeature } from "@/lib/billing/entitlements";
import { getCurrentBilling } from "@/lib/billing/server";

export const metadata: Metadata = { title: "Documents" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ folder?: string; q?: string }> }) {
  const [params, ctx, billing] = await Promise.all([searchParams, getModuleContext(), getCurrentBilling()]);
  const search = (params.q ?? "").trim().slice(0, 100);
  const folders = await listFolders(ctx);
  const requested = idSchema.safeParse(params.folder).success ? params.folder! : null;
  const folderId = requested && folders.some((f) => f.id === requested) ? requested : null;

  const [documents, usage, lookups] = await Promise.all([
    listDocuments(ctx, search ? { search } : { folderId }),
    getStorageUsage(ctx),
    getLookups(ctx),
  ]);

  // Titles for tasks that files are attached to (lookups don't include tasks).
  const taskIds = [...new Set(documents.map((d) => d.task_id).filter((id): id is string => Boolean(id)))];
  const { data: tasks } = taskIds.length
    ? await ctx.supabase.from("tasks").select("id, title").eq("workspace_id", ctx.workspaceId).in("id", taskIds)
    : { data: [] };

  return (
    <PageContainer className="max-w-7xl">
      <PageHeader title="Documents" description="Files, contracts and receipts, linked to the work they belong to." />
      <DocumentsView
        key={`${folderId ?? "root"}:${search}`}
        folders={folders}
        documents={documents}
        folderId={folderId}
        search={search}
        usage={usage}
        lookups={{ ...lookups, tasks: tasks ?? [] }}
        canEdit={canWrite(ctx.role)}
        hasCrm={hasFeature(billing.plan, "crm")}
      />
    </PageContainer>
  );
}
