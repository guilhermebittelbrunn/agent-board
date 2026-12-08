import type { BacklogAuditStatus } from "@repo/kanban-contract";
import db from "../infra/database";
import {
    BACKLOG_AUDIT_TABLE,
    type BacklogAuditPullRequest,
    type BacklogAuditRecord,
    backlogAuditMapper,
} from "../mappers/backlog-audit.mapper";
import { BaseRepository } from "./base.repository";

const byNewest = (
    left: BacklogAuditRecord,
    right: BacklogAuditRecord
): number =>
    right.createdAt.localeCompare(left.createdAt) ||
    right.id.localeCompare(left.id);

class BacklogAuditRepository extends BaseRepository<BacklogAuditRecord> {
    constructor() {
        super(db, BACKLOG_AUDIT_TABLE, backlogAuditMapper);
    }

    /** Equality on `boardId` only, so no composite index; a board keeps a handful of audits. */
    async findLatestByBoard(
        boardId: string
    ): Promise<BacklogAuditRecord | null> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .get();
        const audits = snapshot.docs
            .filter((docSnap) => docSnap.data().deletedAt == null)
            .map((docSnap) => this.toDTO(docSnap.id, docSnap.data()))
            .sort(byNewest);
        return audits[0] ?? null;
    }

    async updatePullRequest(
        id: string,
        patch: {
            status: BacklogAuditStatus;
            pullRequest: BacklogAuditPullRequest;
            checkedAt: Date;
        }
    ): Promise<void> {
        await this.db.collection(this.table).doc(id).update({
            status: patch.status,
            pullRequest: patch.pullRequest,
            pullRequestCheckedAt: patch.checkedAt,
            updatedAt: patch.checkedAt,
        });
    }
}

export const backlogAuditRepository = new BacklogAuditRepository();
