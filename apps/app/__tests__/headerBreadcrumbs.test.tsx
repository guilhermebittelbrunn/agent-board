import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Header } from "@/shared/components/ui/Header";

afterEach(cleanup);

const breadcrumbs = [
    { label: "Boards", href: "/pt-br/boards" },
    { label: "sample-app", href: "/pt-br/boards/b1" },
];

describe("Header", () => {
    it("draws the whole trail at every width, with no back link", () => {
        render(<Header breadcrumbs={breadcrumbs} page="Login" />);

        expect(
            screen.getAllByRole("link").map((link) => link.getAttribute("href"))
        ).toEqual(["/pt-br/boards", "/pt-br/boards/b1"]);
        for (const item of screen.getAllByRole("listitem")) {
            expect(item.className).not.toContain("hidden");
        }
        expect(screen.getByText("Login").getAttribute("aria-current")).toBe(
            "page"
        );
    });

    it("shows only the current page without ancestors", () => {
        render(<Header page="Boards" />);

        expect(screen.queryByRole("link")).toBeNull();
        expect(screen.getByText("Boards").getAttribute("aria-current")).toBe(
            "page"
        );
    });
});
