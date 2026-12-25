import {
    type CardPullRequest,
    type DeliveryRevert,
    deliveryRevertRefusal,
    deliveryRevertStatus,
    findPullRequestStage,
    pullRequestActionRefusal,
    pullRequestRequiresChecks,
    type RunPerson,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import {
    type GithubClient,
    type GithubPullRequest,
    type GithubRepositoryRef,
    getGithubClient,
} from "@/(shared)/lib/github/github-client";
import {
    actionErrorCode,
    GithubApiError,
    githubErrorCode,
} from "@/(shared)/lib/github/github-errors";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { syncDeliveryRevert, writeRevert } from "./delivery-revert-state";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";
import {
    cardUrlOf,
    fitPullRequestBody,
    toCardPullRequest,
} from "./pull-request-open";
import {
    type PullRequestSyncResult,
    repositoryOf,
} from "./pull-request-snapshot";

type Board = Pick<BoardDTO, "id" | "config" | "repository">;

export type DeliveryRevertResult = PullRequestSyncResult;

const refuse = (code: string, status: number): DeliveryRevertResult => ({
    ok: false,
    code,
    status,
});

const appNotConfigured = (): DeliveryRevertResult =>
    refuse("GITHUB_APP_NOT_CONFIGURED", HTTP_STATUS.SERVICE_UNAVAILABLE);

function revertBody(
    card: CardRecord,
    revert: DeliveryRevert,
    login: string
): string {
    const body = [
        `Reverte a PR #${revert.deliveryNumber}.`,
        ...(revert.reason === null ? [] : [`Motivo: ${revert.reason}`]),
        `Pedido por @${login} no agent-board.`,
    ].join("\n\n");
    const url = cardUrlOf(card);
    return fitPullRequestBody(
        body,
        url === null ? "" : `\n\n---\n\nCard: ${url}`
    );
}

/**
 * A request that did not finish may have left its pull request on GitHub, under the branch name
 * GitHub gives a revert, so it is looked for before a second one is opened.
 */
async function openOrFindRevert(
    client: GithubClient,
    repo: GithubRepositoryRef,
    delivery: CardPullRequest,
    input: { retrying: boolean; body: string }
): Promise<GithubPullRequest> {
    const findExisting = async () => {
        const found = await client.findOpenPullRequest(
            repo,
            `revert-${delivery.number}-${delivery.headRef}`
        );
        return found?.baseRef === delivery.baseRef ? found : null;
    };
    const left = input.retrying ? await findExisting() : null;
    if (left !== null) {
        return left;
    }
    const nodeId =
        delivery.nodeId ??
        (await client.getPullRequest(repo, delivery.number)).nodeId;
    if (nodeId === null) {
        throw new GithubApiError("unprocessable");
    }
    try {
        return await client.revertPullRequest(repo, {
            nodeId,
            body: input.body,
        });
    } catch (error) {
        if (
            !(error instanceof GithubApiError) ||
            error.kind !== "unprocessable"
        ) {
            throw error;
        }
        const existing = await findExisting();
        if (existing === null) {
            throw error;
        }
        return existing;
    }
}

function openErrorCode(error: GithubApiError): {
    code: string;
    status: number;
} {
    if (error.kind === "permission_denied") {
        return {
            code: "DELIVERY_REVERT_PERMISSION_MISSING",
            status: HTTP_STATUS.SERVICE_UNAVAILABLE,
        };
    }
    if (error.kind === "unprocessable") {
        return {
            code: "DELIVERY_REVERT_REJECTED",
            status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
        };
    }
    return githubErrorCode(error);
}

/** Writes the outcome of one request, unless a later one has taken its place on the card. */
async function settleRequest(
    cardId: string,
    claim: DeliveryRevert,
    outcome: Pick<DeliveryRevert, "pullRequest" | "error">
): Promise<{ card: CardRecord | null; written: boolean }> {
    let written = false;
    const card = await cardRepository.updatePullRequest(cardId, (stored) => {
        const current = stored.deliveryRevert;
        written =
            current?.deliveryNumber === claim.deliveryNumber &&
            current.requestedAt === claim.requestedAt &&
            current.pullRequest === null;
        return written
            ? {
                  deliveryRevert: { ...claim, ...outcome },
                  pullRequestSyncedAt: new Date(),
              }
            : null;
    });
    return { card, written };
}

type Claim =
    | { outcome: "claimed"; claim: DeliveryRevert; delivery: CardPullRequest }
    | { outcome: "existing" }
    | { outcome: "refused"; code: string };

/**
 * Opens the pull request that reverts a card's merged one, or answers with the open one. The
 * request is written on the card first, so two at once make a single call to GitHub.
 */
export async function requestDeliveryRevert(input: {
    board: Board;
    slug: string;
    reason?: string;
    by: RunPerson;
    now?: Date;
}): Promise<DeliveryRevertResult> {
    const { board, by } = input;
    const now = input.now ?? new Date();
    const card = await cardRepository.findBySlug(board.id, input.slug);
    if (card === null) {
        return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const client = getGithubClient();
    if (client === null) {
        return appNotConfigured();
    }

    // The transaction may run the updater again, so every pass reassigns both.
    let result: Claim = { outcome: "existing" };
    let retrying = false;
    const claimed = await cardRepository.updatePullRequest(
        card.id,
        (current) => {
            if (deliveryRevertStatus(current, now) === "open") {
                result = { outcome: "existing" };
                return null;
            }
            const code = deliveryRevertRefusal(current, now);
            const merged = current.pullRequest;
            if (code !== null || merged === null) {
                result = {
                    outcome: "refused",
                    code: code ?? "DELIVERY_NOT_REVERTIBLE",
                };
                return null;
            }
            const previous = current.deliveryRevert;
            retrying =
                previous?.deliveryNumber === merged.number &&
                previous.pullRequest === null;
            const next: DeliveryRevert = {
                deliveryNumber: merged.number,
                requestedBy: by,
                requestedAt: now.toISOString(),
                reason: input.reason || null,
                pullRequest: null,
                error: null,
            };
            result = { outcome: "claimed", claim: next, delivery: merged };
            return { deliveryRevert: next };
        }
    );
    if (claimed === null) {
        return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const reserved = result as Claim;
    if (reserved.outcome === "existing") {
        return { ok: true, card: claimed };
    }
    if (reserved.outcome === "refused") {
        return refuse(reserved.code, HTTP_STATUS.CONFLICT);
    }
    const { claim, delivery } = reserved;

    let opened: GithubPullRequest;
    try {
        opened = await openOrFindRevert(client, repositoryOf(board), delivery, {
            retrying,
            body: revertBody(claimed, claim, by.login),
        });
    } catch (error) {
        if (!(error instanceof GithubApiError)) {
            throw error;
        }
        const failure = openErrorCode(error);
        logEvent("github", "delivery-revert-open-failed", {
            boardId: board.id,
            cardId: card.id,
            code: failure.code,
        });
        const { written } = await settleRequest(card.id, claim, {
            pullRequest: null,
            error: { code: failure.code, at: now.toISOString() },
        });
        if (written) {
            await appendBoardUpdate(
                claimed,
                pullRequestEventText.revertFailed(
                    delivery.number,
                    by.login,
                    failure.code
                )
            );
        }
        return refuse(failure.code, failure.status);
    }

    const pullRequest = toCardPullRequest(
        { pullRequest: opened, openedByBoard: true, draftRefused: false },
        by,
        now
    );
    const settled = await settleRequest(card.id, claim, {
        pullRequest,
        error: null,
    });
    if (settled.card === null) {
        return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    if (settled.written) {
        await appendBoardUpdate(
            settled.card,
            pullRequestEventText.revertOpened({
                delivery: delivery.number,
                revert: pullRequest.number,
                login: by.login,
                base: pullRequest.baseRef,
                reason: claim.reason,
            })
        );
    }
    return { ok: true, card: settled.card };
}

/**
 * Merges the revert pull request with the same demands as the delivery one. The card stays in
 * Done, so nothing about its column or its delivery changes.
 */
export async function mergeDeliveryRevert(input: {
    board: Board;
    slug: string;
    expectedHeadSha: string;
    by: RunPerson;
}): Promise<DeliveryRevertResult> {
    const { board, by } = input;
    const card = await cardRepository.findBySlug(board.id, input.slug);
    if (card === null) {
        return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const client = getGithubClient();
    if (client === null) {
        return appNotConfigured();
    }
    const synced = await syncDeliveryRevert({
        board,
        card,
        force: true,
        respectFloor: false,
    });
    if (!synced.ok) {
        return synced;
    }
    const fresh = synced.card;
    const pullRequest = fresh.deliveryRevert?.pullRequest;
    if (!pullRequest || deliveryRevertStatus(fresh) !== "open") {
        return refuse("PULL_REQUEST_NOT_OPEN", HTTP_STATUS.CONFLICT);
    }
    if (pullRequest.headSha !== input.expectedHeadSha) {
        return refuse("PULL_REQUEST_HEAD_CHANGED", HTTP_STATUS.CONFLICT);
    }
    const refusal = pullRequestActionRefusal("merge", {
        pullRequest,
        activeRunId: fresh.activeRunId,
        conflictCommand: undefined,
        requireChecks: pullRequestRequiresChecks(board.config),
    });
    if (refusal !== null) {
        return refuse(refusal, HTTP_STATUS.CONFLICT);
    }
    try {
        const merged = await client.mergePullRequest(
            repositoryOf(board),
            pullRequest.number,
            {
                sha: input.expectedHeadSha,
                method:
                    findPullRequestStage(board.config)?.pullRequest
                        ?.mergeMethod ?? "merge",
            }
        );
        const updated = await writeRevert(
            card.id,
            pullRequest.number,
            (current) => ({
                ...current,
                state: "merged",
                closedAt: new Date().toISOString(),
                closedByLogin: by.login,
                mergeCommitSha: merged.sha ?? current.mergeCommitSha ?? null,
            })
        );
        return { ok: true, card: updated ?? fresh };
    } catch (error) {
        if (!(error instanceof GithubApiError)) {
            throw error;
        }
        logEvent("github", "delivery-revert-merge-failed", {
            boardId: board.id,
            cardId: card.id,
            kind: error.kind,
        });
        await syncDeliveryRevert({
            board,
            card: fresh,
            force: true,
            respectFloor: false,
        });
        const { code, status } = actionErrorCode("merge", error);
        return refuse(code, status);
    }
}
