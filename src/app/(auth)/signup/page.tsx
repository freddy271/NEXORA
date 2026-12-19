import type { Metadata } from "next";

import { SignupForm } from "./signup-form";
import { getEnabledOAuthProviders } from "@/lib/auth-providers";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-sm text-muted-foreground">Start free. No credit card required.</p>
      </div>
      <SignupForm providers={getEnabledOAuthProviders()} />
    </div>
  );
}
