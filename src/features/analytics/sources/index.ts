import "server-only";

import type { AnalyticsSource } from "../types";
import { projectsSource } from "./projects";
import { salesSource } from "./sales";
import { tasksSource } from "./tasks";

/**
 * Sections on the Analytics page, in order. Finance, inventory and team
 * modules plug in by adding their source here.
 */
export const SOURCES: readonly AnalyticsSource[] = [salesSource, tasksSource, projectsSource];
