import { beforeEach, describe, expect, it, vi } from "vitest";
import { repoSetupMapper } from "@/(shared)/mappers/repo-setup.mapper";

const mocks = vi.hoisted(() => ({
    findById: vi.fn(),
    save: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {
        findById: (...args: unknown[]) => mocks.findById(...args),
        save: (...args: unknown[]) => mocks.save(...args),
    },
}));

const { applyToRepoSetup } = await import(
    "@/(shared)/lib/repo-setup/setup-webhook"
);

const INSTALLATION_ID = 7;
const PULL_REQUEST_NUMBER = 4;
const NOW = new Date("2026-12-17T12:00:00Z");

const setup = repoSetupMapper.toDTO({
    id: "acme--loja",
    repository: {
        installationId: INSTALLATION_ID,
        owner: "acme",
        name: "loja",
        fullName: "acme/loja",
        defaultBranch: "main",
        private: false,
    },
    status: "ready",
    pullRequest: {
        number: PULL_REQUEST_NUMBER,
        url: "https://github.com/acme/loja/pull/4",
        draft: false,
    },
});

const closed = (merged: boolean, overrides = {}) => ({
    repositoryFullName: "acme/loja",
    installationId: INSTALLATION_ID,
    numbers: [PULL_REQUEST_NUMBER],
    event: { kind: "closed", merged },
    ...overrides,
});

beforeEach(() => {
    vi.clearAllMocks();
    mocks.findById.mockResolvedValue(setup);
    mocks.save.mockResolvedValue(undefined);
});

describe("applyToRepoSetup", () => {
    it("moves the preparation to merged when its pull request was merged", async () => {
        expect(await applyToRepoSetup(closed(true), NOW)).toBe(true);
        expect(mocks.save).toHaveBeenCalledWith(
            "acme--loja",
            { status: "merged" },
            NOW
        );
    });

    it("moves the preparation to closed when its pull request was closed without merge", async () => {
        expect(await applyToRepoSetup(closed(false), NOW)).toBe(true);
        expect(mocks.save).toHaveBeenCalledWith(
            "acme--loja",
            { status: "closed" },
            NOW
        );
    });

    it("ignores an event that is not a close", async () => {
        const parsed = closed(true, { event: { kind: "opened" } });

        expect(await applyToRepoSetup(parsed, NOW)).toBe(false);
        expect(mocks.findById).not.toHaveBeenCalled();
    });

    it("ignores a repository without a preparation", async () => {
        mocks.findById.mockResolvedValue(null);

        expect(await applyToRepoSetup(closed(true), NOW)).toBe(false);
        expect(mocks.save).not.toHaveBeenCalled();
    });

    it("ignores an event from another installation", async () => {
        const parsed = closed(true, { installationId: 99 });

        expect(await applyToRepoSetup(parsed, NOW)).toBe(false);
        expect(mocks.save).not.toHaveBeenCalled();
    });

    it("ignores a pull request that is not the preparation's", async () => {
        const parsed = closed(true, { numbers: [PULL_REQUEST_NUMBER + 1] });

        expect(await applyToRepoSetup(parsed, NOW)).toBe(false);
        expect(mocks.save).not.toHaveBeenCalled();
    });
});
