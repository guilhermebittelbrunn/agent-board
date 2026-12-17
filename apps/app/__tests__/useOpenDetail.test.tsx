import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DetailOverlayContext } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/detailOverlayContext";
import { useOpenDetail } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/useOpenDetail";
import { storeDetailOpenMode } from "@/shared/lib/detailOpenPreference";

const { isMobileMock } = vi.hoisted(() => ({ isMobileMock: vi.fn() }));

vi.mock("@repo/design-system/hooks/useMediaQuery", () => ({
    useIsMobile: () => isMobileMock(),
}));

const open = vi.fn();
const target = { kind: "card", slug: "alpha" } as const;

function Probe() {
    const { onDetailClick } = useOpenDetail();
    return (
        <a href="/x" onClick={onDetailClick(target, "/x")}>
            link
        </a>
    );
}

const renderProbe = () =>
    render(
        <DetailOverlayContext.Provider
            value={{
                overlay: null,
                open,
                close: vi.fn(),
                openOverPage: vi.fn(),
            }}
        >
            <Probe />
        </DetailOverlayContext.Provider>
    );

describe("useOpenDetail", () => {
    beforeEach(() => {
        window.localStorage.clear();
        open.mockClear();
        isMobileMock.mockReturnValue(false);
    });
    afterEach(cleanup);

    it("lets the link navigate in page mode", () => {
        renderProbe();
        const notPrevented = fireEvent.click(screen.getByText("link"));
        expect(notPrevented).toBe(true);
        expect(open).not.toHaveBeenCalled();
    });

    it("opens the overlay in modal mode", () => {
        storeDetailOpenMode("modal");
        renderProbe();
        const notPrevented = fireEvent.click(screen.getByText("link"));
        expect(notPrevented).toBe(false);
        expect(open).toHaveBeenCalledWith(target, "/x");
    });

    it("keeps new-tab clicks as plain navigation", () => {
        storeDetailOpenMode("panel");
        renderProbe();
        const notPrevented = fireEvent.click(screen.getByText("link"), {
            ctrlKey: true,
        });
        expect(notPrevented).toBe(true);
        expect(open).not.toHaveBeenCalled();
    });

    it("lets the link navigate on a phone even with the modal saved", () => {
        storeDetailOpenMode("modal");
        isMobileMock.mockReturnValue(true);
        renderProbe();
        const notPrevented = fireEvent.click(screen.getByText("link"));
        expect(notPrevented).toBe(true);
        expect(open).not.toHaveBeenCalled();
    });
});
