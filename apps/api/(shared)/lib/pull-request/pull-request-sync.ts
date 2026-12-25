import {
    applyPullRequestSnapshot,
    type CardPullRequest,
    findPullRequestStage,
    MAX_PULL_REQUEST_SYNCS_PER_READ,
    PULL_REQUEST_SYNC_INTERVAL_MS,
    PULL_REQUEST_SYNC_NOW_FLOOR_MS,
    type PullRequestSnapshot,
    pullRequestSnapshotChanged,
    type RunPerson,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { notifyPullRequest } from "@/(shared)/lib/board-notifications";
import {
    type GithubClient,
    type GithubPullRequest,
    getGithubClient,
} from "@/(shared)/lib/github/github-client";
import type { BoardSyncState } from "@/(shared)/mappers/board.mapper";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { syncDeliveryRevert } from "./delivery-revert-state";
import { recordPullRequestClosed } from "./pull-request-closure";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";
import {
    type PullRequestSyncResult,
    readSnapshot,
    repositoryOf,
    syncFailure,
} from "./pull-request-snapshot";

export type { PullRequestSyncResult } from "./pull-request-snapshot";

type Board = Pick<
    BoardDTO,
    "id" | "config" | "repository" | "ownerUserId" | "ownerGithubId"
>;

export type PullRequestSyncInput = {
    board: Board;
    card: CardRecord;
    /** A person asked: the card is written and shows the check even when nothing changed. */
    force: boolean;
    /** Skip the call when this card was read less than the floor ago; an action never does. */
    respectFloor?: boolean;
    /** Who adopts a pull request found on the branch; the board owner when absent. */
    by?: RunPerson;
    now?: Date;
};

// GitHub does not say who closed a pull request without merging, and a merge by the App has no person.
const UNKNOWN_CLOSER_LOGIN = "GitHub";

function adoptedPullRequest(
    remote: GithubPullRequest,
    snapshot: PullRequestSnapshot,
    dispatchAs: RunPerson,
    now: Date
): CardPullRequest {
    return applyPullRequestSnapshot(
        {
            number: remote.number,
            url: remote.url,
            title: remote.title,
            draft: remote.draft,
            state: "open",
            headRef: remote.headRef,
            baseRef: remote.baseRef,
            headSha: remote.headSha,
            commits: remote.commits,
            openedAt: now.toISOString(),
            openedByBoard: false,
            dispatchAs,
            closedAt: null,
            closedByLogin: null,
            nodeId: remote.nodeId,
            mergeability: "unknown",
            behindBy: null,
            checks: [],
            reviews: [],
            commentRunsAt: [],
            unhandledCommentAt: null,
        },
        snapshot
    );
}

async function syncStoredPullRequest(
    input: PullRequestSyncInput & {
        client: GithubClient;
        pullRequest: CardPullRequest;
        now: Date;
    }
): Promise<CardRecord> {
    const { board, card, client, pullRequest, force, now } = input;
    const repo = repositoryOf(board);
    const remote = await client.getPullRequest(repo, pullRequest.number);
    const snapshot = await readSnapshot(
        client,
        repo,
        remote,
        pullRequest.checks
    );
    const changed = pullRequestSnapshotChanged(
        pullRequest,
        applyPullRequestSnapshot(pullRequest, snapshot)
    );
    if (!(changed || force)) {
        return card;
    }
    let wasOpen = false;
    const updated = await cardRepository.updatePullRequest(
        card.id,
        (stored) => {
            if (stored.pullRequest?.number !== pullRequest.number) {
                return null;
            }
            wasOpen = stored.pullRequest.state === "open";
            const next = applyPullRequestSnapshot(stored.pullRequest, snapshot);
            if (
                !(force || pullRequestSnapshotChanged(stored.pullRequest, next))
            ) {
                return null;
            }
            return { pullRequest: next, pullRequestSyncedAt: now };
        }
    );
    if (updated === null) {
        return card;
    }
    if (
        pullRequest.mergeability !== "conflict" &&
        updated.pullRequest?.mergeability === "conflict"
    ) {
        await notifyPullRequest(
            "pr_conflict",
            board,
            updated,
            updated.pullRequest
        );
    }
    if (wasOpen && snapshot.state !== "open") {
        await recordPullRequestClosed(board, updated, {
            number: pullRequest.number,
            merged: snapshot.state === "merged",
            byLogin: snapshot.closedByLogin ?? UNKNOWN_CLOSER_LOGIN,
            wasOpen,
        });
        return (await cardRepository.findById(card.id)) ?? updated;
    }
    return updated;
}

async function adopter(
    board: Board,
    by?: RunPerson
): Promise<RunPerson | null> {
    if (by !== undefined) {
        return by;
    }
    const owner = await boardMemberRepository.findActive(
        board.id,
        board.ownerGithubId
    );
    return owner === null
        ? null
        : { userId: board.ownerUserId, login: owner.login };
}

/**
 * A card on the pull request stage whose opening failed: if the branch already has a pull
 * request, the board adopts it (open) or follows it out of the stage (merged or closed).
 */
async function syncUnopenedPullRequest(
    input: PullRequestSyncInput & { client: GithubClient; now: Date }
): Promise<CardRecord> {
    const { board, card, client, force, now } = input;
    if (card.branch === null) {
        return card;
    }
    const repo = repositoryOf(board);
    const latest = await client.findLatestPullRequest(repo, card.branch);
    if (latest === null) {
        if (!force) {
            return card;
        }
        return (
            (await cardRepository.updatePullRequest(card.id, () => ({
                pullRequestSyncedAt: now,
            }))) ?? card
        );
    }
    const remote = await client.getPullRequest(repo, latest.number);
    const person = await adopter(board, input.by);
    if (person === null) {
        return card;
    }
    const snapshot = await readSnapshot(client, repo, remote, []);
    const pullRequest = adoptedPullRequest(remote, snapshot, person, now);
    const stored = await cardRepository.updatePullRequest(card.id, (current) =>
        current.pullRequest === null
            ? {
                  pullRequest,
                  pullRequestError: null,
                  pullRequestSyncedAt: now,
              }
            : null
    );
    if (stored === null || stored.pullRequest?.number !== pullRequest.number) {
        return stored ?? card;
    }
    if (pullRequest.state === "open") {
        await appendBoardUpdate(
            stored,
            pullRequestEventText.adopted(pullRequest.number)
        );
        return stored;
    }
    await recordPullRequestClosed(board, stored, {
        number: pullRequest.number,
        merged: pullRequest.state === "merged",
        byLogin: pullRequest.closedByLogin ?? UNKNOWN_CLOSER_LOGIN,
        wasOpen: true,
    });
    return (await cardRepository.findById(card.id)) ?? stored;
}

async function syncByCardState(
    input: PullRequestSyncInput & { client: GithubClient; now: Date }
): Promise<CardRecord> {
    const { card } = input;
    const { pullRequest } = card;
    if (pullRequest !== null) {
        return pullRequest.state === "open"
            ? await syncStoredPullRequest({ ...input, pullRequest })
            : card;
    }
    return card.pullRequestError === null
        ? card
        : await syncUnopenedPullRequest(input);
}

/**
 * Reads the card's pull request on GitHub and writes what changed. A failure of GitHub is
 * returned only when a person asked; the automatic check leaves the card as it was. A Firestore
 * quota error always propagates, so the guard answers 503 as it does for any other read.
 */
export async function syncCardPullRequest(
    input: PullRequestSyncInput
): Promise<PullRequestSyncResult> {
    const now = input.now ?? new Date();
    const { board, card, force } = input;
    const stage = findPullRequestStage(board.config);
    if (
        stage === undefined ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key
    ) {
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
        return {
            ok: true,
            card: await syncByCardState({ ...input, client, now }),
        };
    } catch (error) {
        return syncFailure(input, error);
    }
}

const checkedLongAgoFirst = (left: CardRecord, right: CardRecord): number =>
    (left.pullRequestCheckedAt ?? "").localeCompare(
        right.pullRequestCheckedAt ?? ""
    );

const needsCheck = (card: CardRecord): boolean =>
    card.lane === "stage" &&
    (card.pullRequest?.state === "open" ||
        (card.pullRequest === null && card.pullRequestError !== null));

/**
 * The automatic check, run on a board read, a runner poll and the daily cron. Each step that
 * does not apply returns before it reads anything, so a board without a pull request stage, or
 * checked again inside the interval, costs nothing. The board holds the interval, so two reads
 * at once check the cards once. Answers the cards it checked, as they are after the check.
 */
export async function reconcilePullRequests(
    board: Board,
    sync: BoardSyncState | null,
    now: Date
): Promise<CardRecord[]> {
    const stage = findPullRequestStage(board.config);
    if (stage === undefined || getGithubClient() === null) {
        return [];
    }
    const last = sync?.pullRequestCheckedAt ?? null;
    if (
        last !== null &&
        now.getTime() - last.getTime() < PULL_REQUEST_SYNC_INTERVAL_MS
    ) {
        return [];
    }
    const claimed = await boardRepository.claimPullRequestCheck(
        board.id,
        now,
        PULL_REQUEST_SYNC_INTERVAL_MS
    );
    if (!claimed) {
        return [];
    }
    const [staged, reverting] = await Promise.all([
        cardRepository.listByStage(board.id, stage.key),
        cardRepository.listOpenReverts(board.id),
    ]);
    const reverts = new Set(reverting.map((card) => card.id));
    const cards = [...staged.filter(needsCheck), ...reverting]
        .sort(checkedLongAgoFirst)
        .slice(0, MAX_PULL_REQUEST_SYNCS_PER_READ);
    if (cards.length === 0) {
        return [];
    }
    const synced = await Promise.all(
        cards.map((card) => {
            const input = { board, card, force: false, now };
            return reverts.has(card.id)
                ? syncDeliveryRevert(input)
                : syncCardPullRequest(input);
        })
    );
    await cardRepository.markPullRequestChecked(
        cards.map((card) => card.id),
        now
    );
    // The caller starts conflict and checks runs on what comes back, never on a revert.
    return synced.flatMap((result) =>
        result.ok && !reverts.has(result.card.id) ? [result.card] : []
    );
}
