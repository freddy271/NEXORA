import type { Metadata } from "next";
import Link from "next/link";

import { PlanGrid } from "@/components/billing/plan-grid";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Simple monthly plans for freelancers, small businesses and growing companies.",
};

const FAQ = [
  {
    q: "Is billing per user or per workspace?",
    a: "Per workspace. One subscription covers everyone in the workspace, up to the plan's member limit.",
  },
  {
    q: "Can I change plans later?",
    a: "Yes. Upgrades apply right away and are prorated. Downgrades leave a credit for the rest of the month.",
  },
  {
    q: "What happens if I cancel?",
    a: "You keep paid features until the end of the billing period, then the workspace moves to Free. Your data stays.",
  },
];

/** Public pricing page. Plan buttons lead to sign-up or, when signed in, to billing settings. */
export default function PricingPage() {
  return (
    <div className="min-h-svh">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <Logo />
          </Link>
          <nav className="flex items-center gap-2">
            <Button variant="ghost" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/signup">Get started</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            One workspace for your whole business
          </h1>
          <p className="mt-3 text-base text-pretty text-muted-foreground">
            Start free. Upgrade when you need CRM, invoicing, inventory or the AI assistant. Cancel anytime.
          </p>
        </div>

        <div className="mt-12">
          <PlanGrid
            renderAction={(plan) => (
              <Button variant={plan.highlighted ? "default" : "outline"} className="w-full" asChild>
                <Link href={plan.id === "free" ? "/signup" : `/settings/billing?plan=${plan.id}`}>
                  {plan.id === "free" ? "Start for free" : `Choose ${plan.name}`}
                </Link>
              </Button>
            )}
          />
          <p className="mt-4 text-center text-xs text-muted-foreground">Prices in USD, billed monthly. Taxes may apply.</p>
        </div>

        <section className="mx-auto mt-20 max-w-2xl">
          <h2 className="text-lg font-semibold tracking-tight">Questions</h2>
          <dl className="mt-4 divide-y rounded-xl border">
            {FAQ.map(({ q, a }) => (
              <div key={q} className="px-5 py-4">
                <dt className="text-sm font-medium">{q}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  );
}
