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
