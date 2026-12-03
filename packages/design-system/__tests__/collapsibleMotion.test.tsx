import { readFileSync } from "node:fs";
import path from "node:path";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

const css = readFileSync(
    path.resolve(__dirname, "../styles/globals.css"),
    "utf8"
);
const reducedMotionBlock =
    css.split("@media (prefers-reduced-motion: reduce)")[1] ?? "";

afterEach(cleanup);

describe("CollapsibleContent motion", () => {
    it("opens with the down animation and closes with the up one, clipped while it moves", () => {
        render(
            <Collapsible>
                <CollapsibleTrigger>Abrir</CollapsibleTrigger>
                <CollapsibleContent forceMount>Conteúdo</CollapsibleContent>
            </Collapsible>
        );
        const content = screen.getByText("Conteúdo");
        expect(content.className).toContain("overflow-hidden");
        expect(content.dataset.state).toBe("closed");
        expect(content.className).toContain(
            "data-[state=closed]:animate-collapsible-up"
        );

        fireEvent.click(screen.getByRole("button", { name: "Abrir" }));

        expect(content.dataset.state).toBe("open");
        expect(content.className).toContain(
            "data-[state=open]:animate-collapsible-down"
        );
    });

    it("keeps the caller's classes", () => {
        render(
            <Collapsible defaultOpen>
                <CollapsibleContent className="pt-2">
                    Conteúdo
                </CollapsibleContent>
            </Collapsible>
        );
        expect(screen.getByText("Conteúdo").className).toContain("pt-2");
    });
});

describe("globals.css motion tokens", () => {
    it("declares the collapsible animations on the measured Radix height", () => {
        expect(css).toContain(
            "--animate-collapsible-down: collapsible-down 0.2s var(--ease-out);"
        );
        expect(css).toContain(
            "--animate-collapsible-up: collapsible-up 0.15s var(--ease-out);"
        );
        expect(css).toContain("var(--radix-collapsible-content-height)");
    });

    it("stops the switch thumb, the theme icon and the collapsible from moving under reduced motion", () => {
        expect(reducedMotionBlock).toContain('[data-slot="switch-thumb"]');
        expect(reducedMotionBlock).toContain('[data-slot="mode-toggle-icon"]');
        expect(reducedMotionBlock).toContain(
            '[data-slot="collapsible-content"]'
        );
    });

    it("drops the double-tap delay on controls", () => {
        expect(css).toContain("touch-action: manipulation;");
    });
});
