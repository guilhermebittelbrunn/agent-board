import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { nav, replace } = vi.hoisted(() => ({
    nav: { query: "" },
    replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ replace }),
    usePathname: () => "/boards/x/settings",
    useSearchParams: () => new URLSearchParams(nav.query),
}));

const { SectionMenuLayout } = await import(
    "@/shared/components/ui/SectionMenuLayout"
);

const items = [
    { key: "one", label: "Um", icon: null },
    { key: "two", label: "Dois", icon: null },
];

const renderLayout = () =>
    render(
        <SectionMenuLayout items={items} label="Categoria">
            {(active) => <p data-testid="active">{active}</p>}
        </SectionMenuLayout>
    );

beforeEach(() => {
    nav.query = "";
    replace.mockClear();
    globalThis.ResizeObserver ??= class {
        observe() {
            return;
        }
        unobserve() {
            return;
        }
        disconnect() {
            return;
        }
    };
});
afterEach(cleanup);

describe("SectionMenuLayout", () => {
    it("falls back to the first item when the param is missing or invalid", () => {
        nav.query = "section=nope";
        renderLayout();

        expect(screen.getByTestId("active").textContent).toBe("one");
    });

    it("renders the item named in the URL and marks it current", () => {
        nav.query = "section=two";
        renderLayout();

        expect(screen.getByTestId("active").textContent).toBe("two");
        expect(
            screen
                .getByRole("button", { name: "Dois" })
                .getAttribute("aria-current")
        ).toBe("page");
    });

    it("replaces the URL without scrolling when a category is picked", () => {
        renderLayout();
        fireEvent.click(screen.getByRole("button", { name: "Dois" }));

        expect(replace).toHaveBeenCalledWith("/boards/x/settings?section=two", {
            scroll: false,
        });
    });
});
