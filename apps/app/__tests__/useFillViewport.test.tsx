import { cleanup, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useFillViewport } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/useFillViewport";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function Probe() {
    const ref = useRef<HTMLDivElement>(null);
    useFillViewport(ref);
    return <div data-testid="probe" ref={ref} />;
}

const ELEMENT_TOP = 120;
const SCROLLED = 30;
const RESIZED_TOP = 240;

describe("useFillViewport", () => {
    it("publishes the distance from the top of the page as --board-top", () => {
        vi.spyOn(
            HTMLElement.prototype,
            "getBoundingClientRect"
        ).mockReturnValue({ top: ELEMENT_TOP } as DOMRect);
        vi.stubGlobal("scrollY", SCROLLED);

        const { getByTestId } = render(<Probe />);

        expect(getByTestId("probe").style.getPropertyValue("--board-top")).toBe(
            "150px"
        );
    });

    it("measures again when the window is resized", () => {
        const rect = vi
            .spyOn(HTMLElement.prototype, "getBoundingClientRect")
            .mockReturnValue({ top: ELEMENT_TOP } as DOMRect);
        vi.stubGlobal("scrollY", 0);
        const { getByTestId } = render(<Probe />);

        rect.mockReturnValue({ top: RESIZED_TOP } as DOMRect);
        window.dispatchEvent(new Event("resize"));

        expect(getByTestId("probe").style.getPropertyValue("--board-top")).toBe(
            "240px"
        );
    });

    it("stops listening to resize after unmount", () => {
        const remove = vi.spyOn(window, "removeEventListener");
        const { unmount } = render(<Probe />);

        unmount();

        expect(remove).toHaveBeenCalledWith("resize", expect.any(Function));
    });
});
