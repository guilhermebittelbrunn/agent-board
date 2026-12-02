import {
    endReasonOfRunnerExit,
    type RunEndReason,
    type RunnerExit,
    usageLimitResumeAt,
} from "@repo/kanban-contract";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";

/**
 * What a stage closed by the runner means for the subscription: with `usage_limited`, every
 * runner of the person stops taking runs until the allowance is back. The hold is written
 * before the run is completed, because completing it already promotes runs.
 */
export async function holdRunnersOnUsageLimit(input: {
    userId: string;
    runnerExit: RunnerExit | undefined;
    usageResetAt: string | undefined;
    now: Date;
}): Promise<{ endReason: RunEndReason; usageResetAt: string | null }> {
    const endReason = endReasonOfRunnerExit(input.runnerExit);
    if (endReason !== "usage_limited") {
        return { endReason, usageResetAt: null };
    }
    const usageResetAt = input.usageResetAt ?? null;
    await runnerRepository.holdForUsage(
        input.userId,
        usageLimitResumeAt(usageResetAt, input.now),
        input.now
    );
    return { endReason, usageResetAt };
}
