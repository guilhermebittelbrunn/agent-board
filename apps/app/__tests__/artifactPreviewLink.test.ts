import { describe, expect, it } from "vitest";
import {
    artifactPreviewUrl,
    artifactTargetFromSearch,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/artifactPreviewLink";

describe("artifactTargetFromSearch", () => {
    it("reads the event and the followed path", () => {
        const params = new URLSearchParams("artifact=p1&path=specs/a.md");

        expect(artifactTargetFromSearch(params)).toEqual({
            eventId: "p1",
            path: "specs/a.md",
        });
    });

    it("leaves the path null when the address has none", () => {
        expect(
            artifactTargetFromSearch(new URLSearchParams("artifact=p1"))
        ).toEqual({ eventId: "p1", path: null });
    });

    it.each(["", "path=a.md", "artifact="])(
        "asks for no preview with %j",
        (search) => {
            expect(
                artifactTargetFromSearch(new URLSearchParams(search))
            ).toBeNull();
        }
    );

    it("asks for no preview without search params", () => {
        expect(artifactTargetFromSearch(null)).toBeNull();
    });
});

describe("artifactPreviewUrl", () => {
    it("adds the artifact and keeps the rest of the card address", () => {
        expect(
            artifactPreviewUrl("https://x.test/pt-br/boards/b/cards/c?tab=a", {
                eventId: "p1",
                path: null,
            })
        ).toBe("https://x.test/pt-br/boards/b/cards/c?tab=a&artifact=p1");
    });

    it("encodes the followed path", () => {
        const url = new URL(
            artifactPreviewUrl("https://x.test/c", {
                eventId: "p1",
                path: "docs/a b.md",
            })
        );

        expect(url.searchParams.get("path")).toBe("docs/a b.md");
    });
});
