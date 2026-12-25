import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import { DetailOverlay } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailOverlay";
import { storeDetailOpenMode } from "@/shared/lib/detailOpenPreference";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient",
    () => ({
        CardDetailClient: ({ embedded }: { embedded: { slug: string } }) => (
            <div data-testid="card-body">{embedded.slug}</div>
        ),
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailOverlayTrail",
    () => ({ DetailOverlayTrail: () => <div data-testid="trail" /> })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardColumnNav",
    () => ({ CardColumnNav: () => <div data-testid="column-nav" /> })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/[cycleId]/CycleDetailClient",
    () => ({
        CycleDetailClient: () => <div data-testid="cycle-body" />,
    })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/discoveries/[discoveryId]/DiscoveryDetailClient",
    () => ({
        DiscoveryDetailClient: () => <div data-testid="discovery-body" />,
    })
);

const FULL_PAGE_LINK = /página inteira/i;
const HREF = "/pt-br/boards/b/cards/alpha";
const overlay = {
    target: { kind: "card", slug: "alpha" } as const,
    href: HREF,
};

const draw = (state: typeof overlay | null = overlay) =>
    render(
        <DetailOverlay
            boardId="b"
            onClose={vi.fn()}
            onLeave={vi.fn()}
            overlay={state}
        />
    );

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

describe("DetailOverlay", () => {
    beforeEach(() => window.localStorage.clear());
    afterEach(cleanup);

    it("renders nothing in page mode", () => {
        draw();
        expect(screen.queryByTestId("card-body")).toBeNull();
    });

    it("renders nothing without an open detail", () => {
        storeDetailOpenMode("panel");
        draw(null);
        expect(document.querySelector("[data-slot=sheet-content]")).toBeNull();
    });

    it("opens the panel without a dimming overlay so the board stays usable", () => {
        storeDetailOpenMode("panel");
        draw();

        expect(
            document.querySelector("[data-slot=sheet-content]")
        ).not.toBeNull();
        expect(document.querySelector("[data-slot=sheet-overlay]")).toBeNull();
        expect(screen.getByTestId("card-body").textContent).toBe("alpha");
    });

    it.each(["modal", "panel"] as const)(
        "keeps the body of the %s mounted when only the search of its address changes",
        (mode) => {
            storeDetailOpenMode(mode);
            const { rerender } = draw();
            const body = screen.getByTestId("card-body");

            rerender(
                <DetailOverlay
                    boardId="b"
                    onClose={vi.fn()}
                    onLeave={vi.fn()}
                    overlay={{ ...overlay, href: `${HREF}?run=r1` }}
                />
            );

            expect(screen.getByTestId("card-body")).toBe(body);
        }
    );

    it("opens the modal as a dialog", () => {
        storeDetailOpenMode("modal");
        draw();

        expect(screen.getByRole("dialog")).not.toBeNull();
        expect(document.querySelector("[data-slot=sheet-content]")).toBeNull();
    });

    it("has no separate full page link; the mode switch is the way", () => {
        storeDetailOpenMode("modal");
        draw();

        expect(screen.queryByRole("link", { name: FULL_PAGE_LINK })).toBeNull();
    });

    it.each(["modal", "panel"] as const)(
        "opens the %s with no tooltip and the focus out of the mode switch",
        (mode) => {
            storeDetailOpenMode(mode);
            draw();

            expect(screen.queryByRole("tooltip")).toBeNull();
            const focused = document.activeElement as HTMLElement | null;
            expect(focused?.closest("[role=group]")).toBeNull();
            expect(focused?.getAttribute("role")).toBe("dialog");
        }
    );

    it("picks the body that matches the kind of detail", () => {
        storeDetailOpenMode("modal");
        render(
            <DetailOverlay
                boardId="b"
                onClose={vi.fn()}
                onLeave={vi.fn()}
                overlay={{
                    target: { kind: "cycle", cycleId: "c1" },
                    href: "/pt-br/boards/b/cycles/c1",
                }}
            />
        );
        expect(screen.getByTestId("cycle-body")).not.toBeNull();
    });

    it("shows the column arrows for a card and not for a cycle", () => {
        storeDetailOpenMode("modal");
        draw();
        expect(screen.getByTestId("column-nav")).not.toBeNull();
        cleanup();

        render(
            <DetailOverlay
                boardId="b"
                onClose={vi.fn()}
                onLeave={vi.fn()}
                overlay={{
                    target: { kind: "cycle", cycleId: "c1" },
                    href: "/pt-br/boards/b/cycles/c1",
                }}
            />
        );
        expect(screen.queryByTestId("column-nav")).toBeNull();
    });

    it("replaces the history entry when the mode switch picks the full page", () => {
        storeDetailOpenMode("modal");
        const replace = vi.fn();
        vi.stubGlobal("location", { ...window.location, replace });
        draw();

        fireEvent.click(screen.getByRole("radio", { name: "Página inteira" }));

        expect(replace).toHaveBeenCalledWith(HREF);
        vi.unstubAllGlobals();
    });
});
