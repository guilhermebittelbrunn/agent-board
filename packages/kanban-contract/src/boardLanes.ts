import type { CardBlocker } from "./backlogApproval";
import type { BoardConfig } from "./boardConfig";

export const CARD_LANES = [
    "drafts",
    "tasks",
    "stage",
    "done",
    "discarded",
] as const;
export type CardLane = (typeof CARD_LANES)[number];

export type BoardStageColumn = {
    id: `stage:${string}`;
    lane: "stage";
    stageKey: string;
    title: string;
    command: string;
    model: string;
    effort: string;
};

export type BoardColumn =
    | { id: "drafts"; lane: "drafts" }
    | { id: "tasks"; lane: "tasks" }
    | BoardStageColumn
    | { id: "done"; lane: "done" };

export const stageColumnId = (stageKey: string): `stage:${string}` =>
    `stage:${stageKey}`;

/** Drafts and Tasks first, one column per stage in the order of `board.yml`, then Done. */
export function boardColumns(config: BoardConfig): BoardColumn[] {
    return [
        { id: "drafts", lane: "drafts" },
        { id: "tasks", lane: "tasks" },
        ...config.stages.map(
            (stage): BoardStageColumn => ({
                id: stageColumnId(stage.key),
                lane: "stage",
                stageKey: stage.key,
                title: stage.column,
                command: stage.command,
                model: stage.model,
                effort: stage.effort,
            })
        ),
        { id: "done", lane: "done" },
    ];
}

/**
 * A card enters Tasks with the ready status, or with the approvable status once the board
 * approved it, and only while nothing blocks it and the spec is still in the backlog.
 */
export function isCardReady(input: {
    status: string;
    backlog: Pick<BoardConfig["backlog"], "readyStatus" | "approvableStatus">;
    approved: boolean;
    blockers: readonly CardBlocker[];
    orphan: boolean;
}): boolean {
    const { status, backlog } = input;
    if (input.orphan || input.blockers.length > 0) {
        return false;
    }
    return (
        status === backlog.readyStatus ||
        (input.approved && status === backlog.approvableStatus)
    );
}

export type BacklogPlacement = { lane: "tasks" | "done"; doneBySync: boolean };

/**
 * Where the sync puts a backlog card, `null` to leave it where it is. Only a new card or one
 * still in Tasks follows the spec status; a card leaves Done on its own only when the sync
 * itself put it there.
 */
export function backlogPlacement(input: {
    lane: CardLane | null;
    doneBySync: boolean;
    delivered: boolean;
    keepDone?: boolean;
}): BacklogPlacement | null {
    const { lane, doneBySync, delivered } = input;
    if (lane === null) {
        return delivered
            ? { lane: "done", doneBySync: true }
            : { lane: "tasks", doneBySync: false };
    }
    if (lane === "tasks" && delivered) {
        return { lane: "done", doneBySync: true };
    }
    if (lane === "done" && doneBySync && !delivered && !input.keepDone) {
        return { lane: "tasks", doneBySync: false };
    }
    return null;
}
