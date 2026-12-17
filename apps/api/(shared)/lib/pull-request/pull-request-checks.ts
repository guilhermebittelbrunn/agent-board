import {
    type AutoChecksDecision,
    autoChecksDecision,
    type CardPullRequest,
    findPullRequestStage,
    MAX_PULL_REQUEST_CHECKS,
    type PullRequestCheck,
    pruneConflictRuns,
    type StageConfig,
    stageRunnersOf,
} from "@repo/kanban-contract";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import {
    GithubApiError,
    githubErrorCode,
} from "@/(shared)/lib/github/github-errors";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { triggerStage } from "@/(shared)/lib/orchestrator/orchestrator";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import type { ConflictBoard } from "./pull-request-conflict";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";
import { listHeadChecks } from "./pull-request-head-checks";

type Failed = AutoChecksDecision["failed"];

const checkNames = (failed: Failed): string =>
    [...new Set(failed.map((check) => check.name))].join(", ");

/** `null` when GitHub cannot be read, so nothing is decided on stale suites. */
async function readHeadChecks(
    board: ConflictBoard,
    headSha: string,
    stored: PullRequestCheck[]
): Promise<PullRequestCheck[] | null> {
    const client = getGithubClient();
    if (client === null) {
        return null;
    }
    try {
        const checks = await listHeadChecks(
            client,
            {
                installationId: board.repository.installationId,
                owner: board.repository.owner,
                name: board.repository.name,
            },
            headSha,
            stored
        );
        return checks.slice(-MAX_PULL_REQUEST_CHECKS);
    } catch (error) {
        if (!(error instanceof GithubApiError)) {
            throw error;
        }
        logEvent("github", "pull-request-checks-read-failed", {
            boardId: board.id,
            code: githubErrorCode(error).code,
        });
        return null;
    }
}

type Claim = {
    stage: StageConfig;
    command: string;
    maxAttempts: number;
    fresh: PullRequestCheck[];
    headSha: string;
    now: Date;
};

/**
 * Reads the card again inside the transaction and only writes when it still sees the same decision
 * for the same head, so a webhook and a board read arriving together start one run.
 */
async function claim(
    card: CardRecord,
    kind: AutoChecksDecision["kind"],
    input: Claim
): Promise<CardRecord | null> {
    const { command, maxAttempts, fresh, headSha, now } = input;
    let marked = false;
    const updated = await cardRepository.updatePullRequest(
        card.id,
        (stored) => {
            marked = false;
            const current = stored.pullRequest;
            if (
                current === null ||
                (kind === "escalate" && stored.state !== "idle")
            ) {
                return null;
            }
            const withFresh: CardPullRequest = { ...current, checks: fresh };
            const decision = autoChecksDecision({
                pullRequest: withFresh,
                activeRunId: stored.activeRunId,
                command,
                maxAttempts,
                now,
            });
            if (decision?.kind !== kind || decision.headSha !== headSha) {
                return null;
            }
            marked = true;
            if (kind === "escalate") {
                return {
                    pullRequest: { ...withFresh, checksEscalatedSha: headSha },
                    state: "waiting_input",
                };
            }
            return {
                pullRequest: {
                    ...withFresh,
                    checksAttemptSha: headSha,
                    checksAttempts: (current.checksAttempts ?? 0) + 1,
                    checksRunsAt: [
                        ...pruneConflictRuns(current.checksRunsAt ?? [], now),
                        now.toISOString(),
                    ],
                },
            };
        }
    );
    return marked ? updated : null;
}

async function startFix(
    board: ConflictBoard,
    card: CardRecord,
    claimInput: Claim,
    failed: Failed
): Promise<boolean> {
    const { stage, command, maxAttempts, now } = claimInput;
    const pullRequest = card.pullRequest;
    if (pullRequest === null) {
        return false;
    }
    const choice = await chooseExecutorFor(
        pullRequest.dispatchAs.userId,
        now,
        stageRunnersOf(board.config, stage.key),
        { boardId: board.id, stageKey: stage.key }
    );
    if (!choice.ok) {
        return false;
    }
    const marked = await claim(card, "run", claimInput);
    if (marked === null) {
        return false;
    }
    const started = await triggerStage({
        board,
        slug: card.slug,
        stageKey: stage.key,
        by: pullRequest.dispatchAs,
        trigger: "pr_checks",
        now,
    });
    if (!started.ok) {
        logEvent("github", "pull-request-checks-run-refused", {
            boardId: board.id,
            cardId: card.id,
            code: started.code,
        });
        return false;
    }
    await appendBoardUpdate(
        started.card,
        pullRequestEventText.checksAuto(
            pullRequest.number,
            checkNames(failed),
            {
                command,
                attempt: marked.pullRequest?.checksAttempts ?? 1,
                max: maxAttempts,
            }
        )
    );
    return true;
}

async function escalate(
    card: CardRecord,
    claimInput: Claim,
    failed: Failed
): Promise<boolean> {
    const marked = await claim(card, "escalate", claimInput);
    if (marked === null || marked.pullRequest === null) {
        return false;
    }
    await appendBoardUpdate(
        marked,
        pullRequestEventText.checksLimit(
            marked.pullRequest.number,
            checkNames(failed),
            claimInput.maxAttempts
        )
    );
    return true;
}

/**
 * Runs the stage's checks command when every check of the pull request head has ended and one
 * failed, once per head and up to the per-pull-request limit; past it the card waits for a person.
 * The suites are read from GitHub first because a webhook only carries the suite that just ended.
 * A card inside a cycle is left alone: starting a run outside the cycle would take it out.
 */
export async function fixChecksAutomatically(
    board: ConflictBoard,
    card: CardRecord,
    now: Date
): Promise<boolean> {
    const stage = findPullRequestStage(board.config);
    const command = stage?.onChecksFailed;
    const pullRequest = card.pullRequest;
    if (
        stage === undefined ||
        command === undefined ||
        pullRequest === null ||
        pullRequest.headSha === null ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key ||
        card.cycleId !== null
    ) {
        return false;
    }
    const maxAttempts = board.config.limits.maxCheckFixRunsPerPr;
    const decide = (current: CardPullRequest) =>
        autoChecksDecision({
            pullRequest: current,
            activeRunId: card.activeRunId,
            command,
            maxAttempts,
            now,
        });
    const stored = decide(pullRequest);
    if (
        stored === null ||
        (stored.kind === "escalate" && card.state !== "idle")
    ) {
        return false;
    }
    const fresh = await readHeadChecks(
        board,
        pullRequest.headSha,
        pullRequest.checks
    );
    if (fresh === null) {
        return false;
    }
    const decision = decide({ ...pullRequest, checks: fresh });
    if (decision === null) {
        return false;
    }
    const claimInput: Claim = {
        stage,
        command,
        maxAttempts,
        fresh,
        headSha: decision.headSha,
        now,
    };
    return decision.kind === "escalate"
        ? await escalate(card, claimInput, decision.failed)
        : await startFix(board, card, claimInput, decision.failed);
}
