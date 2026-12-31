import {
    RUNNER_SEEN_WRITE_INTERVAL_MS,
    type RunnerHealth,
} from "@repo/kanban-contract";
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
        currentRunIds: [],
        createdAt: RECENT,
        updatedAt: RECENT,
        deletedAt: null,
        ...extra,
    });
}

const FIVE_MINUTES_MS = 300_000;
const ONE_SECOND_MS = 1000;
const ONE_HOUR_MS = 3_600_000;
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
    health: null,
    slots: 1,
    verifies: false,
    liveMessages: false,
};

const READY_HEALTH: RunnerHealth = {
    claude: { installed: true, version: "2.1.321 (Claude Code)" },
    login: {
        status: "valid" as const,
        kind: "long_lived_token" as const,
        expiresAt: null,
    },
    git: { installed: true, version: "git version 2.47.1" },
    gh: { installed: true, authenticated: true },
    node: { version: "v22.12.0" },
};

const BLOCKED_HEALTH: RunnerHealth = {
    ...READY_HEALTH,
    login: {
        status: "invalid" as const,
        kind: "none" as const,
        expiresAt: null,
    },
};

const healthReport = (health: RunnerHealth | null) => ({
    ...CURRENT_REPORT,
    health,
});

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
        ).toEqual({ run: null, userId: "u1" });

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
        const {
            liveMessages: _perRun,
            verifies: _verifies,
            ...reported
        } = CURRENT_REPORT;
        expect(runnerWrites()[0]?.data).toMatchObject(reported);

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );
        expect(runnerWrites()).toHaveLength(1);
    });

    it("returns nothing to a runner without a login, without reading the run queue, and records its health once", async () => {
        seedRunner();
        seedRun("run1");
        const report = healthReport(BLOCKED_HEALTH);

        expect(
            await runnerRepository.claimNext(credential(), mint, NOW, report)
        ).toEqual({ run: null, userId: "u1" });
        expect(fake.reads).toEqual(["runner/runnerA"]);
        expect(runnerWrites()).toHaveLength(1);
        expect(runnerWrites()[0]?.data).toMatchObject({
            health: BLOCKED_HEALTH,
        });
        expect(fake.writes.some((write) => write.path === "run/run1")).toBe(
            false
        );

        seedRunner({
            health: BLOCKED_HEALTH,
            version: "abc1234",
            kinds: report.kinds,
        });
        fake.writes.length = 0;
        await runnerRepository.claimNext(credential(), mint, NOW, report);
        expect(runnerWrites()).toHaveLength(0);
    });

    it("does not write the health again while it stays the same, and writes it when it changes", async () => {
        seedRunner({
            health: READY_HEALTH,
            version: "abc1234",
            kinds: CURRENT_REPORT.kinds,
        });

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            healthReport(READY_HEALTH)
        );
        expect(runnerWrites()).toHaveLength(0);

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            healthReport({
                ...READY_HEALTH,
                gh: { installed: true, authenticated: false },
            })
        );
        expect(runnerWrites()).toHaveLength(1);
    });

    it("keeps giving runs to a runner that sends no health", async () => {
        seedRunner();
        seedRun("run1");

        const claimed = await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );

        expect("token" in claimed ? claimed.run.id : null).toBe("run1");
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
        ).toEqual({ run: null, userId: "u1" });
        const claimed = await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );
        expect("token" in claimed ? claimed.run.id : null).toBe("disc1");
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
            acceptsMessages: false,
        });
        expect(fake.writes.some((write) => write.path === "board/b1")).toBe(
            true
        );
    });

    it("records on the run and its card that the runner takes live messages", async () => {
        seedRunner();
        seedRun("run1");
        fake.seed("card/b1__search-cards", { activeRunId: "run1" });

        await runnerRepository.claimNext(credential(), mint, NOW, {
            ...CURRENT_REPORT,
            liveMessages: true,
        });

        expect(fake.documents.get("run/run1")?.acceptsMessages).toBe(true);
        expect(
            fake.documents.get("card/b1__search-cards")?.activeRun
        ).toMatchObject({ acceptsMessages: true });
    });

    it("counts the stage time from the claim: deadline and token expiry move by the wait", async () => {
        seedRunner();
        seedRun("run1");
        const moved = new Date(DEADLINE.getTime() + TEN_SECONDS_MS);

        const claimed = await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );

        const runWrite = fake.writes.find((write) => write.path === "run/run1");
        expect(runWrite?.data.deadlineAt).toEqual(moved);
        expect(runWrite?.data.tokenExpiresAt).toEqual(moved);
        expect(claimed).toMatchObject({
            run: { deadlineAt: moved.toISOString() },
        });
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

describe("runnerRepository.claimNext under a usage hold", () => {
    const HOLD_MS = 3_600_000;
    const HOLD = new Date(NOW.getTime() + HOLD_MS);
    const seedCard = () =>
        fake.seed("card/b1__search-cards", {
            boardId: "b1",
            slug: "search-cards",
            activeRunId: "run1",
            deletedAt: null,
        });

    it("hands out nothing and moves the waiting run and its card to the end of the hold", async () => {
        seedRunner({ usageLimitedUntil: HOLD });
        seedRun("run1");
        seedCard();

        expect(
            await runnerRepository.claimNext(
                credential(),
                mint,
                NOW,
                CURRENT_REPORT
            )
        ).toEqual({ run: null, userId: "u1" });

        const runWrite = fake.writes.find((write) => write.path === "run/run1");
        expect(runWrite?.data.notBefore).toEqual(HOLD);
        expect(runWrite?.data.deadlineAt).toEqual(
            new Date(DEADLINE.getTime() + HOLD.getTime() - STARTED.getTime())
        );
        expect(runWrite?.data.runnerId).toBeUndefined();
        const cardWrite = fake.writes.find(
            (write) => write.path === "card/b1__search-cards"
        );
        expect(cardWrite?.data.activeRun).toMatchObject({
            id: "run1",
            phase: "waiting_runner",
            notBefore: HOLD,
            waitsForUsageLimit: true,
        });
    });

    it("does not rewrite a run that already waits until after the hold", async () => {
        seedRunner({ usageLimitedUntil: HOLD });
        seedRun("run1", { notBefore: new Date(HOLD.getTime() + HOLD_MS) });
        seedCard();

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );

        expect(fake.writes.some((write) => write.path === "run/run1")).toBe(
            false
        );
    });

    it("leaves the runs of another person alone", async () => {
        seedRunner({ usageLimitedUntil: HOLD });
        seedRun("run1", { triggeredBy: { userId: "u2", login: "other" } });
        seedCard();

        await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );

        expect(fake.writes.some((write) => write.path === "run/run1")).toBe(
            false
        );
    });

    it("hands the run over once the hold has passed", async () => {
        seedRunner({
            usageLimitedUntil: new Date(NOW.getTime() - ONE_SECOND_MS),
        });
        seedRun("run1");
        seedCard();

        const claim = await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            CURRENT_REPORT
        );

        expect(claim).toMatchObject({ run: { id: "run1" } });
    });
});

describe("runnerRepository usage hold", () => {
    const UNTIL = new Date(NOW.getTime() + ONE_HOUR_MS);

    it("holds every runner of the person and no one else's", async () => {
        seedRunner();
        fake.seed("runner/runnerB", { userId: "u1", deletedAt: null });
        fake.seed("runner/runnerC", { userId: "u2", deletedAt: null });

        await runnerRepository.holdForUsage("u1", UNTIL, NOW);

        const held = (path: string) =>
            fake.writes.find((write) => write.path === path)?.data
                .usageLimitedUntil;
        expect(held("runner/runnerA")).toEqual(UNTIL);
        expect(held("runner/runnerB")).toEqual(UNTIL);
        expect(held("runner/runnerC")).toBeUndefined();
    });

    it("keeps a hold that already runs longer", async () => {
        const LONGER = new Date(UNTIL.getTime() + ONE_HOUR_MS);
        seedRunner({ usageLimitedUntil: LONGER });

        await runnerRepository.holdForUsage("u1", UNTIL, NOW);

        expect(runnerWrites()).toEqual([]);
    });

    it("clears the hold only on the runners that have one", async () => {
        seedRunner({ usageLimitedUntil: UNTIL });
        fake.seed("runner/runnerB", { userId: "u1", deletedAt: null });

        await runnerRepository.clearUsageHold("u1", NOW);

        expect(
            fake.writes.find((write) => write.path === "runner/runnerA")?.data
                .usageLimitedUntil
        ).toBeNull();
        expect(
            fake.writes.some((write) => write.path === "runner/runnerB")
        ).toBe(false);
    });
});

const THREE_SLOTS = 3;

describe("runnerRepository.claimNext with slots", () => {
    const TWO_SLOTS = { ...CURRENT_REPORT, slots: 2 };
    const claimedId = (claim: unknown) =>
        claim !== null && typeof claim === "object" && "run" in claim
            ? (claim as { run: { id: string } }).run.id
            : null;

    it("hands a second run to a runner with a free slot and records both", async () => {
        seedRunner({ currentRunIds: ["held1"], slots: 2 });
        seedRun("held1", { runnerId: "runnerA" });
        seedRun("run2");

        const claim = await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            TWO_SLOTS
        );

        expect(claimedId(claim)).toBe("run2");
        expect(runnerWrites().at(-1)?.data.currentRunIds).toEqual([
            "held1",
            "run2",
        ]);
    });

    it("hands nothing over once every slot holds a live run", async () => {
        seedRunner({ currentRunIds: ["held1", "held2"], slots: 2 });
        seedRun("held1", { runnerId: "runnerA" });
        seedRun("held2", { runnerId: "runnerA" });
        seedRun("run3");

        expect(
            await runnerRepository.claimNext(credential(), mint, NOW, TWO_SLOTS)
        ).toEqual({ run: null, userId: "u1" });
    });

    it("counts a runner that reports no slots as one slot", async () => {
        seedRunner({ currentRunIds: ["held1"] });
        seedRun("held1", { runnerId: "runnerA" });
        seedRun("run2");

        expect(
            await runnerRepository.claimNext(credential(), mint, NOW)
        ).toEqual({ run: null, userId: "u1" });
    });

    it("drops from the list a run that is no longer active", async () => {
        seedRunner({ currentRunIds: ["old1"], slots: 1 });
        seedRun("old1", { runnerId: "runnerA", active: false });
        seedRun("run2");

        const claim = await runnerRepository.claimNext(
            credential(),
            mint,
            NOW,
            { ...CURRENT_REPORT, slots: 1 }
        );

        expect(claimedId(claim)).toBe("run2");
        expect(runnerWrites().at(-1)?.data.currentRunIds).toEqual(["run2"]);
        expect(runnerWrites().at(-1)?.data.slotFreedAt).toEqual(NOW);
    });

    it("marks the slot as opened when the runner comes back online", async () => {
        seedRunner({
            slots: 2,
            lastSeenAt: new Date(NOW.getTime() - FIVE_MINUTES_MS),
        });

        await runnerRepository.claimNext(credential(), mint, NOW, TWO_SLOTS);

        expect(runnerWrites().at(-1)?.data.slotFreedAt).toEqual(NOW);
    });

    it("keeps a legacy document with one active run busy", async () => {
        seedRunner({ currentRunId: "held1", currentRunIds: undefined });
        seedRun("held1", { runnerId: "runnerA" });
        seedRun("run2");

        expect(
            await runnerRepository.claimNext(
                credential(),
                mint,
                NOW,
                CURRENT_REPORT
            )
        ).toEqual({ run: null, userId: "u1" });
        expect(runnerWrites().at(-1)?.data.currentRunIds).toEqual(["held1"]);
    });

    it("writes the slots only when they change", async () => {
        seedRunner({
            version: CURRENT_REPORT.version,
            kinds: CURRENT_REPORT.kinds,
            slots: 2,
        });

        await runnerRepository.claimNext(credential(), mint, NOW, TWO_SLOTS);
        expect(runnerWrites()).toHaveLength(0);

        await runnerRepository.claimNext(credential(), mint, NOW, {
            ...CURRENT_REPORT,
            slots: THREE_SLOTS,
        });
        expect(runnerWrites()).toHaveLength(1);
        expect(runnerWrites()[0]?.data.slots).toBe(THREE_SLOTS);
    });
});

describe("runnerRepository.finishRun", () => {
    it("takes only the finished run out of a runner holding two", async () => {
        seedRunner({ currentRunIds: ["runA", "runB"], slots: 2 });
        seedRun("runA", { runnerId: "runnerA" });
        seedRun("runB", { runnerId: "runnerA" });

        const result = await runnerRepository.finishRun(
            { id: "runnerA", name: "mac" },
            "runA",
            { turns: 1, sandboxed: null, sessionId: null, worktreeKept: false },
            NOW
        );

        expect(result).toMatchObject({ ok: true, recorded: true });
        expect(runnerWrites().at(-1)?.data.currentRunIds).toEqual(["runB"]);
        expect(runnerWrites().at(-1)?.data.slotFreedAt).toEqual(NOW);
    });
});
