import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CardStageResults } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardStageResults";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const draw = (
    stageResults: NonNullable<ReturnType<typeof runCard>["stageResults"]>
) =>
    render(
        <CardStageResults
            boardsDictionary={boardsDictionary}
            card={runCard("x", { stageResults })}
            config={RUN_CONFIG}
        />
    );

afterEach(cleanup);

describe("CardStageResults", () => {
    it("lists one row per stage in the order of the columns, with the date and the raw key of a removed stage", () => {
        draw([
            {
                stageKey: "gone",
                label: "Velho",
                tone: "neutral",
                at: "2026-11-26T08:00:00.000Z",
            },
            {
                stageKey: "review",
                label: "Aprovada",
                tone: "positive",
                at: "2026-11-26T12:00:00.000Z",
            },
            {
                stageKey: "analyze",
                label: "Reprovada · 23/35",
                tone: "negative",
                at: "2026-11-26T10:00:00.000Z",
            },
        ]);

        expect(
            screen.getByRole("heading", { name: "Resultados" })
        ).toBeTruthy();
        const terms = screen
            .getAllByRole("term")
            .map((term) => term.textContent);
        expect(terms).toEqual(["Análise", "Revisando", "gone"]);
        const analyzeRow = screen.getAllByRole("definition")[0];
        expect(within(analyzeRow).getByText("Reprovada · 23/35")).toBeTruthy();
        expect(analyzeRow.querySelector("time")?.getAttribute("datetime")).toBe(
            "2026-11-26T10:00:00.000Z"
        );
    });

    it("draws nothing for a card without results", () => {
        const { container } = draw([]);

        expect(container.firstChild).toBeNull();
    });
});
