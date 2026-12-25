/** biome-ignore-all lint/style/noMagicNumbers: sequence numbers, counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { randomUUID } from "node:crypto";
import type { RunSessionEvent } from "@repo/kanban-contract";
import { Timestamp } from "firebase-admin/firestore";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { newRunDocument } = await import("@/(shared)/mappers/run.mapper");
const { runnerRepository } = await import(
    "@/(shared)/repositories/runner.repository"
);

const SUFFIX = randomUUID().slice(0, 8);
const RUNNER = { id: `emu-session-runner-${SUFFIX}`, name: "mac" };
const AT = new Date("2026-12-03T10:00:00.000Z");
const THIRTY_DAYS_MS = 30 * 86_400_000;
const usedRuns: string[] = [];
let count = 0;

const db = () => getFirestoreAdmin();

async function seedRun(): Promise<string> {
    count += 1;
    const id = `emu-session-${SUFFIX}-${count}`;
    usedRuns.push(id);
    await db()
        .collection("run")
        .doc(id)
        .set({
            ...newRunDocument(
                {
                    kind: "card",
                    discoveryId: null,
                    auditId: null,
                    boardId: "emu-session-board",
                    cardId: "emu-session-board__card",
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
            status: "running",
            runnerId: RUNNER.id,
            claimedAt: AT,
            startedAt: AT,
        });
    return id;
}

const tool = (seq: number, detail = ""): RunSessionEvent => ({
    seq,
    at: AT.toISOString(),
    kind: "tool",
    name: "Bash",
    detail,
    subagent: false,
});

const sessionOf = async (runId: string) =>
    (await db().collection("runSession").doc(runId).get()).data();

afterAll(async () => {
    await Promise.all(
        usedRuns.flatMap((id) => [
            db().collection("run").doc(id).delete(),
            db().collection("runSession").doc(id).delete(),
        ])
    );
});

describe("run session in the runner's transactions", () => {
    it("writes the session with the heartbeat, with expiresAt as a Timestamp", async () => {
        const runId = await seedRun();

        const checked = await runnerRepository.recordTurns(
            RUNNER,
            runId,
            { turns: 3, session: { events: [tool(1), tool(2)] } },
            AT
        );

        expect(checked).toMatchObject({ ok: true, sessionSeq: 2 });
        const stored = await sessionOf(runId);
        expect(stored?.lastSeq).toBe(2);
        expect(stored?.events).toHaveLength(2);
        expect(stored?.boardId).toBe("emu-session-board");
        expect(stored?.expiresAt).toBeInstanceOf(Timestamp);
        expect((stored?.expiresAt as Timestamp).toMillis()).toBe(
            AT.getTime() + THIRTY_DAYS_MS
        );
    });

    it("does not write a session for a heartbeat without events", async () => {
        const runId = await seedRun();

        const checked = await runnerRepository.recordTurns(
            RUNNER,
            runId,
            { turns: 1 },
            AT
        );

        expect(checked).toMatchObject({ ok: true, sessionSeq: null });
        expect(await sessionOf(runId)).toBeUndefined();
    });

    it("masks a secret before storing it", async () => {
        const runId = await seedRun();
        const secret = `gh${"p"}_${"A1".repeat(20)}`;

        await runnerRepository.recordTurns(
            RUNNER,
            runId,
            {
                turns: 1,
                session: {
                    events: [tool(1, `curl com ${secret}`)],
                },
            },
            AT
        );

        const stored = await sessionOf(runId);
        expect(JSON.stringify(stored?.events)).not.toContain(secret);
        expect(JSON.stringify(stored?.events)).toContain("***");
    });

    it("keeps the masked last tool on the run and ignores a heartbeat with only text", async () => {
        const runId = await seedRun();
        const secret = `gh${"p"}_${"A1".repeat(20)}`;
        const lastActionOf = async () =>
            (await db().collection("run").doc(runId).get()).data()?.lastAction;

        await runnerRepository.recordTurns(
            RUNNER,
            runId,
            {
                turns: 1,
                session: { events: [tool(1), tool(2, `curl com ${secret}`)] },
            },
            AT
        );
        const first = await lastActionOf();
        expect(first).toMatchObject({ name: "Bash", subagent: false });
        expect(first.detail).toContain("***");
        expect(first.detail).not.toContain(secret);

        await runnerRepository.recordTurns(
            RUNNER,
            runId,
            {
                turns: 2,
                session: {
                    events: [
                        {
                            seq: 3,
                            at: AT.toISOString(),
                            kind: "text",
                            text: "ok",
                        },
                    ],
                },
            },
            AT
        );
        expect(await lastActionOf()).toEqual(first);
    });

    it("keeps two concurrent heartbeats with overlapping events free of duplicates", async () => {
        const runId = await seedRun();

        await Promise.all([
            runnerRepository.recordTurns(
                RUNNER,
                runId,
                {
                    turns: 2,
                    session: {
                        events: [tool(1), tool(2), tool(3)],
                    },
                },
                AT
            ),
            runnerRepository.recordTurns(
                RUNNER,
                runId,
                {
                    turns: 3,
                    session: {
                        events: [tool(2), tool(3), tool(4)],
                    },
                },
                AT
            ),
        ]);

        const stored = await sessionOf(runId);
        const seqs = (stored?.events as RunSessionEvent[]).map(
            (event) => event.seq
        );
        expect(new Set(seqs).size).toBe(seqs.length);
        expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
        expect(stored?.lastSeq).toBe(Math.max(...seqs));
    });

    it("writes the tail and closes the session on finish, and nothing enters afterwards", async () => {
        const runId = await seedRun();
        await runnerRepository.recordTurns(
            RUNNER,
            runId,
            {
                turns: 1,
                session: {
                    events: [tool(1)],
                },
            },
            AT
        );

        const finished = await runnerRepository.finishRun(
            RUNNER,
            runId,
            {
                turns: 2,
                sandboxed: null,
                sessionId: null,
                worktreeKept: false,
                session: { events: [tool(2)] },
            },
            AT
        );
        const late = await runnerRepository.recordTurns(
            RUNNER,
            runId,
            {
                turns: 3,
                session: {
                    events: [tool(3)],
                },
            },
            AT
        );

        expect(finished).toMatchObject({ ok: true, recorded: true });
        const stored = await sessionOf(runId);
        expect(stored?.lastSeq).toBe(2);
        expect(stored?.closedAt).toBeInstanceOf(Timestamp);
        expect(late).toMatchObject({ ok: true, sessionSeq: null });
    });

    it("creates no session when the run finishes without events", async () => {
        const runId = await seedRun();

        await runnerRepository.finishRun(
            RUNNER,
            runId,
            { turns: 1, sandboxed: null, sessionId: null, worktreeKept: false },
            AT
        );

        expect(await sessionOf(runId)).toBeUndefined();
    });
});
