import { Check } from "lucide-react";

import { PageContainer, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import type { NavItem } from "@/config/navigation";

/**
 * Honest empty state for a module that is not built yet: says what it will
 * do, with no buttons that pretend to work.
 */
export function ModuleEmptyState({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <PageContainer>
      <PageHeader title={item.title} description={item.description} />
      <section className="relative overflow-hidden rounded-xl border bg-card">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--color-accent),transparent_60%)] opacity-70"
        />
        <div className="relative mx-auto flex max-w-lg flex-col items-center px-6 py-14 text-center sm:py-20">
          <span className="mb-5 inline-flex size-12 items-center justify-center rounded-xl border bg-background shadow-xs">
            <Icon className="size-5 text-primary" />
          </span>
          <Badge variant="secondary" className="mb-3 font-normal">
            In development
          </Badge>
          <h2 className="text-lg font-semibold tracking-tight">{item.title} is on its way</h2>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            This module will share data with the rest of your workspace. Here is what you will be able to do:
          </p>
          <ul className="mt-6 w-full space-y-2.5 text-left">
            {item.capabilities.map((c) => (
              <li key={c} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Check className="size-3" strokeWidth={3} />
                </span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </PageContainer>
  );
}
