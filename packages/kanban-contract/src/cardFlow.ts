import type { BoardConfig, FlowOrder } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import type { CardLastRun } from "./run";

export type CardFlowDestination =
    | { lane: "tasks" }
    | { lane: "done" }
    | { lane: "stage"; stageKey: string };

export type CardFlowPosition = {
    lane: CardLane;
    stageKey: string | null;
    lastRun: Pick<CardLastRun, "stageKey" | "status" | "outcome"> | null;
};

export type StageOrderRefusal = {
    code: "CARD_STAGE_OUT_OF_ORDER";
    /** The stage the card has to finish before going there. */
    pendingStageKey: string;
};

type FlowConfig = Pick<BoardConfig, "stages"> &
    Partial<Pick<BoardConfig, "flow">>;

/** A stored config the schema no longer accepts may lack `flow`; the default stands in. */
export function flowOrderOf(
    config: Partial<Pick<BoardConfig, "flow">>
): FlowOrder {
    return config.flow?.order ?? "sequential";
}

function finishedWithSuccess(card: CardFlowPosition): boolean {
    return (
        card.lastRun?.stageKey === card.stageKey &&
        card.lastRun.status === "finished" &&
        card.lastRun.outcome === "success"
    );
}

/**
 * How far forward the card may go: Tasks reaches the first stage; a stage reaches itself, or the
 * next one once its last run succeeded. `null` for a lane outside the stage order (Drafts, Done,
 * Discarded) and for a stage that left `board.yml`.
 */
function reachOf(
    card: CardFlowPosition,
    stages: BoardConfig["stages"]
): number | null {
    if (card.lane === "tasks") {
        return 0;
    }
    if (card.lane !== "stage" || card.stageKey === null) {
        return null;
    }
    const index = stages.findIndex((stage) => stage.key === card.stageKey);
    if (index === -1) {
        return null;
    }
    return finishedWithSuccess(card) ? index + 1 : index;
}

function destinationIndex(
    destination: CardFlowDestination,
    stages: BoardConfig["stages"]
): number | null {
    if (destination.lane === "tasks") {
        return -1;
    }
    if (destination.lane === "done") {
        return stages.length;
    }
    const index = stages.findIndex(
        (stage) => stage.key === destination.stageKey
    );
    return index === -1 ? null : index;
}

function isLastStage(
    card: CardFlowPosition,
    stages: BoardConfig["stages"]
): boolean {
    return card.lane === "stage" && stages.at(-1)?.key === card.stageKey;
}

/**
 * Whether the stage order of `board.yml` lets a person take the card there. Going back, to Tasks
 * or to an earlier stage, is always allowed; so is running the same stage again. Done takes a card
 * from Tasks (work done outside the board) or from the last stage.
 */
export function stageOrderRefusal(
    card: CardFlowPosition,
    destination: CardFlowDestination,
    config: FlowConfig
): StageOrderRefusal | null {
    if (flowOrderOf(config) === "free") {
        return null;
    }
    const { stages } = config;
    const reach = reachOf(card, stages);
    const target = destinationIndex(destination, stages);
    if (reach === null || target === null || target <= reach) {
        return null;
    }
    if (
        destination.lane === "done" &&
        (card.lane === "tasks" || isLastStage(card, stages))
    ) {
        return null;
    }
    const pending = stages[reach];
    return pending === undefined
        ? null
        : { code: "CARD_STAGE_OUT_OF_ORDER", pendingStageKey: pending.key };
}
