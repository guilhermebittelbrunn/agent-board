import {
    cycleReturnStageKey,
    findStageConfig,
    holdsCycleLock,
    type ResolvedAnswer,
    type ReviewCycleDecisionInput,
    type RunPerson,
    SPEC_STAGE_KEY,
} from "@repo/kanban-contract";
import type { BoardDTO, CycleDecisionDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import {
    decisionsOfReport,
    MAX_CYCLE_EVENTS,
} from "@/(shared)/lib/cycle-detail";
import type { CycleRecord } from "@/(shared)/mappers/cycle.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import {
    type ClaimedChange,
    cardEventRepository,
} from "@/(shared)/repositories/card-event.repository";
import { cycleRepository } from "@/(shared)/repositories/cycle.repository";
import type { OrchestratorRefusal } from "./decide";
import { triggerStage } from "./orchestrator";

type Board = Pick<BoardDTO, "id" | "config" | "repository" | "stageSettings">;

const refuse = (code: string, status: number): OrchestratorRefusal => ({
    ok: false,
    code,
    status,
});

type CycleEvents = Awaited<ReturnType<typeof cardEventRepository.listByCycle>>;

type PendingChange = {
    eventId: string;
    index: number;
    stageKey: string | null;
};

/**
 * Sends each card back to the earliest stage among its pending decision changes, once the
 * cycle holds the board no more. A person's stop leaves the changes pending; they apply when
 * the person reviews again.
 */
export async function applyDecisionChanges(
    board: Board,
    cycle: CycleRecord,
    now: Date,
    options: { cardId?: string; includeStopped?: boolean } = {}
): Promise<void> {
    if (holdsCycleLock(cycle)) {
        return;
    }
    if (cycle.endReason === "stopped" && !options.includeStopped) {
        return;
    }
    const events = await cardEventRepository.listByCycle(
        cycle.id,
        MAX_CYCLE_EVENTS
    );
    for (const [cardId, changes] of pendingChangesByCard(
        events,
        options.cardId
    )) {
        await applyToCard({ board, cardId, changes, events, now });
    }
}

function pendingChangesByCard(
    events: CycleEvents,
    onlyCardId: string | undefined
): Map<string, PendingChange[]> {
    const byCard = new Map<string, PendingChange[]>();
    for (const event of events) {
        if (
            event.type !== "report" ||
            (onlyCardId !== undefined && event.cardId !== onlyCardId)
        ) {
            continue;
        }
        const pending = Object.entries(event.decisionReviews)
            .filter(
                ([, review]) =>
                    review.verdict === "change" && review.appliedAt === null
            )
            .map(([key]) => ({
                eventId: event.id,
                index: Number(key),
                stageKey: event.stageKey,
            }));
        if (pending.length > 0) {
            byCard.set(event.cardId, [
                ...(byCard.get(event.cardId) ?? []),
                ...pending,
            ]);
        }
    }
    return byCard;
}

async function applyToCard(input: {
    board: Board;
    cardId: string;
    changes: PendingChange[];
    events: CycleEvents;
    now: Date;
}): Promise<void> {
    const { board, cardId, changes, events, now } = input;
    const card = await cardRepository.findById(cardId);
    const blocked =
        card === null
            ? "CARD_NOT_FOUND"
            : (card.lane === "done" && "CYCLE_DECISION_CARD_DONE") ||
              (card.activeRunId !== null && "CARD_RUN_ACTIVE") ||
              null;
    if (card === null || blocked !== null) {
        await cardEventRepository.releaseDecisionChanges(
            changes,
            blocked ?? "CARD_NOT_FOUND",
            now
        );
        return;
    }
    const claimed = await cardEventRepository.claimDecisionChanges(
        changes,
        now
    );
    if (claimed.length === 0) {
        return;
    }
    const stageKey = cycleReturnStageKey(
        board.config,
        claimed.flatMap(
            (change) =>
                changes.find(
                    (pending) =>
                        pending.eventId === change.eventId &&
                        pending.index === change.index
                )?.stageKey ?? []
        )
    );
    if (stageKey === null) {
        await cardEventRepository.releaseDecisionChanges(
            claimed,
            "CYCLE_DECISION_STAGE_NOT_FOUND",
            now
        );
        return;
    }
    const by = latestReviewer(claimed);
    await writeAnswers(card, claimed, events, by);
    const started = await triggerStage({
        board,
        slug: card.slug,
        stageKey,
        by,
        trigger: "answer",
        now,
    });
    if (!started.ok) {
        await cardEventRepository.releaseDecisionChanges(
            claimed,
            started.code,
            now
        );
    }
}

function latestReviewer(claimed: ClaimedChange[]): RunPerson {
    const latest = claimed.reduce((best, change) =>
        change.at > best.at ? change : best
    );
    return latest.by;
}

/**
 * One answer per report, written before the stage starts so the agent already reads it in
 * `get_card.answers` when the run begins.
 */
async function writeAnswers(
    card: NonNullable<Awaited<ReturnType<typeof cardRepository.findById>>>,
    claimed: ClaimedChange[],
    events: CycleEvents,
    by: RunPerson
): Promise<void> {
    const reports = new Map(
        events.flatMap((event) =>
            event.type === "report" ? [[event.id, event] as const] : []
        )
    );
    for (const [eventId, report] of reports) {
        const mine = claimed.filter((change) => change.eventId === eventId);
        if (mine.length === 0) {
            continue;
        }
        const answers: ResolvedAnswer[] = mine.map((change) => ({
            question: report.decisions[change.index]?.decision ?? "",
            header: "decision",
            choice: { kind: "text", text: change.answer },
        }));
        await cardEventRepository.appendAgentEvent(card, {
            boardId: card.boardId,
            cardId: card.id,
            stageKey: report.stageKey,
            lane: card.lane,
            type: "answer",
            author: { kind: "person", userId: by.userId, login: by.login },
            questionEventId: eventId,
            answers,
        });
    }
}

export type ReviewDecisionOutcome =
    | OrchestratorRefusal
    | { ok: true; decision: CycleDecisionDTO };

/** Records a person's review of one decision; a change applies at once on a cycle that already ended. */
export async function reviewCycleDecision(input: {
    board: Board;
    cycleId: string;
    input: ReviewCycleDecisionInput;
    by: RunPerson;
    now: Date;
}): Promise<ReviewDecisionOutcome> {
    const { board, by, now } = input;
    const review = input.input;
    const cycle = await cycleRepository.findInBoard(board.id, input.cycleId);
    if (cycle === null) {
        return refuse("CYCLE_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const notFound = refuse("CYCLE_DECISION_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    const found = await cardEventRepository.findById(review.eventId);
    if (
        found === null ||
        found.type !== "report" ||
        found.boardId !== board.id
    ) {
        return notFound;
    }
    if (
        review.verdict === "change" &&
        (found.stageKey === null ||
            found.stageKey === SPEC_STAGE_KEY ||
            findStageConfig(board.config, found.stageKey) === undefined)
    ) {
        return refuse(
            "CYCLE_DECISION_STAGE_NOT_FOUND",
            HTTP_STATUS.UNPROCESSABLE_ENTITY
        );
    }
    const written = await cardEventRepository.reviewDecision({
        boardId: board.id,
        cycleId: cycle.id,
        eventId: review.eventId,
        index: review.index,
        review: {
            verdict: review.verdict,
            answer: review.verdict === "change" ? review.answer : null,
            by,
            at: now,
            appliedAt: null,
            applyCode: null,
        },
    });
    if (!written.ok) {
        return refuse(
            written.code,
            written.code === "CYCLE_DECISION_NOT_FOUND"
                ? HTTP_STATUS.NOT_FOUND
                : HTTP_STATUS.CONFLICT
        );
    }
    if (review.verdict === "change" && !holdsCycleLock(cycle)) {
        await applyDecisionChanges(board, cycle, now, {
            cardId: found.cardId,
            includeStopped: true,
        });
    }
    const stored = await cardEventRepository.findById(review.eventId);
    const slug =
        cycle.items.find((item) => item.cardId === found.cardId)?.slug ?? "";
    const decision =
        stored?.type === "report"
            ? decisionsOfReport(stored, slug)[review.index]
            : undefined;
    return decision === undefined ? notFound : { ok: true, decision };
}
