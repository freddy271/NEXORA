import { defineOptions } from "../shared/options";

/** Mirror the check constraints in 20261219121000_inventory_employees.sql. */

export const EMPLOYMENT_TYPE = defineOptions([
  { value: "full_time", label: "Full-time", tone: "blue" },
  { value: "part_time", label: "Part-time", tone: "violet" },
  { value: "contractor", label: "Contractor", tone: "amber" },
  { value: "intern", label: "Intern", tone: "slate" },
] as const);
export type EmploymentType = (typeof EMPLOYMENT_TYPE.values)[number];

export const EMPLOYEE_STATUS = defineOptions([
  { value: "active", label: "Active", tone: "green" },
  { value: "on_leave", label: "On leave", tone: "amber" },
  { value: "former", label: "Former", tone: "neutral" },
] as const);
export type EmployeeStatus = (typeof EMPLOYEE_STATUS.values)[number];

export const TIME_OFF_TYPE = defineOptions([
  { value: "vacation", label: "Vacation", tone: "blue" },
  { value: "sick", label: "Sick", tone: "red" },
  { value: "personal", label: "Personal", tone: "violet" },
  { value: "parental", label: "Parental", tone: "green" },
  { value: "unpaid", label: "Unpaid", tone: "slate" },
  { value: "other", label: "Other", tone: "neutral" },
] as const);
export type TimeOffType = (typeof TIME_OFF_TYPE.values)[number];

/** Types that count against the yearly allowance (a first guess; adjust to your policy). */
export const ALLOWANCE_TYPES: readonly TimeOffType[] = ["vacation", "personal"];

export const TIME_OFF_STATUS = defineOptions([
  { value: "pending", label: "Pending", tone: "amber" },
  { value: "approved", label: "Approved", tone: "green" },
  { value: "declined", label: "Declined", tone: "red" },
  { value: "cancelled", label: "Cancelled", tone: "neutral" },
] as const);
export type TimeOffStatus = (typeof TIME_OFF_STATUS.values)[number];
