import { describe, expect, it } from "vitest";
import type { BoardConfig } from "../src/boardConfig";
import {
    extractBacklogLinks,
    resolveRepoPath,
    specLocator,
} from "../src/specBacklog";

const INDEX = "specs/BACKLOG.md";

describe("extractBacklogLinks", () => {
    it("resolves links from the folder of the index, in first-appearance order", () => {
        const markdown = [
            "| # | spec |",
            "|---|------|",
            "| 1 | [`b`](features/b.md) |",
            "| 2 | [`a`](./features/a.md) |",
            "See [the doc](../docs/board/README.md) and [b again](features/b.md).",
        ].join("\n");

        expect(extractBacklogLinks(markdown, INDEX)).toEqual([
            "specs/features/b.md",
            "specs/features/a.md",
            "docs/board/README.md",
        ]);
    });

    it("drops anchors, external links and non-markdown files", () => {
        const markdown = [
            "[a](features/a.md#riscos)",
            "[site](https://example.com/x.md)",
            "[mail](mailto:someone@example.com)",
            "[js](javascript:alert(1).md)",
            "[section](#ordem)",
            "[image](assets/board.png)",
        ].join("\n");

        expect(extractBacklogLinks(markdown, INDEX)).toEqual([
            "specs/features/a.md",
        ]);
    });

    it("drops paths that leave the repository root and the index itself", () => {
        const markdown =
            "[up](../../outside.md) [self](BACKLOG.md) [root](/docs/x.md)";

        expect(extractBacklogLinks(markdown, INDEX)).toEqual(["docs/x.md"]);
    });

    it("decodes percent-encoded paths and accepts a link title", () => {
        expect(
            extractBacklogLinks('[a](features/my%20spec.md "title")', INDEX)
        ).toEqual(["specs/features/my spec.md"]);
    });

    it("reads an index at the repository root", () => {
        expect(extractBacklogLinks("[a](specs/a.md)", "BACKLOG.md")).toEqual([
            "specs/a.md",
        ]);
    });
});

describe("resolveRepoPath", () => {
    it("refuses to climb above the root", () => {
        expect(resolveRepoPath("specs", "../../x.md")).toBeNull();
        expect(resolveRepoPath("specs", "../x.md")).toBe("x.md");
    });
});

describe("specLocator", () => {
    const locator = (path: string, featuresDir = "docs/features") =>
        specLocator({
            featuresDir,
            specAuthoring: { path } as BoardConfig["specAuthoring"],
        });
    const open = (slug: string) => ({ slug, delivered: false });
    const delivered = (slug: string) => ({ slug, delivered: true });

    it("tells open specs from delivered ones", () => {
        const locate = locator("specs/features/{slug}.md");

        expect(locate("specs/features/dark-theme.md")).toEqual(
            open("dark-theme")
        );
        expect(locate("docs/features/dark-theme/spec.md")).toEqual(
            delivered("dark-theme")
        );
    });

    it.each([
        "specs/features/README.md",
        "specs/features/TEMPLATE.md",
        "specs/features/Dark.md",
        "specs/features/a/b.md",
        "docs/features/a/b/spec.md",
        "docs/features/a/plan.md",
        "specs/BACKLOG.md",
    ])("leaves %s out", (path) => {
        expect(locator("specs/features/{slug}.md")(path)).toBeNull();
    });

    it("requires every {slug} of the template to hold the same value", () => {
        const locate = locator("specs/{slug}/{slug}.md");

        expect(locate("specs/a/a.md")).toEqual(open("a"));
        expect(locate("specs/a/b.md")).toBeNull();
    });

    it("keeps a repeated {slug} apart from a digit that follows it", () => {
        const locate = locator("specs/{slug}/{slug}2.md");

        expect(locate("specs/a/a2.md")).toEqual(open("a"));
        expect(locate("specs/a/b2.md")).toBeNull();
    });

    it("follows the folder or suffix of the template", () => {
        expect(locator("specs/{slug}/spec.md")("specs/a/spec.md")).toEqual(
            open("a")
        );
        expect(locator("specs/{slug}-spec.md")("specs/a-b-spec.md")).toEqual(
            open("a-b")
        );
    });

    it("escapes the rest of the template", () => {
        const locate = locator("specs (v1.0)/{slug}.md");

        expect(locate("specs (v1.0)/a.md")).toEqual(open("a"));
        expect(locate("specs (v1x0)/a.md")).toBeNull();
    });

    it("ignores ./ and trailing slashes on both folders", () => {
        const locate = locator("./specs//{slug}.md", "./docs/features/");

        expect(locate("specs/a.md")).toEqual(open("a"));
        expect(locate("docs/features/b/spec.md")).toEqual(delivered("b"));
    });

    it("takes the features folder first when both folders are the same", () => {
        expect(
            locator("docs/features/{slug}/spec.md")("docs/features/a/spec.md")
        ).toEqual(delivered("a"));
    });
});
