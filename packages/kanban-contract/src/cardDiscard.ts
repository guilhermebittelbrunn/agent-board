import { z } from "zod";
import type { BoardConfig } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import { type CardCycleWork, isIntegratedInCycle } from "./cycleBranch";
import { DISCARD_REASON_MAX } from "./discovery";
import type { CardPullRequest } from "./pullRequest";
import { isSplitDecided } from "./specAuthoring";

export type CardDiscardBy =
    | { kind: "agent"; runId: string; stageKey: string }
    | { kind: "person"; userId: string; login: string };

export type CardDiscard = {
    reason: string;
    /** The stage the card left; `null` when it left Tasks. Reopening goes back to it. */
    stageKey: string | null;
    by: CardDiscardBy;
    at: string;
    /** The card still sits on the `discard.via` stage, waiting for it to finish or for its pull request to close. */
    pending: boolean;
    /** `true` once the record stage finished or its pull request merged, `false` when the pull request closed unmerged, `null` without `discard.via`. */
    recorded: boolean | null;
};

export const CARD_REOPEN_TARGETS = ["stage", "tasks"] as const;
export type CardReopenTarget = (typeof CARD_REOPEN_TARGETS)[number];

export const discardCardSchema = z.object({
    reason: z.string().trim().min(1).max(DISCARD_REASON_MAX),
});

export const reopenCardSchema = z.object({
    target: z.enum(CARD_REOPEN_TARGETS).default("stage"),
});

const DEFAULT_AGENT_REASON = "Descartado pelo agente.";
const HEADING_MARKS = /^[#\s]+/;

/** The first non-empty line of the report, without heading marks, cut to the reason limit. */
export function discardReasonFromSummary(summary: string): string {
    for (const line of summary.split("\n")) {
        const reason = line.replace(HEADING_MARKS, "").trim();
        if (reason !== "") {
            return reason.slice(0, DISCARD_REASON_MAX);
        }
    }
    return DEFAULT_AGENT_REASON;
}

type DiscardableCard = {
    lane: CardLane;
    cycleWork?: Pick<CardCycleWork, "state"> | null;
    activeRunId: string | null;
    pullRequest: Pick<CardPullRequest, "state"> | null;
    discard: Pick<CardDiscard, "pending"> | null;
    split?: { decidedAt: string | null } | null;
};

export function isDiscarding(card: Pick<DiscardableCard, "discard">): boolean {
    return card.discard?.pending === true;
}

export function isDiscardedOrDiscarding(
    card: Pick<DiscardableCard, "lane" | "discard">
): boolean {
    return card.lane === "discarded" || isDiscarding(card);
}

export type CardDiscardRefusal =
    | "CARD_NOT_DISCARDABLE"
    | "CARD_ALREADY_DISCARDED"
    | "CARD_RUN_ACTIVE"
    | "CARD_INTEGRATED_IN_CYCLE"
    | "CARD_HAS_OPEN_PULL_REQUEST";

export function cardDiscardRefusal(
    card: DiscardableCard
): CardDiscardRefusal | null {
    if (isDiscardedOrDiscarding(card)) {
        return "CARD_ALREADY_DISCARDED";
    }
    if (card.lane === "drafts" || card.lane === "done") {
        return "CARD_NOT_DISCARDABLE";
    }
    if (card.activeRunId !== null) {
        return "CARD_RUN_ACTIVE";
    }
    if (isIntegratedInCycle(card)) {
        return "CARD_INTEGRATED_IN_CYCLE";
    }
    if (card.pullRequest?.state === "open") {
        return "CARD_HAS_OPEN_PULL_REQUEST";
    }
    return null;
}

export type CardReopenRefusal =
    | "CARD_NOT_DISCARDED"
    | "CARD_SPLIT_NOT_REOPENABLE"
    | "CARD_RUN_ACTIVE"
    | "CARD_HAS_OPEN_PULL_REQUEST";

export function cardReopenRefusal(
    card: DiscardableCard
): CardReopenRefusal | null {
    if (!isDiscardedOrDiscarding(card)) {
        return "CARD_NOT_DISCARDED";
    }
    if (isSplitDecided(card)) {
        return "CARD_SPLIT_NOT_REOPENABLE";
    }
    if (card.activeRunId !== null) {
        return "CARD_RUN_ACTIVE";
    }
    if (isDiscarding(card) && card.pullRequest?.state === "open") {
        return "CARD_HAS_OPEN_PULL_REQUEST";
    }
    return null;
}

export type ReopenPlacement =
    | { lane: "stage"; stageKey: string }
    | { lane: "tasks" };

/** The stage the card left when it still exists on the board, Tasks otherwise or when asked. */
export function reopenPlacement(
    card: { discard: Pick<CardDiscard, "stageKey"> | null },
    config: Pick<BoardConfig, "stages">,
    target: CardReopenTarget
): ReopenPlacement {
    const origin = card.discard?.stageKey ?? null;
    if (
        target === "stage" &&
        origin !== null &&
        config.stages.some((stage) => stage.key === origin)
    ) {
        return { lane: "stage", stageKey: origin };
    }
    return { lane: "tasks" };
}
