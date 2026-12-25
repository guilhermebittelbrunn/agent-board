import { randomUUID } from "node:crypto";
import { parseBoardConfig, retryBackoffMs } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// No GitHub App variables: against the emulator the board answers with the sample client.
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { SAMPLE_BOARD_CONFIGS } = await import(
    "@/(shared)/lib/github/github-sample-repositories"
);
const { boardMapper } = await import("@/(shared)/mappers/board.mapper");
const { boardRepository } = await import(
    "@/(shared)/repositories/board.repository"
);
const { resumeDispatches } = await import(
    "@/(shared)/lib/orchestrator/dispatch-pause"
);
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);
const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);
const { applyPullRequestEvent, MAX_CYCLE_QUEUE_CHANGES } = await import(
    "@repo/kanban-contract"
);
const { completeRun, settlePullRequest, stopRun, tick, triggerStage } =
    await import("@/(shared)/lib/orchestrator/orchestrator");
const { FAKE_RUN_DURATION_MS } = await import(
    "@/(shared)/lib/orchestrator/fake-executor"
);
const { createCycle, editQueue, pauseCycle, resumeCycle, stopCycle } =
    await import("@/(shared)/lib/orchestrator/cycle");
const { cycleRepository } = await import(
    "@/(shared)/repositories/cycle.repository"
);
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);
const { runnerRepository } = await import(
    "@/(shared)/repositories/runner.repository"
);

const RUN_ID = randomUUID();
const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const config = parsed.data;
const ONE_SECOND_MS = 1000;
const OCTO = { userId: "p-owner", login: "octo" };
const usedBoards: string[] = [];
let boardCount = 0;

const db = () => getFirestoreAdmin();

/** `flowSettings` is the board's own override over board.yml, as the Configuration screen stores it. */
async function createBoard(
    stageSettings: BoardDTO["stageSettings"] = {},
    flowSettings: { maxStageRetries?: number } = {}
): Promise<BoardDTO> {
    boardCount += 1;
    const id = `emu-orchestrator-${RUN_ID}-${boardCount}`;
    usedBoards.push(id);
    const at = new Date("2026-11-26T09:00:00.000Z");
    const document = {
        ownerUserId: OCTO.userId,
        ownerGithubId: "1",
        name: "sample-app",
        repository: {
            installationId: 1,
            owner: "agent-board-demo",
            name: "sample-app",
            fullName: "agent-board-demo/sample-app",
            defaultBranch: "main",
            private: false,
        },
        config,
        configSource: {
            path: ".kanban/board.yml",
            ref: "main",
            sha: "x",
            readAt: at,
        },
        stageSettings,
        flowSettings,
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
    };
    await db().collection("board").doc(id).set(document);
    return boardMapper.toDTO({ id, ...document });
}

async function createCard(boardId: string, slug: string): Promise<string> {
    const id = `${boardId}__${slug}`;
    const at = new Date("2026-11-26T09:00:00.000Z");
    await db()
        .collection("card")
        .doc(id)
        .set({
            boardId,
            slug,
            title: slug,
            spec: {
                path: `specs/features/${slug}.md`,
                sha: "x",
                status: "approved",
            },
            ready: true,
            orphan: false,
            lane: "tasks",
            stageKey: null,
            state: "idle",
            reworkLoops: 0,
            order: 0,
            branch: `feat/${slug}`,
            movedAt: null,
            movedByUserId: null,
            syncedAt: at,
            createdAt: at,
            updatedAt: at,
            deletedAt: null,
        });
    return id;
}

const scriptCard = (cardId: string, outcomes: string[]) =>
    db()
        .collection("fakeExecutorScript")
        .doc(cardId)
        .set({ outcomes, claims: {} });

const runsOf = async (cardId: string) =>
    (await db().collection("run").where("cardId", "==", cardId).get()).docs.map(
        (docSnap) => docSnap.data()
    );

/** Reads the board the way the screen polls it, the clock moving one fake run at a time. */
async function driveUntilSettled(board: BoardDTO, cardId: string, start: Date) {
    const MAX_READS = 30;
    const initial = await cardRepository.findById(cardId);
    const stages: string[] = initial?.stageKey ? [initial.stageKey] : [];
    let now = start;
    for (let read = 0; read < MAX_READS; read += 1) {
        now = new Date(now.getTime() + FAKE_RUN_DURATION_MS);
        await tick(board, now);
        const card = await cardRepository.findById(cardId);
        if (card?.activeRunId === null) {
            return { card, stages };
        }
        if (card?.stageKey && stages.at(-1) !== card.stageKey) {
            stages.push(card.stageKey);
        }
    }
    throw new Error(`${cardId} did not settle after ${MAX_READS} reads`);
}

afterAll(async () => {
    for (const boardId of usedBoards) {
        for (const collection of ["card", "run", "cardEvent", "cycle"]) {
            const snapshot = await db()
                .collection(collection)
                .where("boardId", "==", boardId)
                .get();
            await Promise.all(
                snapshot.docs.map((docSnap) => docSnap.ref.delete())
            );
        }
        const scripts = await db()
            .collection("fakeExecutorScript")
            .where("__name__", ">=", boardId)
            .where("__name__", "<", `${boardId}~`)
            .get();
        await Promise.all(scripts.docs.map((docSnap) => docSnap.ref.delete()));
        await db().collection("board").doc(boardId).delete();
    }
});

describe("orchestrator against the Firestore emulator", () => {
    it("lets only one of two simultaneous triggers on a card through", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "twin-drag");
        const now = new Date("2026-11-26T10:00:00.000Z");

        const results = await Promise.all([
            triggerStage({
                board,
                slug: "twin-drag",
                stageKey: "analyze",
                by: OCTO,
                now,
            }),
            triggerStage({
                board,
                slug: "twin-drag",
                stageKey: "analyze",
                by: OCTO,
                now,
            }),
        ]);

        expect(results.filter((result) => result.ok)).toHaveLength(1);
        expect(results.find((result) => !result.ok)).toMatchObject({
            ok: false,
            code: "CARD_RUN_ACTIVE",
        });
        expect(await runsOf(cardId)).toHaveLength(1);
    });

    it("stores the request with the run it starts, and nothing when the trigger is refused", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "with-request");
        const now = new Date("2026-11-26T10:00:00.000Z");

        const started = await triggerStage({
            board,
            slug: "with-request",
            stageKey: "analyze",
            by: OCTO,
            feedback: "split in two",
            now,
        });
        const refused = await triggerStage({
            board,
            slug: "with-request",
            stageKey: "analyze",
            by: OCTO,
            feedback: "again",
            now,
        });

        expect(started.ok).toBe(true);
        expect(refused).toMatchObject({ ok: false, code: "CARD_RUN_ACTIVE" });
        const events = (await cardEventRepository.listByCard(cardId)).filter(
            (event) => event.type === "comment"
        );
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({
            type: "comment",
            markdown: "split in two",
            stageKey: "analyze",
            runId: started.ok ? started.run.id : "",
            author: { kind: "person", login: "octo" },
        });
        const runs = await runRepository.listByCard(cardId);
        expect(runs.map((run) => run.id)).toEqual(
            started.ok ? [started.run.id] : []
        );
    });

    it("applies a repeated stage result once, creating one next run", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "repeated-result");
        const now = new Date("2026-11-26T10:00:00.000Z");
        const triggered = await triggerStage({
            board,
            slug: "repeated-result",
            stageKey: "analyze",
            by: OCTO,
            now,
        });
        if (!triggered.ok) {
            throw new Error(triggered.code);
        }

        const results = await Promise.all(
            ["first", "repeated", "late"].map(() =>
                completeRun({
                    board,
                    runId: triggered.run.id,
                    outcome: "success",
                    endReason: "agent",
                    now,
                })
            )
        );

        expect(results.filter((result) => !result.ignored)).toHaveLength(1);
        const runs = await runsOf(cardId);
        expect(runs).toHaveLength(2);
        expect(runs.filter((run) => run.stageKey === "develop")).toHaveLength(
            1
        );
        expect(await cardRepository.findById(cardId)).toMatchObject({
            stageKey: "develop",
            state: "running",
            lastRun: { stageKey: "analyze", outcome: "success" },
        });
    });

    describe("the last tool action of a run", () => {
        const lastAction = (at: Date) => ({
            name: "Bash",
            detail: "pnpm test",
            subagent: false,
            at,
        });

        async function startWithAction(slug: string, now: Date) {
            const board = await createBoard();
            const cardId = await createCard(board.id, slug);
            const triggered = await triggerStage({
                board,
                slug,
                stageKey: "analyze",
                by: OCTO,
                now,
            });
            if (!triggered.ok) {
                throw new Error(triggered.code);
            }
            const runRef = db().collection("run").doc(triggered.run.id);
            await runRef.update({ lastAction: lastAction(now) });
            return { board, cardId, runRef, runId: triggered.run.id };
        }

        it("clears it on the run that finished and starts the next run without one", async () => {
            const now = new Date("2026-11-26T10:00:00.000Z");
            const { board, cardId, runRef, runId } = await startWithAction(
                "action-finished",
                now
            );
            expect((await runRef.get()).data()?.lastAction).toMatchObject({
                name: "Bash",
            });

            await completeRun({
                board,
                runId,
                outcome: "success",
                endReason: "agent",
                now,
            });

            expect((await runRef.get()).data()?.lastAction).toBeNull();
            const next = (await runsOf(cardId)).find((run) => run.active);
            expect(next?.lastAction ?? null).toBeNull();
        });

        it("clears it on the run a person stopped", async () => {
            const now = new Date("2026-11-26T10:00:00.000Z");
            const { board, runRef } = await startWithAction(
                "action-stopped",
                now
            );

            await stopRun({ board, slug: "action-stopped", by: OCTO, now });

            expect((await runRef.get()).data()?.lastAction).toBeNull();
        });
    });

    it("keeps the last result of each stage on the card, and a stage without one erases nothing", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "stage-results");
        const now = new Date("2026-11-26T10:00:00.000Z");
        const triggered = await triggerStage({
            board,
            slug: "stage-results",
            stageKey: "analyze",
            by: OCTO,
            now,
        });
        if (!triggered.ok) {
            throw new Error(triggered.code);
        }
        const finishActive = async (
            outcome: "success" | "needs_rework",
            stageResult?: { label: string; tone: "positive" | "negative" }
        ) => {
            const card = await cardRepository.findById(cardId);
            await completeRun({
                board,
                runId: card?.activeRunId as string,
                outcome,
                endReason: "agent",
                stageResult,
                now,
            });
            return (await cardRepository.findById(cardId))?.stageResults;
        };

        await finishActive("success", { label: "Aprovada", tone: "positive" });
        const afterSilent = await finishActive("success");
        expect(afterSilent).toMatchObject([
            { stageKey: "analyze", label: "Aprovada", tone: "positive" },
        ]);

        await finishActive("needs_rework", {
            label: "Reprovada · 12/35",
            tone: "negative",
        });
        await finishActive("success");
        const replaced = await finishActive("success", {
            label: "Aprovada · 30/35",
            tone: "positive",
        });

        expect(replaced).toHaveLength(2);
        expect(replaced).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    stageKey: "analyze",
                    label: "Aprovada",
                }),
                expect.objectContaining({
                    stageKey: "review",
                    label: "Aprovada · 30/35",
                    tone: "positive",
                    at: now.toISOString(),
                }),
            ])
        );
    });

    it("keeps the second card queued when the column's limit is one", async () => {
        const board = await createBoard({
            analyze: { wipLimit: 1, approvalGate: false },
        });
        const first = await createCard(board.id, "wip-first");
        const second = await createCard(board.id, "wip-second");
        const now = new Date("2026-11-26T10:00:00.000Z");

        await Promise.all([
            triggerStage({
                board,
                slug: "wip-first",
                stageKey: "analyze",
                by: OCTO,
                now,
            }),
            triggerStage({
                board,
                slug: "wip-second",
                stageKey: "analyze",
                by: OCTO,
                now,
            }),
        ]);

        const states = await Promise.all(
            [first, second].map(
                async (id) => (await cardRepository.findById(id))?.state
            )
        );
        expect(states.sort()).toEqual(["queued", "running"]);
        const live = await runRepository.listActiveByBoard(board.id);
        expect(live.map((run) => run.status).sort()).toEqual([
            "queued",
            "running",
        ]);

        const running = live.find((run) => run.status === "running");
        await stopRun({
            board,
            slug: running?.slug ?? "",
            by: OCTO,
            now,
        });
        const afterStop = await runRepository.listActiveByBoard(board.id);
        expect(afterStop.map((run) => run.status)).toEqual(["running"]);
    });

    it("keeps a run queued while the stored board is paused, keeps who paused first, and starts it on resume", async () => {
        const board = await createBoard({
            analyze: { wipLimit: 1, approvalGate: false },
        });
        await createCard(board.id, "pause-first");
        await createCard(board.id, "pause-second");
        const now = new Date("2026-11-26T10:00:00.000Z");
        const other = { userId: "p-other", login: "ana" };

        const paused = await boardRepository.pauseDispatches(
            board.id,
            OCTO,
            now
        );
        const again = await boardRepository.pauseDispatches(
            board.id,
            other,
            new Date(now.getTime() + ONE_SECOND_MS)
        );

        expect(paused?.changed).toBe(true);
        expect(again?.changed).toBe(false);
        expect(again?.board.dispatchPause).toEqual({
            pausedAt: now.toISOString(),
            pausedBy: OCTO,
        });

        for (const slug of ["pause-first", "pause-second"]) {
            await triggerStage({
                board,
                slug,
                stageKey: "analyze",
                by: OCTO,
                now,
            });
        }
        const held = await runRepository.listActiveByBoard(board.id);
        expect(held.map((run) => run.status)).toEqual(["queued", "queued"]);

        const resumed = await resumeDispatches({ board, now });

        expect(resumed).toMatchObject({ ok: true, changed: true });
        const afterResume = await runRepository.listActiveByBoard(board.id);
        expect(afterResume.map((run) => run.status).sort()).toEqual([
            "queued",
            "running",
        ]);
        const stored = await boardRepository.findById(board.id);
        expect(stored?.dispatchPause).toBeNull();
    });

    it("walks the card through every stage, opens its pull request and takes it to Done on merge", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "happy-path");
        const start = new Date("2026-11-26T10:00:00.000Z");
        await triggerStage({
            board,
            slug: "happy-path",
            stageKey: "analyze",
            by: OCTO,
            now: start,
        });

        const { card, stages } = await driveUntilSettled(board, cardId, start);

        expect(stages).toEqual(["analyze", "develop", "review", "test", "pr"]);
        expect(card).toMatchObject({
            lane: "stage",
            stageKey: "pr",
            state: "idle",
            lastRun: { stageKey: "pr", outcome: "success" },
            pullRequestError: null,
            doneBySync: false,
            pullRequest: {
                state: "open",
                draft: true,
                headRef: "feat/happy-path",
                baseRef: "main",
                openedByBoard: true,
                dispatchAs: OCTO,
            },
        });
        const number = card?.pullRequest?.number as number;

        // What the merge webhook writes, against the real transaction and mapper.
        await cardRepository.updatePullRequest(cardId, (stored) =>
            stored.pullRequest?.number === number
                ? {
                      pullRequest: applyPullRequestEvent(stored.pullRequest, {
                          kind: "closed",
                          merged: true,
                          byLogin: "qa-pr-flow",
                          mergeCommitSha: null,
                          at: new Date().toISOString(),
                      }),
                  }
                : null
        );
        await settlePullRequest(board, cardId);

        expect(await cardRepository.findById(cardId)).toMatchObject({
            lane: "done",
            stageKey: null,
            state: "idle",
            movedByUserId: null,
            pullRequest: { state: "merged", closedByLogin: "qa-pr-flow" },
        });
        const reports = await db()
            .collection("cardEvent")
            .where("cardId", "==", cardId)
            .where("type", "==", "report")
            .get();
        expect(reports.size).toBe(config.stages.length);
        expect(reports.docs.every((docSnap) => docSnap.data().runId)).toBe(
            true
        );
    });

    it("loops back on rework twice and stops waiting for a person on the third", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "rework-path");
        await scriptCard(cardId, [
            "success",
            "success",
            "needs_rework",
            "success",
            "needs_rework",
            "success",
            "needs_rework",
        ]);
        const start = new Date("2026-11-26T10:00:00.000Z");
        await triggerStage({
            board,
            slug: "rework-path",
            stageKey: "analyze",
            by: OCTO,
            now: start,
        });

        const { card, stages } = await driveUntilSettled(board, cardId, start);

        expect(await runsOf(cardId)).toHaveLength(stages.length);
        expect(stages).toEqual([
            "analyze",
            "develop",
            "review",
            "develop",
            "review",
            "develop",
            "review",
        ]);
        expect(card).toMatchObject({
            lane: "stage",
            stageKey: "review",
            state: "waiting_input",
            reworkLoops: 2,
            activeRunId: null,
        });
    });

    it("fails a silent run on its deadline once the board allows no retry", async () => {
        const board = await createBoard({}, { maxStageRetries: 0 });
        const cardId = await createCard(board.id, "silent-run");
        await scriptCard(cardId, ["silent"]);
        const start = new Date("2026-11-26T10:00:00.000Z");
        await triggerStage({
            board,
            slug: "silent-run",
            stageKey: "analyze",
            by: OCTO,
            now: start,
        });

        await tick(board, new Date(start.getTime() + FAKE_RUN_DURATION_MS));
        expect(await cardRepository.findById(cardId)).toMatchObject({
            state: "running",
        });

        const MS_PER_MINUTE = 60_000;
        await tick(
            board,
            new Date(
                start.getTime() +
                    config.limits.stageTimeoutMinutes * MS_PER_MINUTE
            )
        );
        expect(await cardRepository.findById(cardId)).toMatchObject({
            stageKey: "analyze",
            state: "failed",
            activeRunId: null,
            lastRun: { outcome: "failed", endReason: "timeout" },
        });
    });

    it("repeats a silent run after its deadline, waiting before the retry starts", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "silent-retry");
        await scriptCard(cardId, ["silent", "success"]);
        const start = new Date("2026-11-26T10:00:00.000Z");
        await triggerStage({
            board,
            slug: "silent-retry",
            stageKey: "analyze",
            by: OCTO,
            modelChoice: { model: "haiku", effort: "max" },
            now: start,
        });

        const MS_PER_MINUTE = 60_000;
        const deadline = new Date(
            start.getTime() + config.limits.stageTimeoutMinutes * MS_PER_MINUTE
        );
        await tick(board, deadline);
        const retryAt = new Date(deadline.getTime() + retryBackoffMs(1));
        const waiting = await cardRepository.findById(cardId);
        expect(waiting).toMatchObject({
            stageKey: "analyze",
            state: "queued",
            retries: 1,
            lastRun: { outcome: "failed", endReason: "timeout" },
            activeRun: { phase: "queued", notBefore: retryAt.toISOString() },
        });

        await tick(board, new Date(retryAt.getTime() - 1));
        expect(await cardRepository.findById(cardId)).toMatchObject({
            state: "queued",
        });

        await tick(board, retryAt);
        expect(await cardRepository.findById(cardId)).toMatchObject({
            state: "running",
            activeRunId: waiting?.activeRunId,
            activeRun: { phase: "running" },
        });
        const runs = await runsOf(cardId);
        expect(runs.map((run) => run.trigger).sort()).toEqual([
            "drag",
            "retry",
        ]);
        expect(runs.map((run) => run.modelOverride)).toEqual([
            { model: "haiku", effort: "max" },
            { model: "haiku", effort: "max" },
        ]);
    });

    it("runs a cycle one spec at a time past the approval gate and closes it", async () => {
        const board = await createBoard({
            analyze: { wipLimit: null, approvalGate: true },
        });
        const first = await createCard(board.id, "cycle-first");
        const second = await createCard(board.id, "cycle-second");
        const start = new Date("2026-11-26T10:00:00.000Z");
        const created = await createCycle({
            board,
            input: {
                slugs: ["cycle-first", "cycle-second"],
                options: {
                    until: "pull_request",
                    concurrency: 1,
                    onFailure: "skip",
                    requestedExecutor: "auto",
                },
            },
            by: OCTO,
            now: start,
        });
        if (!created.ok) {
            throw new Error(created.code);
        }
        const cycleId = created.cycle.id;

        const MAX_READS = 40;
        let now = start;
        for (let read = 0; read < MAX_READS; read += 1) {
            const cycle = await cycleRepository.findById(cycleId);
            if (cycle?.status !== "running") {
                break;
            }
            now = new Date(now.getTime() + FAKE_RUN_DURATION_MS);
            await tick(board, now);
        }

        const cycle = await cycleRepository.findById(cycleId);
        expect(cycle).toMatchObject({
            status: "finished",
            endReason: "completed",
            items: [
                { slug: "cycle-first", status: "done" },
                { slug: "cycle-second", status: "done" },
            ],
        });
        for (const cardId of [first, second]) {
            expect(await cardRepository.findById(cardId)).toMatchObject({
                lane: "stage",
                stageKey: "pr",
                state: "idle",
                cycleId: null,
                pullRequest: { state: "open" },
            });
        }
        const firstRuns = await runsOf(first);
        const secondRuns = await runsOf(second);
        expect(firstRuns.every((run) => run.cycleId === cycleId)).toBe(true);
        const lastOfFirst = Math.max(
            ...firstRuns.map((run) => run.finishedAt.toMillis())
        );
        const firstOfSecond = Math.min(
            ...secondRuns.map((run) => run.queuedAt.toMillis())
        );
        expect(firstOfSecond).toBeGreaterThanOrEqual(lastOfFirst);
        const boardDoc = await db().collection("board").doc(board.id).get();
        expect(boardDoc.data()?.runningCycleId).toBeNull();
        const reports = await db()
            .collection("cardEvent")
            .where("cycleId", "==", cycleId)
            .where("type", "==", "report")
            .get();
        expect(reports.size).toBe(2 * config.stages.length);
        expect(
            reports.docs.some((docSnap) =>
                (docSnap.data().decisions ?? []).some(
                    (decision: { product: boolean }) => decision.product
                )
            )
        ).toBe(true);
    });

    it("lets only one of two cycles created at once run, and starts the other after it", async () => {
        const board = await createBoard();
        await createCard(board.id, "queue-a");
        await createCard(board.id, "queue-b");
        const start = new Date("2026-11-26T10:00:00.000Z");
        const options = {
            until: "testing" as const,
            concurrency: 1 as const,
            onFailure: "skip" as const,
            requestedExecutor: "auto" as const,
        };
        const results = await Promise.all(
            ["queue-a", "queue-b"].map((slug) =>
                createCycle({
                    board,
                    input: { slugs: [slug], options },
                    by: OCTO,
                    now: start,
                })
            )
        );
        const cycles = results.map((result) => {
            if (!result.ok) {
                throw new Error(result.code);
            }
            return result.cycle;
        });
        expect(cycles.map((cycle) => cycle.status).sort()).toEqual([
            "queued",
            "running",
        ]);
        const queued = cycles.find((cycle) => cycle.status === "queued");
        const boardDoc = await db().collection("board").doc(board.id).get();
        expect(boardDoc.data()?.runningCycleId).toBe(
            cycles.find((cycle) => cycle.status === "running")?.id
        );

        const MAX_READS = 40;
        let now = start;
        for (let read = 0; read < MAX_READS; read += 1) {
            const stored = await cycleRepository.findById(queued?.id ?? "");
            if (stored?.status === "finished") {
                break;
            }
            now = new Date(now.getTime() + FAKE_RUN_DURATION_MS);
            await tick(board, now);
        }
        const stored = await Promise.all(
            cycles.map((cycle) => cycleRepository.findById(cycle.id))
        );
        expect(stored.map((cycle) => cycle?.status)).toEqual([
            "finished",
            "finished",
        ]);
        for (const slug of ["queue-a", "queue-b"]) {
            expect(
                await cardRepository.findById(`${board.id}__${slug}`)
            ).toMatchObject({ stageKey: "test", state: "idle", cycleId: null });
        }
    });
    it("edits the queue of a running cycle and ends it when the last pending spec leaves", async () => {
        const board = await createBoard();
        for (const slug of ["edit-a", "edit-b", "edit-c", "edit-next"]) {
            await createCard(board.id, slug);
        }
        const start = new Date("2026-11-26T10:00:00.000Z");
        const options = {
            until: "testing" as const,
            concurrency: 1 as const,
            onFailure: "skip" as const,
            requestedExecutor: "auto" as const,
        };
        const running = await createCycle({
            board,
            input: { slugs: ["edit-a", "edit-b", "edit-c"], options },
            by: OCTO,
            now: start,
        });
        const queued = await createCycle({
            board,
            input: { slugs: ["edit-next"], options },
            by: OCTO,
            now: start,
        });
        if (!(running.ok && queued.ok)) {
            throw new Error("cycle refused");
        }
        const cycleId = running.cycle.id;
        // A paused card holds its next stage, so the first spec has to leave on this one.
        await scriptCard(`${board.id}__edit-a`, ["needs_input"]);
        const pause = await pauseCycle({
            board,
            cycleId,
            by: OCTO,
            now: start,
        });
        expect(pause.ok).toBe(true);

        const moved = await editQueue({
            board,
            cycleId,
            edit: {
                action: "move",
                slug: "edit-c",
                direction: "up",
                over: "edit-b",
            },
            by: OCTO,
            now: start,
        });
        expect(moved).toMatchObject({ ok: true });

        const MAX_READS = 40;
        let now = start;
        for (let read = 0; read < MAX_READS; read += 1) {
            const cycle = await cycleRepository.findById(cycleId);
            if (cycle?.items[0]?.status !== "running") {
                break;
            }
            now = new Date(now.getTime() + FAKE_RUN_DURATION_MS);
            await tick(board, now);
        }
        for (const slug of ["edit-c", "edit-b"]) {
            const removed = await editQueue({
                board,
                cycleId,
                edit: { action: "remove", slug },
                by: OCTO,
                now,
            });
            expect(removed).toMatchObject({ ok: true });
        }

        const at = now.toISOString();
        expect(await cycleRepository.findById(cycleId)).toMatchObject({
            status: "finished",
            endReason: "completed",
            finishedAt: at,
            items: [
                {
                    slug: "edit-a",
                    status: "waiting_input",
                    removedBy: null,
                },
                {
                    slug: "edit-c",
                    status: "removed",
                    removedBy: OCTO,
                    endedAt: at,
                },
                { slug: "edit-b", status: "removed", removedBy: OCTO },
            ],
            queueChanges: [
                { kind: "move", slug: "edit-c", from: 3, to: 2, by: OCTO },
                { kind: "remove", slug: "edit-c", at },
                { kind: "remove", slug: "edit-b", at },
            ],
        });
        expect(await cycleRepository.findById(queued.cycle.id)).toMatchObject({
            status: "running",
        });
        const boardDoc = await db().collection("board").doc(board.id).get();
        expect(boardDoc.data()?.runningCycleId).toBe(queued.cycle.id);
        expect(boardDoc.data()?.pausedCycleId).toBeNull();
    });

    const queueOptions = {
        until: "testing" as const,
        concurrency: 1 as const,
        onFailure: "skip" as const,
        requestedExecutor: "auto" as const,
    };

    async function startQueueCycle(
        board: BoardDTO,
        slugs: string[],
        now: Date
    ) {
        const created = await createCycle({
            board,
            input: { slugs, options: queueOptions },
            by: OCTO,
            now,
        });
        if (!created.ok) {
            throw new Error("cycle refused");
        }
        return created.cycle.id;
    }

    it("refuses on the stored cycle each queue edit that no longer applies, and keeps the latest changes only", async () => {
        const board = await createBoard();
        const other = await createBoard();
        for (const slug of ["cap-a", "cap-b", "cap-c", "cap-d"]) {
            await createCard(board.id, slug);
        }
        const now = new Date("2026-11-26T10:00:00.000Z");
        const cycleId = await startQueueCycle(
            board,
            ["cap-a", "cap-b", "cap-c"],
            now
        );
        const queuedId = await startQueueCycle(board, ["cap-d"], now);
        const apply = (
            edit: Parameters<typeof editQueue>[0]["edit"],
            id = cycleId,
            target = board
        ) => editQueue({ board: target, cycleId: id, edit, by: OCTO, now });
        const remove = (slug: string) => ({ action: "remove" as const, slug });
        const before = await cycleRepository.findById(cycleId);

        expect(await apply(remove("cap-a"))).toMatchObject({
            code: "CYCLE_ITEM_STARTED",
            status: 409,
        });
        expect(await apply(remove("cap-d"))).toMatchObject({
            code: "CYCLE_ITEM_NOT_FOUND",
            status: 404,
        });
        expect(
            await apply({
                action: "move",
                slug: "cap-c",
                direction: "up",
                over: "cap-a",
            })
        ).toMatchObject({ code: "CYCLE_ORDER_CHANGED", status: 409 });
        expect(await apply(remove("cap-d"), queuedId)).toMatchObject({
            code: "CYCLE_NOT_STARTED",
            status: 409,
        });
        expect(await apply(remove("cap-b"), cycleId, other)).toMatchObject({
            code: "CYCLE_NOT_FOUND",
            status: 404,
        });
        expect(await apply(remove("cap-b"), "missing")).toMatchObject({
            code: "CYCLE_NOT_FOUND",
            status: 404,
        });
        expect(await cycleRepository.findById(cycleId)).toEqual(before);

        const EDITS = 23;
        for (let index = 0; index < EDITS; index += 1) {
            const [slug, over] =
                index % 2 === 0 ? ["cap-c", "cap-b"] : ["cap-b", "cap-c"];
            expect(
                await apply({ action: "move", slug, direction: "up", over })
            ).toMatchObject({ ok: true });
        }
        const stored = await cycleRepository.findById(cycleId);
        expect(stored?.queueChanges).toHaveLength(MAX_CYCLE_QUEUE_CHANGES);
        expect(stored?.queueChanges.at(-1)).toMatchObject({ slug: "cap-c" });

        expect(await apply(remove("cap-b"))).toMatchObject({ ok: true });
        expect(await apply(remove("cap-b"))).toMatchObject({
            code: "CYCLE_ITEM_LEFT",
            status: 409,
        });
        await stopCycle({ board, cycleId, by: OCTO, now });
        expect(await apply(remove("cap-c"))).toMatchObject({
            code: "CYCLE_NOT_ACTIVE",
            status: 409,
        });
    });

    it("never starts a spec that an edit took out while the cycle advanced", async () => {
        const ROUNDS = 8;
        const ROUND_DELAY_MS = 40;
        for (let round = 0; round < ROUNDS; round += 1) {
            const board = await createBoard();
            const ids: Record<string, string> = {};
            for (const slug of ["race-a", "race-b", "race-c"]) {
                ids[slug] = await createCard(board.id, `${slug}`);
            }
            await scriptCard(ids["race-a"] as string, ["needs_input"]);
            const start = new Date("2026-11-26T10:00:00.000Z");
            const cycleId = await startQueueCycle(
                board,
                ["race-a", "race-b", "race-c"],
                start
            );
            const due = new Date(start.getTime() + FAKE_RUN_DURATION_MS);
            // The edit starts later on each round, so it lands before, during and after the advance.
            const delay = round * ROUND_DELAY_MS;

            const [edited] = await Promise.all([
                new Promise((resolve) => setTimeout(resolve, delay)).then(() =>
                    editQueue({
                        board,
                        cycleId,
                        edit: { action: "remove", slug: "race-b" },
                        by: OCTO,
                        now: due,
                    })
                ),
                tick(board, due),
            ]);

            const cycle = await cycleRepository.findById(cycleId);
            const statusOf = (slug: string) =>
                cycle?.items.find((item) => item.slug === slug)?.status;
            const runs = await runsOf(ids["race-b"] as string);
            if (edited.ok) {
                expect(statusOf("race-b")).toBe("removed");
                expect(runs).toHaveLength(0);
                expect(statusOf("race-c")).toBe("running");
            } else {
                expect(edited.code).toBe("CYCLE_ITEM_STARTED");
                expect(statusOf("race-b")).toBe("running");
                expect(runs.length).toBeGreaterThan(0);
                expect(statusOf("race-c")).toBe("pending");
            }
            process.stdout.write(
                `race round ${round}: ${edited.ok ? "removed" : edited.code}\n`
            );
        }
    });

    it("stops a cycle mid-stage, detaches its cards and starts the queued cycle", async () => {
        const board = await createBoard();
        const firstId = await createCard(board.id, "stop-first");
        const secondId = await createCard(board.id, "stop-second");
        const nextId = await createCard(board.id, "stop-next");
        const start = new Date("2026-11-26T10:00:00.000Z");
        const options = {
            until: "pull_request" as const,
            concurrency: 1 as const,
            onFailure: "skip" as const,
            requestedExecutor: "auto" as const,
        };
        const running = await createCycle({
            board,
            input: { slugs: ["stop-first", "stop-second"], options },
            by: OCTO,
            now: start,
        });
        const queued = await createCycle({
            board,
            input: { slugs: ["stop-next"], options },
            by: OCTO,
            now: start,
        });
        if (!(running.ok && queued.ok)) {
            throw new Error("cycle refused");
        }
        expect(queued.cycle.status).toBe("queued");
        expect(await cardRepository.findById(firstId)).toMatchObject({
            stageKey: "analyze",
            state: "running",
            cycleId: running.cycle.id,
        });

        const stopAt = new Date(start.getTime() + FAKE_RUN_DURATION_MS / 2);
        const stopped = await stopCycle({
            board,
            cycleId: running.cycle.id,
            by: OCTO,
            now: stopAt,
        });

        expect(stopped).toMatchObject({
            ok: true,
            cycle: {
                status: "stopped",
                items: [
                    { slug: "stop-first", status: "stopped" },
                    { slug: "stop-second", status: "skipped" },
                ],
            },
        });
        const first = await cardRepository.findById(firstId);
        expect(first).toMatchObject({
            stageKey: "analyze",
            activeRunId: null,
            cycleId: null,
        });
        expect(first?.state).not.toBe("running");
        expect((await runsOf(firstId)).map((run) => run.status)).not.toContain(
            "running"
        );
        expect(await cardRepository.findById(secondId)).toMatchObject({
            lane: "tasks",
            cycleId: null,
        });
        expect(await runsOf(secondId)).toHaveLength(0);
        expect(await cycleRepository.findById(queued.cycle.id)).toMatchObject({
            status: "running",
        });
        const boardDoc = await db().collection("board").doc(board.id).get();
        expect(boardDoc.data()?.runningCycleId).toBe(queued.cycle.id);
        expect(await cardRepository.findById(nextId)).toMatchObject({
            stageKey: "analyze",
            cycleId: queued.cycle.id,
        });
        expect(
            await stopCycle({
                board,
                cycleId: running.cycle.id,
                by: OCTO,
                now: stopAt,
            })
        ).toMatchObject({ ok: false, code: "CYCLE_NOT_ACTIVE" });
    });

    it("closes a cycle on the first failure with onFailure stop and lets the other spec end its current stage", async () => {
        const board = await createBoard({}, { maxStageRetries: 1 });
        const failingId = await createCard(board.id, "halt-failing");
        const otherId = await createCard(board.id, "halt-other");
        await createCard(board.id, "halt-pending");
        const nextId = await createCard(board.id, "halt-next");
        await scriptCard(failingId, ["failed", "failed"]);
        await scriptCard(otherId, ["silent"]);
        const start = new Date("2026-11-26T10:00:00.000Z");
        const running = await createCycle({
            board,
            input: {
                slugs: ["halt-failing", "halt-other", "halt-pending"],
                options: {
                    until: "pull_request",
                    concurrency: 2,
                    onFailure: "stop",
                    requestedExecutor: "auto",
                },
            },
            by: OCTO,
            now: start,
        });
        const queued = await createCycle({
            board,
            input: {
                slugs: ["halt-next"],
                options: {
                    until: "testing",
                    concurrency: 1,
                    onFailure: "skip",
                    requestedExecutor: "auto",
                },
            },
            by: OCTO,
            now: start,
        });
        if (!(running.ok && queued.ok)) {
            throw new Error("cycle refused");
        }

        await tick(board, new Date(start.getTime() + FAKE_RUN_DURATION_MS));

        expect(await cycleRepository.findById(running.cycle.id)).toMatchObject({
            status: "running",
            items: [
                { slug: "halt-failing", status: "running" },
                { slug: "halt-other", status: "running" },
                { slug: "halt-pending", status: "pending" },
            ],
        });

        const retryAt = new Date(
            start.getTime() + FAKE_RUN_DURATION_MS + retryBackoffMs(1)
        );
        await tick(board, retryAt);
        const waitingRetry = await cycleRepository.findById(running.cycle.id);
        expect(waitingRetry?.status).toBe("running");
        expect(waitingRetry?.items[0]).toMatchObject({
            slug: "halt-failing",
            status: "running",
        });

        await tick(board, new Date(retryAt.getTime() + FAKE_RUN_DURATION_MS));

        expect(await cycleRepository.findById(running.cycle.id)).toMatchObject({
            status: "stopped",
            items: [
                { slug: "halt-failing", status: "failed" },
                { slug: "halt-other", status: "running" },
                { slug: "halt-pending", status: "skipped" },
            ],
        });
        expect(await cardRepository.findById(otherId)).toMatchObject({
            stageKey: "analyze",
            state: "running",
        });
        expect(await cycleRepository.findById(queued.cycle.id)).toMatchObject({
            status: "queued",
        });
        expect(await cardRepository.findById(nextId)).toMatchObject({
            lane: "tasks",
            cycleId: null,
        });

        const MS_PER_MINUTE = 60_000;
        await tick(
            board,
            new Date(
                start.getTime() +
                    config.limits.stageTimeoutMinutes * MS_PER_MINUTE
            )
        );
        const other = await cardRepository.findById(otherId);
        expect(other).toMatchObject({
            stageKey: "analyze",
            activeRunId: null,
            cycleId: null,
        });
        expect(await runsOf(otherId)).toHaveLength(1);
        const closed = await cycleRepository.findById(running.cycle.id);
        expect(closed?.items[1]).toMatchObject({
            slug: "halt-other",
            status: "failed",
        });
        expect(await cycleRepository.findById(queued.cycle.id)).toMatchObject({
            status: "running",
        });
        expect(await cardRepository.findById(nextId)).toMatchObject({
            stageKey: "analyze",
            cycleId: queued.cycle.id,
        });
    });

    it("holds the next stage of a paused cycle in the queue and releases it on resume", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "pause-cycle");
        const start = new Date("2026-11-26T10:00:00.000Z");
        const created = await createCycle({
            board,
            input: {
                slugs: ["pause-cycle"],
                options: {
                    until: "pull_request",
                    concurrency: 1,
                    onFailure: "skip",
                    requestedExecutor: "auto",
                },
            },
            by: OCTO,
            now: start,
        });
        if (!created.ok) {
            throw new Error(created.code);
        }
        const cycleId = created.cycle.id;

        const paused = await pauseCycle({
            board,
            cycleId,
            by: OCTO,
            now: start,
        });
        expect(paused).toMatchObject({ ok: true });
        const boardDoc = await db().collection("board").doc(board.id).get();
        expect(boardDoc.data()?.pausedCycleId).toBe(cycleId);

        const afterFirstStage = new Date(
            start.getTime() + FAKE_RUN_DURATION_MS
        );
        await tick(board, afterFirstStage);
        await tick(board, new Date(afterFirstStage.getTime() + ONE_SECOND_MS));

        const held = await runRepository.listActiveByBoard(board.id);
        expect(held).toMatchObject([
            { status: "queued", cycleId, stageKey: config.stages[1]?.key },
        ]);
        expect(await cycleRepository.findById(cycleId)).toMatchObject({
            status: "paused",
        });

        const resumeAt = new Date(
            afterFirstStage.getTime() + 2 * ONE_SECOND_MS
        );
        const resumed = await resumeCycle({ board, cycleId, now: resumeAt });
        expect(resumed).toMatchObject({ ok: true });

        const released = await runRepository.listActiveByBoard(board.id);
        expect(released.map((run) => run.status)).toEqual(["running"]);
        expect(
            (await db().collection("board").doc(board.id).get()).data()
                ?.pausedCycleId
        ).toBeNull();
        expect(await cardRepository.findById(cardId)).toMatchObject({
            cycleId,
        });
    });
});

describe("board counters against the Firestore emulator", () => {
    const HEARTBEAT_TURNS = 3;
    const countersOf = async (boardId: string) => {
        const data = (await db().collection("board").doc(boardId).get()).data();
        return {
            revision: (data?.revision as number | undefined) ?? 0,
            activeRunCount: data?.activeRunCount as number | undefined,
        };
    };

    it("follows the live runs and moves the revision on card writes only", async () => {
        const board = await createBoard();
        const cardId = await createCard(board.id, "counted");
        const now = new Date("2026-11-26T10:00:00.000Z");

        const triggered = await triggerStage({
            board,
            slug: "counted",
            stageKey: "analyze",
            by: OCTO,
            now,
        });
        if (!triggered.ok) {
            throw new Error(triggered.code);
        }
        const afterTrigger = await countersOf(board.id);
        expect(afterTrigger.activeRunCount).toBe(1);
        expect(afterTrigger.revision).toBeGreaterThan(0);

        await runnerRepository.recordTurns(
            { id: "no-runner" },
            triggered.run.id,
            { turns: HEARTBEAT_TURNS },
            now
        );
        expect((await countersOf(board.id)).revision).toBe(
            afterTrigger.revision
        );

        await cardEventRepository.appendAgentEvent(
            { id: cardId },
            {
                boardId: board.id,
                cardId,
                stageKey: "analyze",
                lane: "stage",
                type: "update",
                author: { kind: "agent", name: "planejador-tarefa" },
                markdown: "progress",
                runId: triggered.run.id,
                cycleId: null,
            }
        );
        const afterEvent = await countersOf(board.id);
        expect(afterEvent.revision).toBe(afterTrigger.revision + 1);
        expect(afterEvent.activeRunCount).toBe(1);

        await completeRun({
            board,
            runId: triggered.run.id,
            outcome: "success",
            endReason: "agent",
            now,
        });
        const afterChain = await countersOf(board.id);
        expect(afterChain.activeRunCount).toBe(1);
        expect(afterChain.revision).toBeGreaterThan(afterEvent.revision);

        await stopRun({ board, slug: "counted", by: OCTO, now });
        const afterStop = await countersOf(board.id);
        expect(afterStop.activeRunCount).toBe(0);
        expect(afterStop.revision).toBeGreaterThan(afterChain.revision);
    });

    it("keeps one live run and moves the revision when a failed run is repeated", async () => {
        const board = await createBoard({}, { maxStageRetries: 1 });
        const cardId = await createCard(board.id, "repeated");
        const now = new Date("2026-11-26T10:00:00.000Z");
        const triggered = await triggerStage({
            board,
            slug: "repeated",
            stageKey: "analyze",
            by: OCTO,
            now,
        });
        if (!triggered.ok) {
            throw new Error(triggered.code);
        }
        const beforeFailure = await countersOf(board.id);

        await completeRun({
            board,
            runId: triggered.run.id,
            outcome: "failed",
            endReason: "agent",
            now,
        });

        const afterRetry = await countersOf(board.id);
        expect(afterRetry.activeRunCount).toBe(1);
        expect(afterRetry.revision).toBeGreaterThan(beforeFailure.revision);
        expect(await cardRepository.findById(cardId)).toMatchObject({
            stageKey: "analyze",
            state: "queued",
            retries: 1,
            activeRun: {
                phase: "queued",
                notBefore: new Date(
                    now.getTime() + retryBackoffMs(1)
                ).toISOString(),
            },
        });
        const runs = await runsOf(cardId);
        expect(runs.map((run) => run.trigger).sort()).toEqual([
            "drag",
            "retry",
        ]);

        const live = await cardRepository.findById(cardId);
        await completeRun({
            board,
            runId: live?.activeRunId as string,
            outcome: "failed",
            endReason: "agent",
            now,
        });

        const afterExhausted = await countersOf(board.id);
        expect(afterExhausted.activeRunCount).toBe(0);
        expect(afterExhausted.revision).toBeGreaterThan(afterRetry.revision);
        expect(await cardRepository.findById(cardId)).toMatchObject({
            state: "failed",
            retries: 1,
            activeRunId: null,
        });
        expect(await runsOf(cardId)).toHaveLength(2);
    });
});
