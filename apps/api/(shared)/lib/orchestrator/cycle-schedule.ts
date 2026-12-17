import {
    type CycleScheduleOutcome,
    canEditCycleSchedule,
    canTriggerStages,
    dueScheduleSlot,
    isCycleActive,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { notifyBoardQuietly } from "@/(shared)/lib/board-notifications";
import { sortCards } from "@/(shared)/lib/card-order";
import type { CycleScheduleOwner } from "@/(shared)/mappers/board.mapper";
import { effectiveRoleOf } from "@/(shared)/mappers/board-member.mapper";
import {
    boardRepository,
    type ScheduleRunResult,
} from "@/(shared)/repositories/board.repository";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cycleRepository } from "@/(shared)/repositories/cycle.repository";
import { getGithubClient } from "../github/github-client";
import { GithubApiError, githubErrorCode } from "../github/github-errors";
import { createCycle, isCycleCandidate } from "./cycle";

export type CycleScheduleBoard = Pick<
    BoardDTO,
    "id" | "name" | "config" | "repository" | "stageSettings" | "cycleSchedule"
>;

type ClaimedSchedule = NonNullable<CycleScheduleBoard["cycleSchedule"]>;

/** Runs the board's schedule when a slot is due. Costs no read while nothing is due. */
export async function runDueCycleSchedule(
    board: CycleScheduleBoard,
    now: Date
): Promise<CycleScheduleOutcome | null> {
    const schedule = board.cycleSchedule;
    if (schedule === null) {
        return null;
    }
    const due = dueScheduleSlot({
        schedule,
        lastSlot: schedule.lastRun?.slot ?? null,
        now,
    });
    if (due === null) {
        return null;
    }
    const claimed = await boardRepository.claimCycleScheduleSlot(
        board.id,
        due.slot,
        now
    );
    if (claimed === null) {
        return null;
    }
    const result: ScheduleRunResult =
        due.kind === "missed"
            ? { outcome: "missed" }
            : await startScheduledCycle({
                  board,
                  schedule: claimed.schedule,
                  owner: claimed.owner,
                  slot: due.slot,
                  now,
              });
    await boardRepository.recordCycleScheduleRun(
        board.id,
        due.slot,
        result,
        now
    );
    return result.outcome;
}

type OwnerCheck =
    | { ok: true; login: string }
    | { ok: false; result: ScheduleRunResult };

/** No session at the scheduled time, so the owner's role is read from the member and from GitHub again. */
async function checkOwner(
    board: CycleScheduleBoard,
    owner: CycleScheduleOwner,
    slot: Date,
    now: Date
): Promise<OwnerCheck> {
    const member = await boardMemberRepository.findActive(
        board.id,
        owner.githubId
    );
    const client = getGithubClient();
    if (member && !client) {
        return refused("GITHUB_APP_NOT_CONFIGURED");
    }
    if (!(member && client)) {
        return { ok: false, result: await ownerLost(board, owner, slot, now) };
    }
    try {
        const githubRole = await client.getCollaboratorRole(
            board.repository,
            member.login
        );
        await boardMemberRepository.recordCheck(member.id, {
            githubRole,
            checkedAt: now,
        });
        return canTriggerStages(effectiveRoleOf(member.role, githubRole))
            ? { ok: true, login: member.login }
            : { ok: false, result: await ownerLost(board, owner, slot, now) };
    } catch (error) {
        if (error instanceof GithubApiError) {
            return refused(githubErrorCode(error).code);
        }
        throw error;
    }
}

const refused = (code: string): OwnerCheck => ({
    ok: false,
    result: { outcome: "refused", code },
});

async function ownerLost(
    board: CycleScheduleBoard,
    owner: CycleScheduleOwner,
    slot: Date,
    now: Date
): Promise<ScheduleRunResult> {
    await boardRepository.disableCycleSchedule(board.id, "owner_lost", now);
    const members = await boardMemberRepository.listByBoard(board.id);
    await notifyBoardQuietly(board, {
        type: "cycle_schedule_failed",
        dedupeKey: `${board.id}_${slot.toISOString()}`,
        params: { reason: "owner_lost", code: null, ownerLogin: owner.login },
        recipientIds: members.flatMap((member) =>
            member.userId !== null && canEditCycleSchedule(member.role)
                ? [member.userId]
                : []
        ),
    });
    return { outcome: "owner_lost" };
}

async function startScheduledCycle(input: {
    board: CycleScheduleBoard;
    schedule: ClaimedSchedule;
    owner: CycleScheduleOwner;
    slot: Date;
    now: Date;
}): Promise<ScheduleRunResult> {
    const { board, schedule, owner, slot, now } = input;
    const checked = await checkOwner(board, owner, slot, now);
    if (!checked.ok) {
        return checked.result;
    }
    const cycles = await cycleRepository.listByBoard(board.id);
    if (
        cycles.some(
            (cycle) =>
                cycle.origin === "schedule" && isCycleActive(cycle.status)
        )
    ) {
        return { outcome: "previous_active" };
    }
    const busy = new Set(
        cycles
            .filter((cycle) => isCycleActive(cycle.status))
            .flatMap((cycle) => cycle.items.map((item) => item.slug))
    );
    const slugs = sortCards(await cardRepository.listByBoard(board.id))
        .filter((card) => isCycleCandidate(card) && !busy.has(card.slug))
        .slice(0, schedule.specCount)
        .map((card) => card.slug);
    if (slugs.length === 0) {
        return { outcome: "no_specs" };
    }
    const created = await createCycle({
        board,
        input: {
            slugs,
            options: { ...schedule.options, requestedExecutor: "auto" },
        },
        by: { userId: owner.userId, login: checked.login },
        origin: "schedule",
        now,
    });
    if (!created.ok) {
        await notifyBoardQuietly(board, {
            type: "cycle_schedule_failed",
            dedupeKey: `${board.id}_${slot.toISOString()}`,
            params: {
                reason: "refused",
                code: created.code,
                ownerLogin: checked.login,
            },
            recipientIds: [owner.userId],
        });
        return { outcome: "refused", code: created.code };
    }
    return {
        outcome: created.cycle.status === "queued" ? "queued" : "started",
        cycleId: created.cycle.id,
    };
}
