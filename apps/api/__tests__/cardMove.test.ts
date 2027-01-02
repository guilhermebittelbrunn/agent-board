import { describe, expect, it } from "vitest";
import { decideCardMove } from "@/(shared)/lib/card-move";

const config = {
    stages: ["analyze", "develop", "review"].map((key) => ({ key })),
} as Parameters<typeof decideCardMove>[2];

const readyInTasks = {
    lane: "tasks" as const,
    ready: true,
    activeRunId: null,
};

describe("decideCardMove", () => {
    it("keeps a spec draft in Drafts until its spec is approved", () => {
        for (const lane of ["tasks", "done"] as const) {
            expect(
                decideCardMove(
                    { lane: "drafts", ready: false, activeRunId: null },
                    { lane },
                    config
                )
            ).toEqual({
                ok: false,
                code: "CARD_DRAFT_NOT_APPROVED",
                status: 409,
            });
        }
    });

    it("lets a ready card leave Tasks for Done", () => {
        expect(decideCardMove(readyInTasks, { lane: "done" }, config)).toEqual({
            ok: true,
            unchanged: false,
        });
    });

    it("keeps a card that is not ready in Tasks", () => {
        const notReady = { ...readyInTasks, ready: false };

        expect(decideCardMove(notReady, { lane: "done" }, config)).toEqual({
            ok: false,
            code: "CARD_NOT_READY",
            status: 409,
        });
        expect(decideCardMove(notReady, { lane: "tasks" }, config)).toEqual({
            ok: true,
            unchanged: true,
        });
    });

    it("lets a card already out of Tasks move even after its spec stopped being ready", () => {
        const started = {
            lane: "stage" as const,
            ready: false,
            activeRunId: null,
        };

        expect(decideCardMove(started, { lane: "done" }, config)).toEqual({
            ok: true,
            unchanged: false,
        });
        expect(decideCardMove(started, { lane: "tasks" }, config)).toEqual({
            ok: true,
            unchanged: false,
        });
    });

    it("reports a move to the same column as unchanged", () => {
        const done = { lane: "done" as const, ready: true, activeRunId: null };

        expect(decideCardMove(done, { lane: "done" }, config)).toEqual({
            ok: true,
            unchanged: true,
        });
    });

    it("keeps a card with a live run where it is", () => {
        const running = {
            lane: "stage" as const,
            ready: true,
            activeRunId: "r1",
        };

        for (const lane of ["tasks", "done"] as const) {
            expect(decideCardMove(running, { lane }, config)).toEqual({
                ok: false,
                code: "CARD_RUN_ACTIVE",
                status: 409,
            });
        }
    });
});

describe("decideCardMove on a discarded card", () => {
    it("refuses a discarded or discarding card", () => {
        for (const card of [
            { lane: "discarded" as const, ready: true, activeRunId: null },
            {
                lane: "stage" as const,
                ready: true,
                activeRunId: null,
                discard: { pending: true },
            },
        ]) {
            expect(
                decideCardMove(
                    card as Parameters<typeof decideCardMove>[0],
                    { lane: "tasks" },
                    config
                )
            ).toEqual({
                ok: false,
                code: "CARD_ALREADY_DISCARDED",
                status: 409,
            });
        }
    });
});

describe("decideCardMove and the stage order", () => {
    const inStage = (stageKey: string) => ({
        lane: "stage" as const,
        ready: true,
        activeRunId: null,
        stageKey,
        lastRun: null,
    });
    const outOfOrder = {
        ok: false,
        code: "CARD_STAGE_OUT_OF_ORDER",
        status: 409,
    };

    it("refuses Done from a stage that is not the last", () => {
        expect(
            decideCardMove(inStage("develop"), { lane: "done" }, config)
        ).toEqual(outOfOrder);
    });

    it("lets Done come from the last stage and from Tasks", () => {
        expect(
            decideCardMove(inStage("review"), { lane: "done" }, config)
        ).toEqual({ ok: true, unchanged: false });
        expect(decideCardMove(readyInTasks, { lane: "done" }, config)).toEqual({
            ok: true,
            unchanged: false,
        });
    });

    it("accepts every move when the board is free", () => {
        expect(
            decideCardMove(
                inStage("develop"),
                { lane: "done" },
                {
                    ...config,
                    flow: { order: "free" },
                }
            )
        ).toEqual({ ok: true, unchanged: false });
    });

    it("tells a card that is not ready apart from one out of order", () => {
        expect(
            decideCardMove(
                { ...readyInTasks, ready: false },
                { lane: "done" },
                config
            )
        ).toMatchObject({ code: "CARD_NOT_READY" });
    });
});

describe("a card already merged into a cycle branch", () => {
    it.each(["tasks", "done"] as const)("is not moved to %s", (lane) => {
        const decision = decideCardMove(
            {
                lane: "stage",
                ready: true,
                activeRunId: null,
                cycleWork: {
                    cycleId: "cycle-1",
                    branch: "cycle/2027-01-02-abc123",
                    state: "integrated",
                    merges: [],
                    reverts: [],
                    deliveredAt: null,
                    reapply: [],
                },
            },
            { lane },
            config
        );

        expect(decision).toMatchObject({
            ok: false,
            code: "CARD_INTEGRATED_IN_CYCLE",
        });
    });
});
