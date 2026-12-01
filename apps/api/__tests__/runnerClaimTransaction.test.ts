import { RUNNER_SEEN_WRITE_INTERVAL_MS } from "@repo/kanban-contract";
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

const NOW = new Date("2026-11-29T20:00:00.000Z");
const TEN_SECONDS_MS = 10_000;
const RECENT = new Date(NOW.getTime() - TEN_SECONDS_MS);
const STALE = new Date(NOW.getTime() - RUNNER_SEEN_WRITE_INTERVAL_MS);
const STORED_HASH = "stored-hash";

const credential = (hash = STORED_HASH) => ({
    runnerId: "runnerA",
    matches: (stored: string | null) => stored === hash,
});

const mint = () => ({ token: "kbr_x", tokenHash: "h" });

function seedRunner(extra: Record<string, unknown> = {}) {
    fake.seed("runner/runnerA", {
        userId: "u1",
        name: "mac",
        tokenHash: STORED_HASH,
        tokenLast4: "abcd",
        lastSeenAt: RECENT,
        currentRunId: null,
        createdAt: RECENT,
        updatedAt: RECENT,
        deletedAt: null,
        ...extra,
    });
}

const FIVE_MINUTES_MS = 300_000;
const STARTED = new Date(NOW.getTime() - TEN_SECONDS_MS);
const DEADLINE = new Date(NOW.getTime() + FIVE_MINUTES_MS);

function seedRun(id: string, extra: Record<string, unknown> = {}) {
    fake.seed(`run/${id}`, {
        kind: "card",
        boardId: "b1",
        cardId: "b1__search-cards",
        slug: "search-cards",
        stageKey: "develop",
        command: "/develop",
        executor: "local",
        status: "running",
        active: true,
        runnerId: null,
        triggeredBy: { userId: "u1", login: "octo" },
        queuedAt: STARTED,
        startedAt: STARTED,
        deadlineAt: DEADLINE,
        notBefore: null,
        createdAt: STARTED,
        updatedAt: STARTED,
        deletedAt: null,
        ...extra,
    });
}

const CURRENT_REPORT = {
    version: "abc1234",
    kinds: ["card" as const, "discovery" as const],
};

const runnerWrites = () =>
    fake.writes.filter((write) => write.path === "runner/runnerA");

beforeEach(() => {
    fake.reset();
});

describe("runnerRepository.claimNext", () => {
    it("costs two reads when there is nothing to run: the runner and the candidate query", async () => {
        seedRunner();

        expect(
            await runnerRepository.claimNext(credential(), mint, NOW)
        ).toBeNull();

        expect(fake.reads).toEqual(["runner/runnerA", "run?query"]);
        expect(fake.writes).toEqual([]);
    });

    it("writes the last contact inside the transaction only once it is 30 s old", async () => {
        seedRunner({ lastSeenAt: STALE });

        await runnerRepository.claimNext(credential(), mint, NOW);

        expect(runnerWrites()).toHaveLength(1);
        expect(runnerWrites()[0]).toMatchObject({
            via: "transaction",
            data: { lastSeenAt: NOW, updatedAt: NOW },
        });
    });

    it("refuses a wrong secret before querying runs", async () => {
        seedRunner();

        expect(
            await runnerRepository.claimNext(credential("other"), mint, NOW)
        ).toEqual({ refused: "RUNNER_TOKEN_INVALID" });
        expect(fake.reads).toEqual(["runner/runnerA"]);
    });

    it("answers a missing runner like a wrong secret", async () => {
        expect(
            await runnerRepository.claimNext(credential(), mint, NOW)
        ).toEqual({
            refused: "RUNNER_TOKEN_INVALID",
        });
    });

    it("tells a revoked runner it was revoked, only when its secret matches", async () => {
        seedRunner({ deletedAt: RECENT });

        expect(
            await runnerRepository.claimNext(credential(), mint, NOW)
        ).toEqual({
            refused: "RUNNER_REVOKED",
        });
        expect(
            await runnerRepository.claimNext(credential("other"), mint, NOW)
        ).toEqual({ refused: "RUNNER_TOKEN_INVALID" });
    });

    it("records the version and kinds the runner reports, once, not on every poll", async () => {
        seedRunner();

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );
        expect(runnerWrites()).toHaveLength(1);
        expect(runnerWrites()[0]?.data).toMatchObject(CURRENT_REPORT);

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );
        expect(runnerWrites()).toHaveLength(1);
    });

    it("gives a discovery only to a runner that reported it knows discoveries", async () => {
        seedRunner();
        seedRun("disc1", {
            kind: "discovery",
            cardId: "",
            slug: "",
            discoveryId: "d1",
        });

        expect(
            await runnerRepository.claimNext(credential(), mint, NOW)
        ).toBeNull();
        const claimed = await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );
        expect(
            claimed !== null && "run" in claimed ? claimed.run.id : null
        ).toBe("disc1");
    });

    it("marks the card as running on this runner and moves the board revision", async () => {
        seedRunner();
        seedRun("run1");
        fake.seed("card/b1__search-cards", {
            boardId: "b1",
            slug: "search-cards",
            activeRunId: "run1",
            deletedAt: null,
        });

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );

        const cardWrite = fake.writes.find(
            (write) => write.path === "card/b1__search-cards"
        );
        expect(cardWrite?.data.activeRun).toEqual({
            id: "run1",
            phase: "running",
            runnerName: "mac",
            claimedAt: NOW,
            startedAt: STARTED,
            notBefore: null,
        });
        expect(fake.writes.some((write) => write.path === "board/b1")).toBe(
            true
        );
    });

    it("leaves the card alone when it already moved on to another run", async () => {
        seedRunner();
        seedRun("run1");
        fake.seed("card/b1__search-cards", {
            boardId: "b1",
            activeRunId: "run2",
            deletedAt: null,
        });

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );

        expect(
            fake.writes.some((write) => write.path === "card/b1__search-cards")
        ).toBe(false);
    });
});
