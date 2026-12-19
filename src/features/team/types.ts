import type { EmployeeStatus, EmploymentType, TimeOffStatus, TimeOffType } from "./options";

/** Row shapes for the team tables in 20261219121000_inventory_employees.sql. */

export interface Department {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  manager_id: string | null;
}

export interface Employee {
  id: string;
  workspace_id: string;
  user_id: string | null;
  department_id: string | null;
  manager_id: string | null;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  employment_type: EmploymentType;
  status: EmployeeStatus;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  time_off_allowance: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimeOffRequest {
  id: string;
  workspace_id: string;
  employee_id: string;
  type: TimeOffType;
  start_date: string;
  end_date: string;
  days: number;
  status: TimeOffStatus;
  note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_by: string | null;
  created_at: string;
}
