import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CardArtifacts } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts";
import { artifactAt, expiredImageAt, imageAt } from "./cardEventFixtures";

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

const draw = (events: Parameters<typeof CardArtifacts>[0]["events"]) =>
    render(
        <CardArtifacts
            boardsDictionary={boardsDictionary}
            config={config}
            events={events}
            name="sample-app"
            owner="agent-board-demo"
        />
    );

afterEach(cleanup);

describe("CardArtifacts with pictures", () => {
    it("shows a thumbnail per picture, named by its label or by the stage", () => {
        draw([
            imageAt("i1", 0, "Board, tema claro"),
            imageAt("i2", 1, null),
            artifactAt("p1", 2, "docs/plan.md", SHA),
        ]);

        expect(
            screen.getByRole("button", { name: "Ampliar Board, tema claro" })
        ).toBeTruthy();
        expect(
            screen.getByRole("button", {
                name: "Ampliar Print da etapa Testes",
            })
        ).toBeTruthy();
        expect(
            screen.getByRole("link", { name: "Abrir docs/plan.md no GitHub" })
        ).toBeTruthy();
    });

    it("opens the picture full size in a dialog", async () => {
        draw([imageAt("i1", 0, "Board, tema escuro")]);

        fireEvent.click(
            screen.getByRole("button", { name: "Ampliar Board, tema escuro" })
        );

        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByText("Board, tema escuro")).toBeTruthy();
        expect(
            within(dialog)
                .getByRole("img", { name: "Board, tema escuro" })
                .getAttribute("src")
        ).toBe("https://storage.example/i1.png");
    });

    it("cannot open a picture whose link could not be signed", () => {
        draw([imageAt("i1", 0, "Lista", null)]);

        const thumbnail = screen.getByRole("button", { name: "Ampliar Lista" });
        expect(thumbnail.hasAttribute("disabled")).toBe(true);
        expect(
            within(thumbnail).getByText(
                boardsDictionary.cardDetail.artifacts.images.unavailable
            )
        ).toBeTruthy();
    });

    it("shows an expired picture as such, with no image and nothing to open", () => {
        draw([
            expiredImageAt("i1", 0, "Lista"),
            imageAt("i2", 1, "Detalhe", null),
        ]);

        const expired = screen.getByRole("button", { name: "Ampliar Lista" });
        expect(expired.hasAttribute("disabled")).toBe(true);
        expect(
            within(expired).getByText(
                boardsDictionary.cardDetail.artifacts.images.expired
            )
        ).toBeTruthy();
        expect(within(expired).queryByRole("img")).toBeNull();
        expect(
            within(
                screen.getByRole("button", { name: "Ampliar Detalhe" })
            ).getByText(
                boardsDictionary.cardDetail.artifacts.images.unavailable
            )
        ).toBeTruthy();
    });
});
