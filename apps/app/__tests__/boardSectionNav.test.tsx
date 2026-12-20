import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { pathnameMock } = vi.hoisted(() => ({ pathnameMock: vi.fn() }));

vi.mock("next/navigation", () => ({
    usePathname: () => pathnameMock(),
}));

const { BoardSectionNav, boardSectionOf } = await import(
    "@/shared/components/ui/BoardSectionNav"
);
const { Header } = await import("@/shared/components/ui/Header");

const navCopy = globalTranslations["pt-br"].apps.app.pages.common.boards.nav;
const SECTION_COUNT = 4;

afterEach(cleanup);

describe("boardSectionOf", () => {
    it.each([
        ["/pt-br/boards/b1", "board"],
        ["/pt-br/boards/b1/cards/login", "board"],
        ["/pt-br/boards/b1/cycles", "cycles"],
        ["/pt-br/boards/b1/cycles/new", "cycles"],
        ["/pt-br/boards/b1/discoveries/d1", "discoveries"],
        ["/pt-br/boards/b1/metrics", "metrics"],
        ["/pt-br/boards/b1/settings", null],
        ["/pt-br/boards/b1/credentials", null],
    ])("reads %s as %s", (pathname, section) => {
        expect(boardSectionOf(pathname)).toBe(section);
    });
});

describe("BoardSectionNav", () => {
    it("links the four sections of the board and marks the one in the path", () => {
        pathnameMock.mockReturnValue("/pt-br/boards/board-1/cycles");
        render(<BoardSectionNav boardId="board-1" />);

        const links = screen.getAllByRole("link");
        expect(links).toHaveLength(SECTION_COUNT);
        for (const link of links) {
            expect(link.getAttribute("href")).toContain("board-1");
        }
        const current = links.filter(
            (link) => link.getAttribute("aria-current") === "page"
        );
        expect(current.map((link) => link.textContent)).toEqual([
            navCopy.cycles,
        ]);
    });

    it("names every icon-only link in the vertical layout and keeps the current one marked", () => {
        pathnameMock.mockReturnValue("/pt-br/boards/board-1/metrics");
        render(<BoardSectionNav boardId="board-1" orientation="vertical" />);

        for (const label of [
            navCopy.board,
            navCopy.cycles,
            navCopy.discoveries,
            navCopy.metrics,
        ]) {
            expect(screen.getByRole("link", { name: label })).toBeTruthy();
        }
        expect(
            screen
                .getByRole("link", { name: navCopy.metrics })
                .getAttribute("aria-current")
        ).toBe("page");
    });

    it("lists neither Settings nor My credentials, and marks no section inside the settings", () => {
        pathnameMock.mockReturnValue("/pt-br/boards/board-1/settings");
        render(<BoardSectionNav boardId="board-1" />);

        expect(screen.queryByText("Configuração")).toBeNull();
        expect(screen.queryByText("Minhas credenciais")).toBeNull();
        expect(
            screen
                .getAllByRole("link")
                .filter((link) => link.getAttribute("aria-current") === "page")
        ).toEqual([]);
    });

    it("no longer lists Members or Activity", () => {
        pathnameMock.mockReturnValue("/pt-br/boards/board-1");
        render(<BoardSectionNav boardId="board-1" />);

        expect(screen.queryByText("Membros")).toBeNull();
        expect(screen.queryByText("Atividade")).toBeNull();
    });
});

describe("Header", () => {
    it("renders the center slot between the breadcrumb and the side element", () => {
        render(
            <Header
                center={<span>center-slot</span>}
                page="Page"
                sideElement={<span>side-slot</span>}
            />
        );

        const header = screen.getByRole("banner");
        expect(header.className).toContain("grid");
        expect(screen.getByText("center-slot")).toBeTruthy();
        expect(screen.getByText("side-slot")).toBeTruthy();
    });

    it("keeps the flex layout without a center slot", () => {
        render(<Header page="Page" />);

        expect(screen.getByRole("banner").className).not.toContain("grid");
    });
});
