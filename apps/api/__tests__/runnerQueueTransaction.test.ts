/** biome-ignore-all lint/style/noMagicNumbers: ids, ranks and counts de fixture, sem significado fora do caso. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { runnerRepository } = await import(
    "@/(shared)/repositories/runner.repository"
);

const NOW = new Date("2026-12-18T12:00:00.000Z");
const STEP_MS = 60_000;
const at = (step: number) => new Date(NOW.getTime() - step * STEP_MS);

function seedRun(
    id: string,
    startedStep: number,
    extra: Record<string, unknown> = {}
) {
    fake.seed(`run/${id}`, {
        kind: "card",
        boardId: "b1",
        stageKey: "develop",
        executor: "local",
        status: "running",
        active: true,
        runnerId: null,
        triggeredBy: { userId: "u1", login: "octo" },
        queuedAt: at(startedStep),
        startedAt: at(startedStep),
        deadlineAt: at(-30),
        createdAt: at(startedStep),
        updatedAt: at(startedStep),
        ...extra,
    });
}

const runWrites = () =>
    fake.writes.filter((write) => write.path.startsWith("run/"));

beforeEach(() => {
    fake.reset();
    seedRun("a", 30);
    seedRun("b", 20);
    seedRun("c", 10);
});

describe("runnerRepository.reorderQueue", () => {
    it("writes the new rank only on runs whose position changed", async () => {
        const result = await runnerRepository.reorderQueue(
            "u1",
            ["a", "c", "b"],
            NOW
        );

        expect(result).toBe("ok");
        expect(
            runWrites()
                .map((write) => write.path)
                .sort()
        ).toEqual(["run/b", "run/c"]);
        expect(runWrites().every((write) => write.via === "transaction")).toBe(
            true
        );
        const ranks = Object.fromEntries(
            runWrites().map((write) => [write.path, write.data.queueRank])
        );
        expect(ranks).toEqual({
            "run/c": at(20).getTime(),
            "run/b": at(10).getTime(),
        });
    });

    it("refuses a set that differs from what waits and writes nothing", async () => {
        expect(await runnerRepository.reorderQueue("u1", ["a", "b"], NOW)).toBe(
            "stale"
        );
        expect(
            await runnerRepository.reorderQueue("u1", ["a", "b", "x"], NOW)
        ).toBe("stale");
        expect(runWrites()).toEqual([]);
    });

    it("never counts a run of another person or one already claimed", async () => {
        seedRun("other", 5, { triggeredBy: { userId: "u2", login: "x" } });
        seedRun("taken", 4, { runnerId: "runnerA" });

        expect(
            await runnerRepository.reorderQueue(
                "u1",
                ["a", "b", "c", "other"],
                NOW
            )
        ).toBe("stale");
        expect(
            await runnerRepository.reorderQueue("u1", ["c", "b", "a"], NOW)
        ).toBe("ok");
    });
});

describe("runnerRepository.listQueue", () => {
    it("orders what waits and separates what a column limit holds", async () => {
        seedRun("held", 1, {
            status: "queued",
            executor: null,
            startedAt: null,
        });
        seedRun("moved", 5, { queueRank: at(40).getTime() });

        const { waiting, held } = await runnerRepository.listQueue("u1");

        expect(waiting.map((run) => run.id)).toEqual(["moved", "a", "b", "c"]);
        expect(held.map((run) => run.id)).toEqual(["held"]);
    });
});
