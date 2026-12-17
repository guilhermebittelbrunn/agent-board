import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SettingsHelp } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SettingsHelp";

beforeAll(() => {
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe = vi.fn();
            unobserve = vi.fn();
            disconnect = vi.fn();
        }
    );
});
afterEach(cleanup);

describe("SettingsHelp", () => {
    it("shows the short sentence and an icon button for the full text", () => {
        render(
            <SettingsHelp summary="Resumo curto">Texto completo</SettingsHelp>
        );

        expect(screen.getByText("Resumo curto")).not.toBeNull();
        const button = screen.getByRole("button", {
            name: "Mais sobre esta seção",
        });
        expect(button.getAttribute("type")).toBe("button");
        expect(screen.queryByText("Texto completo")).toBeNull();
    });

    it("opens the full text when the button gets keyboard focus", async () => {
        render(
            <SettingsHelp summary="Resumo curto">Texto completo</SettingsHelp>
        );

        fireEvent.focus(
            screen.getByRole("button", { name: "Mais sobre esta seção" })
        );

        expect(
            (await screen.findAllByText("Texto completo")).length
        ).toBeGreaterThan(0);
    });
});
