import { canViewBoard, findPullRequestStage } from "@repo/kanban-contract";
import type { BoardWaitingDTO, UserDTO } from "@repo/sdk/src/types";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { boardMemberRepository } from "@/(shared)/repositories/board-member.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { mapWithConcurrency } from "./map-with-concurrency";

const COUNT_CONCURRENCY = 5;

/**
 * What waits on each board the person can still see. The access is the last stored check,
 * as in the boards list: opening a board is what asks GitHub again.
 */
export async function listWaitingOf(
    profile: UserDTO
): Promise<BoardWaitingDTO[]> {
    const github = profile.github;
    if (!github) {
        return [];
    }
    const members = await boardMemberRepository.listActiveByGithubId(github.id);
    const boards = await boardRepository.listByIds(
        members
            .filter((member) => canViewBoard(member.effectiveRole))
            .map((member) => member.boardId)
    );
    return mapWithConcurrency(boards, COUNT_CONCURRENCY, async (board) => ({
        boardId: board.id,
        ...(await cardRepository.countWaiting(
            board.id,
            findPullRequestStage(board.config)?.key ?? null
        )),
    }));
}
