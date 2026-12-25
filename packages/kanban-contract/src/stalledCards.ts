import type { CardLane } from "./boardLanes";
import type { CardActiveRun, CardLastRun } from "./run";

const ONE_DAY = 1;
const THREE_DAYS = 3;
const ONE_WEEK = 7;
const TWO_WEEKS = 14;
export const STALLED_DAYS = [ONE_DAY, THREE_DAYS, ONE_WEEK, TWO_WEEKS] as const;
export type StalledDays = (typeof STALLED_DAYS)[number];
export const DEFAULT_STALLED_DAYS: StalledDays = THREE_DAYS;

export function isStalledDays(value: unknown): value is StalledDays {
    return STALLED_DAYS.some((days) => days === value);
}

const DAY_MS = 86_400_000;
const LANES_IN_PROGRESS: ReadonlySet<CardLane> = new Set(["drafts", "stage"]);

export type StalledCardInput = {
    lane: CardLane;
    createdAt: string;
    movedAt: string | null;
    lastRun: Pick<CardLastRun, "finishedAt"> | null;
    activeRun?: Pick<CardActiveRun, "claimedAt" | "startedAt"> | null;
    pullRequest: { openedAt: string } | null;
};

export type StalledCard<Card extends StalledCardInput> = {
    card: Card;
    lastMovementAt: string;
    /** Whole 24-hour days since the last movement. */
    days: number;
};

/**
 * `updatedAt` is left out on purpose: a merge on the base branch, a backlog sync and the end
 * of a cycle write it on cards nobody touched, so a forgotten card would look active.
 */
function lastMovementMs(card: StalledCardInput): number {
    const instants = [
        card.createdAt,
        card.movedAt,
        card.lastRun?.finishedAt,
        card.activeRun?.startedAt,
        card.activeRun?.claimedAt,
        card.pullRequest?.openedAt,
    ]
        .map((instant) => (instant ? Date.parse(instant) : Number.NaN))
        .filter(Number.isFinite);
    return Math.max(...instants);
}

/** Drafts and stage cards that have not moved for `days` or more, longest first. */
export function stalledCards<Card extends StalledCardInput>(
    cards: readonly Card[],
    now: Date,
    days: number
): StalledCard<Card>[] {
    return cards
        .filter((card) => LANES_IN_PROGRESS.has(card.lane))
        .map((card) => ({ card, at: lastMovementMs(card) }))
        .filter(
            ({ at }) =>
                Number.isFinite(at) && now.getTime() - at >= days * DAY_MS
        )
        .sort((left, right) => left.at - right.at)
        .map(({ card, at }) => ({
            card,
            lastMovementAt: new Date(at).toISOString(),
            days: Math.floor((now.getTime() - at) / DAY_MS),
        }));
}
