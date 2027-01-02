import { z } from "zod";
import { MAX_STAGE_DECISIONS } from "./agentContract";
import { type BoardConfig, findPullRequestStage } from "./boardConfig";
import type { CardState } from "./cardState";
import type { CycleBranchPhase, CycleIntegration } from "./cycleBranch";
import { requestedExecutorSchema } from "./requestedExecutor";

export const MAX_CYCLE_SPECS = 10;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const CYCLE_STATUSES = [
    "queued",
    "running",
    "paused",
    "finished",
    "stopped",
] as const;
export type CycleStatus = (typeof CYCLE_STATUSES)[number];

export const CYCLE_END_REASONS = [
    "completed",
    "stopped",
    "item_failed",
] as const;
export type CycleEndReason = (typeof CYCLE_END_REASONS)[number];

export const CYCLE_ITEM_STATUSES = [
    "pending",
    "running",
    "integrating",
    "integrated",
    "done",
    "waiting_input",
    "failed",
    "skipped",
    "stopped",
    "removed",
    "withdrawn",
] as const;
export type CycleItemStatus = (typeof CYCLE_ITEM_STATUSES)[number];

export const CYCLE_ORIGINS = ["manual", "schedule"] as const;
export type CycleOrigin = (typeof CYCLE_ORIGINS)[number];

export const CYCLE_UNTIL = ["testing", "pull_request"] as const;
export type CycleUntil = (typeof CYCLE_UNTIL)[number];

export const CYCLE_ON_FAILURE = ["skip", "stop"] as const;
export type CycleOnFailure = (typeof CYCLE_ON_FAILURE)[number];

export const CYCLE_CONCURRENCY = [1, 2] as const;
export type CycleConcurrency = (typeof CYCLE_CONCURRENCY)[number];

export const cycleOptionsSchema = z.object({
    until: z.enum(CYCLE_UNTIL),
    concurrency: z.union([z.literal(1), z.literal(2)]),
    onFailure: z.enum(CYCLE_ON_FAILURE),
    requestedExecutor: requestedExecutorSchema.default("auto"),
});
export type CycleOptions = z.infer<typeof cycleOptionsSchema>;

export const createCycleInputSchema = z.object({
    slugs: z
        .array(z.string().regex(SLUG))
        .min(1)
        .max(MAX_CYCLE_SPECS)
        .refine((slugs) => new Set(slugs).size === slugs.length, {
            message: "Slugs must be unique",
        }),
    options: cycleOptionsSchema,
});
export type CreateCycleInput = z.infer<typeof createCycleInputSchema>;

/** How an item left the cycle; `running` and `pending` are the states before that. */
export type CycleItemResult = Exclude<
    CycleItemStatus,
    "pending" | "running" | "removed"
>;

export type CycleItemState = {
    slug: string;
    status: CycleItemStatus;
    code: string | null;
    startedAt: string | null;
    endedAt: string | null;
    /** Files the spec changes, copied from its frontmatter when the cycle was created. */
    contendsOn: string[];
    /** Only on a cycle with its own branch, while the task waits to be merged into it. */
    integration?: CycleIntegration | null;
};

/** Building a task or merging it into the cycle branch: both keep the item's slot. */
export const occupiesCycleSlot = (status: CycleItemStatus): boolean =>
    status === "running" || status === "integrating";

export type CycleState<Item extends CycleItemState = CycleItemState> = {
    status: CycleStatus;
    endReason: CycleEndReason | null;
    options: CycleOptions;
    items: Item[];
    /** `null` on a cycle that keeps one pull request per card. */
    branch?: { phase: CycleBranchPhase } | null;
};

export type CycleEvent = {
    slug: string;
    result: CycleItemResult;
    code?: string | null;
};

export type CycleAdvance<Item extends CycleItemState> = {
    cycle: CycleState<Item>;
    /** Slugs to trigger now, in the cycle's order. */
    start: string[];
    /** `true` when this call ended the cycle. */
    ended: boolean;
};

/**
 * The stage where a card stops inside a cycle. `testing` stops on the stage right before the
 * pull request one (the last stage when there is none); `null` lets the card run into the pull
 * request stage, which holds it until the merge anyway.
 */
export function cycleHoldStageKey(
    config: Pick<BoardConfig, "stages">,
    until: CycleUntil
): string | null {
    if (until === "pull_request") {
        return null;
    }
    const pullRequest = findPullRequestStage(config);
    if (pullRequest === undefined) {
        return config.stages.at(-1)?.key ?? null;
    }
    const index = config.stages.findIndex(
        (stage) => stage.key === pullRequest.key
    );
    return config.stages[index - 1]?.key ?? null;
}

/**
 * What a stage result means for the card's cycle item: `null` while another stage of the
 * card was queued, the item's result once the card stops.
 */
export function cycleItemResult(
    card: { state: CardState },
    queuedNext: boolean
): CycleItemResult | null {
    if (queuedNext) {
        return null;
    }
    if (card.state === "waiting_input") {
        return "waiting_input";
    }
    return card.state === "failed" ? "failed" : "done";
}

/** A task measured again keeps its place and what it already failed. */
const queuedIntegration = (
    previous: CycleIntegration | null | undefined,
    at: string
): CycleIntegration => ({
    step: "queued",
    queuedAt: previous?.queuedAt || at,
    gateFailures: previous?.gateFailures ?? 0,
    conflictRuns: previous?.conflictRuns ?? 0,
    headSha: null,
    cycleSha: null,
    error: null,
});

function settle<Item extends CycleItemState>(
    items: Item[],
    event: CycleEvent,
    at: string
): { items: Item[]; settled: boolean } {
    let settled = false;
    const next = items.map((item) => {
        if (item.slug !== event.slug || !occupiesCycleSlot(item.status)) {
            return item;
        }
        settled = true;
        if (event.result === "integrating") {
            return {
                ...item,
                status: event.result,
                integration: queuedIntegration(item.integration, at),
            };
        }
        return {
            ...item,
            status: event.result,
            code: event.code ?? item.code,
            endedAt: at,
            ...(item.integration ? { integration: null } : {}),
        };
    });
    return { items: next, settled };
}

const skipPending = <Item extends CycleItemState>(
    items: Item[],
    at: string
): Item[] =>
    items.map((item) =>
        item.status === "pending"
            ? { ...item, status: "skipped" as const, endedAt: at }
            : item
    );

/**
 * Where the cycle branch stands once nothing is left to build; `null` leaves it as it is. A stopped
 * cycle, or one that ends at Testing, keeps the branch without opening its pull request.
 */
export function cycleBranchPhaseAfter(
    cycle: Pick<CycleState, "status" | "options" | "items" | "branch">
): CycleBranchPhase | null {
    const phase = cycle.branch?.phase;
    if (phase !== "active" && phase !== "finishing") {
        return null;
    }
    const open = cycle.items.some(
        (item) => item.status === "pending" || occupiesCycleSlot(item.status)
    );
    if (open) {
        return null;
    }
    if (!cycle.items.some((item) => item.status === "integrated")) {
        return "discarded";
    }
    return cycle.status === "stopped" || cycle.options.until === "testing"
        ? "ready"
        : "finishing";
}

/** While its branch is being finished the cycle is not over: it keeps its place on the board. */
function withBranchPhase<Item extends CycleItemState>(
    advanced: CycleAdvance<Item>,
    status: CycleStatus
): CycleAdvance<Item> {
    const phase = cycleBranchPhaseAfter(advanced.cycle);
    if (phase === null) {
        return advanced;
    }
    const cycle = {
        ...advanced.cycle,
        branch: { ...advanced.cycle.branch, phase },
    };
    return phase === "finishing"
        ? {
              ...advanced,
              cycle: { ...cycle, status, endReason: null },
              ended: false,
          }
        : { ...advanced, cycle };
}

/**
 * Records an item's result and picks the items that start now. Pure: the caller writes the
 * cycle it returns and triggers `start`. Only `failed` counts as a failure; an item waiting
 * for a person or stopped by one leaves the cycle and the others go on.
 */
export function advanceCycle<Item extends CycleItemState>(
    cycle: CycleState<Item>,
    event: CycleEvent | null,
    at: string
): CycleAdvance<Item> {
    return withBranchPhase(advanceItems(cycle, event, at), cycle.status);
}

function advanceItems<Item extends CycleItemState>(
    cycle: CycleState<Item>,
    event: CycleEvent | null,
    at: string
): CycleAdvance<Item> {
    const settled =
        event === null
            ? { items: cycle.items, settled: false }
            : settle(cycle.items, event, at);
    if (!isCycleDriving(cycle.status)) {
        return {
            cycle: { ...cycle, items: settled.items },
            start: [],
            ended: false,
        };
    }
    if (
        settled.settled &&
        event?.result === "failed" &&
        cycle.options.onFailure === "stop"
    ) {
        return {
            cycle: {
                ...cycle,
                status: "stopped",
                endReason: "item_failed",
                items: skipPending(settled.items, at),
            },
            start: [],
            ended: true,
        };
    }

    const running = settled.items.filter((item) =>
        occupiesCycleSlot(item.status)
    ).length;
    const slots =
        cycle.status === "paused"
            ? 0
            : Math.max(0, cycle.options.concurrency - running);
    const start = pickCycleStarts(settled.items, slots);
    const items = settled.items.map((item) =>
        start.includes(item.slug)
            ? { ...item, status: "running" as const, startedAt: at }
            : item
    );
    const open = items.some(
        (item) => item.status === "pending" || occupiesCycleSlot(item.status)
    );
    if (open) {
        return { cycle: { ...cycle, items }, start, ended: false };
    }
    return {
        cycle: {
            ...cycle,
            status: "finished",
            endReason: "completed",
            items,
        },
        start: [],
        ended: true,
    };
}

const crosses = (a: readonly string[], b: readonly string[]): boolean =>
    a.length > 0 && b.length > 0 && a.some((path) => b.includes(path));

/** The pending items that take the free slots, in cycle order, skipping one whose files cross a busy item's. */
export function pickCycleStarts<Item extends CycleItemState>(
    items: readonly Item[],
    slots: number
): string[] {
    const busy = items.filter((item) => occupiesCycleSlot(item.status));
    const start: string[] = [];
    for (const item of items) {
        if (start.length >= slots) {
            break;
        }
        if (
            item.status !== "pending" ||
            busy.some((other) => crosses(item.contendsOn, other.contendsOn))
        ) {
            continue;
        }
        busy.push(item);
        start.push(item.slug);
    }
    return start;
}

export type CycleContention = {
    slug: string;
    /** Running items that change a file this one changes, in cycle order. */
    with: string[];
};

/** Pending items held back by a running one; empty with concurrency 1, where the order alone decides. */
export function cycleContentions(
    cycle: Pick<CycleState, "options" | "items">
): CycleContention[] {
    if (cycle.options.concurrency === 1) {
        return [];
    }
    const running = cycle.items.filter((item) =>
        occupiesCycleSlot(item.status)
    );
    return cycle.items.flatMap((item) => {
        if (item.status !== "pending") {
            return [];
        }
        const holders = running.filter((other) =>
            crosses(item.contendsOn, other.contendsOn)
        );
        return holders.length === 0
            ? []
            : [{ slug: item.slug, with: holders.map((other) => other.slug) }];
    });
}

/** A queued or running cycle stopped by a person: nothing pending starts, the running stop. */
export function stopCycleItems<Item extends CycleItemState>(
    items: Item[],
    at: string
): Item[] {
    return skipPending(items, at).map((item) =>
        occupiesCycleSlot(item.status)
            ? {
                  ...item,
                  status: "stopped" as const,
                  endedAt: at,
                  ...(item.integration ? { integration: null } : {}),
              }
            : item
    );
}

/** Running or paused: the cycle holds the board, and its cards keep the cycle's rules. */
export const isCycleDriving = (status: CycleStatus): boolean =>
    status === "running" || status === "paused";

export const isCycleActive = (status: CycleStatus): boolean =>
    status === "queued" || isCycleDriving(status);

/** A cycle that ended on a failure still holds the board while an item finishes its stage. */
export const holdsCycleLock = (
    cycle: Pick<CycleState, "status" | "items">
): boolean =>
    isCycleDriving(cycle.status) ||
    cycle.items.some((item) => occupiesCycleSlot(item.status));

const slugSchema = z.string().regex(SLUG);

export const CYCLE_MOVE_DIRECTIONS = ["up", "down"] as const;
export type CycleMoveDirection = (typeof CYCLE_MOVE_DIRECTIONS)[number];
export const MAX_CYCLE_QUEUE_CHANGES = 20;

export const cycleQueueEditSchema = z.discriminatedUnion("action", [
    z.object({
        action: z.literal("move"),
        slug: slugSchema,
        direction: z.enum(CYCLE_MOVE_DIRECTIONS),
        /** The pending item the person saw next to this one; another one there refuses the move. */
        over: slugSchema,
    }),
    z.object({ action: z.literal("remove"), slug: slugSchema }),
]);
export type CycleQueueEdit = z.infer<typeof cycleQueueEditSchema>;

/** Positions count from 1, as the cycle screen shows them. */
export type CycleQueueChange =
    | { kind: "move"; slug: string; from: number; to: number }
    | { kind: "remove"; slug: string };

export type CycleQueueRefusal =
    | "not_found"
    | "started"
    | "left"
    | "order_changed";

export type CycleQueueEditResult<Item extends CycleItemState> =
    | { ok: false; reason: CycleQueueRefusal }
    | { ok: true; items: Item[]; change: CycleQueueChange };

export const keptCycleItems = <Item extends Pick<CycleItemState, "status">>(
    items: readonly Item[]
): Item[] => items.filter((item) => item.status !== "removed");

/** Slugs an active cycle still holds; no other cycle may take them. */
export const cycleBusySlugs = (
    cycles: readonly {
        status: CycleStatus;
        items: readonly Pick<CycleItemState, "slug" | "status">[];
    }[]
): Set<string> =>
    new Set(
        cycles
            .filter((cycle) => isCycleActive(cycle.status))
            .flatMap((cycle) => keptCycleItems(cycle.items))
            .map((item) => item.slug)
    );

/** The pending items right above and below a pending one, the only ones it can trade places with. */
export function pendingNeighbors(
    items: readonly Pick<CycleItemState, "slug" | "status">[],
    slug: string
): Record<CycleMoveDirection, string | null> {
    const pending = items.filter((item) => item.status === "pending");
    const index = pending.findIndex((item) => item.slug === slug);
    return index === -1
        ? { up: null, down: null }
        : {
              up: pending[index - 1]?.slug ?? null,
              down: pending[index + 1]?.slug ?? null,
          };
}

/** Moves or takes out a pending item. A removed one goes to the end, so the positions of the others stay contiguous. */
export function editCycleQueue<Item extends CycleItemState>(
    items: readonly Item[],
    edit: CycleQueueEdit,
    at: string
): CycleQueueEditResult<Item> {
    const index = items.findIndex((entry) => entry.slug === edit.slug);
    const item = items[index];
    if (item === undefined) {
        return { ok: false, reason: "not_found" };
    }
    if (item.status !== "pending") {
        return {
            ok: false,
            reason:
                occupiesCycleSlot(item.status) || item.status === "integrated"
                    ? "started"
                    : "left",
        };
    }
    if (edit.action === "remove") {
        return {
            ok: true,
            items: [
                ...items.filter((other) => other !== item),
                { ...item, status: "removed" as const, endedAt: at },
            ],
            change: { kind: "remove", slug: item.slug },
        };
    }
    const target = items.findIndex((other) => other.slug === edit.over);
    const neighbor = items[target];
    if (
        neighbor === undefined ||
        pendingNeighbors(items, item.slug)[edit.direction] !== edit.over
    ) {
        return { ok: false, reason: "order_changed" };
    }
    const moved = [...items];
    moved[target] = item;
    moved[index] = neighbor;
    return {
        ok: true,
        items: moved,
        change: {
            kind: "move",
            slug: item.slug,
            from: index + 1,
            to: target + 1,
        },
    };
}

export const DECISION_VERDICTS = ["agree", "change"] as const;
export type DecisionVerdict = (typeof DECISION_VERDICTS)[number];
export const MAX_DECISION_ANSWER = 1000;
const MAX_EVENT_ID = 128;

const decisionRef = {
    eventId: z.string().min(1).max(MAX_EVENT_ID),
    index: z
        .number()
        .int()
        .min(0)
        .max(MAX_STAGE_DECISIONS - 1),
};

export const reviewCycleDecisionInputSchema = z.discriminatedUnion("verdict", [
    z.object({ verdict: z.literal("agree"), ...decisionRef }),
    z.object({
        verdict: z.literal("change"),
        ...decisionRef,
        answer: z.string().trim().min(1).max(MAX_DECISION_ANSWER),
    }),
]);
export type ReviewCycleDecisionInput = z.infer<
    typeof reviewCycleDecisionInputSchema
>;

/** The earliest of the stages, in board order; the card goes back there and redoes the rest. */
export function cycleReturnStageKey(
    config: Pick<BoardConfig, "stages">,
    stageKeys: readonly string[]
): string | null {
    const order = config.stages.map((stage) => stage.key);
    let best: number | null = null;
    for (const key of stageKeys) {
        const position = order.indexOf(key);
        if (position !== -1 && (best === null || position < best)) {
            best = position;
        }
    }
    return best === null ? null : (order[best] ?? null);
}

export type CycleDependencyWarning = {
    slug: string;
    dependency: string;
    reason: "same_cycle" | "not_delivered" | "unknown";
};

/** In pick order; a dependency already delivered on the base branch warns nothing. */
export function cycleDependencyWarnings(input: {
    selected: readonly string[];
    cards: readonly {
        slug: string;
        spec: { status: string; dependsOn: readonly string[] };
    }[];
    backlog: Pick<BoardConfig["backlog"], "doneStatus">;
}): CycleDependencyWarning[] {
    const bySlug = new Map(input.cards.map((card) => [card.slug, card]));
    const warnings: CycleDependencyWarning[] = [];
    for (const slug of input.selected) {
        const dependencies = new Set(bySlug.get(slug)?.spec.dependsOn ?? []);
        dependencies.delete(slug);
        for (const dependency of dependencies) {
            const target = bySlug.get(dependency);
            if (target === undefined) {
                warnings.push({ slug, dependency, reason: "unknown" });
            } else if (target.spec.status !== input.backlog.doneStatus) {
                warnings.push({
                    slug,
                    dependency,
                    reason: input.selected.includes(dependency)
                        ? "same_cycle"
                        : "not_delivered",
                });
            }
        }
    }
    return warnings;
}
