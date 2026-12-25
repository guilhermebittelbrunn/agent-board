import type { CardAction, CardEventType } from "./cardEvent";
import type { StageOutcome } from "./cardState";
import { isDeliveryReverted, type RevertibleCard } from "./deliveryRevert";
import type { CardPullRequest } from "./pullRequest";
import {
    type RunEndReason,
    type RunKind,
    type RunStatus,
    type RunTrigger,
    runDurationMs,
} from "./run";

const WEEK_DAYS = 7;
const MONTH_DAYS = 30;

export const FLOW_METRICS_PERIODS = [WEEK_DAYS, MONTH_DAYS] as const;
export type FlowMetricsPeriod = (typeof FLOW_METRICS_PERIODS)[number];
export const DEFAULT_FLOW_METRICS_PERIOD: FlowMetricsPeriod = WEEK_DAYS;

export function isFlowMetricsPeriod(
    value: unknown
): value is FlowMetricsPeriod {
    return FLOW_METRICS_PERIODS.some((period) => period === value);
}

export const INTERVENTION_KINDS = [
    "move",
    "trigger",
    "rerun",
    "continue_stage",
    "stop",
    "cycle_start",
] as const;
export type InterventionKind = (typeof INTERVENTION_KINDS)[number];

/** Every card action is classified; a new action does not compile until it is. */
const CARD_ACTION_GROUP: Record<
    CardAction,
    "intervention" | "approval" | null
> = {
    move: "intervention",
    trigger: "intervention",
    rerun: "intervention",
    continue_stage: "intervention",
    stop: "intervention",
    approve_stage: "approval",
    approve_spec: "approval",
    discard_spec: "approval",
    spec_split: "approval",
    infra_pending_done: null,
    infra_pending_reopened: null,
    suggestion_drafted: null,
    suggestion_dismissed: null,
};

export type PersonEventGroup = "intervention" | "answer" | "approval";

export function personEventGroup(event: {
    type: CardEventType;
    action: CardAction | null;
}): PersonEventGroup | null {
    if (event.type === "answer") {
        return "answer";
    }
    if (event.type === "action" && event.action) {
        return CARD_ACTION_GROUP[event.action];
    }
    return null;
}

/**
 * Runs that keep a card in the stage it is already in. A retry of a failed `/mediate` or a
 * rerun weeks later is not the card reaching the pull request stage again.
 */
const SAME_STAGE_TRIGGERS: ReadonlySet<RunTrigger> = new Set([
    "pr_comment",
    "pr_conflict",
    "pr_checks",
    "retry",
    "usage_limit",
    "rerun",
    "continue",
    "answer",
]);

const DAY_MS = 86_400_000;

export const MAX_FLOW_DELIVERIES = 50;

function dateKeyFormatter(timeZone: string): Intl.DateTimeFormat {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    });
}

/** `YYYY-MM-DD` of the instant in the zone. */
export function zonedDateKey(instant: Date, timeZone: string): string {
    return dateKeyFormatter(timeZone).format(instant);
}

/** The calendar days of the period in the zone, oldest first, ending today. */
export function flowMetricsDays(
    now: Date,
    period: FlowMetricsPeriod,
    timeZone: string
): string[] {
    const today = Date.parse(`${zonedDateKey(now, timeZone)}T00:00:00Z`);
    return Array.from({ length: period }, (_, index) =>
        new Date(today - (period - 1 - index) * DAY_MS)
            .toISOString()
            .slice(0, 10)
    );
}

/** One day more than the period, so the first local day starts after it in any zone. */
export function flowMetricsQueryStart(
    now: Date,
    period: FlowMetricsPeriod
): Date {
    return new Date(now.getTime() - (period + 1) * DAY_MS);
}

export type FlowMetricsRun = {
    kind: RunKind;
    cardId: string;
    stageKey: string;
    trigger: RunTrigger;
    status: RunStatus;
    outcome: StageOutcome | null;
    endReason: RunEndReason | null;
    claimedAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
};
export type FlowMetricsPersonEvent = {
    type: CardEventType;
    action: CardAction | null;
    createdAt: string;
};
export type FlowMetricsDoneCard = {
    id: string;
    slug: string;
    title: string;
    movedAt: string | null;
    doneBySync: boolean;
    deletedAt: string | null;
    pullRequest: Pick<
        CardPullRequest,
        "number" | "url" | "state" | "closedAt"
    > | null;
    deliveryRevert?: RevertibleCard["deliveryRevert"];
};

export type FlowMetricsDelivery = {
    cardId: string;
    slug: string;
    title: string;
    /** When the pull request was merged; when the card reached Done if there is no merged one. */
    deliveredAt: string;
    pullRequest: { number: number; url: string; merged: boolean } | null;
    doneBySync: boolean;
    /** A revert of the pull request was merged; the delivery still counts. */
    reverted: boolean;
    /** Filled by the API from the stage that opens the pull request; `null` without one. */
    observation: string | null;
};
export type FlowMetricsCycleStart = { createdAt: string };

export type FlowStageMetrics = {
    stageKey: string;
    succeeded: number;
    failed: number;
    retries: number;
    retriesSucceeded: number;
    /** `null` when no successful run of the stage has a duration in the period. */
    averageDurationMs: number | null;
};

export type FlowFailureMetrics = {
    stageKey: string;
    endReason: RunEndReason;
    count: number;
};

export type FlowMetrics = {
    period: FlowMetricsPeriod;
    timeZone: string;
    firstDay: string;
    lastDay: string;
    computedAt: string;
    /** A query hit its read ceiling: the counts may be below the real ones. */
    truncated: boolean;
    /** `null` when the board has no pull request stage. */
    reachedPullRequest: number | null;
    done: number;
    interventions: { total: number; byKind: Record<InterventionKind, number> };
    answers: number;
    approvals: number;
    daysWithoutIntervention: number;
    days: number;
    stages: FlowStageMetrics[];
    failures: FlowFailureMetrics[];
    deliveries: FlowMetricsDelivery[];
    /** The list kept only the most recent deliveries, or the read of done cards hit its ceiling. */
    deliveriesTruncated: boolean;
};

export type ComputeFlowMetricsInput = {
    now: Date;
    period: FlowMetricsPeriod;
    timeZone: string;
    stageKeys: readonly string[];
    pullRequestStageKey: string | null;
    runs: readonly FlowMetricsRun[];
    personEvents: readonly FlowMetricsPersonEvent[];
    doneCards: readonly FlowMetricsDoneCard[];
    cycleStarts: readonly FlowMetricsCycleStart[];
    truncated: boolean;
    doneCardsTruncated: boolean;
};

type StageTally = {
    succeeded: number;
    failed: number;
    retries: number;
    retriesSucceeded: number;
    durationSum: number;
    durationCount: number;
};

function emptyTally(): StageTally {
    return {
        succeeded: 0,
        failed: 0,
        retries: 0,
        retriesSucceeded: 0,
        durationSum: 0,
        durationCount: 0,
    };
}

function tallyRun(tally: StageTally, run: FlowMetricsRun): void {
    const succeeded = run.outcome === "success";
    if (succeeded) {
        tally.succeeded += 1;
        const duration = runDurationMs(run);
        if (duration !== null) {
            tally.durationSum += duration;
            tally.durationCount += 1;
        }
    }
    if (run.trigger === "retry") {
        tally.retries += 1;
        tally.retriesSucceeded += succeeded ? 1 : 0;
    }
    if (run.outcome === "failed") {
        tally.failed += 1;
    }
}

function runMetrics(
    runs: readonly FlowMetricsRun[],
    stageKeys: readonly string[],
    pullRequestStageKey: string | null
) {
    const reachedCards = new Set<string>();
    const tallies = new Map<string, StageTally>();
    const failureCounts = new Map<string, FlowFailureMetrics>();
    for (const run of runs) {
        if (
            run.stageKey === pullRequestStageKey &&
            !SAME_STAGE_TRIGGERS.has(run.trigger)
        ) {
            reachedCards.add(run.cardId);
        }
        const tally = tallies.get(run.stageKey) ?? emptyTally();
        tallies.set(run.stageKey, tally);
        tallyRun(tally, run);
        if (run.outcome === "failed") {
            const endReason = run.endReason ?? "agent";
            const key = `${run.stageKey}\u0000${endReason}`;
            const failure = failureCounts.get(key) ?? {
                stageKey: run.stageKey,
                endReason,
                count: 0,
            };
            failure.count += 1;
            failureCounts.set(key, failure);
        }
    }

    const stageOrder = [
        ...stageKeys,
        ...[...tallies.keys()].filter((key) => !stageKeys.includes(key)).sort(),
    ];
    const stageIndex = new Map(stageOrder.map((key, index) => [key, index]));
    return {
        reachedCards: pullRequestStageKey === null ? null : reachedCards.size,
        stages: stageOrder.map((stageKey): FlowStageMetrics => {
            const tally = tallies.get(stageKey) ?? emptyTally();
            return {
                stageKey,
                succeeded: tally.succeeded,
                failed: tally.failed,
                retries: tally.retries,
                retriesSucceeded: tally.retriesSucceeded,
                averageDurationMs:
                    tally.durationCount > 0
                        ? Math.round(tally.durationSum / tally.durationCount)
                        : null,
            };
        }),
        failures: [...failureCounts.values()].sort(
            (a, b) =>
                b.count - a.count ||
                (stageIndex.get(a.stageKey) ?? 0) -
                    (stageIndex.get(b.stageKey) ?? 0)
        ),
    };
}

function personMetrics(
    events: readonly FlowMetricsPersonEvent[],
    cycleStarts: readonly FlowMetricsCycleStart[],
    localDay: (at: string | null) => string | null
) {
    const byKind: Record<InterventionKind, number> = {
        move: 0,
        trigger: 0,
        rerun: 0,
        continue_stage: 0,
        stop: 0,
        cycle_start: 0,
    };
    const interventionDays = new Set<string>();
    let answers = 0;
    let approvals = 0;
    for (const event of events) {
        const day = localDay(event.createdAt);
        const group = personEventGroup(event);
        if (day === null) {
            continue;
        }
        if (group === "answer") {
            answers += 1;
        } else if (group === "approval") {
            approvals += 1;
        } else if (group === "intervention" && event.action) {
            byKind[event.action as InterventionKind] += 1;
            interventionDays.add(day);
        }
    }
    for (const cycle of cycleStarts) {
        const day = localDay(cycle.createdAt);
        if (day !== null) {
            byKind.cycle_start += 1;
            interventionDays.add(day);
        }
    }
    return {
        byKind,
        total: INTERVENTION_KINDS.reduce((sum, kind) => sum + byKind[kind], 0),
        answers,
        approvals,
        interventionDays: interventionDays.size,
    };
}

function flowDeliveries(
    doneCards: readonly FlowMetricsDoneCard[],
    localDay: (at: string | null) => string | null
) {
    const all = doneCards.flatMap((card): FlowMetricsDelivery[] => {
        if (card.deletedAt !== null || card.movedAt === null) {
            return [];
        }
        if (localDay(card.movedAt) === null) {
            return [];
        }
        const { pullRequest } = card;
        const mergedAt =
            pullRequest?.state === "merged" ? pullRequest.closedAt : null;
        return [
            {
                cardId: card.id,
                slug: card.slug,
                title: card.title,
                deliveredAt: mergedAt ?? card.movedAt,
                pullRequest: pullRequest
                    ? {
                          number: pullRequest.number,
                          url: pullRequest.url,
                          merged: mergedAt !== null,
                      }
                    : null,
                doneBySync: card.doneBySync,
                reverted: isDeliveryReverted(card),
                observation: null,
            },
        ];
    });
    all.sort(
        (a, b) =>
            a.deliveredAt.localeCompare(b.deliveredAt) ||
            a.slug.localeCompare(b.slug)
    );
    return {
        deliveries: all.slice(-MAX_FLOW_DELIVERIES),
        cut: all.length > MAX_FLOW_DELIVERIES,
    };
}

export function computeFlowMetrics(
    input: ComputeFlowMetricsInput
): FlowMetrics {
    const { now, period, timeZone } = input;
    const days = flowMetricsDays(now, period, timeZone);
    const daySet = new Set(days);
    const formatter = dateKeyFormatter(timeZone);
    const localDay = (at: string | null): string | null => {
        if (at === null || Number.isNaN(Date.parse(at))) {
            return null;
        }
        const key = formatter.format(new Date(at));
        return daySet.has(key) ? key : null;
    };

    const runs = runMetrics(
        input.runs.filter(
            (run) => run.kind === "card" && localDay(run.finishedAt) !== null
        ),
        input.stageKeys,
        input.pullRequestStageKey
    );
    const delivered = flowDeliveries(input.doneCards, localDay);
    const people = personMetrics(
        input.personEvents,
        input.cycleStarts,
        localDay
    );

    return {
        period,
        timeZone,
        firstDay: days[0] ?? "",
        lastDay: days.at(-1) ?? "",
        computedAt: now.toISOString(),
        truncated: input.truncated,
        reachedPullRequest: runs.reachedCards,
        done: input.doneCards.filter(
            (card) =>
                !card.doneBySync &&
                card.deletedAt === null &&
                localDay(card.movedAt) !== null
        ).length,
        interventions: { total: people.total, byKind: people.byKind },
        answers: people.answers,
        approvals: people.approvals,
        daysWithoutIntervention: days.length - people.interventionDays,
        days: days.length,
        stages: runs.stages,
        failures: runs.failures,
        deliveries: delivered.deliveries,
        deliveriesTruncated: delivered.cut || input.doneCardsTruncated,
    };
}
