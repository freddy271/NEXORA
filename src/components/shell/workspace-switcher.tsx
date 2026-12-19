"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { switchWorkspace } from "@/lib/actions/workspace";
import { ROLE_LABELS, type WorkspaceRole } from "@/lib/workspace/roles";

export type SwitcherWorkspace = { id: string; name: string; role: WorkspaceRole };

function Initial({ name }: { name: string }) {
  return (
    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-xs group-data-[collapsible=icon]:size-8">
      {name.trim().charAt(0).toUpperCase() || "W"}
    </span>
  );
}

export function WorkspaceSwitcher({ workspaces, activeId }: { workspaces: SwitcherWorkspace[]; activeId: string }) {
  const { isMobile } = useSidebar();
  const [pending, startTransition] = useTransition();
  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];

  const select = (id: string) => {
    if (id === active.id) return;
    const fd = new FormData();
    fd.set("workspaceId", id);
    startTransition(() => switchWorkspace(fd));
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-busy={pending}
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Initial name={active.name} />
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold">{active.name}</span>
                <span className="truncate text-xs text-muted-foreground">{ROLE_LABELS[active.role]}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-60"
            align="start"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            <DropdownMenuLabel className="text-xs text-muted-foreground">Workspaces</DropdownMenuLabel>
            {workspaces.map((w) => (
              <DropdownMenuItem key={w.id} onSelect={() => select(w.id)} className="gap-2">
                <span className="inline-flex size-6 items-center justify-center rounded-md border text-xs font-medium">
                  {w.name.trim().charAt(0).toUpperCase()}
                </span>
                <span className="flex-1 truncate">{w.name}</span>
                {w.id === active.id ? <Check className="size-4 text-primary" /> : null}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="gap-2">
              <Link href="/onboarding">
                <span className="inline-flex size-6 items-center justify-center rounded-md border border-dashed">
                  <Plus className="size-3.5" />
                </span>
                Create workspace
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
