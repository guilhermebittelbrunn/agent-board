import { describe, expect, it } from "vitest";
import {
    ARTIFACT_PREVIEW_MAX_BYTES,
    artifactPreviewKindOf,
} from "../src/artifactPreview";

const ONE_MIB = 1_048_576;

describe("artifactPreviewKindOf", () => {
    it.each([
        ["docs/plan.md", "markdown"],
        ["docs/plan.markdown", "markdown"],
        ["data/results.csv", "csv"],
        ["a/handoff.json", "text"],
        ["a/b.yml", "text"],
        ["src/x.ts", "text"],
        ["notes.txt", "text"],
        ["README.MD", "markdown"],
        ["screens/home.html", "html"],
        ["screens/home.HTM", "html"],
        ["screens/home.htm", "html"],
    ])("reads %s as %s", (path, kind) => {
        expect(artifactPreviewKindOf(path)).toBe(kind);
    });

    it.each(["shot.png", "bundle.zip", "Makefile", ".env", "a.b/file"])(
        "gives %s no preview",
        (path) => {
            expect(artifactPreviewKindOf(path)).toBeNull();
        }
    );

    it("caps the preview at 1 MiB", () => {
        expect(ARTIFACT_PREVIEW_MAX_BYTES).toBe(ONE_MIB);
    });
});
