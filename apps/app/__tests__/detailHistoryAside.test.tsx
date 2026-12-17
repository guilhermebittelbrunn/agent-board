import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DetailHistoryAside } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailHistoryAside";
import { readDetailHistoryCollapsed } from "@/shared/lib/detailHistoryPreference";

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

const renderAside = () =>
    render(
        <DetailHistoryAside>
            <p>Linha do tempo</p>
        </DetailHistoryAside>
    );

describe("DetailHistoryAside", () => {
    it("starts expanded with the toggle announcing it", () => {
        renderAside();

        const toggle = screen.getByRole("button", {
            name: "Recolher histórico",
        });
        expect(toggle.getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByText("Linha do tempo")).not.toBeNull();
    });

    it("folds into the rail and stores the preference", () => {
        renderAside();

        fireEvent.click(
            screen.getByRole("button", { name: "Recolher histórico" })
        );

        const toggle = screen.getByRole("button", {
            name: "Mostrar histórico",
        });
        expect(toggle.getAttribute("aria-expanded")).toBe("false");
        expect(readDetailHistoryCollapsed()).toBe(true);
    });

    it("keeps the toggle pointing at the content it controls", () => {
        renderAside();

        const toggle = screen.getByRole("button", {
            name: "Recolher histórico",
        });
        const contentId = toggle.getAttribute("aria-controls");

        expect(contentId).not.toBeNull();
        expect(document.getElementById(contentId as string)?.textContent).toBe(
            "Linha do tempo"
        );
    });

    it("starts folded when the stored preference says so", () => {
        window.localStorage.setItem(
            "agent-board:detail-history-collapsed",
            "1"
        );
        renderAside();

        expect(
            screen
                .getByRole("button", { name: "Mostrar histórico" })
                .getAttribute("aria-expanded")
        ).toBe("false");
    });
});
