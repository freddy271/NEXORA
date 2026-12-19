import { CheckSquare, FolderKanban, Users } from "lucide-react";
import Link from "next/link";

/** First-run guide shown while the workspace has no data. */
export function DashboardWelcome() {
  const steps = [
    { href: "/projects", icon: FolderKanban, title: "Create a project", text: "Group work for a client or initiative." },
    { href: "/tasks", icon: CheckSquare, title: "Add your first tasks", text: "Set priorities, due dates and owners." },
    { href: "/crm", icon: Users, title: "Add contacts and deals", text: "Track customers and your sales pipeline." },
  ];
  return (
    <div className="rounded-xl border bg-card p-5">
      <h2 className="text-sm font-semibold">Get started</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Your dashboard fills in as you work. Everything you add in one module shows up across the others.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {steps.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="flex items-start gap-3 rounded-lg border p-3 transition-colors hover:border-foreground/20 hover:bg-muted/40"
          >
            <s.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>
              <span className="block text-sm font-medium">{s.title}</span>
              <span className="block text-xs text-muted-foreground">{s.text}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
