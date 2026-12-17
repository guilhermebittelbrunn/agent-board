import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

const { BoardWaitingCounts } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardWaitingCounts"
);
const { globalTranslations } = await import(
    "@repo/internationalization/translations/global"
);

const boardsDictionary = globalTranslations["pt-br"].apps.app.pages.common
    .boards as never;
const WAITING_TEXT = /aguardando você/;
const COLUMN = "Aguardando PR";
const counts = (overrides = {}) => ({
    boardId: "b1",
    waitingInput: 0,
    failed: 0,
    awaitingPullRequest: 0,
    ...overrides,
});
const renderCounts = (
    props: Partial<Parameters<typeof BoardWaitingCounts>[0]>
) =>
    render(
        <BoardWaitingCounts
            boardsDictionary={boardsDictionary}
            loading={false}
            pullRequestColumn={COLUMN}
            waiting={counts()}
            {...props}
        />
    );

afterEach(cleanup);

describe("BoardWaitingCounts", () => {
    it("renders nothing when every count is zero or the board is absent", () => {
        const zero = renderCounts({});
        expect(zero.container.innerHTML).toBe("");
        zero.unmount();

        const absent = renderCounts({ waiting: undefined });
        expect(absent.container.innerHTML).toBe("");
    });

    it("shows a skeleton while loading", () => {
        const { container } = renderCounts({ loading: true });

        expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
        expect(screen.queryByText(WAITING_TEXT)).toBeNull();
    });

    it("shows the visible text and the singular screen reader text", () => {
        renderCounts({
            waiting: counts({
                waitingInput: 1,
                failed: 1,
                awaitingPullRequest: 1,
            }),
        });

        expect(screen.getByText("1 aguardando você")).toBeTruthy();
        expect(screen.getByText("1 card esperando resposta")).toBeTruthy();
        expect(screen.getByText("1 card com falha")).toBeTruthy();
        expect(screen.getByText("1 card em Aguardando PR")).toBeTruthy();
    });

    it("uses the plural screen reader text and hides zero buckets", () => {
        renderCounts({ waiting: counts({ failed: 3 }) });

        expect(screen.getByText("3 cards com falha").className).toContain(
            "sr-only"
        );
        expect(screen.queryByText(WAITING_TEXT)).toBeNull();
    });

    it("takes the pull request column name from the board", () => {
        renderCounts({
            pullRequestColumn: "Em revisão",
            waiting: counts({ awaitingPullRequest: 2 }),
        });

        expect(screen.getByText("2 em Em revisão")).toBeTruthy();
        expect(screen.getByText("2 cards em Em revisão")).toBeTruthy();
    });

    it("drops the pull request badge on a board without that stage", () => {
        const { container } = renderCounts({
            pullRequestColumn: null,
            waiting: counts({ awaitingPullRequest: 2 }),
        });

        expect(container.innerHTML).toBe("");
    });
});
