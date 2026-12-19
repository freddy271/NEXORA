"use client";

import { FolderKanban, Plus, Search, SearchX } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { EmptyState } from "../../shared/components/empty-state";
import { PROJECT_STATUS, type ProjectStatus } from "../../shared/options";
import type { Lookups } from "../../shared/types";
import type { ProjectWithProgress } from "../progress";
import { ProjectCard } from "./project-card";
import { ProjectFormDialog } from "./project-form-dialog";

type Tab = "active" | "all" | ProjectStatus;

const OPEN_STATUSES: ProjectStatus[] = ["planning", "active", "on_hold"];

export function ProjectsView({
  projects,
  lookups,
  canEdit,
}: {
  projects: ProjectWithProgress[];
  lookups: Lookups;
  canEdit: boolean;
}) {
  const [tab, setTab] = useState<Tab>("active");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  const companies = useMemo(() => new Map(lookups.companies.map((c) => [c.id, c])), [lookups.companies]);
  const members = useMemo(() => new Map(lookups.members.map((m) => [m.user_id, m])), [lookups.members]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: projects.length, active: 0 };
    for (const p of projects) {
      c[p.status] = (c[p.status] ?? 0) + 1;
      if (OPEN_STATUSES.includes(p.status)) c.active! += 1;
    }
    return c;
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (tab === "active" && !OPEN_STATUSES.includes(p.status)) return false;
      if (tab !== "active" && tab !== "all" && p.status !== tab) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.description ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, tab, search]);

  const tabs: { value: Tab; label: string }[] = [
    { value: "active", label: "Open" },
    ...PROJECT_STATUS.options.filter((o) => o.value !== "planning" && o.value !== "active").map((o) => ({ value: o.value, label: o.label })),
    { value: "all", label: "All" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border p-0.5" role="tablist" aria-label="Filter projects">
          {tabs.map((t) => (
            <button
              key={t.value}
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                tab === t.value && "bg-muted text-foreground",
              )}
            >
              {t.label}
              <span className="text-xs tabular-nums opacity-70">{counts[t.value] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full sm:ml-auto sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects"
            aria-label="Search projects"
            className="pl-8"
          />
        </div>
        {canEdit ? (
          <Button onClick={() => setFormOpen(true)}>
            <Plus /> New project
          </Button>
        ) : null}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={
            canEdit
              ? "Projects group tasks, deadlines and client work so you can track progress in one place."
              : "Projects created by your team will appear here."
          }
          action={
            canEdit ? (
              <Button size="sm" onClick={() => setFormOpen(true)}>
                <Plus /> New project
              </Button>
            ) : null
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={SearchX} compact title="No matching projects" description="Try another filter or search term." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              company={p.company_id ? companies.get(p.company_id) : undefined}
              owner={p.owner_id ? members.get(p.owner_id) : undefined}
            />
          ))}
        </div>
      )}

      <ProjectFormDialog open={formOpen} onOpenChange={setFormOpen} lookups={lookups} />
    </div>
  );
}
