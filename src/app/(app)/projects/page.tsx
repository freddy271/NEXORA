import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer, PageHeader } from "@/components/page-header";
import { ProjectsView } from "@/features/projects/components/projects-view";
import { listProjects } from "@/features/projects/queries";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getLookups } from "@/features/shared/lookups";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectsPageContent />
    </Suspense>
  );
}

async function ProjectsPageContent() {
  const ctx = await getModuleContext();
  const [projects, lookups] = await Promise.all([listProjects(ctx), getLookups(ctx)]);
  const active = projects.filter((p) => p.status === "active").length;

  return (
    <PageContainer className="max-w-7xl">
      <PageHeader
        title="Projects"
        description={projects.length ? `${active} active of ${projects.length} total` : "Track client work, deadlines and progress."}
      />
      <ProjectsView projects={projects} lookups={lookups} canEdit={canWrite(ctx.role)} />
    </PageContainer>
  );
}
