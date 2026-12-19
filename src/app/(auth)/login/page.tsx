import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "./login-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getEnabledOAuthProviders } from "@/lib/auth-providers";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
        <p className="text-sm text-muted-foreground">Sign in to your Nexora workspace.</p>
      </div>
      <Suspense fallback={<FormSkeleton />}>
        <LoginForm providers={getEnabledOAuthProviders()} />
      </Suspense>
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}
