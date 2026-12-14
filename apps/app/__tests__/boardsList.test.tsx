import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { boardCardMock, waitingState, boardState } = vi.hoisted(() => ({
    boardCardMock: vi.fn(),
    waitingState: {
        isLoading: false,
        error: null as unknown,
        data: [
            {
                boardId: "b",
                waitingInput: 2,
                failed: 0,
                awaitingPullRequest: 0,
            },
        ] as unknown[],
    },
    boardState: { effectiveRole: "owner" as string | null },
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoards",
    () => ({
        useListBoards: () => ({
            data: [
                {
                    id: "b",
                    name: "sample",
                    repository: { owner: "acme", name: "sample" },
                    access: { effectiveRole: boardState.effectiveRole },
                },
            ],
            isLoading: false,
            error: null,
        }),
    })
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardsWaiting",
    () => ({
        useListBoardsWaiting: () => ({
            data: waitingState.data,
            isLoading: waitingState.isLoading,
            error: waitingState.error,
        }),
    })
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCard",
    () => ({
        BoardCard: (props: unknown) => {
            boardCardMock(props);
            return null;
        },
    })
);

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
    useParams: () => ({ locale: "pt-br" }),
    usePathname: () => "/pt-br/boards",
}));

const { BoardsListClient } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/(home)/BoardsListClient"
);
const { globalTranslations } = await import(
    "@repo/internationalization/translations/global"
);

const listCopy = globalTranslations["pt-br"].apps.app.pages.common.boards.list;

afterEach(() => {
    cleanup();
    boardCardMock.mockReset();
    waitingState.isLoading = false;
    waitingState.error = null;
    waitingState.data = [
        { boardId: "b", waitingInput: 2, failed: 0, awaitingPullRequest: 0 },
    ];
    boardState.effectiveRole = "owner";
});

describe("BoardsListClient", () => {
    it("offers New board as a link to the create page", () => {
        render(<BoardsListClient />);

        const newBoard = screen.getByRole("link", { name: listCopy.newBoard });
        expect(newBoard.getAttribute("href")).toBe("/pt-br/boards/new");
        expect(
            screen.queryByRole("button", { name: listCopy.newBoard })
        ).toBeNull();
    });

    it("hands each card the counts of its own board", () => {
        render(<BoardsListClient />);

        expect(boardCardMock.mock.calls[0]?.[0]).toMatchObject({
            waiting: { boardId: "b", waitingInput: 2 },
            waitingLoading: false,
        });
    });

    it("marks the counts as loading on boards with access", () => {
        waitingState.isLoading = true;

        render(<BoardsListClient />);

        expect(boardCardMock.mock.calls[0]?.[0]).toMatchObject({
            waitingLoading: true,
        });
    });

    it("does not mark the counts as loading on a board without access", () => {
        waitingState.isLoading = true;
        boardState.effectiveRole = null;

        render(<BoardsListClient />);

        expect(boardCardMock.mock.calls[0]?.[0]).toMatchObject({
            waitingLoading: false,
        });
    });

    it("hands the card no counts when the waiting request failed", () => {
        waitingState.data = [];
        waitingState.error = new Error("boom");

        render(<BoardsListClient />);

        const props = boardCardMock.mock.calls[0]?.[0] as {
            waiting: unknown;
            waitingLoading: boolean;
        };
        expect(props.waiting).toBeUndefined();
        expect(props.waitingLoading).toBe(false);
    });
});
