import { z } from "zod";
import type { CardBlocker } from "./backlogApproval";
import type { CardLane } from "./boardLanes";

export const startOnReleaseInputSchema = z.object({ enabled: z.boolean() });
export type StartOnReleaseInput = z.infer<typeof startOnReleaseInputSchema>;

type ReleaseCard = {
    lane: CardLane;
    orphan: boolean;
    ready: boolean;
    activeRunId: string | null;
    cycleId: string | null;
    blockers: readonly CardBlocker[];
};

/** Only dependencies hold the card: at least one blocker, and all of them about a dependency. */
export function isHeldByDependencies(
    card: Pick<ReleaseCard, "lane" | "orphan" | "blockers">
): boolean {
    return (
        card.lane === "tasks" &&
        !card.orphan &&
        card.blockers.length > 0 &&
        card.blockers.every(
            (blocker) =>
                blocker.reason === "dependency_pending" ||
                blocker.reason === "dependency_missing"
        )
    );
}

/** A marked card the board may start on its own. */
export function isStartOnReleaseDue(
    card: ReleaseCard & { startOnRelease?: object | null }
): boolean {
    return (
        card.startOnRelease != null &&
        card.lane === "tasks" &&
        card.ready &&
        !card.orphan &&
        card.activeRunId === null &&
        card.cycleId === null
    );
}

/** The cards held only by dependencies before a sync that have no blocker left after it. */
export function releasedCards<T extends { id: string } & ReleaseCard>(
    previous: readonly T[],
    current: readonly T[]
): T[] {
    const held = new Set(
        previous.filter(isHeldByDependencies).map((card) => card.id)
    );
    return current.filter(
        (card) =>
            held.has(card.id) &&
            card.lane === "tasks" &&
            !card.orphan &&
            card.blockers.length === 0
    );
}
