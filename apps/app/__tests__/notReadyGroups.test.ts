import type { CardDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    blockedStatusOf,
    discardableCards,
    groupNotReadyCards,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/notReadyGroups";

const card = (slug: string, overrides: Partial<CardDTO> = {}): CardDTO => ({
    id: `b__${slug}`,
    boardId: "b",
    slug,
    title: `Título ${slug}`,
    spec: {
        path: `specs/${slug}.md`,
        sha: "x",
        status: "proposed",
        ref: null,
        dependsOn: [],
        contendsOn: [],
    },
    ready: false,
    orphan: false,
    doneBySync: false,
    discard: null,
    lane: "tasks",
    origin: "repository",
    request: null,
    specApproval: null,
    blockers: [],
    stageKey: null,
    state: "idle",
    pendingAsk: null,
    activeRunId: null,
    lastRun: null,
    pullRequest: null,
    pullRequestError: null,
    pullRequestSyncedAt: null,
    cycleId: null,
    reworkLoops: 0,
    retries: 0,
    order: 0,
    branch: null,
    movedAt: null,
    syncedAt: "2026-11-26T10:00:00.000Z",
    createdAt: "2026-11-26T10:00:00.000Z",
    updatedAt: "2026-11-26T10:00:00.000Z",
    deletedAt: null,
    ...overrides,
});

const backlog = { doneStatus: "done" };
const keysOf = (cards: CardDTO[]) =>
    groupNotReadyCards(cards, backlog).map((group) => [
        group.key,
        group.cards.map((item) => item.slug),
    ]);

describe("groupNotReadyCards", () => {
    it("splits the cards by what keeps them out, in a fixed group order", () => {
        const cards = [
            card("delivered", {
                spec: {
                    path: "p",
                    sha: "x",
                    status: "done",
                    ref: null,
                    dependsOn: [],
                    contendsOn: [],
                },
            }),
            card("gone", { orphan: true }),
            card("deferred", {
                blockers: [{ reason: "status_blocked", status: "deferred" }],
            }),
            card("broken", {
                blockers: [
                    {
                        reason: "frontmatter_invalid",
                        error: {
                            code: "id_missing",
                            message: null,
                            line: null,
                        },
                    },
                ],
            }),
            card("waiting", {
                blockers: [{ reason: "dependency_missing", slug: "ghost" }],
            }),
            card("open"),
        ];

        expect(keysOf(cards)).toEqual([
            ["approvable", ["open"]],
            ["dependency", ["waiting"]],
            ["frontmatter", ["broken"]],
            ["status", ["deferred"]],
            ["orphan", ["gone"]],
            ["delivered", ["delivered"]],
        ]);
    });

    it("keeps the queue order inside a group and drops empty groups", () => {
        expect(
            keysOf([card("b", { order: 2 }), card("a", { order: 1 })])
        ).toEqual([["approvable", ["a", "b"]]]);
        expect(keysOf([])).toEqual([]);
    });

    it("puts an approved card with a blocker in the group of the blocker", () => {
        const approved = card("approved", {
            specApproval: {
                userId: "u",
                login: "octo",
                at: "2026-11-28T10:00:00.000Z",
                sha: "x",
            },
            blockers: [
                { reason: "dependency_pending", slug: "a", status: "proposed" },
            ],
        });

        expect(keysOf([approved])).toEqual([["dependency", ["approved"]]]);
    });
});

describe("discard helpers", () => {
    const blocked = card("blocked", {
        blockers: [{ reason: "status_blocked", status: "rejected" }],
    });

    it("reads the status the card was blocked on", () => {
        expect(blockedStatusOf(blocked)).toBe("rejected");
    });

    it("leaves out cards with an active run or an open pull request", () => {
        const running = card("running", { activeRunId: "r1" });
        const withPr = card("pr", {
            pullRequest: { state: "open" } as CardDTO["pullRequest"],
        });
        expect(
            discardableCards({
                key: "status",
                cards: [blocked, running, withPr],
            })
        ).toEqual([blocked]);
    });
});
