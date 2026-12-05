import { cleanup, render, waitFor } from "@testing-library/react";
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
const MUTATION_SETTLE_MS = 20;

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

    it("observes the elements stacked above the board and measures again when one resizes", () => {
        const observed: Element[] = [];
        const callbacks: Array<() => void> = [];
        vi.stubGlobal(
            "ResizeObserver",
            class {
                constructor(callback: () => void) {
                    callbacks.push(callback);
                }
                observe(target: Element) {
                    observed.push(target);
                }
                disconnect() {
                    // Nothing to release.
                }
            }
        );
        const rect = vi
            .spyOn(HTMLElement.prototype, "getBoundingClientRect")
            .mockReturnValue({ top: ELEMENT_TOP } as DOMRect);
        vi.stubGlobal("scrollY", 0);
        const banner = document.createElement("div");
        document.body.append(banner);

        const { getByTestId } = render(<Probe />);

        expect(observed).toContain(document.body);
        expect(observed).toContain(banner);

        rect.mockReturnValue({ top: RESIZED_TOP } as DOMRect);
        for (const callback of callbacks) {
            callback();
        }

        expect(getByTestId("probe").style.getPropertyValue("--board-top")).toBe(
            "240px"
        );
        banner.remove();
    });

    it("measures again when an element enters the page above the board", async () => {
        const rect = vi
            .spyOn(HTMLElement.prototype, "getBoundingClientRect")
            .mockReturnValue({ top: ELEMENT_TOP } as DOMRect);
        vi.stubGlobal("scrollY", 0);
        const { getByTestId } = render(<Probe />);

        rect.mockReturnValue({ top: RESIZED_TOP } as DOMRect);
        const notice = document.createElement("div");
        document.body.prepend(notice);

        await waitFor(() =>
            expect(
                getByTestId("probe").style.getPropertyValue("--board-top")
            ).toBe("240px")
        );
        notice.remove();
    });

    it("stops watching the page after unmount", async () => {
        const rect = vi
            .spyOn(HTMLElement.prototype, "getBoundingClientRect")
            .mockReturnValue({ top: ELEMENT_TOP } as DOMRect);
        vi.stubGlobal("scrollY", 0);
        const { getByTestId, unmount } = render(<Probe />);
        const probe = getByTestId("probe");
        unmount();

        rect.mockReturnValue({ top: RESIZED_TOP } as DOMRect);
        const notice = document.createElement("div");
        document.body.append(notice);
        await new Promise((resolve) => setTimeout(resolve, MUTATION_SETTLE_MS));

        expect(probe.style.getPropertyValue("--board-top")).toBe("120px");
        notice.remove();
    });
});
