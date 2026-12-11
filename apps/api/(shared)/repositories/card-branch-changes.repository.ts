import { logEvent } from "@repo/shared/utils/helpers/log";
import db from "../infra/database";
import {
    CARD_BRANCH_CHANGES_TABLE,
    type CardBranchChangesRecord,
    cardBranchChangesMapper,
} from "../mappers/card-branch-changes.mapper";
import { BaseRepository } from "./base.repository";

// A Firestore document holds 1 MiB; the list is the only part whose size depends on the repository.
const MAX_CACHED_FILES_BYTES = 800_000;

export type CardBranchChangesInput = Omit<
    CardBranchChangesRecord,
    "id" | "createdAt" | "updatedAt" | "deletedAt"
>;

class CardBranchChangesRepository extends BaseRepository<CardBranchChangesRecord> {
    constructor() {
        super(db, CARD_BRANCH_CHANGES_TABLE, cardBranchChangesMapper);
    }

    findByCardId(cardId: string) {
        return this.findById(cardId);
    }

    /** Replaces the card's entry; skipped when the list would not fit a document. */
    async save(
        cardId: string,
        input: CardBranchChangesInput,
        now = new Date()
    ): Promise<boolean> {
        if (JSON.stringify(input.files).length > MAX_CACHED_FILES_BYTES) {
            logEvent("github", "branch-changes-not-cached", {
                cardId,
                files: input.files.length,
            });
            return false;
        }
        await this.db
            .collection(this.table)
            .doc(cardId)
            .set({
                ...this.rowMapper?.toPersistence(input),
                createdAt: now,
                updatedAt: now,
                deletedAt: null,
            });
        return true;
    }
}

export const cardBranchChangesRepository = new CardBranchChangesRepository();
