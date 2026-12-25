import { randomBytes, randomUUID } from "node:crypto";
import { parseBoardConfig, RUN_HEARTBEAT_LOST_MS } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { Timestamp } from "firebase-admin/firestore";
import type { NextRequest } from "next/server";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { afterTasks } = vi.hoisted(() => ({
    afterTasks: [] as (() => Promise<void>)[],
}));
vi.mock("next/server", () => ({
    after: (task: () => Promise<void>) => afterTasks.push(task),
}));

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));

// Attachments are read through the Storage module, which would validate every variable of `@/env`.
vi.mock("@/env", () => ({ env: { FIREBASE_STORAGE_BUCKET: "" } }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { SAMPLE_BOARD_CONFIGS } = await import(
    "@/(shared)/lib/github/github-sample-repositories"
);
const { boardMapper } = await import("@/(shared)/mappers/board.mapper");
const { runnerRepository } = await import(
    "@/(shared)/repositories/runner.repository"
);
const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);
const { triggerStage, tick } = await import(
    "@/(shared)/lib/orchestrator/orchestrator"
);
const { hashRunSecret, mintRunToken } = await import(
    "@/(shared)/lib/agent-contract/run-token"
);
const { POST: HEARTBEAT } = await import(
    "@/app/(routes)/runner/runs/[runId]/heartbeat/route"
);
const { boardRepository } = await import(
    "@/(shared)/repositories/board.repository"
);
const { POST: CLAIM } = await import("@/app/(routes)/runner/claim/route");
const { POST: FINISH } = await import(
    "@/app/(routes)/runner/runs/[runId]/finish/route"
);

const RUN_ID_LENGTH = 8;
const SECRET_BYTES = 32;
const ONE_SECOND_MS = 1000;
const TEN_MINUTES_MS = 600_000;
const TWO_MINUTES_MS = 120_000;
const TOKEN_LAST_CHARS = 4;
const LAST_LIVE_TURNS = 3;
const HEARTBEAT_GAP_MS = 5;
const FINISH_DURATION_MS = 1000;
const RUN_ID = randomUUID().slice(0, RUN_ID_LENGTH);
const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const config = parsed.data;
const usedBoards: string[] = [];
const usedRunners: string[] = [];
let count = 0;

const db = () => getFirestoreAdmin();

async function createBoard(maxStageRetries: number): Promise<BoardDTO> {
    count += 1;
    const id = `emu-lost-${RUN_ID}-${count}`;
    usedBoards.push(id);
    const at = new Date("2026-11-26T09:00:00.000Z");
    const document = {
        ownerUserId: "p-owner",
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
        stageSettings: {},
        flowSettings: { maxStageRetries },
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
    };
    await db().collection("board").doc(id).set(document);
    const slug = "runner-lost";
    await db()
        .collection("card")
        .doc(`${id}__${slug}`)
        .set({
            boardId: id,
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
    return boardMapper.toDTO({ id, ...document });
}

async function createRunner(userId: string) {
    const ref = db().collection("runner").doc();
    usedRunners.push(ref.id);
    const secret = randomBytes(SECRET_BYTES).toString("base64url");
    const now = new Date();
    await ref.set({
        userId,
        name: `emu-${ref.id.slice(0, RUN_ID_LENGTH)}`,
        tokenHash: hashRunSecret(secret),
        tokenLast4: secret.slice(-TOKEN_LAST_CHARS),
        lastSeenAt: now,
        currentRunIds: [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
    });
    return { runnerId: ref.id, token: `kbl_${ref.id}_${secret}` };
}

/** Makes the person an active member, as the owner of an imported board is. */
async function addMember(boardId: string, userId: string) {
    const at = new Date();
    await db().collection("boardMember").doc(`${boardId}__${userId}`).set({
        boardId,
        userId,
        login: userId,
        status: "active",
        role: "owner",
        githubRole: "admin",
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
    });
}

/** Polls as that runner and runs what the route left for after the response. */
async function pollAndMoveClocks(token: string) {
    const response = await CLAIM(
        new Request("http://localhost:3002/runner/claim", {
            method: "POST",
            headers: {
                authorization: `Bearer ${token}`,
                "content-type": "application/json",
            },
            body: "{}",
        }) as unknown as NextRequest
    );
    for (const task of afterTasks.splice(0)) {
        await task();
    }
    return response;
}

/** A local run claimed by a runner of the person who triggered it. */
async function claimedRun(userId: string, maxStageRetries: number) {
    const runner = await createRunner(userId);
    const board = await createBoard(maxStageRetries);
    const triggered = await triggerStage({
        board,
        slug: "runner-lost",
        stageKey: "analyze",
        by: { userId, login: userId },
    });
    if (!triggered.ok) {
        throw new Error(`trigger refused: ${triggered.code}`);
    }
    if (triggered.run.executor !== "local") {
        throw new Error(`expected a local run, got ${triggered.run.executor}`);
    }
    const claimed = await runnerRepository.claimNext(
        {
            runnerId: runner.runnerId,
            matches: (stored) => stored !== null,
        },
        mintRunToken,
        new Date()
    );
    if (!(claimed && "token" in claimed)) {
        throw new Error("the runner did not claim the run");
    }
    return { board, runner, run: triggered.run };
}

type RunnerCall = {
    handler: typeof HEARTBEAT;
    path: "heartbeat" | "finish";
    token: string;
    runId: string;
    body: unknown;
};

const callRunnerRoute = ({ handler, path, token, runId, body }: RunnerCall) =>
    handler(
        new Request(`http://localhost:3002/runner/runs/${runId}/${path}`, {
            method: "POST",
            headers: {
                authorization: `Bearer ${token}`,
                "content-type": "application/json",
            },
            body: JSON.stringify(body),
        }) as unknown as NextRequest,
        { params: Promise.resolve({ runId }) }
    );

const storedRun = async (runId: string) =>
    (await db().collection("run").doc(runId).get()).data();

const eventsOf = async (boardId: string) =>
    (
        await db().collection("cardEvent").where("boardId", "==", boardId).get()
    ).docs.map((docSnap) => docSnap.data());

afterAll(async () => {
    for (const boardId of usedBoards) {
        for (const collection of ["card", "run", "cardEvent", "boardMember"]) {
            const snapshot = await db()
                .collection(collection)
                .where("boardId", "==", boardId)
                .get();
            await Promise.all(
                snapshot.docs.map((docSnap) => docSnap.ref.delete())
            );
        }
        await db().collection("board").doc(boardId).delete();
    }
    await Promise.all(
        usedRunners.map((id) => db().collection("runner").doc(id).delete())
    );
});

describe("a runner that stops sending heartbeats, against the Firestore emulator", () => {
    it("stores lastHeartbeatAt as a Timestamp and moves it on every heartbeat", async () => {
        const userId = `u-beat-${RUN_ID}`;
        const { runner, run } = await claimedRun(userId, 0);
        expect((await storedRun(run.id))?.lastHeartbeatAt).toBeNull();

        const first = await callRunnerRoute({
            handler: HEARTBEAT,
            path: "heartbeat",
            token: runner.token,
            runId: run.id,
            body: {
                turns: 1,
            },
        });
        expect(first.status).toBe(HTTP_STATUS.OK);
        expect(await first.json()).toEqual({ data: { active: true } });
        const afterFirst = (await storedRun(run.id))?.lastHeartbeatAt;
        expect(afterFirst).toBeInstanceOf(Timestamp);

        await new Promise((resolve) => setTimeout(resolve, HEARTBEAT_GAP_MS));
        await callRunnerRoute({
            handler: HEARTBEAT,
            path: "heartbeat",
            token: runner.token,
            runId: run.id,
            body: {
                turns: 2,
            },
        });
        const afterSecond = (await storedRun(run.id))?.lastHeartbeatAt;
        expect(afterSecond).toBeInstanceOf(Timestamp);
        expect((afterSecond as Timestamp).toMillis()).toBeGreaterThan(
            (afterFirst as Timestamp).toMillis()
        );
        expect((await runRepository.findById(run.id))?.lastHeartbeatAt).toBe(
            (afterSecond as Timestamp).toDate().toISOString()
        );
    });

    it("keeps a claimed run that never sent a heartbeat running ten minutes later", async () => {
        const userId = `u-install-${RUN_ID}`;
        const { board, run } = await claimedRun(userId, 0);

        await tick(board, new Date(Date.now() + TEN_MINUTES_MS));

        const after = await runRepository.findById(run.id);
        expect(after?.active).toBe(true);
        expect(after?.status).toBe("running");
        expect(after?.endReason).toBeNull();
    });

    it("keeps the run inside the window and fails it with runner_lost past it, keeping the late runner's finish off the timeline", async () => {
        const userId = `u-lost-${RUN_ID}`;
        const { board, runner, run } = await claimedRun(userId, 0);
        await callRunnerRoute({
            handler: HEARTBEAT,
            path: "heartbeat",
            token: runner.token,
            runId: run.id,
            body: {
                turns: LAST_LIVE_TURNS,
            },
        });
        const beatAt = (
            (await storedRun(run.id))?.lastHeartbeatAt as Timestamp
        ).toMillis();

        await tick(board, new Date(beatAt + RUN_HEARTBEAT_LOST_MS));
        expect((await runRepository.findById(run.id))?.active).toBe(true);

        await tick(
            board,
            new Date(beatAt + RUN_HEARTBEAT_LOST_MS + ONE_SECOND_MS)
        );
        const ended = await runRepository.findById(run.id);
        expect(ended?.active).toBe(false);
        expect(ended?.outcome).toBe("failed");
        expect(ended?.endReason).toBe("runner_lost");
        const card = (
            await db().collection("card").doc(`${board.id}__runner-lost`).get()
        ).data();
        expect(card?.state).toBe("failed");
        const eventsBefore = await eventsOf(board.id);

        const late = await callRunnerRoute({
            handler: HEARTBEAT,
            path: "heartbeat",
            token: runner.token,
            runId: run.id,
            body: {
                turns: 9,
            },
        });
        expect(late.status).toBe(HTTP_STATUS.OK);
        expect(await late.json()).toEqual({
            data: { active: false, endReason: "runner_lost" },
        });
        const afterLate = await storedRun(run.id);
        expect((afterLate?.lastHeartbeatAt as Timestamp).toMillis()).toBe(
            beatAt
        );
        expect(afterLate?.turns).toBe(LAST_LIVE_TURNS);

        const finish = await callRunnerRoute({
            handler: FINISH,
            path: "finish",
            token: runner.token,
            runId: run.id,
            body: {
                exit: "stopped",
                turns: 9,
                durationMs: FINISH_DURATION_MS,
            },
        });
        expect(finish.status).toBe(HTTP_STATUS.OK);
        expect(await finish.json()).toEqual({ data: { recorded: true } });
        expect(await eventsOf(board.id)).toHaveLength(eventsBefore.length);
        expect((await storedRun(run.id))?.runnerFinishedAt).toBeInstanceOf(
            Timestamp
        );
        const freed = (
            await db().collection("runner").doc(runner.runnerId).get()
        ).data();
        expect(freed?.currentRunIds).toEqual([]);
    });

    it("queues a retry after runner_lost and says why on the timeline", async () => {
        const userId = `u-retry-${RUN_ID}`;
        const { board, runner, run } = await claimedRun(userId, 2);
        await callRunnerRoute({
            handler: HEARTBEAT,
            path: "heartbeat",
            token: runner.token,
            runId: run.id,
            body: {
                turns: 1,
            },
        });
        const beatAt = (
            (await storedRun(run.id))?.lastHeartbeatAt as Timestamp
        ).toMillis();

        await tick(
            board,
            new Date(beatAt + RUN_HEARTBEAT_LOST_MS + ONE_SECOND_MS)
        );

        expect((await runRepository.findById(run.id))?.endReason).toBe(
            "runner_lost"
        );
        const live = await db()
            .collection("run")
            .where("boardId", "==", board.id)
            .where("active", "==", true)
            .get();
        expect(live.size).toBe(1);
        expect(live.docs[0]?.data().trigger).toBe("retry");
        const texts = (await eventsOf(board.id)).map((event) =>
            String(event.markdown ?? event.text ?? "")
        );
        expect(
            texts.some((text) =>
                text.startsWith(
                    "Tentativa 2 de 3: o runner parou de responder na execução anterior."
                )
            )
        ).toBe(true);
    });
});

describe("the board clock moved by a runner poll, against the Firestore emulator", () => {
    it("lets only one of two simultaneous claims of the clock win", async () => {
        const board = await createBoard(0);
        const now = new Date();

        const won = await Promise.all([
            boardRepository.claimClock(board.id, now, TEN_MINUTES_MS),
            boardRepository.claimClock(board.id, now, TEN_MINUTES_MS),
        ]);

        expect(won.filter(Boolean)).toHaveLength(1);
    });

    it("ends the run of a silent runner and queues the retry when the person's other runner polls", async () => {
        const userId = `u-poll-${RUN_ID}`;
        const { board, runner, run } = await claimedRun(userId, 2);
        await addMember(board.id, userId);
        await callRunnerRoute({
            handler: HEARTBEAT,
            path: "heartbeat",
            token: runner.token,
            runId: run.id,
            body: { turns: 1 },
        });
        afterTasks.length = 0;
        await db()
            .collection("run")
            .doc(run.id)
            .update({
                lastHeartbeatAt: new Date(
                    Date.now() - RUN_HEARTBEAT_LOST_MS - ONE_SECOND_MS
                ),
            });
        await db()
            .collection("board")
            .doc(board.id)
            .update({ clockMovedAt: new Date(Date.now() - TEN_MINUTES_MS) });
        const other = await createRunner(userId);

        // The person was already looked at by the heartbeat in this minute.
        vi.useFakeTimers({
            now: Date.now() + TWO_MINUTES_MS,
            toFake: ["Date"],
        });
        try {
            const response = await pollAndMoveClocks(other.token);
            expect(response.status).toBe(HTTP_STATUS.OK);
        } finally {
            vi.useRealTimers();
        }

        expect((await runRepository.findById(run.id))?.endReason).toBe(
            "runner_lost"
        );
        const live = await db()
            .collection("run")
            .where("boardId", "==", board.id)
            .where("active", "==", true)
            .get();
        expect(live.docs.map((docSnap) => docSnap.data().trigger)).toEqual([
            "retry",
        ]);
    });

    it("closes an overdue run and releases the one its column limit held back", async () => {
        const userId = `u-limit-${RUN_ID}`;
        const { board, runner, run } = await claimedRun(userId, 0);
        await addMember(board.id, userId);
        await db()
            .collection("board")
            .doc(board.id)
            .update({
                stageSettings: {
                    analyze: { wipLimit: 1, approvalGate: false },
                },
            });
        const first = db().collection("card").doc(`${board.id}__runner-lost`);
        await db()
            .collection("card")
            .doc(`${board.id}__waiting`)
            .set({
                ...(await first.get()).data(),
                slug: "waiting",
                title: "waiting",
                lane: "tasks",
                stageKey: null,
                state: "idle",
                activeRunId: null,
            });
        const limited = await boardRepository.findById(board.id);
        const waiting = await triggerStage({
            board: limited as BoardDTO,
            slug: "waiting",
            stageKey: "analyze",
            by: { userId, login: userId },
        });
        if (!waiting.ok) {
            throw new Error(`trigger refused: ${waiting.code}`);
        }
        expect(waiting.run.status).toBe("queued");
        await db()
            .collection("run")
            .doc(run.id)
            .update({ deadlineAt: new Date(Date.now() - ONE_SECOND_MS) });
        const other = await createRunner(userId);

        const response = await pollAndMoveClocks(other.token);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(runner.runnerId).not.toBe(other.runnerId);
        expect((await runRepository.findById(run.id))?.endReason).toBe(
            "timeout"
        );
        expect((await runRepository.findById(waiting.run.id))?.status).toBe(
            "running"
        );
    });
});
