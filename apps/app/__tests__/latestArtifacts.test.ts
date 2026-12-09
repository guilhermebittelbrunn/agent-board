/** biome-ignore-all lint/style/noMagicNumbers: minutes of the events are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import {
    artifactImages,
    groupArtifactsByStage,
    lastReopenedAt,
    latestArtifacts,
    newerArtifactOf,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/latestArtifacts";
import { stageKeysInColumnOrder } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/stageColumnName";
import {
    artifactAt,
    imageAt,
    inStage,
    reopenedAt,
    updateAt,
} from "./cardEventFixtures";

const SHA_A = "3f2a9c1e7b4d5a6f8e9c0b1a2d3e4f5a6b7c8d9e";
const SHA_B = "9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d";

describe("latestArtifacts", () => {
    it("keeps one entry per path, the most recent winning, newest first", () => {
        const artifacts = latestArtifacts([
            artifactAt("p1", 0, "docs/plan.md", SHA_A),
            artifactAt("h1", 1, "docs/handoff.md", SHA_A),
            artifactAt("p2", 2, "docs/plan.md", SHA_B),
        ]);

        expect(
            artifacts.map((event) => [event.id, event.artifact.commitSha])
        ).toEqual([
            ["p2", SHA_B],
            ["h1", SHA_A],
        ]);
    });

    it("ignores the other event types", () => {
        expect(latestArtifacts([updateAt("u1", 1, "analyze")])).toEqual([]);
    });
});

describe("artifactImages", () => {
    it("lists the pictures newest first, apart from the committed files", () => {
        const events = [
            imageAt("i1", 0, "Board, tema claro"),
            artifactAt("p1", 1, "docs/plan.md", SHA_A),
            imageAt("i2", 2, null),
        ];

        expect(artifactImages(events).map((event) => event.id)).toEqual([
            "i2",
            "i1",
        ]);
        expect(latestArtifacts(events).map((event) => event.id)).toEqual([
            "p1",
        ]);
    });
});

const IMAGE_MINUTE = 3;

describe("newerArtifactOf", () => {
    const events = [
        artifactAt("p1", 0, "docs/plan.md", SHA_A),
        artifactAt("h1", 1, "docs/handoff.md", SHA_A),
        artifactAt("p2", 2, "docs/plan.md", SHA_B),
        imageAt("i1", IMAGE_MINUTE, null),
    ];

    it("finds the later attachment of the same path", () => {
        const [first] = events;
        const newer = newerArtifactOf(events, {
            path: "docs/plan.md",
            createdAt: first?.createdAt ?? "",
        });

        expect(newer?.id).toBe("p2");
    });

    it("answers null for the latest attachment and for other paths", () => {
        const latest = events[2];
        const handoff = events[1];

        expect(
            newerArtifactOf(events, {
                path: "docs/plan.md",
                createdAt: latest?.createdAt ?? "",
            })
        ).toBeNull();
        expect(
            newerArtifactOf(events, {
                path: "docs/handoff.md",
                createdAt: handoff?.createdAt ?? "",
            })
        ).toBeNull();
    });
});

const ORDER = ["spec", "analyze", "develop", "test"];
const keysOf = (groups: { stageKey: string | null }[]) =>
    groups.map((group) => group.stageKey);

describe("lastReopenedAt", () => {
    it("answers the most recent reopening, or null when there is none", () => {
        expect(lastReopenedAt([artifactAt("p1", 1, "a.md", SHA_A)])).toBeNull();
        expect(lastReopenedAt([reopenedAt("r2", 9), reopenedAt("r1", 3)])).toBe(
            reopenedAt("r2", 9).createdAt
        );
    });
});

describe("stageKeysInColumnOrder", () => {
    it("puts Drafts first, then the stages of the board file", () => {
        expect(
            stageKeysInColumnOrder({
                stages: [{ key: "analyze" }, { key: "test" }],
            } as Parameters<typeof stageKeysInColumnOrder>[0])
        ).toEqual(["spec", "analyze", "test"]);
    });
});

describe("groupArtifactsByStage", () => {
    it("orders the groups by column, then unknown stages, then no stage", () => {
        const { current } = groupArtifactsByStage(
            [
                inStage(artifactAt("n1", 1, "n.md", SHA_A), null),
                inStage(artifactAt("o2", 2, "o.md", SHA_A), "old-b"),
                inStage(artifactAt("t1", 3, "t.md", SHA_A), "test"),
                inStage(artifactAt("o1", 0, "p.md", SHA_A), "old-a"),
                inStage(artifactAt("a1", 4, "a.md", SHA_A), "analyze"),
            ],
            ORDER
        );

        expect(keysOf(current)).toEqual([
            "analyze",
            "test",
            "old-a",
            "old-b",
            null,
        ]);
    });

    it("lists files and pictures of a stage oldest first, one file per path", () => {
        const { current } = groupArtifactsByStage(
            [
                artifactAt("p2", 5, "plan.md", SHA_B),
                artifactAt("h1", 3, "handoff.md", SHA_A),
                artifactAt("p1", 1, "plan.md", SHA_A),
                inStage(imageAt("i2", 8, null, null), "analyze"),
                inStage(imageAt("i1", 2, null, null), "analyze"),
            ],
            ORDER
        );

        expect(current).toHaveLength(1);
        expect(current[0]?.files.map((event) => event.id)).toEqual([
            "h1",
            "p2",
        ]);
        expect(current[0]?.images.map((event) => event.id)).toEqual([
            "i1",
            "i2",
        ]);
    });

    it("keeps a stage with only pictures and drops one with nothing", () => {
        const { current } = groupArtifactsByStage(
            [imageAt("i1", 1, null), updateAt("u1", 2, "analyze")],
            ORDER
        );

        expect(keysOf(current)).toEqual(["test"]);
    });

    it("moves what came before the last reopening to its own group", () => {
        const result = groupArtifactsByStage(
            [
                inStage(artifactAt("old", 1, "old.md", SHA_A), "develop"),
                inStage(imageAt("oldImage", 2, null, null), "test"),
                reopenedAt("r1", 3),
                reopenedAt("r2", 10),
                inStage(artifactAt("new", 12, "new.md", SHA_A), "test"),
            ],
            ORDER
        );

        expect(keysOf(result.current)).toEqual(["test"]);
        expect(result.beforeReopen?.reopenedAt).toBe(
            reopenedAt("r2", 10).createdAt
        );
        expect(keysOf(result.beforeReopen?.groups ?? [])).toEqual([
            "develop",
            "test",
        ]);
    });

    it("shows a path attached again after the reopening only in the current group", () => {
        const result = groupArtifactsByStage(
            [
                artifactAt("before", 1, "plan.md", SHA_A),
                reopenedAt("r1", 5),
                artifactAt("after", 8, "plan.md", SHA_B),
            ],
            ORDER
        );

        expect(result.current[0]?.files.map((event) => event.id)).toEqual([
            "after",
        ]);
        expect(result.beforeReopen).toBeNull();
    });

    it("has no earlier group without a reopening or with nothing before it", () => {
        expect(
            groupArtifactsByStage(
                [artifactAt("p1", 1, "plan.md", SHA_A)],
                ORDER
            ).beforeReopen
        ).toBeNull();
        expect(
            groupArtifactsByStage(
                [reopenedAt("r1", 1), artifactAt("p1", 2, "plan.md", SHA_A)],
                ORDER
            ).beforeReopen
        ).toBeNull();
    });

    it("leaves only the earlier group when everything came before the reopening", () => {
        const result = groupArtifactsByStage(
            [artifactAt("p1", 1, "plan.md", SHA_A), reopenedAt("r1", 5)],
            ORDER
        );

        expect(result.current).toEqual([]);
        expect(keysOf(result.beforeReopen?.groups ?? [])).toEqual(["analyze"]);
    });
});
