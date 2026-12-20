import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/providers/DisplayTimeZoneProvider", () => ({
    useDisplayTimeZone: () => "UTC",
}));

const { CycleForecast } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleForecast"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const NOW = new Date("2026-12-20T12:00:00.000Z");

const FORECAST_LINE = /^Previsão de término:/;
const SAME_DAY_RANGE = /entre 13:00 e 14:30$/;
const CROSS_DAY_RANGE = /entre 20:00 e .*21.*2026/;
const ABOUT_ONE_PM = /por volta de 13:00$/;
const RANGE_WORD = /entre/;
const ASSUMPTION = /uma tarefa depois da outra/;

function renderForecast(fromIso: string, toIso: string) {
    render(
        <CycleForecast
            boardsDictionary={boardsDictionary}
            forecast={{ fromIso, toIso }}
            now={NOW}
        />
    );
}

describe("CycleForecast", () => {
    afterEach(cleanup);

    it("shows only the time when both ends fall on the same day", () => {
        renderForecast("2026-12-20T13:00:00.000Z", "2026-12-20T14:30:00.000Z");
        expect(screen.getByText(FORECAST_LINE).textContent).toMatch(
            SAME_DAY_RANGE
        );
    });

    it("shows the date when the end falls on another day", () => {
        renderForecast("2026-12-20T20:00:00.000Z", "2026-12-21T02:00:00.000Z");
        expect(screen.getByText(FORECAST_LINE).textContent).toMatch(
            CROSS_DAY_RANGE
        );
    });

    it("collapses a window shorter than a minute to 'por volta de'", () => {
        renderForecast("2026-12-20T13:00:05.000Z", "2026-12-20T13:00:40.000Z");
        expect(screen.getByText(ABOUT_ONE_PM)).toBeDefined();
        expect(screen.queryByText(RANGE_WORD)).toBeNull();
    });

    it("explains the assumption behind the estimate", () => {
        renderForecast("2026-12-20T13:00:00.000Z", "2026-12-20T14:00:00.000Z");
        expect(screen.getByText(ASSUMPTION)).toBeDefined();
    });
});
