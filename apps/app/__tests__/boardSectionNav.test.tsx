import { globalTranslations } from "@repo/internationalization/translations/global";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BoardSectionNav } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav";
import { Header } from "@/shared/components/ui/Header";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const SECTION_COUNT = 6;

afterEach(cleanup);

describe("BoardSectionNav", () => {
    it("links every section of the board and marks the active one", () => {
        render(
            <BoardSectionNav
                active="cycles"
                boardId="board-1"
                boardsDictionary={boardsDictionary}
            />
        );

        const links = screen.getAllByRole("link");
        expect(links).toHaveLength(SECTION_COUNT);
        for (const link of links) {
            expect(link.getAttribute("href")).toContain("board-1");
        }
        const current = links.filter(
            (link) => link.getAttribute("aria-current") === "page"
        );
        expect(current.map((link) => link.textContent)).toEqual([
            boardsDictionary.nav.cycles,
        ]);
    });

    it("offers a compact menu trigger named after the active section", () => {
        render(
            <BoardSectionNav
                active="members"
                boardId="board-1"
                boardsDictionary={boardsDictionary}
            />
        );

        const trigger = screen.getByRole("button", {
            name: boardsDictionary.nav.menuLabel,
        });
        expect(trigger.textContent).toContain(boardsDictionary.nav.members);
    });
});

describe("BoardSectionNav compact menu", () => {
    it("lists every section as a link with the active one marked", () => {
        render(
            <BoardSectionNav
                active="members"
                boardId="board-1"
                boardsDictionary={boardsDictionary}
            />
        );

        fireEvent.pointerDown(
            screen.getByRole("button", {
                name: boardsDictionary.nav.menuLabel,
            }),
            { button: 0, ctrlKey: false }
        );

        const items = screen.getAllByRole("menuitem");
        expect(items).toHaveLength(SECTION_COUNT);
        const members = items.find(
            (item) => item.textContent === boardsDictionary.nav.members
        );
        expect(members?.getAttribute("href")).toContain("board-1/members");
        expect(
            items.filter((item) => item.getAttribute("aria-current") === "page")
        ).toHaveLength(1);
    });
});

describe("BoardSectionNav activity tab", () => {
    it("hides the Activity tab from who may not read it", () => {
        render(
            <BoardSectionNav
                active="board"
                board={{ access: { effectiveRole: "viewer" } } as never}
                boardId="board-1"
                boardsDictionary={boardsDictionary}
            />
        );

        expect(screen.queryByText(boardsDictionary.nav.activity)).toBeNull();
        expect(screen.getAllByRole("link")).toHaveLength(SECTION_COUNT);
    });

    it("shows the Activity tab with its link to who may read it", () => {
        render(
            <BoardSectionNav
                active="activity"
                board={{ access: { effectiveRole: "owner" } } as never}
                boardId="board-1"
                boardsDictionary={boardsDictionary}
            />
        );

        const tab = screen
            .getAllByRole("link")
            .find((link) => link.textContent === boardsDictionary.nav.activity);
        expect(tab?.getAttribute("href")).toContain("board-1/activity");
        expect(tab?.getAttribute("aria-current")).toBe("page");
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
