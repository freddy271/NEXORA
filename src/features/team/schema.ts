import { z } from "zod";

import { optionalDate, optionalId, optionalText, requiredText } from "../shared/validation";
import { EMPLOYEE_STATUS, EMPLOYMENT_TYPE, TIME_OFF_STATUS, TIME_OFF_TYPE } from "./options";

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(320)
  .transform((v) => (v === "" ? null : v))
  .pipe(z.email({ error: "Enter a valid email address" }).nullable())
  .nullish()
  .transform((v) => v ?? null);

const optionalPhone = z
  .string()
  .trim()
  .max(50)
  .regex(/^[+()\d\s.\-x]*$/i, { error: "Use digits, spaces and + ( ) - only" })
  .transform((v) => (v === "" ? null : v))
  .nullish()
  .transform((v) => v ?? null);

export const employeeInputSchema = z
  .object({
    first_name: requiredText(100, "First name"),
    last_name: optionalText(100),
    email: optionalEmail,
    phone: optionalPhone,
    job_title: optionalText(120),
    department_id: optionalId,
    manager_id: optionalId,
    user_id: optionalId,
    employment_type: z.enum(EMPLOYMENT_TYPE.values).default("full_time"),
    status: z.enum(EMPLOYEE_STATUS.values).default("active"),
    location: optionalText(120),
    start_date: optionalDate,
    end_date: optionalDate,
    time_off_allowance: z.coerce
      .number({ error: "Enter a number of days" })
      .min(0, { error: "Must be 0 or more" })
      .max(366, { error: "Must be 366 or fewer" })
      .transform((v) => Math.round(v * 2) / 2)
      .default(25),
    notes: optionalText(10_000),
  })
  .refine((e) => !e.start_date || !e.end_date || e.end_date >= e.start_date, {
    path: ["end_date"],
    error: "End date must be after the start date",
  });
export type EmployeeInput = z.input<typeof employeeInputSchema>;

export const departmentInputSchema = z.object({
  name: requiredText(100, "Department name"),
  description: optionalText(2000),
  manager_id: optionalId,
});
export type DepartmentInput = z.input<typeof departmentInputSchema>;

export const timeOffInputSchema = z
  .object({
    employee_id: z.uuid({ error: "Choose a person" }),
    type: z.enum(TIME_OFF_TYPE.values).default("vacation"),
    start_date: z.iso.date({ error: "Choose a start date" }),
    end_date: z.iso.date({ error: "Choose an end date" }),
    days: z.coerce
      .number({ error: "Enter the number of days" })
      .gt(0, { error: "Must be more than 0" })
      .max(366)
      .transform((v) => Math.round(v * 2) / 2),
    note: optionalText(2000),
    /** Owners and admins can record already-approved time off. */
    status: z.enum(TIME_OFF_STATUS.values).default("pending"),
  })
  .refine((r) => r.end_date >= r.start_date, { path: ["end_date"], error: "End date must be on or after the start date" });
export type TimeOffInput = z.input<typeof timeOffInputSchema>;
