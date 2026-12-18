import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

describe("BoardCardItem cover", () => {
    const withCover = () =>
        runCard("x", {
            lane: "done",
            stageKey: null,
            coverImage: {
                eventId: "e1",
                label: null,
                url: "https://storage.example/cover.png",
            },
        });

    it("shows the cover as a picture that cannot be dragged away from the card", () => {
        draw(withCover());

        const cover = screen.getByRole("img", { hidden: true });
        expect(cover.getAttribute("alt")).toBe("Capa de Título x");
        expect(cover.getAttribute("src")).toBe(
            "https://storage.example/cover.png"
        );
        expect(cover.getAttribute("draggable")).toBe("false");
    });

    it("shows no picture on a card without a cover", () => {
        draw(runCard("x", { lane: "done", stageKey: null }));

        expect(screen.queryByRole("img")).toBeNull();
    });

    it("drops a cover whose link stopped working and keeps the title", () => {
        draw(withCover());

        fireEvent.error(screen.getByRole("img", { hidden: true }));

        expect(screen.queryByRole("img", { hidden: true })).toBeNull();
        expect(screen.getByText("Título x")).toBeTruthy();
    });

    it("links the cover to the card like the title, outside the tab order", () => {
        draw(withCover());

        const coverLink = screen
            .getByRole("img", { hidden: true })
            .closest("a");
        const titleLink = screen.getByRole("link", { name: "Título x" });
        expect(coverLink?.getAttribute("href")).toBe(
            titleLink.getAttribute("href")
        );
        expect(coverLink?.getAttribute("tabindex")).toBe("-1");
        expect(coverLink?.getAttribute("draggable")).toBe("false");
    });
});

describe("BoardCardItem base checks", () => {
    const failure = {
        app: "github-actions",
        name: "GitHub Actions",
        conclusion: "failure",
        url: "https://github.com/acme/app/commit/m1/checks?check_suite_id=9",
        at: "2026-12-16T10:04:12.000Z",
    };
    const merged = { state: "merged", baseCheckFailure: failure } as never;

    it("flags a card in Done whose base CI failed after the merge", () => {
        draw(
            runCard("x", {
                lane: "done",
                stageKey: null,
                pullRequest: merged,
            })
        );

        expect(
            screen.getByText(boardsDictionary.board.card.baseChecksFailed)
        ).toBeTruthy();
    });

    it("shows no flag on a card in Done without a failure", () => {
        draw(runCard("x", { lane: "done", stageKey: null }));

        expect(
            screen.queryByText(boardsDictionary.board.card.baseChecksFailed)
        ).toBeNull();
    });
});
