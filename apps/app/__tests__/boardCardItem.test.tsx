import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardCardItem } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const RESULT_PREFIX = /Resultado de/;

const RESULTS = [
    {
        stageKey: "analyze",
        label: "Aprovada · 30/35",
        tone: "positive" as const,
        at: "2026-11-26T10:00:00.000Z",
    },
    {
        stageKey: "review",
        label: "2 achados críticos",
        tone: "negative" as const,
        at: "2026-11-26T12:00:00.000Z",
    },
];

const draw = (card: CardDTO, position: number | null = null) =>
    render(
        <BoardCardItem
            boardsDictionary={boardsDictionary}
            card={card}
            config={RUN_CONFIG}
            draggable={false}
            href="/boards/b/cards/x"
            isDragging={false}
            menu={null}
            onDragEnd={vi.fn()}
            onDragStart={vi.fn()}
            position={position}
            requireChecks
        />
    );

afterEach(cleanup);

describe("BoardCardItem stage result", () => {
    it("shows only the newest result on a plain card in Done", () => {
        draw(
            runCard("x", {
                lane: "done",
                stageKey: null,
                stageResults: RESULTS,
            })
        );

        expect(screen.getByText("2 achados críticos")).toBeTruthy();
        expect(screen.queryByText("Aprovada · 30/35")).toBeNull();
    });

    it("shows the result next to the reason on a discarded card", () => {
        draw(
            runCard("x", {
                lane: "discarded",
                stageKey: null,
                stageResults: RESULTS,
                discard: {
                    reason: "Nota baixa",
                    stageKey: "review",
                    by: { kind: "person", userId: "u1", login: "octo" },
                    at: "2026-11-26T13:00:00.000Z",
                    pending: false,
                    recorded: null,
                },
            })
        );

        expect(screen.getByText("2 achados críticos")).toBeTruthy();
        expect(screen.getByText("Motivo: Nota baixa")).toBeTruthy();
    });

    it("shows nothing for a card without a result", () => {
        const { container } = draw(
            runCard("x", { lane: "done", stageKey: null })
        );

        expect(
            container.querySelector("[title$='achados críticos']")
        ).toBeNull();
        expect(screen.queryByText(RESULT_PREFIX)).toBeNull();
    });
});
