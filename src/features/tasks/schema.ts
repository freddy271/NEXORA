import { z } from "zod";

import { PRIORITY, TASK_STATUS } from "../shared/options";
import { optionalDate, optionalDateTime, optionalId, optionalText, requiredText } from "../shared/validation";

export const taskInputSchema = z.object({
  title: requiredText(300, "Title"),
  description: optionalText(10_000),
  status: z.enum(TASK_STATUS.values).default("todo"),
  priority: z.enum(PRIORITY.values).default("medium"),
  due_date: optionalDate,
  reminder_at: optionalDateTime,
  project_id: optionalId,
  contact_id: optionalId,
  company_id: optionalId,
  deal_id: optionalId,
  assignee_id: optionalId,
});

export type TaskInput = z.input<typeof taskInputSchema>;

export const taskMoveSchema = z.object({
  id: z.uuid(),
  status: z.enum(TASK_STATUS.values),
  position: z.number().finite(),
});
