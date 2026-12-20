import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ArtifactPreviewContext } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/artifactPreviewContext";
import { CardArtifacts } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts";
import { CardEventItem } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardEventItem";
import { artifactAt, withSummary } from "./cardEventFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const config = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [{ key: "analyze", column: "Análise", command: "/analyze" }],
}).data;
if (!config) {
    throw new Error("invalid config");
}

const SHA = "3f2a9c1e7b4d5a6f8e9c0b1a2d3e4f5a6b7c8d9e";
const GITHUB_URL = `https://github.com/octo/app/blob/${SHA}/docs/plan.md`;

const open = vi.fn();

const drawList = (
    events: Parameters<typeof CardArtifacts>[0]["events"],
    withProvider = true
) =>
    render(
        <ArtifactPreviewContext.Provider value={withProvider ? { open } : null}>
            <CardArtifacts
                boardsDictionary={boardsDictionary}
                config={config}
                events={events}
                name="app"
                owner="octo"
            />
        </ArtifactPreviewContext.Provider>
    );

const drawChip = (path: string, withProvider = true) =>
    render(
        <ArtifactPreviewContext.Provider value={withProvider ? { open } : null}>
            <ul>
                <CardEventItem
                    actions={{
                        onEditComment: vi.fn(),
                        onDeleteComment: vi.fn(),
                        canEditComments: false,
                        suggestions: {
                            canDecide: false,
                            pendingKey: null,
                            onDraft: vi.fn(),
                            onDismiss: vi.fn(),
                        },
                    }}
                    boardsDictionary={boardsDictionary}
                    event={artifactAt("p1", 0, path, SHA)}
                    links={{ owner: "octo", name: "app", ref: "main" } as never}
                    pendingEventId={null}
                />
            </ul>
        </ArtifactPreviewContext.Provider>
    );

afterEach(() => {
    cleanup();
    open.mockReset();
});

describe("CardArtifacts with a preview provider", () => {
    it("points the row to its summary for screen readers only when there is one", () => {
        drawList([
            withSummary(artifactAt("p1", 0, "docs/plan.md", SHA), "Resumo X"),
            artifactAt("p2", 1, "docs/other.md", SHA),
        ]);

        const withText = screen.getByRole("button", {
            name: "Ler docs/plan.md no board",
        });
        const describedBy = withText.getAttribute("aria-describedby");
        expect(describedBy).toBeTruthy();
        expect(
            document.getElementById(describedBy as string)?.textContent
        ).toBe("Resumo X");
        expect(
            screen
                .getByRole("button", { name: "Ler docs/other.md no board" })
                .hasAttribute("aria-describedby")
        ).toBe(false);
    });

    it("opens the preview of the event from the file row and keeps the GitHub link beside it", () => {
        drawList([artifactAt("p1", 0, "docs/plan.md", SHA)]);

        fireEvent.click(
            screen.getByRole("button", { name: "Ler docs/plan.md no board" })
        );

        expect(open).toHaveBeenCalledWith({ eventId: "p1", path: null });
        expect(
            screen
                .getByRole("link", { name: "Abrir docs/plan.md no GitHub" })
                .getAttribute("href")
        ).toBe(GITHUB_URL);
    });

    it("keeps a type without preview as a GitHub link only", () => {
        drawList([artifactAt("p1", 0, "docs/screens.zip", SHA)]);

        expect(screen.queryByRole("button")).toBeNull();
        expect(
            screen.getByRole("link", {
                name: "Abrir docs/screens.zip no GitHub",
            })
        ).toBeTruthy();
    });

    it("keeps a link outside the card detail, where there is no provider", () => {
        drawList([artifactAt("p1", 0, "docs/plan.md", SHA)], false);

        expect(screen.queryByRole("button")).toBeNull();
        expect(
            screen
                .getByRole("link", { name: "Abrir docs/plan.md no GitHub" })
                .getAttribute("href")
        ).toBe(GITHUB_URL);
    });
});

describe("CardEventItem artifact chip", () => {
    it("opens the preview of that event", () => {
        drawChip("docs/plan.md");

        fireEvent.click(
            screen.getByRole("button", { name: "Ler docs/plan.md no board" })
        );

        expect(open).toHaveBeenCalledWith({ eventId: "p1", path: null });
    });

    it("links to GitHub for a type without preview", () => {
        drawChip("docs/screens.zip");

        expect(screen.queryByRole("button")).toBeNull();
        expect(
            screen.getByRole("link", {
                name: "Abrir docs/screens.zip no GitHub",
            })
        ).toBeTruthy();
    });

    it("links to GitHub without a provider", () => {
        drawChip("docs/plan.md", false);

        expect(screen.queryByRole("button")).toBeNull();
        expect(
            screen
                .getByRole("link", { name: "Abrir docs/plan.md no GitHub" })
                .getAttribute("href")
        ).toBe(GITHUB_URL);
    });
});
