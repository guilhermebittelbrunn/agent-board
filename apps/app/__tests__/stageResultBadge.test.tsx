import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StageResultBadge } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/StageResultBadge";
import { RUN_CONFIG } from "./runCardFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const draw = (
    label: string,
    tone: "positive" | "caution" | "negative" | "neutral",
    stageKey = "analyze"
) =>
    render(
        <StageResultBadge
            boardsDictionary={boardsDictionary}
            config={RUN_CONFIG}
            result={{ stageKey, label, tone, at: "2026-11-26T10:00:00.000Z" }}
        />
    );

afterEach(cleanup);

describe("StageResultBadge", () => {
    it.each([
        ["positive", "bg-success"],
        ["caution", "bg-warning"],
        ["negative", "bg-destructive"],
        ["neutral", "bg-muted"],
    ] as const)("colors a %s result with the %s token", (tone, token) => {
        const { container } = draw("Reprovada · 23/35", tone);

        expect(
            (container.firstElementChild as HTMLElement).className
        ).toContain(token);
    });

    it("names the stage in the title and for screen readers, and shows only the label", () => {
        const { container } = draw("Reprovada · 23/35", "negative");

        const badge = container.firstElementChild as HTMLElement;
        expect(badge.getAttribute("title")).toBe("Análise: Reprovada · 23/35");
        expect(badge.textContent).toBe(
            "Resultado de Análise:Reprovada · 23/35"
        );
        expect(badge.querySelector(".sr-only")?.textContent).toBe(
            "Resultado de Análise:"
        );
    });

    it("falls back to the raw stage key for a stage gone from board.yml", () => {
        const { container } = draw("Ok", "neutral", "old-stage");

        expect(
            (container.firstElementChild as HTMLElement).getAttribute("title")
        ).toBe("old-stage: Ok");
    });

    it("writes a label with markup as plain text", () => {
        const { container } = draw("<b>forte</b> **x**", "neutral");

        expect(screen.getByText("<b>forte</b> **x**")).toBeTruthy();
        expect(container.querySelector("b")).toBeNull();
    });
});
