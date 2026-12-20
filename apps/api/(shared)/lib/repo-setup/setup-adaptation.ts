import {
    DEFAULT_MAX_TURNS_PER_STAGE,
    DEFAULT_STAGE_TIMEOUT_MINUTES,
    type RunEndReason,
    type StageOutcome,
} from "@repo/kanban-contract";
import { findExpired } from "@/(shared)/lib/orchestrator/decide";
import { findLost } from "@/(shared)/lib/runner/runner-claim";
import type { RepoSetupRecord } from "@/(shared)/mappers/repo-setup.mapper";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { getGithubClient } from "../github/github-client";
import { loadPreset } from "./preset-source";
import { checkRepoSetup } from "./setup-writer";

const MS_PER_MINUTE = 60_000;

/** Queues the adaptation run for the person's local runner; a setup that already has one keeps it. */
export function enqueueAdaptation(
    setup: Pick<RepoSetupRecord, "id" | "userId" | "branch">,
    now: Date
): Promise<string | null> {
    return runRepository.enqueueRepoSetup({
        setup,
        deadlineMs: DEFAULT_STAGE_TIMEOUT_MINUTES * MS_PER_MINUTE,
        maxTurns: DEFAULT_MAX_TURNS_PER_STAGE,
        now,
    });
}

/** Rereads the pull request and confers the references again, after the agent pushed to its branch. */
export async function recheckRepoSetup(setupId: string): Promise<void> {
    const setup = await repoSetupRepository.findById(setupId);
    const client = getGithubClient();
    if (!(setup && client)) {
        return;
    }
    try {
        await checkRepoSetup(client, setup, await loadPreset(setup.presetRef));
    } catch {
        await repoSetupRepository.save(
            setupId,
            {
                status: "failed",
                failure: { code: "GITHUB_UNAVAILABLE", detail: null },
            },
            new Date()
        );
    }
}

/**
 * Closes the adaptation run and moves its setup: a success goes on to the reference check,
 * anything else fails the setup. A run that is no longer live is left alone, so a repeated
 * result changes nothing.
 */
export async function completeRepoSetupRun(input: {
    runId: string;
    outcome: StageOutcome;
    endReason: RunEndReason;
    now?: Date;
}): Promise<{ ignored: boolean }> {
    const succeeded = input.outcome === "success";
    const finished = await runRepository.finishRepoSetup({
        runId: input.runId,
        close: {
            status: "finished",
            outcome: input.outcome,
            endReason: input.endReason,
            stoppedBy: null,
        },
        setup: succeeded
            ? { status: "checking", failure: null }
            : {
                  status: "failed",
                  failure: {
                      code: "REPO_SETUP_ADAPTATION_FAILED",
                      detail: null,
                  },
              },
        now: input.now ?? new Date(),
    });
    if (finished.ignored) {
        return { ignored: true };
    }
    if (succeeded && finished.setupId !== null) {
        await recheckRepoSetup(finished.setupId);
    }
    return { ignored: false };
}

/** Cancels the adaptation run, if it is still live, and goes on to the check without it. */
export async function skipAdaptation(
    setup: Pick<RepoSetupRecord, "id" | "runId">,
    by: { userId: string; login: string },
    now: Date
): Promise<void> {
    const stopped =
        setup.runId === null
            ? { ignored: true }
            : await runRepository.finishRepoSetup({
                  runId: setup.runId,
                  close: {
                      status: "stopped",
                      outcome: null,
                      endReason: "stopped",
                      stoppedBy: by,
                  },
                  setup: { status: "checking", failure: null },
                  now,
              });
    if (stopped.ignored) {
        await repoSetupRepository.save(
            setup.id,
            { status: "checking", failure: null },
            now
        );
    }
}

/** Fails an adaptation whose run passed its deadline or whose runner went silent; the clock has no other reader. */
export async function settleAdaptationRun(
    setup: Pick<RepoSetupRecord, "status" | "runId">,
    now: Date
): Promise<void> {
    if (setup.status !== "adapting" || setup.runId === null) {
        return;
    }
    const run = await runRepository.findById(setup.runId);
    if (run === null) {
        return;
    }
    const endReason = findExpired([run], now).length
        ? "timeout"
        : findLost([run], now).length && "runner_lost";
    if (endReason) {
        await completeRepoSetupRun({
            runId: run.id,
            outcome: "failed",
            endReason,
            now,
        });
    }
}
