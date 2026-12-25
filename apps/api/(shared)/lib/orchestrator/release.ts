import {
    cycleBusySlugs,
    isDeliveryReverted,
    isStartOnReleaseDue,
    releasedCards,
    retryBackoffMs,
    stageRunnersOf,
} from "@repo/kanban-contract";
import type { BoardDTO, NotificationParamsByType } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { syncBacklog } from "@/(shared)/lib/backlog-sync";
import {
    type BoardNotificationDraft,
    emitBoardNotifications,
} from "@/(shared)/lib/board-notifications";
import { sortCards } from "@/(shared)/lib/card-order";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import { appendBoardUpdate } from "@/(shared)/lib/pull-request/pull-request-events";
import { RELEASE_MAX_ATTEMPTS } from "@/(shared)/mappers/board.mapper";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cycleRepository } from "@/(shared)/repositories/cycle.repository";
import { checkAbsentTrigger } from "./absent-trigger";
import { chooseExecutorFor } from "./executor-choice";
import { type Board, triggerStage } from "./orchestrator";
import { releaseEventText } from "./release-events";

type Outcome = NotificationParamsByType["card_released"]["outcome"];
type ReleaseBoard = Board & Pick<BoardDTO, "name">;
type Mark = NonNullable<CardRecord["startOnRelease"]>;

/** The card changed between the read and the trigger: whoever changed it decided for it. */
const RACE_CODES: ReadonlySet<string> = new Set([
    "CARD_NOT_FOUND",
    "CARD_NOT_READY",
    "CARD_RUN_ACTIVE",
    "CARD_ALREADY_DISCARDED",
]);

type StartResult =
    | { kind: "started"; card: CardRecord }
    | { kind: "refused"; outcome: "role_lost" | "no_executor" | "refused" }
    | { kind: "postponed" }
    | { kind: "ignored" };

async function startMarked(input: {
    board: ReleaseBoard;
    card: CardRecord;
    mark: Mark;
    lastAttempt: boolean;
    now: Date;
}): Promise<StartResult> {
    const { board, card, mark, now } = input;
    const checked = await checkAbsentTrigger(board, mark.githubId, now);
    if (!checked.ok) {
        if (checked.reason === "role_lost") {
            return { kind: "refused", outcome: "role_lost" };
        }
        return input.lastAttempt
            ? { kind: "refused", outcome: "refused" }
            : { kind: "postponed" };
    }
    const stageKey = board.config.stages[0].key;
    const choice = await chooseExecutorFor(
        mark.userId,
        now,
        stageRunnersOf(board.config, stageKey),
        { boardId: board.id, stageKey, requested: "auto" }
    );
    if (!choice.ok) {
        return { kind: "refused", outcome: "no_executor" };
    }
    const result = await triggerStage({
        board,
        slug: card.slug,
        stageKey,
        by: { userId: mark.userId, login: checked.login },
        trigger: "dependency",
        now,
    });
    if (result.ok) {
        return { kind: "started", card: result.card };
    }
    if (RACE_CODES.has(result.code)) {
        return { kind: "ignored" };
    }
    logEvent("orchestrator", "release_start_refused", {
        boardId: board.id,
        cardId: card.id,
        code: result.code,
    });
    return { kind: "refused", outcome: "refused" };
}

function refusalText(
    board: ReleaseBoard,
    outcome: "role_lost" | "no_executor" | "refused",
    login: string
): string {
    const { column } = board.config.stages[0];
    if (outcome === "role_lost") {
        return releaseEventText.roleLost(login);
    }
    return outcome === "no_executor"
        ? releaseEventText.noExecutor(login, column)
        : releaseEventText.refused(column);
}

function releaseDraft(
    card: CardRecord,
    outcome: Outcome,
    dedupeKey: string
): BoardNotificationDraft {
    return {
        type: "card_released",
        dedupeKey,
        card,
        params: { outcome, ownerLogin: card.startOnRelease?.login ?? null },
    };
}

async function emitQuietly(
    board: ReleaseBoard,
    drafts: BoardNotificationDraft[],
    now: Date
): Promise<void> {
    try {
        await emitBoardNotifications(board, drafts, now);
    } catch (error) {
        logEvent("notifications", "board-emit-failed", {
            type: "card_released",
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}

type Attempt = {
    started: Set<string>;
    refused: {
        card: CardRecord;
        mark: Mark;
        outcome: "role_lost" | "no_executor" | "refused";
    }[];
    postponed: CardRecord[];
};

async function startInto(
    attempt: Attempt,
    input: {
        board: ReleaseBoard;
        card: CardRecord;
        lastAttempt: boolean;
        now: Date;
    }
): Promise<void> {
    const { board, card } = input;
    const mark = card.startOnRelease as Mark;
    const result = await startMarked({ ...input, mark });
    if (result.kind === "started") {
        attempt.started.add(card.id);
        await appendBoardUpdate(
            result.card,
            releaseEventText.started(card.spec.dependsOn, mark.login)
        );
    } else if (result.kind === "refused") {
        const { outcome } = result;
        attempt.refused.push({ card, mark, outcome });
        await appendBoardUpdate(card, refusalText(board, outcome, mark.login));
    } else if (result.kind === "postponed") {
        attempt.postponed.push(card);
    }
}

/** One card at a time, in the order of Tasks, so the queue follows it. */
async function startAll(input: {
    board: ReleaseBoard;
    cards: CardRecord[];
    lastAttempt: boolean;
    now: Date;
}): Promise<Attempt> {
    const { board, lastAttempt, now } = input;
    const attempt: Attempt = {
        started: new Set(),
        refused: [],
        postponed: [],
    };
    for (const card of sortCards(input.cards)) {
        try {
            await startInto(attempt, { board, card, lastAttempt, now });
        } catch (error) {
            // The next attempt no longer knows which cards were released now, so a card
            // that throws must not take the notices of the others with it.
            logEvent("orchestrator", "release_card_failed", {
                boardId: board.id,
                cardId: card.id,
                name: error instanceof Error ? error.name : "unknown",
            });
            attempt.postponed.push(card);
        }
    }
    return attempt;
}

/** A refusal is always told; a start only when the card was released now. */
function releaseDrafts(
    released: CardRecord[],
    attempt: Attempt,
    indexSha: string | null
): BoardNotificationDraft[] {
    const refusedIds = new Set(attempt.refused.map(({ card }) => card.id));
    const startedOutcome = (card: CardRecord): Outcome => {
        if (attempt.started.has(card.id)) {
            return "started";
        }
        return card.ready ? "ready" : "approval";
    };
    return [
        ...attempt.refused.map(({ card, mark, outcome }) =>
            releaseDraft(card, outcome, `${card.id}_${mark.at}`)
        ),
        ...released
            .filter((card) => !refusedIds.has(card.id))
            .map((card) =>
                releaseDraft(
                    card,
                    startedOutcome(card),
                    `${card.id}_${indexSha}`
                )
            ),
    ];
}

/** Starts the marked cards that are free and notifies the board about the released ones. */
export async function releaseCards(input: {
    board: ReleaseBoard;
    cards: CardRecord[];
    /** Empty when no sync ran now: an approval or another attempt. */
    released: CardRecord[];
    indexSha: string | null;
    lastAttempt: boolean;
    now: Date;
}): Promise<{ started: number; postponed: CardRecord[] }> {
    const { board, now } = input;
    const marked = input.cards.filter(isStartOnReleaseDue);
    if (input.released.length === 0 && marked.length === 0) {
        return { started: 0, postponed: [] };
    }
    // A pending item has no `cycleId` on its card yet.
    const inCycle = cycleBusySlugs(await cycleRepository.listByBoard(board.id));
    const eligible = (card: CardRecord) =>
        card.cycleId === null && !inCycle.has(card.slug);

    const attempt = await startAll({
        board,
        cards: marked.filter(eligible),
        lastAttempt: input.lastAttempt,
        now,
    });
    await emitQuietly(
        board,
        releaseDrafts(input.released.filter(eligible), attempt, input.indexSha),
        now
    );
    // Cleared after the notice: a crash in between repeats the refusal, and its key holds the duplicate.
    for (const { card, mark } of attempt.refused) {
        await cardRepository.clearStartOnRelease(card.id, mark.at);
    }
    return { started: attempt.started.size, postponed: attempt.postponed };
}

/** The queued slugs whose pull request really delivered: merged into the base, not a discard record. */
function deliveredSlugs(
    cards: CardRecord[],
    queued: string[],
    baseBranch: string
): Set<string> {
    const wanted = new Set(queued);
    return new Set(
        cards
            .filter(
                (card) =>
                    wanted.has(card.slug) &&
                    card.discard === null &&
                    !isDeliveryReverted(card) &&
                    card.pullRequest?.state === "merged" &&
                    card.pullRequest.baseRef === baseBranch
            )
            .map((card) => card.slug)
    );
}

const openTasks = (cards: CardRecord[]) =>
    cards.filter((card) => card.lane === "tasks" && !card.orphan);

const hasDependents = (cards: CardRecord[], delivered: Set<string>) =>
    openTasks(cards).some((card) =>
        card.spec.dependsOn.some((slug) => delivered.has(slug))
    );

const hasBlockedBy = (cards: CardRecord[], delivered: Set<string>) =>
    openTasks(cards).some((card) =>
        card.blockers.some(
            (blocker) =>
                (blocker.reason === "dependency_pending" ||
                    blocker.reason === "dependency_missing") &&
                delivered.has(blocker.slug)
        )
    );

/** A manual backlog or a missing index answers the same on every try. */
const isPermanent = (status: number): boolean =>
    status === HTTP_STATUS.CONFLICT ||
    status === HTTP_STATUS.UNPROCESSABLE_ENTITY;

type ReleaseClaim = NonNullable<
    Awaited<ReturnType<typeof boardRepository.claimReleaseQueue>>
>;

/** The cards after the deliveries reached the backlog, and whether that has to be read again. */
async function readReleased({ board, slugs, attempt }: ReleaseClaim): Promise<{
    cards: CardRecord[];
    released: CardRecord[];
    indexSha: string | null;
    retry: boolean;
}> {
    const cards = await cardRepository.listByBoard(board.id);
    const unread = { cards, released: [], indexSha: null, retry: false };
    const delivered = deliveredSlugs(cards, slugs, board.config.baseBranch);
    const client = getGithubClient();
    // A delivery may have been reverted since the last sync, so a mark that is due is confirmed too.
    const needsSync =
        hasDependents(cards, delivered) || cards.some(isStartOnReleaseDue);
    if (!(client && needsSync)) {
        return unread;
    }
    const synced = await syncBacklog(client, board);
    if (synced.ok) {
        return {
            cards: synced.cards,
            released: releasedCards(synced.before, synced.cards),
            indexSha: synced.indexSha,
            retry: hasBlockedBy(synced.cards, delivered),
        };
    }
    if (isPermanent(synced.response.status)) {
        return unread;
    }
    return {
        ...unread,
        cards:
            attempt < RELEASE_MAX_ATTEMPTS
                ? cards.filter((card) => !isStartOnReleaseDue(card))
                : cards,
        retry: true,
    };
}

async function runReleaseQueue(boardId: string): Promise<void> {
    const claim = await boardRepository.claimReleaseQueue(boardId, new Date());
    if (claim === null) {
        return;
    }
    const { board } = claim;
    const { retry: unread, ...released } = await readReleased(claim);
    const now = new Date();
    const result = await releaseCards({
        board,
        ...released,
        lastAttempt: claim.attempt >= RELEASE_MAX_ATTEMPTS,
        now,
    });
    const retry = unread || result.postponed.length > 0;

    let again: boolean;
    if (retry && claim.attempt < RELEASE_MAX_ATTEMPTS) {
        again = await boardRepository.postponeReleaseQueue(
            boardId,
            claim.slugs,
            new Date(now.getTime() + retryBackoffMs(claim.attempt))
        );
    } else {
        if (retry) {
            logEvent("orchestrator", "release_gave_up", { boardId });
        }
        again = await boardRepository.finishReleaseQueue(boardId, claim.slugs);
    }
    if (again) {
        await runReleaseQueue(boardId);
    }
}

/** Never throws: it runs after a response, and a failure leaves the lease to expire and be retried. */
export async function processReleaseQueue(boardId: string): Promise<void> {
    try {
        await runReleaseQueue(boardId);
    } catch (error) {
        logEvent("orchestrator", "release_failed", {
            boardId,
            name: error instanceof Error ? error.name : "unknown",
        });
    }
}
