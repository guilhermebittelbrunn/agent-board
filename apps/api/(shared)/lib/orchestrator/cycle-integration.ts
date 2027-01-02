import {
    type CardCycleWork,
    type CycleIntegration,
    type CycleIntegrationLeaveCode,
    type CycleWorkResult,
    findPullRequestStage,
    integrationVerdict,
    plannedExecutor,
} from "@repo/kanban-contract";
import {
    type GithubPullRequest,
    getGithubClient,
} from "@/(shared)/lib/github/github-client";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import { cyclePullRequestBody } from "@/(shared)/lib/pull-request/cycle-pull-request-body";
import {
    boardUrlOf,
    cardUrlOf,
    openCyclePullRequest,
} from "@/(shared)/lib/pull-request/pull-request-open";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type {
    CycleItemRecord,
    CycleRecord,
} from "@/(shared)/mappers/cycle.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cycleRepository } from "@/(shared)/repositories/cycle.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { advanceOnIntegration, onCycleBranchClosed } from "./cycle";
import { close, endCycleRun } from "./cycle-work";
import { type Board, triggerStage } from "./orchestrator";

const repositoryOf = ({ repository }: Board) => ({
    installationId: repository.installationId,
    owner: repository.owner,
    name: repository.name,
});

type MergeOutcome =
    | { kind: "merged"; number: number; sha: string }
    | { kind: "requeue" }
    | { kind: "refused" };

const ISO_DAY_LENGTH = 10;

const REFUSED_MERGES: ReadonlySet<string> = new Set([
    "not_mergeable",
    "unprocessable",
    "permission_denied",
]);

/** A pull request that cannot be merged now: aimed elsewhere, closed, or merged before. */
function outcomeAlreadyDecided(
    pullRequest: GithubPullRequest,
    cycleBranch: string
): MergeOutcome | null {
    if (pullRequest.baseRef !== cycleBranch) {
        return { kind: "refused" };
    }
    if (pullRequest.state === "merged") {
        return pullRequest.mergeCommitSha
            ? {
                  kind: "merged",
                  number: pullRequest.number,
                  sha: pullRequest.mergeCommitSha,
              }
            : { kind: "refused" };
    }
    return pullRequest.state === "open" ? null : { kind: "refused" };
}

/**
 * Merges the task's pull request into the cycle branch, only at the heads that were measured.
 * A pull request someone already merged there is adopted, which also makes a repeat harmless.
 */
async function mergeTask(
    board: Board,
    input: {
        cycleBranch: string;
        card: CardRecord | null;
        headSha: string;
        cycleSha: string;
    }
): Promise<MergeOutcome> {
    const client = getGithubClient();
    const number = input.card?.pullRequest?.number;
    if (!client || number === undefined) {
        return { kind: "refused" };
    }
    const repo = repositoryOf(board);
    const pullRequest = await client.getPullRequest(repo, number);
    const settled = outcomeAlreadyDecided(pullRequest, input.cycleBranch);
    if (settled !== null) {
        return settled;
    }
    const cycleHead = await client.getBranchHead(repo, input.cycleBranch);
    if (
        cycleHead.sha !== input.cycleSha ||
        pullRequest.headSha !== input.headSha
    ) {
        return { kind: "requeue" };
    }
    try {
        const merged = await client.mergePullRequest(repo, number, {
            sha: input.headSha,
            method: "merge",
        });
        return { kind: "merged", number, sha: merged.sha ?? input.headSha };
    } catch (error) {
        if (error instanceof GithubApiError && error.kind === "head_changed") {
            return { kind: "requeue" };
        }
        if (error instanceof GithubApiError && REFUSED_MERGES.has(error.kind)) {
            return { kind: "refused" };
        }
        throw error;
    }
}

const integratedWork = (
    cycle: CycleRecord,
    card: CardRecord,
    merge: { number: number; sha: string }
): CardCycleWork => ({
    cycleId: cycle.id,
    branch: cycle.branch?.name ?? "",
    merges: [...(card.cycleWork?.merges ?? []), merge],
    reverts: card.cycleWork?.reverts ?? [],
    deliveredAt: null,
    reapply: [],
    state: "integrated",
});

type Integration = {
    board: Board;
    cycle: CycleRecord;
    item: CycleItemRecord;
    integration: CycleIntegration;
    runId: string;
    now: Date;
};

const settleMeasured = (
    input: Integration,
    measured?: Parameters<typeof runRepository.settleCycleRun>[0]["measured"]
) =>
    runRepository.settleCycleRun({
        runId: input.runId,
        close: close("success", "agent"),
        measured,
        now: input.now,
    });

/** The task leaves the cycle with its branch kept; `onFailure` applies to the others. */
async function leaveCycle(
    input: Integration,
    code: CycleIntegrationLeaveCode
): Promise<{ ignored: boolean }> {
    const settled = await settleMeasured(input);
    if (!settled.ignored) {
        await advanceOnIntegration(
            input.board,
            input.cycle.id,
            [{ slug: input.item.slug, result: "failed", code }],
            input.now
        );
    }
    return { ignored: settled.ignored };
}

async function mergeMeasured(
    input: Integration,
    verdict: { headSha: string; cycleSha: string; files: string[] }
): Promise<{ ignored: boolean }> {
    const card = await cardRepository.findById(input.item.cardId);
    const merge = await mergeTask(input.board, {
        cycleBranch: input.cycle.branch?.name ?? "",
        card,
        headSha: verdict.headSha,
        cycleSha: verdict.cycleSha,
    });
    if (merge.kind === "refused" || card === null) {
        return await leaveCycle(input, "CYCLE_ITEM_PULL_REQUEST_FAILED");
    }
    const merged = merge.kind === "merged";
    const settled = await settleMeasured(
        input,
        merged
            ? {
                  item: {
                      status: "integrated",
                      integration: null,
                      files: verdict.files,
                      merges: [
                          ...(input.item.merges ?? []),
                          { number: merge.number, sha: merge.sha },
                      ],
                      endedAt: input.now.toISOString(),
                  },
                  card: {
                      id: card.id,
                      cycleWork: integratedWork(input.cycle, card, merge),
                  },
              }
            : undefined
    );
    if (!settled.ignored) {
        await advanceOnIntegration(input.board, input.cycle.id, [], input.now);
    }
    return { ignored: settled.ignored };
}

/** Sends the task back to its own branch with a session that fixes what the measurement found. */
async function fixTask(
    input: Integration,
    fix: {
        command: string;
        integration: CycleIntegration;
        trigger: "cycle_conflict" | "cycle_gate";
        code: CycleIntegrationLeaveCode;
    }
): Promise<{ ignored: boolean }> {
    const { board, cycle, item, now } = input;
    const settled = await settleMeasured(input, {
        item: { integration: fix.integration },
    });
    if (settled.ignored) {
        return settled;
    }
    const stageKey = findPullRequestStage(board.config)?.key ?? "";
    const started = await triggerStage({
        board,
        slug: item.slug,
        stageKey,
        by: cycle.startedBy,
        trigger: fix.trigger,
        cycleId: cycle.id,
        command: fix.command,
        requestedExecutor: plannedExecutor(cycle.executorPlan, stageKey),
        now,
    });
    if (!started.ok) {
        await advanceOnIntegration(
            board,
            cycle.id,
            [{ slug: item.slug, result: "failed", code: fix.code }],
            now
        );
    }
    return { ignored: false };
}

const LEFT_REASONS: Partial<Record<CycleItemRecord["status"], string>> = {
    failed: "falhou",
    skipped: "pulada",
    stopped: "parada",
    waiting_input: "esperando resposta",
    withdrawn: "retirada",
};

async function describeCycle(
    board: Board,
    cycle: CycleRecord
): Promise<{ title: string; body: string }> {
    const cards = new Map(
        (await cardRepository.listByBoard(board.id)).map((card) => [
            card.id,
            card,
        ])
    );
    const linked = (item: CycleItemRecord) => {
        const card = cards.get(item.cardId);
        return { title: item.title, url: card ? cardUrlOf(card) : null };
    };
    const integrated = cycle.items
        .filter((item) => item.status === "integrated")
        .map((item) => ({ ...linked(item), merges: item.merges ?? [] }));
    const left = cycle.items.flatMap((item) => {
        const reason = LEFT_REASONS[item.status];
        return reason ? [{ ...linked(item), reason }] : [];
    });
    const boardUrl = boardUrlOf(board.id);
    return {
        title: `Ciclo de ${cycle.createdAt.slice(0, ISO_DAY_LENGTH)}: ${integrated.length} tarefa(s)`,
        body: cyclePullRequestBody({
            integrated,
            left,
            cycleUrl: boardUrl && `${boardUrl}/cycles/${cycle.id}`,
        }),
    };
}

/**
 * The finished branch was measured against the base: green opens its pull request. Anything else
 * leaves the branch ready, with the reason on it, for a person to ask again.
 */
async function applyFinish(input: {
    board: Board;
    run: Pick<RunRecord, "id" | "cycleId">;
    result: CycleWorkResult;
    now: Date;
}): Promise<{ ignored: boolean }> {
    const { board, run, result, now } = input;
    const cycle = await cycleRepository.findInBoard(
        board.id,
        run.cycleId ?? ""
    );
    const branch = cycle?.branch;
    const settle = () =>
        runRepository.settleCycleRun({
            runId: run.id,
            close: close(
                result.status === "ready" ? "success" : "failed",
                "agent"
            ),
            now,
        });
    if (
        !(cycle && branch?.phase === "finishing") ||
        branch.activeRunId !== run.id
    ) {
        return { ignored: (await settle()).ignored };
    }
    if (result.status === "stale") {
        const settled = await settle();
        if (!settled.ignored) {
            await advanceOnIntegration(board, cycle.id, [], now);
        }
        return { ignored: settled.ignored };
    }
    const pullRequest =
        result.status === "ready"
            ? await openCyclePullRequest(board, {
                  head: branch.name,
                  ...(await describeCycle(board, cycle)),
                  draft:
                      findPullRequestStage(board.config)?.pullRequest?.draft ??
                      true,
                  dispatchAs: cycle.startedBy,
                  now,
              })
            : null;
    const closed = await cycleRepository.closeBranch({
        cycleId: cycle.id,
        close: pullRequest
            ? { phase: "pull_request", pullRequest }
            : { phase: "ready", code: "CYCLE_FINISH_FAILED" },
        now,
    });
    const settled = await settle();
    if (closed) {
        await onCycleBranchClosed(board, closed, now);
    }
    return { ignored: settled.ignored };
}

/** `null` for a run that measured no task, or that the cycle no longer waits for. */
async function findMeasuredTask(
    board: Board,
    run: Pick<RunRecord, "id" | "cycleId" | "cycleWork">
): Promise<Pick<Integration, "cycle" | "item" | "integration"> | null> {
    const op = run.cycleWork;
    if (op?.op !== "integrate") {
        return null;
    }
    const cycle = await cycleRepository.findInBoard(
        board.id,
        run.cycleId ?? ""
    );
    const item = cycle?.items.find((entry) => entry.slug === op.slug);
    const integration = item?.integration;
    return cycle?.branch?.activeRunId === run.id &&
        item &&
        integration?.step === "measuring"
        ? { cycle, item, integration }
        : null;
}

/**
 * What the runner measured, applied before the run ends: merge, measure again, fix or drop the
 * task. A run that is no longer the cycle's live one changes nothing.
 */
export async function onCycleWorkResult(input: {
    board: Board;
    run: Pick<RunRecord, "id" | "cycleId" | "cycleWork">;
    result: CycleWorkResult;
    now: Date;
}): Promise<{ ignored: boolean }> {
    const { board, run, result, now } = input;
    if (run.cycleWork?.op === "finish") {
        return await applyFinish(input);
    }
    const measured = await findMeasuredTask(board, run);
    if (measured === null) {
        return await endCycleRun({
            board,
            runId: run.id,
            outcome: result.status === "ready" ? "success" : "failed",
            endReason: "agent",
            now,
        });
    }
    const { cycle, integration } = measured;
    const context = { board, ...measured, runId: run.id, now };
    const commands = findPullRequestStage(board.config)?.pullRequest ?? {};
    const verdict = integrationVerdict(integration, result, commands);
    if (verdict.kind === "merge") {
        return await mergeMeasured(context, verdict);
    }
    if (verdict.kind === "leave") {
        return await leaveCycle(context, verdict.code);
    }
    if (verdict.kind === "requeue") {
        const settled = await settleMeasured(context);
        if (!settled.ignored) {
            await advanceOnIntegration(board, cycle.id, [], now);
        }
        return { ignored: settled.ignored };
    }
    const gate = result.status === "gate_failed";
    return await fixTask(context, {
        command: verdict.command,
        integration: {
            ...verdict.integration,
            error: gate ? result.verification.output : null,
        },
        trigger: gate ? "cycle_gate" : "cycle_conflict",
        code: gate ? "CYCLE_ITEM_GATE_FAILED" : "CYCLE_ITEM_CONFLICT",
    });
}
