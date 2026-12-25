import { describe, expect, it } from "vitest";
import type { CardBlocker } from "../src/backlogApproval";
import {
    BACKLOG_AUDIT_MARKER,
    BACKLOG_SUSPECT_BLOCKING_MAX,
    BACKLOG_SUSPECTS_MAX,
    backlogAuditBranch,
    backlogAuditCommandPath,
    backlogSuspects,
    hasBacklogAuditSection,
    isBacklogAuditLive,
} from "../src/backlogAudit";
import type { CardLane } from "../src/boardLanes";
import type { PullRequestState } from "../src/pullRequest";

const backlog = { doneStatus: "done" };
const EXTRA_SUSPECTS = 3;
const EXTRA_BLOCKED = 2;

function card(
    slug: string,
    overrides: Partial<{
        lane: CardLane;
        orphan: boolean;
        blockers: CardBlocker[];
        pullRequest: { number: number; state: PullRequestState } | null;
    }> = {}
) {
    return {
        slug,
        title: slug.toUpperCase(),
        lane: "done" as CardLane,
        orphan: false,
        blockers: [] as CardBlocker[],
        pullRequest: { number: 7, state: "merged" as PullRequestState },
        ...overrides,
    };
}

const pendingOn = (slug: string): CardBlocker => ({
    reason: "dependency_pending",
    slug,
    status: "in-progress",
});

describe("backlogSuspects", () => {
    it("flags a Done card with a merged pull request whose spec is not delivered", () => {
        const result = backlogSuspects({
            cards: [
                card("a"),
                card("b", { lane: "tasks", blockers: [pendingOn("a")] }),
            ],
            specs: [
                { id: "a", status: "in-progress" },
                { id: "b", status: "approved" },
            ],
            backlog,
        });
        expect(result.total).toBe(1);
        expect(result.suspects[0]).toEqual({
            slug: "a",
            title: "A",
            status: "in-progress",
            pullRequestNumber: 7,
            blocking: [{ slug: "b", title: "B" }],
            blockingTotal: 1,
        });
    });

    it.each([
        [
            "closed pull request",
            card("a", { pullRequest: { number: 1, state: "closed" } }),
            "in-progress",
        ],
        ["no pull request", card("a", { pullRequest: null }), "in-progress"],
        ["card outside Done", card("a", { lane: "tasks" }), "in-progress"],
        ["orphan card", card("a", { orphan: true }), "in-progress"],
        ["spec already delivered", card("a"), "done"],
    ])("skips %s", (_label, cardInput, status) => {
        expect(
            backlogSuspects({
                cards: [cardInput],
                specs: [{ id: "a", status }],
                backlog,
            })
        ).toEqual({ suspects: [], total: 0 });
    });

    it.each(["open", "merged"] as const)(
        "skips a card whose revert pull request is %s",
        (state) => {
            const reverted = {
                ...card("a"),
                deliveryRevert: {
                    deliveryNumber: 7,
                    requestedAt: "2026-12-24T10:00:00.000Z",
                    pullRequest: { state },
                    error: null,
                },
            };
            expect(
                backlogSuspects({
                    cards: [reverted],
                    specs: [{ id: "a", status: "in-progress" }],
                    backlog,
                }).total
            ).toBe(0);
        }
    );

    it("skips a card whose spec is not in the index", () => {
        expect(
            backlogSuspects({ cards: [card("a")], specs: [], backlog }).total
        ).toBe(0);
    });

    it("caps the list and the blocked cards but keeps the real totals", () => {
        const slugs = Array.from(
            { length: BACKLOG_SUSPECTS_MAX + EXTRA_SUSPECTS },
            (_, i) => `s${i}`
        );
        const dependents = Array.from(
            { length: BACKLOG_SUSPECT_BLOCKING_MAX + EXTRA_BLOCKED },
            (_, i) =>
                card(`d${i}`, { lane: "tasks", blockers: [pendingOn("s0")] })
        );
        const result = backlogSuspects({
            cards: [...slugs.map((slug) => card(slug)), ...dependents],
            specs: slugs.map((id) => ({ id, status: "proposed" })),
            backlog,
        });
        expect(result.total).toBe(slugs.length);
        expect(result.suspects).toHaveLength(BACKLOG_SUSPECTS_MAX);
        expect(result.suspects[0]?.slug).toBe("s0");
        expect(result.suspects[0]?.blocking).toHaveLength(
            BACKLOG_SUSPECT_BLOCKING_MAX
        );
        expect(result.suspects[0]?.blockingTotal).toBe(
            BACKLOG_SUSPECT_BLOCKING_MAX + EXTRA_BLOCKED
        );
    });
});

describe("backlogAuditBranch", () => {
    it("carries the UTC date and the first eight id characters", () => {
        expect(
            backlogAuditBranch(
                "Xq3LmN8pRt2vWy7zAb1c",
                new Date("2026-12-07T23:59:00Z")
            )
        ).toBe("specs/backlog-audit-2026-12-07-Xq3LmN8p");
    });

    it("keeps only characters a git ref accepts", () => {
        expect(
            backlogAuditBranch("a/b..c-d", new Date("2026-01-02T00:00:00Z"))
        ).toBe("specs/backlog-audit-2026-01-02-abcd");
    });
});

describe("audit command and lock", () => {
    it("maps the slash command to its file", () => {
        expect(backlogAuditCommandPath("/spec")).toBe(
            ".claude/commands/spec.md"
        );
    });

    it("detects the marker line", () => {
        expect(hasBacklogAuditSection(`x\n${BACKLOG_AUDIT_MARKER}\ny`)).toBe(
            true
        );
        expect(hasBacklogAuditSection("x")).toBe(false);
    });

    it("counts queued, running and pr_open as live", () => {
        expect(isBacklogAuditLive("queued")).toBe(true);
        expect(isBacklogAuditLive("running")).toBe(true);
        expect(isBacklogAuditLive("pr_open")).toBe(true);
        expect(isBacklogAuditLive("finished")).toBe(false);
        expect(isBacklogAuditLive("failed")).toBe(false);
    });
});
