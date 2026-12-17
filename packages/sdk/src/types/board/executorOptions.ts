import type { StageExecutorOptions } from "@repo/kanban-contract";

export type BoardExecutorOptionsDTO = {
    /** Every stage of `board.yml` plus `spec`, as the trigger dialog asks about them. */
    stages: Record<string, StageExecutorOptions>;
    /** The spec stage for a discovery, which needs a runner that knows discovery runs. */
    discovery: StageExecutorOptions;
};
