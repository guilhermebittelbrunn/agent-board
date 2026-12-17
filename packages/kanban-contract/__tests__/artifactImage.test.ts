/** biome-ignore-all lint/style/noMagicNumbers: day counts are the fixtures of the retention cases. */
import { describe, expect, it } from "vitest";
import {
    ARTIFACT_IMAGE_MAX_BYTES,
    ARTIFACT_LABEL_MAX,
    artifactImageFieldsSchema,
    imageRetentionCutoff,
    isArtifactImageType,
} from "../src/artifactImage";

const VERCEL_BODY_LIMIT_BYTES = 4_500_000;

describe("artifact image upload", () => {
    it("accepts PNG, JPEG and WebP only", () => {
        expect(isArtifactImageType("image/png")).toBe(true);
        expect(isArtifactImageType("image/jpeg")).toBe(true);
        expect(isArtifactImageType("image/webp")).toBe(true);
        expect(isArtifactImageType("image/gif")).toBe(false);
        expect(isArtifactImageType("image/svg+xml")).toBe(false);
    });

    it("keeps the limit under the serverless body limit", () => {
        expect(ARTIFACT_IMAGE_MAX_BYTES).toBeLessThan(VERCEL_BODY_LIMIT_BYTES);
    });

    it("requires the stage and trims the optional label", () => {
        expect(
            artifactImageFieldsSchema.parse({
                stage: "test",
                label: "  Board, tema escuro ",
            })
        ).toEqual({ stage: "test", label: "Board, tema escuro" });
        expect(artifactImageFieldsSchema.parse({ stage: "test" })).toEqual({
            stage: "test",
        });
        expect(artifactImageFieldsSchema.safeParse({}).success).toBe(false);
        expect(
            artifactImageFieldsSchema.safeParse({
                stage: "test",
                label: "x".repeat(ARTIFACT_LABEL_MAX + 1),
            }).success
        ).toBe(false);
    });
});

describe("image retention cutoff", () => {
    const now = new Date("2026-12-16T04:00:00.000Z");

    it("is off at zero days", () => {
        expect(imageRetentionCutoff(0, now)).toBeNull();
    });

    it("counts back whole days from now", () => {
        expect(imageRetentionCutoff(90, now)?.toISOString()).toBe(
            "2026-09-17T04:00:00.000Z"
        );
    });
});
