import type { ActivityType, TaskStatus } from "../shared/options";
import type { Contact, Task } from "../shared/types";
import type { FinanceDocument, FinanceOverview } from "../finance/types";
import type { StockStatus } from "../inventory/options";
import type { ProjectWithProgress } from "../projects/progress";
import type { TimeOffType } from "../team/options";

export interface DashboardData {
  kpis: {
    openTasks: number;
    overdueTasks: number;
    activeProjects: number;
    projectsDueSoon: number;
    openPipeline: number;
    openDeals: number;
    wonThisMonth: number;
    wonDealsThisMonth: number;
  };
  myTasks: Task[];
  upcomingTasks: Task[];
  tasksByStatus: { status: TaskStatus; count: number }[];
  completionTrend: { date: string; count: number }[];
  projects: ProjectWithProgress[];
  pipeline: { stageId: string; name: string; value: number; count: number }[];
  activities: { id: string; type: ActivityType; subject: string; occurred_at: string; href: string | null; context: string | null }[];
  recentContacts: Pick<Contact, "id" | "first_name" | "last_name" | "job_title" | "lifecycle_stage" | "created_at" | "company_id">[];
  finance: {
    overview: FinanceOverview | null;
    unpaidInvoices: (Pick<FinanceDocument, "id" | "number" | "status" | "kind" | "due_date" | "total" | "amount_paid"> & {
      company: string | null;
    })[];
  };
  /** Null when the plan has no inventory. */
  inventory: {
    value: number;
    active: number;
    low: number;
    out: number;
    reorder: { id: string; name: string; sku: string | null; unit: string; onHand: number; reorderPoint: number | null; status: StockStatus }[];
  } | null;
  /** Null when the plan has no team features. */
  team: {
    outToday: { id: string; employeeId: string; name: string; type: TimeOffType; endDate: string }[];
    upcoming: { id: string; employeeId: string; name: string; type: TimeOffType; startDate: string; endDate: string }[];
    pending: number;
  } | null;
  /** True when the workspace has no tasks, projects, contacts or deals yet. */
  isEmpty: boolean;
}
