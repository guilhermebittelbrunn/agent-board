import { canTriggerStages } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { effectiveRoleOf } from "@/(shared)/mappers/board-member.mapper";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { getGithubClient } from "../github/github-client";
import { GithubApiError, githubErrorCode } from "../github/github-errors";

export type AbsentTriggerCheck =
    | { ok: true; login: string }
    | { ok: false; reason: "role_lost" }
    | { ok: false; reason: "unavailable"; code: string };

/** For a start with no session: the person's role is read from the member and from GitHub again. */
export async function checkAbsentTrigger(
    board: Pick<BoardDTO, "id" | "repository">,
    githubId: string,
    now: Date
): Promise<AbsentTriggerCheck> {
    const member = await boardMemberRepository.findActive(board.id, githubId);
    if (!member) {
        return { ok: false, reason: "role_lost" };
    }
    const client = getGithubClient();
    if (!client) {
        return {
            ok: false,
            reason: "unavailable",
            code: "GITHUB_APP_NOT_CONFIGURED",
        };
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
            : { ok: false, reason: "role_lost" };
    } catch (error) {
        if (error instanceof GithubApiError) {
            return {
                ok: false,
                reason: "unavailable",
                code: githubErrorCode(error).code,
            };
        }
        throw error;
    }
}
