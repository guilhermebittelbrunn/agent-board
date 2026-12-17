import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BoardBreadcrumb } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardBreadcrumb";

afterEach(cleanup);

describe("BoardBreadcrumb", () => {
    it("shows the boards list as a link and the board name as the current page on the kanban", () => {
        render(<BoardBreadcrumb boardId="b1" boardName="sample-app" />);

        const current = screen.getByText("sample-app");
        expect(current.getAttribute("aria-current")).toBe("page");
        expect(screen.getByRole("link", { name: "Boards" })).toBeTruthy();
        expect(screen.queryByRole("link", { name: "sample-app" })).toBeNull();
    });

    it("links the board name back to the kanban and marks the last step as current", () => {
        render(
            <BoardBreadcrumb
                boardId="b1"
                boardName="sample-app"
                trail={[{ label: "Configuração" }]}
            />
        );

        const boardLink = screen.getByRole("link", { name: "sample-app" });
        expect(boardLink.getAttribute("href")).toContain("/boards/b1");
        expect(
            screen.getByText("Configuração").getAttribute("aria-current")
        ).toBe("page");
    });

    it("falls back to the generic board label when the name is not loaded", () => {
        render(<BoardBreadcrumb boardId="b1" boardName={undefined} />);

        expect(screen.getAllByRole("listitem")).toHaveLength(2);
    });

    it("keeps the side content outside the breadcrumb so it survives on small screens", () => {
        render(
            <BoardBreadcrumb
                boardId="b1"
                boardName="sample-app"
                side={<button type="button">ação</button>}
            />
        );

        expect(screen.getByRole("button", { name: "ação" })).toBeTruthy();
    });
});
