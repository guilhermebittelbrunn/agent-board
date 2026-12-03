import type { BoardActivityDetail } from "@repo/kanban-contract";

export type BoardActivityActorDTO = { userId: string; login: string };

export type BoardActivityDTO = {
    id: string;
    boardId: string;
    actor: BoardActivityActorDTO;
    /** `null` when the stored record no longer matches the contract. */
    detail: BoardActivityDetail | null;
    createdAt: string;
};
