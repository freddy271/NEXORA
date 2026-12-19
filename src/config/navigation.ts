import {
  BarChart3,
  Boxes,
  CircleCheckBig,
  FileText,
  FolderKanban,
  LayoutDashboard,
  type LucideIcon,
  Settings,
  Sparkles,
  UsersRound,
  Wallet,
  Handshake,
} from "lucide-react";

export type ModuleStatus = "available" | "in-development";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** One-line summary, shown in empty states and the dashboard. */
  description: string;
  /** What the module will let people do; shown while it is in development. */
  capabilities: string[];
  status: ModuleStatus;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAVIGATION: NavGroup[] = [
  {
    label: "Overview",
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        description: "Your business at a glance.",
        capabilities: [],
        status: "available",
      },
      {
        title: "Analytics",
        href: "/analytics",
        icon: BarChart3,
        description: "Trends across tasks, projects and sales, by date range.",
        capabilities: [
          "Track task throughput, project delivery and sales over time",
          "Compare any period with the one before it",
          "Export the numbers behind every chart",
        ],
        status: "available",
      },
      {
        title: "AI Assistant",
        href: "/assistant",
        icon: Sparkles,
        description: "Ask questions about your business and get insights.",
        capabilities: [
          "Ask questions about your finances, sales and projects in plain language",
          "Get weekly summaries and suggested next actions",
          "Draft emails, estimates and reports from your data",
        ],
        status: "in-development",
      },
    ],
  },
  {
    label: "Work",
    items: [
      {
        title: "Projects",
        href: "/projects",
        icon: FolderKanban,
        description: "Plan projects, track deadlines and progress.",
        capabilities: [
          "Create projects with deadlines and milestones",
          "Track progress across your team",
          "Link projects to clients, tasks and invoices",
        ],
        status: "available",
      },
      {
        title: "Tasks",
        href: "/tasks",
        icon: CircleCheckBig,
        description: "Task lists, priorities and reminders.",
        capabilities: [
          "Organize tasks by priority, status and due date",
          "Assign tasks to teammates and get reminders",
          "See what's due today across every project",
        ],
        status: "available",
      },
      {
        title: "CRM",
        href: "/crm",
        icon: Handshake,
        description: "Customers, leads and your sales pipeline.",
        capabilities: [
          "Keep every customer and lead in one place",
          "Move deals through a visual sales pipeline",
          "Log calls, emails and meetings automatically",
        ],
        status: "available",
      },
      {
        title: "Inventory",
        href: "/inventory",
        icon: Boxes,
        description: "Products, stock levels and suppliers.",
        capabilities: [
          "Track products and stock levels across locations",
          "Get alerts before items run out",
          "Manage suppliers and see inventory value",
        ],
        status: "in-development",
      },
    ],
  },
  {
    label: "Money",
    items: [
      {
        title: "Finances",
        href: "/finance",
        icon: Wallet,
        description: "Income, expenses, budgets and transactions.",
        capabilities: [
          "Record income and expenses by category",
          "Set budgets and watch spending against them",
          "Generate profit and loss and cash flow reports",
        ],
        status: "in-development",
      },
      {
        title: "Documents",
        href: "/documents",
        icon: FileText,
        description: "Contracts, receipts and files, linked to your work.",
        capabilities: [
          "Organize files in folders and preview them in the app",
          "Attach files to projects, tasks, companies and deals",
          "Keep storage in check with per-plan limits",
        ],
        status: "available",
      },
    ],
  },
  {
    label: "Organization",
    items: [
      {
        title: "Team",
        href: "/team",
        icon: UsersRound,
        description: "Employees, roles, permissions and assignments.",
        capabilities: [
          "Invite teammates and assign roles",
          "Control what each role can see and edit",
          "Assign people to projects and tasks",
        ],
        status: "in-development",
      },
      {
        title: "Settings",
        href: "/settings",
        icon: Settings,
        description: "Workspace, profile and preferences.",
        capabilities: [],
        status: "available",
      },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAVIGATION.flatMap((g) => g.items);

export function findNavItem(href: string): NavItem {
  const item = NAV_ITEMS.find((i) => i.href === href);
  if (!item) throw new Error(`Unknown navigation item: ${href}`);
  return item;
}

/** The nav item whose section contains the given pathname. */
export function matchNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
}
