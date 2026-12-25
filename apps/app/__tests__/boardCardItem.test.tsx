import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardCardItem } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDispatchPause",
    () => ({ useBoardDispatchPause: () => null })
);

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

describe("BoardCardItem live activity", () => {
    const AT = "2026-12-19T14:00:00.000Z";
    const NOW = "2026-12-19T14:02:10.000Z";
    const running = (liveActivity: Partial<CardDTO["liveActivity"]> = {}) =>
        runCard("x", {
            state: "running",
            activeRunId: "r1",
            liveActivity: {
                cardId: "b__x",
                runId: "r1",
                name: "Bash",
                detail: "pnpm --filter api test",
                subagent: false,
                at: AT,
                ...liveActivity,
            },
        });

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(NOW));
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("shows the tool, its snippet and the time since, named for a screen reader", () => {
        const { container } = draw(running());

        expect(screen.getByText("Última ação:")).toBeTruthy();
        expect(screen.getByText("Bash")).toBeTruthy();
        expect(container.textContent).toContain("pnpm --filter api test");
        expect(screen.getByText("há 2 min")).toBeTruthy();
        expect(
            container.querySelector("[title='Bash pnpm --filter api test']")
        ).not.toBeNull();
    });

    it("marks an action of a subagent", () => {
        const { container } = draw(running({ subagent: true }));

        expect(container.textContent).toContain("subagente · Bash");
    });

    it("shows nothing without an action or when it belongs to another run", () => {
        draw(runCard("x", { state: "running", activeRunId: "r1" }));
        expect(screen.queryByText("Última ação:")).toBeNull();
        cleanup();

        draw(running({ runId: "other" }));
        expect(screen.queryByText("Última ação:")).toBeNull();
    });
});

describe("BoardCardItem pull request review", () => {
    const reviewed = (
        reviewsSummary: "approved" | "changes_requested" | "commented" | null,
        state: "open" | "closed" = "open",
        lane: "stage" | "done" = "stage"
    ) =>
        runCard("x", {
            lane,
            stageKey: lane === "stage" ? "develop" : null,
            pullRequest: {
                number: 12,
                state,
                reviewsSummary,
                checksSummary: "failure",
                mergeability: "clean",
                checks: [],
                previews: [],
            } as unknown as CardDTO["pullRequest"],
        });
    const { review } = boardsDictionary.board.card.pullRequest;

    it.each(["approved", "changes_requested"] as const)(
        "names the %s result for a screen reader too",
        (summary) => {
            draw(reviewed(summary));

            const badge = screen.getByTitle(
                `${review.prefix} ${review[summary]}`
            );
            expect(badge.textContent).toBe(
                `${review.prefix} ${review[summary]}`
            );
        }
    );

    it.each([
        ["only comments", reviewed("commented")],
        ["no review", reviewed(null)],
        ["a closed pull request", reviewed("approved", "closed")],
        ["a card out of the stages", reviewed("approved", "open", "done")],
    ])("shows nothing with %s", (_name, card) => {
        const { container } = draw(card);

        expect(container.querySelector("[data-review]")).toBeNull();
    });
});

describe("BoardCardItem reverted delivery", () => {
    const failure = { name: "CI", url: "https://ci.example", sha: "a", at: "" };
    const reverted = (state: "open" | "merged") =>
        runCard("x", {
            lane: "done",
            stageKey: null,
            pullRequest: {
                number: 12,
                state: "merged",
                baseCheckFailure: failure,
            } as never,
            deliveryRevert: {
                deliveryNumber: 12,
                requestedAt: "2026-12-24T12:00:00.000Z",
                pullRequest: { state },
                error: null,
            } as never,
        });

    it("replaces the broken base badge once the revert is merged", () => {
        draw(reverted("merged"));

        expect(
            screen.getByText(boardsDictionary.board.card.reverted)
        ).toBeTruthy();
        expect(
            screen.queryByText(boardsDictionary.board.card.baseChecksFailed)
        ).toBeNull();
    });

    it("keeps the broken base badge while the revert is only open", () => {
        draw(reverted("open"));

        expect(
            screen.queryByText(boardsDictionary.board.card.reverted)
        ).toBeNull();
        expect(
            screen.getByText(boardsDictionary.board.card.baseChecksFailed)
        ).toBeTruthy();
    });
});
