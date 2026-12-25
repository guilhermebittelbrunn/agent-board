import {
    type CardState,
    cardTurn,
    displayCardState,
    hasRequestedChanges,
    isAwaitingApproval,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

export type YourTurnReason =
    | "answer"
    | "rerun"
    | "approve"
    | "merge"
    | "checks"
    | "review";

/** Whose move it is on the card, with what the screen needs to say it. */
export type CardTurnStatus =
    | { kind: "running"; runnerName: string | null }
    | { kind: "usage_limit"; resumeAt: string }
    | { kind: "retry"; inMs: number }
    | { kind: "queued" }
    | { kind: "dispatch_paused" }
    | { kind: "waiting_runner" }
    | { kind: "your_turn"; reason: YourTurnReason }
    | { kind: "failed" }
    | { kind: "pull_request_open" }
    | { kind: "none"; state: CardState };

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

function liveRun(card: CardDTO) {
    return card.activeRun && card.activeRun.id === card.activeRunId
        ? card.activeRun
        : null;
}

function yourTurnReason(card: CardDTO): YourTurnReason {
    if (card.pendingAsk !== null) {
        return "answer";
    }
    if (isAwaitingApproval(card)) {
        return "approve";
    }
    const { pullRequest } = card;
    const escalated =
        card.state === "waiting_input" &&
        pullRequest !== null &&
        pullRequest.headSha !== null &&
        pullRequest.checksEscalatedSha === pullRequest.headSha;
    if (card.state === "waiting_input" && !escalated) {
        return "rerun";
    }
    if (hasRequestedChanges(card)) {
        return "review";
    }
    return escalated ? "checks" : "merge";
}

function waitingRunnerStatus(
    run: ReturnType<typeof liveRun>,
    now: number
): CardTurnStatus {
    const notBefore = run?.notBefore ? Date.parse(run.notBefore) : null;
    if (run?.notBefore && notBefore !== null && notBefore > now) {
        return run.waitsForUsageLimit
            ? { kind: "usage_limit", resumeAt: run.notBefore }
            : { kind: "retry", inMs: notBefore - now };
    }
    if (run?.phase === "queued" && notBefore === null) {
        return { kind: "queued" };
    }
    return { kind: "waiting_runner" };
}

export function cardTurnStatus(
    card: CardDTO,
    now: number,
    options: { dispatchPaused?: boolean; requireChecks?: boolean } = {}
): CardTurnStatus {
    const turn = cardTurn(card, { requireChecks: options.requireChecks });
    const run = liveRun(card);
    if (turn === "runner") {
        return { kind: "running", runnerName: run?.runnerName ?? null };
    }
    if (turn === "waiting_runner") {
        if (options.dispatchPaused && run?.phase === "queued") {
            return { kind: "dispatch_paused" };
        }
        return waitingRunnerStatus(run, now);
    }
    if (turn === "you") {
        return card.state === "failed" && card.pendingAsk === null
            ? { kind: "failed" }
            : { kind: "your_turn", reason: yourTurnReason(card) };
    }
    return waitsOnPullRequest(card)
        ? { kind: "pull_request_open" }
        : { kind: "none", state: displayCardState(card) };
}

/** Stopped in a stage with an open pull request that is not ready to merge yet. */
function waitsOnPullRequest(card: CardDTO): boolean {
    return (
        card.lane === "stage" &&
        card.state === "idle" &&
        card.activeRunId === null &&
        card.pullRequest?.state === "open"
    );
}

/** "em 30 s" up to a minute, then whole minutes rounded up, so it never reads "em 0 min". */
export function retryWhen(
    inMs: number,
    boardsDictionary: BoardsDictionary
): string {
    const turnCopy = boardsDictionary.board.card.turn;
    if (inMs < MINUTE_MS) {
        return fillMessage(turnCopy.inSeconds, {
            seconds: Math.max(1, Math.ceil(inMs / SECOND_MS)),
        });
    }
    return fillMessage(turnCopy.inMinutes, {
        minutes: Math.ceil(inMs / MINUTE_MS),
    });
}

/** A retry counts down on screen, so only a card waiting for one needs a ticking clock. */
export function needsClock(card: CardDTO): boolean {
    return Boolean(liveRun(card)?.notBefore);
}
