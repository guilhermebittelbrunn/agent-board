import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ArtifactContent } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ArtifactContent";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

afterEach(cleanup);

describe("ArtifactContent html", () => {
    it("draws the page in a frame with no permissions and the content as srcdoc", () => {
        const html = "<h1>Home</h1><script>alert(1)</script>";
        render(
            <ArtifactContent
                boardsDictionary={boardsDictionary}
                content={html}
                kind="html"
                links={{
                    owner: "octo",
                    name: "app",
                    ref: "main",
                    documentPath: "screens/home.html",
                }}
                onOpenRepoFile={vi.fn()}
            />
        );

        const frame = screen.getByTitle("Prévia de screens/home.html");
        expect(frame.tagName).toBe("IFRAME");
        expect(frame.getAttribute("sandbox")).toBe("");
        expect(frame.getAttribute("srcdoc")).toBe(html);
        expect(document.querySelector("script")).toBeNull();
    });
});
