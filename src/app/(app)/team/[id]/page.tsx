import { differenceInMonths, parseISO } from "date-fns";
import { ArrowLeft, Briefcase, CalendarDays, Mail, MapPin, Network, Phone, StickyNote, UserRound, UserRoundCheck } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PlanGate } from "@/components/billing/plan-gate";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { findNavItem } from "@/config/navigation";
import { DetailItem, DetailList, Section, Stat } from "@/features/shared/components/detail";
import { EmptyState } from "@/features/shared/components/empty-state";
import { memberName } from "@/features/shared/components/member-avatar";
import { OptionBadge } from "@/features/shared/components/option-badge";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { formatDate, fullName } from "@/features/shared/format";
import { getLookups } from "@/features/shared/lookups";
import { idSchema } from "@/features/shared/validation";
import { EmployeeActions } from "@/features/team/components/employee-actions";
import { EmployeeAvatar } from "@/features/team/components/team-view";
import { TimeOffList } from "@/features/team/components/time-off-list";
import { allowanceUsed, outOn, todayIso } from "@/features/team/days";
import { EMPLOYEE_STATUS, EMPLOYMENT_TYPE } from "@/features/team/options";
import { getEmployee, listDepartments, listEmployees, listTimeOff } from "@/features/team/queries";
import { TasksView } from "@/features/tasks/components/tasks-view";
import { listTasks } from "@/features/tasks/queries";
import { canManageWorkspace, ROLE_LABELS, type WorkspaceRole } from "@/lib/workspace/roles";

const item = findNavItem("/team");

export const metadata: Metadata = { title: "Employee" };

export default function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlanGate feature="team" page={{ title: item.title, description: item.description }}>
        <EmployeeContent params={params} />
      </PlanGate>
    </Suspense>
  );
}

function tenure(start: string | null): string | null {
  if (!start) return null;
  const months = differenceInMonths(new Date(), parseISO(start));
  if (months < 0) return "Starts " + formatDate(start);
  if (months < 1) return "Less than a month";
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} yr` : null, m ? `${m} mo` : null].filter(Boolean).join(" ");
}

async function EmployeeContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  const ctx = await getModuleContext();
  const employee = await getEmployee(ctx, id);
  if (!employee) notFound();

  const [employees, departments, timeOff, lookups, tasks] = await Promise.all([
    listEmployees(ctx),
    listDepartments(ctx),
    listTimeOff(ctx, { employeeId: id, limit: 500 }),
    getLookups(ctx),
    employee.user_id ? listTasks(ctx, { assigneeId: employee.user_id, limit: 300 }) : Promise.resolve([]),
  ]);

  const isAdmin = canManageWorkspace(ctx.role);
  const name = fullName(employee.first_name, employee.last_name);
  const manager = employee.manager_id ? employees.find((e) => e.id === employee.manager_id) : undefined;
  const department = employee.department_id ? departments.find((d) => d.id === employee.department_id) : undefined;
  const reports = employees.filter((e) => e.manager_id === employee.id && e.status !== "former");
  const member = employee.user_id ? lookups.members.find((m) => m.user_id === employee.user_id) : undefined;
  const year = new Date().getFullYear();
  const used = allowanceUsed(timeOff, year);
  const remaining = Math.max(0, employee.time_off_allowance - used);
  const pending = timeOff.filter((r) => r.status === "pending");
  const outNow = outOn(timeOff, todayIso())[0];
  const openTasks = tasks.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const isSelf = employee.user_id === ctx.userId;

  return (
    <PageContainer className="max-w-7xl">
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit text-muted-foreground">
          <Link href="/team">
            <ArrowLeft /> Team
          </Link>
        </Button>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <EmployeeAvatar employee={employee} className="size-12 text-base" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight">{name}</h1>
              {outNow && employee.status === "active" ? (
                <OptionBadge option={{ label: "Out today", tone: "amber" }} />
              ) : (
                <OptionBadge option={EMPLOYEE_STATUS.get(employee.status)} />
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {[employee.job_title, department?.name].filter(Boolean).join(" · ") || "No job title"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <EmployeeActions
              employee={employee}
              employees={employees}
              departments={departments}
              members={lookups.members}
              isAdmin={isAdmin}
              canRequest={isAdmin || (canWrite(ctx.role) && isSelf)}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={`Time off left in ${year}`} value={`${remaining} days`} hint={`${used} of ${employee.time_off_allowance} used`} />
        <Stat label="Pending requests" value={pending.length} hint={pending.length ? "Waiting for review" : "Nothing to review"} />
        <Stat
          label="Open tasks"
          value={employee.user_id ? openTasks.length : "—"}
          hint={employee.user_id ? "Assigned in Nexora" : "Link an account to see tasks"}
        />
        <Stat label="Tenure" value={tenure(employee.start_date) ?? "—"} hint={employee.start_date ? `Since ${formatDate(employee.start_date)}` : "No start date"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="flex flex-col gap-6">
          <DetailList>
            <DetailItem icon={Mail} label="Email">
              {employee.email ? (
                <a href={`mailto:${employee.email}`} className="hover:underline">
                  {employee.email}
                </a>
              ) : null}
            </DetailItem>
            <DetailItem icon={Phone} label="Phone">
              {employee.phone ? (
                <a href={`tel:${employee.phone}`} className="hover:underline">
                  {employee.phone}
                </a>
              ) : null}
            </DetailItem>
            <DetailItem icon={Network} label="Department">
              {department?.name}
            </DetailItem>
            <DetailItem icon={UserRound} label="Reports to">
              {manager ? (
                <Link href={`/team/${manager.id}`} className="hover:underline">
                  {fullName(manager.first_name, manager.last_name)}
                </Link>
              ) : null}
            </DetailItem>
            <DetailItem icon={Briefcase} label="Employment">
              {EMPLOYMENT_TYPE.get(employee.employment_type)?.label}
            </DetailItem>
            <DetailItem icon={MapPin} label="Work location">
              {employee.location}
            </DetailItem>
            <DetailItem icon={CalendarDays} label="Dates">
              {employee.start_date || employee.end_date
                ? `${formatDate(employee.start_date)} – ${employee.end_date ? formatDate(employee.end_date) : "present"}`
                : null}
            </DetailItem>
            <DetailItem icon={UserRoundCheck} label="Nexora account">
              {member ? `${memberName(member)} · ${ROLE_LABELS[member.role as WorkspaceRole] ?? member.role}` : null}
            </DetailItem>
            {employee.notes ? (
              <DetailItem icon={StickyNote} label="Notes">
                <span className="whitespace-pre-wrap">{employee.notes}</span>
              </DetailItem>
            ) : null}
          </DetailList>
          {reports.length ? (
            <Section title="Direct reports" count={reports.length}>
              <ul className="divide-y rounded-xl border bg-card">
                {reports.map((r) => (
                  <li key={r.id}>
                    <Link href={`/team/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted/40">
                      <EmployeeAvatar employee={r} className="size-7" />
                      <span className="min-w-0 flex-1 truncate font-medium">{fullName(r.first_name, r.last_name)}</span>
                      <span className="truncate text-xs text-muted-foreground">{r.job_title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </aside>

        <div className="flex min-w-0 flex-col gap-8">
          <Section title="Time off" count={timeOff.length}>
            {timeOff.length ? (
              <TimeOffList
                requests={timeOff}
                employees={new Map([[employee.id, employee]])}
                isAdmin={isAdmin}
                currentUserId={ctx.userId}
                showPerson={false}
              />
            ) : (
              <EmptyState icon={CalendarDays} compact title="No time off yet" description="Requests and recorded leave show here." />
            )}
          </Section>
          {employee.user_id ? (
            <Section title="Tasks" count={openTasks.length}>
              <TasksView
                embedded
                tasks={tasks}
                lookups={lookups}
                canEdit={canWrite(ctx.role)}
                currentUserId={ctx.userId}
                defaults={{ assignee_id: employee.user_id }}
              />
            </Section>
          ) : null}
        </div>
      </div>
    </PageContainer>
  );
}
