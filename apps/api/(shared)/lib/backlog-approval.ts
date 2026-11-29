import {
    type BacklogApprovalRefusal,
    type BoardConfig,
    backlogApprovalRefusal,
    type RunPerson,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { BacklogApprovalDecision } from "@/(shared)/repositories/card.repository";

export const BACKLOG_APPROVAL_ERROR: Record<BacklogApprovalRefusal, string> = {
    not_in_tasks: "CARD_NOT_IN_TASKS",
    orphan: "CARD_SPEC_ORPHAN",
    already_approved: "CARD_SPEC_ALREADY_APPROVED",
    frontmatter_invalid: "CARD_SPEC_FRONTMATTER_INVALID",
    status_blocked: "CARD_SPEC_STATUS_BLOCKED",
    dependency_pending: "CARD_SPEC_DEPENDENCY_PENDING",
    dependency_missing: "CARD_SPEC_DEPENDENCY_MISSING",
    status_not_approvable: "CARD_SPEC_STATUS_NOT_APPROVABLE",
};

/**
 * The board only reads the repository, so the approval stays on the card and the file keeps
 * its status. The sha is the one of the last sync, the version the person saw on the board.
 */
export function planBacklogApproval(input: {
    card: CardRecord;
    config: BoardConfig;
    by: RunPerson;
    order: number;
    now: Date;
}): BacklogApprovalDecision {
    const { card, now, by } = input;
    const refusal = backlogApprovalRefusal(card, input.config.backlog);
    if (refusal) {
        return {
            ok: false,
            code: BACKLOG_APPROVAL_ERROR[refusal],
            status: HTTP_STATUS.CONFLICT,
        };
    }
    return {
        ok: true,
        patch: {
            ready: true,
            order: input.order,
            specApproval: {
                userId: by.userId,
                login: by.login,
                at: now,
                sha: card.spec.sha,
            },
            updatedAt: now,
        },
    };
}
