import {
    backlogAuditCommandPath,
    hasBacklogAuditSection,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { githubErrorResponse } from "@/(shared)/lib/github/github-errors";

/**
 * The repository's spec command has to know the audit: without its section the command would
 * treat the run as a single spec and write somewhere else. Answers the refusal to send, or `null`.
 */
export async function auditKitRefusal(
    client: GithubClient,
    board: Pick<BoardDTO, "repository" | "config">
): Promise<Response | null> {
    try {
        const file = await client.readFile(
            board.repository,
            backlogAuditCommandPath(board.config.specAuthoring.command),
            board.config.baseBranch
        );
        if (file !== null && hasBacklogAuditSection(file.content)) {
            return null;
        }
        return Response.json(
            { error: { code: "BACKLOG_AUDIT_KIT_OUTDATED" } },
            { status: HTTP_STATUS.UNPROCESSABLE_ENTITY }
        );
    } catch (error) {
        const response = githubErrorResponse(error);
        if (response === null) {
            throw error;
        }
        return response;
    }
}
