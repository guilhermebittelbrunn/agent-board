import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import {
    cycleItemsDocument,
    cycleMapper,
    cycleQueueChangesDocument,
    toCycleDTO,
} from "@/(shared)/mappers/cycle.mapper";

const AT = "2026-11-27T22:00:00.000Z";

describe("cycleMapper", () => {
    it("turns timestamps into ISO, at the top and on each item", () => {
        const cycle = cycleMapper.toDTO({
            id: "c1",
            boardId: "b1",
            status: "running",
            endReason: null,
            options: { until: "testing", concurrency: 2, onFailure: "stop" },
            items: [
                {
                    slug: "alpha",
                    cardId: "b1__alpha",
                    title: "Alpha",
                    status: "running",
                    code: null,
                    startedAt: Timestamp.fromDate(new Date(AT)),
                    endedAt: null,
                    contendsOn: [],
                },
            ],
            startedBy: { userId: "u1", login: "octo" },
            stoppedBy: null,
            startedAt: Timestamp.fromDate(new Date(AT)),
            finishedAt: null,
            createdAt: Timestamp.fromDate(new Date(AT)),
            updatedAt: Timestamp.fromDate(new Date(AT)),
            deletedAt: null,
        });

        expect(cycle).toMatchObject({
            status: "running",
            options: { until: "testing", concurrency: 2, onFailure: "stop" },
            startedAt: AT,
            createdAt: AT,
            items: [{ slug: "alpha", status: "running", startedAt: AT }],
        });
    });

    it("reads a cycle written before origins as manual", () => {
        expect(cycleMapper.toDTO({ id: "c1", boardId: "b1" }).origin).toBe(
            "manual"
        );
        expect(
            cycleMapper.toDTO({ id: "c1", boardId: "b1", origin: "schedule" })
                .origin
        ).toBe("schedule");
    });

    it("reads the stored plan and drops an entry it cannot read", () => {
        const cycle = cycleMapper.toDTO({
            id: "c1",
            boardId: "b1",
            executorPlan: [
                { stageKey: "analyze", executor: "cloud", fallback: null },
                {
                    stageKey: "test",
                    executor: "auto",
                    fallback: "no_cloud_task",
                },
                { stageKey: "x", executor: "gpu", fallback: null },
                { executor: "cloud" },
            ],
        });

        expect(cycle.executorPlan).toEqual([
            { stageKey: "analyze", executor: "cloud", fallback: null },
            { stageKey: "test", executor: "auto", fallback: "no_cloud_task" },
        ]);
    });

    it("fills what an item or the options lack, and drops an item without slug", () => {
        const cycle = cycleMapper.toDTO({
            id: "c1",
            boardId: "b1",
            status: "bogus",
            options: {},
            items: [{ slug: "alpha" }, { title: "no slug" }],
        });

        expect(cycle.status).toBe("finished");
        expect(cycle.options).toEqual({
            until: "pull_request",
            concurrency: 1,
            onFailure: "skip",
            requestedExecutor: "auto",
        });
        expect(cycle.executorPlan).toEqual([]);
        expect(cycle.items).toEqual([
            {
                slug: "alpha",
                cardId: "",
                title: "alpha",
                status: "pending",
                code: null,
                startedAt: null,
                endedAt: null,
                contendsOn: [],
                removedBy: null,
            },
        ]);
        expect(cycle.startedBy).toEqual({ userId: "", login: "" });
    });

    it("reads contendsOn and falls back to an empty list when it is malformed", () => {
        const cycle = cycleMapper.toDTO({
            id: "c1",
            boardId: "b1",
            items: [
                { slug: "a", contendsOn: ["x.ts", true, ""] },
                { slug: "b", contendsOn: "x.ts" },
                { slug: "c" },
            ],
        });

        expect(cycle.items.map((item) => item.contendsOn)).toEqual([
            ["x.ts"],
            [],
            [],
        ]);
    });

    it("reads the pause and sends it to the DTO", () => {
        const cycle = cycleMapper.toDTO({
            id: "c1",
            boardId: "b1",
            status: "paused",
            options: {},
            items: [],
            pausedAt: Timestamp.fromDate(new Date(AT)),
            pausedBy: { userId: "u1", login: "octo" },
        });

        expect(cycle.status).toBe("paused");
        expect(cycle.pausedAt).toBe(AT);
        expect(toCycleDTO(cycle)).toMatchObject({
            pausedAt: AT,
            pausedByLogin: "octo",
        });
    });

    it("persists only the known fields", () => {
        expect(
            cycleMapper.toPersistence({
                status: "running",
                secret: "x",
            } as Record<string, unknown>)
        ).toEqual({ status: "running" });
    });

    it("stores item instants as dates", () => {
        expect(
            cycleItemsDocument([
                {
                    slug: "a",
                    cardId: "b1__a",
                    title: "A",
                    status: "done",
                    code: null,
                    startedAt: AT,
                    endedAt: null,
                    contendsOn: [],
                    removedBy: null,
                },
            ])[0]?.startedAt
        ).toEqual(new Date(AT));
    });

    it("reads a cycle written before queue edits", () => {
        const cycle = cycleMapper.toDTO({
            id: "c1",
            boardId: "b1",
            items: [{ slug: "alpha" }],
        });

        expect(cycle.queueChanges).toEqual([]);
        expect(cycle.items[0]?.removedBy).toBeNull();
    });

    it("keeps who removed an item and the queue changes through a write", () => {
        const by = { userId: "u2", login: "hubot" };
        const changes = [
            { kind: "move" as const, slug: "a", from: 2, to: 1, by, at: AT },
            { kind: "remove" as const, slug: "b", by, at: AT },
        ];
        const cycle = cycleMapper.toDTO({
            id: "c1",
            boardId: "b1",
            items: [{ slug: "b", status: "removed", removedBy: by }],
            queueChanges: [
                ...cycleQueueChangesDocument(changes),
                { kind: "swap", slug: "a", by, at: AT },
                { kind: "move", slug: "a", by, at: AT },
            ],
        });

        expect(cycle.queueChanges).toEqual(changes);
        expect(cycle.items[0]).toMatchObject({
            status: "removed",
            removedBy: by,
        });
        const dto = toCycleDTO(cycle);
        expect(dto.items[0]).toMatchObject({ removedByLogin: "hubot" });
        expect(dto.items[0]).not.toHaveProperty("removedBy");
        expect(JSON.stringify(dto)).not.toContain("u2");
    });

    it("shows who started the cycle by login only, without card ids", () => {
        const dto = toCycleDTO(
            cycleMapper.toDTO({
                id: "c1",
                boardId: "b1",
                status: "stopped",
                items: [{ slug: "alpha", cardId: "b1__alpha" }],
                startedBy: { userId: "u1", login: "octo" },
                stoppedBy: { userId: "u2", login: "hubot" },
            })
        );

        expect(dto.startedByLogin).toBe("octo");
        expect(dto.stoppedByLogin).toBe("hubot");
        expect(dto).not.toHaveProperty("startedBy");
        expect(dto.items[0]).not.toHaveProperty("cardId");
    });
});
