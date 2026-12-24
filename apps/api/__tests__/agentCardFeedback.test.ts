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
    queuedAt: over.queued,
    finishedAt: over.finishedAt ?? null,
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

    it.each(["retry", "answer"] as const)(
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
