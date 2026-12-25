import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type IndexField = {
    fieldPath: string;
    order?: string;
    arrayConfig?: string;
};
type CompositeIndex = {
    collectionGroup: string;
    queryScope: string;
    fields: IndexField[];
};

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..");

type FieldOverride = {
    collectionGroup: string;
    fieldPath: string;
    ttl?: boolean;
    indexes: IndexField[];
};

const { indexes, fieldOverrides } = JSON.parse(
    readFileSync(join(REPO_ROOT, "firestore.indexes.json"), "utf8")
) as { indexes: CompositeIndex[]; fieldOverrides: FieldOverride[] };

/**
 * The emulator serves any query, indexed or not, so nothing else in the suite notices a
 * missing declaration — it only surfaces against a real project, as a refused query.
 */
describe("firestore.indexes.json", () => {
    it("declares the index the profile lookup depends on", () => {
        expect(indexes).toContainEqual({
            collectionGroup: "user",
            queryScope: "COLLECTION",
            fields: [
                { fieldPath: "reference_id", order: "ASCENDING" },
                { fieldPath: "deletedAt", order: "ASCENDING" },
            ],
        });
    });

    it("declares the index the changed-cards read depends on", () => {
        expect(indexes).toContainEqual({
            collectionGroup: "card",
            queryScope: "COLLECTION",
            fields: [
                { fieldPath: "boardId", order: "ASCENDING" },
                { fieldPath: "updatedAt", order: "ASCENDING" },
            ],
        });
    });

    it("declares the index the board activity list depends on", () => {
        expect(indexes).toContainEqual({
            collectionGroup: "boardActivity",
            queryScope: "COLLECTION",
            fields: [
                { fieldPath: "boardId", order: "ASCENDING" },
                { fieldPath: "createdAt", order: "DESCENDING" },
            ],
        });
    });

    it.each(["boardActivity", "cardEvent", "chatWebhookDelivery"])(
        "expires %s documents through expiresAt",
        (collectionGroup) => {
            expect(fieldOverrides).toContainEqual({
                collectionGroup,
                fieldPath: "expiresAt",
                ttl: true,
                indexes: [],
            });
        }
    );

    it("declares the indexes the notification list and unread count depend on", () => {
        expect(indexes).toContainEqual({
            collectionGroup: "notification",
            queryScope: "COLLECTION",
            fields: [
                { fieldPath: "userId", order: "ASCENDING" },
                { fieldPath: "createdAt", order: "DESCENDING" },
            ],
        });
        expect(indexes).toContainEqual({
            collectionGroup: "notification",
            queryScope: "COLLECTION",
            fields: [
                { fieldPath: "userId", order: "ASCENDING" },
                { fieldPath: "readAt", order: "ASCENDING" },
            ],
        });
    });

    it("expires notifications through a TTL on expiresAt", () => {
        expect(fieldOverrides).toContainEqual({
            collectionGroup: "notification",
            fieldPath: "expiresAt",
            ttl: true,
            indexes: [],
        });
    });

    it("declares no index for a collection the API no longer reads", () => {
        const collections = new Set(
            indexes.map((index) => index.collectionGroup)
        );

        expect(collections.has("entity")).toBe(false);
    });
});
