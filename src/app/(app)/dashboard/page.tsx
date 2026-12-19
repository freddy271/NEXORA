import { ArrowUpRight, CircleCheck, Circle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shell/app-shell-skeleton";

import { PageContainer, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NAV_ITEMS } from "@/config/navigation";
import { ROLE_LABELS } from "@/lib/workspace/roles";
import { getCurrentWorkspace } from "@/lib/workspace/server";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const { workspace, role, user } = await getCurrentWorkspace();
  const firstName = user.fullName?.split(" ")[0];
  const modules = NAV_ITEMS.filter((i) => i.href !== "/dashboard" && i.href !== "/settings");

  const steps = [
    { done: true, title: "Create your workspace", body: `${workspace.name} is ready.` },
    {
      done: Boolean(user.fullName),
      title: "Add your name",
      body: "So teammates know who did what.",
      href: "/settings#profile",
    },
  ];
  const completed = steps.filter((s) => s.done).length;

  return (
    <PageContainer>
      <PageHeader
        title={firstName ? `Welcome, ${firstName}` : "Welcome"}
        description={`Here is what's happening in ${workspace.name}.`}
        actions={<Badge variant="outline" className="font-normal">{ROLE_LABELS[role]}</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Get started</CardTitle>
            <CardDescription>
              {completed} of {steps.length} done
            </CardDescription>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${(completed / steps.length) * 100}%` }}
              />
            </div>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {steps.map((s) => {
                const content = (
                  <>
                    {s.done ? (
                      <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />
                    ) : (
                      <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={s.done ? "text-sm text-muted-foreground line-through" : "text-sm font-medium"}>{s.title}</p>
                      <p className="text-xs text-muted-foreground">{s.body}</p>
                    </div>
                    {s.href && !s.done ? <ArrowUpRight className="size-4 text-muted-foreground" /> : null}
                  </>
                );
                return (
                  <li key={s.title}>
                    {s.href && !s.done ? (
                      <Link href={s.href} className="-mx-2 flex items-start gap-3 rounded-md px-2 py-3 transition-colors hover:bg-muted/60">
                        {content}
                      </Link>
                    ) : (
                      <div className="flex items-start gap-3 py-3">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Business overview</CardTitle>
            <CardDescription>Revenue, expenses and activity</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <p className="text-sm font-medium">No data yet</p>
            <p className="mt-1 max-w-56 text-xs text-muted-foreground">
              Figures appear here once you start recording transactions and projects.
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">Modules</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className="group flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/30 hover:bg-accent/40"
            >
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background">
                <m.icon className="size-4 text-primary" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{m.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{m.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </PageContainer>
  );
}
