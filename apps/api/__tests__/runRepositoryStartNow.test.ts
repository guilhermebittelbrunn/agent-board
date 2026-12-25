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

const NOW = new Date("2026-11-30T12:00:00.000Z");
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
const STAGE_TIMEOUT_MINUTES = 45;
const CARD_ID = "b1__search-cards";
const BY = { userId: "u1", login: "octo" };

const input = (by = BY) => ({
    cardId: CARD_ID,
    by,
    now: NOW,
    stageTimeoutMinutes: STAGE_TIMEOUT_MINUTES,
});

function seedWaiting(run: Record<string, unknown> = {}) {
    fake.seed("card/b1__search-cards", {
        boardId: "b1",
        slug: "search-cards",
        activeRunId: "run2",
        deletedAt: null,
    });
    fake.seed("run/run2", {
        kind: "card",
        boardId: "b1",
        cardId: CARD_ID,
        status: "running",
        active: true,
        runnerId: null,
        triggeredBy: BY,
        notBefore: new Date(NOW.getTime() + HOUR_MS),
        deadlineAt: new Date(NOW.getTime() + 2 * HOUR_MS),
        ...run,
    });
}

beforeEach(() => {
    fake.reset();
});

describe("runRepository.startNow", () => {
    it("clears the wait on the run and the card and counts the stage time from now", async () => {
        seedWaiting();

        const result = await runRepository.startNow(input());

        expect(result).toEqual({ ok: true, queued: false });
        const runWrite = fake.writes.find((write) => write.path === "run/run2");
        expect(runWrite?.data.notBefore).toEqual(NOW);
        expect(runWrite?.data.deadlineAt).toEqual(
            new Date(NOW.getTime() + STAGE_TIMEOUT_MINUTES * MINUTE_MS)
        );
        const cardWrite = fake.writes.find(
            (write) => write.path === `card/${CARD_ID}`
        );
        expect(cardWrite?.data["activeRun.notBefore"]).toBeNull();
        expect(cardWrite?.data["activeRun.waitsForUsageLimit"]).toBe(false);
    });

    it("asks the caller to pump the board when the run is still queued", async () => {
        seedWaiting({ status: "queued", deadlineAt: null });

        const result = await runRepository.startNow(input());

        expect(result).toEqual({ ok: true, queued: true });
        const runWrite = fake.writes.find((write) => write.path === "run/run2");
        expect(runWrite?.data.deadlineAt).toBeUndefined();
    });

    it("answers CARD_RUN_NOT_WAITING once a runner took the run or when no wait is left", async () => {
        seedWaiting({ runnerId: "runnerA" });
        expect(await runRepository.startNow(input())).toMatchObject({
            ok: false,
            code: "CARD_RUN_NOT_WAITING",
            status: 409,
        });

        fake.reset();
        seedWaiting({ notBefore: null });
        expect(await runRepository.startNow(input())).toMatchObject({
            ok: false,
            code: "CARD_RUN_NOT_WAITING",
        });
        expect(fake.writes).toEqual([]);
    });

    it("answers CARD_RUN_NOT_OWNED for another person and writes nothing", async () => {
        seedWaiting();

        const result = await runRepository.startNow(
            input({ userId: "u2", login: "other" })
        );

        expect(result).toMatchObject({
            ok: false,
            code: "CARD_RUN_NOT_OWNED",
            status: 403,
        });
        expect(fake.writes).toEqual([]);
    });

    it("answers CARD_RUN_NOT_ACTIVE for a card without a live run", async () => {
        fake.seed("card/b1__search-cards", {
            boardId: "b1",
            activeRunId: null,
            deletedAt: null,
        });

        expect(await runRepository.startNow(input())).toMatchObject({
            ok: false,
            code: "CARD_RUN_NOT_ACTIVE",
            status: 409,
        });
    });
});
