import type { RunnerClaimResult } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import {
    matchesRunToken,
    mintRunToken,
} from "@/(shared)/lib/agent-contract/run-token";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import {
    refuseToken,
    requireRunnerToken,
} from "@/(shared)/lib/runner/runner-guard";
import { toRunnerJob } from "@/(shared)/lib/runner/runner-job";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { parseRunnerClaim } from "@/(shared)/validation/run.schema";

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
    if (claimed === null) {
        const data: RunnerClaimResult = { job: null };
        return Response.json({ data });
    }
    if ("refused" in claimed) {
        return refuseToken(claimed.refused);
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
    logEvent("runner", "claimed", { runnerId, runId: claimed.run.id });
    const data: RunnerClaimResult = {
        job: toRunnerJob(claimed.run, board, claimed.token, discovery),
    };
    return Response.json({ data });
});
