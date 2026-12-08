import { describe, expect, it } from "vitest";
import {
    artifactImages,
    latestArtifacts,
    newerArtifactOf,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/latestArtifacts";
import { artifactAt, imageAt, updateAt } from "./cardEventFixtures";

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
