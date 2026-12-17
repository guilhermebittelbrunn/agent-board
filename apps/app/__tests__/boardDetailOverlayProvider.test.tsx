import { act, cleanup, render, screen } from "@testing-library/react";
import { useContext } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardDetailOverlayProvider } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardDetailOverlayProvider";
import { DetailOverlayContext } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/detailOverlayContext";

const { pathnameMock, replaceMock } = vi.hoisted(() => ({
    pathnameMock: vi.fn(),
    replaceMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
    usePathname: () => pathnameMock(),
    useRouter: () => ({ replace: replaceMock }),
}));
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailOverlay",
    () => ({
        DetailOverlay: ({ overlay }: { overlay: { href: string } | null }) =>
            overlay ? <div data-testid="overlay">{overlay.href}</div> : null,
    })
);

const BOARD_PATH = "/pt-br/boards/b";
const FIRST = "/pt-br/boards/b/cards/alpha";
const SECOND = "/pt-br/boards/b/cards/beta";

let context: NonNullable<React.ContextType<typeof DetailOverlayContext>>;

function Capture() {
    const value = useContext(DetailOverlayContext);
    if (value) {
        context = value;
    }
    return null;
}

const draw = () =>
    render(
        <BoardDetailOverlayProvider boardId="b">
            <Capture />
        </BoardDetailOverlayProvider>
    );

const openCard = (slug: string, href: string) =>
    act(() => context.open({ kind: "card", slug }, href));

describe("BoardDetailOverlayProvider", () => {
    beforeEach(() => {
        window.history.replaceState(null, "", BOARD_PATH);
        replaceMock.mockClear();
        pathnameMock.mockImplementation(() => window.location.pathname);
    });
    afterEach(cleanup);

    it("pushes only the detail state, without the router's own flags", () => {
        const pushState = vi.spyOn(window.history, "pushState");
        draw();
        openCard("alpha", FIRST);

        const [state, , url] = pushState.mock.calls[0];
        expect(url).toBe(FIRST);
        expect(Object.keys(state as object)).toEqual(["boardDetail"]);
        pushState.mockRestore();
    });

    it("replaces the entry when a second detail opens over the first", () => {
        const pushState = vi.spyOn(window.history, "pushState");
        const replaceState = vi.spyOn(window.history, "replaceState");
        draw();
        openCard("alpha", FIRST);
        replaceState.mockClear();
        openCard("beta", SECOND);

        expect(pushState).toHaveBeenCalledTimes(1);
        expect(replaceState).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("overlay").textContent).toBe(SECOND);
        pushState.mockRestore();
        replaceState.mockRestore();
    });

    it("closes the overlay when history goes back to an entry without a detail", () => {
        draw();
        openCard("alpha", FIRST);
        expect(screen.queryByTestId("overlay")).not.toBeNull();

        act(() => {
            window.dispatchEvent(
                new PopStateEvent("popstate", { state: null })
            );
        });

        expect(screen.queryByTestId("overlay")).toBeNull();
    });

    it("reopens the overlay when history goes forward to a detail entry", () => {
        draw();
        window.history.replaceState(null, "", FIRST);
        act(() => {
            window.dispatchEvent(
                new PopStateEvent("popstate", {
                    state: {
                        boardDetail: {
                            target: { kind: "card", slug: "alpha" },
                            href: FIRST,
                        },
                    },
                })
            );
        });

        expect(screen.getByTestId("overlay").textContent).toBe(FIRST);
    });

    it("closes the overlay when the router moves to another page", () => {
        const view = draw();
        openCard("alpha", FIRST);
        expect(screen.queryByTestId("overlay")).not.toBeNull();

        pathnameMock.mockReturnValue("/pt-br/boards/b/members");
        view.rerender(
            <BoardDetailOverlayProvider boardId="b">
                <Capture />
            </BoardDetailOverlayProvider>
        );
        expect(screen.queryByTestId("overlay")).toBeNull();
    });

    it("keeps the overlay open while the router still reports the previous path", () => {
        pathnameMock.mockReturnValue(BOARD_PATH);
        draw();
        openCard("alpha", FIRST);

        expect(screen.queryByTestId("overlay")).not.toBeNull();
    });

    it("keeps the overlay open when the router path catches up with the detail", () => {
        pathnameMock.mockReturnValue(BOARD_PATH);
        const view = draw();
        openCard("alpha", FIRST);

        pathnameMock.mockReturnValue(FIRST);
        view.rerender(
            <BoardDetailOverlayProvider boardId="b">
                <Capture />
            </BoardDetailOverlayProvider>
        );

        expect(screen.getByTestId("overlay").textContent).toBe(FIRST);
    });

    it("shows the second detail when it replaces the first while the router path lags", () => {
        pathnameMock.mockReturnValue(BOARD_PATH);
        const view = draw();
        openCard("alpha", FIRST);
        openCard("beta", SECOND);

        pathnameMock.mockReturnValue(SECOND);
        view.rerender(
            <BoardDetailOverlayProvider boardId="b">
                <Capture />
            </BoardDetailOverlayProvider>
        );

        expect(screen.getByTestId("overlay").textContent).toBe(SECOND);
    });

    describe("openOverPage", () => {
        const reopen = () =>
            act(() =>
                context.openOverPage(
                    { kind: "card", slug: "alpha" },
                    FIRST,
                    BOARD_PATH
                )
            );

        it("goes back to the board and opens the detail once the path arrives", () => {
            const pushState = vi.spyOn(window.history, "pushState");
            window.history.replaceState(null, "", FIRST);
            pathnameMock.mockReturnValue(FIRST);
            const view = draw();

            reopen();
            expect(replaceMock).toHaveBeenCalledWith(BOARD_PATH);
            expect(screen.queryByTestId("overlay")).toBeNull();

            pathnameMock.mockReturnValue(BOARD_PATH);
            view.rerender(
                <BoardDetailOverlayProvider boardId="b">
                    <Capture />
                </BoardDetailOverlayProvider>
            );

            expect(pushState.mock.calls[0]?.[2]).toBe(FIRST);
            expect(screen.getByTestId("overlay").textContent).toBe(FIRST);
            pushState.mockRestore();
        });

        it("drops the pending detail when the router lands somewhere else", () => {
            pathnameMock.mockReturnValue(FIRST);
            const view = draw();

            reopen();
            pathnameMock.mockReturnValue("/pt-br/boards/b/members");
            view.rerender(
                <BoardDetailOverlayProvider boardId="b">
                    <Capture />
                </BoardDetailOverlayProvider>
            );
            pathnameMock.mockReturnValue(BOARD_PATH);
            view.rerender(
                <BoardDetailOverlayProvider boardId="b">
                    <Capture />
                </BoardDetailOverlayProvider>
            );

            expect(screen.queryByTestId("overlay")).toBeNull();
        });
    });
});
