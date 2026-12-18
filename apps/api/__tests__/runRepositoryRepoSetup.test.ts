import { beforeEach, describe, expect, it, vi } from "vitest";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);

const AT = new Date("2026-12-17T12:00:00.000Z");
const DEADLINE_MS = 2_700_000;
const SETUP = {
    id: "acme--loja",
    userId: "u1",
    branch: "chore/agent-board-setup",
};

const enqueue = () =>
    runRepository.enqueueRepoSetup({
        setup: SETUP,
        deadlineMs: DEADLINE_MS,
        maxTurns: 200,
        now: AT,
    });

beforeEach(() => {
    fake.reset();
    fake.seed("repoSetup/acme--loja", { status: "writing", runId: null });
});

describe("enqueueRepoSetup", () => {
    it("creates a running local run with no board and links it to the setup", async () => {
        const runId = await enqueue();

        expect(runId).not.toBeNull();
        expect(fake.documents.get(`run/${runId}`)).toMatchObject({
            kind: "setup",
            setupId: "acme--loja",
            boardId: "",
            cardId: "",
            stageKey: "adapt",
            command: "/adapt-pipeline",
            model: "opus",
            effort: "high",
            branch: "chore/agent-board-setup",
            trigger: "repo_setup",
            requestedExecutor: "local",
            executor: "local",
            status: "running",
            active: true,
            triggeredBy: { userId: "u1" },
        });
        expect(fake.documents.get("repoSetup/acme--loja")).toMatchObject({
            runId,
            status: "adapting",
        });
        expect(fake.documents.has("board/")).toBe(false);
    });

    it("does not queue a second run for a setup that has one", async () => {
        await enqueue();
        const writes = fake.writes.length;

        expect(await enqueue()).toBeNull();
        expect(fake.writes).toHaveLength(writes);
    });
});

describe("finishRepoSetup", () => {
    const close = {
        status: "finished" as const,
        outcome: "success" as const,
        endReason: "agent" as const,
        stoppedBy: null,
    };

    it("closes the live run and writes the setup patch together", async () => {
        const runId = (await enqueue()) as string;

        const result = await runRepository.finishRepoSetup({
            runId,
            close,
            setup: { status: "checking", failure: null },
            now: AT,
        });

        expect(result).toEqual({ ignored: false, setupId: "acme--loja" });
        expect(fake.documents.get(`run/${runId}`)).toMatchObject({
            active: false,
            outcome: "success",
        });
        expect(fake.documents.get("repoSetup/acme--loja")).toMatchObject({
            status: "checking",
            failure: null,
        });
    });

    it("ignores a run that already ended", async () => {
        const runId = (await enqueue()) as string;
        await runRepository.finishRepoSetup({
            runId,
            close,
            setup: { status: "checking" },
            now: AT,
        });

        const again = await runRepository.finishRepoSetup({
            runId,
            close,
            setup: { status: "failed" },
            now: AT,
        });

        expect(again).toEqual({ ignored: true });
        expect(fake.documents.get("repoSetup/acme--loja")).toMatchObject({
            status: "checking",
        });
    });
});
