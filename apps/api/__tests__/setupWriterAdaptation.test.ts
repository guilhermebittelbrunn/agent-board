import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGithubFakeClient } from "@/(shared)/lib/github/github-fake-client";
import type { RepoSetupRecord } from "@/(shared)/mappers/repo-setup.mapper";

const mocks = vi.hoisted(() => ({
    store: new Map<string, Record<string, unknown>>(),
    enqueue: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@repo/auth/emulator", () => ({ isEmulated: () => true }));
vi.mock("@/env", () => ({
    env: { BOARD_PRESET_REF: "generic/v1.0.0" },
}));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {
        claimLease: () => Promise.resolve(true),
        findById: (id: string) => Promise.resolve(mocks.store.get(id) ?? null),
        save: (id: string, patch: Record<string, unknown>) => {
            mocks.store.set(id, { ...mocks.store.get(id), ...patch });
            return Promise.resolve();
        },
    },
}));
vi.mock("@/(shared)/lib/repo-setup/setup-adaptation", () => ({
    enqueueAdaptation: (...args: unknown[]) => mocks.enqueue(...args),
}));
let fake = createGithubFakeClient();
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => fake,
}));

const { advanceRepoSetup } = await import(
    "@/(shared)/lib/repo-setup/setup-writer"
);

const CHECKED_STATUS = /ready|check_failed/;
const ID = "agent-board-demo--no-kanban";

const setupWith = (adapt: boolean, runId: string | null = null) =>
    ({
        id: ID,
        repository: {
            installationId: 1,
            owner: "agent-board-demo",
            name: "no-kanban",
            fullName: "agent-board-demo/no-kanban",
            defaultBranch: "main",
            private: false,
        },
        userId: "u1",
        presetRef: "generic/v1.0.0",
        options: {
            name: "loja",
            baseBranch: "main",
            branchPattern: "feat/{slug}",
            backlogSource: "specs",
            specAuthoring: true,
            adapt,
            install: "pnpm install --frozen-lockfile",
            stages: ["analyze", "develop", "review", "test", "pr"].map(
                (key) => ({
                    key,
                    enabled: true,
                    model: "sonnet",
                    effort: "medium",
                })
            ),
            planApproval: "optional",
            maxReworkLoops: 2,
        },
        choices: {},
        counts: { created: 0, sections: 0, kept: 0, skills: 0 },
        status: "writing",
        progress: {
            step: "base",
            skillsDone: [],
            skillsTotal: 0,
            treeSha: null,
            commitSha: null,
        },
        branch: "chore/agent-board-setup",
        baseSha: null,
        headSha: null,
        runId,
        pullRequest: null,
        checkProblems: [],
        failure: null,
        leaseUntil: null,
    }) as unknown as RepoSetupRecord;

beforeEach(() => {
    fake = createGithubFakeClient();
    mocks.store.clear();
    mocks.enqueue.mockReset();
});

describe("advanceRepoSetup with the adaptation on", () => {
    it("opens the pull request and queues the adaptation instead of checking", async () => {
        mocks.store.set(ID, setupWith(true) as never);

        await advanceRepoSetup(ID);

        expect(mocks.enqueue).toHaveBeenCalledTimes(1);
        expect(mocks.enqueue.mock.calls[0]?.[0]).toMatchObject({ id: ID });
        expect(mocks.store.get(ID)).toMatchObject({
            status: "checking",
            pullRequest: { draft: true },
        });
    });

    it("checks straight away when the adaptation is off", async () => {
        mocks.store.set(ID, setupWith(false) as never);

        await advanceRepoSetup(ID);

        expect(mocks.enqueue).not.toHaveBeenCalled();
        expect(mocks.store.get(ID)?.status).toMatch(CHECKED_STATUS);
    });

    it("does not queue a second run when the setup already has one", async () => {
        mocks.store.set(ID, setupWith(true, "r1") as never);

        await advanceRepoSetup(ID);

        expect(mocks.enqueue).not.toHaveBeenCalled();
    });
});
