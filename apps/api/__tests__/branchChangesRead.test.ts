import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubChangedFile } from "@/(shared)/lib/github/github-client";

const { findByCardIdMock, saveMock } = vi.hoisted(() => ({
    findByCardIdMock: vi.fn(),
    saveMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/card-branch-changes.repository", () => ({
    cardBranchChangesRepository: {
        findByCardId: (...args: unknown[]) => findByCardIdMock(...args),
        save: (...args: unknown[]) => saveMock(...args),
    },
}));

const { branchFileStatusOf, readCardBranchChanges } = await import(
    "@/(shared)/lib/branch-changes/branch-changes-read"
);

const SHA_LENGTH = 40;
const SHA = "a".repeat(SHA_LENGTH);
const OTHER_SHA = "b".repeat(SHA_LENGTH);
const DIFF_ANCHOR_URL =
    /^https:\/\/github\.com\/octo\/app\/compare\/main\.\.\.feat\/a%20b#diff-[0-9a-f]{64}$/;
const board = {
    id: "b1",
    repository: { installationId: 1, owner: "octo", name: "app" },
    config: { baseBranch: "main" },
} as never;

const file = (
    filename: string,
    status = "modified",
    previousFilename: string | null = null
): GithubChangedFile => ({
    filename,
    previousFilename,
    status,
    additions: 2,
    deletions: 1,
});

const compareChanges = vi.fn();
const listPullRequestFiles = vi.fn();
const getPullRequestDiffStats = vi.fn();
const client = {
    compareChanges,
    listPullRequestFiles,
    getPullRequestDiffStats,
} as never;

const pullRequest = (overrides: Record<string, unknown> = {}) => ({
    number: 7,
    url: "https://github.com/octo/app/pull/7",
    baseRef: "main",
    headSha: SHA,
    state: "open",
    ...overrides,
});

const cardOf = (overrides: Record<string, unknown> = {}) =>
    ({
        id: "c1",
        branch: "feat/x",
        pullRequest: null,
        ...overrides,
    }) as never;

const stored = (overrides: Record<string, unknown> = {}) => ({
    id: "c1",
    boardId: "b1",
    cardId: "c1",
    base: "main",
    head: "feat/x",
    headSha: SHA,
    etag: 'W/"1"',
    source: "compare",
    additions: 2,
    deletions: 1,
    changedFiles: 1,
    totalsExact: true,
    truncated: false,
    files: [
        {
            path: "a.ts",
            previousPath: null,
            status: "modified",
            additions: 2,
            deletions: 1,
        },
    ],
    createdAt: "",
    updatedAt: "",
    deletedAt: null,
    ...overrides,
});

const read = (card: unknown) =>
    readCardBranchChanges({ board, card: card as never, client });

beforeEach(() => {
    for (const mock of [
        findByCardIdMock,
        saveMock,
        compareChanges,
        listPullRequestFiles,
        getPullRequestDiffStats,
    ]) {
        mock.mockReset();
    }
    findByCardIdMock.mockResolvedValue(null);
    saveMock.mockResolvedValue(true);
    compareChanges.mockResolvedValue({
        kind: "ok",
        etag: 'W/"1"',
        headSha: SHA,
        files: [file("a.ts"), file("b.ts", "renamed", "old.ts")],
    });
});

describe("readCardBranchChanges", () => {
    it("is missing without a branch or a pull request, asking GitHub nothing", async () => {
        const result = await read(cardOf({ branch: null }));

        expect(result).toEqual({
            status: "missing",
            base: "main",
            branch: null,
        });
        expect(compareChanges).not.toHaveBeenCalled();
        expect(findByCardIdMock).not.toHaveBeenCalled();
    });

    it("compares by branch name, sums the totals and stores the entry", async () => {
        const result = await read(cardOf());

        expect(compareChanges).toHaveBeenCalledWith(
            expect.anything(),
            "main",
            "feat/x",
            null
        );
        expect(result).toMatchObject({
            status: "ready",
            headSha: SHA,
            additions: 4,
            deletions: 2,
            changedFiles: 2,
            totalsExact: true,
            truncated: false,
            url: "https://github.com/octo/app/compare/main...feat/x",
        });
        if (result.status === "ready") {
            expect(result.files[1]).toMatchObject({
                status: "renamed",
                previousPath: "old.ts",
            });
        }
        expect(saveMock).toHaveBeenCalledWith(
            "c1",
            expect.objectContaining({ etag: 'W/"1"', source: "compare" })
        );
    });

    it("asks nothing of GitHub on the second open with a pull request on the same head", async () => {
        const card = cardOf({ pullRequest: pullRequest() });
        await read(card);
        findByCardIdMock.mockResolvedValue(stored({ head: SHA }));

        const second = await read(card);

        expect(compareChanges).toHaveBeenCalledTimes(1);
        expect(second).toMatchObject({
            status: "ready",
            url: "https://github.com/octo/app/pull/7/files",
        });
    });

    it("keys the stored entry by the pull request head even when the compare reports another last commit", async () => {
        compareChanges.mockResolvedValue({
            kind: "ok",
            etag: null,
            headSha: OTHER_SHA,
            files: [file("a.ts")],
        });
        const card = cardOf({ pullRequest: pullRequest() });

        await read(card);

        expect(saveMock).toHaveBeenCalledWith(
            "c1",
            expect.objectContaining({ head: SHA, headSha: SHA })
        );
        findByCardIdMock.mockResolvedValue(
            saveMock.mock.calls[0][1] as Record<string, unknown>
        );
        await read(card);
        expect(compareChanges).toHaveBeenCalledTimes(1);
    });

    it("reads again when the head or the base changed", async () => {
        findByCardIdMock.mockResolvedValue(stored());
        await read(
            cardOf({ pullRequest: pullRequest({ headSha: OTHER_SHA }) })
        );
        await read(
            cardOf({ pullRequest: pullRequest({ baseRef: "develop" }) })
        );

        expect(compareChanges).toHaveBeenCalledTimes(2);
    });

    it("flags sensitive files on a fresh read and on a stored entry, without storing the flag", async () => {
        const workflow = ".github/workflows/ci.yml";
        compareChanges.mockResolvedValue({
            kind: "ok",
            etag: 'W/"1"',
            headSha: SHA,
            files: [file(workflow), file("a.ts")],
        });
        const card = cardOf({ pullRequest: pullRequest() });

        const fresh = await read(card);
        findByCardIdMock.mockResolvedValue(
            stored({
                head: SHA,
                files: [{ ...stored().files[0], path: workflow }],
            })
        );
        const cached = await read(card);

        expect(fresh).toMatchObject({
            files: [{ sensitive: true }, { sensitive: false }],
        });
        expect(cached).toMatchObject({ files: [{ sensitive: true }] });
        expect(JSON.stringify(saveMock.mock.calls)).not.toContain("sensitive");
    });

    it("ignores the entry of another board", async () => {
        findByCardIdMock.mockResolvedValue(stored({ boardId: "other" }));

        await read(cardOf({ pullRequest: pullRequest() }));

        expect(compareChanges).toHaveBeenCalledTimes(1);
    });

    it("without a pull request sends the stored ETag and serves the stored entry on 304", async () => {
        findByCardIdMock.mockResolvedValue(stored());
        compareChanges.mockResolvedValue({ kind: "not_modified" });

        const result = await read(cardOf());

        expect(compareChanges).toHaveBeenCalledWith(
            expect.anything(),
            "main",
            "feat/x",
            'W/"1"'
        );
        expect(result).toMatchObject({ status: "ready", headSha: SHA });
        expect(saveMock).not.toHaveBeenCalled();
    });

    it("does not reuse the ETag of another base", async () => {
        findByCardIdMock.mockResolvedValue(stored({ base: "develop" }));

        await read(cardOf());

        expect(compareChanges.mock.calls[0][3]).toBeNull();
    });

    it("is missing when GitHub does not have the branch", async () => {
        compareChanges.mockResolvedValue({ kind: "missing" });

        expect(await read(cardOf())).toEqual({
            status: "missing",
            base: "main",
            branch: "feat/x",
        });
        expect(saveMock).not.toHaveBeenCalled();
    });

    it("reads a merged pull request through its own files and totals", async () => {
        listPullRequestFiles.mockResolvedValue([file("a.ts")]);
        getPullRequestDiffStats.mockResolvedValue({
            additions: 9,
            deletions: 8,
            changedFiles: 1,
        });

        const result = await read(
            cardOf({ pullRequest: pullRequest({ state: "merged" }) })
        );

        expect(compareChanges).not.toHaveBeenCalled();
        expect(result).toMatchObject({
            additions: 9,
            deletions: 8,
            changedFiles: 1,
            truncated: false,
        });
    });

    it("over 300 files with a pull request takes the exact totals from it", async () => {
        compareChanges.mockResolvedValue({
            kind: "ok",
            etag: null,
            headSha: SHA,
            files: Array.from({ length: 300 }, (_, i) => file(`f${i}.ts`)),
        });
        getPullRequestDiffStats.mockResolvedValue({
            additions: 900,
            deletions: 100,
            changedFiles: 412,
        });

        const result = await read(cardOf({ pullRequest: pullRequest() }));

        expect(result).toMatchObject({
            changedFiles: 412,
            additions: 900,
            totalsExact: true,
            truncated: true,
        });
    });

    it("over 300 files without a pull request counts only the listed ones, flagged as partial", async () => {
        compareChanges.mockResolvedValue({
            kind: "ok",
            etag: null,
            headSha: SHA,
            files: Array.from({ length: 300 }, (_, i) => file(`f${i}.ts`)),
        });

        const result = await read(cardOf());

        expect(getPullRequestDiffStats).not.toHaveBeenCalled();
        expect(result).toMatchObject({
            changedFiles: 300,
            totalsExact: false,
            truncated: true,
        });
    });

    it("builds a file link with the sha256 anchor and escaped segments", async () => {
        compareChanges.mockResolvedValue({
            kind: "ok",
            etag: null,
            headSha: SHA,
            files: [file("<img>.md")],
        });

        const result = await read(cardOf({ branch: "feat/a b" }));

        if (result.status !== "ready") {
            throw new Error("expected ready");
        }
        expect(result.url).toBe(
            "https://github.com/octo/app/compare/main...feat/a%20b"
        );
        expect(result.files[0].path).toBe("<img>.md");
        expect(result.files[0].url).toMatch(DIFF_ANCHOR_URL);
    });
});

describe("branchFileStatusOf", () => {
    it.each([
        ["added", "added"],
        ["copied", "added"],
        ["modified", "modified"],
        ["changed", "modified"],
        ["unchanged", "modified"],
        ["removed", "removed"],
        ["renamed", "renamed"],
        ["something-new", "modified"],
    ])("maps %s to %s", (github, expected) => {
        expect(branchFileStatusOf(github)).toBe(expected);
    });
});
