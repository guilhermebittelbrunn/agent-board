import {
    applyPullRequestEvent,
    applyPullRequestSnapshot,
    type CardPullRequest,
    type DeliveryRevert,
    deliveryRevertStatus,
    PULL_REQUEST_SYNC_NOW_FLOOR_MS,
    type PullRequestEvent,
    pullRequestSnapshotChanged,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";
import {
    type PullRequestSyncResult,
    readSnapshot,
    repositoryOf,
    syncFailure,
} from "./pull-request-snapshot";

type Board = Pick<BoardDTO, "id" | "repository">;

/** Says on the timeline how the revert pull request ended; only the write that closed it calls. */
async function recordRevertClosed(
    card: CardRecord,
    revert: DeliveryRevert,
    closure: { number: number; merged: boolean; byLogin: string }
): Promise<void> {
    await appendBoardUpdate(
        card,
        closure.merged
            ? pullRequestEventText.revertMerged({
                  delivery: revert.deliveryNumber,
                  revert: closure.number,
                  login: closure.byLogin,
                  requestedBy: revert.requestedBy.login,
              })
            : pullRequestEventText.revertClosed(
                  revert.deliveryNumber,
                  closure.number,
                  closure.byLogin
              )
    );
}

/**
 * Changes the stored revert pull request and records its closure. `update` answers `null` to
 * leave the card as it is; a card whose revert is another pull request is never written.
 */
export async function writeRevert(
    cardId: string,
    number: number,
    update: (pullRequest: CardPullRequest) => CardPullRequest | null
): Promise<CardRecord | null> {
    let wasOpen = false;
    let written = false;
    const updated = await cardRepository.updatePullRequest(cardId, (stored) => {
        const revert = stored.deliveryRevert;
        written = false;
        if (revert?.pullRequest?.number !== number) {
            return null;
        }
        wasOpen = revert.pullRequest.state === "open";
        const next = update(revert.pullRequest);
        if (next === null) {
            return null;
        }
        written = true;
        return {
            deliveryRevert: { ...revert, pullRequest: next },
            pullRequestSyncedAt: new Date(),
        };
    });
    const revert = updated?.deliveryRevert;
    const pullRequest = revert?.pullRequest;
    if (
        updated &&
        revert &&
        pullRequest &&
        written &&
        wasOpen &&
        pullRequest.state !== "open"
    ) {
        await recordRevertClosed(updated, revert, {
            number,
            merged: pullRequest.state === "merged",
            byLogin: pullRequest.closedByLogin ?? "GitHub",
        });
    }
    return updated;
}

/**
 * A webhook about a revert pull request only keeps its state up to date: it never settles the
 * card, runs the comment command or fixes checks.
 */
export async function applyDeliveryRevertEvent(
    card: CardRecord,
    number: number,
    event: PullRequestEvent
): Promise<boolean> {
    if (event.kind === "comment") {
        return false;
    }
    const updated = await writeRevert(card.id, number, (pullRequest) =>
        applyPullRequestEvent(pullRequest, event)
    );
    return updated !== null;
}

/** Reads the open revert pull request on GitHub, as the sync of the card's own one does. */
export async function syncDeliveryRevert(input: {
    board: Board;
    card: CardRecord;
    force: boolean;
    respectFloor?: boolean;
    now?: Date;
}): Promise<PullRequestSyncResult> {
    const { board, card, force } = input;
    const now = input.now ?? new Date();
    const pullRequest = card.deliveryRevert?.pullRequest;
    if (!pullRequest || deliveryRevertStatus(card) !== "open") {
        return { ok: true, card };
    }
    const client = getGithubClient();
    if (client === null) {
        return force
            ? {
                  ok: false,
                  code: "GITHUB_APP_NOT_CONFIGURED",
                  status: HTTP_STATUS.SERVICE_UNAVAILABLE,
              }
            : { ok: true, card };
    }
    if (force && (input.respectFloor ?? true)) {
        const claimed = await cardRepository.claimPullRequestSync(
            card.id,
            now,
            PULL_REQUEST_SYNC_NOW_FLOOR_MS
        );
        if (!claimed) {
            return { ok: true, card };
        }
    }
    try {
        const repo = repositoryOf(board);
        const remote = await client.getPullRequest(repo, pullRequest.number);
        const snapshot = await readSnapshot(
            client,
            repo,
            remote,
            pullRequest.checks
        );
        // A merge or a close stored while GitHub was being read is newer than this snapshot.
        const changes = (current: CardPullRequest) => {
            if (current.state !== "open") {
                return null;
            }
            const next = applyPullRequestSnapshot(current, snapshot);
            return force || pullRequestSnapshotChanged(current, next)
                ? next
                : null;
        };
        if (changes(pullRequest) === null) {
            return { ok: true, card };
        }
        const updated = await writeRevert(card.id, pullRequest.number, changes);
        return { ok: true, card: updated ?? card };
    } catch (error) {
        return syncFailure(input, error);
    }
}
