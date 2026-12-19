import type {
  ActivityType,
  LifecycleStage,
  Priority,
  ProjectStatus,
  TaskStatus,
} from "./options";

/** Row shapes for the tables in 20261219110000_core_modules.sql. */

export interface Company {
  id: string;
  workspace_id: string;
  name: string;
  domain: string | null;
  industry: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  notes: string | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: string;
  workspace_id: string;
  company_id: string | null;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  lifecycle_stage: LifecycleStage;
  source: string | null;
  notes: string | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DealStage {
  id: string;
  workspace_id: string;
  name: string;
  position: number;
  probability: number;
  is_won: boolean;
  is_lost: boolean;
}

export interface Deal {
  id: string;
  workspace_id: string;
  stage_id: string;
  company_id: string | null;
  contact_id: string | null;
  title: string;
  value: number;
  currency: string;
  expected_close_date: string | null;
  closed_at: string | null;
  position: number;
  notes: string | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  workspace_id: string;
  company_id: string | null;
  name: string;
  description: string | null;
  status: ProjectStatus;
  priority: Priority;
  color: string;
  start_date: string | null;
  due_date: string | null;
  budget: number | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  workspace_id: string;
  project_id: string | null;
  contact_id: string | null;
  company_id: string | null;
  deal_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  due_date: string | null;
  reminder_at: string | null;
  completed_at: string | null;
  position: number;
  assignee_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  workspace_id: string;
  type: ActivityType;
  subject: string;
  body: string | null;
  occurred_at: string;
  contact_id: string | null;
  company_id: string | null;
  deal_id: string | null;
  project_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Member {
  user_id: string;
  role: string;
  full_name: string | null;
  avatar_url: string | null;
}

/** Light-weight references used to populate pickers and render links. */
export interface Lookups {
  projects: Pick<Project, "id" | "name" | "color" | "status">[];
  companies: Pick<Company, "id" | "name">[];
  contacts: Pick<Contact, "id" | "first_name" | "last_name" | "company_id">[];
  deals: Pick<Deal, "id" | "title">[];
  members: Member[];
}
