import { z } from "zod";

export const REQUESTED_EXECUTORS = ["auto", "local", "cloud"] as const;
export type RequestedExecutor = (typeof REQUESTED_EXECUTORS)[number];
export const requestedExecutorSchema = z.enum(REQUESTED_EXECUTORS);
