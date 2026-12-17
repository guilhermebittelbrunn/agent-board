import {
    type BoardConfig,
    findDiscardStage,
    type StageConfig,
} from "./boardConfig";

export const CARD_STATES = [
    "idle",
    "queued",
    "running",
    "waiting_input",
    "failed",
] as const;
export type CardState = (typeof CARD_STATES)[number];

export const STAGE_OUTCOMES = [
    "success",
    "needs_input",
    "needs_rework",
    "failed",
    "discarded",
] as const;
export type StageOutcome = (typeof STAGE_OUTCOMES)[number];

export type CardPosition = {
    stageKey: string | null;
    state: CardState;
    reworkLoops: number;
    retries: number;
};

/** `pending`: the card waits on the record stage; `final`: it leaves for Discarded. */
export type TransitionResult = CardPosition & { discard?: "pending" | "final" };

export type TransitionInput = {
    config: BoardConfig;
    current: CardPosition & { stageKey: string };
    outcome: StageOutcome;
    approvalGateEnabled: boolean;
    /**
     * The card runs inside a cycle: no approval holds it, and a success on `holdStageKey`
     * leaves it idle there instead of moving on.
     */
    cycle?: { holdStageKey: string | null };
    /** The failure is one the board may run again; read only when `outcome` is `failed`. */
    retryable?: boolean;
    /** The card is waiting on the `discard.via` stage to record its discard. */
    discarding?: boolean;
};

export function canRetryStage(
    retries: number,
    config: Pick<BoardConfig, "limits">
): boolean {
    return retries < config.limits.maxStageRetries;
}

function findStage(config: BoardConfig, key: string): StageConfig {
    const stage = config.stages.find((candidate) => candidate.key === key);
    if (stage === undefined) {
        throw new Error(`Unknown stage "${key}"`);
    }
    return stage;
}

function nextStageKey(config: BoardConfig, key: string): string | null {
    const index = config.stages.findIndex((stage) => stage.key === key);
    return config.stages[index + 1]?.key ?? null;
}

function requiresApproval(stage: StageConfig, gateEnabled: boolean): boolean {
    if (stage.approval === "required") {
        return true;
    }
    return stage.approval === "optional" && gateEnabled;
}

function afterFailure(input: TransitionInput): CardPosition {
    const { config, current } = input;
    if (input.retryable && canRetryStage(current.retries, config)) {
        return { ...current, state: "queued", retries: current.retries + 1 };
    }
    return { ...current, state: "failed" };
}

function resolveDiscard(
    input: TransitionInput,
    stage: StageConfig
): TransitionResult | null {
    const { config, current, outcome } = input;
    const via = findDiscardStage(config);
    const onRecordStage =
        input.discarding === true ||
        (outcome === "discarded" && via?.key === current.stageKey);

    if (outcome === "discarded" && !onRecordStage) {
        return via === undefined
            ? {
                  stageKey: null,
                  state: "idle",
                  reworkLoops: current.reworkLoops,
                  retries: 0,
                  discard: "final",
              }
            : {
                  stageKey: via.key,
                  state: "queued",
                  reworkLoops: current.reworkLoops,
                  retries: 0,
                  discard: "pending",
              };
    }
    if (onRecordStage && (outcome === "success" || outcome === "discarded")) {
        return stage.pullRequest !== undefined
            ? { ...current, state: "idle", retries: 0, discard: "pending" }
            : {
                  stageKey: null,
                  state: "idle",
                  reworkLoops: current.reworkLoops,
                  retries: 0,
                  discard: "final",
              };
    }
    if (input.discarding && outcome === "needs_rework") {
        return { ...current, state: "waiting_input" };
    }
    return null;
}

export function resolveTransition(input: TransitionInput): TransitionResult {
    const { config, current, outcome, approvalGateEnabled } = input;
    const stage = findStage(config, current.stageKey);

    const discard = resolveDiscard(input, stage);
    if (discard !== null) {
        return discard;
    }

    if (outcome === "needs_input") {
        return { ...current, state: "waiting_input" };
    }

    if (outcome === "failed") {
        return afterFailure(input);
    }

    if (outcome === "needs_rework") {
        const canLoop =
            stage.onRework !== undefined &&
            current.reworkLoops < config.limits.maxReworkLoops;
        if (!(canLoop && stage.onRework)) {
            return { ...current, state: "waiting_input" };
        }
        return {
            stageKey: stage.onRework,
            state: "queued",
            reworkLoops: current.reworkLoops + 1,
            retries: 0,
        };
    }

    if (input.cycle && stage.key === input.cycle.holdStageKey) {
        return { ...current, state: "idle", retries: 0 };
    }

    // The pull request stage ends with the merge, not with its command: the card waits there.
    if (stage.pullRequest !== undefined) {
        return { ...current, state: "idle", retries: 0 };
    }

    const next = nextStageKey(config, current.stageKey);
    if (next === null) {
        return {
            stageKey: null,
            state: "idle",
            reworkLoops: current.reworkLoops,
            retries: 0,
        };
    }
    return {
        stageKey: next,
        state:
            !input.cycle && requiresApproval(stage, approvalGateEnabled)
                ? "idle"
                : "queued",
        reworkLoops: current.reworkLoops,
        retries: 0,
    };
}
