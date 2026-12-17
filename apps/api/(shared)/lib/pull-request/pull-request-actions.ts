import {
    findPullRequestStage,
    type PullRequestAction,
    pullRequestActionRefusal,
    pullRequestRequiresChecks,
    type RunPerson,
    type StageConfig,
    stageRunnersOf,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import {
    type GithubClient,
    type GithubRepositoryRef,
    getGithubClient,
} from "@/(shared)/lib/github/github-client";
import {
    GithubApiError,
    githubErrorCode,
} from "@/(shared)/lib/github/github-errors";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { triggerStage } from "@/(shared)/lib/orchestrator/orchestrator";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { recordPullRequestClosed } from "./pull-request-closure";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";
import { syncCardPullRequest } from "./pull-request-sync";

type Board = Pick<
    BoardDTO,
    | "id"
    | "config"
    | "repository"
    | "stageSettings"
    | "ownerUserId"
    | "ownerGithubId"
>;

export type PullRequestActionResult =
    | { ok: true; card: CardRecord }
    | { ok: false; code: string; status: number };

type ActionContext = {
    client: GithubClient;
    repo: GithubRepositoryRef;
    board: Board;
    card: CardRecord;
    stage: StageConfig;
    by: RunPerson;
};

const refuse = (code: string, status: number): PullRequestActionResult => ({
    ok: false,
    code,
    status,
});

async function markReady(context: ActionContext): Promise<CardRecord> {
    const { client, repo, card, by } = context;
    const pullRequest = card.pullRequest;
    if (pullRequest === null || !pullRequest.draft) {
        return card;
    }
    const nodeId = pullRequest.nodeId;
    if (nodeId === null) {
        throw new GithubApiError("unprocessable");
    }
    await client.markReadyForReview(repo, nodeId);
    const updated = await cardRepository.updatePullRequest(card.id, (stored) =>
        stored.pullRequest?.number === pullRequest.number
            ? {
                  pullRequest: { ...stored.pullRequest, draft: false },
                  pullRequestSyncedAt: new Date(),
              }
            : null
    );
    const result = updated ?? card;
    await appendBoardUpdate(
        result,
        pullRequestEventText.markedReady(pullRequest.number, by.login)
    );
    return result;
}

async function updateBranch(context: ActionContext): Promise<CardRecord> {
    const { client, repo, card, by } = context;
    const pullRequest = card.pullRequest;
    if (pullRequest === null || pullRequest.headSha === null) {
        return card;
    }
    await client.updatePullRequestBranch(
        repo,
        pullRequest.number,
        pullRequest.headSha
    );
    const updated = await cardRepository.updatePullRequest(card.id, (stored) =>
        stored.pullRequest?.number === pullRequest.number
            ? {
                  pullRequest: {
                      ...stored.pullRequest,
                      mergeability: "unknown",
                      behindBy: null,
                  },
                  pullRequestSyncedAt: new Date(),
              }
            : null
    );
    const result = updated ?? card;
    await appendBoardUpdate(
        result,
        pullRequestEventText.branchUpdated(
            pullRequest.number,
            by.login,
            pullRequest.baseRef
        )
    );
    return result;
}

async function merge(context: ActionContext): Promise<CardRecord> {
    const { client, repo, board, card, stage, by } = context;
    const pullRequest = card.pullRequest;
    if (pullRequest === null || pullRequest.headSha === null) {
        return card;
    }
    const method = stage.pullRequest?.mergeMethod ?? "merge";
    const merged = await client.mergePullRequest(repo, pullRequest.number, {
        sha: pullRequest.headSha,
        method,
    });
    const now = new Date();
    let wasOpen = false;
    const updated = await cardRepository.updatePullRequest(
        card.id,
        (stored) => {
            if (stored.pullRequest?.number !== pullRequest.number) {
                return null;
            }
            wasOpen = stored.pullRequest.state === "open";
            return {
                pullRequest: {
                    ...stored.pullRequest,
                    state: "merged",
                    closedAt: now.toISOString(),
                    closedByLogin: by.login,
                    mergeCommitSha:
                        merged.sha ?? stored.pullRequest.mergeCommitSha ?? null,
                },
                pullRequestSyncedAt: now,
            };
        }
    );
    if (updated === null) {
        return card;
    }
    await recordPullRequestClosed(board, updated, {
        number: pullRequest.number,
        merged: true,
        byLogin: by.login,
        wasOpen,
        text: pullRequestEventText.mergedByBoard(
            pullRequest.number,
            by.login,
            method
        ),
    });
    return (await cardRepository.findById(card.id)) ?? updated;
}

const ACTIONS: Record<
    Exclude<PullRequestAction, "resolve_conflicts">,
    (context: ActionContext) => Promise<CardRecord>
> = {
    ready: markReady,
    update_branch: updateBranch,
    merge,
};

/** The GitHub refusals that depend on the action, before the generic mapping of the error kind. */
function actionErrorCode(
    action: PullRequestAction,
    error: GithubApiError
): { code: string; status: number } {
    if (action === "update_branch" && error.kind === "unprocessable") {
        return {
            code: "PULL_REQUEST_UPDATE_REJECTED",
            status: HTTP_STATUS.CONFLICT,
        };
    }
    if (action === "merge" && error.kind === "unprocessable") {
        return {
            code: "PULL_REQUEST_NOT_MERGEABLE",
            status: HTTP_STATUS.CONFLICT,
        };
    }
    return githubErrorCode(error);
}

async function resolveConflicts(
    board: Board,
    card: CardRecord,
    stage: StageConfig,
    by: RunPerson
): Promise<PullRequestActionResult> {
    const command = stage.onConflict;
    const number = card.pullRequest?.number;
    if (command === undefined || number === undefined) {
        return refuse(
            "PULL_REQUEST_CONFLICT_COMMAND_MISSING",
            HTTP_STATUS.CONFLICT
        );
    }
    const choice = await chooseExecutorFor(
        by.userId,
        new Date(),
        stageRunnersOf(board.config, stage.key),
        { boardId: board.id, stageKey: stage.key }
    );
    if (!choice.ok) {
        return choice.refusal === "stage_not_served"
            ? refuse("RUN_NO_CREDENTIAL_FOR_STAGE", HTTP_STATUS.CONFLICT)
            : refuse(
                  "RUN_EXECUTOR_UNAVAILABLE",
                  HTTP_STATUS.SERVICE_UNAVAILABLE
              );
    }
    const started = await triggerStage({
        board,
        slug: card.slug,
        stageKey: stage.key,
        by,
        trigger: "pr_conflict",
    });
    if (!started.ok) {
        return refuse(started.code, started.status);
    }
    await appendBoardUpdate(
        started.card,
        pullRequestEventText.conflictRun(number, by.login, command)
    );
    return { ok: true, card: started.card };
}

/**
 * Runs one of the actions on the card's pull request. The pull request is read again first, so
 * the action runs against GitHub's state and not the stored one, and only if the head is still
 * the one the person saw.
 */
export async function runPullRequestAction(input: {
    action: PullRequestAction;
    board: Board;
    slug: string;
    expectedHeadSha: string;
    by: RunPerson;
}): Promise<PullRequestActionResult> {
    const { action, board, by } = input;
    const card = await cardRepository.findBySlug(board.id, input.slug);
    if (card === null) {
        return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const stage = findPullRequestStage(board.config);
    if (
        stage === undefined ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key
    ) {
        return refuse("CARD_NOT_IN_PULL_REQUEST_STAGE", HTTP_STATUS.CONFLICT);
    }
    const client = getGithubClient();
    if (client === null) {
        return refuse(
            "GITHUB_APP_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    if (card.pullRequest?.state !== "open") {
        return refuse("PULL_REQUEST_NOT_OPEN", HTTP_STATUS.CONFLICT);
    }

    const synced = await syncCardPullRequest({
        board,
        card,
        force: true,
        respectFloor: false,
        now: new Date(),
    });
    if (!synced.ok) {
        return synced;
    }
    const fresh = synced.card;
    if (fresh.pullRequest?.state !== "open") {
        return refuse("PULL_REQUEST_NOT_OPEN", HTTP_STATUS.CONFLICT);
    }
    if (fresh.pullRequest.headSha !== input.expectedHeadSha) {
        return refuse("PULL_REQUEST_HEAD_CHANGED", HTTP_STATUS.CONFLICT);
    }
    const refusal = pullRequestActionRefusal(action, {
        pullRequest: fresh.pullRequest,
        activeRunId: fresh.activeRunId,
        conflictCommand: stage.onConflict,
        requireChecks: pullRequestRequiresChecks(board.config),
    });
    if (refusal !== null) {
        return refuse(refusal, HTTP_STATUS.CONFLICT);
    }
    if (action === "resolve_conflicts") {
        return resolveConflicts(board, fresh, stage, by);
    }

    const context: ActionContext = {
        client,
        repo: {
            installationId: board.repository.installationId,
            owner: board.repository.owner,
            name: board.repository.name,
        },
        board,
        card: fresh,
        stage,
        by,
    };
    try {
        return { ok: true, card: await ACTIONS[action](context) };
    } catch (error) {
        if (!(error instanceof GithubApiError)) {
            throw error;
        }
        logEvent("github", "pull-request-action-failed", {
            boardId: board.id,
            cardId: card.id,
            action,
            kind: error.kind,
        });
        await syncCardPullRequest({
            board,
            card: fresh,
            force: true,
            respectFloor: false,
        });
        const { code, status } = actionErrorCode(action, error);
        return refuse(code, status);
    }
}
