import {
    type BoardActivityDetail,
    boardActivityExpiresAt,
} from "@repo/kanban-contract";
import type {
    BoardActivityActorDTO,
    BoardActivityDTO,
} from "@repo/sdk/src/types";
import db from "../infra/database";
import {
    BOARD_ACTIVITY_TABLE,
    boardActivityMapper,
} from "../mappers/board-activity.mapper";
import {
    BaseRepository,
    type PageRequest,
    type RepositoryPage,
} from "./base.repository";

export type BoardActivityRecordInput = {
    boardId: string;
    actor: BoardActivityActorDTO;
    detail: BoardActivityDetail;
    now: Date;
};

class BoardActivityRepository extends BaseRepository<BoardActivityDTO> {
    constructor() {
        super(db, BOARD_ACTIVITY_TABLE, boardActivityMapper);
    }

    listByBoard(
        boardId: string,
        page: PageRequest
    ): Promise<RepositoryPage<BoardActivityDTO>> {
        return this.paginate(
            this.db.collection(this.table).where("boardId", "==", boardId),
            page
        );
    }

    async append(input: BoardActivityRecordInput): Promise<void> {
        await this.db.collection(this.table).add({
            boardId: input.boardId,
            actor: input.actor,
            detail: input.detail,
            expiresAt: boardActivityExpiresAt(input.now),
            createdAt: input.now,
            updatedAt: input.now,
            deletedAt: null,
        });
    }
}

export const boardActivityRepository = new BoardActivityRepository();
