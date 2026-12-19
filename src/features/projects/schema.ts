import { z } from "zod";

import { PRIORITY, PROJECT_COLORS, PROJECT_STATUS } from "../shared/options";
import { optionalDate, optionalId, optionalMoney, optionalText, requiredText } from "../shared/validation";

export const projectInputSchema = z
  .object({
    name: requiredText(200, "Name"),
    description: optionalText(10_000),
    status: z.enum(PROJECT_STATUS.values).default("planning"),
    priority: z.enum(PRIORITY.values).default("medium"),
    color: z.enum(PROJECT_COLORS).default("indigo"),
    start_date: optionalDate,
    due_date: optionalDate,
    budget: optionalMoney,
    company_id: optionalId,
    owner_id: optionalId,
  })
  .refine((p) => !p.start_date || !p.due_date || p.due_date >= p.start_date, {
    path: ["due_date"],
    error: "Due date must be on or after the start date",
  });

export type ProjectInput = z.input<typeof projectInputSchema>;
