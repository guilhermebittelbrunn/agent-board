import {
    type BoardRole,
    canAnswerQuestions,
    canCommentOnCards,
    canConfigureBoard,
    canEditCycleSchedule,
    canManageMembers,
    canPauseDispatches,
    canPrioritizeCards,
    canTriggerStages,
    canViewBoard,
    type GithubRepoRole,
} from "@repo/kanban-contract";
import type { BoardAccessDTO, BoardDTO, UserDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { BoardSyncState } from "@/(shared)/mappers/board.mapper";
import {
    type BoardMemberRecord,
    effectiveRoleOf,
    type MemberIdentity,
    toBoardAccess,
} from "@/(shared)/mappers/board-member.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { getGithubClient } from "./github/github-client";
import {
    githubAppNotConfiguredResponse,
    githubErrorResponse,
} from "./github/github-errors";
import { guardCache, memberCacheKey } from "./guard-cache";

export type BoardCapability =
    | "view"
    | "manageMembers"
    | "configure"
    | "trigger"
    | "prioritize"
    | "comment"
    | "answer"
    | "pauseDispatches"
    | "editCycleSchedule";

const CAPABILITY_CHECK: Record<
    BoardCapability,
    (role: BoardRole | null) => boolean
> = {
    view: canViewBoard,
    manageMembers: canManageMembers,
    configure: canConfigureBoard,
    trigger: canTriggerStages,
    prioritize: canPrioritizeCards,
    comment: canCommentOnCards,
    answer: canAnswerQuestions,
    pauseDispatches: canPauseDispatches,
    editCycleSchedule: canEditCycleSchedule,
};

/** Same lifetime as the permission cache, so a member costs at most one write per window. */
export const MEMBER_CHECK_TTL_MS = 300_000;

type Refusal = { ok: false; response: Response };

export type BoardAccess =
    | Refusal
    | {
          ok: true;
          board: BoardDTO;
          sync: BoardSyncState;
          member: BoardMemberRecord;
          access: BoardAccessDTO;
      };

const refuse = (code: string, status: number): Refusal => ({
    ok: false,
    response: Response.json({ error: { code } }, { status }),
});

const boardNotFound = () => refuse("BOARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);

/**
 * Who the person is on this board. A board created before members existed gets its owner
 * document here, and a pending invitation for the person's login is claimed.
 */
async function findMembership(
    board: BoardDTO,
    identity: MemberIdentity
): Promise<BoardMemberRecord | null> {
    const active = await boardMemberRepository.findActive(
        board.id,
        identity.github.id
    );
    if (active) {
        return active;
    }

    if (board.ownerUserId === identity.userId) {
        return boardMemberRepository.createOwnerMember(board.id, identity);
    }

    const pending = await boardMemberRepository.findPending(
        board.id,
        identity.github.login
    );
    return pending
        ? boardMemberRepository.activate(pending.id, identity)
        : null;
}

function checkIsStale(
    member: BoardMemberRecord,
    githubRole: GithubRepoRole,
    login: string,
    now: Date
): boolean {
    if (member.githubRole !== githubRole || member.login !== login) {
        return true;
    }
    if (!member.githubRoleCheckedAt) {
        return true;
    }
    return (
        now.getTime() - Date.parse(member.githubRoleCheckedAt) >=
        MEMBER_CHECK_TTL_MS
    );
}

/**
 * The member as of this check. Written before any refusal, so the members screen shows who
 * lost the repository.
 */
async function recordMemberCheck(
    member: BoardMemberRecord,
    githubRole: GithubRepoRole,
    login: string,
    now: Date
): Promise<{ checked: BoardMemberRecord; stale: boolean }> {
    const stale = checkIsStale(member, githubRole, login, now);
    if (stale) {
        await boardMemberRepository.recordCheck(member.id, {
            githubRole,
            checkedAt: now,
            ...(member.login === login ? {} : { login }),
        });
    }
    return {
        stale,
        checked: {
            ...member,
            login,
            loginLower: login.toLowerCase(),
            githubRole,
            effectiveRole: effectiveRoleOf(member.role, githubRole),
            githubRoleCheckedAt: stale
                ? now.toISOString()
                : member.githubRoleCheckedAt,
        },
    };
}

/**
 * Resolves the effective role of the person on a board: the role on the board, capped by
 * the permission on the repository. A non-member gets 404 so the board does not leak, even
 * when they are admin on the repository.
 */
export async function resolveBoardAccess(input: {
    boardId: string;
    profile: UserDTO;
    capability: BoardCapability;
    now?: Date;
}): Promise<BoardAccess> {
    const { profile, capability } = input;
    const now = input.now ?? new Date();

    const found = await boardRepository.findWithSync(input.boardId);
    if (!found) {
        return boardNotFound();
    }
    const { board, sync } = found;
    const github = profile.github;
    if (!github) {
        return boardNotFound();
    }

    const cacheKey = memberCacheKey(board.id, github.id);
    const cachedMember = guardCache.member.get(cacheKey);
    const member =
        cachedMember ??
        (await findMembership(board, { userId: profile.id, github }));
    if (!member) {
        return boardNotFound();
    }

    const client = getGithubClient();
    if (!client) {
        return { ok: false, response: githubAppNotConfiguredResponse() };
    }

    let githubRole: GithubRepoRole;
    try {
        githubRole = await client.getCollaboratorRole(
            board.repository,
            github.login
        );
    } catch (error) {
        const response = githubErrorResponse(error);
        if (!response) {
            throw error;
        }
        return { ok: false, response };
    }

    const { checked, stale } = await recordMemberCheck(
        member,
        githubRole,
        github.login,
        now
    );
    // Rewriting an entry would push its expiry forward, so only a read or a check refreshes it.
    if (!cachedMember || stale) {
        guardCache.member.set(cacheKey, checked);
    }

    if (checked.effectiveRole === null) {
        return refuse("BOARD_REPOSITORY_ACCESS_LOST", HTTP_STATUS.FORBIDDEN);
    }
    if (!CAPABILITY_CHECK[capability](checked.effectiveRole)) {
        return refuse("BOARD_ROLE_INSUFFICIENT", HTTP_STATUS.FORBIDDEN);
    }

    return {
        ok: true,
        board,
        sync,
        member: checked,
        access: toBoardAccess(checked),
    };
}
