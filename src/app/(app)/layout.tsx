import { cookies } from "next/headers";
import { Suspense } from "react";

import { AppHeader } from "@/components/shell/app-header";
import { AppShellSkeleton } from "@/components/shell/app-shell-skeleton";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getCurrentWorkspace, listMyWorkspaces } from "@/lib/workspace/server";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}

/** Reads the session and workspace, so it renders at request time behind Suspense. */
async function AppShell({ children }: { children: React.ReactNode }) {
  const [current, memberships, cookieStore] = await Promise.all([
    getCurrentWorkspace(),
    listMyWorkspaces(),
    cookies(),
  ]);
  const sidebarOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <AppSidebar
        user={{ name: current.user.fullName, email: current.user.email, avatarUrl: current.user.avatarUrl }}
        workspaces={memberships.map((m) => ({ id: m.workspace.id, name: m.workspace.name, role: m.role }))}
        activeWorkspaceId={current.workspace.id}
      />
      <SidebarInset>
        <AppHeader workspaceName={current.workspace.name} />
        <div className="flex-1">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
