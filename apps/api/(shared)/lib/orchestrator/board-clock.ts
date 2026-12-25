import { BOARD_CLOCK_INTERVAL_MS, canViewBoard } from "@repo/kanban-contract";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { after } from "next/server";
import { createTtlCache } from "@/(shared)/lib/guard-cache";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { isClockDue, tickSafely } from "./tick-safely";

/** Spares repeated queries within one instance; the limit itself is the lock on the board. */
const recentLooks = createTtlCache<true>(BOARD_CLOCK_INTERVAL_MS);

/** Moves every board with live runs the person is on; nothing here acts in that person's name. */
async function moveClocksOf(userId: string): Promise<void> {
    const now = new Date();
    const due = (await boardRepository.listWithActiveRuns()).filter(
        ({ sync }) => isClockDue(sync, now)
    );
    if (due.length === 0) {
        return;
    }
    const memberships = await boardMemberRepository.listActiveByUserId(userId);
    const visible = new Set(
        memberships
            .filter((member) => canViewBoard(member.effectiveRole))
            .map((member) => member.boardId)
    );
    for (const { board, sync } of due) {
        if (visible.has(board.id)) {
            await tickSafely(board, sync);
        }
    }
}

export function moveClocksAfterResponse(userId: string): void {
    if (recentLooks.get(userId)) {
        return;
    }
    recentLooks.set(userId, true);
    after(async () => {
        try {
            await moveClocksOf(userId);
        } catch (error) {
            // Only the name: a Firestore message quotes document paths.
            logEvent("orchestrator", "clock_failed", {
                name: error instanceof Error ? error.name : "unknown",
            });
        }
        // Each lock is stamped after the look began: counted from there, the next look would
        // come just short of the interval, find nothing due and cost another minute.
        recentLooks.set(userId, true);
    });
}
