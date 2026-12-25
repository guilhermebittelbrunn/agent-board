/** biome-ignore-all lint/style/noMagicNumbers: counts are the fixtures of these cases; naming each one would hide what the case proves. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { newRunDocument } = await import("@/(shared)/mappers/run.mapper");
const { runnerRepository } = await import(
    "@/(shared)/repositories/runner.repository"
);

const SUFFIX = randomUUID().slice(0, 8);
const RUNNER = { id: `emu-continue-runner-${SUFFIX}`, name: "mac" };
const AT = new Date("2026-12-03T10:00:00.000Z");
const used: { runs: string[]; cards: string[] } = { runs: [], cards: [] };
let count = 0;

const db = () => getFirestoreAdmin();

async function seed(input: {
    endReason: "turn_limit" | "agent";
    lastRunId: (runId: string) => string;
}): Promise<{ runId: string; cardId: string }> {
    count += 1;
    const runId = `emu-continue-run-${SUFFIX}-${count}`;
    const cardId = `emu-continue-board__card-${SUFFIX}-${count}`;
    used.runs.push(runId);
    used.cards.push(cardId);
    await db()
        .collection("run")
        .doc(runId)
        .set({
            ...newRunDocument(
                {
                    kind: "card",
                    discoveryId: null,
                    auditId: null,
                    boardId: "emu-continue-board",
                    cardId,
                    slug: "card",
                    stageKey: "develop",
                    command: "/develop",
                    agent: null,
                    model: "opus",
                    effort: "high",
                    maxTurns: 100,
                    branch: "feat/card",
                    trigger: "drag",
                    triggeredBy: { userId: "p1", login: "octo" },
                    cycleId: null,
                    requestedExecutor: "auto",
                    modelOverride: null,
                    verify: null,
                },
                AT
            ),
            executor: "local",
            status: "finished",
            active: false,
            endReason: input.endReason,
            runnerId: RUNNER.id,
            runnerName: RUNNER.name,
        });
    await db()
        .collection("card")
        .doc(cardId)
        .set({
            boardId: "emu-continue-board",
            lastRun: {
                id: input.lastRunId(runId),
                stageKey: "develop",
                status: "finished",
                endReason: input.endReason,
            },
        });
    return { runId, cardId };
}

const finish = (runId: string, worktreeKept = true) =>
    runnerRepository.finishRun(
        RUNNER,
        runId,
        { turns: 5, sandboxed: null, sessionId: "sess-1", worktreeKept },
        AT
    );

afterAll(async () => {
    await Promise.all([
        ...used.runs.map((id) => db().collection("run").doc(id).delete()),
        ...used.cards.map((id) => db().collection("card").doc(id).delete()),
        ...used.runs.map((id) =>
            db().collection("runSession").doc(id).delete()
        ),
    ]);
});

describe("finishRun and the continuation of a stage", () => {
    it("writes lastRun.continuation when the run is the card's last and hit the turn limit", async () => {
        const { runId, cardId } = await seed({
            endReason: "turn_limit",
            lastRunId: (id) => id,
        });

        await finish(runId);

        const card = (await db().collection("card").doc(cardId).get()).data();
        expect(card?.lastRun.continuation).toMatchObject({
            runnerName: "mac",
            ownerLogin: "octo",
            keptAt: AT.toISOString(),
            continuations: 0,
        });
        const run = (await db().collection("run").doc(runId).get()).data();
        expect(run).toMatchObject({ sessionId: "sess-1", worktreeId: runId });
    });

    it("leaves the card alone when another run took its place", async () => {
        const { runId, cardId } = await seed({
            endReason: "turn_limit",
            lastRunId: () => "someone-else",
        });

        await finish(runId);

        const card = (await db().collection("card").doc(cardId).get()).data();
        expect(card?.lastRun.continuation).toBeUndefined();
    });

    it("keeps no worktree for another end reason, even when the runner says it did", async () => {
        const { runId, cardId } = await seed({
            endReason: "agent",
            lastRunId: (id) => id,
        });

        await finish(runId);

        const card = (await db().collection("card").doc(cardId).get()).data();
        expect(card?.lastRun.continuation).toBeUndefined();
        const run = (await db().collection("run").doc(runId).get()).data();
        expect(run?.worktreeId).toBeNull();
    });
});

/** A cut run and, when the board already closed it, the retry queued behind it. */
async function seedCut(input: {
    endReason: "usage_limited" | "timeout" | null;
    activeRun: "queued" | "none";
}) {
    count += 1;
    const runId = `emu-resume-run-${SUFFIX}-${count}`;
    const nextId = `${runId}-next`;
    const cardId = `emu-resume-board__card-${SUFFIX}-${count}`;
    used.runs.push(runId, nextId);
    used.cards.push(cardId);
    const base = newRunDocument(
        {
            kind: "card",
            discoveryId: null,
            auditId: null,
            boardId: "emu-resume-board",
            cardId,
            slug: "card",
            stageKey: "develop",
            command: "/develop",
            agent: null,
            model: "opus",
            effort: "high",
            maxTurns: 100,
            branch: "feat/card",
            trigger: "drag",
            triggeredBy: { userId: "p1", login: "octo" },
            cycleId: null,
            requestedExecutor: "auto",
            modelOverride: null,
            verify: null,
        },
        AT
    );
    const closed = input.endReason !== null;
    await db()
        .collection("run")
        .doc(runId)
        .set({
            ...base,
            executor: "local",
            status: closed ? "finished" : "running",
            active: !closed,
            endReason: input.endReason,
            runnerId: RUNNER.id,
            runnerName: RUNNER.name,
        });
    if (closed) {
        await db()
            .collection("run")
            .doc(nextId)
            .set({ ...base, trigger: "usage_limit", previousRunId: runId });
    }
    const activeRunId = input.activeRun === "queued" ? nextId : null;
    await db()
        .collection("card")
        .doc(cardId)
        .set({
            boardId: "emu-resume-board",
            activeRunId,
            activeRun: activeRunId
                ? { id: activeRunId, phase: "queued" }
                : null,
        });
    return { runId, nextId, cardId };
}

const read = async (collection: string, id: string) =>
    (await db().collection(collection).doc(id).get()).data();

describe("finishRun and the automatic resume of a stage", () => {
    it("links the queued run and names the runner on the card", async () => {
        const { runId, nextId, cardId } = await seedCut({
            endReason: "usage_limited",
            activeRun: "queued",
        });

        const result = await finish(runId);

        expect(result).toMatchObject({ ok: true, resume: "linked" });
        expect((await read("run", nextId))?.continuation).toMatchObject({
            fromRunId: runId,
            sessionId: "sess-1",
            worktreeId: runId,
            reason: "usage_limited",
            number: 0,
        });
        expect((await read("card", cardId))?.activeRun).toMatchObject({
            id: nextId,
            phase: "queued",
            continuesOn: "mac",
        });
    });

    it("keeps the folder on a run the board has not closed yet", async () => {
        const { runId } = await seedCut({
            endReason: null,
            activeRun: "none",
        });

        await runnerRepository.finishRun(
            RUNNER,
            runId,
            {
                turns: 5,
                sandboxed: null,
                sessionId: "sess-1",
                worktreeKept: true,
                exit: "deadline",
            },
            AT
        );

        expect(await read("run", runId)).toMatchObject({
            sessionId: "sess-1",
            worktreeId: runId,
        });
    });

    it("links nothing once a person stopped the card", async () => {
        const { runId, nextId } = await seedCut({
            endReason: "usage_limited",
            activeRun: "none",
        });

        const result = await finish(runId);

        expect(result).toMatchObject({ ok: true, resume: "kept" });
        expect((await read("run", nextId))?.continuation).toBeNull();
    });
});
