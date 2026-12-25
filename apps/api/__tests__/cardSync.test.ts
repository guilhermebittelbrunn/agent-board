import { type BoardConfig, parseBoardConfig } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import {
    type BacklogSpec,
    SPEC_READ_VERSION,
} from "@/(shared)/lib/backlog-read";
import { planBacklogSync } from "@/(shared)/lib/card-sync";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { type CardRecord, cardMapper } from "@/(shared)/mappers/card.mapper";

const BOARD_ID = "agent-board-demo--sample-app";
const NOW = new Date("2026-11-26T12:00:00.000Z");
const DELIVERY_NUMBER = 12;
const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data as BoardConfig;

const spec = (
    id: string,
    overrides: Partial<BacklogSpec> = {}
): BacklogSpec => ({
    path: `specs/features/${id}.md`,
    sha: `sha-${id}`,
    id,
    title: id,
    status: "approved",
    dependsOn: [],
    contendsOn: [],
    frontmatterError: null,
    readVersion: SPEC_READ_VERSION,
    ...overrides,
});

const brokenSpec = (
    id: string,
    overrides: Partial<BacklogSpec> = {}
): BacklogSpec =>
    spec(id, {
        status: "",
        frontmatterError: {
            code: "yaml_invalid",
            message: "Missing closing quote",
            line: 3,
        },
        ...overrides,
    });

const card = (
    slug: string,
    overrides: Record<string, unknown> = {}
): CardRecord =>
    cardMapper.toDTO({
        id: `${BOARD_ID}__${slug}`,
        boardId: BOARD_ID,
        slug,
        title: slug,
        spec: {
            path: `specs/features/${slug}.md`,
            sha: `sha-${slug}`,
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
        syncedAt: "2026-11-25T10:00:00.000Z",
        createdAt: "2026-11-25T10:00:00.000Z",
        updatedAt: "2026-11-25T10:00:00.000Z",
        deletedAt: null,
        specReadVersion: SPEC_READ_VERSION,
        ...overrides,
    });

const plan = (
    existing: CardRecord[],
    specs: BacklogSpec[],
    boardConfig = config
) =>
    planBacklogSync({
        boardId: BOARD_ID,
        existing,
        specs,
        config: boardConfig,
        now: NOW,
    });

const created = (result: ReturnType<typeof plan>) =>
    result.writes.flatMap((write) =>
        write.kind === "create" ? [write.document] : []
    );

describe("planBacklogSync", () => {
    it("never orphans a board-born card missing from the index", () => {
        const result = plan(
            [
                card("draft", {
                    origin: "board",
                    lane: "drafts",
                    stageKey: "spec",
                    spec: {
                        path: "specs/features/draft.md",
                        sha: "",
                        status: "",
                        ref: "feat/draft",
                    },
                }),
                card("approved", {
                    origin: "board",
                    spec: {
                        path: "specs/features/approved.md",
                        sha: "s",
                        status: "approved",
                        ref: "feat/approved",
                    },
                }),
            ],
            []
        );

        expect(result.writes).toEqual([]);
        expect(result.summary.unchanged).toBe(2);
    });

    it("leaves a draft alone when the index has a spec with its slug", () => {
        const result = plan(
            [
                card("draft", {
                    origin: "board",
                    lane: "drafts",
                    stageKey: "spec",
                }),
            ],
            [spec("draft", { status: "approved" })]
        );

        expect(result.writes).toEqual([]);
        expect(result.summary.unchanged).toBe(1);
    });

    it("points a merged board-born card back to the base branch", () => {
        const result = plan(
            [
                card("approved", {
                    origin: "board",
                    spec: {
                        path: "specs/features/approved.md",
                        sha: "sha-approved",
                        status: "approved",
                        ref: "feat/approved",
                    },
                }),
            ],
            [spec("approved")]
        );

        expect(result.writes).toEqual([
            {
                kind: "update",
                id: `${BOARD_ID}__approved`,
                patch: expect.objectContaining({
                    spec: expect.objectContaining({ ref: null }),
                }),
            },
        ]);
    });

    it("creates the first cards in the order of the index", () => {
        const result = plan(
            [],
            [spec("a"), spec("b", { status: "proposed" }), spec("c")]
        );

        expect(
            created(result).map((doc) => [doc.slug, doc.order, doc.ready])
        ).toEqual([
            ["a", 0, true],
            ["b", 1, false],
            ["c", 2, true],
        ]);
        expect(created(result)[0]).toMatchObject({
            lane: "tasks",
            stageKey: null,
            state: "idle",
            reworkLoops: 0,
            branch: "feat/a",
            orphan: false,
            syncedAt: NOW,
        });
        expect(result.summary).toEqual({
            created: 3,
            updated: 0,
            orphaned: 0,
            unchanged: 0,
        });
        expect(result.specCount).toBe(created(result).length);
    });

    it("puts a new spec at the end of Tasks and keeps the board's order", () => {
        const existing = [card("a", { order: 1 }), card("b", { order: 0 })];

        const result = plan(existing, [spec("a"), spec("b"), spec("new")]);

        expect(created(result)).toEqual([
            expect.objectContaining({ slug: "new", order: 2 }),
        ]);
        expect(result.writes.some((write) => write.kind === "update")).toBe(
            false
        );
        expect(result.summary).toMatchObject({ created: 1, unchanged: 2 });
    });

    it("stores the dependencies of the spec on the card, even with the sha unchanged", () => {
        const result = plan(
            [card("a")],
            [spec("a", { sha: "sha-a", dependsOn: ["b"] })]
        );

        expect(result.writes).toEqual([
            expect.objectContaining({
                kind: "update",
                patch: expect.objectContaining({
                    spec: expect.objectContaining({ dependsOn: ["b"] }),
                }),
            }),
        ]);
    });

    it("stores contendsOn on the card and refreshes a card that lacks it, sha unchanged", () => {
        const result = plan(
            [card("a")],
            [spec("a", { sha: "sha-a", contendsOn: ["x/y.ts"] })]
        );

        expect(result.summary.unchanged).toBe(0);
        expect(result.writes).toEqual([
            expect.objectContaining({
                kind: "update",
                patch: expect.objectContaining({
                    spec: expect.objectContaining({ contendsOn: ["x/y.ts"] }),
                }),
            }),
        ]);
    });

    it("stamps the reader version on a card that lacks it, sha unchanged", () => {
        const result = plan(
            [card("a", { specReadVersion: null })],
            [spec("a")]
        );

        expect(result.writes).toEqual([
            expect.objectContaining({
                kind: "update",
                patch: expect.objectContaining({
                    specReadVersion: SPEC_READ_VERSION,
                }),
            }),
        ]);
    });

    it("does not raise the version of a spec that came from the card", () => {
        const result = plan(
            [card("a", { specReadVersion: null })],
            [spec("a", { readVersion: null })]
        );

        expect(result.writes).toEqual([]);
    });

    it("updates the status and readiness without touching the order", () => {
        const result = plan(
            [card("a", { order: 4 })],
            [spec("a", { status: "proposed", sha: "new" })]
        );

        expect(result.writes).toEqual([
            {
                kind: "update",
                id: `${BOARD_ID}__a`,
                patch: expect.objectContaining({
                    ready: false,
                    spec: {
                        path: "specs/features/a.md",
                        sha: "new",
                        status: "proposed",
                        ref: null,
                        dependsOn: [],
                        contendsOn: [],
                    },
                }),
            },
        ]);
        const write = result.writes[0];
        expect(write?.kind === "update" && "order" in write.patch).toBe(false);
    });

    it("marks a card orphan when its spec left the index, and brings it back later", () => {
        const orphaned = plan([card("gone")], []);

        expect(orphaned.writes).toEqual([
            {
                kind: "update",
                id: `${BOARD_ID}__gone`,
                patch: expect.objectContaining({ orphan: true, ready: false }),
            },
        ]);
        expect(orphaned.summary.orphaned).toBe(1);

        const back = plan(
            [card("gone", { orphan: true, ready: false })],
            [spec("gone")]
        );
        expect(back.writes[0]).toMatchObject({
            kind: "update",
            patch: { orphan: false, ready: true },
        });
    });

    it("never writes state, lane or stage key of a card in a stage", () => {
        const result = plan(
            [
                card("a", {
                    lane: "stage",
                    stageKey: "analyze",
                    state: "running",
                }),
            ],
            [spec("a", { title: "New title" })]
        );
        const write = result.writes[0];

        expect(write?.kind).toBe("update");
        if (write?.kind === "update") {
            expect(write.patch).not.toHaveProperty("lane");
            expect(write.patch).not.toHaveProperty("stageKey");
            expect(write.patch).not.toHaveProperty("state");
        }
    });

    it("recomputes the branch only while the card is in Tasks", () => {
        const renamed = { ...config, branchPattern: "spec/{slug}" };

        const inTasks = plan([card("a")], [spec("a")], renamed);
        const started = plan(
            [card("a", { lane: "stage", stageKey: "develop" })],
            [spec("a")],
            renamed
        );

        expect(inTasks.writes[0]).toMatchObject({
            patch: { branch: "spec/a" },
        });
        expect(started.writes).toEqual([]);
    });

    it("skips an invalid slug and a repeated one, keeping the first", () => {
        const result = plan(
            [],
            [
                spec("a"),
                spec("Not A Slug", { path: "specs/features/bad.md" }),
                spec("a", { path: "specs/features/a-copy.md" }),
            ]
        );

        expect(result.skipped).toEqual([
            { path: "specs/features/bad.md", reason: "slug_invalid" },
            { path: "specs/features/a-copy.md", reason: "slug_duplicated" },
        ]);
        expect(created(result)).toHaveLength(1);
        expect(created(result)[0]).toMatchObject({
            spec: { path: "specs/features/a.md" },
        });
    });

    it("skips the slugs taken by the sync and order routes", () => {
        const result = plan(
            [],
            [spec("sync"), spec("order"), spec("sync-backlog")]
        );

        expect(result.skipped).toEqual([
            { path: "specs/features/sync.md", reason: "slug_invalid" },
            { path: "specs/features/order.md", reason: "slug_invalid" },
        ]);
        expect(created(result).map((doc) => doc.slug)).toEqual([
            "sync-backlog",
        ]);
    });

    it("finds a delivered spec by its new path instead of orphaning it", () => {
        const result = plan(
            [card("fork-cleanup", { lane: "done" })],
            [
                spec("fork-cleanup", {
                    path: "docs/features/fork-cleanup/spec.md",
                    status: "done",
                }),
            ]
        );

        expect(result.summary.orphaned).toBe(0);
        expect(result.writes[0]).toMatchObject({
            patch: {
                orphan: false,
                spec: {
                    path: "docs/features/fork-cleanup/spec.md",
                    status: "done",
                },
            },
        });
    });

    it("leaves the branch empty when the pattern would hit a protected branch", () => {
        const result = plan([], [spec("main")], {
            ...config,
            branchPattern: "{slug}",
        });

        expect(created(result)[0]).toMatchObject({ branch: null });
    });

    describe("blockers", () => {
        const yamlBlocker = {
            reason: "frontmatter_invalid",
            error: {
                code: "yaml_invalid",
                message: "Missing closing quote",
                line: 3,
            },
        };

        it("creates a not-ready card for a spec whose frontmatter does not open", () => {
            const result = plan(
                [],
                [brokenSpec("yaml-broken", { title: "Quebrada" })]
            );

            expect(created(result)).toEqual([
                expect.objectContaining({
                    slug: "yaml-broken",
                    title: "Quebrada",
                    ready: false,
                    blockers: [yamlBlocker],
                    spec: expect.objectContaining({ status: "" }),
                    specApproval: null,
                }),
            ]);
            expect(result.skipped).toEqual([]);
        });

        it("puts the blocker on the card that already has the file, keeping its slug", () => {
            const result = plan(
                [card("search-cards")],
                [
                    brokenSpec("search-cards-fixed", {
                        path: "specs/features/search-cards.md",
                    }),
                ]
            );

            expect(created(result)).toEqual([]);
            expect(result.writes).toEqual([
                {
                    kind: "update",
                    id: `${BOARD_ID}__search-cards`,
                    patch: expect.objectContaining({
                        ready: false,
                        blockers: [yamlBlocker],
                    }),
                },
            ]);
        });

        it("replaces a broken card in Tasks by the card of the corrected id, in the same place", () => {
            const broken = card("yaml-broken", {
                order: 4,
                ready: false,
                blockers: [yamlBlocker],
            });

            const result = plan(
                [broken],
                [spec("real-id", { path: "specs/features/yaml-broken.md" })]
            );

            expect(created(result)).toEqual([
                expect.objectContaining({ slug: "real-id", order: 4 }),
            ]);
            expect(result.writes).toContainEqual({
                kind: "update",
                id: `${BOARD_ID}__yaml-broken`,
                patch: { deletedAt: NOW, updatedAt: NOW },
            });
            expect(result.summary.orphaned).toBe(0);
        });

        it("orphans the broken card instead when it already left Tasks", () => {
            const broken = card("yaml-broken", {
                lane: "stage",
                stageKey: "analyze",
                ready: false,
                blockers: [yamlBlocker],
            });

            const result = plan(
                [broken],
                [spec("real-id", { path: "specs/features/yaml-broken.md" })]
            );

            expect(result.summary).toMatchObject({ created: 1, orphaned: 1 });
            expect(result.writes).not.toContainEqual(
                expect.objectContaining({
                    patch: { deletedAt: NOW, updatedAt: NOW },
                })
            );
        });

        it("blocks a spec whose status is outside the flow", () => {
            const result = plan([], [spec("a", { status: "deferred" })]);

            expect(created(result)[0]).toMatchObject({
                ready: false,
                blockers: [{ reason: "status_blocked", status: "deferred" }],
            });
        });

        it("blocks on a dependency that is not delivered, even for a ready spec", () => {
            const result = plan(
                [card("b")],
                [
                    spec("a", { status: "proposed" }),
                    spec("b", { dependsOn: ["a", "ghost"] }),
                ]
            );

            expect(result.writes).toContainEqual({
                kind: "update",
                id: `${BOARD_ID}__b`,
                patch: expect.objectContaining({
                    ready: false,
                    blockers: [
                        {
                            reason: "dependency_pending",
                            slug: "a",
                            status: "proposed",
                        },
                        { reason: "dependency_missing", slug: "ghost" },
                    ],
                }),
            });
        });

        it("does not block on a delivered dependency", () => {
            const result = plan(
                [],
                [spec("a", { status: "done" }), spec("b", { dependsOn: ["a"] })]
            );

            expect(created(result).map((doc) => [doc.slug, doc.ready])).toEqual(
                [
                    ["a", false],
                    ["b", true],
                ]
            );
        });
    });

    describe("panel approval", () => {
        const approval = {
            userId: "p-owner",
            login: "octo",
            at: "2026-11-26T09:00:00.000Z",
            sha: "sha-a",
        };
        const approved = (overrides: Record<string, unknown> = {}) =>
            card("a", {
                ready: true,
                spec: {
                    path: "specs/features/a.md",
                    sha: "sha-a",
                    status: "proposed",
                },
                specApproval: approval,
                ...overrides,
            });

        it("keeps the approval and the ready flag while the file stays proposed", () => {
            const result = plan(
                [approved()],
                [spec("a", { status: "proposed", sha: "sha-a" })]
            );

            expect(result.writes).toEqual([]);
            expect(result.summary.unchanged).toBe(1);
        });

        it("keeps the approval when the file moves to the ready status, without rewriting it", () => {
            const result = plan(
                [approved()],
                [spec("a", { status: "approved", sha: "sha-b" })]
            );
            const write = result.writes[0];

            expect(write).toMatchObject({
                kind: "update",
                patch: { ready: true },
            });
            expect(
                write?.kind === "update" && "specApproval" in write.patch
            ).toBe(false);
        });

        it("clears the approval when a card in Tasks changes to another status", () => {
            const result = plan(
                [approved()],
                [spec("a", { status: "deferred" })]
            );

            expect(result.writes[0]).toMatchObject({
                kind: "update",
                patch: {
                    specApproval: null,
                    ready: false,
                    blockers: [
                        { reason: "status_blocked", status: "deferred" },
                    ],
                },
            });
        });

        it("keeps the approval but drops the ready flag while a dependency is pending", () => {
            const result = plan(
                [approved()],
                [
                    spec("a", {
                        status: "proposed",
                        sha: "sha-a",
                        dependsOn: ["b"],
                    }),
                    spec("b", { status: "proposed" }),
                ]
            );
            const write = result.writes.find((item) => item.kind === "update");

            expect(write).toMatchObject({ patch: { ready: false } });
            expect(
                write?.kind === "update" && "specApproval" in write.patch
            ).toBe(false);
        });

        it("never clears the approval of a card that left Tasks", () => {
            const result = plan(
                [approved({ lane: "stage", stageKey: "analyze" })],
                [spec("a", { status: "in-progress" })]
            );
            const write = result.writes[0];

            expect(
                write?.kind === "update" && "specApproval" in write.patch
            ).toBe(false);
        });

        it("makes an approved proposed card ready again once the blocker is gone", () => {
            const result = plan(
                [
                    approved({
                        ready: false,
                        blockers: [{ reason: "dependency_missing", slug: "b" }],
                    }),
                ],
                [spec("a", { status: "proposed", sha: "sha-a" })]
            );

            expect(result.writes[0]).toMatchObject({
                patch: { ready: true, blockers: [] },
            });
        });
    });
});

describe("planBacklogSync with a delivered spec", () => {
    const done = (slug: string) => spec(slug, { status: "done" });

    it("creates a delivered spec in Done, outside the Tasks queue", () => {
        const result = plan(
            [card("queued", { order: 3 })],
            [spec("queued"), done("shipped"), spec("next")]
        );

        expect(created(result)).toHaveLength(2);
        expect(created(result)[0]).toMatchObject({
            slug: "shipped",
            lane: "done",
            doneBySync: true,
            movedAt: NOW,
            movedByUserId: null,
        });
        expect(created(result)[1]).toMatchObject({
            slug: "next",
            lane: "tasks",
            doneBySync: false,
            order: 4,
            movedAt: null,
        });
    });

    it("moves a card from Tasks to Done", () => {
        const result = plan([card("a")], [done("a")]);

        expect(result.writes).toHaveLength(1);
        expect(result.writes[0]).toMatchObject({
            kind: "relocate",
            expectedLane: "tasks",
            patch: {
                lane: "done",
                doneBySync: true,
                stageKey: null,
                state: "idle",
                ready: false,
            },
        });
        expect(result.summary.updated).toBe(1);
    });

    it("leaves a card in a stage where it is, whatever the status", () => {
        const result = plan(
            [
                card("a", {
                    lane: "stage",
                    stageKey: "develop",
                    state: "running",
                }),
            ],
            [done("a")]
        );

        expect(result.writes[0]?.kind).toBe("update");
        expect(result.writes[0]).not.toHaveProperty("patch.lane");
        expect(result.writes[0]).toMatchObject({ patch: { ready: false } });
    });

    it("leaves a card in a cycle in Tasks", () => {
        const result = plan([card("a", { cycleId: "c1" })], [done("a")]);

        expect(result.writes[0]?.kind).toBe("update");
        expect(result.writes[0]).not.toHaveProperty("patch.lane");
    });

    it("returns a card the sync delivered to the end of Tasks when the status changes", () => {
        const result = plan(
            [
                card("a", { order: 1 }),
                card("b", {
                    lane: "done",
                    doneBySync: true,
                    spec: {
                        path: "specs/features/b.md",
                        sha: "sha-b",
                        status: "done",
                    },
                    ready: false,
                }),
            ],
            [spec("a"), spec("b", { status: "approved" })]
        );
        const relocate = result.writes.find(
            (write) => write.kind === "relocate"
        );

        expect(relocate).toMatchObject({
            id: `${BOARD_ID}__b`,
            expectedLane: "done",
            patch: { lane: "tasks", doneBySync: false, order: 2, ready: true },
        });
    });

    it("never returns a card that reached Done by the pipeline or a person", () => {
        const result = plan(
            [card("a", { lane: "done", doneBySync: false })],
            [spec("a", { status: "approved" })]
        );

        expect(result.writes.some((write) => write.kind === "relocate")).toBe(
            false
        );
    });

    it("leaves a discarded card where it is, whatever its spec says", () => {
        for (const status of ["approved", "done"]) {
            const result = plan(
                [card("a", { lane: "discarded" })],
                [spec("a", { status })]
            );

            expect(
                result.writes.some((write) => write.kind === "relocate")
            ).toBe(false);
            expect(
                result.writes.some(
                    (write) => write.kind !== "create" && "lane" in write.patch
                )
            ).toBe(false);
        }
    });

    it("keeps a reverted card in Done when its spec returns to the backlog", () => {
        const at = "2026-11-25T10:00:00.000Z";
        const pullRequest = (number: number) => ({
            number,
            state: "merged",
            openedAt: at,
        });
        const reverted = card("a", {
            lane: "done",
            doneBySync: true,
            pullRequest: pullRequest(DELIVERY_NUMBER),
            deliveryRevert: {
                deliveryNumber: DELIVERY_NUMBER,
                requestedAt: at,
                pullRequest: pullRequest(DELIVERY_NUMBER + 1),
            },
        });

        const result = plan([reverted], [spec("a")]);

        expect(
            result.writes.some(
                (write) => write.kind !== "create" && "lane" in write.patch
            )
        ).toBe(false);
    });

    it("keeps an orphan in Done", () => {
        const result = plan(
            [card("a", { lane: "done", doneBySync: true })],
            []
        );

        expect(result.writes[0]).toMatchObject({
            kind: "update",
            patch: { orphan: true },
        });
        expect(result.writes[0]).not.toHaveProperty("patch.lane");
    });

    it("keeps rejected and superseded specs in Tasks", () => {
        const result = plan(
            [],
            [
                spec("a", { status: "rejected" }),
                spec("b", { status: "superseded" }),
            ]
        );

        expect(created(result).map((document) => document.lane)).toEqual([
            "tasks",
            "tasks",
        ]);
    });

    it("follows a custom delivered status", () => {
        const custom = {
            ...config,
            backlog: { ...config.backlog, deliveredStatus: "shipped" },
        };
        const result = plan(
            [],
            [spec("a", { status: "shipped" }), done("b")],
            custom
        );

        expect(created(result).map((document) => document.lane)).toEqual([
            "done",
            "tasks",
        ]);
    });
});
