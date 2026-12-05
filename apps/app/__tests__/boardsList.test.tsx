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
                },
            ],
            isLoading: false,
            error: null,
        }),
    })
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCard",
    () => ({ BoardCard: () => null })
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

afterEach(cleanup);

describe("BoardsListClient", () => {
    it("offers New board as a link to the create page", () => {
        render(<BoardsListClient />);

        const newBoard = screen.getByRole("link", { name: listCopy.newBoard });
        expect(newBoard.getAttribute("href")).toBe("/pt-br/boards/new");
        expect(
            screen.queryByRole("button", { name: listCopy.newBoard })
        ).toBeNull();
    });
});
