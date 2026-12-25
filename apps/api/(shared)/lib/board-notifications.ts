import {
    canAnswerQuestions,
    canReplyFromNotification,
    keptCycleItems,
    recommendedReplyOf,
    type StageOutcome,
} from "@repo/kanban-contract";
import {
    type BoardDTO,
    type NotificationParamValue,
    type NotificationType,
    resolveNotificationPreferences,
    type UserDTO,
} from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import type { BoardMemberRecord } from "@/(shared)/mappers/board-member.mapper";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { CycleRecord } from "@/(shared)/mappers/cycle.mapper";
import type { RunnerRecord } from "@/(shared)/mappers/runner.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import {
    type FinishResult,
    runRepository,
} from "@/(shared)/repositories/run.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { userRepository } from "@/(shared)/repositories/user.repository";
import { sendChatNotices } from "./chat-webhook/chat-notices";
import { emitNotificationQuietly } from "./notifications";
import { type PushReplyOffer, pushNotifications } from "./push-notifications";
import { acceptsPush } from "./push-preferences";
import { runAfterResponse } from "./run-after-response";

type NotifiedCard = Pick<CardRecord, "id" | "slug" | "title" | "stageKey">;

/** The board as the caller already holds it; without `name` the board is read once. */
export type NotifiedBoard = Pick<BoardDTO, "id" | "config"> &
    Partial<Pick<BoardDTO, "name">>;

type GithubUser = { login: string; githubId: string | null };

export type BoardNotificationDraft = {
    type: NotificationType;
    /** Unique per occurrence (a run, a pull request head, a discovery), so a replay notifies nobody twice. */
    dedupeKey: string;
    card?: NotifiedCard;
    params?: Record<string, NotificationParamValue>;
    /** Only these members, when present; the board's audience and each one's preferences still apply. */
    recipientIds?: readonly string[];
    /** Left out of the audience: the GitHub account the notice is about. */
    exceptGithubUser?: GithubUser;
    /** Goes out with the push only; the stored notification never carries it. */
    reply?: PushReplyOffer;
};

type Audience = {
    board: Pick<BoardDTO, "id" | "name" | "config">;
    recipients: UserDTO[];
    /** The memberships behind `recipients`. */
    members: BoardMemberRecord[];
    /** Who may answer a question, by user id, as of the last role check. */
    answerers: ReadonlySet<string>;
};

/**
 * Invited members are left out, and so are those whose repository access was checked and
 * lost. A member never checked yet (the owner of a fresh board) still hears from the board.
 */
const reachesBoard = (member: BoardMemberRecord): boolean =>
    member.status === "active" &&
    member.userId !== null &&
    !(member.githubRole !== null && member.effectiveRole === null);

async function resolveNamedBoard(
    board: NotifiedBoard
): Promise<Audience["board"] | null> {
    return board.name === undefined
        ? await boardRepository.findById(board.id)
        : { ...board, name: board.name };
}

async function resolveAudience(named: Audience["board"]): Promise<Audience> {
    const members = await boardMemberRepository.listByBoard(named.id);
    const reached = members.filter(reachesBoard);
    const recipients = await userRepository.findManyByIds(
        reached.map((member) => member.userId as string)
    );
    const answerers = new Set(
        reached
            .filter((member) =>
                canAnswerQuestions(member.effectiveRole ?? member.role)
            )
            .map((member) => member.userId as string)
    );
    return { board: named, recipients, members: reached, answerers };
}

/** The GitHub login can change, so it only decides when one side has no account id. */
const isGithubUser = (member: BoardMemberRecord, user: GithubUser): boolean =>
    member.githubId !== null && user.githubId !== null
        ? member.githubId === user.githubId
        : member.loginLower === user.login.toLowerCase();

function stageTitleOf(
    board: Pick<BoardDTO, "config">,
    stageKey: string | null
): string | null {
    if (stageKey === null) {
        return null;
    }
    return (
        board.config.stages.find((stage) => stage.key === stageKey)?.column ??
        null
    );
}

function paramsFor(
    board: Audience["board"],
    draft: BoardNotificationDraft
): Record<string, NotificationParamValue> {
    const cardParams: Record<string, NotificationParamValue> = draft.card
        ? {
              cardSlug: draft.card.slug,
              cardTitle: draft.card.title,
              stageKey: draft.card.stageKey,
              stageTitle: stageTitleOf(board, draft.card.stageKey),
          }
        : {};
    return {
        ...cardParams,
        ...draft.params,
        boardId: board.id,
        boardName: board.name,
    };
}

/**
 * Notifies every member of the board whose preferences accept each type, and the board's
 * chat channel once per draft. The members and their preferences are read once for all the
 * drafts. Answers how many member notifications it tried to write.
 */
export async function emitBoardNotifications(
    board: NotifiedBoard,
    drafts: BoardNotificationDraft[],
    now: Date = new Date()
): Promise<number> {
    if (drafts.length === 0) {
        return 0;
    }
    const named = await resolveNamedBoard(board);
    if (named === null) {
        return 0;
    }
    const notices = drafts.map((draft) => ({
        type: draft.type,
        dedupeKey: draft.dedupeKey,
        params: paramsFor(named, draft),
    }));
    // Scheduled before the members are read: the channel hears even when that read fails.
    runAfterResponse(() => sendChatNotices(named.id, notices, now));
    const audience = await resolveAudience(named);
    const preferences = new Map(
        audience.recipients.map((profile) => [
            profile.id,
            resolveNotificationPreferences(profile.preferences?.notifications),
        ])
    );
    const writes = drafts.flatMap((draft) => {
        const params = paramsFor(audience.board, draft);
        const { exceptGithubUser } = draft;
        const excluded = new Set(
            exceptGithubUser &&
                audience.members
                    .filter((member) => isGithubUser(member, exceptGithubUser))
                    .map((member) => member.userId)
        );
        return audience.recipients
            .filter(
                (profile) =>
                    (draft.recipientIds?.includes(profile.id) ?? true) &&
                    !excluded.has(profile.id) &&
                    preferences.get(profile.id)?.[draft.type]
            )
            .map((profile) => ({
                userId: profile.id,
                type: draft.type,
                params,
                dedupeKey: draft.dedupeKey,
                reply: audience.answerers.has(profile.id)
                    ? draft.reply
                    : undefined,
            }));
    });
    const results = await Promise.all(
        writes.map((write) => emitNotificationQuietly(write, now))
    );
    runAfterResponse(() =>
        pushNotifications(
            writes.filter((write, index) => {
                const accepted = preferences.get(write.userId);
                return (
                    results[index] === "created" &&
                    accepted !== undefined &&
                    acceptsPush(accepted, write.type, now)
                );
            }),
            now
        )
    );
    return writes.length;
}

/** A notification is a side effect: whatever fails here is logged and the caller goes on. */
async function quietly(
    type: NotificationType,
    work: () => Promise<unknown>
): Promise<void> {
    try {
        await work();
    } catch (error) {
        logEvent("notifications", "board-emit-failed", {
            type,
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}

export function notifyBoardQuietly(
    board: NotifiedBoard,
    draft: BoardNotificationDraft
): Promise<void> {
    return quietly(draft.type, () => emitBoardNotifications(board, [draft]));
}

type StageResultType = Extract<
    NotificationType,
    "stage_failed" | "stage_finished" | "waiting_input" | "retry_scheduled"
>;

/** The notice a finished run deserves, judged from where the card ended up. */
export function stageResultType(input: {
    outcome: StageOutcome;
    retried: boolean;
    waitingUsageLimit?: boolean;
    cardState: CardRecord["state"];
}): StageResultType | null {
    if (input.waitingUsageLimit) {
        return null;
    }
    if (input.retried) {
        return "retry_scheduled";
    }
    if (input.cardState === "waiting_input") {
        return "waiting_input";
    }
    if (input.cardState === "failed" || input.outcome === "failed") {
        return "stage_failed";
    }
    return input.outcome === "success" ? "stage_finished" : null;
}

/** The result of a finished run, plus `card_moved` when the card changed column. */
export function stageResultDrafts(input: {
    board: Pick<BoardDTO, "config">;
    card: NotifiedCard & Pick<CardRecord, "state" | "lane" | "lastRun">;
    runId: string;
    outcome: StageOutcome;
    retries: number;
    retried: boolean;
    waitingUsageLimit?: boolean;
    maxStageRetries: number;
}): BoardNotificationDraft[] {
    const { card } = input;
    const ranStage =
        card.lastRun?.id === input.runId
            ? card.lastRun.stageKey
            : card.stageKey;
    const notifiedCard = { ...card, stageKey: ranStage };
    const drafts: BoardNotificationDraft[] = [];
    const type = stageResultType({
        outcome: input.outcome,
        retried: input.retried,
        waitingUsageLimit: input.waitingUsageLimit,
        cardState: card.state,
    });
    if (type !== null) {
        drafts.push({
            type,
            dedupeKey: input.runId,
            card: notifiedCard,
            params: input.retried
                ? {
                      attempt: input.retries + 1,
                      maxAttempts: input.maxStageRetries + 1,
                  }
                : undefined,
        });
    }
    const moved =
        !input.retried && (card.lane !== "stage" || card.stageKey !== ranStage);
    if (moved) {
        drafts.push({
            type: "card_moved",
            dedupeKey: input.runId,
            card: notifiedCard,
            params: {
                toStageTitle: stageTitleOf(input.board, card.stageKey),
                toLane: card.lane,
            },
        });
    }
    return drafts;
}

const MS_PER_HOUR = 3_600_000;
const RUNNER_OFFLINE_NOTICE_WINDOW_HOURS = 6;

/** One notice per board, person and window, so a cycle stalled overnight is not one notice per stage. */
export const RUNNER_OFFLINE_NOTICE_WINDOW_MS =
    RUNNER_OFFLINE_NOTICE_WINDOW_HOURS * MS_PER_HOUR;

export const runnerOfflineDedupeKey = (boardId: string, now: Date): string =>
    `${boardId}_${Math.floor(now.getTime() / RUNNER_OFFLINE_NOTICE_WINDOW_MS)}`;

const lastSeenRunner = (runners: RunnerRecord[]): RunnerRecord | null =>
    runners.reduce<RunnerRecord | null>(
        (latest, runner) =>
            latest === null || runner.lastSeenAt > latest.lastSeenAt
                ? runner
                : latest,
        null
    );

/** Only whoever triggered the run hears it: only their own runner could have taken it. */
async function runnerOfflineDraft(input: {
    board: Pick<BoardDTO, "id">;
    card: NotifiedCard & Pick<CardRecord, "lastRun">;
    runId: string;
    now: Date;
}): Promise<BoardNotificationDraft | null> {
    const { lastRun } = input.card;
    if (lastRun?.id !== input.runId || lastRun.endReason !== "no_runner") {
        return null;
    }
    const run = await runRepository.findById(input.runId);
    if (run === null) {
        return null;
    }
    const runners = await runnerRepository.listByUser(run.triggeredBy.userId);
    return {
        type: "runner_offline",
        dedupeKey: runnerOfflineDedupeKey(input.board.id, input.now),
        card: { ...input.card, stageKey: lastRun.stageKey },
        recipientIds: [run.triggeredBy.userId],
        params: { runnerName: lastSeenRunner(runners)?.name ?? null },
    };
}

/** The recommended answer of the card's only open question, when the push may carry it. */
async function replyOfferFor(card: CardRecord): Promise<PushReplyOffer | null> {
    if (!(canReplyFromNotification(card) && card.pendingAsk)) {
        return null;
    }
    const event = await cardEventRepository.findById(card.pendingAsk.eventId);
    const recommended =
        event?.type === "question" ? recommendedReplyOf(event.questions) : null;
    return (
        recommended && {
            boardId: card.boardId,
            cardId: card.id,
            questionEventId: card.pendingAsk.eventId,
            ...recommended,
        }
    );
}

/**
 * Called once per finished card run. Reads the card as the run left it (its `lastRun` says
 * which stage ran), then the board's audience once for every notice the run produced.
 */
export function notifyStageResult(input: {
    board: NotifiedBoard;
    /** The retry limit in force on the board, which may override the one in `board.yml`. */
    maxStageRetries: number;
    runId: string;
    outcome: StageOutcome;
    result: Extract<FinishResult, { ignored: false }>;
    now?: Date;
}): Promise<void> {
    return quietly("stage_finished", async () => {
        const now = input.now ?? new Date();
        const card = await cardRepository.findById(input.result.cardId);
        if (card === null) {
            return;
        }
        const offline = await runnerOfflineDraft({
            board: input.board,
            card,
            runId: input.runId,
            now,
        }).catch((error: unknown) => {
            logEvent("notifications", "board-emit-failed", {
                type: "runner_offline",
                reason: error instanceof Error ? error.name : "unknown",
            });
            return null;
        });
        const reply = await replyOfferFor(card).catch((error: unknown) => {
            logEvent("notifications", "board-emit-failed", {
                type: "waiting_input",
                reason: error instanceof Error ? error.name : "unknown",
            });
            return null;
        });
        const stageDrafts = stageResultDrafts({
            board: input.board,
            card,
            runId: input.runId,
            outcome: input.outcome,
            retries: input.result.retries,
            retried: input.result.next?.trigger === "retry",
            waitingUsageLimit: input.result.next?.trigger === "usage_limit",
            maxStageRetries: input.maxStageRetries,
        });
        const drafts =
            reply === null
                ? stageDrafts
                : stageDrafts.map((draft) =>
                      draft.type === "waiting_input"
                          ? { ...draft, reply }
                          : draft
                  );
        await emitBoardNotifications(
            input.board,
            offline === null ? drafts : [...drafts, offline],
            now
        );
    });
}

export function notifyPullRequest(
    type: Extract<NotificationType, "pr_opened" | "pr_conflict" | "pr_merged">,
    board: NotifiedBoard,
    card: NotifiedCard,
    pullRequest: { number: number; headSha?: string | null }
): Promise<void> {
    return notifyBoardQuietly(board, {
        type,
        dedupeKey:
            type === "pr_conflict" && pullRequest.headSha
                ? `${card.id}_${pullRequest.number}_${pullRequest.headSha}`
                : `${card.id}_${pullRequest.number}`,
        card,
        params: { prNumber: pullRequest.number },
    });
}

/** Everyone but the reviewer hears an approval or a change request. */
export function notifyPullRequestReviewed(
    board: NotifiedBoard,
    card: NotifiedCard,
    review: {
        dedupeKey: string;
        number: number;
        state: "approved" | "changes_requested";
        reviewer: GithubUser;
    }
): Promise<void> {
    return notifyBoardQuietly(board, {
        type: "pr_reviewed",
        dedupeKey: review.dedupeKey,
        card,
        exceptGithubUser: review.reviewer,
        params: {
            prNumber: review.number,
            reviewerLogin: review.reviewer.login,
            reviewState: review.state,
        },
    });
}

/** Whoever triggered the last stage hears it; a card that never ran falls back to who opened the pull request. */
export function notifyBaseChecksFailed(
    board: NotifiedBoard,
    card: NotifiedCard & Pick<CardRecord, "lastRun" | "pullRequest">
): Promise<void> {
    return quietly("base_checks_failed", async () => {
        const { pullRequest } = card;
        if (!pullRequest?.baseCheckFailure) {
            return;
        }
        const run = card.lastRun
            ? await runRepository.findById(card.lastRun.id)
            : null;
        const recipient =
            run?.triggeredBy.userId ?? pullRequest.dispatchAs.userId;
        await emitBoardNotifications(board, [
            {
                type: "base_checks_failed",
                dedupeKey: `${card.id}_${pullRequest.mergeCommitSha}`,
                card,
                recipientIds: [recipient],
                params: {
                    prNumber: pullRequest.number,
                    checkName: pullRequest.baseCheckFailure.name,
                },
            },
        ]);
    });
}

export function notifyDiscoveryFinished(input: {
    board: NotifiedBoard;
    discoveryId: string | null;
    outcome: StageOutcome;
}): Promise<void> {
    const { discoveryId } = input;
    if (discoveryId === null) {
        return Promise.resolve();
    }
    return quietly("discovery_finished", async () => {
        const discovery = await discoveryRepository.findById(discoveryId);
        await emitBoardNotifications(input.board, [
            {
                type: "discovery_finished",
                dedupeKey: discoveryId,
                params: {
                    discoveryId,
                    proposals: discovery?.proposals.length ?? 0,
                    failed: input.outcome !== "success",
                },
            },
        ]);
    });
}

/** A cycle a person stopped needs no notice: whoever stopped it already knows. */
export function notifyCycleFinished(
    board: NotifiedBoard,
    cycle: Pick<CycleRecord, "id" | "endReason" | "items">
): Promise<void> {
    if (cycle.endReason === "stopped") {
        return Promise.resolve();
    }
    return notifyBoardQuietly(board, {
        type: "cycle_finished",
        dedupeKey: cycle.id,
        params: {
            cycleId: cycle.id,
            done: cycle.items.filter((item) => item.status === "done").length,
            total: keptCycleItems(cycle.items).length,
            failed: cycle.endReason !== "completed",
        },
    });
}
