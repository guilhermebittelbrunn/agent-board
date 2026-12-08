import { SPEC_STAGE_KEY } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { Board } from "@/(shared)/lib/orchestrator/orchestrator";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";

export const discardEventText = {
    agentRefused: (reason: "byAgent" | "pullRequest") =>
        reason === "byAgent"
            ? "O board recusou o descarte: `discard.byAgent` está desligado neste board."
            : "O board recusou o descarte: o card tem uma PR aberta.",
    recorded: "Registro do descarte concluído; o card foi para Descartados.",
    recordMerged: "Registro do descarte mergeado; o card foi para Descartados.",
    recordClosed:
        "PR fechada sem merge: o card foi para Descartados sem o registro.",
};

export type AgentDiscardRefusal = {
    code: "AGENT_DISCARD_NOT_ALLOWED" | "CARD_HAS_OPEN_PULL_REQUEST";
    status: number;
    note: string;
};

/**
 * What the board refuses when an agent ends its stage as discarded: boards that did not opt in,
 * spec drafts, and a card holding an open pull request outside the record stage. The record
 * stage of a discard already under way may report `discarded`: it counts as its success.
 */
export function agentDiscardRefusal(input: {
    board: Pick<Board, "config">;
    run: Pick<RunRecord, "stageKey">;
    card: Pick<CardRecord, "pullRequest" | "discard">;
}): AgentDiscardRefusal | null {
    const { config } = input.board;
    if (
        input.card.discard?.pending === true &&
        input.run.stageKey === config.discard.via
    ) {
        return null;
    }
    if (!config.discard.byAgent || input.run.stageKey === SPEC_STAGE_KEY) {
        return {
            code: "AGENT_DISCARD_NOT_ALLOWED",
            status: HTTP_STATUS.FORBIDDEN,
            note: discardEventText.agentRefused("byAgent"),
        };
    }
    if (
        input.card.pullRequest?.state === "open" &&
        input.run.stageKey !== config.discard.via
    ) {
        return {
            code: "CARD_HAS_OPEN_PULL_REQUEST",
            status: HTTP_STATUS.CONFLICT,
            note: discardEventText.agentRefused("pullRequest"),
        };
    }
    return null;
}
