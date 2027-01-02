import { randomUUID } from "node:crypto";
import { parseBoardConfig } from "@repo/kanban-contract";
import { afterAll, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { driveCycle, endCycleRun } = await import(
    "@/(shared)/lib/orchestrator/cycle-work"
);

const RUN_ID = randomUUID();
const BOARD_ID = `emu-cycle-board-${RUN_ID}`;
const CYCLE_ID = `emu-cycle-${RUN_ID}`;
const AT = new Date("2027-01-02T04:00:00.000Z");
const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
const board = { id: BOARD_ID, config } as never;

const db = () => getFirestoreAdmin();
const stored = async () =>
    (await db().collection("cycle").doc(CYCLE_ID).get()).data();
const runs = async () =>
    (await db().collection("run").where("boardId", "==", BOARD_ID).get()).docs;

afterAll(async () => {
    await Promise.all([
        ...(await runs()).map((doc) => doc.ref.delete()),
        db().collection("cycle").doc(CYCLE_ID).delete(),
        db().collection("board").doc(BOARD_ID).delete(),
    ]);
});

describe("the runs of a cycle against the Firestore emulator", () => {
    it("queues one run for two simultaneous callers and gives the task back when it ends", async () => {
        await db().collection("board").doc(BOARD_ID).set({ name: BOARD_ID });
        await db()
            .collection("cycle")
            .doc(CYCLE_ID)
            .set({
                boardId: BOARD_ID,
                status: "running",
                startedBy: { userId: "u1", login: "octo" },
                branch: { name: "cycle/x", phase: "active" },
                items: [
                    {
                        slug: "first",
                        status: "running",
                        taskBranch: "feat/first",
                        integration: { step: "queued", queuedAt: AT },
                    },
                ],
                createdAt: AT,
                updatedAt: AT,
                deletedAt: null,
            });

        const queued = await Promise.all([
            driveCycle(board, CYCLE_ID, AT),
            driveCycle(board, CYCLE_ID, AT),
        ]);

        const runId = queued.find((id) => id !== null) as string;
        expect(queued.filter((id) => id !== null)).toHaveLength(1);
        expect(await runs()).toHaveLength(1);
        expect((await stored())?.branch.activeRunId).toBe(runId);
        expect((await stored())?.items[0].integration.step).toBe("measuring");

        const end = () =>
            endCycleRun({
                board,
                runId,
                outcome: "failed",
                endReason: "stopped",
                now: AT,
            });
        expect(await end()).toEqual({ ignored: false });
        expect(await end()).toEqual({ ignored: true });
        expect((await stored())?.branch.activeRunId).toBeNull();
        expect((await stored())?.items[0].integration.step).toBe("queued");
    });
});
