import type { CardEventDTO } from "@repo/sdk/src/types";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {},
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {},
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {},
}));
vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: {},
}));

const { feedbackOf, steerersOf } = await import(
    "@/(shared)/lib/agent-contract/agent-card-view"
);

type Run = Parameters<typeof feedbackOf>[0]["run"];
type Member = Parameters<typeof steerersOf>[0][number];

const T = {
    h7: "2026-12-04T07:00:00.000Z",
    h8: "2026-12-04T08:00:00.000Z",
    h9: "2026-12-04T09:00:00.000Z",
    h10: "2026-12-04T10:00:00.000Z",
    h12: "2026-12-04T12:00:00.000Z",
};

const STEERERS: ReadonlySet<string> = new Set(["u1"]);

const run = (id: string, over: Partial<Run> & { queued: string }): Run => ({
    id,
    stageKey: "analyze",
    trigger: "drag",
    executor: over.executor ?? "local",
    queuedAt: over.queued,
    claimedAt: over.claimedAt ?? null,
    startedAt: over.startedAt ?? null,
    finishedAt: over.finishedAt ?? null,
    runnerFinishedAt: over.runnerFinishedAt ?? null,
    sessionId: over.sessionId ?? null,
    ...(over.stageKey ? { stageKey: over.stageKey } : {}),
    ...(over.trigger ? { trigger: over.trigger } : {}),
});

const comment = (
    id: string,
    createdAt: string,
    runId: string | null,
    stageKey: string | null = "analyze"
): CardEventDTO => ({
    id,
    boardId: "b",
    cardId: "c",
    stageKey,
    lane: "stage",
    author: { kind: "person", userId: "u1", login: "octo" },
    runId,
    createdAt,
    updatedAt: createdAt,
    type: "comment",
    markdown: `text ${id}`,
    editedAt: null,
    attachments: [],
    delivery: null,
});

const commentBy = (
    id: string,
    createdAt: string,
    userId: string
): CardEventDTO => ({
    ...comment(id, createdAt, null),
    author: { kind: "person", userId, login: userId },
});

const member = (userId: string | null, over: Partial<Member> = {}): Member =>
    ({
        userId,
        role: "operator",
        status: "active",
        effectiveRole: "operator",
        deletedAt: null,
        ...over,
    }) as Member;

describe("feedbackOf", () => {
    it("returns the request of the current run and the comments since the last run of the stage", () => {
        const first = run("r1", { queued: T.h8, finishedAt: T.h9 });
        const current = run("r2", { queued: T.h12, trigger: "rerun" });

        const feedback = feedbackOf({
            run: current,
            runs: [first, current],
            events: [
                comment("old", T.h8, null),
                comment("recent", T.h10, null),
                comment("ask", T.h12, "r2"),
            ],
            steerers: STEERERS,
        });

        expect(feedback.request).toMatchObject({
            eventId: "ask",
            text: "text ask",
            author: { login: "octo" },
            at: T.h12,
            stageKey: "analyze",
        });
        expect(feedback.comments.map((item) => item.eventId)).toEqual([
            "recent",
        ]);
        expect(feedback.since).toBe(T.h9);
    });

    it("keeps only the comments of people who can trigger a stage", () => {
        const current = run("r1", { queued: T.h10 });

        const feedback = feedbackOf({
            run: current,
            runs: [current],
            events: [
                commentBy("operator", T.h7, "u1"),
                commentBy("viewer", T.h8, "u2"),
                commentBy("gone", T.h9, "u3"),
            ],
            steerers: STEERERS,
        });

        expect(feedback.comments.map((item) => item.eventId)).toEqual([
            "operator",
        ]);
    });

    it.each(["retry", "answer", "usage_limit", "continue"] as const)(
        "carries the request over a %s of the run it continues",
        (trigger) => {
            const origin = run("r1", {
                queued: T.h8,
                finishedAt: T.h9,
                trigger: "rerun",
            });
            const continued = run("r2", { queued: T.h10, trigger });

            const feedback = feedbackOf({
                run: continued,
                runs: [origin, continued],
                events: [comment("ask", T.h8, "r1")],
                steerers: STEERERS,
            });

            expect(feedback.request?.eventId).toBe("ask");
        }
    );

    it("carries the request through a retry of an answer of a rerun", () => {
        const origin = run("r1", {
            queued: T.h7,
            finishedAt: T.h8,
            trigger: "rerun",
        });
        const answered = run("r2", {
            queued: T.h8,
            finishedAt: T.h9,
            trigger: "answer",
        });
        const retried = run("r3", { queued: T.h10, trigger: "retry" });

        const feedback = feedbackOf({
            run: retried,
            runs: [origin, answered, retried],
            events: [comment("ask", T.h7, "r1")],
            steerers: STEERERS,
        });

        expect(feedback.request?.eventId).toBe("ask");
    });

    it("does not carry the request over a run started by a person", () => {
        const first = run("r1", { queued: T.h8, finishedAt: T.h9 });
        const current = run("r2", { queued: T.h10, trigger: "rerun" });

        const feedback = feedbackOf({
            run: current,
            runs: [first, current],
            events: [comment("ask", T.h8, "r1")],
            steerers: STEERERS,
        });

        expect(feedback.request).toBeNull();
        expect(feedback.comments).toEqual([]);
    });

    it("falls back to the last finished run of any stage", () => {
        const spec = run("r1", {
            queued: T.h8,
            stageKey: "spec",
            finishedAt: T.h9,
        });
        const current = run("r2", { queued: T.h10 });

        const feedback = feedbackOf({
            run: current,
            runs: [spec, current],
            events: [
                comment("before", T.h8, null, "spec"),
                comment("after", T.h10, null, "review"),
            ],
            steerers: STEERERS,
        });

        expect(feedback.since).toBe(T.h9);
        expect(feedback.comments.map((item) => item.eventId)).toEqual([
            "after",
        ]);
    });

    it("takes every comment when no run came before", () => {
        const current = run("r1", { queued: T.h10 });

        const feedback = feedbackOf({
            run: current,
            runs: [current],
            events: [comment("a", T.h7, null), comment("b", T.h9, null)],
            steerers: STEERERS,
        });

        expect(feedback.since).toBeNull();
        expect(feedback.request).toBeNull();
        expect(feedback.comments.map((item) => item.eventId)).toEqual([
            "a",
            "b",
        ]);
    });

    it("works when the current run is missing from the list", () => {
        const feedback = feedbackOf({
            run: run("r9", { queued: T.h10 }),
            runs: [],
            events: [comment("ask", T.h10, "r9")],
            steerers: STEERERS,
        });

        expect(feedback.request?.eventId).toBe("ask");
    });
});

describe("feedbackOf and comments sent while a run was going", () => {
    const previous = run("r1", {
        queued: T.h7,
        claimedAt: T.h8,
        finishedAt: T.h10,
    });
    const sent = (status: "delivered" | "undelivered"): CardEventDTO =>
        ({
            ...comment(status, T.h9, null),
            delivery: { runId: "r1", status, deliveredAt: null },
        }) as CardEventDTO;
    const idsFor = (trigger: Run["trigger"], events: CardEventDTO[]) => {
        const current = run("r2", { queued: T.h12, trigger });
        return feedbackOf({
            run: current,
            runs: [previous, current],
            events,
            steerers: STEERERS,
        }).comments.map((item) => item.eventId);
    };

    it("takes what the previous session did not receive", () => {
        expect(
            idsFor("transition", [
                sent("undelivered"),
                comment("published", T.h9, null),
                sent("delivered"),
            ])
        ).toEqual(["undelivered", "published"]);
    });

    it.each(["retry", "answer"] as const)(
        "repeats a delivered comment on %s, a session that did not see it",
        (trigger) => {
            const origin = run("r1", {
                queued: T.h8,
                claimedAt: T.h8,
                finishedAt: T.h10,
            });
            const before = run("r0", { queued: T.h7, finishedAt: T.h7 });
            const current = run("r2", { queued: T.h12, trigger });

            const feedback = feedbackOf({
                run: current,
                runs: [before, origin, current],
                events: [sent("delivered")],
                steerers: STEERERS,
            });

            expect(feedback.comments.map((item) => item.eventId)).toEqual([
                "delivered",
            ]);
        }
    );

    it("leaves out what is older than the previous run", () => {
        expect(idsFor("transition", [comment("older", T.h7, null)])).toEqual(
            []
        );
    });
});

describe("feedbackOf and runs that continue or never opened", () => {
    const worked = run("r1", {
        queued: T.h7,
        claimedAt: T.h8,
        finishedAt: T.h10,
        runnerFinishedAt: T.h10,
        sessionId: "sess-1",
    });
    const missed: CardEventDTO = {
        ...comment("missed", T.h9, null),
        delivery: { runId: "r1", status: "undelivered", deliveredAt: null },
    } as CardEventDTO;

    it("keeps the request and the delivered comment through the wait for the usage limit", () => {
        const current = run("r2", { queued: T.h12, trigger: "usage_limit" });
        const delivered = {
            ...missed,
            id: "taken",
            delivery: { runId: "r1", status: "delivered", deliveredAt: T.h9 },
        } as CardEventDTO;

        const feedback = feedbackOf({
            run: current,
            runs: [worked, current],
            events: [comment("ask", T.h7, "r1"), delivered],
            steerers: STEERERS,
        });

        expect(feedback.request?.eventId).toBe("ask");
        expect(feedback.comments.map((item) => item.eventId)).toEqual([
            "taken",
        ]);
    });

    it.each([
        ["was stopped in the queue", { finishedAt: T.h12 }],
        [
            "failed before its session opened",
            {
                claimedAt: T.h12,
                runnerFinishedAt: T.h12,
                finishedAt: T.h12,
            },
        ],
    ])("still brings a missed comment after a run that %s", (_, over) => {
        const idle = run("r2", { queued: "2026-12-04T11:00:00.000Z", ...over });
        const current = run("r3", { queued: "2026-12-04T13:00:00.000Z" });

        const feedback = feedbackOf({
            run: current,
            runs: [worked, idle, current],
            events: [missed],
            steerers: STEERERS,
        });

        expect(feedback.comments.map((item) => item.eventId)).toEqual([
            "missed",
        ]);
    });
});

describe("steerersOf", () => {
    it("keeps the active members whose effective role can trigger a stage", () => {
        const steerers = steerersOf([
            member("owner", { role: "owner", effectiveRole: "owner" }),
            member("operator"),
            member("viewer", { role: "viewer", effectiveRole: "viewer" }),
            member("read-only", { effectiveRole: "viewer" }),
            member("unchecked", { effectiveRole: null }),
            member("invited", { status: "pending" }),
            member("removed", { deletedAt: T.h7 }),
            member(null),
        ]);

        expect([...steerers].sort()).toEqual(["operator", "owner"]);
    });
});
