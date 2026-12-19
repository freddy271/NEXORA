import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CreateWorkspaceForm } from "./create-workspace-form";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listMyWorkspaces } from "@/lib/workspace/server";

export const metadata: Metadata = { title: "Create a workspace" };

export default function OnboardingPage() {
  return (
    <div className="flex min-h-svh flex-col bg-sidebar">
      <header className="flex h-14 items-center px-6">
        <Logo />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
          <Suspense fallback={<OnboardingSkeleton />}>
            <Onboarding />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function Onboarding() {
  const user = await requireUser();
  const memberships = await listMyWorkspaces();
  const isFirst = memberships.length === 0;
  const firstName = user.fullName?.split(" ")[0];

  return (
    <div className="space-y-6">
      {!isFirst ? (
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Back to dashboard
        </Link>
      ) : null}
      <div className="space-y-1.5">
        <h1 className="text-xl font-semibold tracking-tight">
          {isFirst ? (firstName ? `Welcome, ${firstName}` : "Welcome to Nexora") : "Create another workspace"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isFirst
            ? "Create a workspace for your business. You can invite your team later."
            : "Each workspace keeps its own data, members and billing."}
        </p>
      </div>
      <CreateWorkspaceForm />
    </div>
  );
}

function OnboardingSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}
