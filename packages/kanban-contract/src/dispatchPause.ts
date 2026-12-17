import type { RunPerson } from "./run";

/** Who paused the board's dispatches and when; `null` while dispatches flow. */
export type BoardDispatchPause = { pausedAt: string; pausedBy: RunPerson };
