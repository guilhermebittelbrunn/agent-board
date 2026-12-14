import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoards",
    () => ({
        useListBoards: () => ({
            data: [
                {
                    id: "b",
                    name: "sample",
                    repository: { owner: "acme", name: "sample" },
                    access: { effectiveRole: "owner" },
                },
            ],
            isLoading: false,
            error: null,
        }),
    })
);

const { boardCardMock, waitingState } = vi.hoisted(() => ({
    boardCardMock: vi.fn(),
    waitingState: { isLoading: false },
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardsWaiting",
    () => ({
        useListBoardsWaiting: () => ({
            data: [
                {
                    boardId: "b",
                    waitingInput: 2,
                    failed: 0,
                    awaitingPullRequest: 0,
                },
            ],
            isLoading: waitingState.isLoading,
            error: null,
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
});
