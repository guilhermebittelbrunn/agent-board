import { describe, expect, it } from "vitest";
import { cardBranchChangesMapper } from "@/(shared)/mappers/card-branch-changes.mapper";

describe("cardBranchChangesMapper", () => {
    it("turns a document without optional fields into a valid record", () => {
        const record = cardBranchChangesMapper.toDTO({
            id: "c1",
            boardId: "b1",
            base: "main",
            head: "feat/x",
            headSha: "abc",
            createdAt: "2026-12-10T10:00:00.000Z",
            updatedAt: "2026-12-10T10:00:00.000Z",
        });

        expect(record).toMatchObject({
            cardId: "c1",
            etag: null,
            source: "compare",
            additions: 0,
            changedFiles: 0,
            totalsExact: true,
            truncated: false,
            files: [],
            deletedAt: null,
        });
    });

    it("drops a file with an unknown status and keeps the rest", () => {
        const record = cardBranchChangesMapper.toDTO({
            id: "c1",
            createdAt: "2026-12-10T10:00:00.000Z",
            updatedAt: "2026-12-10T10:00:00.000Z",
            files: [
                { path: "a.ts", status: "added", additions: 1, deletions: 0 },
                { path: "b.ts", status: "weird", additions: 1, deletions: 0 },
            ],
        });

        expect(record.files).toEqual([
            {
                path: "a.ts",
                previousPath: null,
                status: "added",
                additions: 1,
                deletions: 0,
            },
        ]);
    });

    it("persists only the whitelisted keys, without id, keeping a null etag", () => {
        const persisted = cardBranchChangesMapper.toPersistence({
            id: "c1",
            boardId: "b1",
            cardId: "c1",
            etag: null,
            additions: 0,
            createdAt: "x",
            updatedAt: "x",
            deletedAt: null,
            unknown: "x",
            patch: "secret",
        } as never);

        expect(persisted).toEqual({
            boardId: "b1",
            cardId: "c1",
            etag: null,
            additions: 0,
        });
    });
});
