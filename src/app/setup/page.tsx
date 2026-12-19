import type { Metadata } from "next";

import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Setup required" };

const STEPS = [
  {
    title: "Create a Supabase project",
    body: "Sign in at supabase.com, create a project, then open Project Settings > API Keys.",
  },
  {
    title: "Add your keys",
    body: "Copy .env.example to .env.local and fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
  },
  {
    title: "Create the database tables",
    body: "Run the SQL in supabase/migrations (pnpm supabase db push, or paste it into the SQL editor).",
  },
  { title: "Restart the dev server", body: "Stop pnpm dev and start it again so the new variables load." },
];

/** Shown by the proxy when Supabase environment variables are missing. */
export default function SetupPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-sidebar px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold tracking-tight">Connect Supabase to continue</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Nexora stores accounts and data in Supabase. The connection details are missing from this environment.
        </p>
        <ol className="mt-6 space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {i + 1}
              </span>
              <div>
                <p className="text-sm font-medium">{s.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-xs text-muted-foreground">Full instructions are in README.md.</p>
      </div>
    </div>
  );
}
