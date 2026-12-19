import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { FEATURES, PLAN_IDS, PLAN_LIST, PLANS, formatPrice, type Plan, type PlanId } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

function limitLabel(value: number | null, unit: string, unlimited = `Unlimited ${unit}`) {
  return value === null ? unlimited : `${value.toLocaleString("en-US")} ${unit}`;
}

/** Human-readable plan limits, shared by pricing and billing pages. */
export function planHighlights(plan: Plan): string[] {
  const { limits } = plan;
  return [
    limits.members === 1 ? "1 member" : limitLabel(limits.members, "members"),
    limitLabel(limits.projects, "projects"),
    `${limits.storageGb === 1000 ? "1 TB" : `${limits.storageGb} GB`} file storage`,
    limits.aiRequestsPerMonth === 0
      ? "Dashboard, tasks and finances"
      : limitLabel(limits.aiRequestsPerMonth, "AI requests / month", "Unlimited AI requests"),
  ];
}

/** Features a plan adds on top of the plan below it. */
function addedFeatures(plan: Plan) {
  const index = PLAN_IDS.indexOf(plan.id);
  const below = index > 0 ? PLANS[PLAN_IDS[index - 1]] : null;
  return plan.features.filter((f) => !below?.features.includes(f));
}

export function PlanGrid({
  currentPlan,
  renderAction,
}: {
  currentPlan?: PlanId;
  renderAction: (plan: Plan) => ReactNode;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {PLAN_LIST.map((plan) => {
        const isCurrent = plan.id === currentPlan;
        const index = PLAN_IDS.indexOf(plan.id);
        const added = addedFeatures(plan);
        return (
          <section
            key={plan.id}
            aria-labelledby={`plan-${plan.id}`}
            className={cn(
              "relative flex flex-col rounded-xl border bg-card p-5 shadow-xs transition-colors",
              plan.highlighted && !currentPlan && "border-primary/40 ring-1 ring-primary/20",
              isCurrent && "border-primary/60 ring-1 ring-primary/30",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id={`plan-${plan.id}`} className="text-sm font-semibold">
                {plan.name}
              </h3>
              {isCurrent ? (
                <Badge className="font-normal">Current plan</Badge>
              ) : plan.highlighted ? (
                <Badge variant="secondary" className="font-normal">
                  Most popular
                </Badge>
              ) : null}
            </div>
            <p className="mt-1 min-h-10 text-sm text-muted-foreground">{plan.tagline}</p>
            <p className="mt-4 flex items-baseline gap-1">
              <span className="text-3xl font-semibold tracking-tight tabular-nums">{formatPrice(plan.priceCents)}</span>
              <span className="text-sm text-muted-foreground">/ month</span>
            </p>
            <div className="mt-5">{renderAction(plan)}</div>
            <ul className="mt-6 space-y-2.5 border-t pt-5 text-sm">
              {planHighlights(plan).map((line) => (
                <PlanLine key={line}>{line}</PlanLine>
              ))}
              {index > 0 && added.length > 0 ? (
                <li className="pt-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {index > 1 ? `Everything in ${PLANS[PLAN_IDS[index - 1]].name}, plus` : "Plus"}
                </li>
              ) : null}
              {added.map((feature) => (
                <PlanLine key={feature}>{FEATURES[feature]}</PlanLine>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function PlanLine({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Check className="size-3" strokeWidth={3} />
      </span>
      <span>{children}</span>
    </li>
  );
}
