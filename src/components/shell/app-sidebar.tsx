import Link from "next/link";

import { LogoMark } from "@/components/logo";
import { NavMain } from "@/components/shell/nav-main";
import { UserMenu, type MenuUser } from "@/components/shell/user-menu";
import { WorkspaceSwitcher, type SwitcherWorkspace } from "@/components/shell/workspace-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";

export function AppSidebar({
  user,
  workspaces,
  activeWorkspaceId,
}: {
  user: MenuUser;
  workspaces: SwitcherWorkspace[];
  activeWorkspaceId: string;
}) {
  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader className="gap-3">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 px-2 pt-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
          aria-label="Nexora home"
        >
          <LogoMark className="size-6" />
          <span className="text-sm font-semibold tracking-tight group-data-[collapsible=icon]:hidden">Nexora</span>
        </Link>
        <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
      </SidebarHeader>
      <SidebarContent className="gap-0">
        <NavMain />
      </SidebarContent>
      <SidebarFooter>
        <UserMenu user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
