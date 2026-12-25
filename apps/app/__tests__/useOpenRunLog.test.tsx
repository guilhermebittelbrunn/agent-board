import { cleanup, renderHook } from "@testing-library/react";
import type { MouseEvent, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DetailOverlayContext } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/detailOverlayContext";
import { useOpenRunLog } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/useOpenRunLog";

const { route } = vi.hoisted(() => ({ route: { path: "" } }));

vi.mock("next/navigation", () => ({ usePathname: () => route.path }));
vi.mock("@repo/design-system/hooks/useMediaQuery", () => ({
    useIsMobile: () => false,
}));
vi.mock("@/shared/lib/detailOpenPreference", () => ({
    useDetailOpenMode: () => "drawer",
}));

const CARD = "/pt-br/boards/b/cards/x";
const HREF = `${CARD}?run=r1`;

const click = (path: string, overlayHref: string | null) => {
    route.path = path;
    const open = vi.fn();
    const preventDefault = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <DetailOverlayContext.Provider
            value={{
                overlay: overlayHref
                    ? {
                          target: { kind: "card", slug: "x" },
                          href: overlayHref,
                      }
                    : null,
                open,
                close: vi.fn(),
                openOverPage: vi.fn(),
            }}
        >
            {children}
        </DetailOverlayContext.Provider>
    );
    const { result } = renderHook(() => useOpenRunLog("x", HREF), { wrapper });
    result.current({ button: 0, preventDefault } as unknown as MouseEvent);
    return { open, preventDefault };
};

afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/");
});

describe("useOpenRunLog", () => {
    it("only changes the address on the card's own page", () => {
        const { open, preventDefault } = click(CARD, null);

        expect(open).not.toHaveBeenCalled();
        expect(preventDefault).toHaveBeenCalled();
        expect(window.location.search).toBe("?run=r1");
    });

    it("opens the card from the board and from an open panel", () => {
        for (const [path, overlayHref] of [
            ["/pt-br/boards/b", null],
            [CARD, CARD],
        ] as const) {
            const { open } = click(path, overlayHref);
            expect(open).toHaveBeenCalledWith(
                { kind: "card", slug: "x" },
                HREF
            );
        }
    });
});
