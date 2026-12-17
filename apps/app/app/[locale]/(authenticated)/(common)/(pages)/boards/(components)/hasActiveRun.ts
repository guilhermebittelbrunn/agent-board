import { isEmulated } from "@repo/auth/emulator";
import type { CardDTO } from "@repo/sdk/src/types";

/** How often the board and the card are read again while a stage is queued or running. */
export const ACTIVE_RUN_REFETCH_MS = 15_000;
const MIN_EMULATED_REFETCH_MS = 500;

/**
 * On the emulator the board may poll faster, so each stage of the fake executor shows up in
 * seconds. Anywhere else the value is ignored: a faster poll would multiply Firestore reads.
 */
export function resolveActiveRunRefetchMs(
    raw: string | undefined,
    emulated: boolean
): number {
    const parsed = Number(raw || Number.NaN);
    return emulated &&
        Number.isInteger(parsed) &&
        parsed >= MIN_EMULATED_REFETCH_MS
        ? parsed
        : ACTIVE_RUN_REFETCH_MS;
}

export const activeRunRefetchMs = resolveActiveRunRefetchMs(
    process.env.NEXT_PUBLIC_BOARD_REFETCH_MS,
    isEmulated()
);

const isLive = (card: Pick<CardDTO, "state">) =>
    card.state === "queued" || card.state === "running";

export function hasActiveRun(
    data: Pick<CardDTO, "state"> | Pick<CardDTO, "state">[] | undefined
): boolean {
    if (data === undefined) {
        return false;
    }
    return Array.isArray(data) ? data.some(isLive) : isLive(data);
}

/** The `refetchInterval` of a query of cards: polls only while something runs. */
export const activeRunRefetchInterval = (
    data: Pick<CardDTO, "state"> | Pick<CardDTO, "state">[] | undefined
): number | false => (hasActiveRun(data) ? activeRunRefetchMs : false);

/**
 * The `refetchOnWindowFocus` of a query that polls: one read on coming back while it polls,
 * none for a board where nothing runs.
 */
export const activeRunRefetchOnFocus = (
    data: Pick<CardDTO, "state"> | Pick<CardDTO, "state">[] | undefined
): "always" | false => (hasActiveRun(data) ? "always" : false);

export function countRuns(cards: readonly Pick<CardDTO, "state">[]): {
    running: number;
    queued: number;
} {
    return {
        running: cards.filter((card) => card.state === "running").length,
        queued: cards.filter((card) => card.state === "queued").length,
    };
}
