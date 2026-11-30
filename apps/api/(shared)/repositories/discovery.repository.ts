import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { DocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import {
    DISCOVERY_TABLE,
    type DiscoveryProposalRecord,
    type DiscoveryRecord,
    discoveryMapper,
    proposalsDocument,
} from "../mappers/discovery.mapper";
import { BaseRepository } from "./base.repository";

export type DiscoveryRefusal = { ok: false; code: string; status: number };

const refuse = (code: string, status: number): DiscoveryRefusal => ({
    ok: false,
    code,
    status,
});

const discoveryNotFound = () =>
    refuse("DISCOVERY_NOT_FOUND", HTTP_STATUS.NOT_FOUND);

export type ProposalPlan =
    | DiscoveryRefusal
    | { ok: true; patch: Partial<DiscoveryProposalRecord> };

export type UpdateProposalResult =
    | DiscoveryRefusal
    | {
          ok: true;
          discovery: DiscoveryRecord;
          proposal: DiscoveryProposalRecord;
      };

export type AddProposalPlan =
    | DiscoveryRefusal
    | { ok: true; proposal: DiscoveryProposalRecord };

export type AddProposalResult =
    | DiscoveryRefusal
    | { ok: true; proposal: DiscoveryProposalRecord; remaining: number };

const byNewest = (left: DiscoveryRecord, right: DiscoveryRecord): number =>
    right.createdAt.localeCompare(left.createdAt) ||
    right.id.localeCompare(left.id);

/**
 * A discovery keeps its proposals inside the document, so every change to them goes through
 * a transaction here: two people deciding the same proposal, or the agent sending the last
 * one while the limit is read, cannot both win.
 */
class DiscoveryRepository extends BaseRepository<DiscoveryRecord> {
    constructor() {
        super(db, DISCOVERY_TABLE, discoveryMapper);
    }

    private live(snapshot: DocumentSnapshot): DiscoveryRecord | null {
        const data = snapshot.data();
        if (!(snapshot.exists && data) || data.deletedAt != null) {
            return null;
        }
        return this.toDTO(snapshot.id, data);
    }

    private boardQuery(boardId: string) {
        return this.db.collection(this.table).where("boardId", "==", boardId);
    }

    /** Equality on `boardId` only, so no composite index; a board keeps tens of discoveries. */
    async listByBoard(boardId: string): Promise<DiscoveryRecord[]> {
        const snapshot = await this.boardQuery(boardId).get();
        return snapshot.docs
            .map((docSnap) => this.live(docSnap))
            .filter(
                (discovery): discovery is DiscoveryRecord => discovery !== null
            )
            .sort(byNewest);
    }

    async findInBoard(
        boardId: string,
        discoveryId: string
    ): Promise<DiscoveryRecord | null> {
        const discovery = await this.findById(discoveryId);
        return discovery?.boardId === boardId ? discovery : null;
    }

    /** Applies `plan` to one proposal of a discovery of the board, both read in the same transaction. */
    async updateProposal(input: {
        boardId: string;
        discoveryId: string;
        proposalId: string;
        plan: (proposal: DiscoveryProposalRecord) => ProposalPlan;
        now?: Date;
    }): Promise<UpdateProposalResult> {
        if (!isUsableDocumentId(input.discoveryId)) {
            return discoveryNotFound();
        }
        const ref = this.db.collection(this.table).doc(input.discoveryId);
        const now = input.now ?? new Date();
        return await this.db.runTransaction(
            async (transaction): Promise<UpdateProposalResult> => {
                const discovery = this.live(await transaction.get(ref));
                if (discovery === null || discovery.boardId !== input.boardId) {
                    return discoveryNotFound();
                }
                const current = discovery.proposals.find(
                    (proposal) => proposal.id === input.proposalId
                );
                if (current === undefined) {
                    return refuse(
                        "DISCOVERY_PROPOSAL_NOT_FOUND",
                        HTTP_STATUS.NOT_FOUND
                    );
                }
                const planned = input.plan(current);
                if (!planned.ok) {
                    return planned;
                }
                const updated = { ...current, ...planned.patch };
                const proposals = discovery.proposals.map((proposal) =>
                    proposal.id === updated.id ? updated : proposal
                );
                transaction.update(ref, {
                    proposals: proposalsDocument(proposals),
                    updatedAt: now,
                });
                return {
                    ok: true,
                    discovery: { ...discovery, proposals },
                    proposal: updated,
                };
            }
        );
    }

    /**
     * Appends a proposal the agent sent. `plan` sees this discovery and every other one of the
     * board, so the limit and the repetition check read the same state the write lands on.
     */
    async addProposal(input: {
        discoveryId: string;
        plan: (
            discovery: DiscoveryRecord,
            boardDiscoveries: DiscoveryRecord[]
        ) => AddProposalPlan;
        now?: Date;
    }): Promise<AddProposalResult> {
        if (!isUsableDocumentId(input.discoveryId)) {
            return discoveryNotFound();
        }
        const ref = this.db.collection(this.table).doc(input.discoveryId);
        const now = input.now ?? new Date();
        return await this.db.runTransaction(
            async (transaction): Promise<AddProposalResult> => {
                const discovery = this.live(await transaction.get(ref));
                if (discovery === null) {
                    return discoveryNotFound();
                }
                const siblings = await this.readBoardDiscoveries(
                    transaction,
                    discovery.boardId
                );
                const planned = input.plan(
                    discovery,
                    siblings.filter((other) => other.id !== discovery.id)
                );
                if (!planned.ok) {
                    return planned;
                }
                const proposals = [...discovery.proposals, planned.proposal];
                transaction.update(ref, {
                    proposals: proposalsDocument(proposals),
                    updatedAt: now,
                });
                return {
                    ok: true,
                    proposal: planned.proposal,
                    remaining: Math.max(0, discovery.count - proposals.length),
                };
            }
        );
    }

    private async readBoardDiscoveries(
        transaction: Transaction,
        boardId: string
    ): Promise<DiscoveryRecord[]> {
        const snapshot = await transaction.get(this.boardQuery(boardId));
        return snapshot.docs
            .map((docSnap) => this.live(docSnap))
            .filter(
                (discovery): discovery is DiscoveryRecord => discovery !== null
            );
    }
}

export const discoveryRepository = new DiscoveryRepository();
