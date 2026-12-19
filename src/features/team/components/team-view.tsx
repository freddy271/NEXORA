"use client";

import {
  CalendarOff,
  LockKeyhole,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  Search,
  SearchX,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_LABELS, WORKSPACE_ROLES, type WorkspaceRole } from "@/lib/workspace/roles";
import { cn } from "@/lib/utils";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { Section, Stat } from "../../shared/components/detail";
import { EmptyState } from "../../shared/components/empty-state";
import { MemberAvatar, memberName } from "../../shared/components/member-avatar";
import { OptionBadge } from "../../shared/components/option-badge";
import { OptionSelect } from "../../shared/components/option-select";
import { fullName, initials } from "../../shared/format";
import type { Member } from "../../shared/types";
import { changeMemberRole, deleteDepartment, deleteEmployee, removeMember } from "../actions";
import { outOn, todayIso } from "../days";
import { EMPLOYEE_STATUS, EMPLOYMENT_TYPE } from "../options";
import type { Department, Employee, TimeOffRequest } from "../types";
import { DepartmentDialog } from "./department-dialog";
import { EmployeeFormDialog, type EmployeeDefaults } from "./employee-form-dialog";
import { TimeOffDialog } from "./time-off-dialog";
import { formatRange, TimeOffList } from "./time-off-list";

export type TeamTab = "people" | "time-off" | "departments" | "members";

function PlanLocked() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-14 text-center">
      <span className="flex size-10 items-center justify-center rounded-lg border bg-muted/50 text-muted-foreground">
        <LockKeyhole className="size-5" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium">Available on Pro and above</p>
        <p className="mx-auto max-w-sm text-sm text-muted-foreground">
          Keep an employee directory, organize departments and manage time off. Member roles stay available on every plan.
        </p>
      </div>
      <Button size="sm" variant="outline" asChild>
        <Link href="/settings/billing">Compare plans</Link>
      </Button>
    </div>
  );
}

export function EmployeeAvatar({ employee, className }: { employee: Pick<Employee, "first_name" | "last_name">; className?: string }) {
  return (
    <Avatar className={cn("size-8", className)}>
      <AvatarFallback className="text-[11px] font-medium">{initials(fullName(employee.first_name, employee.last_name))}</AvatarFallback>
    </Avatar>
  );
}

export function TeamView({
  initialTab,
  employees,
  departments,
  timeOff,
  members,
  currentUserId,
  role,
  hasTeam,
}: {
  initialTab: TeamTab;
  employees: Employee[];
  departments: Department[];
  timeOff: TimeOffRequest[];
  members: Member[];
  currentUserId: string;
  role: WorkspaceRole;
  hasTeam: boolean;
}) {
  const router = useRouter();
  const isAdmin = role === "owner" || role === "admin";
  const canWrite = role !== "viewer";
  const [tab, setTab] = useState<TeamTab>(initialTab);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState<string | null>(null);
  const [showFormer, setShowFormer] = useState(false);
  const [employeeDialog, setEmployeeDialog] = useState<{ open: boolean; item: Employee | null; defaults?: EmployeeDefaults }>({
    open: false,
    item: null,
  });
  const [departmentDialog, setDepartmentDialog] = useState<{ open: boolean; item: Department | null }>({ open: false, item: null });
  const [timeOffOpen, setTimeOffOpen] = useState(false);
  const [deleting, setDeleting] = useState<
    { kind: "employee"; item: Employee } | { kind: "department"; item: Department } | { kind: "member"; item: Member } | null
  >(null);

  const today = todayIso();
  const employeeMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const departmentMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const memberMap = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const byUser = useMemo(() => new Map(employees.filter((e) => e.user_id).map((e) => [e.user_id!, e])), [employees]);
  const me = byUser.get(currentUserId) ?? null;

  const outToday = useMemo(() => new Map(outOn(timeOff, today).map((r) => [r.employee_id, r])), [timeOff, today]);
  const pending = timeOff.filter((r) => r.status === "pending");
  const upcoming = timeOff
    .filter((r) => r.status === "approved" && r.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .slice(0, 12);
  const visibleTimeOff = isAdmin ? timeOff : timeOff.filter((r) => r.status !== "cancelled");

  const headcount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of employees) if (e.department_id && e.status !== "former") counts.set(e.department_id, (counts.get(e.department_id) ?? 0) + 1);
    return counts;
  }, [employees]);

  const q = search.trim().toLowerCase();
  const filteredEmployees = useMemo(
    () =>
      employees.filter((e) => {
        if (!showFormer && e.status === "former") return false;
        if (department && e.department_id !== department) return false;
        if (!q) return true;
        return [fullName(e.first_name, e.last_name), e.email, e.job_title, e.location]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q));
      }),
    [employees, showFormer, department, q],
  );
  const activeCount = employees.filter((e) => e.status !== "former").length;

  function changeTab(next: TeamTab) {
    setTab(next);
    setSearch("");
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  async function onRoleChange(m: Member, next: string | null) {
    if (!next || next === m.role) return;
    const result = await changeMemberRole(m.user_id, next as WorkspaceRole);
    if (!result.ok) return void toast.error(result.error);
    toast.success(`${memberName(m)} is now ${ROLE_LABELS[next as WorkspaceRole].toLowerCase()}`);
    router.refresh();
  }

  const tabs = [
    { value: "people" as const, label: "People", icon: Users, count: activeCount },
    { value: "time-off" as const, label: "Time off", icon: CalendarOff, count: pending.length || undefined },
    { value: "departments" as const, label: "Departments", icon: Network, count: departments.length },
    { value: "members" as const, label: "Members & roles", icon: ShieldCheck, count: members.length },
  ];

  const action =
    !hasTeam && tab !== "members" ? null : tab === "people" && isAdmin ? (
      <Button onClick={() => setEmployeeDialog({ open: true, item: null })}>
        <Plus /> Add employee
      </Button>
    ) : tab === "departments" && isAdmin ? (
      <Button onClick={() => setDepartmentDialog({ open: true, item: null })}>
        <Plus /> New department
      </Button>
    ) : tab === "time-off" && canWrite ? (
      <Button onClick={() => setTimeOffOpen(true)} disabled={!employees.length}>
        <Plus /> {isAdmin ? "Add time off" : "Request time off"}
      </Button>
    ) : null;

  return (
    <div className="flex flex-col gap-4">
      {hasTeam ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="People" value={activeCount} hint={`${employees.filter((e) => e.status === "active").length} active`} />
          <Stat label="Departments" value={departments.length} />
          <Stat label="Out today" value={outToday.size} hint={outToday.size ? "On approved time off" : "Everyone's in"} />
          <button
            type="button"
            onClick={() => changeTab("time-off")}
            className="rounded-xl text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&>div]:hover:bg-muted/40"
          >
            <Stat
              label="Pending requests"
              value={<span className={cn(pending.length && "text-amber-700 dark:text-amber-400")}>{pending.length}</span>}
              hint={isAdmin && pending.length ? "Waiting for your review" : "Time off to review"}
            />
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-x-auto rounded-lg border p-0.5" role="tablist" aria-label="Team sections">
          {tabs.map((t) => (
            <button
              key={t.value}
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => changeTab(t.value)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                tab === t.value && "bg-muted text-foreground",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
              {t.count !== undefined ? <span className="text-xs tabular-nums opacity-70">{t.count}</span> : null}
            </button>
          ))}
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {tab === "people" && hasTeam && departments.length ? (
            <OptionSelect
              className="w-40"
              nullable
              noneLabel="All departments"
              placeholder="All departments"
              value={department}
              onChange={setDepartment}
              options={departments.map((d) => ({ value: d.id, label: d.name }))}
            />
          ) : null}
          {tab === "people" && hasTeam ? (
            <div className="relative flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search people"
                aria-label="Search people"
                className="pl-8"
              />
            </div>
          ) : null}
          {action}
        </div>
      </div>

      {tab !== "members" && !hasTeam ? (
        <PlanLocked />
      ) : tab === "people" ? (
        <>
          {employees.some((e) => e.status === "former") ? (
            <div className="flex items-center gap-2 text-sm">
              <Checkbox id="show-former" checked={showFormer} onCheckedChange={(v) => setShowFormer(v === true)} />
              <Label htmlFor="show-former" className="font-normal">
                Show former employees
              </Label>
            </div>
          ) : null}
          {employees.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No employees yet"
              description={
                isAdmin
                  ? "Add the people who work for the business. Link teammates to their Nexora account to connect their tasks and time off."
                  : "An owner or admin can add the people who work for the business."
              }
              action={action}
            />
          ) : filteredEmployees.length === 0 ? (
            <EmptyState icon={SearchX} compact title="No matching people" description="Try a different search or department." />
          ) : (
            <div className="overflow-hidden rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Name</TableHead>
                    <TableHead className="hidden md:table-cell">Department</TableHead>
                    <TableHead className="hidden lg:table-cell">Reports to</TableHead>
                    <TableHead className="hidden sm:table-cell">Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEmployees.map((e) => {
                    const manager = e.manager_id ? employeeMap.get(e.manager_id) : undefined;
                    const out = outToday.get(e.id);
                    return (
                      <TableRow key={e.id} className="cursor-pointer" onClick={() => router.push(`/team/${e.id}`)}>
                        <TableCell className="pl-4">
                          <div className="flex items-center gap-3">
                            <EmployeeAvatar employee={e} />
                            <div className="min-w-0">
                              <Link
                                href={`/team/${e.id}`}
                                onClick={(ev) => ev.stopPropagation()}
                                className="flex items-center gap-1.5 truncate font-medium hover:underline"
                              >
                                {fullName(e.first_name, e.last_name)}
                                {e.user_id ? (
                                  <span className="rounded border px-1 text-[10px] font-normal text-muted-foreground" title="Has a Nexora account">
                                    {ROLE_LABELS[(memberMap.get(e.user_id)?.role as WorkspaceRole) ?? "member"]}
                                  </span>
                                ) : null}
                              </Link>
                              <span className="block truncate text-xs text-muted-foreground">{e.job_title ?? e.email ?? "—"}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground md:table-cell">
                          {(e.department_id && departmentMap.get(e.department_id)?.name) ?? "—"}
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground lg:table-cell">
                          {manager ? fullName(manager.first_name, manager.last_name) : "—"}
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground sm:table-cell">
                          {EMPLOYMENT_TYPE.get(e.employment_type)?.label}
                        </TableCell>
                        <TableCell>
                          {out && e.status === "active" ? (
                            <OptionBadge option={{ label: "Out today", tone: "amber" }} />
                          ) : (
                            <OptionBadge option={EMPLOYEE_STATUS.get(e.status)} />
                          )}
                        </TableCell>
                        <TableCell onClick={(ev) => ev.stopPropagation()}>
                          {isAdmin ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${e.first_name}`} className="text-muted-foreground">
                                  <MoreHorizontal />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => setEmployeeDialog({ open: true, item: e })}>
                                  <Pencil /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting({ kind: "employee", item: e })}>
                                  <Trash2 /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      ) : tab === "time-off" ? (
        employees.length === 0 ? (
          <EmptyState
            icon={CalendarOff}
            title="Add people first"
            description="Time off is tracked per employee. Add your team on the People tab."
          />
        ) : (
          <div className="flex flex-col gap-6">
            {!me && !isAdmin && canWrite ? (
              <p className="rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                Your account isn&apos;t linked to an employee record yet. Ask an owner or admin to link it so your requests show as yours.
              </p>
            ) : null}
            {pending.length ? (
              <Section title="Waiting for review" count={pending.length}>
                <TimeOffList requests={pending} employees={employeeMap} isAdmin={isAdmin} currentUserId={currentUserId} />
              </Section>
            ) : null}
            <Section title="Coming up" count={upcoming.length}>
              {upcoming.length ? (
                <ul className="divide-y rounded-xl border bg-card">
                  {upcoming.map((r) => {
                    const e = employeeMap.get(r.employee_id);
                    if (!e) return null;
                    const now = r.start_date <= today;
                    return (
                      <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <EmployeeAvatar employee={e} className="size-7" />
                        <Link href={`/team/${e.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                          {fullName(e.first_name, e.last_name)}
                        </Link>
                        <span className="text-muted-foreground">{formatRange(r.start_date, r.end_date)}</span>
                        {now ? <OptionBadge option={{ label: "Out now", tone: "amber" }} /> : null}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState icon={CalendarOff} compact title="Nobody is off" description="Approved time off from today onward shows here." />
              )}
            </Section>
            <Section title="All requests this year" count={visibleTimeOff.length}>
              {visibleTimeOff.length ? (
                <TimeOffList requests={visibleTimeOff} employees={employeeMap} isAdmin={isAdmin} currentUserId={currentUserId} />
              ) : (
                <EmptyState icon={CalendarOff} compact title="No time off yet" description="Requests and recorded leave show here." />
              )}
            </Section>
          </div>
        )
      ) : tab === "departments" ? (
        departments.length === 0 ? (
          <EmptyState
            icon={Network}
            title="No departments yet"
            description="Group people by team or function, like Sales, Operations or Warehouse."
            action={action}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {departments.map((d) => {
              const head = d.manager_id ? employeeMap.get(d.manager_id) : undefined;
              const people = employees.filter((e) => e.department_id === d.id && e.status !== "former");
              return (
                <div key={d.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{d.name}</p>
                      <p className="line-clamp-2 text-sm text-muted-foreground">{d.description ?? "No description"}</p>
                    </div>
                    {isAdmin ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${d.name}`} className="-mt-1 -mr-1 text-muted-foreground">
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setDepartmentDialog({ open: true, item: d })}>
                            <Pencil /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting({ kind: "department", item: d })}>
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 text-sm">
                    <div className="flex -space-x-1.5">
                      {people.slice(0, 5).map((e) => (
                        <EmployeeAvatar key={e.id} employee={e} className="size-6 ring-2 ring-card" />
                      ))}
                    </div>
                    <span className="text-muted-foreground tabular-nums">
                      {headcount.get(d.id) ?? 0} {(headcount.get(d.id) ?? 0) === 1 ? "person" : "people"}
                    </span>
                  </div>
                  <p className="border-t pt-3 text-xs text-muted-foreground">
                    Head:{" "}
                    {head ? (
                      <Link href={`/team/${head.id}`} className="text-foreground hover:underline">
                        {fullName(head.first_name, head.last_name)}
                      </Link>
                    ) : (
                      "Not set"
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="flex flex-col gap-3">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Member</TableHead>
                  <TableHead className="hidden sm:table-cell">Employee record</TableHead>
                  <TableHead className="w-40">Role</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => {
                  const linked = byUser.get(m.user_id);
                  const isMe = m.user_id === currentUserId;
                  const roleEditable = isAdmin && !isMe && (role === "owner" || m.role !== "owner");
                  return (
                    <TableRow key={m.user_id}>
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-3">
                          <MemberAvatar member={m} className="size-8" />
                          <span className="font-medium">
                            {memberName(m)}
                            {isMe ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span> : null}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {linked ? (
                          <Link href={`/team/${linked.id}`} className="text-sm hover:underline">
                            {linked.job_title ?? fullName(linked.first_name, linked.last_name)}
                          </Link>
                        ) : hasTeam && isAdmin ? (
                          <Button
                            variant="ghost"
                            size="xs"
                            className="-ml-2 text-muted-foreground"
                            onClick={() => {
                              const [first, ...rest] = (m.full_name ?? "").trim().split(/\s+/);
                              setEmployeeDialog({
                                open: true,
                                item: null,
                                defaults: { first_name: first ?? "", last_name: rest.join(" "), user_id: m.user_id },
                              });
                            }}
                          >
                            <UserPlus /> Add as employee
                          </Button>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {roleEditable ? (
                          <OptionSelect
                            size="sm"
                            value={m.role}
                            options={WORKSPACE_ROLES.filter((r) => role === "owner" || r !== "owner").map((r) => ({
                              value: r,
                              label: ROLE_LABELS[r],
                            }))}
                            onChange={(v) => onRoleChange(m, v)}
                          />
                        ) : (
                          <span className="text-sm text-muted-foreground">{ROLE_LABELS[m.role as WorkspaceRole] ?? m.role}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {roleEditable ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remove ${memberName(m)}`}
                            title="Remove from workspace"
                            className="text-muted-foreground"
                            onClick={() => setDeleting({ kind: "member", item: m })}
                          >
                            <UserMinus />
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground">
            Owners and admins manage the workspace and billing. Members can create and edit records. Viewers can only read.
            Inviting new members by email isn&apos;t available yet.
          </p>
        </div>
      )}

      <EmployeeFormDialog
        open={employeeDialog.open}
        onOpenChange={(open) => setEmployeeDialog((s) => ({ ...s, open }))}
        employee={employeeDialog.item}
        defaults={employeeDialog.defaults}
        employees={employees}
        departments={departments}
        members={members}
      />
      <DepartmentDialog
        open={departmentDialog.open}
        onOpenChange={(open) => setDepartmentDialog((s) => ({ ...s, open }))}
        department={departmentDialog.item}
        employees={employees}
      />
      <TimeOffDialog
        open={timeOffOpen}
        onOpenChange={setTimeOffOpen}
        employees={isAdmin ? employees : employees.filter((e) => e.id === me?.id || !me)}
        defaultEmployeeId={me?.id ?? null}
        isAdmin={isAdmin}
      />
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting?.kind === "member" ? "Remove member?" : `Delete ${deleting?.kind ?? "item"}?`}
        confirmLabel={deleting?.kind === "member" ? "Remove" : "Delete"}
        description={
          deleting?.kind === "employee" ? (
            <>
              <span className="font-medium text-foreground">{fullName(deleting.item.first_name, deleting.item.last_name)}</span> and
              their time off history will be permanently deleted. To keep the record, set their status to Former instead.
            </>
          ) : deleting?.kind === "department" ? (
            <>
              <span className="font-medium text-foreground">{deleting.item.name}</span> will be deleted. Its people are kept
              without a department.
            </>
          ) : deleting?.kind === "member" ? (
            <>
              <span className="font-medium text-foreground">{memberName(deleting.item)}</span> will lose access to this
              workspace. Their tasks and records stay; their employee record is unlinked.
            </>
          ) : null
        }
        onConfirm={async () => {
          if (!deleting) return;
          const result =
            deleting.kind === "employee"
              ? await deleteEmployee(deleting.item.id)
              : deleting.kind === "department"
                ? await deleteDepartment(deleting.item.id)
                : await removeMember(deleting.item.user_id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success(deleting.kind === "member" ? "Member removed" : `${deleting.kind === "employee" ? "Employee" : "Department"} deleted`);
          if (deleting.kind === "member") router.refresh();
        }}
      />
    </div>
  );
}
