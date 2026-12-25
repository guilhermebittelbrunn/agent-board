import type { RunnerClaimResult } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import {
    matchesRunToken,
    mintRunToken,
} from "@/(shared)/lib/agent-contract/run-token";
import { moveClocksAfterResponse } from "@/(shared)/lib/orchestrator/board-clock";
import { abandonedResumeText } from "@/(shared)/lib/orchestrator/retry-events";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { appendBoardUpdate } from "@/(shared)/lib/pull-request/pull-request-events";
import {
    refuseToken,
    requireRunnerToken,
} from "@/(shared)/lib/runner/runner-guard";
import {
    toRunnerJob,
    toSetupRunnerJob,
    verifyGateOf,
} from "@/(shared)/lib/runner/runner-job";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { parseRunnerClaim } from "@/(shared)/validation/run.schema";

export const maxDuration = 300;

/**
 * The runner's poll: hands over the next run its owner triggered, of a kind the runner says it
 * knows, with that run's token.
 */
export const POST = requireRunnerToken(async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const report = parseRunnerClaim(body.value);
    if (!report.ok) {
        return report.response;
    }
    const { runnerId, secret } = ctx.token;
    const claimed = await runnerRepository.claimNext(
        {
            runnerId,
            matches: (tokenHash) => matchesRunToken(secret, tokenHash),
        },
        mintRunToken,
        ctx.now,
        report.value
    );
    if ("refused" in claimed) {
        return refuseToken(claimed.refused);
    }
    moveClocksAfterResponse(
        claimed.run === null ? claimed.userId : claimed.run.triggeredBy.userId
    );
    if (claimed.run === null) {
        const data: RunnerClaimResult = { job: null };
        return Response.json({ data });
    }
    if (claimed.run.kind === "setup") {
        const setup =
            claimed.run.setupId === null
                ? null
                : await repoSetupRepository.findById(claimed.run.setupId);
        if (setup === null) {
            return Response.json(
                { error: { code: "REPO_SETUP_NOT_FOUND" } },
                { status: HTTP_STATUS.NOT_FOUND }
            );
        }
        const data: RunnerClaimResult = {
            job: toSetupRunnerJob(claimed.run, setup, claimed.token),
        };
        return Response.json({ data });
    }
    const board = await boardRepository.findById(claimed.run.boardId);
    if (board === null) {
        return Response.json(
            { error: { code: "BOARD_NOT_FOUND" } },
            { status: HTTP_STATUS.NOT_FOUND }
        );
    }
    const discovery =
        claimed.run.kind === "discovery" && claimed.run.discoveryId !== null
            ? await discoveryRepository.findById(claimed.run.discoveryId)
            : null;
    const verifyGate = verifyGateOf(
        claimed.run,
        board.config,
        report.value.verifies
    );
    if (verifyGate !== null) {
        await runnerRepository.recordVerifyGate(
            claimed.run.id,
            verifyGate,
            ctx.now
        );
    }
    if (claimed.abandonedRunner !== undefined) {
        const { run } = claimed;
        await appendBoardUpdate(
            {
                id: run.cardId,
                boardId: run.boardId,
                lane: "stage",
                stageKey: run.stageKey,
            },
            abandonedResumeText(run.runnerName, claimed.abandonedRunner)
        ).catch((error: unknown) =>
            // The run is already this runner's: without the job in the answer nobody would run it.
            logEvent("runner", "abandoned_note_failed", {
                runId: run.id,
                name: error instanceof Error ? error.name : "unknown",
            })
        );
    }
    logEvent("runner", "claimed", { runnerId, runId: claimed.run.id });
    const data: RunnerClaimResult = {
        job: toRunnerJob(
            { ...claimed.run, verifyGate },
            board,
            claimed.token,
            discovery
        ),
    };
    return Response.json({ data });
});
