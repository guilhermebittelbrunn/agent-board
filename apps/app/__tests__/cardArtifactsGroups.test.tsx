/** biome-ignore-all lint/style/noMagicNumbers: minutes of the events are the fixtures of these cases; naming each one would hide what the case proves. */
import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CardArtifacts } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts";
import {
    artifactAt,
    imageAt,
    inStage,
    reopenedAt,
    withSummary,
} from "./cardEventFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const config = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [
        { key: "analyze", column: "Análise", command: "/analyze" },
        { key: "test", column: "Testes", command: "/test" },
    ],
}).data;
if (!config) {
    throw new Error("invalid config");
}

const SHA = "3f2a9c1e7b4d5a6f8e9c0b1a2d3e4f5a6b7c8d9e";
const BEFORE_REOPEN = /^Antes da reabertura de /;
const MARKUP_SUMMARY = "Usa **negrito** e <b>tags</b>";

const draw = (events: Parameters<typeof CardArtifacts>[0]["events"]) =>
    render(
        <CardArtifacts
            boardsDictionary={boardsDictionary}
            config={config}
            events={events}
            name="app"
            owner="octo"
        />
    );

afterEach(cleanup);

describe("CardArtifacts grouped by stage", () => {
    it("titles the groups with the column names, in column order", () => {
        draw([
            inStage(artifactAt("t1", 1, "docs/t.md", SHA), "test"),
            artifactAt("a1", 2, "docs/a.md", SHA),
        ]);

        expect(
            screen
                .getAllByRole("heading", { level: 3 })
                .map((heading) => heading.textContent)
        ).toEqual(["Análise", "Testes"]);
    });

    it("shows the summary as literal text and a placeholder without one", () => {
        draw([
            withSummary(artifactAt("a1", 1, "docs/a.md", SHA), MARKUP_SUMMARY),
            artifactAt("b1", 2, "docs/b.md", SHA),
        ]);

        expect(screen.getByText(MARKUP_SUMMARY)).toBeTruthy();
        expect(document.querySelector("b")).toBeNull();
        expect(screen.getByText("Sem resumo")).toBeTruthy();
    });

    it("puts a picture in the group of its stage", () => {
        draw([
            artifactAt("a1", 1, "docs/a.md", SHA),
            imageAt("i1", 2, "Board, tema claro"),
        ]);

        const testSection = screen
            .getByRole("heading", { name: "Testes" })
            .closest("section");
        expect(
            testSection?.querySelector('button[aria-label^="Ampliar"]')
        ).not.toBeNull();
        expect(screen.queryByText("Prints")).toBeNull();
    });

    it("folds what came before the reopening, and opens it on click", () => {
        draw([
            artifactAt("old", 1, "docs/old.md", SHA),
            reopenedAt("r1", 5),
            inStage(artifactAt("new", 8, "docs/new.md", SHA), "test"),
        ]);

        const trigger = screen.getByRole("button", {
            name: BEFORE_REOPEN,
        });
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByText("old.md")).toBeNull();

        fireEvent.click(trigger);

        expect(screen.getByText("old.md")).toBeTruthy();
        expect(
            screen.getByRole("heading", { level: 4, name: "Análise" })
        ).toBeTruthy();
    });
});
