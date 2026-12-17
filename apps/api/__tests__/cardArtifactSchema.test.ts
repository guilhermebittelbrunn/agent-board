import { describe, expect, it } from "vitest";
import { parseArtifactContentQuery } from "@/(shared)/validation/card-artifact.schema";

const MAX_PATH = 1024;
const parse = (path?: string) =>
    parseArtifactContentQuery(
        new Request(
            `http://localhost/x${path === undefined ? "" : `?path=${encodeURIComponent(path)}`}`
        )
    );

describe("parseArtifactContentQuery", () => {
    it("accepts a missing path", () => {
        expect(parse()).toEqual({ ok: true, value: {} });
    });

    it("normalizes a repository path", () => {
        expect(parse("specs//README.md")).toEqual({
            ok: true,
            value: { path: "specs/README.md" },
        });
    });

    it.each(["../x.md", "/abs.md", "a\\b.md", "", "a/./b.md"])(
        "refuses %j",
        (path) => {
            expect(parse(path).ok).toBe(false);
        }
    );

    it("refuses a path over 1,024 characters", () => {
        expect(parse(`${"a".repeat(MAX_PATH + 1)}.md`).ok).toBe(false);
    });
});
