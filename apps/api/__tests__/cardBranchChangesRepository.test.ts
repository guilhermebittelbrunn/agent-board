import { beforeEach, describe, expect, it, vi } from "vitest";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { cardBranchChangesRepository } = await import(
    "@/(shared)/repositories/card-branch-changes.repository"
);

const OVERSIZED_FILE_COUNT = 5000;
const PATH_DEPTH = 40;
const NOW = new Date("2026-12-10T10:00:00.000Z");
const entry = (files: unknown[] = []) => ({
    boardId: "b1",
    cardId: "c1",
    base: "main",
    head: "feat/x",
    headSha: "abc",
    etag: null,
    source: "compare" as const,
    additions: 1,
    deletions: 0,
    changedFiles: files.length,
    totalsExact: true,
    truncated: false,
    files: files as never,
});

beforeEach(() => {
    fake.reset();
});

describe("cardBranchChangesRepository", () => {
    it("stores the entry under the card id and reads it back", async () => {
        const saved = await cardBranchChangesRepository.save(
            "c1",
            entry(),
            NOW
        );
        const found = await cardBranchChangesRepository.findByCardId("c1");

        expect(saved).toBe(true);
        expect(found).toMatchObject({
            id: "c1",
            boardId: "b1",
            etag: null,
            deletedAt: null,
            createdAt: NOW.toISOString(),
        });
    });

    it("does not store a list that would not fit a document", async () => {
        const big = Array.from({ length: OVERSIZED_FILE_COUNT }, (_, i) => ({
            path: `${"d/".repeat(PATH_DEPTH)}file-${i}.ts`,
            previousPath: null,
            status: "modified",
            additions: 1,
            deletions: 1,
        }));

        const saved = await cardBranchChangesRepository.save(
            "c1",
            entry(big),
            NOW
        );

        expect(saved).toBe(false);
        expect(fake.documents.size).toBe(0);
    });
});
