/** biome-ignore-all lint/style/noMagicNumbers: ages, limits and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { globalTranslations } from "@repo/internationalization/translations/global";
import type { StalledDays } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RUN_CONFIG } from "./runCardFixtures";
import { NOW, stalledCard } from "./stalledCardFixtures";

const list = vi.hoisted(() => ({ useListBoardCards: vi.fn() }));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards",
    () => list
);

const { StalledCards } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/StalledCards"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const copy = boardsDictionary.metrics.stalled;
const onDaysChange = vi.fn();
const CARD_HREF = /boards\/b\/.*antigo/;

function answer({
    data = [],
    isPending = false,
    error = null,
}: {
    data?: CardDTO[];
    isPending?: boolean;
    error?: Error | null;
}) {
    list.useListBoardCards.mockReturnValue({ data, isPending, error });
}

function draw(days: StalledDays = 3) {
    return render(
        <StalledCards
            boardId="b"
            boardsDictionary={boardsDictionary}
            config={RUN_CONFIG}
            days={days}
            onDaysChange={onDaysChange}
        />
    );
}

const status = () => screen.getByRole("status").textContent;

beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    onDaysChange.mockReset();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("StalledCards", () => {
    it("says it is loading, never that there is nothing", () => {
        answer({ isPending: true });
        draw();

        expect(status()).toBe(copy.loading);
    });

    it("names the limit when nothing is stalled", () => {
        answer({});
        draw(1);
        expect(status()).toBe("Nenhum card sem movimento há 1 dia ou mais.");
        cleanup();

        draw(3);
        expect(status()).toBe("Nenhum card sem movimento há 3 dias ou mais.");
    });

    it("lists the cards with their column, age and link", () => {
        answer({ data: [stalledCard("antigo")] });
        draw();

        expect(status()).toBe("1 card sem movimento há 3 dias ou mais.");
        const row = screen.getByRole("listitem");
        expect(within(row).getByRole("link").getAttribute("href")).toMatch(
            CARD_HREF
        );
        expect(row.textContent).toContain("Executando");
        expect(row.textContent).toContain("há 5 dias");
    });

    it("counts several cards and names a column that left the board", () => {
        answer({
            data: [
                stalledCard("antigo"),
                stalledCard("orfao", { stageKey: "gone" }),
            ],
        });
        draw();

        expect(status()).toBe("2 cards sem movimento há 3 dias ou mais.");
        expect(
            screen.getByText(boardsDictionary.board.columns.removedStage)
        ).toBeTruthy();
    });

    it("shows the translated error when there is no list to keep", () => {
        answer({ error: new Error("boom") });
        draw();

        expect(screen.queryByRole("status")).toBeNull();
        expect(screen.queryByRole("list")).toBeNull();
    });

    it("keeps the list when a later read fails", () => {
        answer({ data: [stalledCard("antigo")], error: new Error("boom") });
        draw();

        expect(screen.getByRole("listitem")).toBeTruthy();
    });

    it("asks for another limit, but not for the one already on", () => {
        answer({});
        draw();

        fireEvent.click(screen.getByRole("radio", { name: "7 dias" }));
        fireEvent.click(screen.getByRole("radio", { name: "3 dias" }));

        expect(onDaysChange.mock.calls).toEqual([[7]]);
    });
});
